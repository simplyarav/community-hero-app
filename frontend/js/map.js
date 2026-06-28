/**
 * Map utility script for Community Hero
 * Handles secure API key pulling, runtime injection, and interactive vector mock grid fallback mapping.
 */

let allIssues = [];
let googleMap = null;
let googleInfoWindow = null;
let googleMarkers = [];
let activeCategoryFilter = 'all';
let activeSearchQuery = '';
let isMockMapActive = false;

document.addEventListener('DOMContentLoaded', () => {
    // Check if map anchor exists
    if (document.getElementById('map')) {
        initializeMapPipeline();
        setupToggleMockBtn();
    }
});

/**
 * Secures Maps API key and loads Google Maps or triggers vector fallback
 */
async function initializeMapPipeline() {
    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/config/maps-key`);
        if (!response.ok) throw new Error("Could not acquire Google Maps API credentials.");
        const data = await response.json();
        
        // Handle missing key
        if (!data.key || data.key.includes("your_google_maps_api_key_here")) {
            console.warn("No active Google Maps key configured in backend .env. Loading vector fallback.");
            activateVectorMockup();
            return;
        }

        // Setup script loading timeout (5 seconds fallback)
        const loadTimeout = setTimeout(() => {
            if (!window.google) {
                console.warn("Google Maps load timeout. Initiating vector mockup fallback.");
                activateVectorMockup();
            }
        }, 5000);

        // Inject script tag
        injectGoogleMapsScript(data.key, loadTimeout);

    } catch (error) {
        console.error("Map startup failure:", error);
        activateVectorMockup();
    }
}

/**
 * Dynamically appends Google Maps loader script
 */
function injectGoogleMapsScript(apiKey, loadTimeout) {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&callback=initCommunityMap`;
    script.async = true;
    script.defer = true;
    script.onerror = () => {
        clearTimeout(loadTimeout);
        console.error("Failed to load Google Maps script. Loading vector fallback.");
        activateVectorMockup();
    };
    document.head.appendChild(script);
}

/**
 * Intercept Google authentication errors (like billing issues or invalid referrers)
 */
window.gm_authFailure = function() {
    console.warn("Google Maps Authentication Error detected (API Key or Billing Issue).");
    const overlay = document.getElementById('mapFallbackOverlay');
    if (overlay) {
        overlay.classList.remove('hidden');
    }
};

/**
 * Sets up manual mockup toggle button
 */
function setupToggleMockBtn() {
    const btn = document.getElementById('toggleMockMapBtn');
    const overlay = document.getElementById('mapFallbackOverlay');
    
    if (btn) {
        btn.addEventListener('click', () => {
            if (isMockMapActive) {
                // Try switching back to Google Maps
                isMockMapActive = false;
                btn.innerHTML = `<span class="material-symbols-outlined text-sm">grid_view</span><span>Vector Grid Map</span>`;
                btn.classList.remove('border-neon-cyan/50', 'bg-neon-cyan/10');
                if (overlay) overlay.classList.add('hidden');
                
                if (window.google && googleMap) {
                    // Re-render Google Map
                    document.getElementById('map').innerHTML = '';
                    initCommunityMap();
                } else {
                    activateVectorMockup();
                }
            } else {
                activateVectorMockup();
            }
        });
    }

    const activateMockBtn = document.getElementById('activateMockupBtn');
    if (activateMockBtn) {
        activateMockBtn.addEventListener('click', () => {
            activateVectorMockup();
        });
    }
}

/**
 * Global Callback for Google Maps Platform loader
 */
window.initCommunityMap = async function() {
    if (isMockMapActive) return;
    
    const fallbackCenter = { lat: 26.8467, lng: 80.9462 }; // Lucknow

    const mapOptions = {
        zoom: 12,
        center: fallbackCenter,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
        styles: [
            { elementType: "geometry", stylers: [{ color: "#060814" }] },
            { elementType: "labels.text.stroke", stylers: [{ color: "#060814" }] },
            { elementType: "labels.text.fill", stylers: [{ color: "#94a3b8" }] },
            { featureType: "administrative", elementType: "geometry", stylers: [{ color: "#1f2937" }] },
            { featureType: "administrative.country", elementType: "labels.text.fill", stylers: [{ color: "#e2e8f0" }] },
            { featureType: "poi", elementType: "labels", stylers: [{ visibility: "off" }] },
            { featureType: "road", elementType: "geometry", stylers: [{ color: "#111827" }] },
            { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#1f2937" }] },
            { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#6b7280" }] },
            { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#1d2a57" }] },
            { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#111827" }] },
            { featureType: "water", elementType: "geometry", stylers: [{ color: "#0c1530" }] },
            { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#4b5563" }] }
        ]
    };

    googleMap = new google.maps.Map(document.getElementById('map'), mapOptions);
    googleInfoWindow = new google.maps.InfoWindow();

    // Secure browser geolocation orientation
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const userLoc = {
                    lat: position.coords.latitude,
                    lng: position.coords.longitude
                };
                googleMap.setCenter(userLoc);
                googleMap.setZoom(13);
            },
            () => console.log("Standard geolocation orientation skipped.")
        );
    }

    await loadAndRenderTelemetry(true);
};

/**
 * Fetches data and populates list and map markers
 */
async function loadAndRenderTelemetry(useGoogle = false) {
    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/issues`);
        if (!response.ok) throw new Error("Failed downloading active issue lists.");
        allIssues = await response.json();

        // Bind filter event handlers
        setupFilterListeners();

        // Perform initial render
        renderView(useGoogle);

    } catch (error) {
        console.error("Could not construct interactive markers stream:", error);
    }
}

function setupFilterListeners() {
    const searchInput = document.getElementById('mapSearchInput');
    if (searchInput && !searchInput.dataset.bound) {
        searchInput.dataset.bound = "true";
        searchInput.addEventListener('input', (e) => {
            activeSearchQuery = e.target.value.toLowerCase().trim();
            renderView(googleMap && !isMockMapActive);
        });
    }

    const filterBtns = document.querySelectorAll('.cat-filter-btn');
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

                activeCategoryFilter = btn.getAttribute('data-category');
                renderView(googleMap && !isMockMapActive);
            });
        }
    });
}

/**
 * Triggers list and map pin distributions
 */
function renderView(useGoogle) {
    // 1. Filter issues list
    const filteredIssues = allIssues.filter(issue => {
        const matchesCategory = activeCategoryFilter === 'all' || 
            (issue.category && issue.category.toLowerCase() === activeCategoryFilter.toLowerCase());

        const text = `${issue.title || ''} ${issue.description || ''} ${issue.category || ''}`.toLowerCase();
        const matchesSearch = text.includes(activeSearchQuery);

        return matchesCategory && matchesSearch;
    });

    // Update active badge count
    const badge = document.getElementById('issueCountBadge');
    if (badge) badge.textContent = filteredIssues.length;

    // Render left active issues list
    populateActiveList(filteredIssues);

    // Render Map pins
    if (useGoogle && googleMap && !isMockMapActive) {
        renderGoogleMarkers(filteredIssues);
    } else {
        renderVectorMockupGrid(filteredIssues);
    }
}

/**
 * Populates left panel sidebar issues list
 */
function populateActiveList(issues) {
    const listContainer = document.getElementById('mapIssuesList');
    if (!listContainer) return;
    listContainer.innerHTML = '';

    if (issues.length === 0) {
        listContainer.innerHTML = '<div class="text-center py-12 text-[#94a3b8]/50 text-xs">No active reports match filters.</div>';
        return;
    }

    const baseDomain = CONFIG.API_BASE_URL.replace('/api', '');

    issues.forEach(issue => {
        const card = document.createElement('div');
        card.className = "card-lift p-3.5 rounded-2xl bg-white/5 border border-white/5 cursor-pointer flex gap-3.5 items-center group relative overflow-hidden";
        
        const imageUrl = `${baseDomain}${issue.image_url}`;
        
        card.innerHTML = `
            <div class="relative w-12 h-12 rounded-xl overflow-hidden border border-white/10 shrink-0">
                <img src="${imageUrl}" alt="${issue.category}" class="w-full h-full object-cover group-hover:scale-105 transition-all duration-300" onerror="this.src='https://via.placeholder.com/100?text=Node'">
            </div>
            <div class="flex-grow min-w-0">
                <h4 class="text-xs font-bold text-white truncate group-hover:text-neon-cyan transition-colors">${escapeHtml(issue.title || "Civic Issue")}</h4>
                <div class="flex items-center justify-between mt-1.5">
                    <span class="text-[9px] font-black text-neon-cyan uppercase tracking-widest">${issue.category}</span>
                    <span class="text-[10px] text-gray-500 font-medium">👍 ${issue.upvotes || 0}</span>
                </div>
            </div>
        `;

        card.addEventListener('click', () => {
            if (googleMap && !isMockMapActive) {
                googleMap.setCenter({ lat: issue.location.lat, lng: issue.location.lng });
                googleMap.setZoom(15);
                
                // Construct and trigger info window
                const markerColor = getMarkerColorHex(issue.status);
                const infoContent = getInfoWindowHTML(issue, imageUrl, markerColor);
                googleInfoWindow.setContent(infoContent);
                
                // Find matching google marker
                const matchMarker = googleMarkers.find(m => 
                    m.getPosition().lat().toFixed(4) === issue.location.lat.toFixed(4) &&
                    m.getPosition().lng().toFixed(4) === issue.location.lng.toFixed(4)
                );
                if (matchMarker) {
                    googleInfoWindow.open(googleMap, matchMarker);
                }
            } else {
                // Focus virtual fallback mockup marker
                const mockMarker = document.getElementById(`mock-marker-${issue.id}`);
                if (mockMarker) {
                    mockMarker.click();
                }
            }

            // Mobile toggle auto switch back to map view
            const showMapBtn = document.getElementById('showMapBtn');
            if (showMapBtn && window.getComputedStyle(showMapBtn.parentNode).display !== 'none') {
                showMapBtn.click();
            }
        });

        listContainer.appendChild(card);
    });
}

/**
 * Distributes Google Maps Pins
 */
function renderGoogleMarkers(issues) {
    // Clear previous
    googleMarkers.forEach(m => m.setMap(null));
    googleMarkers = [];

    const baseDomain = CONFIG.API_BASE_URL.replace('/api', '');

    issues.forEach(issue => {
        if (!issue.location || typeof issue.location.lat !== 'number' || typeof issue.location.lng !== 'number') return;

        const markerColor = getMarkerColorHex(issue.status);
        const imageUrl = `${baseDomain}${issue.image_url}`;

        const marker = new google.maps.Marker({
            position: { lat: issue.location.lat, lng: issue.location.lng },
            map: googleMap,
            title: issue.title || "Civic Issue",
            icon: {
                path: google.maps.SymbolPath.BACKWARD_CLOSED_ARROW,
                scale: 6,
                fillColor: markerColor,
                fillOpacity: 0.95,
                strokeWeight: 1.5,
                strokeColor: "#ffffff"
            }
        });

        googleMarkers.push(marker);

        marker.addListener('click', () => {
            const infoContent = getInfoWindowHTML(issue, imageUrl, markerColor);
            googleInfoWindow.setContent(infoContent);
            googleInfoWindow.open(googleMap, marker);
        });
    });
}

/**
 * Activates Vector Grid Mock Map
 */
function activateVectorMockup() {
    isMockMapActive = true;
    const btn = document.getElementById('toggleMockMapBtn');
    if (btn) {
        btn.innerHTML = `<span class="material-symbols-outlined text-sm">map</span><span>Google Maps</span>`;
        btn.classList.add('border-neon-cyan/50', 'bg-neon-cyan/10');
    }

    const overlay = document.getElementById('mapFallbackOverlay');
    if (overlay) {
        overlay.classList.remove('hidden');
        // Auto hide overlay after 4 seconds to display grid mockup underneath
        setTimeout(() => {
            overlay.classList.add('hidden');
        }, 4000);
    }

    loadAndRenderTelemetry(false);
}

/**
 * Renders high fidelity vector mockup Lucknow maps inside the #map div
 */
function renderVectorMockupGrid(issues) {
    const mapTarget = document.getElementById('map');
    if (!mapTarget) return;

    // Clean target element
    mapTarget.innerHTML = '';

    // Create container
    const mockContainer = document.createElement('div');
    mockContainer.className = "w-full h-full relative overflow-hidden bg-[#070913]";
    mockContainer.style.backgroundImage = `
        radial-gradient(circle at 50% 50%, rgba(59, 130, 246, 0.08) 0%, transparent 60%),
        linear-gradient(rgba(0, 240, 255, 0.02) 1px, transparent 1px),
        linear-gradient(90deg, rgba(0, 240, 255, 0.02) 1px, transparent 1px)
    `;
    mockContainer.style.backgroundSize = "100% 100%, 30px 30px, 30px 30px";

    // Add stylized vector elements representing Lucknow
    mockContainer.innerHTML = `
        <!-- Styled cyber Gomti river SVG -->
        <svg class="absolute inset-0 w-full h-full pointer-events-none opacity-20" xmlns="http://www.w3.org/2000/svg">
            <!-- River path -->
            <path d="M 0,150 Q 200,80 400,220 T 800,120 T 1200,280" fill="none" stroke="#3b82f6" stroke-width="24" stroke-linecap="round" />
            <!-- Major Highway lines -->
            <line x1="100" y1="0" x2="100" y2="600" stroke="#1f2937" stroke-width="4" stroke-dasharray="8,8" />
            <line x1="500" y1="0" x2="300" y2="600" stroke="#1f2937" stroke-width="6" />
            <line x1="0" y1="300" x2="1200" y2="350" stroke="#1d2a57" stroke-width="4" />
        </svg>

        <!-- Cyber text banners -->
        <div class="absolute bottom-6 right-6 pointer-events-none text-right">
            <span class="text-[9px] font-black uppercase text-neon-cyan tracking-widest block drop-shadow-md">National Telemetry Grid</span>
            <span class="text-[8px] font-bold text-gray-600 block mt-0.5">Vector Mock Nodes System active</span>
        </div>
        
        <!-- Neighborhood label indicators -->
        <div class="absolute top-[50%] left-[32%] pointer-events-none text-gray-700 text-[10px] font-bold uppercase tracking-wider">Hazratganj</div>
        <div class="absolute top-[38%] left-[75%] pointer-events-none text-gray-700 text-[10px] font-bold uppercase tracking-wider">Gomti Nagar</div>
        <div class="absolute top-[80%] left-[8%] pointer-events-none text-gray-700 text-[10px] font-bold uppercase tracking-wider">Alambagh</div>
        <div class="absolute top-[20%] left-[65%] pointer-events-none text-gray-700 text-[10px] font-bold uppercase tracking-wider">Indira Nagar</div>
        <div class="absolute top-[30%] left-[15%] pointer-events-none text-gray-700 text-[10px] font-bold uppercase tracking-wider">Chowk</div>

        <!-- Virtual Popup Card (Renders when mockup marker clicked) -->
        <div id="mockInfoWindow" class="hidden absolute top-12 left-1/2 -translate-x-1/2 z-40 w-72 max-w-[90%] glass-panel rounded-2xl p-4 transition-all duration-300"></div>
    `;

    const baseDomain = CONFIG.API_BASE_URL.replace('/api', '');

    // Map issues as absolute coordinates
    issues.forEach(issue => {
        if (!issue.location || typeof issue.location.lat !== 'number' || typeof issue.location.lng !== 'number') return;

        // Coordinates mapping logic
        let xPercent = ((issue.location.lng - 80.88) / 0.17) * 100;
        let yPercent = (1 - (issue.location.lat - 26.78) / 0.14) * 100;

        // Clamp
        xPercent = Math.max(8, Math.min(92, xPercent));
        yPercent = Math.max(10, Math.min(88, yPercent));

        const statusColor = getMarkerColorHex(issue.status);

        // Marker Node
        const dot = document.createElement('div');
        dot.id = `mock-marker-${issue.id}`;
        dot.className = "absolute w-6 h-6 -ml-3 -mt-3 flex items-center justify-center cursor-pointer group active:scale-95 transition-transform z-10";
        dot.style.left = `${xPercent}%`;
        dot.style.top = `${yPercent}%`;

        dot.innerHTML = `
            <!-- Pulse Ring -->
            <div class="absolute w-full h-full rounded-full border animate-ping opacity-60 pointer-events-none" style="color: ${statusColor};"></div>
            <!-- Core Dot -->
            <div class="w-3 h-3 rounded-full shadow-lg border-2 border-white transition-transform group-hover:scale-125 z-10" style="background-color: ${statusColor};"></div>
        `;

        // Click Handler: shows custom mockup info popup
        dot.addEventListener('click', (e) => {
            e.stopPropagation();
            const imageUrl = `${baseDomain}${issue.image_url}`;
            const popup = mockContainer.querySelector('#mockInfoWindow');
            if (popup) {
                popup.innerHTML = `
                    <div class="relative">
                        <button onclick="this.parentNode.parentNode.classList.add('hidden')" class="absolute -top-1 -right-1 text-gray-400 hover:text-white p-1">
                            <span class="material-symbols-outlined text-sm">close</span>
                        </button>
                        <img src="${imageUrl}" alt="${issue.category}" class="w-full h-24 object-cover rounded-xl border border-white/5 mb-3" onerror="this.src='https://via.placeholder.com/200x100?text=No+Photo'">
                        <h4 class="text-sm font-bold text-white mb-0.5">${escapeHtml(issue.title || "Civic Issue")}</h4>
                        <div class="text-[10px] font-black uppercase text-neon-cyan mb-2 tracking-widest">${issue.category}</div>
                        <p class="text-xs text-text-muted line-clamp-2 leading-relaxed mb-3">${escapeHtml(issue.description || "")}</p>
                        <div class="flex justify-between items-center border-t border-white/10 pt-2.5">
                            <span class="text-[9px] font-bold px-2 py-0.5 rounded-md text-white" style="background-color: ${statusColor};">${issue.status}</span>
                            <span class="text-xs font-black text-neon-cyan">👍 ${issue.upvotes || 0}</span>
                        </div>
                    </div>
                `;
                popup.classList.remove('hidden');
            }
        });

        mockContainer.appendChild(dot);
    });

    // Close virtual popup when map clicked elsewhere
    mockContainer.addEventListener('click', () => {
        const popup = mockContainer.querySelector('#mockInfoWindow');
        if (popup) popup.classList.add('hidden');
    });

    mapTarget.appendChild(mockContainer);
}

/**
 * Returns premium HTML for InfoWindows
 */
function getInfoWindowHTML(issue, imageUrl, markerColor) {
    return `
        <div style="font-family:'Plus Jakarta Sans',sans-serif; color:#e2e8f0; background:rgba(13,17,38,0.95); padding:0.75rem; max-width:250px; border-radius:12px; box-shadow:0 10px 30px rgba(0,0,0,0.5);">
            <img src="${imageUrl}" alt="${issue.category}" style="width:100%; height:110px; object-fit:cover; border-radius:8px; margin-bottom:8px; border:1px solid rgba(255,255,255,0.05);" onerror="this.src='https://via.placeholder.com/250x110?text=No+Photo'">
            <h4 style="margin:0 0 4px 0; font-size:13px; font-weight:800; color:#fff; line-height:1.3;">${escapeHtml(issue.title || "Civic Issue")}</h4>
            <div style="font-size:9px; font-weight:900; color:#00f0ff; text-transform:uppercase; margin-bottom:6px; tracking-wider:0.05em;">${issue.category}</div>
            <p style="margin:0 0 10px 0; font-size:11px; color:#94a3b8; line-height:1.4;">${escapeHtml(issue.description || "")}</p>
            <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid rgba(255,255,255,0.1); padding-top:8px; margin-bottom:8px;">
                <span style="font-size:9px; background:${markerColor}15; color:${markerColor}; border:1px solid ${markerColor}30; padding:2px 6px; border-radius:4px; font-weight:800; text-transform:uppercase;">${issue.status}</span>
                <span style="font-size:10px; color:#a855f7; font-weight:800;">👍 Upvotes: ${issue.upvotes || 0}</span>
            </div>
            <button onclick="openActionPlanModal('${issue.id}')" style="width:100%; display:flex; align-items:center; justify-content:center; gap:4px; padding:6px 10px; background:rgba(0,240,255,0.1); border:1px solid rgba(0,240,255,0.3); border-radius:8px; color:#00f0ff; font-weight:800; font-size:9px; text-transform:uppercase; cursor:pointer; font-family:'Plus Jakarta Sans',sans-serif; transition:all 0.2s;">
                <span class="material-symbols-outlined" style="font-size:12px;">engineering</span>
                Resolution Plan
            </button>
        </div>
    `;
}

/**
 * Determines hex colors by status
 */
function getMarkerColorHex(status) {
    const normalized = (status || "").toLowerCase();
    if (normalized === 'in progress') return '#f97316'; // Orange
    if (normalized === 'resolved') return '#10b981';    // Green
    return '#ef4444'; // Red
}

/**
 * Basic data utility to sanitise external text context preventing script injectors
 */
function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;")
              .replace(/"/g, "&quot;")
              .replace(/'/g, "&#039;");
}