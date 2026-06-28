/**
 * Report Issue utility script for Community Hero
 * Handles coordinates locks, dynamic Google Maps picker, drag/drop file uploads, and forms validation.
 */

document.addEventListener('DOMContentLoaded', () => {
    const reportForm = document.getElementById('reportForm');
    const getLocationBtn = document.getElementById('getLocationBtn');
    const locationStatus = document.getElementById('locationStatus');
    const submitBtn = document.getElementById('submitBtn');
    
    // Auto-fill name if authenticated (no login requirement for local dev)
    setTimeout(() => {
        if (isAuthenticated() && nameInput) {
            nameInput.value = authenticatedUser.name;
            nameInput.readOnly = true;
            nameInput.disabled = true;
            nameInput.style.opacity = "0.7";
        }
    }, 500);
    const loadingOverlay = document.getElementById('loadingOverlay');
    const successAlert = document.getElementById('successAlert');
    
    const imageInput = document.getElementById('issueImage');
    const imagePreview = document.getElementById('imagePreview');
    const defaultDropzoneContent = document.querySelector('.default-dropzone-content');
    const fileNameDisplay = document.getElementById('fileNameDisplay');
    const dropzone = document.querySelector('.upload-dropzone');

    let currentLat = null;
    let currentLng = null;
    let map = null;
    let marker = null;

    // 1. File Upload Thumbnail Preview Binding
    if (imageInput && imagePreview) {
        imageInput.addEventListener('change', function(e) {
            const file = e.target.files[0];
            if (file) {
                fileNameDisplay.textContent = file.name;
                const reader = new FileReader();
                reader.onload = function(event) {
                    imagePreview.src = event.target.result;
                    imagePreview.classList.remove('hidden');
                    if (defaultDropzoneContent) {
                        defaultDropzoneContent.classList.add('opacity-0');
                    }
                };
                reader.readAsDataURL(file);
            } else {
                clearImagePreview();
            }
            validateForm();
        });
    }

    // 2. Drag & Drop File Uploads support
    if (dropzone && imageInput) {
        ['dragenter', 'dragover'].forEach(eventName => {
            dropzone.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
                dropzone.classList.add('border-[#00f0ff]', 'bg-neon-cyan/5');
            }, false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            dropzone.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
                dropzone.classList.remove('border-[#00f0ff]', 'bg-neon-cyan/5');
            }, false);
        });

        dropzone.addEventListener('drop', (e) => {
            const dt = e.dataTransfer;
            const files = dt.files;
            if (files.length) {
                imageInput.files = files;
                // Dispatch change event manually
                const event = new Event('change', { bubbles: true });
                imageInput.dispatchEvent(event);
            }
        });
    }

    function clearImagePreview() {
        if (imagePreview) {
            imagePreview.src = '';
            imagePreview.classList.add('hidden');
        }
        if (fileNameDisplay) {
            fileNameDisplay.textContent = "Upload or drag civic evidence photo here";
        }
        if (defaultDropzoneContent) {
            defaultDropzoneContent.classList.remove('opacity-0');
        }
    }

    // 3. Validation Cues
    const nameInput = document.getElementById('reporterName');
    const descInput = document.getElementById('description');

    if (nameInput) nameInput.addEventListener('input', validateForm);
    if (descInput) descInput.addEventListener('input', validateForm);

    function validateForm() {
        const hasName = nameInput && nameInput.value.trim().length > 0;
        const hasDesc = descInput && descInput.value.trim().length > 0;
        const hasImage = imageInput && imageInput.files.length > 0;
        const hasCoords = currentLat !== null && currentLng !== null;

        if (hasName && hasDesc && hasImage && hasCoords) {
            submitBtn.disabled = false;
            submitBtn.classList.remove('opacity-40');
            submitBtn.classList.add('glow-pulse');
        } else {
            submitBtn.disabled = true;
            submitBtn.classList.add('opacity-40');
            submitBtn.classList.remove('glow-pulse');
        }
    }

    // Initialize Map Picker Pipeline
    initializeReportMapPipeline();

    async function initializeReportMapPipeline() {
        try {
            const response = await fetch(`${CONFIG.API_BASE_URL}/config/maps-key`);
            if (!response.ok) throw new Error("Could not acquire Google Maps API credentials.");
            const data = await response.json();
            
            if (!data.key || data.key.includes("your_google_maps_api_key_here")) {
                console.warn("Valid Google Maps API Key missing from backend. Loading offline coordinates picker.");
                showOfflineMapPicker();
                return;
            }

            // Inject loader script
            injectGoogleMapsLoader(data.key);

        } catch (error) {
            console.error("Map initialization failed:", error);
            showOfflineMapPicker();
        }
    }

    function injectGoogleMapsLoader(apiKey) {
        const script = document.createElement('script');
        script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&callback=initReportMap`;
        script.async = true;
        script.defer = true;
        script.onerror = () => {
            console.error("Google Maps loader failed. Showing offline mockup.");
            showOfflineMapPicker();
        };
        document.head.appendChild(script);
    }

    // Global callback for Google Maps Picker
    window.initReportMap = function() {
        const defaultCenter = { lat: 26.8467, lng: 80.9462 }; // Lucknow

        const mapOptions = {
            zoom: 13,
            center: defaultCenter,
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false,
            styles: [
                { elementType: "geometry", stylers: [{ color: "#060814" }] },
                { elementType: "labels.text.fill", stylers: [{ color: "#94a3b8" }] },
                { featureType: "poi", elementType: "labels", stylers: [{ visibility: "off" }] },
                { featureType: "road", elementType: "geometry", stylers: [{ color: "#111827" }] },
                { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#1d2a57" }] },
                { featureType: "water", elementType: "geometry", stylers: [{ color: "#0c1530" }] }
            ]
        };

        map = new google.maps.Map(document.getElementById('reportMap'), mapOptions);

        marker = new google.maps.Marker({
            position: defaultCenter,
            map: map,
            draggable: true,
            title: "Drag to refine coordinates",
            icon: {
                path: google.maps.SymbolPath.BACKWARD_CLOSED_ARROW,
                scale: 6,
                fillColor: '#00f0ff',
                fillOpacity: 0.95,
                strokeWeight: 1.5,
                strokeColor: '#ffffff'
            }
        });

        // Setup default coords
        updateCoordinates(defaultCenter.lat, defaultCenter.lng, " लखनऊ ");

        // Marker dragend triggers coordinates updates
        marker.addListener('dragend', () => {
            const pos = marker.getPosition();
            updateCoordinates(pos.lat(), pos.lng(), "Manual Refinement");
        });

        // Map tap triggers pin reposition
        map.addListener('click', (event) => {
            const clickedPos = event.latLng;
            marker.setPosition(clickedPos);
            updateCoordinates(clickedPos.lat(), clickedPos.lng(), "Manual Refinement");
        });

        // Auto lock user geolocation
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const userLoc = {
                        lat: position.coords.latitude,
                        lng: position.coords.longitude
                    };
                    map.setCenter(userLoc);
                    map.setZoom(15);
                    marker.setPosition(userLoc);
                    updateCoordinates(userLoc.lat, userLoc.lng, "GPS Locked");
                },
                () => console.log("Default map focus kept.")
            );
        }
    };

    function showOfflineMapPicker() {
        const pickerTarget = document.getElementById('reportMap');
        if (pickerTarget) {
            pickerTarget.innerHTML = `
                <div class="w-full h-full bg-[#070913] flex flex-col items-center justify-center p-4 text-center select-none" style="background-image:radial-gradient(circle, rgba(0,240,255,0.02) 1px, transparent 1px); background-size:20px 20px;">
                    <span class="material-symbols-outlined text-neon-cyan animate-bounce text-2xl mb-1">location_searching</span>
                    <span class="text-[10px] font-black uppercase text-white tracking-widest block">Offline Telemetry Active</span>
                    <span class="text-[9px] text-[#94a3b8]/60 mt-0.5 max-w-xs block">Simulated National Grid active. Auto-mapping coordinate locks.</span>
                </div>
            `;
            // Secure mockup coordinates automatically
            updateCoordinates(26.8467, 80.9462, "Simulated telemetry grid");
        }
    }

    function updateCoordinates(lat, lng, source) {
        currentLat = lat;
        currentLng = lng;
        if (locationStatus) {
            locationStatus.innerHTML = `
                <span class="inline-flex items-center gap-1.5 text-neon-cyan font-bold tracking-wide">
                    <span class="w-1.5 h-1.5 rounded-full bg-status-resolved animate-pulse"></span>
                    ${source}: ${currentLat.toFixed(5)}, ${currentLng.toFixed(5)}
                </span>
            `;
        }
        validateForm();
    }

    // 4. GPS Lock triggers
    getLocationBtn.addEventListener('click', () => {
        if (!navigator.geolocation) {
            alert("Geolocation is not supported by your browser.");
            return;
        }

        getLocationBtn.disabled = true;
        getLocationBtn.innerHTML = `
            <span class="material-symbols-outlined text-lg animate-spin">sync</span>
            <span>Securing Satellite Lock...</span>
        `;

        navigator.geolocation.getCurrentPosition(
            (position) => {
                const userLat = position.coords.latitude;
                const userLng = position.coords.longitude;
                
                if (map && marker) {
                    const userLoc = { lat: userLat, lng: userLng };
                    map.setCenter(userLoc);
                    map.setZoom(15);
                    marker.setPosition(userLoc);
                }
                
                updateCoordinates(userLat, userLng, "GPS Locked");
                
                // Reset button UI
                getLocationBtn.disabled = false;
                getLocationBtn.innerHTML = `
                    <span class="material-symbols-outlined text-lg">my_location</span>
                    <span>Get My Location</span>
                `;
            },
            (error) => {
                console.error("GPS error:", error);
                alert("Failed to lock GPS. Drag pin on map manually.");
                getLocationBtn.disabled = false;
                getLocationBtn.innerHTML = `
                    <span class="material-symbols-outlined text-lg">my_location</span>
                    <span>Get My Location</span>
                `;
            }
        );
    });

    // 5. Forms Submission
    reportForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        if (currentLat === null || currentLng === null) {
            alert("Please lock your coordinates on the map picker first.");
            return;
        }

        const nameValue = nameInput.value.trim();
        const descValue = descInput.value.trim();
        const imageFile = imageInput.files[0];
        const confirmEmailVal = document.getElementById('confirmEmail') ? document.getElementById('confirmEmail').value : '';

        const formData = new FormData();
        formData.append('image', imageFile);
        formData.append('description', descValue);
        formData.append('reporter_name', nameValue);
        formData.append('user_id', GUEST_USER_ID);
        formData.append('lat', currentLat);
        formData.append('lng', currentLng);
        formData.append('confirm_email', confirmEmailVal);

        try {
            // Display loading overlay
            loadingOverlay.classList.remove('hidden');
            submitBtn.disabled = true;

            const result = await submitIssue(formData);
            console.log("Telemetry Result:", result);

            // Clean forms
            reportForm.reset();
            clearImagePreview();

            // Re-center marker Lucknow default
            const defaultCenter = { lat: 26.8467, lng: 80.9462 };
            if (map && marker) {
                map.setCenter(defaultCenter);
                map.setZoom(13);
                marker.setPosition(defaultCenter);
            }
            updateCoordinates(defaultCenter.lat, defaultCenter.lng, " लखनऊ ");

            // Show success toast
            successAlert.classList.remove('hidden');
            setTimeout(() => {
                successAlert.classList.add('hidden');
            }, 5000);

        } catch (error) {
            alert("Submission error: " + error.message);
        } finally {
            loadingOverlay.classList.add('hidden');
            validateForm();
        }
    });
});