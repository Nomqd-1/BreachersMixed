"use strict";

const ACCOUNTS_KEY = "breachers-scrim-accounts";
const SESSION_KEY = "breachers-scrim-session";
const QUEUE_KEY = "breachers-scrim-queue";
const OWNER_ACCOUNT = "lab";
const GUEST_KEY = "breachers-scrim-guest";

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

let accounts = readStorage(ACCOUNTS_KEY, {});
accounts = accounts && typeof accounts === "object" && !Array.isArray(accounts) ? accounts : {};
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

const homeModal = document.getElementById("home-auth-modal");
const homeChoice = document.getElementById("home-auth-choice");
const homeRegisterForm = document.getElementById("home-register-form");
const homeLoginForm = document.getElementById("home-login-form");
const homeMessage = document.getElementById("home-auth-message");
const homeProfileView = document.getElementById("home-profile-view");
const homeProfileAvatar = document.getElementById("home-profile-avatar");
const homeProfileName = document.getElementById("home-profile-name");
const homeProfileTracker = document.getElementById("home-profile-tracker");
const homeProfileEmail = document.getElementById("home-profile-email");

function saveAccounts(nextAccounts) {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(nextAccounts));
    accounts = nextAccounts;
    return true;
  } catch (_) {
    if (homeMessage) homeMessage.textContent = "Could not save the account. Check browser storage settings.";
    return false;
  }
}

function setSession(accountName) {
  try {
    if (accountName) sessionStorage.setItem(SESSION_KEY, accountName);
    else sessionStorage.removeItem(SESSION_KEY);
    return true;
  } catch (_) {
    if (homeMessage) homeMessage.textContent = "Could not start the session. Check browser storage settings.";
    return false;
  }
}

function validateTrackerUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      (url.hostname === "breacherstracker.com" || url.hostname === "www.breacherstracker.com") &&
      url.pathname.split("/").filter(Boolean).length > 0;
  } catch (_) {
    return false;
  }
}

function bytesToHex(bytes) {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(password, saltHex) {
  if (!window.crypto?.subtle) throw new Error("Secure account storage is unavailable in this browser context.");
  const salt = saltHex
    ? new Uint8Array(saltHex.match(/.{2}/g).map((part) => parseInt(part, 16)))
    : window.crypto.getRandomValues(new Uint8Array(16));
  const key = await window.crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await window.crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 210000, hash: "SHA-256" }, key, 256);
  return { salt: bytesToHex(salt), hash: bytesToHex(bits) };
}

function showHomeAuthView(view) {
  if (homeChoice) homeChoice.hidden = view !== "choice";
  if (homeRegisterForm) homeRegisterForm.hidden = view !== "register";
  if (homeLoginForm) homeLoginForm.hidden = view !== "login";
  if (homeProfileView) homeProfileView.hidden = view !== "profile";
  if (homeMessage) homeMessage.textContent = "";

  if (view === "profile" && currentAccount) {
    if (homeProfileName) homeProfileName.textContent = currentAccount.name;
    if (homeProfileTracker) homeProfileTracker.href = currentAccount.trackerUrl || "#";
    if (homeProfileEmail) homeProfileEmail.textContent = currentAccount.email || "No email linked";
    if (homeProfileAvatar) {
      homeProfileAvatar.replaceChildren();
      if (typeof currentAccount.avatar === "string" && /^data:image\/(?:png|jpeg|webp);base64,/i.test(currentAccount.avatar)) {
        const image = document.createElement("img");
        image.className = "avatar-image";
        image.src = currentAccount.avatar;
        image.alt = "";
        homeProfileAvatar.append(image);
      } else {
        homeProfileAvatar.textContent = String(currentAccount.name || "?").slice(0, 2).toUpperCase();
      }
    }
  }
}

function openHomeAuthModal(view = "choice", allowDismiss = false) {
  if (!homeModal) return;
  homeModal.hidden = false;
  homeModal.dataset.allowDismiss = allowDismiss ? "true" : "false";
  document.body.classList.add("auth-modal-open");
  document.getElementById("home-profile-button")?.setAttribute("aria-expanded", "true");
  const closeButton = document.getElementById("home-auth-modal-close");
  if (closeButton) closeButton.hidden = !allowDismiss;

  showHomeAuthView(view);
  window.setTimeout(() => {
    const first = view === "register"
      ? document.getElementById("home-register-name")
      : view === "login"
        ? document.getElementById("home-login-name")
        : document.getElementById("home-show-register");
    if (first) first.focus({ preventScroll: true });
  }, 0);
}

function closeHomeAuthModal() {
  if (!homeModal) return;
  homeModal.hidden = true;
  document.body.classList.remove("auth-modal-open");
  document.getElementById("home-profile-button")?.setAttribute("aria-expanded", "false");
}

let isGuest = false;
try { isGuest = sessionStorage.getItem(GUEST_KEY) === "true"; } catch (_) {}

document.getElementById("home-show-register")?.addEventListener("click", () => showHomeAuthView("register"));
document.getElementById("home-show-login")?.addEventListener("click", () => showHomeAuthView("login"));
document.querySelectorAll("[data-home-auth-back]").forEach((button) => button.addEventListener("click", () => showHomeAuthView("choice")));

document.getElementById("home-continue-guest")?.addEventListener("click", () => {
  isGuest = true;
  try { sessionStorage.setItem(GUEST_KEY, "true"); } catch (_) {}
  closeHomeAuthModal();
});

document.getElementById("home-auth-modal-close")?.addEventListener("click", () => {
  if (homeModal?.dataset.allowDismiss === "true") closeHomeAuthModal();
});

homeModal?.addEventListener("click", (event) => {
  if (event.target === homeModal && homeModal.dataset.allowDismiss === "true") {
    closeHomeAuthModal();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && homeModal && !homeModal.hidden && homeModal.dataset.allowDismiss === "true") {
    closeHomeAuthModal();
  }
});

homeRegisterForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(homeRegisterForm);
  const name = String(data.get("accountName") || "").trim();
  const password = String(data.get("password") || "");
  const trackerUrl = String(data.get("trackerUrl") || "").trim();
  const email = String(data.get("email") || "").trim().toLowerCase();
  const accountKey = name.toLowerCase();

  if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) {
    homeMessage.textContent = "Use 3–20 letters, numbers, or underscores for your account name.";
    return;
  }
  if (password.length < 10) {
    homeMessage.textContent = "Choose a password with at least 10 characters.";
    return;
  }
  if (!validateTrackerUrl(trackerUrl)) {
    homeMessage.textContent = "Enter a valid Breachers Tracker HTTPS profile link.";
    return;
  }
  if (accounts[accountKey]) {
    homeMessage.textContent = "That account name is already registered in this browser.";
    return;
  }

  try {
    const passwordData = await hashPassword(password);
    const nextAccounts = { ...accounts, [accountKey]: { name, trackerUrl, email, ...passwordData } };
    if (!saveAccounts(nextAccounts)) return;
    if (!setSession(accountKey)) return;
    isGuest = false;
    try { sessionStorage.removeItem(GUEST_KEY); } catch (_) {}
    if (typeof window.location.reload === "function") window.location.reload();
  } catch (error) {
    homeMessage.textContent = error.message || "Could not create the account.";
  }
});

homeLoginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(homeLoginForm);
  const name = String(data.get("accountName") || "").trim();
  const password = String(data.get("password") || "");
  const accountKey = name.toLowerCase();
  const account = accounts[accountKey];

  if (!account) {
    homeMessage.textContent = "No account with that name exists in this browser.";
    return;
  }

  try {
    const passwordData = await hashPassword(password, account.salt);
    if (passwordData.hash !== account.hash) {
      homeMessage.textContent = "That password doesn’t match this local account.";
      return;
    }
    if (!setSession(accountKey)) return;
    isGuest = false;
    try { sessionStorage.removeItem(GUEST_KEY); } catch (_) {}
    window.location.reload();
  } catch (error) {
    homeMessage.textContent = error.message || "Could not sign in.";
  }
});

document.getElementById("home-profile-button")?.addEventListener("click", () => {
  openHomeAuthModal(currentAccount ? "profile" : "choice", true);
});

document.getElementById("home-sign-out")?.addEventListener("click", () => {
  setSession("");
  try { sessionStorage.removeItem(GUEST_KEY); } catch (_) {}
  window.location.reload();
});

if (!currentAccount) closeHomeAuthModal();
if (currentAccount) {
  homeProfileView.hidden = false;
  if (homeProfileAvatar) {
    homeProfileAvatar.replaceChildren();
    if (typeof currentAccount.avatar === "string" && /^data:image\/(?:png|jpeg|webp);base64,/i.test(currentAccount.avatar)) {
      const image = document.createElement("img");
      image.className = "avatar-image";
      image.src = currentAccount.avatar;
      image.alt = "";
      homeProfileAvatar.append(image);
    } else {
      homeProfileAvatar.textContent = String(currentAccount.name || "").slice(0, 2).toUpperCase();
    }
  }
  if (homeProfileName) homeProfileName.textContent = currentAccount.name || "";
  if (homeProfileTracker) homeProfileTracker.textContent = currentAccount.trackerUrl || "";
  if (homeProfileEmail) homeProfileEmail.textContent = currentAccount.email || "";
}

// Home profile editor
let pendingHomeAvatar = null;
let pendingHomeBanner = null;

function setHomeAvatar(element, account) {
  if (!element) return;
  element.replaceChildren();
  if (typeof account?.avatar === "string" && /^data:image\/(?:png|jpeg|webp);base64,/i.test(account.avatar)) {
    const image = document.createElement("img");
    image.className = "avatar-image";
    image.src = account.avatar;
    image.alt = "";
    element.append(image);
  } else {
    element.textContent = String(account?.name || "?").slice(0, 2).toUpperCase();
  }
}

function renderHomeBanner(data) {
  const preview = document.getElementById("home-profile-banner-preview");
  if (!preview) return;
  if (typeof data === "string" && /^data:image\/(?:png|jpeg|webp);base64,/i.test(data)) {
    preview.style.backgroundImage = `linear-gradient(rgba(15,27,47,.18), rgba(15,27,47,.18)), url("${data}")`;
  } else {
    preview.style.removeProperty("background-image");
  }
}

function readProfileImage(input, callback) {
  const file = input.files?.[0];
  if (!file) return;
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 1024 * 1024) {
    const message = document.getElementById("home-profile-editor-message");
    if (message) message.textContent = "Choose a PNG, JPG, or WebP image smaller than 1 MB.";
    input.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = () => callback(reader.result);
  reader.onerror = () => {
    const message = document.getElementById("home-profile-editor-message");
    if (message) message.textContent = "Could not read that image.";
  };
  reader.readAsDataURL(file);
}

const homeEditProfileButton = document.getElementById("home-edit-profile");
const homeProfileEditor = document.getElementById("home-profile-editor");

homeEditProfileButton?.addEventListener("click", () => {
  if (!currentAccount) return;
  pendingHomeAvatar = currentAccount.avatar || null;
  pendingHomeBanner = typeof currentAccount.banner === "string" && /^data:image\/(?:png|jpeg|webp);base64,/i.test(currentAccount.banner) ? currentAccount.banner : null;
  document.getElementById("home-profile-tracker-input").value = currentAccount.trackerUrl || "";
  document.getElementById("home-profile-email-input").value = currentAccount.email || "";
  setHomeAvatar(document.getElementById("home-profile-editor-avatar"), { ...currentAccount, avatar: pendingHomeAvatar });
  renderHomeBanner(pendingHomeBanner);
  homeProfileEditor.hidden = false;
  homeEditProfileButton.hidden = true;
});

document.getElementById("home-profile-cancel")?.addEventListener("click", () => {
  homeProfileEditor.hidden = true;
  homeEditProfileButton.hidden = false;
});

document.getElementById("home-profile-picture-input")?.addEventListener("change", (event) => {
  readProfileImage(event.target, (imageData) => {
    pendingHomeAvatar = imageData;
    setHomeAvatar(document.getElementById("home-profile-editor-avatar"), { ...currentAccount, avatar: pendingHomeAvatar });
    document.getElementById("home-profile-editor-message").textContent = "Picture selected. Save to keep it.";
  });
});

document.getElementById("home-profile-banner-input")?.addEventListener("change", (event) => {
  readProfileImage(event.target, (imageData) => {
    pendingHomeBanner = imageData;
    renderHomeBanner(pendingHomeBanner);
    document.getElementById("home-profile-editor-message").textContent = "Banner selected. Save to keep it.";
  });
});

homeProfileEditor?.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!currentAccount) return;
  const trackerUrl = document.getElementById("home-profile-tracker-input").value.trim();
  const email = document.getElementById("home-profile-email-input").value.trim().toLowerEmail?.() || document.getElementById("home-profile-email-input").value.trim().toLowerCase();
  if (!validateTrackerUrl(trackerUrl)) {
    document.getElementById("home-profile-editor-message").textContent = "Enter a valid Breachers Tracker HTTPS player link.";
    return;
  }
  const updated = { ...currentAccount, trackerUrl, email };
  if (pendingHomeAvatar) updated.avatar = pendingHomeAvatar; else delete updated.avatar;
  if (pendingHomeBanner) updated.banner = pendingHomeBanner; else delete updated.banner;
  const nextAccounts = { ...accounts, [activeName]: updated };
  if (!saveAccounts(nextAccounts)) return;
  window.location.reload();
});

// Persistent theme toggle
const THEME_KEY = "breachers-scrim-theme";
const themeToggle = document.getElementById("theme-toggle");
const themeIcon = document.getElementById("theme-toggle-icon");
const themeLabel = document.getElementById("theme-toggle-label");

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const isDark = theme === "dark";
  if (themeIcon) themeIcon.textContent = isDark ? "☀" : "☾";
  if (themeLabel) themeLabel.textContent = isDark ? "Light" : "Dark";
  if (themeToggle) themeToggle.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = isDark ? "#111827" : "#f5f8ff";
}

let savedTheme = "light";
try { savedTheme = localStorage.getItem(THEME_KEY) || "light"; } catch (_) {}
applyTheme(savedTheme === "dark" ? "dark" : "light");

themeToggle?.addEventListener("click", () => {
  const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(nextTheme);
  try { localStorage.setItem(THEME_KEY, nextTheme); } catch (_) {}
});

// Do not block guests with an automatic popup on the home page.
