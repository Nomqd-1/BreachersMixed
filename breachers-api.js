"use strict";

(async function () {
  const api = async (url, options = {}) => {
    const response = await fetch(url, {
      credentials: "same-origin",
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Request failed.");
    return body;
  };

  async function state() { return api("/api/state"); }

  async function register(form) {
    const data = new FormData(form);
    return api("/api/auth/register", { method: "POST", body: JSON.stringify({ name: data.get("accountName"), password: data.get("password"), trackerUrl: data.get("trackerUrl"), email: data.get("email") || "" }) });
  }

  async function login(form) {
    const data = new FormData(form);
    return api("/api/auth/login", { method: "POST", body: JSON.stringify({ name: data.get("accountName"), password: data.get("password") }) });
  }

  async function logout() { await api("/api/auth/logout", { method: "POST", body: "{}" }); }

  async function profile(payload) { return api("/api/profile", { method: "POST", body: JSON.stringify(payload) }); }
  async function joinQueue() { return api("/api/queue/join", { method: "POST", body: "{}" }); }
  async function leaveQueue() { return api("/api/queue/leave", { method: "POST", body: "{}" }); }
  async function tournamentRegister(id) { return api(`/api/tournaments/${encodeURIComponent(id)}/register`, { method: "POST", body: "{}" }); }

  function setSession(accountName) {
    if (accountName) sessionStorage.setItem("breachers-scrim-session", accountName);
    else sessionStorage.removeItem("breachers-scrim-session");
  }

  window.Breachers = { api, state, register, login, logout, profile, joinQueue, leaveQueue, tournamentRegister, setSession };

  const initial = await state().catch(() => null);
  if (initial) {
    setSession(initial.accountName || "");
    localStorage.setItem("breachers-scrim-accounts", JSON.stringify(initial.accounts || {}));
    localStorage.setItem("breachers-scrim-queue", JSON.stringify(initial.queue || []));
  }

  document.querySelectorAll("[id$='register-form']").forEach((form) => {
    form.addEventListener("submit", async (event) => {
      event.preventEvent?.(); event.preventDefault(); event.stopImmediatePropagation();
      try { await register(form); window.location.reload(); }
      catch (error) {
        const message = form.parentElement?.querySelector(".auth-modal-message, .auth-modal-message, .form-message") || document.getElementById("global-auth-message");
        if (message) message.textContent = error.message;
      }
    }, true);
  });

  document.querySelectorAll("[id$='login-form']").forEach((form) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault(); event.stopImmediatePropagation();
      try { await login(form); window.location.reload(); }
      catch (error) {
        const message = form.parentElement?.querySelector(".auth-modal-message, .form-message") || document.getElementById("global-auth-message");
        if (message) message.textContent = error.message;
      }
    }, true);
  });

  document.querySelectorAll("#home-continue-guest, #continue-as-guest, #global-auth-guest").forEach((button) => {
    button.addEventListener("click", () => {
      sessionStorage.setItem("breachers-scrim-guest", "true");
      const modal = button.closest(".auth-modal") || document.getElementById("home-auth-modal");
      if (modal) { modal.hidden = true; document.body.classList.remove("auth-modal-open"); }
    });
  });

  document.querySelectorAll("#sign-out, #home-sign-out, #global-auth-signout").forEach((button) => {
    button.addEventListener("click", async () => { await logout().catch(() => {}); setSession(""); window.location.reload(); });
  });

  if (typeof EventSource === "function") {
    const events = new EventSource("/api/events");
    events.onmessage = () => window.dispatchEvent(new CustomEvent("breachers-state"));
  }
})();
