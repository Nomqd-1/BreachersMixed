"use strict";

const QUEUE_KEY = "breachers-scrim-queue";
const ACCOUNTS_KEY = "breachers-scrim-accounts";
const SESSION_KEY = "breachers-scrim-session";
const MATCH_KEY = "breachers-scrim-match";
const TOURNAMENTS_KEY = "breachers-scrim-tournaments";
const BANNED_KEY = "breachers-scrim-banned";
const GUEST_KEY = "breachers-scrim-guest";
const MAX_PLAYERS = 10;
const MATCH_START_COUNT = 2;
const OWNER_ACCOUNT = "lab";

const LEADERBOARD_SIZE = 20;

const panels = Array.from(document.querySelectorAll("[data-panel]"));
const tabButtons = Array.from(document.querySelectorAll("[data-tab]"));
const profileButton = document.getElementById("profile-button");
const headerProfileAvatar = document.getElementById("header-profile-avatar");
const profilePanel = document.getElementById("profile-panel");
const profileCloseButton = document.getElementById("close-profile");
const queueCount = document.getElementById("queue-count");
const queueCountLabel = document.getElementById("queue-count-label");
const stripPlayers = document.getElementById("strip-players");
const queueProgress = document.getElementById("queue-progress");
const queueProgressBar = document.querySelector(".queue-progress");
const matchReady = document.getElementById("match-ready");
const joinForm = document.getElementById("join-form");
const joinButton = document.getElementById("join-button");
const leaveButton = document.getElementById("leave-button");
const formMessage = document.getElementById("form-message");
const leaderboardBody = document.getElementById("leaderboard-body");
const authChoice = document.getElementById("auth-choice");
const registerForm = document.getElementById("register-form");
const loginForm = document.getElementById("login-form");
const accountView = document.getElementById("account-view");
const emailForm = document.getElementById("email-form");
const emailStatus = document.getElementById("email-status");
const profileForm = document.getElementById("profile-form");
const profileGate = document.getElementById("profile-auth-required");
const profileCardView = document.getElementById("profile-card-view");
const profileCardAvatar = document.getElementById("profile-card-avatar");
const profileCardName = document.getElementById("profile-card-name");
const profileRoleBadge = document.getElementById("profile-role-badge");
const accountRoleBadge = document.getElementById("account-role-badge");
const roleManagement = document.getElementById("role-management");
const moderatorList = document.getElementById("moderator-list");
const roleManagementMessage = document.getElementById("role-management-message");
const profileCardTracker = document.getElementById("profile-card-tracker");
const profileCardEmail = document.getElementById("profile-card-email");
const profileBanner = document.getElementById("profile-banner");
const profileBannerInput = document.getElementById("profile-banner-picture");
const profileTrackerInput = document.getElementById("profile-tracker");
const profilePictureInput = document.getElementById("profile-picture");
const profileAvatarPreview = document.getElementById("profile-avatar-preview");
const profileMessage = document.getElementById("profile-message");
const editProfileButton = document.getElementById("edit-profile");
const cancelProfileEditButton = document.getElementById("cancel-profile-edit");
const controlPanelLink = document.getElementById("control-panel-link");
const authModal = document.getElementById("auth-modal");
const authModalClose = document.getElementById("auth-modal-close");
const continueAsGuestButton = document.getElementById("continue-as-guest");
const guestQueueView = document.getElementById("guest-queue-view");
const guestJoinButton = document.getElementById("guest-join-button");
let pendingAvatar = null;
let pendingBanner = null;

function readStorage(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : JSON.parse(stored);
  } catch (error) {
    console.warn("Could not read saved scrim data.", error);
    return fallback;
  }
}

function saveStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error("Could not save scrim data.", error);
    showMessage("Could not save your changes. Check your browser storage settings.");
    return false;
  }
}

function readSession() {
  try {
    return sessionStorage.getItem(SESSION_KEY) || "";
  } catch (error) {
    console.warn("Could not read the local prototype session.", error);
    return "";
  }
}

function setSession(accountName) {
  try {
    if (accountName) sessionStorage.setItem(SESSION_KEY, accountName);
    else sessionStorage.removeItem(SESSION_KEY);
    return true;
  } catch (error) {
    console.error("Could not update the local prototype session.", error);
    showMessage("Could not start your session. Check your browser storage settings.");
    return false;
  }
}

function showMessage(message) {
  formMessage.textContent = message;
}

function readAccounts() {
  const saved = readStorage(ACCOUNTS_KEY, {});
  return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
}

let accounts = readAccounts();
let activeAccountName = readSession().toLowerCase();
let activeTab = "queue";
let previousTab = "queue";
function normalizeQueue(entries) {
  return Array.isArray(entries)
    ? entries.filter((entry) => entry && typeof entry.id === "string" && typeof entry.name === "string" && typeof entry.accountName === "string").slice(0, MAX_PLAYERS)
    : [];
}

let queue = normalizeQueue(readStorage(QUEUE_KEY, []));
let match = readStorage(MATCH_KEY, null);
if (!match || typeof match.roomName !== "string" || typeof match.password !== "string") match = null;
let currentAccount = accounts[activeAccountName] || null;
if (!currentAccount) {
  activeAccountName = "";
  setSession("");
}

function makeDigitCode(length) {
  const minimum = 10 ** (length - 1);
  const range = 9 * minimum;
  const randomValues = new Uint32Array(1);
  crypto.getRandomValues(randomValues);
  return String(minimum + (randomValues[0] % range));
}

function makeTeams(entries) {
  const shuffled = entries.map((entry) => ({ id: entry.id, accountName: entry.accountName, name: entry.name }));
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return {
    teamA: shuffled.filter((entry, index) => index % 2 === 0).slice(0, 5),
    teamB: shuffled.filter((entry, index) => index % 2 === 1).slice(0, 5)
  };
}

function syncMatchWithQueue(entries) {
  if (entries.length < MATCH_START_COUNT) {
    if (!match) return true;
    try {
      localStorage.removeItem(MATCH_KEY);
      match = null;
      return true;
    } catch (error) {
      console.error("Could not close the local match.", error);
      showMessage("Your queue spot changed, but the local match could not be closed.");
      return false;
    }
  }

  const nextMatch = {
    roomName: match ? match.roomName : makeDigitCode(5),
    password: match ? match.password : makeDigitCode(6),
    createdAt: match ? match.createdAt : new Date().toISOString(),
    ...makeTeams(entries)
  };
  if (!saveStorage(MATCH_KEY, nextMatch)) return false;
  match = nextMatch;
  return true;
}

function openMatchRoom() {
  const matchWindow = window.open("match.html", "_blank");
  if (matchWindow) {
    matchWindow.opener = null;
    showMessage("Match ready! Your custom-game details opened in a new tab.");
  } else {
    showMessage("Match ready, but your browser blocked the new tab. Use Open match room below.");
  }
}

function renderQueue() {
  queueCount.textContent = String(queue.length);
  const queueLabel = queue.length === 1 ? "player in queue" : "players in queue";
  queueCountLabel.textContent = queueLabel;
  document.querySelector(".queue-anonymous-count").setAttribute("aria-label", `${queue.length} ${queueLabel}`);
  stripPlayers.innerHTML = `${String(queue.length).padStart(2, "0")}<span>/10</span>`;
  queueProgress.style.width = `${queue.length / MAX_PLAYERS * 100}%`;
  queueProgressBar.setAttribute("aria-valuenow", String(queue.length));
  const myEntry = currentAccount && queue.find((entry) => entry.accountName === activeAccountName);
  joinButton.disabled = !currentAccount || queue.length >= MAX_PLAYERS || Boolean(myEntry);
  joinButton.replaceChildren(document.createTextNode(
    !currentAccount ? "Create an account first" : queue.length >= MAX_PLAYERS && !myEntry ? "Queue is full" : myEntry ? "You're in the queue" : "Join the queue"
  ));
  const buttonArrow = document.createElement("span");
  buttonArrow.textContent = myEntry ? "✓" : "↗";
  joinButton.append(buttonArrow);
  leaveButton.hidden = !myEntry;
  matchReady.hidden = !match;
  if (guestQueueView) guestQueueView.hidden = Boolean(currentAccount);
  if (accountView) accountView.hidden = !currentAccount;
}

function renderStandings(entries = []) {
  if (!leaderboardBody) return;
  leaderboardBody.replaceChildren();
  for (let index = 0; index < LEADERBOARD_SIZE; index += 1) {
    const row = document.createElement("tr");
    const player = entries[index];
    if (player && typeof player.name === "string" && validateTrackerUrl(player.trackerUrl)) {
      row.innerHTML = `<td>#${String(index + 1).padStart(2, "0")}</td><td><span class="rank-player"><span class="rank-avatar" aria-hidden="true"></span><a class="leaderboard-profile-link"></a></span></td><td></td><td></td><td class="points"></td>`;
      const avatar = row.querySelector(".rank-avatar");
      setAvatar(avatar, player, player.name);
      const profileLink = row.querySelector(".leaderboard-profile-link");
      profileLink.href = player.trackerUrl;
      profileLink.rel = "noopener noreferrer";
      profileLink.textContent = player.name;
      profileLink.setAttribute("aria-label", `View ${player.name}'s Breachers Tracker profile`);
      row.cells[2].textContent = Number.isFinite(player.wins) ? String(player.wins) : "—";
      row.cells[3].textContent = typeof player.winRate === "string" ? player.winRate : "—";
      row.cells[4].textContent = Number.isFinite(player.points) ? player.points.toLocaleString() : "—";
    } else {
      row.innerHTML = `<td>#${String(index + 1).padStart(2, "0")}</td><td><span class="rank-player rank-player-empty"><span class="rank-avatar rank-avatar-empty" aria-hidden="true">—</span><span>Empty</span></span></td><td class="empty-stat">—</td><td class="empty-stat">—</td><td class="empty-stat">—</td>`;
    }
    leaderboardBody.append(row);
  }
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function switchTab(tabName, shouldScroll) {
  if (tabName === "profile") {
    if (activeTab !== "profile") previousTab = activeTab;
    document.body.classList.add("profile-modal-open");
  } else {
    document.body.classList.remove("profile-modal-open");
    previousTab = tabName;
  }
  activeTab = tabName;
  profileButton.setAttribute("aria-expanded", String(tabName === "profile"));
  if (tabName === "profile") {
    profilePanel.hidden = false;
  } else {
    panels.forEach((panel) => {
      panel.hidden = panel.dataset.panel !== tabName;
    });
  }
  tabButtons.forEach((button) => {
    const active = button.dataset.tab === (tabName === "profile" ? previousTab : tabName);
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  if (tabName === "tournaments") {
    renderCreatedTournaments();
  }
  if (tabName === "profile") {
    renderProfile();
    profileCloseButton.focus({ preventScroll: true });
  } else if (shouldScroll) {
    document.querySelector(`[data-panel="${tabName}"]`).scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function closeProfile() {
  if (activeTab !== "profile") return;
  switchTab(previousTab, false);
  profileButton.focus({ preventScroll: true });
}

function showAuthView(view) {
  if (authChoice) authChoice.hidden = view !== "choice";
  if (registerForm) registerForm.hidden = view !== "register";
  if (loginForm) loginForm.hidden = view !== "login";
  if (accountView) accountView.hidden = view !== "account";
  showMessage("");
}

function openAuthModal(view = "choice") {
  if (!authModal) return false;
  authModal.hidden = false;
  document.body.classList.add("auth-modal-open");
  showAuthView(view);
  window.setTimeout(() => {
    const registerButton = document.getElementById("show-register");
    if (registerButton) registerButton.focus({ preventScroll: true });
  }, 0);
  return true;
}
window.openQueueAuth = () => openAuthModal("choice");

function closeAuthModal() {
  if (!authModal) return;
  authModal.hidden = true;
  document.body.classList.remove("auth-modal-open");
}

function renderAccount() {
  currentAccount = activeAccountName ? accounts[activeAccountName] || null : null;
  const staffRole = getAccountRole(activeAccountName);
  if (controlPanelLink) {
    controlPanelLink.hidden = !currentAccount || (staffRole !== "owner" && staffRole !== "moderator");
  }
  showAuthView(currentAccount ? "account" : "choice");
  if (currentAccount) {
    document.getElementById("account-name").textContent = currentAccount.name;
    renderRoleBadge(accountRoleBadge, activeAccountName);
    setAvatar(document.getElementById("account-avatar"), currentAccount, currentAccount.name);
    const trackerLink = document.getElementById("tracker-profile");
    trackerLink.href = currentAccount.trackerUrl;
    document.getElementById("account-email").value = currentAccount.email || "";
    emailStatus.textContent = currentAccount.email ? `${currentAccount.email} saved locally (not verified).` : "No email linked.";
  }
  renderProfile();
  renderQueue();
}

function renderHeaderProfile() {
  headerProfileAvatar.replaceChildren();
  if (currentAccount) {
    setAvatar(headerProfileAvatar, currentAccount, currentAccount.name);
    return;
  }

  const namespace = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(namespace, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("fill", "none");
  const head = document.createElementNS(namespace, "circle");
  head.setAttribute("cx", "12");
  head.setAttribute("cy", "8");
  head.setAttribute("r", "3.3");
  head.setAttribute("stroke", "currentColor");
  head.setAttribute("stroke-width", "1.7");
  const shoulders = document.createElementNS(namespace, "path");
  shoulders.setAttribute("d", "M5.5 20c.7-3.1 3.1-4.8 6.5-4.8s5.8 1.7 6.5 4.8");
  shoulders.setAttribute("stroke", "currentColor");
  shoulders.setAttribute("stroke-width", "1.7");
  shoulders.setAttribute("stroke-linecap", "round");
  icon.append(head, shoulders);
  headerProfileAvatar.append(icon);
}

function setAvatar(container, account, fallbackName) {
  container.replaceChildren();
  const avatar = account && account.avatar;
  if (typeof avatar === "string" && /^data:image\/(?:png|jpeg|webp);base64,/i.test(avatar)) {
    const image = document.createElement("img");
    image.className = "avatar-image";
    image.src = avatar;
    image.alt = `${fallbackName} profile picture`;
    container.append(image);
    return;
  }
  container.textContent = fallbackName.slice(0, 2).toUpperCase();
}

function getAccountRole(accountName) {
  const accountKey = String(accountName || "").toLowerCase();
  if (accountKey === OWNER_ACCOUNT) return "owner";
  return accounts[accountKey] && accounts[accountKey].role === "moderator" ? "moderator" : "";
}

function createRoleBadge(role) {
  const badge = document.createElement("span");
  badge.className = `role-badge role-badge-${role}`;
  badge.setAttribute("aria-label", role === "owner" ? "Owner" : "Moderator");
  badge.title = role === "owner" ? "Owner" : "Moderator";
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", role === "owner"
    ? "M3 18h18l1-11-5 4-5-8-5 8-5-4 1 11Zm1 3h16v-2H4v2Z"
    : "M12 2 4 5v6c0 5.2 3.4 9.1 8 11 4.6-1.9 8-5.8 8-11V5l-8-3Zm0 3 5 1.9V11c0 3.7-2.1 6.7-5 8.3-2.9-1.6-5-4.6-5-8.3V6.9L12 5Z");
  icon.append(path);
  const label = document.createElement("span");
  label.textContent = role === "owner" ? "OWNER" : "MOD";
  badge.append(icon, label);
  return badge;
}

function renderRoleBadge(container, accountName) {
  container.replaceChildren();
  const role = getAccountRole(accountName);
  container.hidden = !role;
  if (role) container.append(createRoleBadge(role));
}

function updateModeratorRole(accountName, isModerator) {
  if (activeAccountName !== OWNER_ACCOUNT || !accounts[accountName]) {
    roleManagementMessage.textContent = "Sign in as Lab to manage moderators.";
    return;
  }
  const updatedAccount = { ...accounts[accountName] };
  if (isModerator) updatedAccount.role = "moderator";
  else delete updatedAccount.role;
  const updatedAccounts = { ...accounts, [accountName]: updatedAccount };
  if (!saveStorage(ACCOUNTS_KEY, updatedAccounts)) {
    roleManagementMessage.textContent = "Could not save this role. Check browser storage settings.";
    return;
  }
  accounts = updatedAccounts;
  renderModeratorManager();
  roleManagementMessage.textContent = `${updatedAccount.name} ${isModerator ? "is now a moderator." : "is no longer a moderator."}`;
}

function renderModeratorManager() {
  if (!roleManagement || !moderatorList) return;
  const canManage = Boolean(currentAccount && activeAccountName === OWNER_ACCOUNT);
  roleManagement.hidden = !canManage;
  if (!canManage) return;
  moderatorList.replaceChildren();
  const accountKeys = Object.keys(accounts)
    .filter((accountKey) => accountKey.toLowerCase() !== OWNER_ACCOUNT && accounts[accountKey] && typeof accounts[accountKey].name === "string")
    .sort((left, right) => accounts[left].name.localeCompare(accounts[right].name));
  if (!accountKeys.length) {
    const emptyState = document.createElement("span");
    emptyState.className = "moderator-list-empty";
    emptyState.textContent = "No other accounts in this browser yet.";
    moderatorList.append(emptyState);
    return;
  }
  accountKeys.forEach((accountKey) => {
    const account = accounts[accountKey];
    const row = document.createElement("div");
    row.className = "moderator-row";
    const name = document.createElement("span");
    name.className = "moderator-account-name";
    name.textContent = account.name;
    const badgeSlot = document.createElement("span");
    badgeSlot.className = "role-badge-slot";
    renderRoleBadge(badgeSlot, accountKey);
    const action = document.createElement("button");
    action.type = "button";
    action.className = "moderator-toggle";
    const isModerator = account.role === "moderator";
    action.textContent = isModerator ? "Remove moderator" : "Make moderator";
    action.setAttribute("aria-pressed", String(isModerator));
    action.addEventListener("click", () => updateModeratorRole(accountKey, !isModerator));
    row.append(name, badgeSlot, action);
    moderatorList.append(row);
  });
}

function renderProfile() {
  if (!profileGate || !profileCardView || !profileBanner) return;
  const isSignedIn = Boolean(currentAccount);
  profileGate.hidden = isSignedIn;
  profileCardView.hidden = !isSignedIn;
  profileForm.hidden = true;
  if (roleManagementMessage) roleManagementMessage.textContent = "";
  if (!isSignedIn) {
    if (roleManagement) roleManagement.hidden = true;
    pendingBanner = null;
    profileBanner.style.removeProperty("background-image");
    return;
  }
  profileCardName.textContent = currentAccount.name;
  renderRoleBadge(profileRoleBadge, activeAccountName);
  renderModeratorManager();
  profileCardTracker.href = currentAccount.trackerUrl;
  profileCardEmail.textContent = currentAccount.email ? currentAccount.email : "No email linked";
  setAvatar(profileCardAvatar, currentAccount, currentAccount.name);
  profileTrackerInput.value = currentAccount.trackerUrl;
  pendingAvatar = currentAccount.avatar || null;
  pendingBanner = typeof currentAccount.banner === "string" && /^data:image\/(?:png|jpeg|webp);base64,/i.test(currentAccount.banner)
    ? currentAccount.banner
    : null;
  renderProfileBanner(pendingBanner);
  setAvatar(profileAvatarPreview, currentAccount, currentAccount.name);
  profilePictureInput.value = "";
  profileBannerInput.value = "";
  profileMessage.textContent = "";
}

function renderProfileBanner(bannerData) {
  if (typeof bannerData === "string" && /^data:image\/(?:png|jpeg|webp);base64,/i.test(bannerData)) {
    profileBanner.style.backgroundImage = `linear-gradient(rgba(15, 27, 47, .2), rgba(15, 27, 47, .2)), url("${bannerData}")`;
  } else {
    profileBanner.style.removeProperty("background-image");
  }
}

function validateTrackerUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      (url.hostname === "breacherstracker.com" || url.hostname === "www.breacherstracker.com") &&
      url.pathname.split("/").filter(Boolean).length > 0;
  } catch {
    return false;
  }
}

function bytesToHex(bytes) {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(password, saltHex) {
  if (!window.crypto || !window.crypto.subtle) {
    throw new Error("Secure password hashing is unavailable in this browser context. Open this site on localhost or HTTPS.");
  }
  const salt = saltHex
    ? new Uint8Array(saltHex.match(/.{2}/g).map((part) => parseInt(part, 16)))
    : window.crypto.getRandomValues(new Uint8Array(16));
  const key = await window.crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await window.crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 210000, hash: "SHA-256" }, key, 256);
  return { salt: bytesToHex(salt), hash: bytesToHex(bits) };
}

function showAuthError(error) {
  console.error("Local account operation failed.", error);
  showMessage(error.message || "Could not complete the account operation.");
}

function isAccountBanned(accountKey) {
  const banned = readStorage(BANNED_KEY, []);
  return Array.isArray(banned) && banned.map((name) => String(name).toLowerCase()).includes(String(accountKey).toLowerCase());
}

function renderCreatedTournaments() {
  const grid = document.querySelector(".tournament-grid");
  if (!grid) return;

  grid.querySelectorAll(".created-tournament").forEach((card) => card.remove());

  let tournaments;
  try {
    tournaments = readStorage(TOURNAMENTS_KEY, []);
  } catch (error) {
    tournaments = [];
  }
  if (!Array.isArray(tournaments)) return;

  tournaments.forEach((tournament, index) => {
    if (!tournament || typeof tournament !== "object") return;

    const card = document.createElement("article");
    card.className = "tournament-card created-tournament";

    const art = document.createElement("div");
    art.className = "tournament-art";
    const artLabel = document.createElement("span");
    artLabel.textContent = `STAFF EVENT ${String(index + 1).padStart(3, "0")} • COMMUNITY SERIES`;
    const titleArt = document.createElement("strong");
    titleArt.textContent = typeof tournament.name === "string" ? tournament.name : "Community Tournament";
    const mark = document.createElement("span");
    mark.className = "tournament-mark";
    mark.textContent = String(index + 1).padStart(2, "0");
    art.append(artLabel, titleArt, mark);

    const info = document.createElement("div");
    info.className = "tournament-info";
    const label = document.createElement("div");
    label.className = "event-label";
    const dot = document.createElement("span");
    dot.className = "event-dot event-dot-blue";
    label.append(dot, document.createTextNode(" STAFF CREATED EVENT"));

    const title = document.createElement("h3");
    title.textContent = typeof tournament.name === "string" ? tournament.name : "Community Tournament";
    const description = document.createElement("p");
    description.textContent = typeof tournament.description === "string" && tournament.description
      ? tournament.description
      : "A community tournament created by staff.";

    const details = document.createElement("div");
    details.className = "event-details";
    const format = document.createElement("span");
    format.innerHTML = "<b>FORMAT</b>";
    format.append(document.createTextNode(` ${typeof tournament.format === "string" ? tournament.format : "Open"}`));
    const date = document.createElement("span");
    date.innerHTML = "<b>DATE</b>";
    date.append(document.createTextNode(` ${typeof tournament.date === "string" ? tournament.date : "TBA"}`));
    details.append(format, date);

    const button = document.createElement("button");
    button.className = "event-button";
    button.type = "button";
    button.disabled = true;
    button.append(document.createTextNode("Details coming soon "), document.createTextNode("↗"));

    info.append(label, title, description, details, button);
    card.append(art, info);
    grid.append(card);
  });
}

async function syncQueueFromServer() {
  try {
    const response = await fetch("/api/state", { credentials: "same-origin" });
    if (!response.ok) return;
    const state = await response.json();
    accounts = state.accounts || {};
    queue = normalizeQueue(state.queue || []);
    activeAccountName = String(state.accountName || "").toLowerCase();
    currentAccount = activeAccountName ? accounts[activeAccountName] || null : null;
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    if (activeAccountName) sessionStorage.setItem(SESSION_KEY, activeAccountName);
    else sessionStorage.removeItem(SESSION_KEY);
    renderAccount();
  } catch (_) {}
}

tabButtons.forEach((button) => {
  button.addEventListener("click", () => switchTab(button.dataset.tab, false));
});

if (profileButton) profileButton.addEventListener("click", () => switchTab("profile", false));
if (profileCloseButton) profileCloseButton.addEventListener("click", closeProfile);
if (editProfileButton) editProfileButton.addEventListener("click", () => {
  profileCardView.hidden = true;
  profileForm.hidden = false;
  profileTrackerInput.focus({ preventScroll: true });
});
if (cancelProfileEditButton) cancelProfileEditButton.addEventListener("click", renderProfile);
if (profilePanel) profilePanel.addEventListener("click", (event) => {
  if (event.target === profilePanel) closeProfile();
});
document.addEventListener("keydown", (event) => {
  if (!profilePanel) return;
  if (activeTab !== "profile") return;
  if (event.key === "Escape") {
    closeProfile();
    return;
  }
  if (event.key !== "Tab") return;

  const focusable = Array.from(profilePanel.querySelectorAll("button:not(:disabled), a[href], input:not(:disabled), [tabindex]:not([tabindex='-1'])"))
    .filter((element) => element.getClientRects().length > 0);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

document.querySelectorAll("[data-go-tab]").forEach((button) => {
  button.addEventListener("click", () => {
    switchTab(button.dataset.goTab, true);
    if (button.dataset.goTab === "queue") {
      if (currentAccount) joinButton.focus({ preventScroll: true });
      else document.getElementById("show-register").focus({ preventScroll: true });
    }
  });
});

if (document.getElementById("show-register")) document.getElementById("show-register").addEventListener("click", () => showAuthView("register"));
if (document.getElementById("show-login")) document.getElementById("show-login").addEventListener("click", () => showAuthView("login"));
document.querySelectorAll("[data-auth-back]").forEach((button) => button.addEventListener("click", () => showAuthView("choice")));

if (continueAsGuestButton) continueAsGuestButton.addEventListener("click", () => {
  isGuest = true;
  try { sessionStorage.setItem(GUEST_KEY, "true"); } catch (_) {}
  closeAuthModal();
  showAuthView("choice");
  showMessage("Guest mode enabled. You can browse, but queueing and tournament registration require an account.");
  renderQueue();
});

if (authModalClose) authModalClose.addEventListener("click", () => {
  if (!currentAccount) {
    isGuest = true;
    try { sessionStorage.setItem(GUEST_KEY, "true"); } catch (_) {}
  }
  closeAuthModal();
  renderQueue();
});

if (authModal) authModal.addEventListener("click", (event) => {
  if (event.target === authModal && !currentAccount) {
    isGuest = true;
    try { sessionStorage.setItem(GUEST_KEY, "true"); } catch (_) {}
    closeAuthModal();
    renderQueue();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && authModal && !authModal.hidden) {
    if (!currentAccount) {
      isGuest = true;
      try { sessionStorage.setItem(GUEST_KEY, "true"); } catch (_) {}
    }
    closeAuthModal();
    renderQueue();
  }
});

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(registerForm);
  const name = String(data.get("accountName") || "").trim();
  const password = String(data.get("password") || "");
  const trackerUrl = String(data.get("trackerUrl") || "").trim();
  const email = String(data.get("email") || "").trim().toLowerCase();
  const accountKey = name.toLowerCase();

  if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) {
    showMessage("Use 3–20 letters, numbers, or underscores for your account name.");
    return;
  }
  if (password.length < 10) {
    showMessage("Choose a password with at least 10 characters.");
    return;
  }
  if (!validateTrackerUrl(trackerUrl)) {
    showMessage("Enter a Breachers Tracker HTTPS profile link with a player path.");
    return;
  }
  if (accounts[accountKey]) {
    showMessage("That account name is already registered in this browser.");
    return;
  }
  if (isAccountBanned(accountKey)) {
    showMessage("This account has been banned from using local scrim features.");
    return;
  }

  try {
    const passwordData = await hashPassword(password);
    accounts[accountKey] = { name, trackerUrl, email, ...passwordData };
    if (!saveStorage(ACCOUNTS_KEY, accounts)) return;
    if (!setSession(accountKey)) {
      delete accounts[accountKey];
      saveStorage(ACCOUNTS_KEY, accounts);
      return;
    }
    activeAccountName = accountKey;
    registerForm.reset();
    isGuest = false;
    try { sessionStorage.removeItem(GUEST_KEY); } catch (_) {}
    renderAccount();
    closeAuthModal();
    showMessage("Account created in this browser. You can now join the queue.");
  } catch (error) {
    showAuthError(error);
  }
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(loginForm);
  const name = String(data.get("accountName") || "").trim();
  const password = String(data.get("password") || "");
  const accountKey = name.toLowerCase();
  if (isAccountBanned(accountKey)) {
    showMessage("This local account is banned.");
    return;
  }
  const account = accounts[accountKey];
  if (!account) {
    showMessage("No account with that name exists in this browser.");
    return;
  }
  if (isAccountBanned(accountKey)) {
    showMessage("This account has been banned from using local scrim features.");
    return;
  }

  try {
    const passwordData = await hashPassword(password, account.salt);
    if (passwordData.hash !== account.hash) {
      showMessage("That password doesn’t match this local account.");
      return;
    }
    if (!setSession(accountKey)) return;
    activeAccountName = accountKey;
    loginForm.reset();
    isGuest = false;
    try { sessionStorage.removeItem(GUEST_KEY); } catch (_) {}
    renderAccount();
    closeAuthModal();
    showMessage("Signed in to your local account.");
  } catch (error) {
    showAuthError(error);
  }
});

emailForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!currentAccount) return;
  const email = String(new FormData(emailForm).get("email") || "").trim().toLowerCase();
  if (email && !emailForm.elements.email.validity.valid) {
    emailStatus.textContent = "Enter a valid email address.";
    return;
  }
  currentAccount.email = email;
  accounts[activeAccountName] = currentAccount;
  if (!saveStorage(ACCOUNTS_KEY, accounts)) return;
  emailStatus.textContent = email ? "Email saved locally. This prototype does not send a verification email." : "No email linked.";
  showMessage(email ? "Email linked to your local profile." : "Email removed from your local profile.");
});

function handleProfileImageChange(input, onImageLoaded) {
  const file = input.files && input.files[0];
  if (!file) return;
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    profileMessage.textContent = "Choose a PNG, JPG, or WebP image.";
    input.value = "";
    return;
  }
  if (file.size > 1024 * 1024) {
    profileMessage.textContent = "Choose an image smaller than 1 MB.";
    input.value = "";
    return;
  }

  const reader = new FileReader();
  reader.addEventListener("load", () => {
    if (typeof reader.result !== "string" || !/^data:image\/(?:png|jpeg|webp);base64,/i.test(reader.result)) {
      profileMessage.textContent = "That image could not be previewed.";
      input.value = "";
      return;
    }
    onImageLoaded(reader.result);
  });
  reader.addEventListener("error", () => {
    profileMessage.textContent = "Could not read that image file.";
    input.value = "";
  });
  reader.readAsDataURL(file);
}

if (profilePictureInput) profilePictureInput.addEventListener("change", () => {
  handleProfileImageChange(profilePictureInput, (imageData) => {
    pendingAvatar = imageData;
    setAvatar(profileAvatarPreview, { ...currentAccount, avatar: pendingAvatar }, currentAccount.name);
    profileMessage.textContent = "Picture selected. Save your profile to keep it.";
  });
});

const removeProfilePicture = document.getElementById("remove-profile-picture");
if (removeProfilePicture) removeProfilePicture.addEventListener("click", () => {
  pendingAvatar = null;
  profilePictureInput.value = "";
  setAvatar(profileAvatarPreview, { ...currentAccount, avatar: null }, currentAccount.name);
  profileMessage.textContent = "Picture removed. Save your profile to apply the change.";
});

if (profileBannerInput) profileBannerInput.addEventListener("change", () => {
  handleProfileImageChange(profileBannerInput, (imageData) => {
    pendingBanner = imageData;
    renderProfileBanner(pendingBanner);
    profileMessage.textContent = "Banner selected. Save your profile to keep it.";
  });
});

const removeProfileBanner = document.getElementById("remove-profile-banner");
if (removeProfileBanner) removeProfileBanner.addEventListener("click", () => {
  pendingBanner = null;
  profileBannerInput.value = "";
  renderProfileBanner(null);
  profileMessage.textContent = "Banner removed. Save your profile to apply the change.";
});

if (profileForm) profileForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!currentAccount) {
    profileMessage.textContent = "Sign in before editing your profile.";
    return;
  }
  const trackerUrl = profileTrackerInput.value.trim();
  if (!validateTrackerUrl(trackerUrl)) {
    profileMessage.textContent = "Enter a Breachers Tracker HTTPS profile link with a player path.";
    return;
  }

  const updatedAccount = { ...currentAccount, trackerUrl };
  if (pendingAvatar) updatedAccount.avatar = pendingAvatar;
  else delete updatedAccount.avatar;
  if (pendingBanner) updatedAccount.banner = pendingBanner;
  else delete updatedAccount.banner;
  accounts[activeAccountName] = updatedAccount;
  if (!saveStorage(ACCOUNTS_KEY, accounts)) return;
  currentAccount = updatedAccount;
  renderAccount();
  profileMessage.textContent = "Profile updated in this browser.";
});

joinForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentAccount) {
    showMessage("Create an account or sign in before joining the queue.");
    openAuthModal("choice");
    return;
  }
  try {
    const response = await fetch("/api/queue/join", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Could not join the queue.");
    queue = normalizeQueue(body.queue || []);
    renderQueue();
    showMessage("You joined the shared queue.");
  } catch (error) {
    showMessage(error.message);
  }
});

leaveButton.addEventListener("click", async () => {
  await leaveSharedQueue();
});

async function leaveSharedQueue() {
  if (!currentAccount) {
    showMessage("Sign in before leaving the queue.");
    openAuthModal("choice");
    return;
  }

  try {
    const response = await fetch("/api/queue/leave", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Could not leave the queue.");

    queue = normalizeQueue(body.queue || []);
    leaveButton.hidden = true;
    if (joinButton) {
      joinButton.disabled = false;
      joinButton.replaceChildren(document.createTextNode("Join the queue"));
      const arrow = document.createElement("span");
      arrow.textContent = "↗";
      joinButton.append(arrow);
    }
    renderQueue();
    showMessage("You left the shared queue.");
    await syncQueueFromServer();
  } catch (error) {
    showMessage(error.message);
  }
}

window.leaveSharedQueue = leaveSharedQueue;

window.addEventListener("storage", (event) => {
  if (event.key === QUEUE_KEY) queue = normalizeQueue(readStorage(QUEUE_KEY, []));
  if (event.key === MATCH_KEY) {
    match = readStorage(MATCH_KEY, null);
    if (!match || typeof match.roomName !== "string" || typeof match.password !== "string") match = null;
  }
  if (event.key === ACCOUNTS_KEY) {
    accounts = readAccounts();
    currentAccount = activeAccountName ? accounts[activeAccountName] || null : null;
  }
  renderQueue();
});

renderStandings();
renderAccount();
renderCreatedTournaments();
if (!currentAccount && !isGuest) openAuthModal("choice");

guestJoinButton?.addEventListener("click", () => {
  openAuthModal("choice");
});

document.addEventListener("click", (event) => {
  const queueTrigger = event.target.closest("#guest-join-button, [data-open-auth], .strip-cta");
  if (!queueTrigger || currentAccount) return;

  event.preventDefault();
  openAuthModal("choice");
});

syncQueueFromServer();
const queueEventSource = new EventSource("/api/events");
queueEventSource.onmessage = () => syncQueueFromServer();
