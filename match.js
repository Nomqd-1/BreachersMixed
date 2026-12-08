"use strict";

const MATCH_KEY = "breachers-scrim-match";
const ACCOUNTS_KEY = "breachers-scrim-accounts";
const matchContent = document.getElementById("match-content");
const unavailableSection = document.getElementById("match-unavailable");
const unavailableMessage = document.getElementById("match-unavailable-message");
const roomNameElement = document.getElementById("match-room-name");
const passwordElement = document.getElementById("match-password");
const matchCount = document.getElementById("match-count");
const rosterCount = document.getElementById("match-roster-count");
const teamAList = document.getElementById("team-a");
const teamBList = document.getElementById("team-b");
const copyStatus = document.getElementById("match-copy-status");
let currentMatch = null;
let accounts = {};

function readAccounts() {
  try {
    const stored = localStorage.getItem(ACCOUNTS_KEY);
    if (stored === null) return {};
    const saved = JSON.parse(stored);
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  } catch (error) {
    console.error("Could not read local account roles.", error);
    copyStatus.textContent = "Role badges could not be loaded.";
    return {};
  }
}

function showUnavailable(message) {
  matchContent.hidden = true;
  unavailableSection.hidden = false;
  unavailableMessage.textContent = message;
}

function getPlayerRole(accountName) {
  const accountKey = String(accountName || "").toLowerCase();
  if (accountKey === "lab") return "owner";
  return accounts[accountKey] && accounts[accountKey].role === "moderator" ? "moderator" : "";
}

function createRosterSlot(player, index) {
  const slot = document.createElement("li");
  slot.className = player ? "team-player" : "team-player team-player-open";
  const number = document.createElement("span");
  number.className = "team-player-number";
  number.textContent = String(index + 1).padStart(2, "0");
  const name = document.createElement("span");
  name.className = "team-player-name";
  name.textContent = player ? player.name : "Open slot";
  const status = document.createElement("span");
  status.className = "team-player-status";
  status.textContent = player ? "QUEUED" : "WAITING";
  slot.append(number, name);
  if (player) {
    const role = getPlayerRole(player.accountName);
    if (role) slot.append(createRoleBadge(role));
  }
  slot.append(status);
  return slot;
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

function renderTeam(container, players) {
  container.replaceChildren();
  for (let index = 0; index < 5; index += 1) {
    container.append(createRosterSlot(players[index] || null, index));
  }
}

function readMatch() {
  const stored = localStorage.getItem(MATCH_KEY);
  if (stored === null) return null;
  const match = JSON.parse(stored);
  if (!match || typeof match !== "object"
    || !/^\d{5}$/.test(match.roomName)
    || !/^\d{6}$/.test(match.password)
    || !Array.isArray(match.teamA)
    || !Array.isArray(match.teamB)) {
    throw new Error("Saved match details are incomplete.");
  }
  const teamA = match.teamA.filter((player) => player && typeof player.name === "string").slice(0, 5);
  const teamB = match.teamB.filter((player) => player && typeof player.name === "string").slice(0, 5);
  if (teamA.length + teamB.length < 2) return null;
  return { roomName: match.roomName, password: match.password, teamA, teamB };
}

function renderMatch() {
  accounts = readAccounts();
  try {
    currentMatch = readMatch();
  } catch (error) {
    console.error("Could not read the local match details.", error);
    showUnavailable("The saved match details could not be read. Return to the queue and try again.");
    return;
  }

  if (!currentMatch) {
    showUnavailable("Join the queue with at least two players to start a match.");
    return;
  }

  matchContent.hidden = false;
  unavailableSection.hidden = true;
  roomNameElement.textContent = currentMatch.roomName;
  passwordElement.textContent = currentMatch.password;
  const playerCount = currentMatch.teamA.length + currentMatch.teamB.length;
  matchCount.textContent = `${String(playerCount).padStart(2, "0")} / 10 PLAYERS`;
  rosterCount.textContent = `${playerCount} / 10 spots filled`;
  renderTeam(teamAList, currentMatch.teamA);
  renderTeam(teamBList, currentMatch.teamB);
}

document.querySelectorAll("[data-copy]").forEach((button) => {
  button.addEventListener("click", async () => {
    if (!currentMatch) return;
    const value = currentMatch[button.dataset.copy];
    try {
      await navigator.clipboard.writeText(value);
      copyStatus.textContent = "Copied to clipboard.";
    } catch (error) {
      console.error("Could not copy the match detail.", error);
      copyStatus.textContent = "Copy unavailable. Select and copy the number manually.";
    }
  });
});

window.addEventListener("storage", (event) => {
  if (event.key === MATCH_KEY || event.key === ACCOUNTS_KEY) renderMatch();
});

renderMatch();
