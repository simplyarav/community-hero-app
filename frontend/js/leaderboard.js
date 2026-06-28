document.addEventListener('DOMContentLoaded', async () => {
    const leaderboardList = document.getElementById('leaderboardList');
    const loadingIndicator = document.getElementById('loadingIndicator');
    const totalReportsCount = document.getElementById('totalReportsCount');
    const totalUpvotesCount = document.getElementById('totalUpvotesCount');

    try {
        // Fetch all issues to aggregate stats
        const response = await fetch(`${CONFIG.API_BASE_URL}/issues`);
        if (!response.ok) throw new Error("Failed to fetch issues.");
        const issues = await response.json();

        // 1. Calculate and populate summary stats
        let totalUpvotes = 0;
        issues.forEach(issue => {
            totalUpvotes += (issue.upvotes || 0);
        });
        if (totalReportsCount) totalReportsCount.textContent = issues.length;
        if (totalUpvotesCount) {
            totalUpvotesCount.textContent = totalUpvotes >= 1000 ? (totalUpvotes / 1000).toFixed(1) + 'k' : totalUpvotes;
        }

        // 2. Aggregate Data by user_id
        const users = {};
        issues.forEach(issue => {
            const uid = issue.user_id;
            const name = issue.reporter_name || "Anonymous Hero";
            
            if (!users[uid]) {
                users[uid] = { name: name, issuesReported: 0, points: 0 };
            }

            users[uid].issuesReported += 1;
            // Points: 10 pts per report + 5 pts per engagement (upvotes + verifications)
            const engagement = (issue.upvotes || 0) + (issue.verifications || 0);
            users[uid].points += 10 + (engagement * 5);
        });

        // 3. Sort by points descending
        const sortedUsers = Object.values(users).sort((a, b) => b.points - a.points);

        // 4. Clear existing content and render list cards
        if (leaderboardList) {
            leaderboardList.innerHTML = '';
            loadingIndicator.classList.add('hidden');
            leaderboardList.classList.remove('hidden');

            if (sortedUsers.length === 0) {
                leaderboardList.innerHTML = '<div class="text-center py-12 text-gray-500 text-xs">No contributors logged in grid telemetry yet.</div>';
            } else {
                sortedUsers.forEach((user, index) => {
                    const rank = index + 1;
                    let badgeClass = "bg-[#2a2e39] text-[#00f0ff]"; // Default
                    
                    if (rank === 1) badgeClass = "badge-gold";
                    else if (rank === 2) badgeClass = "badge-silver";
                    else if (rank === 3) badgeClass = "badge-bronze";

                    const row = document.createElement('div');
                    row.className = "flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/5 hover:border-[#00f0ff]/30 hover:bg-white/10 transition-colors group";
                    
                    row.innerHTML = `
                        <div class="flex items-center gap-4 min-w-0">
                            <div class="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${badgeClass} shrink-0">
                                ${rank}
                            </div>
                            <div class="w-10 h-10 rounded-full bg-[#15181f] border border-white/10 flex items-center justify-center text-xs font-bold text-[#00f0ff] uppercase shrink-0">
                                ${user.name.substring(0, 2)}
                            </div>
                            <div class="min-w-0">
                                <h4 class="text-xs font-bold text-white truncate group-hover:text-[#00f0ff] transition-colors">
                                    ${escapeHtml(user.name)}
                                </h4>
                                <p class="text-[9px] font-bold text-gray-500 uppercase tracking-wider mt-0.5">
                                    ${rank === 1 ? 'Master Mapper' : rank <= 3 ? 'Grid Expert' : 'Contributor'}
                                </p>
                            </div>
                        </div>
                        <div class="text-right shrink-0">
                            <span class="text-sm font-bold text-[#00f0ff] neon-glow-cyan">${user.points}</span>
                            <p class="text-[9px] font-bold text-gray-500 uppercase tracking-wider mt-0.5">PTS</p>
                        </div>
                    `;
                    leaderboardList.appendChild(row);
                });
            }
        }

        // 5. Render Dynamic Category Impact Breakdown
        const categoryCounts = {};
        issues.forEach(issue => {
            const cat = issue.category || "Other";
            categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
        });

        const impactGrid = document.getElementById('categoryImpactGrid');
        if (impactGrid && issues.length > 0) {
            impactGrid.innerHTML = ''; // Clear loading indicators
            
            const colors = [
                { text: 'text-primary-fixed-dim', bg: 'bg-primary-fixed-dim', shadow: 'rgba(0,219,233,0.4)' },
                { text: 'text-[#dfb7ff]', bg: 'bg-[#dfb7ff]', shadow: 'rgba(223,183,255,0.4)' },
                { text: 'text-gray-400', bg: 'bg-gray-400', shadow: 'rgba(150,150,150,0.3)' },
                { text: 'text-[#ffff00]', bg: 'bg-[#ffff00]', shadow: 'rgba(255,255,0,0.4)' },
                { text: 'text-[#00ff00]', bg: 'bg-[#00ff00]', shadow: 'rgba(0,255,0,0.4)' }
            ];

            Object.entries(categoryCounts).forEach(([category, count], index) => {
                const percentage = Math.round((count / issues.length) * 100);
                const colorSet = colors[index % colors.length];
                const card = document.createElement('div');
                card.className = "flex flex-col gap-2";
                card.innerHTML = `
                    <div class="flex justify-between items-end">
                        <span class="text-[10px] font-bold tracking-wider text-gray-400 uppercase">${category}</span>
                        <span class="text-xs font-bold ${colorSet.text}">${percentage}%</span>
                    </div>
                    <div class="w-full h-2.5 bg-[#07080a] rounded-full overflow-hidden border border-white/5 shadow-inner">
                        <div class="h-full ${colorSet.bg} rounded-full" style="width: ${percentage}%; box-shadow: 0 0 10px ${colorSet.shadow};"></div>
                    </div>
                `;
                impactGrid.appendChild(card);
            });
        }

        // 6. Render Quests Grid
        const questsGrid = document.getElementById('citizenQuestsGrid');
        if (questsGrid) {
            questsGrid.innerHTML = '';
            
            const guestUserId = localStorage.getItem('guest_user_id') || 'guest_temp';
            const myIssues = issues.filter(i => i.user_id === guestUserId);
            const myUpvoted = issues.some(i => i.upvoted_by && i.upvoted_by.includes(guestUserId));

            const badges = [
                {
                    id: "eco_guardian",
                    name: "Eco-Guardian",
                    description: "Report 1 Garbage issue",
                    icon: "delete_outline",
                    unlocked: myIssues.some(i => i.category && i.category.toLowerCase() === 'garbage'),
                    color: "text-status-resolved border-[#10b981]/30 bg-[#10b981]/10",
                    glow: "rgba(16,185,129,0.3)"
                },
                {
                    id: "pothole_patrol",
                    name: "Pothole Patrol",
                    description: "Report 1 Road issue",
                    icon: "edit_road",
                    unlocked: myIssues.some(i => i.category && i.category.toLowerCase() === 'road'),
                    color: "text-status-progress border-[#f97316]/30 bg-[#f97316]/10",
                    glow: "rgba(249,115,22,0.3)"
                },
                {
                    id: "hydro_warrior",
                    name: "Hydro-Warrior",
                    description: "Report 1 Water issue",
                    icon: "water_drop",
                    unlocked: myIssues.some(i => i.category && i.category.toLowerCase() === 'water'),
                    color: "text-neon-cyan border-[#00f0ff]/30 bg-[#00f0ff]/10",
                    glow: "rgba(0,240,255,0.3)"
                },
                {
                    id: "civic_leader",
                    name: "Civic Leader",
                    description: "Upvote 1 civic issue",
                    icon: "thumb_up",
                    unlocked: myUpvoted,
                    color: "text-[#a855f7] border-[#a855f7]/30 bg-[#a855f7]/10",
                    glow: "rgba(168,85,247,0.3)"
                }
            ];

            badges.forEach(badge => {
                const bCard = document.createElement('div');
                if (badge.unlocked) {
                    bCard.className = `flex flex-col items-center justify-center p-5 rounded-2xl border ${badge.color} text-center shadow-[0_0_15px_${badge.glow}] relative overflow-hidden transition-all duration-300 hover:scale-[1.03]`;
                    bCard.innerHTML = `
                        <div class="w-12 h-12 rounded-full border border-current flex items-center justify-center mb-3">
                            <span class="material-symbols-outlined text-2xl" style="font-variation-settings: 'FILL' 1;">${badge.icon}</span>
                        </div>
                        <h4 class="font-black text-sm text-white">${badge.name}</h4>
                        <p class="text-[10px] text-gray-300 mt-1 font-medium">${badge.description}</p>
                        <span class="absolute top-2 right-2 text-[8px] font-black uppercase tracking-wider bg-current/25 px-1.5 py-0.5 rounded text-white">Unlocked</span>
                    `;
                } else {
                    bCard.className = "flex flex-col items-center justify-center p-5 rounded-2xl border border-white/5 bg-white/[0.02] text-center opacity-40 grayscale relative";
                    bCard.innerHTML = `
                        <div class="w-12 h-12 rounded-full border border-gray-600 flex items-center justify-center mb-3 text-gray-500">
                            <span class="material-symbols-outlined text-2xl" style="font-variation-settings: 'FILL' 0;">lock</span>
                        </div>
                        <h4 class="font-black text-sm text-gray-400">${badge.name}</h4>
                        <p class="text-[10px] text-gray-500 mt-1 font-medium">${badge.description}</p>
                        <span class="absolute top-2 right-2 text-[8px] font-black uppercase tracking-wider bg-white/5 border border-white/5 px-1.5 py-0.5 rounded text-gray-500">Locked</span>
                    `;
                }
                questsGrid.appendChild(bCard);
            });
        }

    } catch (error) {
        console.error("Leaderboard Error:", error);
        if (loadingIndicator) {
            loadingIndicator.textContent = "Unable to load leaderboard data.";
        }
    }
});

// Utility to prevent XSS
function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>"']/g, function(m) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m];
    });
}