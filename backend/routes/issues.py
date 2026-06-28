import os
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, UploadFile, File, Form, Body, Depends
from bson import ObjectId
from database import issues_collection

# Import Gemini service
from gemini_service import analyze_civic_issue, generate_action_plan
from logging_config import app_logger, security_logger

# Import centralized security validators and dependencies
from security import (
    validate_object_id,
    validate_status,
    validate_description,
    validate_reporter_name,
    validate_user_id,
    validate_image_file,
    validate_coordinates,
    get_active_user,
    get_optional_user,
    require_role,
    RateLimit,
    verify_honeypot
)

router = APIRouter(prefix="/api/issues", tags=["Issues"])

def format_issue(issue: dict) -> dict:
    """Converts MongoDB document into a JSON-safe dictionary."""
    if not issue:
        return {}
    issue["id"] = str(issue.pop("_id"))
    return issue

@router.post("", dependencies=[Depends(RateLimit(limit=3, window=60, action="create_issue"))])
async def create_issue(
    request: Request,
    image: UploadFile = File(...),
    description: str = Form(...),
    lat: float = Form(...),
    lng: float = Form(...),
    confirm_email: str = Form(None), # Honeypot trap field
    current_user: dict | None = Depends(get_optional_user)
):
    """Creates an issue, analyzes the image via Gemini, and saves to MongoDB.
    Works for both authenticated users and guests (local dev mode)."""
    verify_honeypot(confirm_email)
    # 1. Server-side validation of inputs
    valid_description = validate_description(description)
    valid_lat, valid_lng = validate_coordinates(lat, lng)
    
    # 2. Extract identity: use authenticated user if available, else guest
    if current_user:
        reporter_name = current_user.get("name", "Anonymous")
        user_id = str(current_user["_id"])
    else:
        reporter_name = "Guest Reporter"
        user_id = "guest"

    # 3. Read image bytes and validate strictly (size, extension, mime, structure)
    file_bytes = await image.read()
    file_extension = validate_image_file(image.filename, image.content_type, file_bytes)
    
    # Save file locally using validated extension
    unique_filename = f"{uuid.uuid4()}.{file_extension}"
    file_path = f"uploads/{unique_filename}"

    with open(file_path, "wb") as buffer:
        buffer.write(file_bytes)

    # 4. Process image with Gemini API
    ai_data = analyze_civic_issue(file_path, valid_description)

    app_logger.info({
        "event": "gemini_analysis_success",
        "file_path": file_path,
        "category": ai_data.get("category"),
        "severity": ai_data.get("severity")
    })

    # 5. Prepare document merging user input and AI analysis
    new_issue = {
        # User provided data (secured and server-resolved)
        "description": valid_description,
        "reporter_name": reporter_name,
        "user_id": user_id,
        "location": {"lat": valid_lat, "lng": valid_lng},
        "image_url": f"/{file_path}",
        "status": "Pending",
        "upvotes": 0,
        "verifications": 0,
        "upvoted_by": [],
        "verified_by": [],
        "created_at": datetime.now(timezone.utc),
        
        # AI generated data
        "category": ai_data.get("category", "Other"),
        "severity": ai_data.get("severity", "Medium"),
        "title": ai_data.get("title", "Civic issue reported"),
        "ai_description": ai_data.get("ai_description", ""),
        "confidence": ai_data.get("confidence", 0)
    }

    # 6. Save and return
    result = await issues_collection.insert_one(new_issue)
    created_issue = await issues_collection.find_one({"_id": result.inserted_id})
    
    security_logger.info({
        "event": "issue_created",
        "issue_id": str(created_issue["_id"]),
        "user_id": user_id,
        "category": created_issue.get("category"),
        "severity": created_issue.get("severity")
    })
    return format_issue(created_issue)

@router.get("", dependencies=[Depends(RateLimit(limit=60, window=60, action="get_all_issues"))])
async def get_all_issues():
    """Retrieves all reported issues, sorted by creation date."""
    issues_cursor = issues_collection.find().sort("created_at", -1)
    issues = await issues_cursor.to_list(length=100)
    return [format_issue(issue) for issue in issues]

@router.get("/{issue_id}")
async def get_issue(issue_id: str):
    """Retrieves a single issue by ID with strict hex ObjectId validation."""
    valid_id = validate_object_id(issue_id)
    issue = await issues_collection.find_one({"_id": ObjectId(valid_id)})
    if not issue:
        raise HTTPException(status_code=404, detail="Issue not found")
    return format_issue(issue)

@router.patch("/{issue_id}/upvote", dependencies=[Depends(RateLimit(limit=15, window=60, action="upvote_issue"))])
async def upvote_issue(
    issue_id: str,
    current_user: dict = Depends(get_active_user)
):
    """Increments upvote count, resolving user ID from authenticated token to prevent IDOR."""
    valid_id = validate_object_id(issue_id)
    user_id = str(current_user["_id"])
    
    # Find issue where this user hasn't voted yet, and update
    result = await issues_collection.find_one_and_update(
        {"_id": ObjectId(valid_id), "upvoted_by": {"$ne": user_id}},
        {
            "$inc": {"upvotes": 1},
            "$push": {"upvoted_by": user_id}
        },
        return_document=True
    )
    if not result:
        # Check if issue exists
        exists = await issues_collection.find_one({"_id": ObjectId(valid_id)})
        if not exists:
            raise HTTPException(status_code=404, detail="Issue not found")
        raise HTTPException(status_code=400, detail="User already upvoted this issue")
        
    return format_issue(result)

@router.patch("/{issue_id}/verify", dependencies=[Depends(RateLimit(limit=15, window=60, action="verify_issue"))])
async def verify_issue(
    issue_id: str,
    current_user: dict = Depends(get_active_user)
):
    """Increments verification count, resolving user ID from authenticated token to prevent IDOR."""
    valid_id = validate_object_id(issue_id)
    user_id = str(current_user["_id"])
    
    result = await issues_collection.find_one_and_update(
        {"_id": ObjectId(valid_id), "verified_by": {"$ne": user_id}},
        {
            "$inc": {"verifications": 1},
            "$push": {"verified_by": user_id}
        },
        return_document=True
    )
    if not result:
        exists = await issues_collection.find_one({"_id": ObjectId(valid_id)})
        if not exists:
            raise HTTPException(status_code=404, detail="Issue not found")
        raise HTTPException(status_code=400, detail="User already verified this issue")
        
    return format_issue(result)

@router.patch("/{issue_id}/status")
async def update_status(
    issue_id: str,
    status: str = Body(..., embed=True),
    current_user: dict = Depends(require_role(["staff", "admin"]))
):
    """Updates the status of an issue. Enforces RBAC so only municipal staff or admins can update status."""
    valid_id = validate_object_id(issue_id)
    valid_status = validate_status(status)
    
    result = await issues_collection.find_one_and_update(
        {"_id": ObjectId(valid_id)},
        {"$set": {"status": valid_status}},
        return_document=True
    )
    if not result:
        raise HTTPException(status_code=404, detail="Issue not found")
    return format_issue(result)

@router.delete("/{issue_id}")
async def delete_issue(
    issue_id: str,
    current_user: dict = Depends(get_active_user)
):
    """Deletes an issue. Only admins or the original reporter can delete reports (prevents IDOR)."""
    valid_id = validate_object_id(issue_id)
    
    issue = await issues_collection.find_one({"_id": ObjectId(valid_id)})
    if not issue:
        raise HTTPException(status_code=404, detail="Issue not found")
        
    is_owner = issue.get("user_id") == str(current_user["_id"])
    is_admin = current_user.get("role") == "admin"
    
    if not is_owner and not is_admin:
        raise HTTPException(status_code=403, detail="Unauthorized. You do not have permission to delete this report.")
        
    await issues_collection.delete_one({"_id": ObjectId(valid_id)})
    security_logger.info({
        "event": "issue_deleted",
        "issue_id": issue_id,
        "deleted_by": str(current_user["_id"]),
        "role": current_user.get("role")
    })
    return {"message": "Issue deleted successfully"}

@router.get("/{issue_id}/action-plan")
async def get_issue_action_plan(issue_id: str):
    """Retrieves or generates an action plan for resolving the issue, using strict ObjectId validation."""
    valid_id = validate_object_id(issue_id)
    issue = await issues_collection.find_one({"_id": ObjectId(valid_id)})
    if not issue:
        raise HTTPException(status_code=404, detail="Issue not found")
    
    # If action plan already exists, return it
    if "action_plan" in issue and issue["action_plan"]:
        return issue["action_plan"]
        
    # Otherwise generate it
    plan = generate_action_plan(
        title=issue.get("title", "Civic issue"),
        category=issue.get("category", "Other"),
        description=issue.get("description", ""),
        severity=issue.get("severity", "Medium")
    )
    
    # Save it to database
    await issues_collection.update_one(
        {"_id": ObjectId(valid_id)},
        {"$set": {"action_plan": plan}}
    )
    
    return plan