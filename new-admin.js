"use strict";

(async function () {
  let snapshot = null;
  const access = document.getElementById("admin-access");
  const workspace = document.getElementById("admin-workspace");
  const message = document.getElementById("admin-message");

  async function refresh() {
    snapshot = await Breachers.state().catch(() => null);
    if (!snapshot) return;
    const allowed = snapshot.role === "owner" || snapshot.role === "moderator";
    if (access) access.hidden = allowed;
    if (workspace) workspace.hidden = !allowed;
    if (!allowed) return;
    document.getElementById("admin-session").textContent = snapshot.account.name;
    document.getElementById("admin-role").textContent = snapshot.role === "owner" ? "OWNER" : "MODERATOR";
    if (snapshot.role !== "owner") document.getElementById("moderator-panel").hidden = true;
    renderModerators(); renderBans(); renderQueue(); renderTournaments();
  }

  function renderModerators() {
    const list = document.getElementById("admin-moderator-list"); list.replaceChildren();
    const accounts = Object.entries(snapshot.accounts || {}).filter(([key]) => key !== "lab").sort((a, b) => a[1].name.localeCompare(b[1].name));
    if (!accounts.length) { list.textContent = "No other accounts have registered."; return; }
    accounts.forEach(([key, account]) => {
      const row = document.createElement("div"); row.className = "admin-account-row";
      const name = document.createElement("span"); name.textContent = account.name;
      const button = document.createElement("button"); button.type = "button"; button.className = "admin-small-button";
      const enabled = account.role === "moderator"; button.textContent = enabled ? "Remove moderator" : "Make moderator";
      button.addEventListener("click", async () => { try { await Breachers.api("/api/admin/moderator", { method: "POST", body: JSON.stringify({ accountName: key, enabled: !enabled }) }); await refresh(); message.textContent = "Moderator role updated."; } catch (error) { message.textContent = error.message; } });
      row.append(name, button); list.append(row);
    });
  }

  function renderBans() {
    const list = document.getElementById("ban-list"); list.replaceChildren();
    if (!snapshot.bans?.length) { list.textContent = "No banned accounts."; return; }
    snapshot.bans.forEach((ban) => {
      const key = typeof ban === "string" ? ban : ban.accountName;
      const row = document.createElement("div"); row.className = "admin-ban-row";
      const name = document.createElement("span"); name.textContent = key + (ban.reason ? ` — ${ban.reason}` : "");
      const button = document.createElement("button"); button.type = "button"; button.className = "admin-small-button"; button.textContent = "Unban";
      button.addEventListener("click", async () => { try { await Breachers.api("/api/admin/unban", { method: "POST", body: JSON.stringify({ accountName: key }) }); await refresh(); } catch (error) { message.textContent = error.message; } });
      row.append(name, button); list.append(row);
    });
  }

  function renderQueue() {
    document.getElementById("admin-queue-count").textContent = String(snapshot.queue?.length || 0);
    const list = document.getElementById("admin-queue-list"); list.replaceChildren();
    if (!snapshot.queue?.length) { list.textContent = "The queue is empty."; return; }
    snapshot.queue.forEach((entry) => {
      const row = document.createElement("div"); row.className = "admin-account-row";
      const name = document.createElement("span"); name.textContent = entry.name;
      const button = document.createElement("button"); button.type = "button"; button.className = "admin-small-button"; button.textContent = "Remove";
      button.addEventListener("click", async () => { try { await Breachers.api("/api/admin/queue/remove", { method: "POST", body: JSON.stringify({ entryId: entry.id }) }); await refresh(); } catch (error) { message.textContent = error.message; } });
      row.append(name, button); list.append(row);
    });
  }

  function renderTournaments() {
    const list = document.getElementById("admin-tournament-list"); list.replaceChildren();
    if (!snapshot.tournaments?.length) { list.textContent = "No tournaments created yet."; return; }
    snapshot.tournaments.slice().reverse().forEach((tournament) => {
      const card = document.createElement("article"); card.className = "admin-tournament-card";
      const copy = document.createElement("div"); const title = document.createElement("strong"); title.textContent = tournament.name; const details = document.createElement("span"); details.textContent = `${tournament.format} • ${tournament.date}`; copy.append(title, details);
      const button = document.createElement("button"); button.type = "button"; button.className = "admin-small-button"; button.textContent = "Delete";
      button.addEventListener("click", async () => { try { await Breachers.api(`/api/admin/tournament/${encodeURIComponent(tournament.id)}`, { method: "DELETE" }); await refresh(); } catch (error) { message.textContent = error.message; } });
      card.append(copy, button); list.append(card);
    });
  }

  document.getElementById("ban-form")?.addEventListener("submit", async (event) => { event.preventDefault(); const data = new FormData(event.currentTarget); try { await Breachers.api("/api/admin/ban", { method: "POST", body: JSON.stringify({ accountName: data.get("accountName"), reason: data.get("reason") }) }); event.currentTarget.reset(); await refresh(); message.textContent = "Account banned."; } catch (error) { message.textContent = error.message; } });
  document.getElementById("clear-queue")?.addEventListener("click", async () => { try { await Breachers.api("/api/admin/queue/clear", { method: "POST", body: "{}" }); await refresh(); message.textContent = "Queue cleared."; } catch (error) { message.textContent = error.message; } });
  document.getElementById("tournament-form")?.addEventListener("submit", async (event) => { event.preventDefault(); const data = new FormData(event.currentTarget); try { await Breachers.api("/api/admin/tournament", { method: "POST", body: JSON.stringify({ name: data.get("name"), date: data.get("date"), format: data.get("format"), description: data.get("description") }) }); event.currentTarget.reset(); await refresh(); message.textContent = "Tournament created."; } catch (error) { message.textContent = error.message; } });

  window.addEventListener("breachers-state", refresh);
  await refresh();
})();
