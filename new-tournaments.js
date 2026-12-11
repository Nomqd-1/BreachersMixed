"use strict";

(async function () {
  async function refresh() {
    const snapshot = await Breachers.state().catch(() => null);
    if (!snapshot) return;
    document.querySelectorAll(".tournament-register-button").forEach((button) => {
      const id = button.dataset.tournamentId;
      const registered = snapshot.tournamentEntries?.some((entry) => entry.accountName === snapshot.accountName && entry.tournamentId === id);
      button.replaceChildren(document.createTextNode(snapshot.account ? (registered ? "Registered ✓" : "Register for tournament") : "Sign in to register"));
      button.onclick = async () => {
        if (!snapshot.account) { window.location.href = "queue.html"; return; }
        try { await Breachers.tournamentRegister(id); await refresh(); } catch (error) { button.textContent = error.message; }
      };
    });

    const grid = document.querySelector(".tournament-grid");
    grid?.querySelectorAll(".created-tournament").forEach((card) => card.remove());
    (snapshot.tournaments || []).forEach((tournament, index) => {
      const card = document.createElement("article"); card.className = "tournament-card created-tournament"; card.dataset.eventType = "open";
      card.innerHTML = `<div class="tournament-art"><span>STAFF EVENT ${String(index + 1).padStart(3, "0")} • COMMUNITY SERIES</span><strong>${tournament.name.replace(/[<>]/g, "")}</strong><span class="tournament-mark">${String(index + 1).padStart(2, "0")}</span></div><div class="tournament-info"><div class="event-label"><span class="event-dot event-dot-blue"></span> STAFF CREATED EVENT</div><h3></h3><p></p><div class="event-details"><span><b>FORMAT</b></span><span><b>DATE</b></span></div><button class="event-button tournament-register-button" type="button"></button></div>`;
      card.querySelector("h3").textContent = tournament.name;
      card.querySelector("p").textContent = tournament.description || "A community tournament created by staff.";
      card.querySelectorAll(".event-details span")[0].append(document.createTextNode(` ${tournament.format || "Open"}`));
      card.querySelectorAll(".event-details span")[1].append(document.createTextNode(` ${tournament.date || "TBA"}`));
      const button = card.querySelector("button"); button.dataset.tournamentId = tournament.id;
      grid.append(card);
    });

    const count = document.querySelectorAll(".tournament-card").length;
    const eventCount = document.getElementById("event-count"); if (eventCount) eventCount.textContent = String(count).padStart(2, "0");

    const headerAvatar = document.getElementById("header-profile-avatar");
    if (headerAvatar) {
      headerAvatar.replaceChildren();
      if (snapshot.account?.avatar?.startsWith("data:image/")) { const image = document.createElement("img"); image.className = "avatar-image"; image.src = snapshot.account.avatar; image.alt = ""; headerAvatar.append(image); }
      else headerAvatar.textContent = snapshot.account ? snapshot.account.name.slice(0, 2).toUpperCase() : "";
    }
  }

  document.querySelectorAll("[data-event-filter]").forEach((button) => button.addEventListener("click", () => {
    document.querySelectorAll("[data-event-filter]").forEach((item) => item.classList.toggle("active", item === button));
    document.querySelectorAll(".tournament-card").forEach((card) => card.hidden = button.dataset.eventFilter !== "all" && (card.dataset.eventType || "open") !== button.dataset.eventFilter);
  }));

  window.addEventListener("breachers-state", refresh);
  await refresh();
})();
