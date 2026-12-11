"use strict";

(async function () {
  let snapshot = null;

  async function refresh() {
    try {
      snapshot = await Breachers.state();
      render();
    } catch (_) {}
  }

  function setAvatar(container, account, name) {
    if (!container) return;
    container.replaceChildren();
    if (account?.avatar?.startsWith("data:image/")) {
      const image = document.createElement("img"); image.className = "avatar-image"; image.src = account.avatar; image.alt = ""; container.append(image);
    } else container.textContent = String(name || "?").slice(0, 2).toUpperCase();
  }

  function openAuth(view = "choice") {
    const modal = document.getElementById("auth-modal") || document.getElementById("global-auth-modal") || document.getElementById("home-auth-modal");
    if (!modal) return;
    modal.hidden = false;
    document.body.classList.add("auth-modal-open");
    const choice = modal.querySelector("#auth-choice");
    const register = modal.querySelector("#register-form");
    const login = modal.querySelector("#login-form");
    if (choice) choice.hidden = view !== "choice";
    if (register) register.hidden = view !== "register";
    if (login) login.hidden = view !== "login";
  }

  function closeAuth() {
    const modal = document.getElementById("auth-modal") || document.getElementById("home-auth-modal") || document.getElementById("global-auth-modal");
    if (modal) modal.hidden = true;
    document.body.classList.remove("auth-modal-open");
  }

  function render() {
    if (!snapshot) return;
    const count = snapshot.queue?.length || 0;
    const countElement = document.getElementById("queue-count");
    const countLabel = document.getElementById("queue-count-label");
    const progress = document.getElementById("queue-progress");
    const strip = document.getElementById("strip-players");
    if (countElement) countElement.textContent = String(count);
    if (countLabel) countLabel.textContent = count === 1 ? "player in queue" : "players in queue";
    if (progress) progress.style.width = `${count / 10 * 100}%`;
    if (strip) strip.innerHTML = `${String(count).padStart(2, "0")}<span>/10</span>`;

    const accountView = document.getElementById("account-view");
    const guestView = document.getElementById("guest-queue-view");
    if (snapshot.account) {
      if (accountView) accountView.hidden = false;
      if (guestView) guestView.hidden = true;
      const name = document.getElementById("account-name");
      if (name) name.textContent = snapshot.account.name;
      setAvatar(document.getElementById("account-avatar"), snapshot.account, snapshot.account.name);
      const tracker = document.getElementById("tracker-profile");
      if (tracker) tracker.href = snapshot.account.trackerUrl || "#";
    } else {
      if (accountView) accountView.hidden = true;
      if (guestView) guestView.hidden = false;
    }

    const inQueue = snapshot.queue?.some((entry) => entry.accountName === snapshot.accountName);
    const joinButton = document.getElementById("join-button");
    const guestButton = document.getElementById("guest-join-button");
    const leaveButton = document.getElementById("leave-button");
    if (joinButton) {
      joinButton.disabled = Boolean(inQueue) || count >= 10;
      joinButton.replaceChildren(document.createTextNode(inQueue ? "You're in the queue" : count >= 10 ? "Queue is full" : "Join the queue"));
      const arrow = document.createElement("span"); arrow.textContent = inQueue ? "✓" : "↗"; joinButton.append(arrow);
    }
    if (leaveButton) leaveButton.hidden = !inQueue;
    if (guestButton) guestButton.disabled = false;

    const matchReady = document.getElementById("match-ready");
    if (matchReady) matchReady.hidden = !snapshot.match;

    const headerAvatar = document.getElementById("header-profile-avatar");
    setAvatar(headerAvatar, snapshot.account, snapshot.account?.name);
  }

  document.getElementById("guest-join-button")?.addEventListener("click", () => openAuth("choice"));
  document.querySelectorAll("[data-open-auth], .strip-cta").forEach((button) => button.addEventListener("click", (event) => { if (!snapshot?.account) { event.preventDefault(); openAuth("choice"); } }));
  document.getElementById("show-register")?.addEventListener("click", () => openAuth("register"));
  document.getElementById("show-login")?.addEventListener("click", () => openAuth("login"));
  document.querySelectorAll("[data-auth-back]").forEach((button) => button.addEventListener("click", () => openAuth("choice")));
  document.getElementById("auth-modal-close")?.addEventListener("click", closeAuth);

  document.getElementById("join-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    try { await Breachers.joinQueue(); await refresh(); }
    catch (error) { document.getElementById("form-message").textContent = error.message; }
  });

  document.getElementById("leave-button")?.addEventListener("click", async () => {
    try { await Breachers.leaveQueue(); await refresh(); }
    catch (error) { document.getElementById("form-message").textContent = error.message; }
  });

  window.addEventListener("breachers-state", refresh);
  await refresh();
})();
