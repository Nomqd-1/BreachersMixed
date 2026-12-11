"use strict";

(function () {
  const ACCOUNTS_KEY = "breachers-scrim-accounts";
  const SESSION_KEY = "breachers-scrim-session";

  if (document.getElementById("auth-modal") || document.getElementById("home-auth-modal")) return;

  function readAccounts() {
    try {
      const value = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || "{}");
      return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    } catch (_) { return {}; }
  }

  function readSession() {
    try { return (sessionStorage.getItem(SESSION_KEY) || "").toLowerCase(); } catch (_) { return ""; }
  }

  function setSession(name) {
    try {
      if (name) sessionStorage.setItem(SESSION_KEY, name);
      else sessionStorage.removeItem(SESSION_KEY);
      return true;
    } catch (_) { return false; }
  }

  function isTrackerUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" &&
        (url.hostname === "breacherstracker.com" || url.hostname === "www.breacherstracker.com") &&
        url.pathname.split("/").filter(Boolean).length > 0;
    } catch (_) { return false; }
  }

  function bytesToHex(bytes) {
    return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  async function hashPassword(password, saltHex) {
    if (!window.crypto?.subtle) throw new Error("Secure account storage is unavailable in this browser context.");
    const salt = saltHex
      ? new Uint8Array(saltHex.match(/.{2}/g).map((part) => parseInt(part, 16)))
      : window.crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 210000, hash: "SHA-256" }, key, 256);
    return { salt: bytesToHex(salt), hash: bytesToHex(bits) };
  }

  const modal = document.createElement("div");
  modal.id = "auth-modal";
  modal.className = "auth-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "auth-modal-title");
  modal.hidden = true;
  modal.innerHTML = `
    <div class="auth-modal-dialog">
      <div class="auth-modal-banner">
        <div><span>BREACHERS SCRIM ORG</span><strong id="auth-modal-title">Join the community</strong></div>
        <button class="auth-modal-close" id="global-auth-close" type="button" aria-label="Close account popup">×</button>
      </div>
      <div class="auth-modal-body">
        <div id="global-auth-choice">
          <div class="auth-modal-kicker">ACCOUNT REQUIRED</div>
          <h3>Sign up to join.<br><span>Play as a guest to browse.</span></h3>
          <p>Create a local account before queuing or registering for tournaments.</p>
          <div class="auth-modal-actions">
            <button class="button button-primary" id="global-auth-register" type="button">Create account <span>↗</span></button>
            <button class="button auth-modal-secondary" id="global-auth-login" type="button">Sign in <span>↗</span></button>
            <button class="auth-guest-button" id="global-auth-guest" type="button">Continue as guest</button>
          </div>
        </div>
        <form id="global-auth-register-form" class="auth-modal-form" hidden>
          <div class="auth-modal-form-heading"><h3>Create account</h3><button class="text-button" type="button" data-global-auth-back>Back</button></div>
          <label for="global-register-name">ACCOUNT NAME</label>
          <input id="global-register-name" name="accountName" type="text" minlength="3" maxlength="20" pattern="[A-Za-z0-9_]+" placeholder="e.g. GhostRunner" required>
          <label for="global-register-password">PASSWORD <span>10+ CHARACTERS</span></label>
          <input id="global-register-password" name="password" type="password" minlength="10" autocomplete="new-password" required>
          <label for="global-register-tracker">BREACHERS TRACKER PROFILE LINK</label>
          <input id="global-register-tracker" name="trackerUrl" type="url" placeholder="https://breacherstracker.com/player/..." required>
          <label for="global-register-email">EMAIL <span>OPTIONAL</span></label>
          <input id="global-register-email" name="email" type="email" maxlength="254" placeholder="you@example.com">
          <button class="button button-primary join-button" type="submit">Create local account <span>↗</span></button>
        </form>
        <form id="global-auth-login-form" class="auth-modal-form" hidden>
          <div class="auth-modal-form-heading"><h3>Welcome back</h3><button class="text-button" type="button" data-global-auth-back>Back</button></div>
          <label for="global-login-name">ACCOUNT NAME</label>
          <input id="global-login-name" name="accountName" type="text" maxlength="20" required>
          <label for="global-login-password">PASSWORD</label>
          <input id="global-login-password" name="password" type="password" autocomplete="current-password" required>
          <button class="button button-primary join-button" type="submit">Sign in <span>↗</span></button>
        </form>
        <div class="home-profile-view" id="global-auth-profile" hidden>
          <div class="home-profile-heading">
            <span class="home-profile-avatar" id="global-auth-avatar"></span>
            <div><span>YOUR PROFILE</span><strong id="global-auth-name"></strong></div>
          </div>
          <div class="home-profile-details">
            <span>BREACHERS TRACKER</span>
            <a id="global-auth-tracker" href="#" target="_blank" rel="noreferrer">Open tracker profile ↗</a>
            <p id="global-auth-email"></p>
          </div>
          <button class="auth-guest-button home-sign-out" id="global-auth-signout" type="button">Sign out</button>
        </div>
        <p class="auth-modal-message" id="global-auth-message" role="status" aria-live="polite"></p>
      </div>
    </div>`;
  document.body.append(modal);

  const choice = modal.querySelector("#global-auth-choice");
  const registerForm = modal.querySelector("#global-auth-register-form");
  const loginForm = modal.querySelector("#global-auth-login-form");
  const profileView = modal.querySelector("#global-auth-profile");
  const message = modal.querySelector("#global-auth-message");

  function showView(view) {
    choice.hidden = view !== "choice";
    registerForm.hidden = view !== "register";
    loginForm.hidden = view !== "login";
    profileView.hidden = view !== "profile";
    message.textContent = "";

    if (view === "profile") {
      const account = readAccounts()[readSession()];
      if (!account) return;
      modal.querySelector("#global-auth-name").textContent = account.name;
      modal.querySelector("#global-auth-tracker").href = account.trackerUrl || "#";
      modal.querySelector("#global-auth-email").textContent = account.email || "No email linked";
      const avatar = modal.querySelector("#global-auth-avatar");
      avatar.replaceChildren();
      if (typeof account.avatar === "string") {
        const image = document.createElement("img");
        image.className = "avatar-image";
        image.src = account.avatar;
        image.alt = "";
        avatar.append(image);
      } else avatar.textContent = account.name.slice(0, 2).toUpperCase();
    }
  }

  function open(view) {
    modal.hidden = false;
    document.body.classList.add("auth-modal-open");
    showView(view);
  }

  function close() {
    modal.hidden = true;
    document.body.classList.remove("auth-modal-open");
  }

  modal.querySelector("#global-auth-register").addEventListener("click", () => showView("register"));
  modal.querySelector("#global-auth-login").addEventListener("click", () => showView("login"));
  modal.querySelectorAll("[data-global-auth-back]").forEach((button) => button.addEventListener("click", () => showView("choice")));
  modal.querySelector("#global-auth-close").addEventListener("click", close);
  modal.querySelector("#global-auth-guest").addEventListener("click", close);
  modal.addEventListener("click", (event) => { if (event.target === modal) close(); });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });

  modal.querySelector("#global-auth-signout").addEventListener("click", () => {
    setSession("");
    window.location.reload();
  });

  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(registerForm);
    const name = String(data.get("accountName") || "").trim();
    const password = String(data.get("password") || "");
    const trackerUrl = String(data.get("trackerUrl") || "").trim();
    const email = String(data.get("email") || "").trim().toLowerCase();
    const key = name.toLowerCase();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) return void (message.textContent = "Use 3–20 letters, numbers, or underscores.");
    if (password.length < 10) return void (message.textContent = "Choose a password with at least 10 characters.");
    if (!isTrackerUrl(trackerUrl)) return void (message.textContent = "Enter a valid Breachers Tracker HTTPS profile link.");
    const accounts = readAccounts();
    if (accounts[key]) return void (message.textContent = "That account name is already registered in this browser.");
    try {
      const passwordData = await hashPassword(password);
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify({ ...accounts, [key]: { name, trackerUrl, email, ...passwordData } }));
      setSession(key);
      window.location.reload();
    } catch (error) { message.textContent = error.message || "Could not create the account."; }
  });

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(loginForm);
    const key = String(data.get("accountName") || "").trim().toLowerCase();
    const password = String(data.get("password") || "");
    const account = readAccounts()[key];
    if (!account) return void (message.textContent = "No account with that name exists in this browser.");
    try {
      const passwordData = await hashPassword(password, account.salt);
      if (passwordData.hash !== account.hash) return void (message.textContent = "That password doesn’t match this local account.");
      setSession(key);
      window.location.reload();
    } catch (error) { message.textContent = error.message || "Could not sign in."; }
  });

  document.querySelectorAll(".header-profile-button, [data-open-auth]").forEach((trigger) => {
    trigger.addEventListener("click", (event) => {
      event.preventDefault();
      const sessionName = readSession();
      open(sessionName && readAccounts()[sessionName] ? "profile" : "choice");
    });
  });
})();
