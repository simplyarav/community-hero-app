import sys
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    """Application settings mapping to environment variables with strict startup validation."""
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    MONGODB_URI: str = Field(..., min_length=10)
    DB_NAME: str = Field("communityhero")
    GEMINI_API_KEY: str = Field(..., min_length=5)
    GOOGLE_MAPS_API_KEY: str = Field(..., min_length=5)
    
    # JWT authentication settings
    JWT_SECRET: str = Field(..., min_length=16)
    JWT_ALGORITHM: str = Field("HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(15)
    REFRESH_TOKEN_EXPIRE_DAYS: int = Field(7)

    # Production environment settings
    ENV: str = Field("development")
    CORS_ORIGINS: str = Field("http://localhost:3000,http://127.0.0.1:3000,http://localhost:8000,http://127.0.0.1:8000,http://localhost:5500,http://127.0.0.1:5500,http://localhost:5173,http://127.0.0.1:5173")

try:
    settings = Settings()
except Exception as e:
    print("\n[CRITICAL CONFIGURATION ERROR] Missing or misconfigured environment variables on startup!", file=sys.stderr)
    print(f"Details: {e}", file=sys.stderr)
    print("Please review your backend/.env file and verify all required variables are set.\n", file=sys.stderr)
    sys.exit(1)