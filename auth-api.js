"use strict";

(function () {
  async function api(url, options = {}) {
    const response = await fetch(url, { credentials: "same-origin", ...options, headers: { "Content-Type": "application/json", ...(options.headers || {}) } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "The server request failed.");
    return body;
  }

  async function syncState() {
    try {
      const state = await api("/api/state");
      localStorage.setItem("breachers-scrim-accounts", JSON.stringify(state.accounts || {}));
      localStorage.setItem("breachers-scrim-queue", JSON.stringify(state.queue || []));
      const previousSession = sessionStorage.getItem("breachers-scrim-session") || "";
      if (state.accountName) {
        sessionStorage.setItem("breachers-scrim-session", state.accountName);
        if (previousSession !== state.accountName) window.location.reload();
      } else {
        sessionStorage.removeItem("breachers-scrim-session");
      }
      return state;
    } catch (_) {
      return null;
    }
  }

  function registerSubmit(form) {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      const data = new FormData(form);
      try {
        await api("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({
            name: data.get("accountName"),
            password: data.get("password"),
            trackerUrl: data.get("trackerUrl"),
            email: data.get("email") || ""
          })
        });
        window.location.reload();
      } catch (error) {
        const message = document.getElementById("form-message") || document.getElementById("global-auth-message") || document.getElementById("home-auth-message");
        if (message) message.textContent = error.message;
      }
    }, true);
  }

  function loginSubmit(form) {
    form.addEventListener("submit", async (event) => {
      event.preventEvent?.();
      event.preventDefault();
      event.stopImmediatePropagation();
      const data = new FormData(form);
      try {
        await api("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ name: data.get("accountName"), password: data.get("password") })
        });
        window.location.reload();
      } catch (error) {
        const message = document.getElementById("form-message") || document.getElementById("global-auth-message") || document.getElementById("home-auth-message");
        if (message) message.textContent = error.message;
      }
    }, true);
  }

  ["register-form", "home-register-form", "global-auth-register-form"].forEach((id) => {
    const form = document.getElementById(id);
    if (form) registerSubmit(form);
  });
  ["login-form", "home-login-form", "global-auth-login-form"].forEach((id) => {
    const form = document.getElementById(id);
    if (form) loginSubmit(form);
  });

  syncState();

  ["home-continue-guest", "continue-as-guest", "global-auth-guest"].forEach((id) => {
    const button = document.getElementById(id);
    if (!button) return;
    button.addEventListener("click", () => {
      sessionStorage.setItem("breachers-scrim-guest", "true");
      localStorage.setItem("breachers-scrim-guest", "true");
      const modal = button.closest(".auth-modal") || document.getElementById("home-auth-modal");
      if (modal) {
        modal.hidden = true;
        document.body.classList.remove("auth-modal-open");
      }
    });
  });

  ["sign-out", "home-sign-out", "global-auth-signout"].forEach((id) => {
    const button = document.getElementById(id);
    if (!button) return;
    button.addEventListener("click", async () => {
      try { await api("/api/auth/logout", { method: "POST", body: "{}" }); } catch (_) {}
      sessionStorage.removeItem("breachers-scrim-session");
      sessionStorage.removeItem("breachers-scrim-guest");
      window.location.reload();
    });
  });

  window.BreachersAPI = { api, syncState };
})();
