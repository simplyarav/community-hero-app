import os
import re
import json
from google import genai
from google.genai.errors import APIError
from config import settings
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception

# Safely initialize GenAI Client
client = None
if settings.GEMINI_API_KEY and "your_gemini_api_key" not in settings.GEMINI_API_KEY:
    try:
        client = genai.Client(api_key=settings.GEMINI_API_KEY)
        print("DEBUG: Gemini GenAI client initialized successfully.", flush=True)
    except Exception as e:
        print(f"DEBUG: Failed to initialize Gemini client: {e}", flush=True)
else:
    print("DEBUG: Gemini API Key is missing or default placeholder. Running in fallback-only mode.", flush=True)

PROMPT = """Analyze this image of a civic issue and return ONLY a valid JSON object with no extra text, no markdown, no code fences.

The JSON must have exactly these fields:
{
  "category": "<one of: Infrastructure, Safety, Environment, Utilities, Other>",
  "title": "<short 5-8 word title describing the issue>",
  "ai_description": "<one sentence summary of what you see>",
  "severity": "<one of: Low, Medium, High, Critical>",
  "confidence": <integer 0-100 representing how confident you are this is a real civic issue>
}

Return ONLY the JSON. No explanation. No markdown."""

def extract_json(text: str) -> dict:
    """Robustly extract JSON from model response even if wrapped in markdown."""
    if not text:
        raise ValueError("Empty response text")
    # Strip code fences if present
    text = re.sub(r"```(?:json)?", "", text).strip()
    
    # Try direct parse first
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass
    
    # Try to find a JSON object anywhere in the text
    match = re.search(r'\{.*?\}', text, re.DOTALL)
    if match:
        try:
            return json.loads(match.group())
        except json.JSONDecodeError:
            pass
    
    raise ValueError(f"Could not extract JSON from response: {text[:200]}")

def fallback_analysis(description: str = ""):
    text = (description or "").lower()
    if any(word in text for word in ["garbage", "trash", "waste", "kachra", "dump", "dustbin"]):
        return {
            "category": "Garbage",
            "title": "Garbage issue reported",
            "ai_description": "This issue appears to be related to garbage, waste, or poor cleanliness based on the report details.",
            "severity": "Medium",
            "confidence": 72
        }
    if any(word in text for word in ["road", "pothole", "hole", "street", "broken road", "damage"]):
        return {
            "category": "Road",
            "title": "Road damage reported",
            "ai_description": "This issue appears to be related to road damage, potholes, or unsafe street conditions.",
            "severity": "High",
            "confidence": 75
        }
    if any(word in text for word in ["water", "leak", "sewage", "drain", "flood", "pipeline", "overflow"]):
        return {
            "category": "Water",
            "title": "Water or drainage issue reported",
            "ai_description": "This issue appears to involve water leakage, drainage, sewage, or flooding.",
            "severity": "High",
            "confidence": 73
        }
    if any(word in text for word in ["light", "streetlight", "electricity", "wire", "pole", "power"]):
        return {
            "category": "Electricity",
            "title": "Electricity or streetlight issue reported",
            "ai_description": "This issue appears to be related to electricity, damaged wiring, poles, or streetlights.",
            "severity": "Medium",
            "confidence": 70
        }
    
    # Determine if we have any data to base fallback on
    desc_clean = (description or "").strip().lower()
    has_data = bool(desc_clean) and desc_clean not in ["no description provided.", "no description provided", "none"]
    
    return {
        "category": "Other",
        "title": "Civic issue reported",
        "ai_description": "The issue was saved using basic fallback classification because AI analysis was unavailable.",
        "severity": "Medium",
        "confidence": 55 if has_data else 0
    }

def is_retryable_exception(exception: Exception) -> bool:
    if isinstance(exception, APIError):
        # Retry on rate limits (429), timeouts (408), and server errors (5xx)
        return exception.code == 429 or exception.code == 408 or (isinstance(exception.code, int) and exception.code >= 500)
    return False

@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=2, max=6),
    retry=retry_if_exception(is_retryable_exception),
    reraise=True
)
def _call_gemini_api(contents):
    if not client:
        raise ValueError("Gemini client not initialized")
    return client.models.generate_content(
        model='gemini-2.0-flash',
        contents=contents
    )

def analyze_civic_issue(image_path: str, description: str = "") -> dict:
    print(f"DEBUG: Starting AI analysis for: {image_path}", flush=True)
    
    if not client:
        print("DEBUG: Gemini client is unavailable (missing key or disabled). Skipping API call, using local fallback.", flush=True)
        return fallback_analysis(description)

    try:
        from PIL import Image
        if not os.path.exists(image_path):
            raise FileNotFoundError(f"Image file not found: {image_path}")
            
        image = Image.open(image_path)

        # Call the decorated retry function
        response = _call_gemini_api([PROMPT, image])

        # Clean log, avoiding printing the API key
        print("DEBUG: Received response from Gemini API.", flush=True)

        data = extract_json(response.text)

        # Validate and sanitise fields
        valid_categories = {"Infrastructure", "Safety", "Environment", "Utilities", "Other", "Road", "Water", "Garbage", "Electricity"}
        valid_severities = {"Low", "Medium", "High", "Critical"}

        category = data.get("category", "Other")
        confidence = int(data.get("confidence", 0))

        # Check if description fallback yields better results if Gemini failed to determine it
        if category == "Other" or confidence <= 0:
            fb = fallback_analysis(description)
            if fb["category"] != "Other":
                print(f"DEBUG: Overriding Gemini 'Other'/0% classification with specific description fallback: {fb['category']}", flush=True)
                category = fb["category"]
                confidence = fb["confidence"]
                data["title"] = fb["title"]
                data["ai_description"] = fb["ai_description"]
                data["severity"] = fb["severity"]
            else:
                if confidence <= 0:
                    confidence = fb["confidence"]

        return {
            "category":       category if category in valid_categories else "Other",
            "title":          data.get("title", "Civic issue reported"),
            "ai_description": data.get("ai_description", ""),
            "severity":       data.get("severity", "Medium") if data.get("severity") in valid_severities else "Medium",
            "confidence":     confidence
        }

    except Exception as e:
        print(f"DEBUG: AI Analysis failed with exception: {e}. Falling back to local classification.", flush=True)
        return fallback_analysis(description)

def generate_fallback_plan(category: str) -> dict:
    cat = (category or "").lower()
    if "garbage" in cat:
        return {
            "department": "Solid Waste Management Division",
            "eta": "24 Hours",
            "cost_estimate": "₹2,000 - ₹5,000",
            "steps": [
                "1. Dispatch municipal waste disposal vehicle to coordinates.",
                "2. Collect, clear, and load accumulated roadside garbage.",
                "3. Sanitize the cleared site using safe chemical disinfectant sprays.",
                "4. Log post-cleanup audit photo in the Smart City dashboard."
            ],
            "equipment": ["Garbage Tipper Truck", "Shovels & Brooms", "Site Disinfectant Spray"]
        }
    if "road" in cat:
        return {
            "department": "Public Works Department (PWD)",
            "eta": "3 - 5 Days",
            "cost_estimate": "₹15,000 - ₹35,000",
            "steps": [
                "1. Place safety barriers and cones around the damaged road segment.",
                "2. Excavate the damaged topsoil and remove broken asphalt aggregates.",
                "3. Pour crushed limestone aggregate base and compact thoroughly.",
                "4. Pour hot mix asphalt, level the surface, and roll compact to street standard."
            ],
            "equipment": ["Asphalt Road Roller", "Safety Traffic Cones", "Hot Asphalt Mixer", "Shovels"]
        }
    if "water" in cat:
        return {
            "department": "Jal Sansthan (Water & Drainage Division)",
            "eta": "12 - 24 Hours",
            "cost_estimate": "₹8,000 - ₹18,000",
            "steps": [
                "1. Shut off the primary neighborhood water supply control valve.",
                "2. Excavate the pipeline trench to identify the leak point.",
                "3. Install structural pipe repair clamps or replace broken pipe joints.",
                "4. Restore supply lines, test connection pressure, and backfill the trench."
            ],
            "equipment": ["Submersible Sludge Pump", "Pipeline Seal Clamps", "Excavator", "Wrench Kits"]
        }
    if "light" in cat or "electricity" in cat:
        return {
            "department": "State Electricity Board (SEB)",
            "eta": "6 - 12 Hours",
            "cost_estimate": "₹4,000 - ₹9,000",
            "steps": [
                "1. Isolate and de-energize local transformer feed switch.",
                "2. Inspect overhead high-tension lines and streetlight ballast fuses.",
                "3. Re-string snapped cables or replace the blown high-voltage transformer fuses.",
                "4. Perform ground voltage tests and re-energize the network."
            ],
            "equipment": ["Aerial Bucket Truck", "High Voltage Tester", "Balast Fuses", "Insulated Tools"]
        }
    return {
        "department": "Municipal General Works & Maintenance Division",
        "eta": "48 Hours",
        "cost_estimate": "₹3,000 - ₹7,000",
        "steps": [
            "1. Dispatch a municipal assessment inspector to the coordinates.",
            "2. Determine general maintenance scope (clearing branches, paint, minor repairs).",
            "3. Execute general maintenance steps using standard crew.",
            "4. File close-out report in smart city records."
        ],
        "equipment": ["Maintenance Utility Van", "Citizen Safety Warning Signs", "Standard Toolbox"]
    }

def generate_action_plan(title: str, category: str, description: str, severity: str) -> dict:
    """Generates structured municipal action steps using Gemini AI with fallback support."""
    print(f"DEBUG: Generating AI action plan for issue: {title}", flush=True)
    if not client:
        return generate_fallback_plan(category)
        
    prompt = f"""Formulate a detailed, professional municipal remediation plan for this reported civic issue.
    
    Issue details:
    - Title: {title}
    - Category: {category}
    - Description: {description}
    - Severity: {severity}
    
    Return ONLY a valid JSON object matching this schema structure, with no markdown code blocks, no explanation:
    {{
      "department": "<Target Municipal Division/Department, e.g. Public Works Department (PWD)>",
      "eta": "<Estimated Time to Resolve, e.g. 24 Hours, 3-5 Days>",
      "cost_estimate": "<Estimated cost range in INR, e.g. ₹5,000 - ₹12,000>",
      "steps": [
        "1. Step one details...",
        "2. Step two details...",
        "3. Step three details...",
        "4. Step four details..."
      ],
      "equipment": [
        "Equipment A",
        "Equipment B"
      ]
    }}
    Return ONLY JSON."""

    try:
        response = _call_gemini_api([prompt])
        print("DEBUG: Gemini action-plan call successful.", flush=True)
        return extract_json(response.text)
    except Exception as e:
        print(f"DEBUG: Gemini action plan call failed: {e}. Using local fallback plan.", flush=True)
        return generate_fallback_plan(category)

def local_chatbot_fallback(user_message: str, issues_list: list) -> str:
    """Fallback response generator if Gemini API is unconfigured or rate-limited."""
    msg = user_message.lower()
    issue_count = len(issues_list)
    if "hello" in msg or "hi" in msg:
        return "Hello! I am HeroBot, your civic companion. I can help you analyze the reported issues in your community. Ask me about our stats or specific issues!"
    if "how many" in msg or "count" in msg or "total" in msg or "number" in msg:
        return f"There are currently **{issue_count}** civic issues reported in the database. You can explore them on the map or the community feed."
    if "garbage" in msg or "trash" in msg:
        garbage_issues = [i for i in issues_list if "garbage" in i.get("category", "").lower()]
        if garbage_issues:
            return f"Yes, there are **{len(garbage_issues)}** garbage issues reported. One of them is: **{garbage_issues[0].get('title')}** at severity level *{garbage_issues[0].get('severity')}*."
        return "No garbage-related issues have been reported recently. If you see any, please report them using the 'Report' form!"
    if "road" in msg or "pothole" in msg:
        road_issues = [i for i in issues_list if "road" in i.get("category", "").lower()]
        if road_issues:
            return f"Yes, there are **{len(road_issues)}** road-related issues reported. One of them is: **{road_issues[0].get('title')}** (Severity: {road_issues[0].get('severity')})."
        return "No road issues or potholes have been reported yet. Let me know if you spot any!"
    if "water" in msg or "leak" in msg or "drain" in msg:
        water_issues = [i for i in issues_list if "water" in i.get("category", "").lower()]
        if water_issues:
            return f"Yes, I see **{len(water_issues)}** water/drainage issues. For instance: **{water_issues[0].get('title')}** is marked as {water_issues[0].get('severity')}."
        return "No water or drainage leakage issues are currently listed."
    return f"I am HeroBot, your civic assistant. Currently, there are **{issue_count}** issues reported on Community Hero. Ask me about 'road issues', 'garbage issues', or 'total reports' to check civic statistics!"

def chat_with_herobot(user_message: str, issues_list: list) -> str:
    """Uses Gemini API to chat with the user about current civic issues."""
    if not client:
        return local_chatbot_fallback(user_message, issues_list)

    # Construct the context prompt
    # Summarize issues to save tokens and focus key info
    summarized_issues = []
    for iss in issues_list:
        summarized_issues.append({
            "title": iss.get("title", "Civic Issue"),
            "category": iss.get("category", "Other"),
            "severity": iss.get("severity", "Medium"),
            "status": iss.get("status", "Pending"),
            "upvotes": iss.get("upvotes", 0),
            "verifications": iss.get("verifications", 0),
            "reporter": iss.get("reporter_name", "Anonymous"),
            "description": iss.get("description", "")[:120],
        })

    context_str = json.dumps(summarized_issues, indent=2)
    prompt = f"""You are HeroBot, the intelligent civic AI assistant for 'Community Hero'.
You help citizens and municipal officials analyze, coordinate, and understand the reported civic issues in their local area.

Here is the current state of reported issues (in JSON format):
{context_str}

Guidelines:
1. Speak directly, professionally, and warmly.
2. Answer the user's query clearly, referencing specific issues from the list if relevant.
3. If they ask about statistics (e.g., how many issues, what is the most common issue, severe issues), compute it based on the JSON.
4. Keep the answer concise (under 150 words) and format in clean, readable markdown.
5. Do not make up or hallucinate issues that are not in the JSON list. If the user asks about something not present, tell them politely and invite them to report it.

User's message: "{user_message}"
HeroBot response:"""

    try:
        response = _call_gemini_api([prompt])
        return response.text.strip()
    except Exception as e:
        print(f"DEBUG: Gemini chatbot call failed: {e}. Falling back to local responder.", flush=True)
        return local_chatbot_fallback(user_message, issues_list)