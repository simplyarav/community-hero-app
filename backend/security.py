import re
import html
import io
import bcrypt
import jwt
from datetime import datetime, timedelta, timezone
from fastapi import HTTPException, Request, Depends
from bson import ObjectId
from PIL import Image
from config import settings
from database import users_collection
from logging_config import security_logger

def sanitize_text(text: str) -> str:
    """Strips HTML tags and escapes special HTML characters to prevent XSS and HTML Injection."""
    if not text:
        return ""
    # Strip HTML tags
    clean_text = re.sub(r"<[^>]*>", "", text)
    # Escape HTML special characters
    clean_text = html.escape(clean_text)
    return clean_text.strip()

def validate_reporter_name(name: str) -> str:
    """Validates reporter name length, formats, and sanitizes it."""
    if not name:
        raise HTTPException(status_code=400, detail="Reporter name cannot be empty")
    sanitized = sanitize_text(name)
    if not (1 <= len(sanitized) <= 100):
        raise HTTPException(status_code=400, detail="Reporter name must be between 1 and 100 characters")
    # Allow Unicode letters, numbers, spaces, periods, commas, hyphens, and apostrophes
    if not re.match(r"^[a-zA-Z0-9\s'\-\.,\u0900-\u097F]+$", name):
        raise HTTPException(status_code=400, detail="Reporter name contains invalid characters")
    return sanitized

def validate_description(description: str) -> str:
    """Validates description length and sanitizes it."""
    if not description:
        raise HTTPException(status_code=400, detail="Description cannot be empty")
    sanitized = sanitize_text(description)
    if not (1 <= len(sanitized) <= 1000):
        raise HTTPException(status_code=400, detail="Description must be between 1 and 1000 characters")
    return sanitized

def validate_user_id(user_id: str) -> str:
    """Validates user ID format and length (alphanumeric, hyphens, underscores)."""
    if not user_id:
        raise HTTPException(status_code=400, detail="User ID cannot be empty")
    user_id = user_id.strip()
    if not (1 <= len(user_id) <= 100):
        raise HTTPException(status_code=400, detail="User ID must be between 1 and 100 characters")
    if not re.match(r"^[a-zA-Z0-9\-_]+$", user_id):
        raise HTTPException(status_code=400, detail="User ID contains invalid characters (only alphanumeric, hyphens, and underscores are allowed)")
    return user_id

def validate_coordinates(lat: float, lng: float) -> tuple[float, float]:
    """Validates that latitude and longitude are within standard geographical boundaries."""
    try:
        lat = float(lat)
        lng = float(lng)
    except (ValueError, TypeError):
        raise HTTPException(status_code=400, detail="Coordinates must be numeric values")
        
    if not (-90.0 <= lat <= 90.0):
        raise HTTPException(status_code=400, detail="Latitude must be between -90.0 and 90.0 degrees")
    if not (-180.0 <= lng <= 180.0):
        raise HTTPException(status_code=400, detail="Longitude must be between -180.0 and 180.0 degrees")
    return lat, lng

def validate_object_id(issue_id: str) -> str:
    """Validates that issue_id is a standard 24-character hexadecimal MongoDB ObjectId."""
    if not issue_id or not ObjectId.is_valid(issue_id):
        raise HTTPException(status_code=400, detail="Invalid Issue ID format")
    return issue_id

def validate_status(status: str) -> str:
    """Validates status is one of the allowed municipal states."""
    allowed_statuses = {"Pending", "In Progress", "Resolved", "Reported"}
    if status not in allowed_statuses:
        raise HTTPException(status_code=400, detail=f"Invalid status value. Allowed values are: {list(allowed_statuses)}")
    return status

def validate_image_file(filename: str, content_type: str, file_bytes: bytes) -> str:
    """
    Performs rigorous validation on uploaded files:
    1. Maximum file size check (5 MB limit).
    2. Whitelisted file extensions checks.
    3. Whitelisted MIME/Content-Type checks.
    4. Image signature verification via Pillow.
    Returns the validated file extension.
    """
    # 1. Size check
    MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MB
    if len(file_bytes) > MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="Uploaded file exceeds the maximum allowed size of 5 MB")
    if len(file_bytes) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    # 2. Extension check
    allowed_extensions = {"jpg", "jpeg", "png", "webp"}
    if "." not in filename:
        raise HTTPException(status_code=400, detail="File must have an extension")
    
    file_extension = filename.split(".")[-1].lower()
    if file_extension not in allowed_extensions:
        raise HTTPException(
            status_code=400, 
            detail=f"Unsupported file extension .{file_extension}. Only JPG, JPEG, PNG, and WEBP images are allowed."
        )

    # 3. Content type check
    allowed_content_types = {"image/jpeg", "image/png", "image/webp", "image/pjpeg", "image/x-png"}
    if content_type.lower() not in allowed_content_types:
        raise HTTPException(status_code=400, detail="Invalid file type. File is not identified as a supported image.")

    # 4. Signature verification via Pillow (magic numbers / parsing check)
    try:
        image = Image.open(io.BytesIO(file_bytes))
        image.verify()  # Verifies file integrity
    except Exception:
        raise HTTPException(status_code=400, detail="Corrupted image file or invalid image structure")

    return file_extension

def validate_password_strength(password: str) -> None:
    """Enforces strict password strength rules to prevent weak password usage."""
    if len(password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters long")
    if not re.search(r"[A-Z]", password):
        raise HTTPException(status_code=400, detail="Password must contain at least one uppercase letter")
    if not re.search(r"[a-z]", password):
        raise HTTPException(status_code=400, detail="Password must contain at least one lowercase letter")
    if not re.search(r"[0-9]", password):
        raise HTTPException(status_code=400, detail="Password must contain at least one digit")
    if not re.search(r"[!@#\$%\^&\*\(\),\.\?\":\{\}\|<>]", password):
        raise HTTPException(status_code=400, detail="Password must contain at least one special character")

def hash_password(password: str) -> str:
    """Securely hashes password using bcrypt with appropriate work factor."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies a plain password against its hashed value securely."""
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
    except Exception:
        return False

def create_access_token(user_id: str, role: str, session_version: int) -> str:
    """Creates a short-lived JWT access token."""
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "sub": user_id,
        "role": role,
        "session_version": session_version,
        "exp": expire,
        "iss": "communityhero-backend",
        "aud": "communityhero-client"
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)

def create_refresh_token(user_id: str, jti: str) -> str:
    """Creates a long-lived JWT refresh token."""
    expire = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    payload = {
        "sub": user_id,
        "jti": jti,
        "exp": expire,
        "iss": "communityhero-backend",
        "aud": "communityhero-client"
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)

async def get_current_user(request: Request) -> dict:
    """
    Dependency that extracts the JWT token from the HTTP HttpOnly cookie,
    validates signature, expiration, issuer, audience, and active session version.
    """
    token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM],
            issuer="communityhero-backend",
            audience="communityhero-client"
        )
        user_id = payload.get("sub")
        session_version = payload.get("session_version")
        if not user_id or session_version is None:
            raise HTTPException(status_code=401, detail="Invalid token payload")
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")
        
    user = await users_collection.find_one({"_id": ObjectId(user_id)})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
        
    # Check if session version matches (handles instant global logout / reset invalidation)
    if user.get("session_version", 0) != session_version:
        raise HTTPException(status_code=401, detail="Session revoked. Please log in again.")
        
    return user

async def get_active_user(user: dict = Depends(get_current_user)) -> dict:
    """Ensures user status is active and not locked or pending verification."""
    status = user.get("status", "pending")
    if status == "pending":
        raise HTTPException(status_code=403, detail="Account is pending email OTP verification")
    if status == "locked":
        raise HTTPException(status_code=403, detail="Account is temporarily locked due to excessive failed attempts")
    if status != "active":
        raise HTTPException(status_code=403, detail="Account is inactive")
    return user

async def get_optional_user(request: Request) -> dict | None:
    """Optional auth dependency: returns the active user if authenticated, None otherwise.
    Used for endpoints that work for both guests and logged-in users (local dev mode)."""
    try:
        user = await get_current_user(request)
        status = user.get("status", "pending")
        if status == "active":
            return user
        return None
    except HTTPException:
        return None

def require_role(allowed_roles: list[str]):
    """Factory dependency to enforce server-side Role-Based Access Control (RBAC)."""
    async def role_checker(user: dict = Depends(get_active_user)) -> dict:
        user_role = user.get("role", "user")
        if user_role not in allowed_roles:
            raise HTTPException(
                status_code=403, 
                detail=f"Unauthorized action. Requires one of these roles: {allowed_roles}"
            )
        return user
    return role_checker

class InMemoryRateLimiter:
    """Sliding-window request rate limiter tracking requests per key and action."""
    def __init__(self):
        from collections import defaultdict
        self.requests = defaultdict(list)

    def is_allowed(self, key: str, action: str, limit: int, window: int) -> bool:
        import time
        now = time.time()
        bucket_key = (key, action)
        cutoff = now - window
        
        # Filter timestamps outside window
        self.requests[bucket_key] = [t for t in self.requests[bucket_key] if t > cutoff]
        
        if len(self.requests[bucket_key]) >= limit:
            return False
            
        self.requests[bucket_key].append(now)
        
        # Prevent memory leaks: clean up empty buckets if structure gets large
        if len(self.requests) > 3000:
            for k in list(self.requests.keys()):
                self.requests[k] = [t for t in self.requests[k] if t > cutoff]
                if not self.requests[k]:
                    self.requests.pop(k, None)
                    
        return True

in_memory_rate_limiter = InMemoryRateLimiter()

class RateLimit:
    """FastAPI dependency for IP-based or User-based rate limiting."""
    def __init__(self, limit: int, window: int, action: str):
        self.limit = limit
        self.window = window
        self.action = action

    async def __call__(self, request: Request):
        user_id = None
        token = request.cookies.get("access_token")
        if token:
            try:
                import jwt
                payload = jwt.decode(
                    token, 
                    settings.JWT_SECRET, 
                    algorithms=[settings.JWT_ALGORITHM], 
                    options={"verify_signature": False}
                )
                user_id = payload.get("sub")
            except Exception:
                pass

        # Throttle by user ID if logged in, else by IP address
        key = user_id if user_id else request.client.host
        
        if not in_memory_rate_limiter.is_allowed(key, self.action, self.limit, self.window):
            security_logger.warning({
                "event": "rate_limit_exceeded",
                "client_key": key,
                "action": self.action,
                "limit": self.limit,
                "window": self.window
            })
            raise HTTPException(
                status_code=429, 
                detail="Too many requests. Please try again later."
            )

def verify_honeypot(confirm_email: str = None) -> None:
    """Rejects requests if the bot-trap honeypot field is filled."""
    if confirm_email and len(confirm_email.strip()) > 0:
        security_logger.warning({
            "event": "honeypot_triggered",
            "message": "Bot traffic detected via honeypot field."
        })
        raise HTTPException(status_code=400, detail="Automated submission detected.")


