"use strict";

const ACCOUNTS_KEY = "breachers-scrim-accounts";
const SESSION_KEY = "breachers-scrim-session";
const QUEUE_KEY = "breachers-scrim-queue";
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

const role = getRole(activeName);
const controlPanelLink = document.getElementById("control-panel-link");
if (controlPanelLink) controlPanelLink.hidden = !currentAccount || (role !== "owner" && role !== "moderator");

const headerProfile = document.querySelector(".header-profile-button");
const headerAvatar = document.getElementById("header-profile-avatar");
if (headerProfile) headerProfile.href = "queue.html";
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

const stripPlayers = document.getElementById("strip-players");
if (stripPlayers) {
  const queue = readStorage(QUEUE_KEY, []);
  const count = Array.isArray(queue) ? queue.length : 0;
  stripPlayers.innerHTML = `${String(count).padStart(2, "0")}<span>/10</span>`;
}
