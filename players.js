"use strict";

const ACCOUNTS_KEY = "breachers-scrim-accounts";
const SESSION_KEY = "breachers-scrim-session";
const BANNED_KEY = "breachers-scrim-banned";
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

const accountsValue = readStorage(ACCOUNTS_KEY, {});
const accounts = accountsValue && typeof accountsValue === "object" && !Array.isArray(accountsValue) ? accountsValue : {};
const activeName = readSession();
const currentAccount = accounts[activeName] || null;

function getRole(accountKey) {
  if (accountKey === OWNER_ACCOUNT) return "owner";
  return accounts[accountKey]?.role === "moderator" ? "moderator" : "";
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

function isBanned(accountKey) {
  const bans = readStorage(BANNED_KEY, []);
  if (!Array.isArray(bans)) return false;
  return bans.some((ban) => (typeof ban === "string" ? ban : ban.accountName).toLowerCase() === accountKey);
}

function setAvatar(container, account, fallbackName) {
  container.replaceChildren();
  if (typeof account?.avatar === "string" && /^data:image\/(?:png|jpeg|webp);base64,/i.test(account.avatar)) {
    const image = document.createElement("img");
    image.className = "avatar-image";
    image.src = account.avatar;
    image.alt = `${fallbackName} profile picture`;
    container.append(image);
  } else {
    container.textContent = String(fallbackName || "?").slice(0, 2).toUpperCase();
  }
}

function createRoleBadge(playerRole) {
  if (!playerRole) return null;
  const badge = document.createElement("span");
  badge.className = `role-badge role-badge-${playerRole}`;
  badge.textContent = playerRole === "owner" ? "OWNER" : "MOD";
  return badge;
}

let playerEntries = Object.keys(accounts)
  .filter((accountKey) => accounts[accountKey] && typeof accounts[accountKey].name === "string")
  .map((accountKey) => ({ accountKey, account: accounts[accountKey] }))
  .sort((left, right) => left.account.name.localeCompare(right.account.name));

const grid = document.getElementById("players-grid");
const search = document.getElementById("player-search");
const count = document.getElementById("players-count");
const resultCount = document.getElementById("players-result-count");
const empty = document.getElementById("players-empty");

function renderPlayers(query = "") {
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = playerEntries.filter(({ accountKey, account }) => {
    const searchable = `${account.name || ""} ${account.email || ""} ${accountKey}`.toLowerCase();
    return searchable.includes(normalizedQuery);
  });

  grid.replaceChildren();
  filtered.forEach(({ accountKey, account }) => {
    const card = document.createElement("article");
    card.className = "player-card";

    const avatar = document.createElement("div");
    avatar.className = "player-card-avatar";
    setAvatar(avatar, account, account.name);

    const identity = document.createElement("div");
    identity.className = "player-card-identity";
    const nameLine = document.createElement("div");
    nameLine.className = "player-card-name-line";
    const name = document.createElement("strong");
    name.textContent = account.name;
    nameLine.append(name);

    const playerRole = getRole(accountKey);
    const roleBadge = createRoleBadge(playerRole);
    if (roleBadge) nameLine.append(roleBadge);

    const status = document.createElement("span");
    status.className = isBanned(accountKey) ? "player-status player-status-banned" : "player-status";
    status.textContent = isBanned(accountKey) ? "BANNED" : "COMMUNITY MEMBER";
    identity.append(nameLine, status);

    const divider = document.createElement("div");
    divider.className = "player-card-divider";

    const tracker = document.createElement("a");
    tracker.className = "player-card-tracker";
    tracker.textContent = "Open Breachers Tracker ↗";
    tracker.rel = "noreferrer noopener";
    if (typeof account.trackerUrl === "string") {
      tracker.href = account.trackerUrl;
      tracker.target = "_blank";
    } else {
      tracker.removeAttribute("href");
    }

    card.append(avatar, identity, divider, tracker);
    grid.append(card);
  });

  count.textContent = String(playerEntries.length);
  resultCount.textContent = `${filtered.length} ${filtered.length === 1 ? "result" : "results"}`;
  empty.hidden = filtered.length !== 0;
}

search.addEventListener("input", () => renderPlayers(search.value));

window.addEventListener("storage", (event) => {
  if (event.key === ACCOUNTS_KEY || event.key === BANNED_KEY) {
    window.location.reload();
  }
});

async function syncPlayersFromServer() {
  try {
    const response = await fetch("/api/accounts", { credentials: "same-origin" });
    if (!response.ok) return;
    const body = await response.json();
    playerEntries = Object.keys(body.accounts || {})
      .filter((accountKey) => body.accounts[accountKey]?.name)
      .map((accountKey) => ({ accountKey, account: body.accounts[accountKey] }))
      .sort((left, right) => left.account.name.localeCompare(right.account.name));
    renderPlayers(search.value);
  } catch (_) {}
}

syncPlayersFromServer();
const playersEventSource = new EventSource("/api/events");
playersEventSource.onmessage = () => syncPlayersFromServer();

renderPlayers();
