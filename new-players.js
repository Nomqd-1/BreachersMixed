"use strict";

(async function () {
  let entries = [];

  function roleBadge(role) {
    if (!role) return null;
    const badge = document.createElement("span"); badge.className = `role-badge role-badge-${role}`; badge.textContent = role === "owner" ? "OWNER" : "MOD"; return badge;
  }

  function avatar(container, account, name) {
    container.replaceChildren();
    if (account?.avatar?.startsWith("data:image/")) { const image = document.createElement("img"); image.className = "avatar-image"; image.src = account.avatar; image.alt = ""; container.append(image); }
    else container.textContent = String(name || "?").slice(0, 2).toUpperCase();
  }

  async function refresh() {
    const snapshot = await Breachers.state().catch(() => null);
    if (!snapshot) return;
    entries = Object.entries(snapshot.accounts || {}).map(([key, account]) => ({ key, account })).sort((a, b) => a.account.name.localeCompare(b.account.name));
    render(document.getElementById("player-search")?.value || "");

    const headerAvatar = document.getElementById("header-profile-avatar");
    if (headerAvatar) avatar(headerAvatar, snapshot.account, snapshot.account?.name);
  }

  function render(query) {
    const grid = document.getElementById("players-grid");
    if (!grid) return;
    const term = query.trim().toLowerCase();
    const filtered = entries.filter(({ key, account }) => `${account.name} ${account.email || ""} ${key}`.toLowerCase().includes(term));
    grid.replaceChildren();
    filtered.forEach(({ key, account }) => {
      const card = document.createElement("article"); card.className = "player-card";
      const picture = document.createElement("div"); picture.className = "player-card-avatar"; avatar(picture, account, account.name);
      const identity = document.createElement("div"); identity.className = "player-card-identity";
      const nameLine = document.createElement("div"); nameLine.className = "player-card-name-line";
      const name = document.createElement("strong"); name.textContent = account.name; nameLine.append(name);
      const badge = roleBadge(key === "lab" ? "owner" : account.role); if (badge) nameLine.append(badge);
      const status = document.createElement("span"); status.className = "player-status"; status.textContent = "COMMUNITY MEMBER";
      identity.append(nameLine, status);
      const divider = document.createElement("div"); divider.className = "player-card-divider";
      const tracker = document.createElement("a"); tracker.className = "player-card-tracker"; tracker.textContent = "Open Breachers Tracker ↗"; tracker.rel = "noopener noreferrer";
      if (account.trackerUrl) { tracker.href = account.trackerUrl; tracker.target = "_blank"; }
      card.append(picture, identity, divider, tracker); grid.append(card);
    });
    document.getElementById("players-count").textContent = String(entries.length);
    document.getElementById("players-result-count").textContent = `${filtered.length} ${filtered.length === 1 ? "result" : "results"}`;
    document.getElementById("players-empty").hidden = filtered.length > 0;
  }

  document.getElementById("player-search")?.addEventListener("input", (event) => render(event.target.value));
  window.addEventListener("breachers-state", refresh);
  await refresh();
})();
