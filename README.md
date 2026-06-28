# Community Hero 🦸‍♂️

Community Hero is a cross-platform responsive web and mobile application designed to empower citizens to instantly report local civic issues (such as road damage, water leakage, garbage piles, and electrical outages). The application utilizes multimodal AI to analyze, classify, and verify user-uploaded images, helping bridge the gap between community reports and local municipal resolution.

---

## Google Technologies Utilized

This project leverages Google's developer ecosystem to deliver a seamless, location-aware, and intelligent user experience:
*   **Google AI Studio**: Used for prompt engineering, schema modeling, and prototyping the JSON structure generation for visual civic reports.
*   **Gemini API (`gemini-2.0-flash`)**: Used on the backend to dynamically analyze uploaded photo evidence. It automatically returns structured data containing the category, a concise title, an AI-generated description, a severity level, and a verification confidence score.
*   **Google Maps JavaScript SDK**: Powers the interactive live dashboard map and the submission coordinates picker. Features support for draggable markers and map clicks to allow users to refine their GPS coordinates.
*   **Browser Geolocation API**: HTML5 geolocation API utilized as a device GPS lock fallback.

---

## Robust AI Fallback Architecture

To ensure 100% service uptime during high-traffic hackathon evaluations:
> **Gemini AI is used when available. If API quota is unavailable (e.g., 429 rate limit, network timeout, missing keys), the system automatically switches to local fallback classification using keyword analysis of the user's description. This ensures that civic reporting remains 100% functional under any environment conditions.**
> 
> *Fallback classifications guarantee that categories, metadata titles, and confidence scores (55%–75%) are resolved without failing or registering `0%` confidence.*

---

## Technical Stack
*   **Frontend**: Vanilla HTML5, Tailwind CSS, JavaScript (ES6 Modules)
*   **Backend**: FastAPI (Python), Motor (Async MongoDB Driver), Python-dotenv, Tenacity (Retries)
*   **Database**: MongoDB Atlas (Cloud Document Store)

---

## Installation & Setup

Follow these instructions to run the project locally on your machine.

### 1. Prerequisites
*   Python 3.10+
*   MongoDB Atlas Account (or local MongoDB server)
*   Google Maps API Key
*   Gemini API Key (acquired via Google AI Studio)

---

### 2. Backend Setup
1.  Navigate to the `/backend` directory:
    ```bash
    cd backend
    ```
2.  Create a `.env` file from the example template:
    ```bash
    copy .env.example .env
    ```
3.  Configure `.env` with your API credentials:
    ```env
    MONGODB_URI=your_mongodb_connection_string
    GEMINI_API_KEY=your_gemini_api_key
    GOOGLE_MAPS_API_KEY=your_google_maps_api_key
    ```
4.  Install the required Python packages:
    ```bash
    pip install -r requirements.txt
    ```
5.  Launch the FastAPI server:
    ```bash
    uvicorn main:app --reload
    ```
    *The server will start at `http://127.0.0.1:8000`.*

---

### 3. Frontend Setup
1.  Navigate to the `/frontend` directory.
2.  Start a local development server. You can use any of the following methods:
    *   **Python Server**:
        ```bash
        python -m http.server 8080
        ```
    *   **Node.js Server**:
        ```bash
        npx http-server -p 8080
        ```
    *   **VS Code Live Server Extension**: Right-click `index.html` -> click **Open with Live Server**.
3.  Access the web app at `http://localhost:8080/index.html` (or the port specified by Live Server).

---

## Security Compliance
All environment keys and uploads are excluded from git commits:
*   `.env` keys are securely loaded on startup and proxy-returned from the backend endpoint.
*   Upload directories (`uploads/`) and virtual environments (`venv/`) are ignored by `.gitignore`.
