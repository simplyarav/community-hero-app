/**
 * Issues Feed script for Community Hero
 * Handles feed list rendering, upvotes, verifications, and active category filtering.
 */

let allFeedIssues = [];
let activeFeedFilter = 'all';

document.addEventListener('DOMContentLoaded', () => {
    loadFeedTelemetry();
});

/**
 * Downloads active issue lists and binds filter listeners
 */
async function loadFeedTelemetry() {
    const feedContainer = document.getElementById('issuesFeed');
    const loadingIndicator = document.getElementById('loadingIndicator');

    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/issues`);
        if (!response.ok) throw new Error('Failed to fetch issues');
        allFeedIssues = await response.json();
        
        if (loadingIndicator) loadingIndicator.classList.add('hidden');
        
        setupFeedFilterListeners();
        renderFeedView();

    } catch (error) {
        if (loadingIndicator) {
            loadingIndicator.innerHTML = `
                <span class="material-symbols-outlined text-status-reported text-3xl">error</span>
                <p class="text-xs text-text-muted mt-2">Error syncing civic data. Ensure backend service is active.</p>
            `;
        }
        console.error(error);
    }
}

/**
 * Binds click events to category filter buttons
 */
function setupFeedFilterListeners() {
    const filterBtns = document.querySelectorAll('.feed-filter-btn');
    filterBtns.forEach(btn => {
        if (!btn.dataset.bound) {
            btn.dataset.bound = "true";
            btn.addEventListener('click', () => {
                filterBtns.forEach(b => {
                    b.classList.remove('bg-neon-cyan', 'text-[#060814]');
                    b.classList.add('bg-white/5', 'text-text-muted', 'hover:bg-white/10');
                });
                btn.classList.add('bg-neon-cyan', 'text-[#060814]');
                btn.classList.remove('bg-white/5', 'text-text-muted', 'hover:bg-white/10');

                activeFeedFilter = btn.getAttribute('data-category');
                renderFeedView();
            });
        }
    });
}

/**
 * Filters and populates issues list
 */
function renderFeedView() {
    const feedContainer = document.getElementById('issuesFeed');
    if (!feedContainer) return;
    feedContainer.innerHTML = '';

    const filtered = allFeedIssues.filter(issue => {
        return activeFeedFilter === 'all' || 
            (issue.category && issue.category.toLowerCase() === activeFeedFilter.toLowerCase());
    });

    if (filtered.length === 0) {
        feedContainer.innerHTML = `
            <div class="col-span-full text-center py-20 text-text-muted/40">
                <span class="material-symbols-outlined text-4xl block mb-2">inbox</span>
                <p class="text-xs font-bold uppercase tracking-widest">No reports in this category yet</p>
            </div>
        `;
        return;
    }

    filtered.forEach((issue, index) => {
        const card = createIssueCard(issue);
        // Stagger animation delays for initial load
        card.style.transitionDelay = `${index * 0.05}s`;
        feedContainer.appendChild(card);
    });

    // Setup scroll animations
    setupScrollAnimations();
}

function setupScrollAnimations() {
    const cards = document.querySelectorAll('.reveal-on-scroll');
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('opacity-100', 'translate-y-0');
                entry.target.classList.remove('opacity-0', 'translate-y-8');
                // Remove delay after initial appearance so hover effects don't lag
                setTimeout(() => {
                    entry.target.style.transitionDelay = '0s';
                }, 500);
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.1 });

    cards.forEach(card => observer.observe(card));
}

/**
 * Generates beautiful glass card DOM node representing civic issue
 */
function createIssueCard(issue) {
    const card = document.createElement('div');
    // Added reveal-on-scroll initial state: opacity-0 and translate-y-8. Transition applies to these.
    card.className = 'reveal-on-scroll opacity-0 translate-y-8 transition-all duration-500 ease-out glass-panel card-lift-3d rounded-2xl overflow-hidden flex flex-col hover:border-neon-cyan/35 hover:-translate-y-1 hover:shadow-[0_15px_35px_rgba(0,240,255,0.15)]';

    const baseDomain = CONFIG.API_BASE_URL.replace('/api', '');
    const imageUrl = `${baseDomain}${issue.image_url}`;
    const dateReported = new Date(issue.created_at).toLocaleDateString();
    
    // Status color selection
    const statusColor = getStatusColorHex(issue.status);

    const activeUserId = isAuthenticated() ? authenticatedUser.id : GUEST_USER_ID;
    const hasUpvoted = issue.upvoted_by && issue.upvoted_by.includes(activeUserId);
    const hasVerified = issue.verified_by && issue.verified_by.includes(activeUserId);

    card.innerHTML = `
        <!-- Image & Status overlays -->
        <div class="relative w-full h-48 overflow-hidden border-b border-white/5">
            <img src="${imageUrl}" alt="${issue.category}" class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" onerror="this.src='https://via.placeholder.com/400x200?text=No+Photo'">
            
            <!-- Bottom Dark shadow overlay -->
            <div class="absolute inset-0 bg-gradient-to-t from-[#060814] to-transparent opacity-80"></div>

            <!-- Floating status badge -->
            <span class="absolute top-3 left-3 text-[9px] font-black uppercase tracking-widest px-3 py-1 rounded-full text-white shadow-lg" style="background: ${statusColor};">
                ${issue.status}
            </span>
            <!-- Floating category badge -->
            <span class="absolute bottom-3 right-3 text-[9px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-[#080d22]/95 border border-white/10 text-neon-cyan shadow-md">
                ${issue.category}
            </span>
        </div>
        
        <!-- Content section -->
        <div class="p-5 flex flex-col flex-grow justify-between gap-4">
            <div>
                <div class="flex justify-between items-start gap-3 mb-2">
                    <h3 class="font-bold text-base text-white leading-tight">${escapeHtml(issue.title)}</h3>
                    
                    <!-- Sleek glass status dropdown select -->
                    <select class="status-select text-[9px] font-black tracking-widest uppercase border border-white/10 rounded-lg px-2 py-1 bg-[#060814] text-neon-cyan hover:border-neon-cyan/50 focus:border-neon-cyan outline-none transition-all cursor-pointer" data-id="${issue.id}">
                        <option value="Pending" ${issue.status === 'Pending' || issue.status === 'Reported' ? 'selected' : ''}>Reported</option>
                        <option value="In Progress" ${issue.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
                        <option value="Resolved" ${issue.status === 'Resolved' ? 'selected' : ''}>Resolved</option>
                    </select>
                </div>
                
                <!-- Metadata Row -->
                <div class="text-[9px] text-[#94a3b8]/60 font-black mb-3 uppercase tracking-widest flex flex-wrap items-center gap-2">
                    <span class="inline-flex items-center gap-1">
                        <span class="material-symbols-outlined text-xs">calendar_today</span>
                        ${dateReported}
                    </span>
                    <span>•</span>
                    <span class="inline-flex items-center gap-1">
                        <span class="material-symbols-outlined text-xs">person</span>
                        ${escapeHtml(issue.reporter_name || "Anonymous")}
                    </span>
                </div>
                
                <p class="text-text-muted text-xs leading-relaxed font-medium mb-3">${escapeHtml(issue.description)}</p>
            </div>
            
            <div class="flex flex-col gap-3.5">
                <!-- Gemini AI Box -->
                <div class="text-[10px] text-[#a855f7] bg-[#a855f7]/5 p-3.5 rounded-xl border border-[#a855f7]/15 flex items-start gap-2.5 shadow-inner">
                    <span class="material-symbols-outlined text-base mt-0.5" style="font-variation-settings: 'FILL' 1;">smart_toy</span>
                    <div class="min-w-0">
                        <strong class="font-bold uppercase tracking-widest text-[8px] text-[#a855f7]/80 block mb-0.5">Gemini AI Audit</strong>
                        <span class="font-medium text-gray-300">${escapeHtml(issue.ai_description || "Processing AI analysis...")}</span>
                        <span class="opacity-80 mt-1 block font-bold text-[8px] tracking-wider uppercase text-[#a855f7]/80">Confidence: ${issue.confidence || 0}%</span>
                    </div>
                </div>

                <!-- Action buttons -->
                <div class="flex gap-3">
                    <button class="upvote-btn flex-grow flex items-center justify-center gap-1.5 px-3 py-2 bg-white/5 border border-white/5 rounded-xl text-neon-cyan font-bold text-xs hover:bg-neon-cyan/10 hover:border-neon-cyan/20 disabled:opacity-40 transition-all uppercase tracking-widest" data-id="${issue.id}" ${hasUpvoted ? 'disabled' : ''}>
                        <span class="material-symbols-outlined text-base">thumb_up</span> 
                        <span>Upvote</span> 
                        <span class="bg-neon-cyan/10 px-2 py-0.5 rounded-md text-[10px] text-neon-cyan upvote-count">${issue.upvotes}</span>
                    </button>
                    <button class="verify-btn flex-grow flex items-center justify-center gap-1.5 px-3 py-2 bg-white/5 border border-white/5 rounded-xl text-neon-cyan font-bold text-xs hover:bg-neon-cyan/10 hover:border-neon-cyan/20 disabled:opacity-40 transition-all uppercase tracking-widest" data-id="${issue.id}" ${hasVerified ? 'disabled' : ''}>
                        <span class="material-symbols-outlined text-base">verified</span> 
                        <span>Verify</span> 
                        <span class="bg-neon-cyan/10 px-2 py-0.5 rounded-md text-[10px] text-neon-cyan verify-count">${issue.verifications}</span>
                    </button>
                </div>
                <button onclick="openActionPlanModal('${issue.id}')" class="w-full flex items-center justify-center gap-1.5 px-3 py-2 bg-neon-cyan/10 border border-neon-cyan/30 rounded-xl text-neon-cyan hover:bg-neon-cyan/20 hover:border-neon-cyan/60 transition-all font-bold text-xs uppercase tracking-widest">
                    <span class="material-symbols-outlined text-base">engineering</span>
                    <span>Resolution Plan</span>
                </button>
            </div>
        </div>
    `;

    // Reattach listeners
    const statusSelect = card.querySelector('.status-select');
    const upvoteBtn = card.querySelector('.upvote-btn');
    const verifyBtn = card.querySelector('.verify-btn');

    statusSelect.addEventListener('change', (e) => updateStatus(issue.id, e.target.value));
    upvoteBtn.addEventListener('click', () => handleAction(issue.id, 'upvote', upvoteBtn, '.upvote-count'));
    verifyBtn.addEventListener('click', () => handleAction(issue.id, 'verify', verifyBtn, '.verify-count'));

    return card;
}

/**
 * Status colors mapping helper
 */
function getStatusColorHex(status) {
    const normalized = (status || "").toLowerCase();
    if (normalized === 'in progress') return 'linear-gradient(135deg, #f97316, #c2410c)'; // Orange
    if (normalized === 'resolved') return 'linear-gradient(135deg, #10b981, #065f46)';    // Green
    return 'linear-gradient(135deg, #ef4444, #b91c1c)'; // Red/Reported
}

// Action Handlers
async function updateStatus(issueId, newStatus) {
    if (!isAuthenticated()) {
        showAuthModal();
        loadFeedTelemetry();
        return;
    }
    const role = authenticatedUser.role;
    if (role !== 'staff' && role !== 'admin') {
        alert("Unauthorized: Only municipal staff or admin can change issue status.");
        loadFeedTelemetry();
        return;
    }
    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/issues/${issueId}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus })
        });
        if (!response.ok) {
            const data = await response.json();
            throw new Error(data.detail || 'Failed to update status');
        }
        
        // Re-load feed dynamically to update view
        loadFeedTelemetry();
        
    } catch (error) {
        alert(error.message);
        loadFeedTelemetry();
    }
}

async function handleAction(issueId, action, buttonElement, countSelector) {
    if (!isAuthenticated()) {
        showAuthModal();
        return;
    }
    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/issues/${issueId}/${action}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user_id: authenticatedUser.id }) 
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || `Failed to ${action}`);
        }

        // Update UI locally
        const countSpan = buttonElement.querySelector(countSelector);
        countSpan.textContent = action === 'upvote' ? data.upvotes : data.verifications;
        buttonElement.disabled = true;

    } catch (error) {
        alert(error.message);
    }
}

// Utility to prevent XSS
function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>"']/g, function(m) {
        return {
            '&': '&amp;', '<': '&lt;', '>': '&gt;',
            '"': '&quot;', "'": '&#039;'
        }[m];
    });
}