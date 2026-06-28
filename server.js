require('dotenv').config();
const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');
try {
  dns.setServers(['8.8.8.8', '8.8.4.4']);
} catch (e) {
  console.warn('DEBUG: Failed to set custom DNS servers:', e.message);
}
const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { GoogleGenAI } = require('@google/genai');

const app = express();
const PORT = process.env.PORT || 8000;

// Ensure uploads folder exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Config validation
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.DB_NAME || 'communityhero';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;
const JWT_SECRET = process.env.JWT_SECRET || 'supersecretjwtkey123!';
const JWT_ALGORITHM = process.env.JWT_ALGORITHM || 'HS256';
const ACCESS_TOKEN_EXPIRE_MINUTES = parseInt(process.env.ACCESS_TOKEN_EXPIRE_MINUTES || '15', 10);
const REFRESH_TOKEN_EXPIRE_DAYS = parseInt(process.env.REFRESH_TOKEN_EXPIRE_DAYS || '7', 10);
const ENV = process.env.ENV || 'development';

// 1. Initialise Gemini GenAI client
let aiClient = null;
if (GEMINI_API_KEY && !GEMINI_API_KEY.includes('your_gemini_api_key')) {
  try {
    aiClient = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
    console.log('DEBUG: Gemini GenAI client initialized successfully.');
  } catch (err) {
    console.error(`DEBUG: Failed to initialize Gemini client: ${err.message}`);
  }
} else {
  console.log('DEBUG: Gemini API Key is missing or placeholder. Running in fallback-only mode.');
}

// Global timing attack mock
const DUMMY_HASH = '$2b$12$N9qo8uLOtvJXYbKy.P4tYeK49gM2EGDs6i.a6B5G2u.bN7x2.3m5e';

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Enable CORS
const corsOrigins = (process.env.CORS_ORIGINS || '').split(',').map(o => o.trim()).filter(Boolean);
app.use(cors({
  origin: corsOrigins.length > 0 ? corsOrigins : true,
  credentials: true
}));

// Multer Storage Configuration for Uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const uniqueName = `${Date.now()}-${Math.random().toString(36).substring(2, 15)}${ext}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file extension. Only JPG, JPEG, PNG, and WEBP images are allowed.'));
    }
  }
});

// Serve frontend static assets and uploads
app.use('/uploads', express.static(uploadsDir));
app.use(express.static(path.join(__dirname, 'frontend')));

// MongoDB Connection
let dbClient = null;
let db = null;
let usersCollection = null;
let issuesCollection = null;
let refreshTokensCollection = null;

async function initDb() {
  if (!MONGODB_URI) {
    console.error('[CRITICAL] MONGODB_URI is not set in environment.');
    process.exit(1);
  }
  try {
    dbClient = new MongoClient(MONGODB_URI);
    await dbClient.connect();
    db = dbClient.db(DB_NAME);
    usersCollection = db.collection('users');
    issuesCollection = db.collection('issues');
    refreshTokensCollection = db.collection('refresh_tokens');
    console.log('Successfully connected to MongoDB Atlas!');

    // Seed users identical to FastAPI backend startup
    await seedUsers();
    await seedIssues();
  } catch (err) {
    console.error(`Failed to connect to MongoDB: ${err.message}`);
    process.exit(1);
  }
}


async function seedIssues() {
  const count = await issuesCollection.countDocuments();
  if (count === 0) {
    const mockIssues = [
      {
        description: "A very large and deep pothole has formed near the main intersection, posing a severe hazard to two-wheelers and night traffic.",
        reporter_name: "Citizen Hero",
        user_id: "guest",
        location: { lat: 26.8467, lng: 80.9462 },
        image_url: "/uploads/mock_pothole.png",
        status: "Pending",
        upvotes: 14,
        verifications: 2,
        upvoted_by: [],
        verified_by: [],
        created_at: new Date(),
        category: "Road",
        severity: "High",
        title: "Major Pothole on Hazratganj Main Road",
        ai_description: "Deep structural pothole on active urban road segment.",
        confidence: 92
      },
      {
        description: "The public waste bins have not been cleared for 3 days, leading to trash overflowing onto the sidewalk and causing foul smell.",
        reporter_name: "Citizen Hero",
        user_id: "guest",
        location: { lat: 26.8524, lng: 80.9815 },
        image_url: "/uploads/mock_garbage.png",
        status: "In Progress",
        upvotes: 8,
        verifications: 1,
        upvoted_by: [],
        verified_by: [],
        created_at: new Date(Date.now() - 3600000 * 2), // 2 hours ago
        category: "Garbage",
        severity: "Medium",
        title: "Overflowing Garbage near Gomti Nagar Park",
        ai_description: "Uncontrolled public municipal waste accumulation.",
        confidence: 88
      },
      {
        description: "An underground water pipe has burst, wasting thousands of gallons of clean drinking water and flooding the street.",
        reporter_name: "Citizen Hero",
        user_id: "guest",
        location: { lat: 26.8042, lng: 80.9025 },
        image_url: "/uploads/mock_water.png",
        status: "Resolved",
        upvotes: 27,
        verifications: 5,
        upvoted_by: [],
        verified_by: [],
        created_at: new Date(Date.now() - 3600000 * 24), // 24 hours ago
        category: "Water",
        severity: "High",
        title: "Broken Water Pipeline in Alambagh",
        ai_description: "Pressurized clean water pipe rupture and street flooding.",
        confidence: 94
      }
    ];
    await issuesCollection.insertMany(mockIssues);
    console.log("[DATABASE SEED] Seeded 3 initial mock reports successfully.");
  }
}

async function seedUsers() {
  const seedList = [
    {
      name: 'Citizen Hero',
      email: 'user@hero.com',
      password: 'Password123!',
      role: 'user'
    },
    {
      name: 'Municipal Inspector',
      email: 'staff@hero.com',
      password: 'Password123!',
      role: 'staff'
    },
    {
      name: 'National Administrator',
      email: 'admin@hero.com',
      password: 'Password123!',
      role: 'admin'
    }
  ];

  for (const item of seedList) {
    const existing = await usersCollection.findOne({ email: item.email });
    if (!existing) {
      const password_hash = bcrypt.hashSync(item.password, 12);
      await usersCollection.insertOne({
        name: item.name,
        email: item.email,
        password_hash,
        role: item.role,
        status: 'active',
        failed_login_attempts: 0,
        session_version: 0,
        created_at: new Date()
      });
      console.log(`[SECURITY SEED] Seeded ${item.email} / ${item.password}`);
    }
  }
}

// Helpers
function formatIssue(doc) {
  if (!doc) return {};
  const formatted = { ...doc };
  formatted.id = formatted._id.toString();
  delete formatted._id;
  return formatted;
}

// --- Rate Limiting (In-memory mock for simpler single-instance) ---
const rateLimits = {};
function checkRateLimit(action, ip, limit, windowSeconds) {
  const key = `${action}_${ip}`;
  const now = Math.floor(Date.now() / 1000);
  if (!rateLimits[key]) {
    rateLimits[key] = [];
  }
  rateLimits[key] = rateLimits[key].filter(t => now - t < windowSeconds);
  if (rateLimits[key].length >= limit) {
    return false;
  }
  rateLimits[key].push(now);
  return true;
}

function rateLimiter(action, limit, windowSeconds) {
  return (req, res, next) => {
    const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
    if (!checkRateLimit(action, ip, limit, windowSeconds)) {
      return res.status(429).json({ detail: 'Too many requests. Please try again later.' });
    }
    next();
  };
}

// Honeypot trap helper
function checkHoneypot(req, res, next) {
  const confirmEmail = req.body.confirm_email || (req.query ? req.query.confirm_email : null);
  if (confirmEmail) {
    console.warn(`[SECURITY ALERT] Honeypot field triggered by IP: ${req.ip}`);
    return res.status(200).json({ message: 'Success' }); // Silently ignore bot requests
  }
  next();
}

// --- JWT Auth Middlewares ---
async function getCurrentUser(req, res, next) {
  const token = req.cookies.access_token;
  if (!token) {
    return res.status(401).json({ detail: 'Not authenticated' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET, {
      issuer: 'communityhero-backend',
      audience: 'communityhero-client'
    });
    const user = await usersCollection.findOne({ _id: new ObjectId(decoded.sub) });
    if (!user) {
      return res.status(401).json({ detail: 'User not found' });
    }
    if (user.session_version !== decoded.session_version) {
      return res.status(401).json({ detail: 'Session revoked. Please log in again.' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ detail: 'Invalid or expired token' });
  }
}

async function getOptionalUser(req, res, next) {
  const token = req.cookies.access_token;
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET, {
      issuer: 'communityhero-backend',
      audience: 'communityhero-client'
    });
    const user = await usersCollection.findOne({ _id: new ObjectId(decoded.sub) });
    if (user && user.status === 'active' && user.session_version === decoded.session_version) {
      req.user = user;
    } else {
      req.user = null;
    }
  } catch (err) {
    req.user = null;
  }
  next();
}

function requireRole(allowedRoles) {
  return [getCurrentUser, (req, res, next) => {
    if (req.user.status !== 'active') {
      return res.status(403).json({ detail: 'Account is locked or inactive' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ detail: 'Unauthorized. Role is insufficient.' });
    }
    next();
  }];
}

// --- Gemini AI Prompts & Fallbacks ---
const ANALYSIS_PROMPT = `Analyze this image of a civic issue and return ONLY a valid JSON object with no extra text, no markdown, no code fences.

The JSON must have exactly these fields:
{
  "category": "<one of: Infrastructure, Safety, Environment, Utilities, Other>",
  "title": "<short 5-8 word title describing the issue>",
  "ai_description": "<one sentence summary of what you see>",
  "severity": "<one of: Low, Medium, High, Critical>",
  "confidence": <integer 0-100 representing how confident you are this is a real civic issue>
}

Return ONLY the JSON. No explanation. No markdown.`;

function fallbackAnalysis(description = '') {
  const text = (description || '').toLowerCase();
  if (/garbage|trash|waste|kachra|dump|dustbin/i.test(text)) {
    return {
      category: 'Garbage',
      title: 'Garbage issue reported',
      ai_description: 'This issue appears to be related to garbage, waste, or poor cleanliness based on the report details.',
      severity: 'Medium',
      confidence: 72
    };
  }
  if (/road|pothole|hole|street|broken road|damage/i.test(text)) {
    return {
      category: 'Road',
      title: 'Road damage reported',
      ai_description: 'This issue appears to be related to road damage, potholes, or unsafe street conditions.',
      severity: 'High',
      confidence: 75
    };
  }
  if (/water|leak|sewage|drain|flood|pipeline|overflow/i.test(text)) {
    return {
      category: 'Water',
      title: 'Water or drainage issue reported',
      ai_description: 'This issue appears to involve water leakage, drainage, sewage, or flooding.',
      severity: 'High',
      confidence: 73
    };
  }
  if (/light|streetlight|electricity|wire|pole|power/i.test(text)) {
    return {
      category: 'Electricity',
      title: 'Electricity or streetlight issue reported',
      ai_description: 'This issue appears to be related to electricity, damaged wiring, poles, or streetlights.',
      severity: 'Medium',
      confidence: 70
    };
  }
  const clean = (description || '').trim();
  const hasData = clean && !/no description/i.test(clean);
  return {
    category: 'Other',
    title: 'Civic issue reported',
    ai_description: 'The issue was saved using basic fallback classification because AI analysis was unavailable.',
    severity: 'Medium',
    confidence: hasData ? 55 : 0
  };
}

async function analyzeCivicIssueImage(filePath, description = '') {
  if (!aiClient) {
    return fallbackAnalysis(description);
  }
  try {
    const fileBuffer = fs.readFileSync(filePath);
    const response = await aiClient.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: [
        ANALYSIS_PROMPT,
        {
          inlineData: {
            data: fileBuffer.toString('base64'),
            mimeType: 'image/jpeg'
          }
        }
      ]
    });

    let rawText = response.text || '';
    rawText = rawText.replace(/```(?:json)?/gi, '').trim();

    // Parse JSON
    let data;
    try {
      data = JSON.parse(rawText);
    } catch (e) {
      const match = rawText.match(/\{.*?\}/s);
      if (match) {
        data = JSON.parse(match[0]);
      } else {
        throw new Error('No JSON block found in response');
      }
    }

    const validCategories = ['Infrastructure', 'Safety', 'Environment', 'Utilities', 'Other', 'Road', 'Water', 'Garbage', 'Electricity'];
    const validSeverities = ['Low', 'Medium', 'High', 'Critical'];

    let category = data.category || 'Other';
    let confidence = parseInt(data.confidence || '0', 10);

    if (category === 'Other' || confidence <= 0) {
      const fb = fallbackAnalysis(description);
      if (fb.category !== 'Other') {
        category = fb.category;
        confidence = fb.confidence;
        data.title = fb.title;
        data.ai_description = fb.ai_description;
        data.severity = fb.severity;
      } else if (confidence <= 0) {
        confidence = fb.confidence;
      }
    }

    return {
      category: validCategories.includes(category) ? category : 'Other',
      title: data.title || 'Civic issue reported',
      ai_description: data.ai_description || '',
      severity: validSeverities.includes(data.severity) ? data.severity : 'Medium',
      confidence: confidence
    };
  } catch (err) {
    console.error(`DEBUG: AI Analysis failed: ${err.message}. Falling back.`);
    return fallbackAnalysis(description);
  }
}

function generateFallbackPlan(category) {
  const cat = (category || '').toLowerCase();
  if (cat.includes('garbage')) {
    return {
      department: 'Solid Waste Management Division',
      eta: '24 Hours',
      cost_estimate: '₹2,000 - ₹5,000',
      steps: [
        '1. Dispatch municipal waste disposal vehicle to coordinates.',
        '2. Collect, clear, and load accumulated roadside garbage.',
        '3. Sanitize the cleared site using safe chemical disinfectant sprays.',
        '4. Log post-cleanup audit photo in the Smart City dashboard.'
      ],
      equipment: ['Garbage Tipper Truck', 'Shovels & Brooms', 'Site Disinfectant Spray']
    };
  }
  if (cat.includes('road')) {
    return {
      department: 'Public Works Department (PWD)',
      eta: '3 - 5 Days',
      cost_estimate: '₹15,000 - ₹35,000',
      steps: [
        '1. Place safety barriers and cones around the damaged road segment.',
        '2. Excavate the damaged topsoil and remove broken asphalt aggregates.',
        '3. Pour crushed limestone aggregate base and compact thoroughly.',
        '4. Pour hot mix asphalt, level the surface, and roll compact to street standard.'
      ],
      equipment: ['Asphalt Road Roller', 'Safety Traffic Cones', 'Hot Asphalt Mixer', 'Shovels']
    };
  }
  if (cat.includes('water')) {
    return {
      department: 'Jal Sansthan (Water & Drainage Division)',
      eta: '12 - 24 Hours',
      cost_estimate: '₹8,000 - ₹18,000',
      steps: [
        '1. Shut off the primary neighborhood water supply control valve.',
        '2. Excavate the pipeline trench to identify the leak point.',
        '3. Install structural pipe repair clamps or replace broken pipe joints.',
        '4. Restore supply lines, test connection pressure, and backfill the trench.'
      ],
      equipment: ['Submersible Sludge Pump', 'Pipeline Seal Clamps', 'Excavator', 'Wrench Kits']
    };
  }
  if (cat.includes('light') || cat.includes('electricity')) {
    return {
      department: 'State Electricity Board (SEB)',
      eta: '6 - 12 Hours',
      cost_estimate: '₹4,000 - ₹9,000',
      steps: [
        '1. Isolate and de-energize local transformer feed switch.',
        '2. Inspect overhead high-tension lines and streetlight ballast fuses.',
        '3. Re-string snapped cables or replace the blown high-voltage transformer fuses.',
        '4. Perform ground voltage tests and re-energize the network.'
      ],
      equipment: ['Aerial Bucket Truck', 'High Voltage Tester', 'Balast Fuses', 'Insulated Tools']
    };
  }
  return {
    department: 'Municipal General Works & Maintenance Division',
    eta: '48 Hours',
    cost_estimate: '₹3,000 - ₹7,000',
    steps: [
      '1. Dispatch a municipal assessment inspector to the coordinates.',
      '2. Determine general maintenance scope (clearing branches, paint, minor repairs).',
      '3. Execute general maintenance steps using standard crew.',
      '4. File close-out report in smart city records.'
    ],
    equipment: ['Maintenance Utility Van', 'Citizen Safety Warning Signs', 'Standard Toolbox']
  };
}

async function generateActionPlan(title, category, description, severity) {
  if (!aiClient) {
    return generateFallbackPlan(category);
  }
  const prompt = `Formulate a detailed, professional municipal remediation plan for this reported civic issue.
    
  Issue details:
  - Title: ${title}
  - Category: ${category}
  - Description: ${description}
  - Severity: ${severity}
  
  Return ONLY a valid JSON object matching this schema structure, with no markdown code blocks, no explanation:
  {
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
  }
  Return ONLY JSON.`;

  try {
    const response = await aiClient.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: prompt
    });

    let rawText = response.text || '';
    rawText = rawText.replace(/```(?:json)?/gi, '').trim();

    let data;
    try {
      data = JSON.parse(rawText);
    } catch (e) {
      const match = rawText.match(/\{.*?\}/s);
      if (match) {
        data = JSON.parse(match[0]);
      } else {
        throw new Error('No JSON block found in response');
      }
    }
    return data;
  } catch (err) {
    console.error(`DEBUG: Action plan generation failed: ${err.message}. Using fallback.`);
    return generateFallbackPlan(category);
  }
}

// Chatbot local helper
function localChatbotFallback(userMessage, issuesList) {
  const msg = userMessage.toLowerCase();
  const count = issuesList.length;
  if (msg.includes('hello') || msg.includes('hi')) {
    return 'Hello! I am HeroBot, your civic companion. I can help you analyze the reported issues in your community. Ask me about our stats or specific issues!';
  }
  if (/how many|count|total|number/i.test(msg)) {
    return `There are currently **${count}** civic issues reported in the database. You can explore them on the map or the community feed.`;
  }
  if (msg.includes('garbage') || msg.includes('trash')) {
    const items = issuesList.filter(i => (i.category || '').toLowerCase().includes('garbage'));
    if (items.length > 0) {
      return `Yes, there are **${items.length}** garbage issues reported. One of them is: **${items[0].title}** at severity level *${items[0].severity}*.`;
    }
    return "No garbage-related issues have been reported recently. If you see any, please report them using the 'Report' form!";
  }
  if (msg.includes('road') || msg.includes('pothole')) {
    const items = issuesList.filter(i => (i.category || '').toLowerCase().includes('road'));
    if (items.length > 0) {
      return `Yes, there are **${items.length}** road-related issues reported. One of them is: **${items[0].title}** (Severity: ${items[0].severity}).`;
    }
    return 'No road issues or potholes have been reported yet. Let me know if you spot any!';
  }
  if (msg.includes('water') || msg.includes('leak') || msg.includes('drain')) {
    const items = issuesList.filter(i => (i.category || '').toLowerCase().includes('water'));
    if (items.length > 0) {
      return `Yes, I see **${items.length}** water/drainage issues. For instance: **${items[0].title}** is marked as ${items[0].severity}.`;
    }
    return 'No water or drainage leakage issues are currently listed.';
  }
  return `I am HeroBot, your civic assistant. Currently, there are **${count}** issues reported on Community Hero. Ask me about 'road issues', 'garbage issues', or 'total reports' to check civic statistics!`;
}

async function chatWithHeroBot(userMessage, issuesList) {
  if (!aiClient) {
    return localChatbotFallback(userMessage, issuesList);
  }

  const summarizedIssues = issuesList.map(iss => ({
    title: iss.title || 'Civic Issue',
    category: iss.category || 'Other',
    severity: iss.severity || 'Medium',
    status: iss.status || 'Pending',
    upvotes: iss.upvotes || 0,
    verifications: iss.verifications || 0,
    reporter: iss.reporter_name || 'Anonymous',
    description: (iss.description || '').substring(0, 120)
  }));

  const contextStr = JSON.stringify(summarizedIssues, null, 2);
  const prompt = `You are HeroBot, the intelligent civic AI assistant for 'Community Hero'.
You help citizens and municipal officials analyze, coordinate, and understand the reported civic issues in their local area.

Here is the current state of reported issues (in JSON format):
${contextStr}

Guidelines:
1. Speak directly, professionally, and warmly.
2. Answer the user's query clearly, referencing specific issues from the list if relevant.
3. If they ask about statistics (e.g., how many issues, what is the most common issue, severe issues), compute it based on the JSON.
4. Keep the answer concise (under 150 words) and format in clean, readable markdown.
5. Do not make up or hallucinate issues that are not in the JSON list. If the user asks about something not present, tell them politely and invite them to report it.

User's message: "${userMessage}"
HeroBot response:`;

  try {
    const response = await aiClient.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: prompt
    });
    return (response.text || '').trim();
  } catch (err) {
    console.error(`DEBUG: Gemini chatbot call failed: ${err.message}. Using fallback.`);
    return localChatbotFallback(userMessage, issuesList);
  }
}

// --- API Router Handlers ---

// Secure cookies helper
function isRequestSecure(req) {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

// CORS & Map configuration
app.get('/api/config/maps-key', (req, res) => {
  return res.json({ key: GOOGLE_MAPS_API_KEY });
});

// Authentication endpoints
app.post('/api/auth/signup', rateLimiter('signup', 5, 60), checkHoneypot, async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ detail: 'Name, email, and password are required' });
    }
    const cleanName = (name || '').trim().replace(/<[^>]*>/g, '');
    if (cleanName.length < 1 || cleanName.length > 100) {
      return res.status(400).json({ detail: 'Name must be between 1 and 100 characters' });
    }
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ detail: 'Invalid email format' });
    }

    // Password strength check
    if (password.length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
      return res.status(400).json({ detail: 'Password must be at least 8 characters long, contain uppercase, lowercase, numbers, and special characters.' });
    }

    const existing = await usersCollection.findOne({ email: cleanEmail });
    if (existing) {
      return res.status(400).json({ detail: 'Email address is already registered' });
    }

    const password_hash = bcrypt.hashSync(password, 12);
    const newUser = {
      name: cleanName,
      email: cleanEmail,
      password_hash,
      role: 'user',
      status: 'active',
      failed_login_attempts: 0,
      lockout_until: null,
      session_version: 0,
      created_at: new Date()
    };
    await usersCollection.insertOne(newUser);
    return res.json({ message: 'Registration successful. You may now log in.' });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
});

app.post('/api/auth/login', rateLimiter('login', 5, 60), checkHoneypot, async (req, res) => {
  const startTime = Date.now();
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ detail: 'Email and password are required' });
    }
    const cleanEmail = (email || '').trim().toLowerCase();
    const user = await usersCollection.findOne({ email: cleanEmail });

    const targetHash = user ? user.password_hash : DUMMY_HASH;
    const passwordCorrect = bcrypt.compareSync(password, targetHash);

    if (user && user.lockout_until && new Date(user.lockout_until) > new Date()) {
      const remaining = Math.ceil((new Date(user.lockout_until) - new Date()) / 60000);
      return res.status(403).json({ detail: `Account is temporarily locked. Try again in ${remaining} minutes.` });
    }

    if (!user || !passwordCorrect) {
      if (user) {
        const attempts = (user.failed_login_attempts || 0) + 1;
        const update = { failed_login_attempts: attempts };
        if (attempts >= 5) {
          update.status = 'locked';
          update.lockout_until = new Date(Date.now() + 15 * 60 * 1000); // 15 mins
        }
        await usersCollection.updateOne({ _id: user._id }, { $set: update });
      }
      const elapsed = Date.now() - startTime;
      if (elapsed < 300) {
        await new Promise(r => setTimeout(r, 300 - elapsed));
      }
      return res.status(401).json({ detail: 'Invalid email or password' });
    }

    if (user.status !== 'active') {
      return res.status(403).json({ detail: 'Account is inactive or locked' });
    }

    // Reset login failures
    await usersCollection.updateOne({ _id: user._id }, { $set: { failed_login_attempts: 0, lockout_until: null } });

    // Generate JWT access & refresh tokens
    const userIdStr = user._id.toString();
    const jti = Math.random().toString(36).substring(2, 18) + Math.random().toString(36).substring(2, 18);

    const accessToken = jwt.sign({
      sub: userIdStr,
      role: user.role || 'user',
      session_version: user.session_version || 0
    }, JWT_SECRET, {
      expiresIn: `${ACCESS_TOKEN_EXPIRE_MINUTES}m`,
      issuer: 'communityhero-backend',
      audience: 'communityhero-client'
    });

    const refreshToken = jwt.sign({
      sub: userIdStr,
      jti: jti
    }, JWT_SECRET, {
      expiresIn: `${REFRESH_TOKEN_EXPIRE_DAYS}d`,
      issuer: 'communityhero-backend',
      audience: 'communityhero-client'
    });

    // Store refresh token
    const refreshExpire = new Date(Date.now() + REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60 * 1000);
    await refreshTokensCollection.insertOne({
      jti: jti,
      user_id: user._id,
      expires_at: refreshExpire,
      revoked: false
    });

    const secureCookie = ENV === 'production' || isRequestSecure(req);

    res.cookie('access_token', accessToken, {
      httpOnly: true,
      secure: secureCookie,
      sameSite: 'lax',
      maxAge: ACCESS_TOKEN_EXPIRE_MINUTES * 60 * 1000
    });

    res.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      secure: secureCookie,
      sameSite: 'lax',
      maxAge: REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60 * 1000
    });

    return res.json({
      id: userIdStr,
      name: user.name,
      email: user.email,
      role: user.role || 'user'
    });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
});

app.post('/api/auth/refresh', async (req, res) => {
  const token = req.cookies.refresh_token;
  if (!token) {
    return res.status(401).json({ detail: 'Refresh token missing' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET, {
      issuer: 'communityhero-backend',
      audience: 'communityhero-client'
    });
    const userIdStr = decoded.sub;
    const jti = decoded.jti;

    const storedToken = await refreshTokensCollection.findOne({ jti: jti });
    if (!storedToken || storedToken.revoked) {
      // Reuse alert: revoke all sessions
      await refreshTokensCollection.updateMany({ user_id: new ObjectId(userIdStr) }, { $set: { revoked: true } });
      await usersCollection.updateOne({ _id: new ObjectId(userIdStr) }, { $inc: { session_version: 1 } });
      res.clearCookie('access_token');
      res.clearCookie('refresh_token');
      return res.status(401).json({ detail: 'Token reuse detected. All sessions revoked.' });
    }

    // Revoke old token
    await refreshTokensCollection.updateOne({ jti: jti }, { $set: { revoked: true } });

    const user = await usersCollection.findOne({ _id: new ObjectId(userIdStr) });
    if (!user || user.status !== 'active') {
      return res.status(401).json({ detail: 'User account disabled or not found' });
    }

    // Generate new tokens
    const newJti = Math.random().toString(36).substring(2, 18) + Math.random().toString(36).substring(2, 18);
    const newAccessToken = jwt.sign({
      sub: userIdStr,
      role: user.role || 'user',
      session_version: user.session_version || 0
    }, JWT_SECRET, {
      expiresIn: `${ACCESS_TOKEN_EXPIRE_MINUTES}m`,
      issuer: 'communityhero-backend',
      audience: 'communityhero-client'
    });

    const newRefreshToken = jwt.sign({
      sub: userIdStr,
      jti: newJti
    }, JWT_SECRET, {
      expiresIn: `${REFRESH_TOKEN_EXPIRE_DAYS}d`,
      issuer: 'communityhero-backend',
      audience: 'communityhero-client'
    });

    const refreshExpire = new Date(Date.now() + REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60 * 1000);
    await refreshTokensCollection.insertOne({
      jti: newJti,
      user_id: user._id,
      expires_at: refreshExpire,
      revoked: false
    });

    const secureCookie = ENV === 'production' || isRequestSecure(req);

    res.cookie('access_token', newAccessToken, {
      httpOnly: true,
      secure: secureCookie,
      sameSite: 'lax',
      maxAge: ACCESS_TOKEN_EXPIRE_MINUTES * 60 * 1000
    });

    res.cookie('refresh_token', newRefreshToken, {
      httpOnly: true,
      secure: secureCookie,
      sameSite: 'lax',
      maxAge: REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60 * 1000
    });

    return res.json({ status: 'success' });
  } catch (err) {
    return res.status(401).json({ detail: 'Invalid refresh token' });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  const token = req.cookies.refresh_token;
  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET, {
        issuer: 'communityhero-backend',
        audience: 'communityhero-client',
        ignoreExpiration: true
      });
      if (decoded.jti) {
        await refreshTokensCollection.updateOne({ jti: decoded.jti }, { $set: { revoked: true } });
      }
    } catch (e) {}
  }
  res.clearCookie('access_token');
  res.clearCookie('refresh_token');
  return res.json({ message: 'Logout successful' });
});

app.get('/api/auth/me', getCurrentUser, (req, res) => {
  return res.json({
    id: req.user._id.toString(),
    name: req.user.name,
    email: req.user.email,
    role: req.user.role || 'user'
  });
});

app.post('/api/auth/forgot-password', rateLimiter('forgot-password', 5, 60), checkHoneypot, async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ detail: 'Email is required' });
    }
    const cleanEmail = email.trim().toLowerCase();
    const user = await usersCollection.findOne({ email: cleanEmail });
    if (user) {
      const resetToken = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
      const resetExpire = new Date(Date.now() + 15 * 60 * 1000); // 15 mins
      await usersCollection.updateOne({ _id: user._id }, {
        $set: {
          reset_token: resetToken,
          reset_token_expires_at: resetExpire
        }
      });
      console.log(`[SECURITY] Password reset token generated for ${cleanEmail}: ${resetToken}`);
    }
    return res.json({ message: 'If the email address is registered, a password reset token has been printed in the server logs.' });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
});

app.post('/api/auth/reset-password', rateLimiter('reset-password', 5, 60), checkHoneypot, async (req, res) => {
  try {
    const { token, new_password } = req.body;
    if (!token || !new_password) {
      return res.status(400).json({ detail: 'Token and new password are required' });
    }
    const user = await usersCollection.findOne({
      reset_token: token.trim(),
      reset_token_expires_at: { $gt: new Date() }
    });
    if (!user) {
      return res.status(400).json({ detail: 'Invalid or expired reset token' });
    }

    // Password strength check
    if (new_password.length < 8 || !/[A-Z]/.test(new_password) || !/[a-z]/.test(new_password) || !/[0-9]/.test(new_password) || !/[!@#$%^&*(),.?":{}|<>]/.test(new_password)) {
      return res.status(400).json({ detail: 'Password must be at least 8 characters long, contain uppercase, lowercase, numbers, and special characters.' });
    }

    const hashed_pw = bcrypt.hashSync(new_password, 12);

    await refreshTokensCollection.updateMany({ user_id: user._id }, { $set: { revoked: true } });
    await usersCollection.updateOne({ _id: user._id }, {
      $set: {
        password_hash: hashed_pw,
        session_version: (user.session_version || 0) + 1
      },
      $unset: {
        reset_token: '',
        reset_token_expires_at: ''
      }
    });

    console.log(`[SECURITY] Password reset successfully for ${user.email}`);
    return res.json({ message: 'Password reset successful. You may now log in with your new password.' });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
});

// Issues endpoints
app.post('/api/issues', rateLimiter('create_issue', 3, 60), getOptionalUser, upload.single('image'), checkHoneypot, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ detail: 'Image file is required.' });
    }
    const description = req.body.description || '';
    if (description.length < 10 || description.length > 1000) {
      return res.status(400).json({ detail: 'Description must be between 10 and 1000 characters.' });
    }

    const lat = parseFloat(req.body.lat);
    const lng = parseFloat(req.body.lng);
    if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ detail: 'Invalid GPS coordinates.' });
    }

    let reporterName = 'Guest Reporter';
    let userId = 'guest';

    if (req.user) {
      reporterName = req.user.name;
      userId = req.user._id.toString();
    }

    // Process image with Gemini
    const filePath = req.file.path;
    const aiData = await analyzeCivicIssueImage(filePath, description);

    const relativeUrlPath = `/uploads/${path.basename(filePath)}`;

    const newIssue = {
      description,
      reporter_name: reporterName,
      user_id: userId,
      location: { lat, lng },
      image_url: relativeUrlPath,
      status: 'Pending',
      upvotes: 0,
      verifications: 0,
      upvoted_by: [],
      verified_by: [],
      created_at: new Date(),

      // AI attributes
      category: aiData.category || 'Other',
      severity: aiData.severity || 'Medium',
      title: aiData.title || 'Civic issue reported',
      ai_description: aiData.ai_description || '',
      confidence: aiData.confidence || 0
    };

    const result = await issuesCollection.insertOne(newIssue);
    const created = await issuesCollection.findOne({ _id: result.insertedId });
    return res.json(formatIssue(created));
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
});

app.get('/api/issues', rateLimiter('get_all_issues', 60, 60), async (req, res) => {
  try {
    const list = await issuesCollection.find().sort({ created_at: -1 }).limit(100).toArray();
    return res.json(list.map(formatIssue));
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
});

app.get('/api/issues/:id', async (req, res) => {
  try {
    const idStr = req.params.id;
    if (!ObjectId.isValid(idStr)) {
      return res.status(400).json({ detail: 'Invalid issue ID' });
    }
    const issue = await issuesCollection.findOne({ _id: new ObjectId(idStr) });
    if (!issue) {
      return res.status(404).json({ detail: 'Issue not found' });
    }
    return res.json(formatIssue(issue));
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
});

app.patch('/api/issues/:id/upvote', rateLimiter('upvote_issue', 15, 60), getCurrentUser, async (req, res) => {
  try {
    const idStr = req.params.id;
    if (!ObjectId.isValid(idStr)) {
      return res.status(400).json({ detail: 'Invalid issue ID' });
    }
    const userIdStr = req.user._id.toString();

    const result = await issuesCollection.findOneAndUpdate(
      { _id: new ObjectId(idStr), upvoted_by: { $ne: userIdStr } },
      {
        $inc: { upvotes: 1 },
        $push: { upvoted_by: userIdStr }
      },
      { returnDocument: 'after' }
    );

    if (!result) {
      const exists = await issuesCollection.findOne({ _id: new ObjectId(idStr) });
      if (!exists) {
        return res.status(404).json({ detail: 'Issue not found' });
      }
      return res.status(400).json({ detail: 'User already upvoted this issue' });
    }

    return res.json(formatIssue(result));
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
});

app.patch('/api/issues/:id/verify', rateLimiter('verify_issue', 15, 60), getCurrentUser, async (req, res) => {
  try {
    const idStr = req.params.id;
    if (!ObjectId.isValid(idStr)) {
      return res.status(400).json({ detail: 'Invalid issue ID' });
    }
    const userIdStr = req.user._id.toString();

    const result = await issuesCollection.findOneAndUpdate(
      { _id: new ObjectId(idStr), verified_by: { $ne: userIdStr } },
      {
        $inc: { verifications: 1 },
        $push: { verified_by: userIdStr }
      },
      { returnDocument: 'after' }
    );

    if (!result) {
      const exists = await issuesCollection.findOne({ _id: new ObjectId(idStr) });
      if (!exists) {
        return res.status(404).json({ detail: 'Issue not found' });
      }
      return res.status(400).json({ detail: 'User already verified this issue' });
    }

    return res.json(formatIssue(result));
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
});

app.patch('/api/issues/:id/status', requireRole(['staff', 'admin']), async (req, res) => {
  try {
    const idStr = req.params.id;
    if (!ObjectId.isValid(idStr)) {
      return res.status(400).json({ detail: 'Invalid issue ID' });
    }
    const { status } = req.body;
    const allowed = ['Pending', 'Verified', 'In Progress', 'Resolved', 'Rejected'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ detail: 'Invalid status value' });
    }

    const result = await issuesCollection.findOneAndUpdate(
      { _id: new ObjectId(idStr) },
      { $set: { status: status } },
      { returnDocument: 'after' }
    );
    if (!result) {
      return res.status(404).json({ detail: 'Issue not found' });
    }
    return res.json(formatIssue(result));
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
});

app.delete('/api/issues/:id', getCurrentUser, async (req, res) => {
  try {
    const idStr = req.params.id;
    if (!ObjectId.isValid(idStr)) {
      return res.status(400).json({ detail: 'Invalid issue ID' });
    }
    const issue = await issuesCollection.findOne({ _id: new ObjectId(idStr) });
    if (!issue) {
      return res.status(404).json({ detail: 'Issue not found' });
    }

    const isOwner = issue.user_id === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ detail: 'Unauthorized. You do not have permission to delete this report.' });
    }

    await issuesCollection.deleteOne({ _id: new ObjectId(idStr) });
    return res.json({ message: 'Issue deleted successfully' });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
});

app.get('/api/issues/:id/action-plan', async (req, res) => {
  try {
    const idStr = req.params.id;
    if (!ObjectId.isValid(idStr)) {
      return res.status(400).json({ detail: 'Invalid issue ID' });
    }
    const issue = await issuesCollection.findOne({ _id: new ObjectId(idStr) });
    if (!issue) {
      return res.status(404).json({ detail: 'Issue not found' });
    }

    if (issue.action_plan) {
      return res.json(issue.action_plan);
    }

    const plan = await generateActionPlan(
      issue.title || 'Civic issue',
      issue.category || 'Other',
      issue.description || '',
      issue.severity || 'Medium'
    );

    await issuesCollection.updateOne({ _id: issue._id }, { $set: { action_plan: plan } });
    return res.json(plan);
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
});

// Chatbot endpoint
app.post('/api/chatbot', rateLimiter('chatbot', 10, 60), async (req, res) => {
  try {
    const { message } = req.body;
    if (!message) {
      return res.status(400).json({ detail: 'Message cannot be empty' });
    }
    const cleanMsg = (message || '').trim().substring(0, 1000);
    const list = await issuesCollection.find().limit(200).toArray();
    const reply = await chatWithHeroBot(cleanMsg, list);
    return res.json({ reply });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
});

// Health check
app.get('/health', async (req, res) => {
  try {
    // Ping DB
    await db.command({ ping: 1 });
    return res.json({ status: 'healthy', database: 'connected' });
  } catch (err) {
    return res.status(503).json({ status: 'unhealthy', database: `error: ${err.message}` });
  }
});

// Fallback for SPA (route other requests to index.html if needed, or simple wildcard static)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'frontend', 'index.html'));
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[UNCAUGHT ERROR]', err);
  res.status(500).json({ detail: `An internal server error occurred: ${err.message}` });
});

// Initialize and Listen
initDb().then(() => {
  app.listen(PORT, () => {
    console.log(`Server is running in ${ENV} mode on port ${PORT}`);
  });
});
