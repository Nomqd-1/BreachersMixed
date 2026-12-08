"use strict";

const ACCOUNTS_KEY = "breachers-scrim-accounts";
const SESSION_KEY = "breachers-scrim-session";
const OWNER_ACCOUNT = "lab";

function readStorage(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : JSON.parse(stored);
  } catch (_) {
    return fallback;
  }
}

function readSession() {
  try { return (sessionStorage.getItem(SESSION_KEY) || "").toLowerCase(); } catch (_) { return ""; }
}

const accounts = readStorage(ACCOUNTS_KEY, {});
const activeName = readSession();
const currentAccount = accounts && typeof accounts === "object" ? accounts[activeName] : null;

function getRole(name) {
  if (!name) return "";
  if (name.toLowerCase() === OWNER_ACCOUNT) return "owner";
  return accounts[name]?.role === "moderator" ? "moderator" : "";
}

const controlPanelLink = document.getElementById("control-panel-link");
const role = getRole(activeName);
if (controlPanelLink) controlPanelLink.hidden = !currentAccount || (role !== "owner" && role !== "moderator");

const headerAvatar = document.getElementById("header-profile-avatar");
if (headerAvatar && currentAccount) {
  headerAvatar.replaceChildren();
  if (typeof currentAccount.avatar === "string" && /^data:image\/(?:png|jpeg|webp);base64,/i.test(currentAccount.avatar)) {
    const image = document.createElement("img");
    image.className = "avatar-image";
    image.src = currentAccount.avatar;
    image.alt = "";
    headerAvatar.append(image);
  } else {
    headerAvatar.textContent = String(currentAccount.name || "").slice(0, 2).toUpperCase();
  }
}

const leaderboardBody = document.getElementById("leaderboard-body");
for (let index = 0; index < 20; index += 1) {
  const row = document.createElement("tr");
  row.innerHTML = `<td>#${String(index + 1).padStart(2, "0")}</td><td><span class="rank-player rank-player-empty"><span class="rank-avatar rank-avatar-empty" aria-hidden="true">—</span><span>Empty</span></span></td><td class="empty-stat">—</td><td class="empty-stat">—</td><td class="empty-stat">—</td>`;
  leaderboardBody.append(row);
}
