import os
import uuid
import json
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
from database import ping_db
from config import settings

# Import our new logging setup on startup
import logging_config
from logging_config import app_logger, security_logger

# Import our new routes
from routes.issues import router as issues_router
from routes.chatbot import router as chatbot_router
from routes.auth import router as auth_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Handles startup and shutdown events for the application."""
    await ping_db()
    os.makedirs("uploads", exist_ok=True)
    
    # Pre-seed test accounts for security audit verification
    from database import db
    from security import hash_password
    from datetime import datetime, timezone
    
    users_col = db["users"]
    
    # 1. Citizen User
    if not await users_col.find_one({"email": "user@hero.com"}):
        await users_col.insert_one({
            "name": "Citizen Hero",
            "email": "user@hero.com",
            "password_hash": hash_password("Password123!"),
            "role": "user",
            "status": "active",
            "failed_login_attempts": 0,
            "session_version": 0,
            "created_at": datetime.now(timezone.utc)
        })
        app_logger.info("[SECURITY SEED] Seeded user@hero.com / Password123!")
        
    # 2. Municipal Staff
    if not await users_col.find_one({"email": "staff@hero.com"}):
        await users_col.insert_one({
            "name": "Municipal Inspector",
            "email": "staff@hero.com",
            "password_hash": hash_password("Password123!"),
            "role": "staff",
            "status": "active",
            "failed_login_attempts": 0,
            "session_version": 0,
            "created_at": datetime.now(timezone.utc)
        })
        app_logger.info("[SECURITY SEED] Seeded staff@hero.com / Password123!")
        
    # 3. National Admin
    if not await users_col.find_one({"email": "admin@hero.com"}):
        await users_col.insert_one({
            "name": "National Administrator",
            "email": "admin@hero.com",
            "password_hash": hash_password("Password123!"),
            "role": "admin",
            "status": "active",
            "failed_login_attempts": 0,
            "session_version": 0,
            "created_at": datetime.now(timezone.utc)
        })
        app_logger.info("[SECURITY SEED] Seeded admin@hero.com / Password123!")

    app_logger.info("Community Hero backend startup completed successfully.")
    yield
    app_logger.info("Shutting down Community Hero backend...")


app = FastAPI(title="Community Hero API", lifespan=lifespan)

# Enforce secure CORS policy in production
cors_origins_list = [o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins_list, 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

# --- Centralized Global Exception Handler (Hides internal database & stack trace errors from end users) ---
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    error_id = str(uuid.uuid4())
    
    # Log details as a structured JSON entry
    security_logger.error({
        "event": "uncaught_server_exception",
        "error_id": error_id,
        "path": request.url.path,
        "method": request.method,
        "client_ip": request.client.host if request.client else "unknown"
    }, exc_info=exc)
    
    detail = f"An internal server error occurred. Reference ID: {error_id}"
    if settings.ENV == "development":
        detail += f" | Debug info: {str(exc)}"
        
    return JSONResponse(
        status_code=500,
        content={"detail": detail, "error_id": error_id}
    )

# --- Register Routers ---
app.include_router(auth_router)
app.include_router(issues_router)
app.include_router(chatbot_router)

@app.get("/health")
async def health_check():
    """Robust production health check verifying database connectivity."""
    from database import client
    try:
        # Ping the database
        await client.admin.command('ping')
        db_status = "connected"
    except Exception as e:
        db_status = f"error: {str(e)}"
        security_logger.error({"event": "health_check_database_failed", "error": str(e)})
        
    if "error" in db_status:
        return JSONResponse(
            content={"status": "unhealthy", "database": db_status},
            status_code=503
        )
        
    return {"status": "healthy", "database": "connected"}

@app.get("/api/config/maps-key")
async def get_maps_key():
    """Returns the Google Maps API key securely stored in the backend environment."""
    return {"key": settings.GOOGLE_MAPS_API_KEY}