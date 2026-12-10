"use strict";

const ACCOUNTS_KEY = "breachers-scrim-accounts";
const SESSION_KEY = "breachers-scrim-session";
const TOURNAMENTS_KEY = "breachers-scrim-tournaments";
const TOURNAMENT_ENTRIES_KEY = "breachers-scrim-tournament-entries";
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

const accounts = readStorage(ACCOUNTS_KEY, {});
const activeName = readSession();
const currentAccount = accounts && typeof accounts === "object" ? accounts[activeName] : null;

function getRole(name) {
  if (!name) return "";
  if (name.toLowerCase() === OWNER_ACCOUNT) return "owner";
  return accounts[name]?.role === "moderator" ? "moderator" : "";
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

function renderCreatedTournaments() {
  const grid = document.querySelector(".tournament-grid");
  if (!grid) return;
  grid.querySelectorAll(".created-tournament").forEach((card) => card.remove());

  const tournaments = readStorage(TOURNAMENTS_KEY, []);
  if (!Array.isArray(tournaments)) return;

  tournaments.forEach((tournament, index) => {
    if (!tournament || typeof tournament !== "object") return;

    const card = document.createElement("article");
    card.className = "tournament-card created-tournament";

    const art = document.createElement("div");
    art.className = "tournament-art";
    const artLabel = document.createElement("span");
    artLabel.textContent = `STAFF EVENT ${String(index + 1).padStart(3, "0")} • COMMUNITY SERIES`;
    const artTitle = document.createElement("strong");
    artTitle.textContent = tournament.name || "Community Tournament";
    const mark = document.createElement("span");
    mark.className = "tournament-mark";
    mark.textContent = String(index + 1).padStart(2, "0");
    art.append(artLabel, artTitle, mark);

    const info = document.createElement("div");
    info.className = "tournament-info";
    const label = document.createElement("div");
    label.className = "event-label";
    const dot = document.createElement("span");
    dot.className = "event-dot event-dot-blue";
    label.append(dot, document.createTextNode(" STAFF CREATED EVENT"));

    const title = document.createElement("h3");
    title.textContent = tournament.name || "Community Tournament";
    const description = document.createElement("p");
    description.textContent = tournament.description || "A community tournament created by staff.";

    const details = document.createElement("div");
    details.className = "event-details";
    const format = document.createElement("span");
    format.innerHTML = "<b>FORMAT</b>";
    format.append(document.createTextNode(` ${tournament.format || "Open"}`));
    const date = document.createElement("span");
    date.innerHTML = "<b>DATE</b>";
    date.append(document.createTextNode(` ${tournament.date || "TBA"}`));
    details.append(format, date);

    const button = document.createElement("button");
    button.className = "event-button tournament-register-button";
    button.type = "button";
    button.dataset.tournamentId = tournament.id;
    button.append(document.createTextNode(currentAccount ? "Register for tournament " : "Sign in to register "), document.createTextNode("↗"));

    info.append(label, title, description, details, button);
    card.append(art, info);
    grid.append(card);
  });
}

function renderTournamentRegistration() {
  let entries;
  try {
    entries = readStorage(TOURNAMENT_ENTRIES_KEY, []);
  } catch (_) {
    entries = [];
  }
  if (!Array.isArray(entries)) entries = [];

  document.querySelectorAll(".tournament-register-button").forEach((button) => {
    const tournamentId = button.dataset.tournamentId;
    const isRegistered = Boolean(currentAccount && entries.some((entry) => entry.accountName === activeName && entry.tournamentId === tournamentId));

    button.replaceChildren();
    if (!currentAccount) {
      button.append(document.createTextNode("Sign in to register "), document.createTextNode("↗"));
      button.setAttribute("aria-label", "Sign in before registering for this tournament");
    } else if (isRegistered) {
      button.append(document.createTextNode("Registered ✓"));
    } else {
      button.append(document.createTextNode("Register for tournament "), document.createTextNode("↗"));
    }

    button.onclick = () => {
      if (!currentAccount) {
        window.location.href = "queue.html";
        return;
      }

      const nextEntries = isRegistered
        ? entries.filter((entry) => !(entry.accountName === activeName && entry.tournamentId === tournamentId))
        : [...entries, { accountName: activeName, tournamentId }];

      try {
        localStorage.setItem(TOURNAMENT_ENTRIES_KEY, JSON.stringify(nextEntries));
        entries = nextEntries;
        renderTournamentRegistration();
      } catch (_) {
        button.append(document.createTextNode(" — Could not save registration"));
      }
    };
  });
}

// Tournament page category filters
document.querySelectorAll("[data-event-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    const filter = button.dataset.eventFilter;
    document.querySelectorAll("[data-event-filter]").forEach((item) => item.classList.toggle("active", item === button));
    document.querySelectorAll(".tournament-card").forEach((card) => {
      const type = card.dataset.eventType || "open";
      card.hidden = filter !== "all" && type !== filter;
    });
  });
});

function updateEventCount() {
  const count = document.querySelectorAll(".tournament-card:not([hidden])").length;
  const eventCount = document.getElementById("event-count");
  if (eventCount) eventCount.textContent = String(count).padStart(2, "0");
}

const originalRenderCreatedTournaments = renderCreatedTournaments;
renderCreatedTournaments = function () {
  originalRenderCreatedTournaments();
  document.querySelectorAll(".created-tournament").forEach((card) => {
    card.dataset.eventType = "open";
  });
  const total = document.querySelectorAll(".tournament-card").length;
  const eventCount = document.getElementById("event-count");
  if (eventCount) eventCount.textContent = String(total).padStart(2, "0");
};

window.addEventListener("storage", (event) => {
  if (event.key === TOURNAMENTS_KEY) {
    renderCreatedTournaments();
    renderTournamentRegistration();
  }
  if (event.key === TOURNAMENT_ENTRIES_KEY) renderTournamentRegistration();
});

window.addEventListener("focus", () => { renderCreatedTournaments(); renderTournamentRegistration(); });
window.addEventListener("pageshow", () => { renderCreatedTournaments(); renderTournamentRegistration(); });

renderCreatedTournaments();
renderTournamentRegistration();
updateEventCount();
