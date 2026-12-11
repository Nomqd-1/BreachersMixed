"use strict";

(async function () {
  let snapshot = await Breachers.state().catch(() => null);

  function setAvatar(container, account, name) {
    if (!container) return;
    container.replaceChildren();
    if (account?.avatar?.startsWith("data:image/")) {
      const image = document.createElement("img"); image.className = "avatar-image"; image.src = account.avatar; image.alt = ""; container.append(image);
    } else container.textContent = String(name || "?").slice(0, 2).toUpperCase();
  }

  function showModal(view = "choice") {
    const modal = document.getElementById("home-auth-modal");
    if (!modal) return;
    modal.hidden = false;
    document.body.classList.add("auth-modal-open");
    modal.querySelector("#home-auth-choice").hidden = view !== "choice";
    modal.querySelector("#home-register-form").hidden = view !== "register";
    modal.querySelector("#home-login-form").hidden = view !== "login";
    modal.querySelector("#home-profile-view").hidden = view !== "profile";
  }

  function closeModal() { const modal = document.getElementById("home-auth-modal"); if (modal) modal.hidden = true; document.body.classList.remove("auth-modal-open"); }

  async function refresh() {
    snapshot = await Breachers.state().catch(() => snapshot);
    const count = snapshot?.queue?.length || 0;
    const strip = document.getElementById("strip-players");
    if (strip) strip.innerHTML = `${String(count).padStart(2, "0")}<span>/10</span>`;
    setAvatar(document.getElementById("header-profile-avatar"), snapshot?.account, snapshot?.account?.name);
    if (snapshot?.account) {
      document.getElementById("home-profile-name").textContent = snapshot.account.name;
      document.getElementById("home-profile-email").textContent = snapshot.account.email || "No email linked";
      const tracker = document.getElementById("home-profile-tracker"); if (tracker) tracker.href = snapshot.account.trackerUrl || "#";
      setAvatar(document.getElementById("home-profile-avatar"), snapshot.account, snapshot.account.name);
    }
  }

  document.getElementById("home-profile-button")?.addEventListener("click", () => showModal(snapshot?.account ? "profile" : "choice"));
  document.getElementById("home-show-register")?.addEventListener("click", () => showModal("register"));
  document.getElementById("home-show-login")?.addEventListener("click", () => showModal("login"));
  document.querySelectorAll("[data-home-auth-back]").forEach((button) => button.addEventListener("click", () => showModal("choice")));
  document.getElementById("home-auth-modal-close")?.addEventListener("click", closeModal);

  document.getElementById("home-edit-profile")?.addEventListener("click", () => {
    if (!snapshot?.account) return;
    const editor = document.getElementById("home-profile-editor");
    if (!editor) return;
    editor.hidden = false;
    document.getElementById("home-profile-tracker-input").value = snapshot.account.trackerUrl || "";
    document.getElementById("home-profile-email-input").value = snapshot.account.email || "";
  });
  document.getElementById("home-profile-cancel")?.addEventListener("click", () => { document.getElementById("home-profile-editor").hidden = true; });

  document.getElementById("home-profile-picture-input")?.addEventListener("change", (event) => {
    const file = event.target.files[0]; if (!file) return;
    const reader = new FileReader(); reader.onload = () => { window.pendingAvatar = reader.result; setAvatar(document.getElementById("home-profile-editor-avatar"), { avatar: reader.result }, snapshot.account.name); }; reader.readAsDataURL(file);
  });
  document.getElementById("home-profile-banner-input")?.addEventListener("change", (event) => {
    const file = event.target.files[0]; if (!file) return;
    const reader = new FileReader(); reader.onload = () => { window.pendingBanner = reader.result; document.getElementById("home-profile-banner-preview").style.backgroundImage = `url("${reader.result}")`; }; reader.readAsDataURL(file);
  });

  document.getElementById("home-profile-editor")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await Breachers.profile({ trackerUrl: document.getElementById("home-profile-tracker-input").value, email: document.getElementById("home-profile-email-input").value, avatar: window.pendingAvatar ?? snapshot.account.avatar, banner: window.pendingBanner ?? snapshot.account.banner });
      window.location.reload();
    } catch (error) { document.getElementById("home-profile-editor-message").textContent = error.message; }
  });

  window.addEventListener("breachers-state", refresh);
  await refresh();
  if (!snapshot?.account && !sessionStorage.getItem("breachers-scrim-guest") && document.getElementById("home-auth-modal")) {
    showModal("choice");
  }
})();
