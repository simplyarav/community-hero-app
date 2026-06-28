/**
 * Dashboard script for Community Hero
 * Handles dynamic telemetry aggregates, category progress bars, and HTML5 grid activity animations.
 */

document.addEventListener('DOMContentLoaded', async () => {
    // 1. Initialize Canvas Telemetry Graph
    setupTelemetryCanvas();

    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/issues`);
        if (!response.ok) throw new Error("Failed to fetch issues.");
        const issues = await response.json();

        // 2. Compute Aggregated Stats
        let stats = { total: issues.length, reported: 0, inProgress: 0, resolved: 0 };
        const categoryCounts = {};

        issues.forEach(issue => {
            const status = (issue.status || "").toLowerCase();
            if (status === 'pending' || status === 'reported') stats.reported++;
            else if (status === 'in progress') stats.inProgress++;
            else if (status === 'resolved') stats.resolved++;

            const cat = issue.category || "Other";
            categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
        });

        // 3. Populate Metric Cards (Animated count up)
        animateCount('stat-total', stats.total);
        animateCount('stat-reported', stats.reported);
        animateCount('stat-progress', stats.inProgress);
        animateCount('stat-resolved', stats.resolved);

        // 4. Render Category Distribution Fills
        const categoryContainer = document.getElementById('categoryBreakdownContainer');
        if (categoryContainer) {
            categoryContainer.innerHTML = ''; // Clear loading indicator

            const colors = [
                { text: 'text-[#00f0ff]', bg: 'bg-[#00f0ff]', shadow: 'rgba(0, 240, 255, 0.4)' },
                { text: 'text-[#a855f7]', bg: 'bg-[#a855f7]', shadow: 'rgba(168, 85, 247, 0.4)' },
                { text: 'text-[#3b82f6]', bg: 'bg-[#3b82f6]', shadow: 'rgba(59, 130, 246, 0.4)' },
                { text: 'text-[#ffff00]', bg: 'bg-[#ffff00]', shadow: 'rgba(255, 255, 0, 0.4)' },
                { text: 'text-[#10b981]', bg: 'bg-[#10b981]', shadow: 'rgba(16, 185, 129, 0.4)' }
            ];

            if (issues.length === 0) {
                categoryContainer.innerHTML = '<div class="text-center py-6 text-gray-500 text-xs">No active reports yet to formulate breakdown metrics.</div>';
                return;
            }

            Object.entries(categoryCounts).forEach(([category, count], index) => {
                const percentage = Math.round((count / issues.length) * 100);
                const colorSet = colors[index % colors.length];
                const row = document.createElement('div');
                row.className = "flex flex-col gap-2";
                
                row.innerHTML = `
                    <div class="flex justify-between items-center">
                        <span class="text-xs font-semibold text-white tracking-wide uppercase">${category}</span>
                        <span class="text-xs font-bold ${colorSet.text}">${percentage}%</span>
                    </div>
                    <div class="neon-conduit-track">
                        <!-- We animate width on load -->
                        <div class="neon-conduit-fill ${colorSet.bg}" style="width: 0%; background-color: currentColor; box-shadow: 0 0 10px ${colorSet.shadow};"></div>
                    </div>
                `;
                categoryContainer.appendChild(row);

                // Animate progress width width timeout
                setTimeout(() => {
                    row.querySelector('.neon-conduit-fill').style.width = `${percentage}%`;
                }, 100);
            });
        }

    } catch (error) {
        console.error("Dashboard Error:", error);
    }
});

/**
 * Smoothly animates numbers count up
 */
function animateCount(elementId, targetValue) {
    const el = document.getElementById(elementId);
    if (!el) return;

    let start = 0;
    const duration = 1200; // ms
    const stepTime = Math.max(Math.floor(duration / (targetValue || 1)), 15);
    
    if (targetValue === 0) {
        el.textContent = "0";
        return;
    }

    const timer = setInterval(() => {
        start += 1;
        el.textContent = start;
        if (start >= targetValue) {
            clearInterval(timer);
            el.textContent = targetValue; // Snap to target
        }
    }, stepTime);
}

/**
 * Creates and runs the glowing sine waves grid animation inside canvas
 */
function setupTelemetryCanvas() {
    const canvas = document.getElementById('telemetryCanvas');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    
    // Fit canvas bounds to its layout box
    function resize() {
        canvas.width = canvas.parentElement.clientWidth;
        canvas.height = canvas.parentElement.clientHeight;
    }
    resize();
    window.addEventListener('resize', resize);

    let offset = 0;

    function animate() {
        if (!document.getElementById('telemetryCanvas')) return; // Stop loop if page changes
        
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Draw grid lines in canvas background
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.03)';
        ctx.lineWidth = 1;
        for (let i = 0; i < canvas.width; i += 40) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i, canvas.height);
            ctx.stroke();
        }
        for (let i = 0; i < canvas.height; i += 20) {
            ctx.beginPath();
            ctx.moveTo(0, i);
            ctx.lineTo(canvas.width, i);
            ctx.stroke();
        }

        // Draw sine wave 1 (cyan glow)
        ctx.beginPath();
        ctx.strokeStyle = '#00f0ff';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#00f0ff';
        ctx.shadowBlur = 8;
        
        ctx.moveTo(0, canvas.height / 2);
        for (let x = 0; x < canvas.width; x++) {
            const y = canvas.height / 2 + Math.sin(x * 0.015 + offset) * 25 + Math.cos(x * 0.005 + offset * 0.5) * 8;
            ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0; // Reset glow

        // Draw wave 2 (purple wave)
        ctx.beginPath();
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 1.2;
        ctx.moveTo(0, canvas.height / 2);
        for (let x = 0; x < canvas.width; x++) {
            const y = canvas.height / 2 + Math.sin(x * 0.025 + offset * 1.5) * 15 + Math.sin(x * 0.008 - offset) * 10;
            ctx.lineTo(x, y);
        }
        ctx.stroke();

        offset += 0.04;
        requestAnimationFrame(animate);
    }
    
    animate();
}