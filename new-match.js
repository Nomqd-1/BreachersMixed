"use strict";

(async function () {
  const content = document.getElementById("match-content");
  const unavailable = document.getElementById("match-unavailable");
  const unavailableMessage = document.getElementById("match-unavailable-message");

  function slot(player, index) {
    const li = document.createElement("li"); li.className = player ? "team-player" : "team-player team-player-open";
    const number = document.createElement("span"); number.className = "team-player-number"; number.textContent = String(index + 1).padStart(2, "0");
    const name = document.createElement("span"); name.className = "team-player-name"; name.textContent = player?.name || "Open slot";
    const status = document.createElement("span"); status.className = "team-player-status"; status.textContent = player ? "QUEUED" : "WAITING";
    li.append(number, name, status); return li;
  }

  function renderTeam(container, players) { if (!container) return; container.replaceChildren(); for (let index = 0; index < 5; index += 1) container.append(slot(players[index] || null, index)); }

  async function refresh() {
    const snapshot = await Breachers.state().catch(() => null);
    if (!snapshot) return;
    if (!snapshot.match) {
      if (content) content.hidden = true;
      if (unavailable) unavailable.hidden = false;
      if (unavailableMessage) unavailableMessage.textContent = "Join the queue with at least two players to start a match.";
      return;
    }
    if (content) content.hidden = false;
    if (unavailable) unavailable.hidden = true;
    const room = document.getElementById("match-room-name"); const password = document.getElementById("match-password");
    if (room) room.textContent = snapshot.match.roomName;
    if (password) password.textContent = snapshot.match.password;
    const playerCount = snapshot.match.teamA.length + snapshot.match.teamB.length;
    const matchCount = document.getElementById("match-count"); if (matchCount) matchCount.textContent = `${String(playerCount).padStart(2, "0")} / 10 PLAYERS`;
    const rosterCount = document.getElementById("match-roster-count"); if (rosterCount) rosterCount.textContent = `${playerCount} / 10 spots filled`;
    renderTeam(document.getElementById("team-a"), snapshot.match.teamA);
    renderTeam(document.getElementById("team-b"), snapshot.match.teamB);
  }

  document.querySelectorAll("[data-copy]").forEach((button) => button.addEventListener("click", async () => {
    const snapshot = await Breachers.state().catch(() => null); const value = snapshot?.match?.[button.dataset.copy];
    if (!value) return;
    try { await navigator.clipboard.writeText(value); document.getElementById("match-copy-status").textContent = "Copied to clipboard."; }
    catch (_) { document.getElementById("match-copy-status").textContent = "Copy unavailable. Select the number manually."; }
  }));

  window.addEventListener("breachers-state", refresh);
  await refresh();
})();
