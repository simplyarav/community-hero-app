/**
 * Community Hero AI Chatbot & Action Plan Modal Manager
 * Dynamically injects premium UI overlay widgets and handles interactive logic.
 */

// Dynamic Injections on DOM Load
document.addEventListener("DOMContentLoaded", () => {
    injectGlobalChatbotStyles();
    injectHeroBotMarkup();
    injectActionPlanModalMarkup();
    injectAuthModalMarkup();
    syncAuthProfile();
    injectLenisSmoothScroll();
    bindStickyNavbar();
});
// 0. Inject Lenis Smooth Scroll and Sticky Nav
function injectLenisSmoothScroll() {
    const script = document.createElement('script');
    script.src = "https://unpkg.com/lenis@1.1.13/dist/lenis.min.js";
    script.onload = () => {
        const lenis = new Lenis({
            duration: 1.2,
            easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
            smooth: true
        });

        function raf(time) {
            lenis.raf(time);
            requestAnimationFrame(raf);
        }
        requestAnimationFrame(raf);
    };
    document.head.appendChild(script);
}

function bindStickyNavbar() {
    const header = document.querySelector('header');
    if (!header) return;
    
    // Set explicit transitions for background properties only, avoiding layout transform animations on load
    header.style.transition = 'background-color 0.5s ease, backdrop-filter 0.5s ease, -webkit-backdrop-filter 0.5s ease, border-color 0.5s ease, box-shadow 0.5s ease';
    
    window.addEventListener('scroll', () => {
        if (window.scrollY > 40) {
            // Apply frosted glass effect
            header.style.backgroundColor = 'rgba(6, 8, 20, 0.85)';
            header.style.backdropFilter = 'blur(16px)';
            header.style.WebkitBackdropFilter = 'blur(16px)';
            header.style.borderBottom = '1px solid rgba(0, 240, 255, 0.1)';
            header.style.boxShadow = '0 10px 30px rgba(0,0,0,0.5)';
        } else {
            // Revert to transparent
            header.style.backgroundColor = 'transparent';
            header.style.backdropFilter = 'none';
            header.style.WebkitBackdropFilter = 'none';
            header.style.borderBottom = '1px solid transparent';
            header.style.boxShadow = 'none';
        }
    });
}

// 1. Inject CSS Styles Dynamically to avoid breaking current styles.css
function injectGlobalChatbotStyles() {
    const styleTag = document.createElement("style");
    styleTag.id = "herobot-injected-styles";
    styleTag.textContent = `
        /* Force readable glass inputs globally to override Tailwind Forms white backgrounds */
        .glass-input {
            background-color: #0b0f19 !important;
            color: #ffffff !important;
            border: 1px solid rgba(0, 240, 255, 0.2) !important;
        }
        .glass-input::placeholder {
            color: rgba(148, 163, 184, 0.4) !important;
        }
        .glass-input:focus {
            border-color: #00f0ff !important;
            box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.7), 0 0 12px rgba(0, 240, 255, 0.2) !important;
        }

        /* Chatbot Bubble */
        .herobot-bubble {
            position: fixed;
            bottom: 24px;
            right: 24px;
            width: 56px;
            height: 56px;
            border-radius: 50%;
            background: linear-gradient(135deg, #00f0ff 0%, #3b82f6 100%);
            box-shadow: 0 8px 30px rgba(0, 240, 255, 0.4), 0 0 0 4px rgba(0, 240, 255, 0.15);
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            z-index: 9999;
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }
        @media (max-width: 768px) {
            .herobot-bubble {
                bottom: 96px !important;
                right: 16px !important;
            }
        }
        .herobot-bubble:hover {
            transform: scale(1.1) rotate(5deg);
            box-shadow: 0 12px 40px rgba(0, 240, 255, 0.6), 0 0 0 6px rgba(0, 240, 255, 0.25);
        }
        .herobot-bubble-dot {
            position: absolute;
            top: 2px;
            right: 2px;
            width: 12px;
            height: 12px;
            background-color: #ff007f;
            border: 2px solid #060814;
            border-radius: 50%;
            animation: pulse-dot 1.5s infinite;
        }
        @keyframes pulse-dot {
            0% { transform: scale(0.9); opacity: 1; }
            50% { transform: scale(1.2); opacity: 0.7; }
            100% { transform: scale(0.9); opacity: 1; }
        }

        /* HeroBot Drawer Panel */
        .herobot-drawer {
            position: fixed;
            top: 0;
            right: -420px;
            width: 400px;
            height: 100vh;
            background: rgba(8, 13, 34, 0.96);
            backdrop-filter: blur(24px);
            -webkit-backdrop-filter: blur(24px);
            border-left: 1px solid rgba(0, 240, 255, 0.15);
            box-shadow: -15px 0 40px rgba(0, 0, 0, 0.6);
            z-index: 10000;
            transition: right 0.4s cubic-bezier(0.25, 0.8, 0.25, 1);
            display: flex;
            flex-direction: column;
        }
        .herobot-drawer.active {
            right: 0;
        }
        @media (max-width: 480px) {
            .herobot-drawer {
                width: 100vw;
                right: -100vw;
            }
        }

        /* Action Plan Modal */
        .plan-modal {
            position: fixed;
            inset: 0;
            background: rgba(4, 6, 15, 0.85);
            backdrop-filter: blur(16px);
            -webkit-backdrop-filter: blur(16px);
            z-index: 10002;
            display: flex;
            align-items: center;
            justify-content: center;
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.3s ease;
            padding: 1rem;
        }
        .plan-modal.active {
            opacity: 1;
            pointer-events: auto;
        }
        
        /* Markdown list style fixes */
        .bot-msg-ul {
            list-style-type: disc !important;
            padding-left: 1.25rem !important;
            margin-top: 0.5rem !important;
            margin-bottom: 0.5rem !important;
        }
        .bot-msg-li {
            margin-bottom: 0.25rem !important;
        }
    `;
    document.head.appendChild(styleTag);
}

// 2. Inject HeroBot Chat Drawer panel and floating trigger bubble
function injectHeroBotMarkup() {
    // Floating Bubble
    const bubble = document.createElement("div");
    bubble.className = "herobot-bubble";
    bubble.onclick = () => toggleHeroBot();
    bubble.innerHTML = `
        <span class="herobot-bubble-dot"></span>
        <span class="material-symbols-outlined text-white text-2xl" style="font-variation-settings: 'FILL' 1;">smart_toy</span>
    `;
    document.body.appendChild(bubble);

    // Chat Drawer
    const drawer = document.createElement("div");
    drawer.id = "herobotDrawer";
    drawer.className = "herobot-drawer";
    drawer.innerHTML = `
        <!-- Drawer Header -->
        <div class="p-5 border-b border-white/10 flex items-center justify-between bg-[#060814]/40">
            <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-full bg-neon-cyan/15 border border-neon-cyan/30 flex items-center justify-center text-neon-cyan shadow-[0_0_10px_rgba(0,240,255,0.2)]">
                    <span class="material-symbols-outlined text-xl" style="font-variation-settings: 'FILL' 1;">smart_toy</span>
                </div>
                <div>
                    <h3 class="font-extrabold text-sm text-white tracking-tight leading-none">HeroBot AI</h3>
                    <div class="flex items-center gap-1.5 mt-1">
                        <span class="w-1.5 h-1.5 rounded-full bg-status-resolved glow-pulse"></span>
                        <span class="text-[8px] font-black uppercase tracking-widest text-[#10b981]">Civic Assistant</span>
                    </div>
                </div>
            </div>
            <button onclick="toggleHeroBot()" class="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-text-muted hover:text-white hover:bg-white/10 transition-all">
                <span class="material-symbols-outlined text-lg">close</span>
            </button>
        </div>

        <!-- Conversation Logs Area -->
        <div class="flex-grow overflow-y-auto p-5 space-y-4 no-scrollbar" id="herobotChatLogs">
            <!-- Initial Chat Greeting -->
            <div class="flex items-start gap-3">
                <div class="w-7 h-7 rounded-full bg-white/5 border border-white/5 flex items-center justify-center text-neon-cyan text-xs shrink-0 mt-0.5">HB</div>
                <div class="bg-white/5 rounded-2xl rounded-tl-none p-3.5 border border-white/5 text-xs text-text-main max-w-[82%] leading-relaxed">
                    Hello! I am <strong>HeroBot</strong>, your India-wide civic AI companion. 🤖
                    <br><br>
                    I read live civic reports directly from our national databases. Try asking me:
                    <ul class="bot-msg-ul">
                        <li class="bot-msg-li">• <em>"How many issues are reported?"</em></li>
                        <li class="bot-msg-li">• <em>"Are there any water leaks nearby?"</em></li>
                        <li class="bot-msg-li">• <em>"Show me severe road complaints."</em></li>
                    </ul>
                </div>
            </div>
        </div>

        <!-- Chat Input Form -->
        <div class="p-4 border-t border-white/10 bg-[#060814]/40">
            <div class="flex items-center gap-2 relative">
                <input type="text" id="herobotMsgInput" placeholder="Ask HeroBot about live civic stats..." class="glass-input flex-grow text-xs rounded-xl px-4 py-3 text-white border border-white/10 outline-none w-full pr-12 focus:border-neon-cyan transition-all"/>
                <button id="herobotSendBtn" class="absolute right-1.5 top-1.5 w-9 h-9 rounded-lg bg-neon-cyan text-[#060814] flex items-center justify-center hover:opacity-95 transition-all">
                    <span class="material-symbols-outlined text-lg">send</span>
                </button>
            </div>
            <p class="text-[8px] text-center text-text-muted mt-2 tracking-wide uppercase font-black">Powered by Gemini 2.0 Flash</p>
        </div>
    `;
    document.body.appendChild(drawer);

    // Bind Chat Input Events
    const sendBtn = drawer.querySelector("#herobotSendBtn");
    const msgInput = drawer.querySelector("#herobotMsgInput");
    
    sendBtn.addEventListener("click", () => sendHeroBotMessage());
    msgInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            sendHeroBotMessage();
        }
    });
}

// 3. Inject Action Plan Modal Markup
function injectActionPlanModalMarkup() {
    const modal = document.createElement("div");
    modal.id = "actionPlanModal";
    modal.className = "plan-modal";
    modal.innerHTML = `
        <div class="glass-panel w-full max-w-lg rounded-3xl p-6 border border-neon-cyan/20 shadow-[0_20px_50px_rgba(0,0,0,0.6)] relative overflow-hidden flex flex-col max-h-[90vh]">
            <!-- Header -->
            <div class="flex items-center justify-between border-b border-white/10 pb-3 shrink-0">
                <div class="flex items-center gap-2">
                    <span class="material-symbols-outlined text-neon-cyan">engineering</span>
                    <h2 class="font-extrabold text-white text-sm uppercase tracking-wider">AI Remediation Plan</h2>
                </div>
                <button onclick="closeActionPlanModal()" class="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-text-muted hover:text-white hover:bg-white/10 transition-all">
                    <span class="material-symbols-outlined text-lg">close</span>
                </button>
            </div>

            <!-- Loader -->
            <div id="planModalLoader" class="flex flex-col items-center justify-center py-20 text-center shrink-0">
                <div class="spinner"></div>
                <p class="text-xs text-text-muted mt-2">Consulting municipal intelligence records...</p>
            </div>

            <!-- Content Area (Scrollable) -->
            <div id="planModalContent" class="overflow-y-auto pr-1 py-4 space-y-4 hidden flex-grow no-scrollbar">
                <!-- Meta data grids -->
                <div class="grid grid-cols-3 gap-2 text-center">
                    <div class="bg-white/5 border border-white/5 p-2.5 rounded-xl">
                        <div class="text-[8px] font-black uppercase text-text-muted tracking-wider">Department</div>
                        <div id="planDept" class="text-[10px] font-extrabold text-white mt-1 truncate">PWD</div>
                    </div>
                    <div class="bg-white/5 border border-white/5 p-2.5 rounded-xl">
                        <div class="text-[8px] font-black uppercase text-text-muted tracking-wider">Remediation ETA</div>
                        <div id="planEta" class="text-[10px] font-extrabold text-neon-cyan mt-1 truncate">3 - 5 Days</div>
                    </div>
                    <div class="bg-white/5 border border-white/5 p-2.5 rounded-xl">
                        <div class="text-[8px] font-black uppercase text-text-muted tracking-wider">Estimated Budget</div>
                        <div id="planCost" class="text-[10px] font-extrabold text-neon-pink mt-1 truncate">₹25,000</div>
                    </div>
                </div>

                <!-- Remediation Steps Checklist -->
                <div>
                    <h4 class="text-[10px] font-black uppercase text-neon-cyan tracking-widest mb-2 flex items-center gap-1">
                        <span class="material-symbols-outlined text-xs">playlist_add_check</span> Work Remediation Checklist
                    </h4>
                    <div id="planStepsList" class="space-y-2 text-xs text-text-main">
                        <!-- steps -->
                    </div>
                </div>

                <!-- Machinery & Materials list -->
                <div>
                    <h4 class="text-[10px] font-black uppercase text-neon-cyan tracking-widest mb-2 flex items-center gap-1">
                        <span class="material-symbols-outlined text-xs">build</span> Tools & Equipment Required
                    </h4>
                    <div id="planEquipmentTags" class="flex flex-wrap gap-2">
                        <!-- Equipment tags -->
                    </div>
                </div>
            </div>
            
            <div class="border-t border-white/10 pt-3 shrink-0 flex items-center justify-between text-[8px] font-bold text-text-muted uppercase tracking-wider">
                <span>Verified City Telemetry</span>
                <span class="text-neon-cyan">Gemini Core Plan</span>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

// --- Toggle Handlers ---
function toggleHeroBot() {
    const drawer = document.getElementById("herobotDrawer");
    if (!drawer) return;
    drawer.classList.toggle("active");
}

// --- Chatbot Messaging ---
async function sendHeroBotMessage() {
    const input = document.getElementById("herobotMsgInput");
    const sendBtn = document.getElementById("herobotSendBtn");
    const logs = document.getElementById("herobotChatLogs");
    const userText = (input.value || "").trim();
    
    if (!userText) return;

    // 1. Add User message to log
    appendChatMessage("user", userText);
    input.value = "";
    input.disabled = true;
    sendBtn.disabled = true;

    // 2. Add temporary bot thinking loader
    const loaderId = appendChatLoader();

    try {
        // 3. Make POST call to chatbot endpoint
        const response = await fetch(`${CONFIG.API_BASE_URL}/chatbot`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: userText })
        });
        
        const data = await response.json();
        
        // Remove thinking loader
        removeChatLoader(loaderId);
        
        if (!response.ok) {
            throw new Error(data.detail || "Server error");
        }

        // 4. Add Bot reply
        appendChatMessage("bot", data.reply);

    } catch (error) {
        removeChatLoader(loaderId);
        appendChatMessage("bot", `Failed to get response from HeroBot. Error: ${error.message}. Make sure backend server is active.`);
    } finally {
        input.disabled = false;
        sendBtn.disabled = false;
        input.focus();
    }
}

function appendChatMessage(sender, text) {
    const logs = document.getElementById("herobotChatLogs");
    const messageNode = document.createElement("div");
    messageNode.className = "flex items-start gap-3";
    
    if (sender === "user") {
        messageNode.innerHTML = `
            <div class="flex-grow"></div>
            <div class="bg-neon-cyan/15 rounded-2xl rounded-tr-none p-3.5 border border-neon-cyan/25 text-xs text-neon-cyan max-w-[82%] leading-relaxed font-medium">
                ${escapeHtmlForChat(text)}
            </div>
            <div class="w-7 h-7 rounded-full bg-neon-cyan/20 border border-neon-cyan/30 flex items-center justify-center text-neon-cyan text-[10px] font-extrabold shrink-0 mt-0.5">ME</div>
        `;
    } else {
        messageNode.innerHTML = `
            <div class="w-7 h-7 rounded-full bg-white/5 border border-white/5 flex items-center justify-center text-neon-cyan text-[10px] font-extrabold shrink-0 mt-0.5">HB</div>
            <div class="bg-white/5 rounded-2xl rounded-tl-none p-3.5 border border-white/5 text-xs text-text-main max-w-[82%] leading-relaxed">
                ${formatBotMarkdown(text)}
            </div>
        `;
    }
    
    logs.appendChild(messageNode);
    // Auto scroll to bottom
    logs.scrollTop = logs.scrollHeight;
}

function appendChatLoader() {
    const logs = document.getElementById("herobotChatLogs");
    const loaderId = "loader_" + Date.now();
    const node = document.createElement("div");
    node.id = loaderId;
    node.className = "flex items-start gap-3";
    node.innerHTML = `
        <div class="w-7 h-7 rounded-full bg-white/5 border border-white/5 flex items-center justify-center text-neon-cyan text-[10px] font-extrabold shrink-0 mt-0.5">HB</div>
        <div class="bg-white/5 rounded-2xl rounded-tl-none p-3.5 border border-white/5 text-xs text-text-muted flex items-center gap-1.5 max-w-[82%]">
            <span class="w-1.5 h-1.5 rounded-full bg-neon-cyan animate-bounce"></span>
            <span class="w-1.5 h-1.5 rounded-full bg-neon-cyan animate-bounce" style="animation-delay: 0.2s;"></span>
            <span class="w-1.5 h-1.5 rounded-full bg-neon-cyan animate-bounce" style="animation-delay: 0.4s;"></span>
        </div>
    `;
    logs.appendChild(node);
    logs.scrollTop = logs.scrollHeight;
    return loaderId;
}

function removeChatLoader(loaderId) {
    const el = document.getElementById(loaderId);
    if (el) el.remove();
}

function escapeHtmlForChat(str) {
    if (!str) return "";
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Simple client-side Markdown formatter for bot messages
function formatBotMarkdown(text) {
    if (!text) return "";
    let html = escapeHtmlForChat(text);
    
    // Replace strong tags (**text**)
    html = html.replace(/\*\*(.*?)\*\"/g, '<strong>$1</strong>');
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    
    // Replace italic tags (*text*)
    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
    
    // Replace list items (* text or - text)
    const lines = html.split("\n");
    let inList = false;
    for (let i = 0; i < lines.length; i++) {
        let line = lines[i].trim();
        if (line.startsWith("- ") || line.startsWith("* ") || line.startsWith("• ")) {
            let clean = line.replace(/^[-*•]\s+/, "");
            lines[i] = `<li class="bot-msg-li">${clean}</li>`;
            if (!inList) {
                lines[i] = `<ul class="bot-msg-ul">` + lines[i];
                inList = true;
            }
        } else {
            if (inList) {
                lines[i - 1] = lines[i - 1] + `</ul>`;
                inList = false;
            }
        }
    }
    if (inList) {
        lines[lines.length - 1] = lines[lines.length - 1] + `</ul>`;
    }
    
    html = lines.join("\n");
    
    // Replace double line breaks with paragraph spacers, single line breaks with <br>
    html = html.replace(/\n\n/g, '<div class="h-2"></div>');
    html = html.replace(/\n/g, '<br>');
    
    return html;
}

// --- Action Plan Modal Controllers ---
async function openActionPlanModal(issueId) {
    const modal = document.getElementById("actionPlanModal");
    const loader = document.getElementById("planModalLoader");
    const content = document.getElementById("planModalContent");

    if (!modal) return;
    modal.classList.add("active");
    loader.classList.remove("hidden");
    content.classList.add("hidden");
    document.body.style.overflow = "hidden";

    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/issues/${issueId}/action-plan`);
        const plan = await response.json();
        
        if (!response.ok) {
            throw new Error(plan.detail || "Unable to retrieve AI remediation roadmap");
        }

        // Fill Plan content
        document.getElementById("planDept").textContent = plan.department || "Municipal Works";
        document.getElementById("planDept").title = plan.department || "";
        document.getElementById("planEta").textContent = plan.eta || "48 Hours";
        document.getElementById("planCost").textContent = plan.cost_estimate || "₹5,000";

        // Fill checklist steps
        const stepsContainer = document.getElementById("planStepsList");
        stepsContainer.innerHTML = "";
        const steps = plan.steps || [];
        if (steps.length === 0) {
            stepsContainer.innerHTML = `<div class="text-text-muted italic">No steps returned by assessor.</div>`;
        } else {
            steps.forEach(step => {
                const row = document.createElement("div");
                row.className = "flex items-start gap-2.5 bg-white/5 p-2 rounded-lg border border-white/5 hover:border-neon-cyan/20 transition-all";
                row.innerHTML = `
                    <span class="material-symbols-outlined text-neon-cyan text-sm mt-0.5">check_box_outline_blank</span>
                    <span class="leading-normal">${escapeHtmlForChat(step)}</span>
                `;
                stepsContainer.appendChild(row);
            });
        }

        // Fill equipment tags
        const tagsContainer = document.getElementById("planEquipmentTags");
        tagsContainer.innerHTML = "";
        const tools = plan.equipment || [];
        if (tools.length === 0) {
            tagsContainer.innerHTML = `<span class="text-text-muted italic text-[10px]">Standard repair toolbox.</span>`;
        } else {
            tools.forEach(tool => {
                const tag = document.createElement("span");
                tag.className = "text-[9px] font-black uppercase tracking-wider px-2.5 py-1 bg-white/5 border border-white/10 rounded-full text-text-main shadow-inner";
                tag.textContent = tool;
                tagsContainer.appendChild(tag);
            });
        }

        loader.classList.add("hidden");
        content.classList.remove("hidden");

    } catch (error) {
        loader.classList.add("hidden");
        const stepsContainer = document.getElementById("planStepsList");
        stepsContainer.innerHTML = `
            <div class="text-center py-6 text-status-reported">
                <span class="material-symbols-outlined text-3xl">error</span>
                <p class="text-xs font-bold mt-2">Error Syncing AI Action Plan</p>
                <p class="text-[10px] text-text-muted mt-1 font-medium">${error.message}</p>
            </div>
        `;
        content.classList.remove("hidden");
    }
}

function closeActionPlanModal() {
    const modal = document.getElementById("actionPlanModal");
    if (modal) {
        modal.classList.remove("active");
        document.body.style.overflow = "";
    }
}

// Global 3D Interactive Visual Enhancements
document.addEventListener("DOMContentLoaded", () => {
    // 1. Inject Global Premium CSS Styles
    const styleEl = document.createElement("style");
    styleEl.textContent = `
        /* 3D Page Entrance Animations */
        @keyframes pageReveal3D {
            0% {
                transform: translateY(20px) rotateX(4deg) scale3d(0.99, 0.99, 0.99);
                opacity: 0;
            }
            100% {
                transform: translateY(0) rotateX(0deg) scale3d(1, 1, 1);
                opacity: 1;
            }
        }
        
        @keyframes springReveal {
            0% {
                transform: translateY(25px) scale(0.97);
                opacity: 0;
            }
            60% {
                transform: translateY(-2px) scale(1.002);
            }
            100% {
                transform: translateY(0) scale(1);
                opacity: 1;
            }
        }
        
        .reveal-item {
            opacity: 0;
            transform: translateY(25px) scale(0.97);
            animation: springReveal 0.65s cubic-bezier(0.16, 1, 0.3, 1) forwards;
            will-change: transform, opacity;
        }

        #telemetryBgCanvas {
            position: fixed;
            top: 0;
            left: 0;
            width: 100vw;
            height: 100vh;
            z-index: 0;
            pointer-events: none;
            opacity: 0.5;
            will-change: transform;
        }
        
        .card-sheen-overlay {
            position: absolute;
            inset: 0;
            pointer-events: none;
            z-index: 5;
            background: radial-gradient(circle at var(--sheen-x, 50%) var(--sheen-y, 50%), rgba(0, 240, 255, 0.12) 0%, transparent 65%);
            mix-blend-mode: screen;
            border-radius: inherit;
            opacity: 0;
            transition: opacity 0.3s ease;
        }
        
        .glass-panel:hover .card-sheen-overlay,
        .card-lift:hover .card-sheen-overlay,
        .card-lift-3d:hover .card-sheen-overlay {
            opacity: 1;
        }
        
        /* Interactive Nav transitions */
        .nav-link {
            transition: color 0.3s, text-shadow 0.3s;
        }

        /* Clean transition and non-3D hover scale/lift for cards with GPU acceleration */
        .glass-panel, .card-lift, .card-lift-3d {
            transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.35s ease, border-color 0.35s ease !important;
            will-change: transform, box-shadow;
            backface-visibility: hidden;
            -webkit-backface-visibility: hidden;
        }
        .glass-panel:hover, .card-lift:hover, .card-lift-3d:hover {
            transform: translateY(-4px) scale(1.012) !important;
            box-shadow: 0 15px 35px rgba(0, 240, 255, 0.08), inset 1px 1px 0 rgba(255, 255, 255, 0.08);
        }

        /* Heartbeat Pulse for splash logo */
        @keyframes heartbeat {
            0% { transform: scale(1); filter: drop-shadow(0 0 10px rgba(0, 240, 255, 0.45)); }
            14% { transform: scale(1.12); filter: drop-shadow(0 0 20px rgba(0, 240, 255, 0.75)); }
            28% { transform: scale(1.04); filter: drop-shadow(0 0 12px rgba(0, 240, 255, 0.5)); }
            42% { transform: scale(1.2); filter: drop-shadow(0 0 25px rgba(0, 240, 255, 0.85)); }
            70% { transform: scale(1); filter: drop-shadow(0 0 10px rgba(0, 240, 255, 0.45)); }
        }
        .heartbeat-icon {
            animation: heartbeat 1.4s infinite ease-in-out;
            transform-origin: center;
            display: inline-block;
            will-change: transform, filter;
        }

        /* Boot screen fade-out warp animation */
        @keyframes bootWarpOut {
            0% {
                opacity: 1;
                transform: scale(1);
                filter: blur(0);
            }
            100% {
                opacity: 0;
                transform: scale(1.08);
                filter: blur(12px);
                visibility: hidden;
            }
        }
        .boot-warp-out {
            animation: bootWarpOut 0.65s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
    `;
    document.head.appendChild(styleEl);

    // 2. Initialize Interactive 3D Cyber Telemetry Background Canvas
    initTelemetryBackground();

    // 3. Staggered Entrance Reveal Animation with Class Cleanup
    const animatePageEntrance = () => {
        // Remove pending class to trigger visibility (header + main both fade in via CSS transition)
        document.documentElement.classList.remove('reveal-pending');

        // Header entrance animation removed to keep the navigation bar perfectly fixed on load.

        const main = document.querySelector('main');
        if (main) {
            main.style.transformOrigin = "top center";
            main.style.animation = "pageReveal3D 0.75s cubic-bezier(0.16, 1, 0.3, 1) forwards";
            
            // Cleanup main animation after completion to keep browser memory footprint light
            main.addEventListener("animationend", (e) => {
                if (e.animationName === "pageReveal3D") {
                    main.style.animation = "";
                    main.style.transform = "";
                }
            }, { once: true });
        }
        
        // Stagger children of key containers
        const revealTargets = document.querySelectorAll(
            "main > h2, main > p, main > div > .glass-panel, main > .grid > div, .feed-card, .quest-badge-card, .matrix-card"
        );
        revealTargets.forEach((el, idx) => {
            el.classList.add("reveal-item");
            el.style.animationDelay = `${idx * 50}ms`;
            
            // Clean up reveal classes and styles after execution using animationend to prevent CSS hover overrides!
            el.addEventListener("animationend", (e) => {
                if (e.animationName === "springReveal") {
                    el.classList.remove("reveal-item");
                    el.style.animationDelay = "";
                    el.style.animation = "";
                }
            }, { once: true });
        });
    };
    
    // Check if the page is being reloaded (refreshed)
    let isReload = false;
    try {
        const navEntries = performance.getEntriesByType("navigation");
        if (navEntries.length > 0 && navEntries[0].type === "reload") {
            isReload = true;
        }
    } catch (e) {
        if (window.performance && window.performance.navigation && window.performance.navigation.type === 1) {
            isReload = true;
        }
    }

    // Check for First Load Session Boot Screen or page refresh
    const isBooted = sessionStorage.getItem("appBooted");
    if (!isBooted || isReload) {
        injectBootScreenMarkup(animatePageEntrance);
    } else {
        // Run entrance animations immediately on next frame to prevent flashing
        requestAnimationFrame(() => {
            animatePageEntrance();
        });
    }

    // 4. Global Interactive Card Hover Effect with Sheen Reflection (No 3D Tilt, with Cached Bounding Rects)
    const bindTilt = () => {
        const cards = document.querySelectorAll(".glass-panel, .card-lift, .card-lift-3d");
        cards.forEach(card => {
            if (card.dataset.tiltBound) return;
            card.dataset.tiltBound = "true";
            
            // Create sheen layer if not already present
            let sheen = card.querySelector(".card-sheen-overlay");
            if (!sheen) {
                sheen = document.createElement("div");
                sheen.className = "card-sheen-overlay";
                card.appendChild(sheen);
            }
            
            let rect = null;
            card.addEventListener("mouseenter", () => {
                rect = card.getBoundingClientRect();
            });
            card.addEventListener("mousemove", (e) => {
                if (!rect) {
                    rect = card.getBoundingClientRect();
                }
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;
                card.style.setProperty("--sheen-x", `${x}px`);
                card.style.setProperty("--sheen-y", `${y}px`);
            });
            card.addEventListener("mouseleave", () => {
                rect = null;
            });
        });
    };
    
    bindTilt();
    
    // Periodically re-run for dynamically loaded items
    const observer = new MutationObserver(bindTilt);
    observer.observe(document.body, { childList: true, subtree: true });

    // 5. Global Smooth Page Out-Transition
    const bindPageExitTransition = () => {
        const navLinks = document.querySelectorAll("header a, nav a, a.nav-link");
        navLinks.forEach(link => {
            const href = link.getAttribute("href");
            if (!href || href.startsWith("#") || href.startsWith("javascript:") || link.target === "_blank") return;
            
            const isLocal = href.endsWith(".html") || !href.includes("://");
            if (!isLocal) return;

            link.addEventListener("click", (e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                
                e.preventDefault();
                const targetUrl = link.href;
                
                // Trigger exit transition on main
                const main = document.querySelector('main');
                if (main) {
                    main.style.transition = "transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.35s ease, filter 0.35s ease";
                    main.style.transform = "scale(0.96) translateY(-10px)";
                    main.style.opacity = "0";
                    main.style.filter = "blur(8px)";
                }
                
                const header = document.querySelector('header');
                if (header) {
                    header.style.transition = "opacity 0.3s ease";
                    header.style.opacity = "0";
                }
                
                // Add exit overlay
                const exitOverlay = document.createElement("div");
                exitOverlay.className = "fixed inset-0 z-[9999] bg-[#060814] opacity-0 transition-opacity duration-300 pointer-events-none";
                document.body.appendChild(exitOverlay);
                
                exitOverlay.offsetHeight; // force reflow
                exitOverlay.classList.remove("pointer-events-none");
                exitOverlay.classList.add("opacity-100");
                
                setTimeout(() => {
                    window.location.href = targetUrl;
                }, 350);
            });
        });
    };

    bindPageExitTransition();
});

// Interactive Telemetry Node Connection Particle Background
function initTelemetryBackground() {
    let canvas = document.getElementById("telemetryBgCanvas");
    if (!canvas) {
        canvas = document.createElement("canvas");
        canvas.id = "telemetryBgCanvas";
        // Prepend to body so it stays behind everything
        document.body.insertBefore(canvas, document.body.firstChild);
    }
    const ctx = canvas.getContext("2d");
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const particles = [];
    const maxParticles = Math.min(65, Math.floor((width * height) / 20000)); // Adaptive count
    const connectionDist = 120;
    
    const mouse = { x: null, y: null, radius: 160 };

    window.addEventListener("mousemove", (e) => {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
    });

    window.addEventListener("mouseleave", () => {
        mouse.x = null;
        mouse.y = null;
    });

    window.addEventListener("resize", () => {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
    });

    // Theme cohesive colors
    const colors = ["rgba(0, 240, 255, 0.4)", "rgba(168, 85, 247, 0.4)", "rgba(255, 0, 127, 0.4)"];

    class Particle {
        constructor() {
            this.x = Math.random() * width;
            this.y = Math.random() * height;
            this.vx = (Math.random() - 0.5) * 0.4;
            this.vy = (Math.random() - 0.5) * 0.4;
            this.radius = Math.random() * 2 + 1;
            this.color = colors[Math.floor(Math.random() * colors.length)];
        }

        update() {
            this.x += this.vx;
            this.y += this.vy;

            // Bounce off boundaries
            if (this.x < 0 || this.x > width) this.vx *= -1;
            if (this.y < 0 || this.y > height) this.vy *= -1;

            // Interaction with mouse
            if (mouse.x !== null && mouse.y !== null) {
                const dx = mouse.x - this.x;
                const dy = mouse.y - this.y;
                const distSq = dx * dx + dy * dy;
                const mouseRadSq = mouse.radius * mouse.radius;
                if (distSq < mouseRadSq) {
                    const dist = Math.sqrt(distSq);
                    const force = (mouse.radius - dist) / mouse.radius;
                    // Attract particles slightly towards mouse
                    this.x += (dx / dist) * force * 0.5;
                    this.y += (dy / dist) * force * 0.5;
                }
            }
        }

        draw() {
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
            ctx.fillStyle = this.color;
            ctx.fill();
        }
    }

    for (let i = 0; i < maxParticles; i++) {
        particles.push(new Particle());
    }

    function animate() {
        ctx.clearRect(0, 0, width, height);

        const limitSq = connectionDist * connectionDist;

        // Draw connections
        for (let i = 0; i < particles.length; i++) {
            const p1 = particles[i];
            p1.update();
            p1.draw();

            for (let j = i + 1; j < particles.length; j++) {
                const p2 = particles[j];
                const dx = p1.x - p2.x;
                const dy = p1.y - p2.y;
                const distSq = dx * dx + dy * dy;

                if (distSq < limitSq) {
                    const dist = Math.sqrt(distSq);
                    const alpha = (1 - dist / connectionDist) * 0.15;
                    ctx.strokeStyle = `rgba(0, 240, 255, ${alpha})`;
                    ctx.lineWidth = 0.8;
                    ctx.beginPath();
                    ctx.moveTo(p1.x, p1.y);
                    ctx.lineTo(p2.x, p2.y);
                    ctx.stroke();
                }
            }

            // Draw link to mouse if close
            if (mouse.x !== null && mouse.y !== null) {
                const dx = p1.x - mouse.x;
                const dy = p1.y - mouse.y;
                const distSq = dx * dx + dy * dy;
                const limit = mouse.radius - 20;
                const limitSq = limit * limit;
                if (distSq < limitSq) {
                    const dist = Math.sqrt(distSq);
                    const alpha = (1 - dist / (mouse.radius - 20)) * 0.12;
                    ctx.strokeStyle = `rgba(168, 85, 247, ${alpha})`;
                    ctx.lineWidth = 0.8;
                    ctx.beginPath();
                    ctx.moveTo(p1.x, p1.y);
                    ctx.lineTo(mouse.x, mouse.y);
                    ctx.stroke();
                }
            }
        }

        requestAnimationFrame(animate);
    }

    animate();
}

// Dynamic Futuristic Telemetry Boot/Splash Screen on First Session Load
function injectBootScreenMarkup(onComplete) {
    const boot = document.createElement("div");
    boot.id = "bootScreen";
    boot.className = "fixed inset-0 z-[9999] bg-[#060814] flex flex-col items-center justify-center font-mono select-none";
    boot.innerHTML = `
        <div class="flex flex-col items-center gap-8 max-w-xs w-full px-6 text-center">
            <!-- Glowing Heartbeat Orbit Logo -->
            <div class="relative w-24 h-24 flex items-center justify-center">
                <div class="absolute inset-0 rounded-full border border-neon-cyan/15 animate-spin" style="animation-duration: 4.5s;"></div>
                <div class="absolute inset-3 rounded-full border border-dashed border-neon-purple/35 animate-spin" style="animation-duration: 6.5s; animation-direction: reverse;"></div>
                <span class="material-symbols-outlined text-5xl text-neon-cyan heartbeat-icon" style="font-variation-settings: 'FILL' 1;">hub</span>
            </div>
            
            <!-- App Identity -->
            <div class="flex flex-col gap-1">
                <h1 class="text-2xl font-extrabold text-white tracking-widest uppercase">
                    Community<span class="text-neon-cyan drop-shadow-[0_0_10px_rgba(0,240,255,0.4)]">Hero</span>
                </h1>
                <p class="text-[9px] text-[#00f0ff]/50 tracking-[0.25em] uppercase font-black">National Telemetry Core</p>
            </div>
        </div>
    `;
    document.body.appendChild(boot);
    document.body.style.overflow = "hidden";

    // Hold splash screen for 2.6 seconds, then transition
    setTimeout(() => {
        // Set session indicator and trigger warp transition
        sessionStorage.setItem("appBooted", "true");
        boot.classList.add("boot-warp-out");
        
        // Trigger page cascade animation right as fadeout starts
        if (onComplete) onComplete();
        
        // Remove loader from DOM
        setTimeout(() => {
            boot.remove();
            document.body.style.overflow = "";
        }, 750); // warp duration
    }, 2600); // 2.6 seconds load duration
}

// --- CENTRALIZED AUTHENTICATION & AUTHORIZATION FRONTEND ENGINE ---

function injectAuthModalMarkup() {
    if (document.getElementById("authModal")) return;

    const modal = document.createElement("div");
    modal.id = "authModal";
    modal.className = "fixed inset-0 z-[99999] flex items-center justify-center bg-[#060814]/80 backdrop-blur-md hidden transition-all duration-300 opacity-0";
    modal.innerHTML = `
        <div class="glass-panel w-full max-w-md rounded-3xl p-6 md:p-8 flex flex-col gap-6 relative max-h-[90vh] overflow-y-auto no-scrollbar border border-neon-cyan/20 shadow-[0_0_50px_rgba(0,240,255,0.15)] mx-4">
            <!-- Close button -->
            <button onclick="closeAuthModal()" class="absolute top-4 right-4 text-gray-400 hover:text-white p-1 transition-all duration-200">
                <span class="material-symbols-outlined text-lg">close</span>
            </button>
            
            <!-- Title / Logo -->
            <div class="text-center flex flex-col gap-2">
                <span class="material-symbols-outlined text-neon-cyan text-4xl animate-pulse">hub</span>
                <h3 id="authTitle" class="text-lg font-extrabold text-white uppercase tracking-wider">Access Municipal Core</h3>
                <p id="authSubtitle" class="text-[10px] text-text-muted">Sign in to report or upvote civic issues.</p>
            </div>

            <!-- Error message banner -->
            <div id="authErrorBanner" class="hidden text-xs bg-status-reported/10 border border-status-reported/30 text-status-reported p-3 rounded-xl text-center font-bold"></div>
            <!-- Success message banner -->
            <div id="authSuccessBanner" class="hidden text-xs bg-status-resolved/10 border border-status-resolved/30 text-status-resolved p-3 rounded-xl text-center font-bold"></div>

            <!-- LOGIN FORM -->
            <form id="loginForm" onsubmit="handleLoginSubmit(event)" class="flex flex-col gap-4">
                <div style="display: none !important;">
                    <label for="loginConfirmEmail">Confirm Email</label>
                    <input type="text" id="loginConfirmEmail" name="confirm_email" autocomplete="off" tabindex="-1" />
                </div>
                <div class="flex flex-col gap-1.5">
                    <label class="text-[9px] font-black uppercase text-gray-400 tracking-wider">Email Address</label>
                    <input type="email" id="loginEmail" required class="glass-input w-full rounded-xl px-4 py-2.5 text-xs text-white" placeholder="you@domain.com">
                </div>
                <div class="flex flex-col gap-1.5">
                    <div class="flex justify-between items-center">
                        <label class="text-[9px] font-black uppercase text-gray-400 tracking-wider">Password</label>
                        <a href="#" onclick="showAuthTab('forgot')" class="text-[9px] font-bold text-neon-cyan hover:underline">Forgot Password?</a>
                    </div>
                    <input type="password" id="loginPassword" required class="glass-input w-full rounded-xl px-4 py-2.5 text-xs text-white" placeholder="••••••••">
                </div>
                <button type="submit" class="btn-premium w-full py-3 rounded-xl text-[#060814] font-black text-xs tracking-widest uppercase mt-2">Log In</button>
                <div class="text-center text-[10px] font-medium text-gray-400 mt-1">
                    New contributor? <a href="#" onclick="showAuthTab('signup')" class="text-neon-cyan hover:underline font-bold">Register Account</a>
                </div>
            </form>

            <!-- SIGNUP FORM -->
            <form id="signupForm" onsubmit="handleSignupSubmit(event)" class="flex flex-col gap-4 hidden">
                <div style="display: none !important;">
                    <label for="signupConfirmEmail">Confirm Email</label>
                    <input type="text" id="signupConfirmEmail" name="confirm_email" autocomplete="off" tabindex="-1" />
                </div>
                <div class="flex flex-col gap-1.5">
                    <label class="text-[9px] font-black uppercase text-gray-400 tracking-wider">Full Name</label>
                    <input type="text" id="signupName" required class="glass-input w-full rounded-xl px-4 py-2.5 text-xs text-white" placeholder="John Doe">
                </div>
                <div class="flex flex-col gap-1.5">
                    <label class="text-[9px] font-black uppercase text-gray-400 tracking-wider">Email Address</label>
                    <input type="email" id="signupEmail" required class="glass-input w-full rounded-xl px-4 py-2.5 text-xs text-white" placeholder="you@domain.com">
                </div>
                <div class="flex flex-col gap-1.5">
                    <label class="text-[9px] font-black uppercase text-gray-400 tracking-wider">Password</label>
                    <input type="password" id="signupPassword" required class="glass-input w-full rounded-xl px-4 py-2.5 text-xs text-white" placeholder="At least 8 characters">
                    <div class="text-[8px] text-text-muted mt-1 leading-normal">Must include uppercase, lowercase, number, and special character.</div>
                </div>
                <button type="submit" class="btn-premium w-full py-3 rounded-xl text-[#060814] font-black text-xs tracking-widest uppercase mt-2">Create Account</button>
                <div class="text-center text-[10px] font-medium text-gray-400 mt-1">
                    Already registered? <a href="#" onclick="showAuthTab('login')" class="text-neon-cyan hover:underline font-bold">Log In Here</a>
                </div>
            </form>

            <!-- OTP VERIFICATION FORM -->
            <form id="otpForm" onsubmit="handleOtpSubmit(event)" class="flex flex-col gap-4 hidden">
                <div class="text-[10px] text-center text-text-muted mb-2 leading-relaxed">
                    We generated a 6-digit verification code. Please retrieve it from the server console/terminal logs and enter it below.
                </div>
                <div class="flex flex-col gap-1.5">
                    <label class="text-[9px] font-black uppercase text-gray-400 tracking-wider">Verification Code</label>
                    <input type="text" id="otpCode" required class="glass-input w-full rounded-xl px-4 py-2.5 text-center text-lg font-mono tracking-[0.5em] text-white" placeholder="000000" maxlength="6">
                </div>
                <button type="submit" class="btn-premium w-full py-3 rounded-xl text-[#060814] font-black text-xs tracking-widest uppercase mt-2">Verify Account</button>
                <div class="text-center text-[10px] font-medium text-gray-400 mt-1">
                    Incorrect email? <a href="#" onclick="showAuthTab('signup')" class="text-neon-cyan hover:underline font-bold">Register again</a>
                </div>
            </form>

            <!-- FORGOT PASSWORD FORM -->
            <form id="forgotForm" onsubmit="handleForgotSubmit(event)" class="flex flex-col gap-4 hidden">
                <div style="display: none !important;">
                    <label for="forgotConfirmEmail">Confirm Email</label>
                    <input type="text" id="forgotConfirmEmail" name="confirm_email" autocomplete="off" tabindex="-1" />
                </div>
                <div class="text-[10px] text-center text-text-muted mb-2 leading-relaxed">
                    Enter your email address and we will generate a password reset token in the server logs.
                </div>
                <div class="flex flex-col gap-1.5">
                    <label class="text-[9px] font-black uppercase text-gray-400 tracking-wider">Email Address</label>
                    <input type="email" id="forgotEmail" required class="glass-input w-full rounded-xl px-4 py-2.5 text-xs text-white" placeholder="you@domain.com">
                </div>
                <button type="submit" class="btn-premium w-full py-3 rounded-xl text-[#060814] font-black text-xs tracking-widest uppercase mt-2">Send Reset Token</button>
                <div class="text-center text-[10px] font-medium text-gray-400 mt-1">
                    Remembered password? <a href="#" onclick="showAuthTab('login')" class="text-neon-cyan hover:underline font-bold">Log In</a>
                </div>
            </form>

            <!-- RESET PASSWORD FORM -->
            <form id="resetForm" onsubmit="handleResetSubmit(event)" class="flex flex-col gap-4 hidden">
                <div style="display: none !important;">
                    <label for="resetConfirmEmail">Confirm Email</label>
                    <input type="text" id="resetConfirmEmail" name="confirm_email" autocomplete="off" tabindex="-1" />
                </div>
                <div class="flex flex-col gap-1.5">
                    <label class="text-[9px] font-black uppercase text-gray-400 tracking-wider">Reset Token</label>
                    <input type="text" id="resetToken" required class="glass-input w-full rounded-xl px-4 py-2.5 text-xs text-white" placeholder="Retrieve from server logs">
                </div>
                <div class="flex flex-col gap-1.5">
                    <label class="text-[9px] font-black uppercase text-gray-400 tracking-wider">New Password</label>
                    <input type="password" id="resetPassword" required class="glass-input w-full rounded-xl px-4 py-2.5 text-xs text-white" placeholder="At least 8 characters">
                </div>
                <button type="submit" class="btn-premium w-full py-3 rounded-xl text-[#060814] font-black text-xs tracking-widest uppercase mt-2">Reset Password</button>
            </form>

            <!-- Simulation role selector (For developers to test RBAC) -->
            <div class="border-t border-white/10 pt-4 mt-2 text-center flex flex-col gap-2">
                <span class="text-[8px] font-black text-neon-purple uppercase tracking-widest">Local Sandbox Telemetry Core</span>
                <div class="flex justify-center gap-2">
                    <button onclick="quickAuthSim('user')" class="px-2 py-1 rounded bg-white/5 border border-white/10 text-[8px] font-black text-text-muted hover:border-neon-cyan transition-all">CITIZEN LOGIN</button>
                    <button onclick="quickAuthSim('staff')" class="px-2 py-1 rounded bg-[#f97316]/10 border border-[#f97316]/30 text-[8px] font-black text-status-progress hover:border-status-progress transition-all">STAFF LOGIN</button>
                    <button onclick="quickAuthSim('admin')" class="px-2 py-1 rounded bg-[#ef4444]/10 border border-[#ef4444]/30 text-[8px] font-black text-status-reported hover:border-status-reported transition-all">ADMIN LOGIN</button>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    // Bind click listener to the global header avatar button
    const avatarBtn = document.querySelector('header img[alt="User Avatar"]')?.parentElement;
    if (avatarBtn) {
        avatarBtn.removeAttribute('onclick'); // Clear if any exists
        avatarBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleProfileDropdown(e);
        });
    }

    // Close dropdown on click outside
    document.addEventListener("click", () => {
        const dropdown = document.getElementById("profileDropdown");
        if (dropdown) dropdown.classList.add("hidden");
    });
}

function showAuthModal() {
    const modal = document.getElementById("authModal");
    if (!modal) return;
    modal.classList.remove("hidden");
    setTimeout(() => {
        modal.classList.remove("opacity-0");
    }, 10);
    showAuthTab('login');
}

function closeAuthModal() {
    const modal = document.getElementById("authModal");
    if (!modal) return;
    modal.classList.add("opacity-0");
    setTimeout(() => {
        modal.classList.add("hidden");
    }, 300);
    clearAuthBanners();
}

function clearAuthBanners() {
    const err = document.getElementById("authErrorBanner");
    const succ = document.getElementById("authSuccessBanner");
    if (err) { err.textContent = ""; err.classList.add("hidden"); }
    if (succ) { succ.textContent = ""; succ.classList.add("hidden"); }
}

function showAuthError(msg) {
    const err = document.getElementById("authErrorBanner");
    if (err) {
        err.textContent = msg;
        err.classList.remove("hidden");
    }
    const succ = document.getElementById("authSuccessBanner");
    if (succ) succ.classList.add("hidden");
}

function showAuthSuccess(msg) {
    const succ = document.getElementById("authSuccessBanner");
    if (succ) {
        succ.textContent = msg;
        succ.classList.remove("hidden");
    }
    const err = document.getElementById("authErrorBanner");
    if (err) err.classList.add("hidden");
}

function showAuthTab(tab) {
    clearAuthBanners();
    const loginForm = document.getElementById("loginForm");
    const signupForm = document.getElementById("signupForm");
    const otpForm = document.getElementById("otpForm");
    const forgotForm = document.getElementById("forgotForm");
    const resetForm = document.getElementById("resetForm");

    loginForm.classList.add("hidden");
    signupForm.classList.add("hidden");
    otpForm.classList.add("hidden");
    forgotForm.classList.add("hidden");
    resetForm.classList.add("hidden");

    const title = document.getElementById("authTitle");
    const subtitle = document.getElementById("authSubtitle");

    if (tab === 'login') {
        loginForm.classList.remove("hidden");
        title.textContent = "Access Municipal Core";
        subtitle.textContent = "Sign in to report or upvote civic issues.";
    } else if (tab === 'signup') {
        signupForm.classList.remove("hidden");
        title.textContent = "Join Telemetry Grid";
        subtitle.textContent = "Register a new contributor account.";
    } else if (tab === 'otp') {
        otpForm.classList.remove("hidden");
        title.textContent = "Verify Identity";
        subtitle.textContent = "Confirm email verification OTP code.";
    } else if (tab === 'forgot') {
        forgotForm.classList.remove("hidden");
        title.textContent = "Recover Account";
        subtitle.textContent = "Request a secure password reset token.";
    } else if (tab === 'reset') {
        resetForm.classList.remove("hidden");
        title.textContent = "Establish Credentials";
        subtitle.textContent = "Set a strong new password.";
    }
}

async function syncAuthProfile() {
    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/auth/me`);
        if (response.ok) {
            authenticatedUser = await response.json();
            updateProfileUI();
        } else {
            authenticatedUser = null;
            updateProfileUI();
        }
    } catch (e) {
        console.error("Auth profile sync failed:", e);
        authenticatedUser = null;
        updateProfileUI();
    }
}

function updateProfileUI() {
    const avatarImg = document.querySelector('header img[alt="User Avatar"]');
    if (!avatarImg) return;

    if (isAuthenticated()) {
        // Logged in: replace avatar source with dynamic initials/styling
        avatarImg.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(authenticatedUser.name)}&background=00f0ff&color=060814&bold=true`;
        
        // If on report page, update warning block
        const warnBlock = document.getElementById("reportAuthWarning");
        const submitBtn = document.getElementById("submitReportBtn");
        if (warnBlock) {
            warnBlock.classList.add("hidden");
        }
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.style.opacity = "1";
        }
    } else {
        // Guest: standard placeholder
        avatarImg.src = "https://lh3.googleusercontent.com/aida-public/AB6AXuDeaO7RYn1TQ2fINlgLmquseec2Fh2_DpQDxgxJAy7l1CaO-F4fZzQCjRChmlu8wmIbXmbzUv4dXzJu_LN0Z9nONyyEVzypneJDcFZXHFMJIlMz_ZQ6O4BjK95Ve0jwgYDwCfAm2FBeqZpF1KVWVhkj4r0M_a7DJlKfRgh9yw1-5zTPMVyLxRJXZ1j9JqFDWHuvyHLKj6IzroQ2Dh6l9D_WjcJ4EKL5UcqTx4bQowVS59j9Slol3I1Cwz83aNB-R2HWI0G6X0n89mzx";
    }
}

function toggleProfileDropdown(e) {
    let dropdown = document.getElementById("profileDropdown");
    if (!dropdown) {
        dropdown = document.createElement("div");
        dropdown.id = "profileDropdown";
        dropdown.className = "absolute right-0 top-14 w-52 glass-panel rounded-2xl p-4 border border-neon-cyan/20 flex flex-col gap-3.5 z-[9999] shadow-2xl text-left hidden";
        const container = document.querySelector('header .flex.items-center.gap-4');
        if (container) {
            container.classList.add("relative");
            container.appendChild(dropdown);
        }
    }

    if (!isAuthenticated()) return;

    dropdown.innerHTML = `
        <div class="flex flex-col gap-1 border-b border-white/10 pb-2.5">
            <span class="text-xs font-black text-white truncate">${escapeHtmlForChat(authenticatedUser.name)}</span>
            <span class="text-[9px] text-text-muted truncate">${escapeHtmlForChat(authenticatedUser.email)}</span>
            <span class="text-[8px] font-black uppercase px-2 py-0.5 rounded bg-neon-cyan/10 border border-neon-cyan/20 text-neon-cyan self-start mt-1">${authenticatedUser.role}</span>
        </div>
        <button onclick="logoutUser()" class="w-full flex items-center justify-between text-[10px] font-black uppercase text-status-reported hover:text-white transition-colors">
            Logout Session
            <span class="material-symbols-outlined text-sm">logout</span>
        </button>
    `;

    dropdown.classList.toggle("hidden");
}

async function handleLoginSubmit(e) {
    e.preventDefault();
    clearAuthBanners();
    const email = document.getElementById("loginEmail").value;
    const password = document.getElementById("loginPassword").value;
    const confirm_email = document.getElementById("loginConfirmEmail").value;

    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password, confirm_email })
        });
        const data = await response.json();
        if (response.ok) {
            authenticatedUser = data;
            updateProfileUI();
            closeAuthModal();
            // Skip boot screen on auth-triggered reload
            sessionStorage.setItem("appBooted", "true");
            window.location.reload();
        } else {
            showAuthError(data.detail || "Authentication failed");
        }
    } catch (err) {
        showAuthError("Server is unreachable. Please verify server connection.");
    }
}

async function handleSignupSubmit(e) {
    e.preventDefault();
    clearAuthBanners();
    const name = document.getElementById("signupName").value;
    const email = document.getElementById("signupEmail").value;
    const password = document.getElementById("signupPassword").value;
    const confirm_email = document.getElementById("signupConfirmEmail").value;

    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/auth/signup`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, email, password, confirm_email })
        });
        const data = await response.json();
        if (response.ok) {
            showAuthSuccess(data.message);
            setTimeout(() => {
                showAuthTab('login');
            }, 2000);
        } else {
            showAuthError(data.detail || "Registration failed");
        }
    } catch (err) {
        showAuthError("Server is unreachable. Please verify server connection.");
    }
}

async function handleOtpSubmit(e) {
    e.preventDefault();
    clearAuthBanners();
    const email = document.getElementById("otpForm").dataset.email;
    const otp = document.getElementById("otpCode").value;

    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/auth/verify-otp`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, otp })
        });
        const data = await response.json();
        if (response.ok) {
            showAuthSuccess(data.message);
            setTimeout(() => {
                showAuthTab('login');
            }, 2000);
        } else {
            showAuthError(data.detail || "Verification failed");
        }
    } catch (err) {
        showAuthError("Server is unreachable. Please verify server connection.");
    }
}

async function handleForgotSubmit(e) {
    e.preventDefault();
    clearAuthBanners();
    const email = document.getElementById("forgotEmail").value;
    const confirm_email = document.getElementById("forgotConfirmEmail").value;

    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/auth/forgot-password`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, confirm_email })
        });
        const data = await response.json();
        if (response.ok) {
            showAuthSuccess(data.message);
            setTimeout(() => {
                showAuthTab('reset');
            }, 2000);
        } else {
            showAuthError(data.detail || "Password reset request failed");
        }
    } catch (err) {
        showAuthError("Server is unreachable. Please verify server connection.");
    }
}

async function handleResetSubmit(e) {
    e.preventDefault();
    clearAuthBanners();
    const token = document.getElementById("resetToken").value;
    const new_password = document.getElementById("resetPassword").value;
    const confirm_email = document.getElementById("resetConfirmEmail").value;

    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/auth/reset-password`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token, new_password, confirm_email })
        });
        const data = await response.json();
        if (response.ok) {
            showAuthSuccess(data.message);
            setTimeout(() => {
                showAuthTab('login');
            }, 2000);
        } else {
            showAuthError(data.detail || "Password reset failed");
        }
    } catch (err) {
        showAuthError("Server is unreachable. Please verify server connection.");
    }
}

async function logoutUser() {
    try {
        await fetch(`${CONFIG.API_BASE_URL}/auth/logout`, { method: "POST" });
        authenticatedUser = null;
        updateProfileUI();
        sessionStorage.setItem("appBooted", "true");
        window.location.reload();
    } catch (e) {
        console.error("Logout failed:", e);
    }
}

async function quickAuthSim(role) {
    const emails = { user: "user@hero.com", staff: "staff@hero.com", admin: "admin@hero.com" };
    const email = emails[role];
    if (!email) return;

    // Find the clicked button and show inline loading feedback
    const buttons = document.querySelectorAll('[onclick^="quickAuthSim"]');
    buttons.forEach(btn => {
        btn.disabled = true;
        btn.style.opacity = "0.5";
        btn.style.pointerEvents = "none";
    });
    const activeBtn = [...buttons].find(b => b.getAttribute('onclick').includes(`'${role}'`));
    const originalText = activeBtn ? activeBtn.textContent : '';
    if (activeBtn) {
        activeBtn.innerHTML = '<span class="inline-block animate-spin text-xs">⟳</span> Connecting...';
    }

    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password: "Password123!", confirm_email: "" })
        });
        const data = await response.json();
        if (response.ok) {
            authenticatedUser = data;
            updateProfileUI();
            if (activeBtn) {
                activeBtn.innerHTML = '✓ Authenticated';
                activeBtn.classList.add('border-green-400', 'text-green-400');
            }
            // Brief success flash, then soft reload (skip boot screen)
            sessionStorage.setItem("appBooted", "true");
            setTimeout(() => {
                closeAuthModal();
                window.location.reload();
            }, 600);
        } else {
            showAuthError(data.detail || "Quick login failed");
            // Restore buttons
            buttons.forEach(btn => {
                btn.disabled = false;
                btn.style.opacity = "";
                btn.style.pointerEvents = "";
            });
            if (activeBtn) activeBtn.textContent = originalText;
        }
    } catch (err) {
        showAuthError("Server is unreachable. Please verify server connection.");
        buttons.forEach(btn => {
            btn.disabled = false;
            btn.style.opacity = "";
            btn.style.pointerEvents = "";
        });
        if (activeBtn) activeBtn.textContent = originalText;
    }
}

