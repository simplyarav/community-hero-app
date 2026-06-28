from fastapi import APIRouter, Body, HTTPException, Depends
from database import issues_collection
from gemini_service import chat_with_herobot
from security import sanitize_text, RateLimit
from logging_config import app_logger

router = APIRouter(prefix="/api/chatbot", tags=["Chatbot"])

@router.post("", dependencies=[Depends(RateLimit(limit=10, window=60, action="chatbot"))])
async def query_chatbot(message: str = Body(..., embed=True)):
    """Receives a user message and returns HeroBot's contextual response based on database issues with strict sanitization."""
    if not message:
        raise HTTPException(status_code=400, detail="Message cannot be empty")
        
    sanitized_message = sanitize_text(message)
    if not (1 <= len(sanitized_message) <= 1000):
        raise HTTPException(status_code=400, detail="Message must be between 1 and 1000 characters")

    app_logger.info({
        "event": "chatbot_query",
        "message_length": len(sanitized_message)
    })

    # 1. Fetch all issues from database
    issues_cursor = issues_collection.find()
    issues = await issues_cursor.to_list(length=200)
    
    # 2. Generate response with live issues context
    reply = chat_with_herobot(sanitized_message, issues)
    return {"reply": reply}
