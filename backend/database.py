from motor.motor_asyncio import AsyncIOMotorClient
from config import settings

client = AsyncIOMotorClient(settings.MONGODB_URI)

db = client[settings.DB_NAME]

users_collection = db["users"]
issues_collection = db["issues"]

async def ping_db():
    """Helper function to verify the database connection on server startup."""
    try:
        await client.admin.command('ping')
        print("Successfully connected to MongoDB Atlas!")
    except Exception as e:
        print(f"Failed to connect to MongoDB: {e}")