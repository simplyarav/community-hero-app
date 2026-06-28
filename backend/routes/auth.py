import re
import secrets
import random
import time
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Response, Request, HTTPException, Depends, Body
from bson import ObjectId
from config import settings
from database import db

# Import security utilities from centralized security module
from security import (
    validate_password_strength,
    hash_password,
    verify_password,
    create_access_token,
    create_refresh_token,
    sanitize_text,
    get_current_user,
    get_active_user,
    RateLimit,
    verify_honeypot
)
from logging_config import security_logger

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

users_collection = db["users"]
refresh_tokens_collection = db["refresh_tokens"]

# Dummy hash for timing attack mitigation (pre-generated bcrypt hash)
DUMMY_HASH = "$2b$12$N9qo8uLOtvJXYbKy.P4tYeK49gM2EGDs6i.a6B5G2u.bN7x2.3m5e"

def is_request_secure(request: Request) -> bool:
    """Helper to determine if request is secure (HTTPS) to conditionally set Secure cookies."""
    return request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"

def validate_email_format(email: str) -> str:
    """Validates email format using standard regex and sanitizes it."""
    if not email:
        raise HTTPException(status_code=400, detail="Email cannot be empty")
    email = email.strip().lower()
    email_regex = r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$"
    if not re.match(email_regex, email):
        raise HTTPException(status_code=400, detail="Invalid email format")
    return email

@router.post("/signup", dependencies=[Depends(RateLimit(limit=5, window=60, action="signup"))])
async def signup(
    name: str = Body(..., embed=True),
    email: str = Body(..., embed=True),
    password: str = Body(..., embed=True),
    confirm_email: str = Body(None, embed=True) # Honeypot trap field
):
    """Registers a new user, hashes password, and issues email verification OTP."""
    verify_honeypot(confirm_email)
    # 1. Sanitize and validate inputs
    clean_name = sanitize_text(name)
    if not (1 <= len(clean_name) <= 100):
        raise HTTPException(status_code=400, detail="Name must be between 1 and 100 characters")
    
    clean_email = validate_email_format(email)
    validate_password_strength(password)
    
    # 2. Check if user already exists
    existing = await users_collection.find_one({"email": clean_email})
    if existing:
        raise HTTPException(status_code=400, detail="Email address is already registered")
        
    # 3. Hash password and save user as active
    hashed_pw = hash_password(password)
    
    new_user = {
        "name": clean_name,
        "email": clean_email,
        "password_hash": hashed_pw,
        "role": "user",  # Default role
        "status": "active",  # Set to active directly (OTP disabled for local dev)
        "failed_login_attempts": 0,
        "lockout_until": None,
        "session_version": 0,
        "created_at": datetime.now(timezone.utc)
    }
    
    await users_collection.insert_one(new_user)
    
    security_logger.info({
        "event": "user_registered",
        "email": clean_email,
        "message": f"User registered and activated successfully: {clean_email}"
    })
    
    return {
        "message": "Registration successful. You may now log in."
    }

@router.post("/verify-otp", dependencies=[Depends(RateLimit(limit=10, window=60, action="otp"))])
async def verify_otp(
    email: str = Body(..., embed=True),
    otp: str = Body(..., embed=True)
):
    """Verifies the email OTP code and activates the account."""
    clean_email = validate_email_format(email)
    clean_otp = sanitize_text(otp).strip()
    
    user = await users_collection.find_one({"email": clean_email})
    if not user:
        raise HTTPException(status_code=400, detail="Invalid email or verification code")
        
    otp_expires = user.get("otp_expires_at")
    if otp_expires and otp_expires.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Verification code has expired")
        
    if user.get("otp_code") != clean_otp:
        raise HTTPException(status_code=400, detail="Invalid email or verification code")
        
    # Activate user account and clean up OTP fields
    await users_collection.update_one(
        {"_id": user["_id"]},
        {
            "$set": {"status": "active"},
            "$unset": {"otp_code": "", "otp_expires_at": ""}
        }
    )
    
    return {"message": "Account verification successful. You may now log in."}

@router.post("/login", dependencies=[Depends(RateLimit(limit=5, window=60, action="login"))])
async def login(
    request: Request,
    response: Response,
    email: str = Body(..., embed=True),
    password: str = Body(..., embed=True),
    confirm_email: str = Body(None, embed=True) # Honeypot trap field
):
    """Authenticates user, sets secure HttpOnly cookies, and resets failed attempts."""
    verify_honeypot(confirm_email)
    start_time = time.time()
    clean_email = validate_email_format(email)
    
    user = await users_collection.find_one({"email": clean_email})
    
    # Timing attack prevention: perform a verification check even if user doesn't exist
    target_hash = user.get("password_hash") if user else DUMMY_HASH
    password_correct = verify_password(password, target_hash)
    
    # Enforce lockout checks
    if user:
        lockout_until = user.get("lockout_until")
        if lockout_until:
            lockout_until = lockout_until.replace(tzinfo=timezone.utc)
            if datetime.now(timezone.utc) < lockout_until:
                # Calculate remaining lockout time
                remaining = int((lockout_until - datetime.now(timezone.utc)).total_seconds() / 60)
                raise HTTPException(
                    status_code=403,
                    detail=f"Account is temporarily locked. Please try again in {remaining + 1} minutes."
                )
    
    if not user or not password_correct:
        # Increment failed login attempts
        if user:
            attempts = user.get("failed_login_attempts", 0) + 1
            update_fields = {"failed_login_attempts": attempts}
            security_logger.warning({
                "event": "login_failed",
                "email": clean_email,
                "attempt": attempts
            })
            if attempts >= 5:
                update_fields["status"] = "locked"
                update_fields["lockout_until"] = datetime.now(timezone.utc) + timedelta(minutes=15)
                security_logger.warning({
                    "event": "account_locked",
                    "email": clean_email,
                    "message": "Account locked due to brute-force protection."
                })
            await users_collection.update_one({"_id": user["_id"]}, {"$set": update_fields})
            
        # Timing delay to prevent brute-force profiling
        elapsed = time.time() - start_time
        if elapsed < 0.3:
            time.sleep(0.3 - elapsed)
            
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if user.get("status") == "pending":
        raise HTTPException(status_code=403, detail="Account is pending email verification. Please verify first.")
        
    if user.get("status") != "active":
        raise HTTPException(status_code=403, detail="Account is disabled or locked")

    # Success: Reset failed attempts & lockout
    await users_collection.update_one(
        {"_id": user["_id"]},
        {"$set": {"failed_login_attempts": 0, "lockout_until": None}}
    )
    
    # Create tokens
    user_id_str = str(user["_id"])
    jti = secrets.token_hex(16)
    
    access_token = create_access_token(user_id_str, user.get("role", "user"), user.get("session_version", 0))
    refresh_token = create_refresh_token(user_id_str, jti)
    
    # Store refresh token with expiry
    refresh_expire = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    await refresh_tokens_collection.insert_one({
        "jti": jti,
        "user_id": ObjectId(user_id_str),
        "expires_at": refresh_expire,
        "revoked": False
    })
    
    secure_cookie = True if settings.ENV == "production" else is_request_secure(request)
    # Set cookies: secure HttpOnly, SameSite=Lax (Strict is too restrictive for OAuth / links)
    response.set_cookie(
        key="access_token",
        value=access_token,
        httponly=True,
        secure=secure_cookie,
        samesite="lax",
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    )
    
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        secure=secure_cookie,
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60
    )
    
    security_logger.info({
        "event": "login_success",
        "email": clean_email,
        "user_id": user_id_str,
        "role": user.get('role', 'user')
    })
    
    return {
        "id": user_id_str,
        "name": user["name"],
        "email": user["email"],
        "role": user.get("role", "user")
    }

@router.post("/refresh")
async def refresh(request: Request, response: Response):
    """Handles refresh token rotation (single-use tokens with theft detection)."""
    refresh_token = request.cookies.get("refresh_token")
    if not refresh_token:
        raise HTTPException(status_code=401, detail="Refresh token missing")
        
    try:
        import jwt
        payload = jwt.decode(
            refresh_token,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM],
            issuer="communityhero-backend",
            audience="communityhero-client"
        )
        user_id_str = payload.get("sub")
        jti = payload.get("jti")
        if not user_id_str or not jti:
            raise HTTPException(status_code=401, detail="Invalid refresh token")
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Refresh token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid refresh token")
        
    # Check if this token is revoked or already used
    stored_token = await refresh_tokens_collection.find_one({"jti": jti})
    if not stored_token or stored_token.get("revoked", False):
        # SECURITY ALERT: Reuse detected! Revoke all tokens for this user immediately (theft protection)
        await refresh_tokens_collection.update_many(
            {"user_id": ObjectId(user_id_str)},
            {"$set": {"revoked": True}}
        )
        await users_collection.update_one(
            {"_id": ObjectId(user_id_str)},
            {"$inc": {"session_version": 1}}
        )
        security_logger.warning({
            "event": "refresh_token_reuse_detected",
            "user_id": user_id_str,
            "message": "Potential refresh token theft! Revoked all sessions."
        })
        response.delete_cookie("access_token")
        response.delete_cookie("refresh_token")
        raise HTTPException(status_code=401, detail="Token reuse detected. All sessions revoked.")
        
    # Revoke current token (single-use)
    await refresh_tokens_collection.update_one({"jti": jti}, {"$set": {"revoked": True}})
    
    # Get user
    user = await users_collection.find_one({"_id": ObjectId(user_id_str)})
    if not user or user.get("status") != "active":
        raise HTTPException(status_code=401, detail="User account disabled or not found")
        
    # Generate new tokens
    new_jti = secrets.token_hex(16)
    new_access_token = create_access_token(user_id_str, user.get("role", "user"), user.get("session_version", 0))
    new_refresh_token = create_refresh_token(user_id_str, new_jti)
    
    # Store new refresh token
    refresh_expire = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    await refresh_tokens_collection.insert_one({
        "jti": new_jti,
        "user_id": ObjectId(user_id_str),
        "expires_at": refresh_expire,
        "revoked": False
    })
    
    secure_cookie = True if settings.ENV == "production" else is_request_secure(request)
    response.set_cookie(
        key="access_token",
        value=new_access_token,
        httponly=True,
        secure=secure_cookie,
        samesite="lax",
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    )
    
    response.set_cookie(
        key="refresh_token",
        value=new_refresh_token,
        httponly=True,
        secure=secure_cookie,
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60
    )
    
    return {"status": "success"}

@router.post("/logout")
async def logout(request: Request, response: Response):
    """Logs out user, revokes refresh token in database, and clears cookies."""
    refresh_token = request.cookies.get("refresh_token")
    if refresh_token:
        try:
            import jwt
            payload = jwt.decode(
                refresh_token,
                settings.JWT_SECRET,
                algorithms=[settings.JWT_ALGORITHM],
                options={"verify_exp": False}, # Allow revoking expired tokens
                issuer="communityhero-backend",
                audience="communityhero-client"
            )
            jti = payload.get("jti")
            if jti:
                await refresh_tokens_collection.update_one({"jti": jti}, {"$set": {"revoked": True}})
        except Exception:
            pass
            
    response.delete_cookie("access_token")
    response.delete_cookie("refresh_token")
    return {"message": "Logout successful"}

@router.get("/me")
async def get_me(user: dict = Depends(get_active_user)):
    """Returns profile information of authenticated active user."""
    return {
        "id": str(user["_id"]),
        "name": user["name"],
        "email": user["email"],
        "role": user.get("role", "user")
    }

@router.post("/forgot-password", dependencies=[Depends(RateLimit(limit=5, window=60, action="forgot-password"))])
async def forgot_password(
    email: str = Body(..., embed=True),
    confirm_email: str = Body(None, embed=True) # Honeypot trap field
):
    """Initiates password reset process (generic response prevents user enumeration)."""
    verify_honeypot(confirm_email)
    clean_email = validate_email_format(email)
    user = await users_collection.find_one({"email": clean_email})
    
    if user:
        reset_token = secrets.token_urlsafe(32)
        reset_expire = datetime.now(timezone.utc) + timedelta(minutes=15)
        
        await users_collection.update_one(
            {"_id": user["_id"]},
            {
                "$set": {
                    "reset_token": reset_token,
                    "reset_token_expires_at": reset_expire
                }
            }
        )
        
        # In production, this would send an email. For this app, print to stdout/console.
        security_logger.info({
            "event": "password_reset_token_generated",
            "email": clean_email,
            "reset_token": reset_token,
            "message": f"Password reset token generated for {clean_email}"
        })
        
    return {
        "message": "If the email address is registered, a password reset token has been printed in the server logs."
    }

@router.post("/reset-password", dependencies=[Depends(RateLimit(limit=5, window=60, action="reset-password"))])
async def reset_password(
    token: str = Body(..., embed=True),
    new_password: str = Body(..., embed=True),
    confirm_email: str = Body(None, embed=True) # Honeypot trap field
):
    """Validates reset token and updates user password, invalidating existing sessions."""
    verify_honeypot(confirm_email)
    clean_token = token.strip()
    validate_password_strength(new_password)
    
    user = await users_collection.find_one({
        "reset_token": clean_token,
        "reset_token_expires_at": {"$gt": datetime.now(timezone.utc)}
    })
    
    if not user:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")
        
    hashed_pw = hash_password(new_password)
    
    # Increment session version (logs out all other devices using old access tokens)
    # and revoke all refresh tokens for this user
    await refresh_tokens_collection.update_many(
        {"user_id": user["_id"]},
        {"$set": {"revoked": True}}
    )
    
    await users_collection.update_one(
        {"_id": user["_id"]},
        {
            "$set": {
                "password_hash": hashed_pw,
                "session_version": user.get("session_version", 0) + 1
            },
            "$unset": {
                "reset_token": "",
                "reset_token_expires_at": ""
            }
        }
    )
    
    security_logger.info({
        "event": "password_reset_success",
        "email": user['email'],
        "user_id": str(user['_id']),
        "message": f"Password reset successfully for {user['email']}"
    })
    return {"message": "Password reset successful. You may now log in with your new password."}

