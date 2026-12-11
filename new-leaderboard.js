"use strict";

(async function () {
  async function refresh() {
    const snapshot = await Breachers.state().catch(() => null);
    if (!snapshot) return;
    const body = document.getElementById("leaderboard-body");
    if (!body) return;
    const rankings = [...(snapshot.leaderboard || [])].sort((a, b) => (b.points || 0) - (a.points || 0)).slice(0, 20);
    body.replaceChildren();
    for (let index = 0; index < 20; index += 1) {
      const row = document.createElement("tr");
      const player = rankings[index];
      if (player) {
        row.innerHTML = `<td>#${String(index + 1).padStart(2, "0")}</td><td><span class="rank-player"><span class="rank-avatar"></span><span class="rank-name"></span></span></td><td></td><td></td><td class="points"></td>`;
        row.querySelector(".rank-name").textContent = player.name;
        row.querySelector(".rank-avatar").textContent = String(player.name).slice(0, 2).toUpperCase();
        row.cells[2].textContent = player.wins ?? "—";
        row.cells[3].textContent = player.winRate ?? "—";
        row.cells[4].textContent = player.points ?? "—";
      } else row.innerHTML = `<td>#${String(index + 1).padStart(2, "0")}</td><td><span class="rank-player rank-player-empty"><span class="rank-avatar rank-avatar-empty">—</span><span>Empty</span></span></td><td class="empty-stat">—</td><td class="empty-stat">—</td><td class="empty-stat">—</td>`;
      body.append(row);
    }
    const topName = document.getElementById("top-player-name");
    if (topName) topName.textContent = rankings[0]?.name || "No leader yet";

    const headerAvatar = document.getElementById("header-profile-avatar");
    if (headerAvatar) {
      headerAvatar.replaceChildren();
      if (snapshot.account?.avatar?.startsWith("data:image/")) { const image = document.createElement("img"); image.className = "avatar-image"; image.src = snapshot.account.avatar; image.alt = ""; headerAvatar.append(image); }
      else headerAvatar.textContent = snapshot.account ? snapshot.account.name.slice(0, 2).toUpperCase() : "";
    }
  }
  window.addEventListener("breachers-state", refresh);
  await refresh();
})();
