"use strict";

const ACCOUNTS_KEY = "breachers-scrim-accounts";
const SESSION_KEY = "breachers-scrim-session";
const QUEUE_KEY = "breachers-scrim-queue";
const MATCH_KEY = "breachers-scrim-match";
const BANNED_KEY = "breachers-scrim-banned";
const TOURNAMENTS_KEY = "breachers-scrim-tournaments";
const OWNER_ACCOUNT = "lab";

function readStorage(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : JSON.parse(stored);
  } catch (_) {
    return fallback;
  }
}

function saveStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (_) {
    showMessage("Could not save changes. Check browser storage settings.");
    return false;
  }
}

function readSession() {
  try { return sessionStorage.getItem(SESSION_KEY) || ""; } catch (_) { return ""; }
}

let accounts = readStorage(ACCOUNTS_KEY, {});
accounts = accounts && typeof accounts === "object" && !Array.isArray(accounts) ? accounts : {};
let accountName = readSession().toLowerCase();
const currentAccount = accounts[accountName] || null;

function getRole(name) {
  if (String(name).toLowerCase() === OWNER_ACCOUNT) return "owner";
  return accounts[String(name).toLowerCase()]?.role === "moderator" ? "moderator" : "";
}

const role = getRole(accountName);
const access = Boolean(currentAccount) && (role === "owner" || role === "moderator");

const accessSection = document.getElementById("admin-access");
const workspace = document.getElementById("admin-workspace");
const sessionLabel = document.getElementById("admin-session");
const roleLabel = document.getElementById("admin-role");
const roleCopy = document.getElementById("admin-role-copy");
const message = document.getElementById("admin-message");

function showMessage(text) {
  message.textContent = text;
}

if (!access) {
  accessSection.hidden = false;
  workspace.hidden = true;
  sessionLabel.textContent = "Not signed in";
} else {
  accessSection.hidden = true;
  workspace.hidden = false;
  sessionLabel.textContent = currentAccount.name;
  roleLabel.textContent = role === "owner" ? "OWNER" : "MODERATOR";
  roleCopy.textContent = role === "owner"
    ? "Manage moderators, player access, the live queue, and tournaments."
    : "Manage player bans, the live queue, and tournaments.";
  if (role !== "owner") document.getElementById("moderator-panel").hidden = true;
  renderAll();
}

function getBans() {
  const bans = readStorage(BANNED_KEY, []);
  return Array.isArray(bans) ? bans : [];
}

function renderModerators() {
  const list = document.getElementById("admin-moderator-list");
  list.replaceChildren();
  const keys = Object.keys(accounts).filter((key) => key !== OWNER_ACCOUNT).sort((a, b) => accounts[a].name.localeCompare(accounts[b].name));
  if (!keys.length) {
    list.textContent = "No other accounts are saved in this browser.";
    return;
  }
  keys.forEach((key) => {
    const account = accounts[key];
    const row = document.createElement("div");
    row.className = "admin-account-row";
    const name = document.createElement("span");
    name.textContent = account.name;
    const action = document.createElement("button");
    action.type = "button";
    action.className = "admin-small-button";
    const isMod = account.role === "moderator";
    action.textContent = isMod ? "Remove moderator" : "Make moderator";
    action.addEventListener("click", () => {
      const updated = { ...account };
      if (isMod) delete updated.role;
      else updated.role = "moderator";
      accounts = { ...accounts, [key]: updated };
      if (saveStorage(ACCOUNTS_KEY, accounts)) {
        renderModerators();
        showMessage(`${account.name} ${isMod ? "is no longer" : "is now"} a moderator.`);
      }
    });
    row.append(name, action);
    list.append(row);
  });
}

function renderBans() {
  const list = document.getElementById("ban-list");
  const bans = getBans();
  list.replaceChildren();
  if (!bans.length) {
    const empty = document.createElement("span");
    empty.className = "admin-empty";
    empty.textContent = "No banned accounts.";
    list.append(empty);
    return;
  }
  bans.forEach((ban) => {
    const key = typeof ban === "string" ? ban : ban.accountName;
    const reason = typeof ban === "string" ? "" : ban.reason;
    const row = document.createElement("div");
    row.className = "admin-ban-row";
    const copy = document.createElement("span");
    copy.textContent = key + (reason ? ` — ${reason}` : "");
    const action = document.createElement("button");
    action.type = "button";
    action.className = "admin-small-button";
    action.textContent = "Unban";
    action.addEventListener("click", () => {
      const next = getBans().filter((entry) => (typeof entry === "string" ? entry : entry.accountName).toLowerCase() !== key.toLowerCase());
      if (saveStorage(BANNED_KEY, next)) {
        renderBans();
        showMessage(`${key} was unbanned.`);
      }
    });
    row.append(copy, action);
    list.append(row);
  });
}

document.getElementById("ban-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const name = String(data.get("accountName") || "").trim();
  const key = name.toLowerCase();
  const reason = String(data.get("reason") || "").trim();
  if (!accounts[key]) {
    showMessage("That account does not exist in this browser.");
    return;
  }
  if (key === OWNER_ACCOUNT) {
    showMessage("The owner account cannot be banned.");
    return;
  }
  const bans = getBans();
  if (bans.some((ban) => (typeof ban === "string" ? ban : ban.accountName).toLowerCase() === key)) {
    showMessage("That account is already banned.");
    return;
  }
  const nextQueue = (readStorage(QUEUE_KEY, [])).filter((entry) => entry.accountName !== key);
  saveStorage(QUEUE_KEY, nextQueue);
  if (!saveStorage(BANNED_KEY, [...bans, { accountName: key, reason }])) return;
  event.currentTarget.reset();
  renderBans();
  renderQueue();
  showMessage(`${accounts[key].name} was banned and removed from the queue.`);
});

function renderQueue() {
  const queue = readStorage(QUEUE_KEY, []);
  document.getElementById("admin-queue-count").textContent = String(queue.length);
  const list = document.getElementById("admin-queue-list");
  list.replaceChildren();
  if (!queue.length) {
    list.textContent = "The queue is empty.";
    return;
  }
  queue.forEach((entry) => {
    const row = document.createElement("div");
    row.className = "admin-account-row";
    const name = document.createElement("span");
    name.textContent = entry.name;
    const action = document.createElement("button");
    action.type = "button";
    action.className = "admin-small-button";
    action.textContent = "Remove";
    action.addEventListener("click", () => {
      const next = readStorage(QUEUE_KEY, []).filter((item) => item.id !== entry.id);
      if (saveStorage(QUEUE_KEY, next)) { renderQueue(); showMessage(`${entry.name} was removed from the queue.`); }
    });
    row.append(name, action);
    list.append(row);
  });
}

document.getElementById("clear-queue").addEventListener("click", () => {
  if (!saveStorage(QUEUE_KEY, [])) return;
  saveStorage(MATCH_KEY, null);
  renderQueue();
  showMessage("The queue and local match were cleared.");
});

function renderTournaments() {
  const list = document.getElementById("admin-tournament-list");
  const tournaments = readStorage(TOURNAMENTS_KEY, []);
  list.replaceChildren();
  if (!tournaments.length) {
    list.textContent = "No tournaments created yet.";
    return;
  }
  tournaments.slice().reverse().forEach((tournament) => {
    const card = document.createElement("article");
    card.className = "admin-tournament-card";
    const copy = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = tournament.name;
    const details = document.createElement("span");
    details.textContent = `${tournament.date} · ${tournament.format}`;
    const description = document.createElement("p");
    description.textContent = tournament.description;
    copy.append(title, details, description);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "admin-small-button";
    remove.textContent = "Delete";
    remove.addEventListener("click", () => {
      const next = readStorage(TOURNAMENTS_KEY, []).filter((item) => item.id !== tournament.id);
      if (saveStorage(TOURNAMENTS_KEY, next)) { renderTournaments(); showMessage("Tournament deleted."); }
    });
    card.append(copy, remove);
    list.append(card);
  });
}

document.getElementById("tournament-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const tournament = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    name: String(data.get("name") || "").trim(),
    date: String(data.get("date") || ""),
    format: String(data.get("format") || ""),
    description: String(data.get("description") || "").trim()
  };
  if (!tournament.name || !tournament.date) return;
  const tournaments = readStorage(TOURNAMENTS_KEY, []);
  if (saveStorage(TOURNAMENTS_KEY, [...tournaments, tournament])) {
    event.currentTarget.reset();
    renderTournaments();
    showMessage(`${tournament.name} was created.`);
  }
});

function renderAll() {
  renderModerators();
  renderBans();
  renderQueue();
  renderTournaments();
}

window.addEventListener("storage", (event) => {
  if ([ACCOUNTS_KEY, QUEUE_KEY, BANNED_KEY, TOURNAMENTS_KEY].includes(event.key)) {
    accounts = readStorage(ACCOUNTS_KEY, {});
    renderAll();
  }
});
