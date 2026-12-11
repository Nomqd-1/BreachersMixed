"use strict";

const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DATA_FILE = path.join(ROOT, "data.json");
const SESSION_FILE = path.join(ROOT, "sessions.json");

const blankData = () => ({
  accounts: {}, queue: [], match: null, tournaments: [], tournamentEntries: [],
  bans: [], leaderboard: []
});

function readData() {
  try {
    return { ...blankData(), ...JSON.parse(fs.readFileSync(DATA_FILE, "utf8") || "{}") };
  } catch (_) { return blankData(); }
}

let data = readData();
const sseClients = new Set();

function saveData() {
  const temporary = DATA_FILE + ".tmp";
  fs.writeFileSync(temporary, JSON.stringify(data, null, 2));
  fs.renameSync(temporary, DATA_FILE);
  broadcast();
}

function broadcast() {
  for (const client of sseClients) {
    client.write(`data: ${JSON.stringify({ type: "state", time: Date.now() })}\n\n`);
  }
}

class PersistentSessionStore extends session.Store {
  readSessions() { try { return JSON.parse(fs.readFileSync(SESSION_FILE, "utf8") || "{}"); } catch (_) { return {}; } }
  writeSessions(sessions) {
    const temporary = SESSION_FILE + ".tmp";
    fs.writeFileSync(temporary, JSON.stringify(sessions, null, 2));
    fs.renameSync(temporary, SESSION_FILE);
  }
  get(sid, callback) {
    const sessions = this.readSessions();
    const saved = sessions[sid];
    if (!saved || saved.expiresAt < Date.now()) { delete sessions[sid]; this.writeSessions(sessions); callback(null, null); return; }
    callback(null, saved.data);
  }
  set(sid, sessionData, callback) {
    const sessions = this.readSessions();
    sessions[sid] = { expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000, data: sessionData };
    this.writeSessions(sessions); callback?.(null);
  }
  destroy(sid, callback) { const sessions = this.readSessions(); delete sessions[sid]; this.writeSessions(sessions); callback?.(null); }
  touch(sid, sessionData, callback) {
    const sessions = this.readSessions();
    if (sessions[sid]) { sessions[sid].expiresAt = Date.now() + 30 * 24 * 60 * 60 * 1000; sessions[sid].data = sessionData; this.writeSessions(sessions); }
    callback?.(null);
  }
}

app.use(express.json({ limit: "5mb" }));
app.use(session({
  secret: process.env.SESSION_SECRET || "breachers-scrim-production-secret-change-me",
  resave: false,
  saveUninitialized: false,
  rolling: true,
  store: new PersistentSessionStore(),
  cookie: { httpOnly: true, sameSite: "lax", maxAge: 30 * 24 * 60 * 60 * 1000 }
}));

function publicAccount(key) {
  const account = data.accounts[key];
  if (!account) return null;
  const { passwordHash, ...publicData } = account;
  return { key, ...publicData };
}

function publicAccounts() {
  return Object.fromEntries(Object.keys(data.accounts).sort().map((key) => [key, publicAccount(key)]));
}

function requireAccount(req, res) {
  const key = req.session.accountName;
  if (!key || !data.accounts[key]) { res.status(401).json({ error: "Sign in before continuing." }); return null; }
  return key;
}

function roleOf(key) {
  if (!key) return "";
  if (key === "lab") return "owner";
  return data.accounts[key]?.role === "moderator" ? "moderator" : "";
}

function requireStaff(req, res) {
  const key = requireAccount(req, res);
  if (!key) return null;
  const role = roleOf(key);
  if (!role) { res.status(403).json({ error: "Staff access required." }); return null; }
  return key;
}

function isBanned(key) { return data.bans.some((entry) => (typeof entry === "string" ? entry : entry.accountName).toLowerCase() === key.toLowerCase()); }

function makeDigits(length) { return String(Math.floor(10 ** (length - 1) + Math.random() * 9 * 10 ** (length - 1))).slice(0, length); }

function rebuildMatch() {
  if (data.queue.length < 2) { data.match = null; return; }
  const entries = [...data.queue].sort(() => Math.random() - 0.5);
  data.match = {
    roomName: data.match?.roomName || makeDigits(5),
    password: data.match?.password || makeDigits(6),
    createdAt: data.match?.createdAt || new Date().toISOString(),
    teamA: entries.filter((_, index) => index % 2 === 0).slice(0, 5),
    teamB: entries.filter((_, index) => index % 2 === 1).slice(0, 5)
  };
}

function validateTracker(value) {
  try { const url = new URL(value); return url.protocol === "https:" && ["breacherstracker.com", "www.breacherstracker.com"].includes(url.hostname) && url.pathname.split("/").filter(Boolean).length > 0; }
  catch (_) { return false; }
}

app.get("/api/me", (req, res) => {
  const key = req.session.accountName || null;
  res.json({ accountName: key, account: key ? publicAccount(key) : null, role: roleOf(key) });
});

app.get("/api/state", (req, res) => {
  const key = req.session.accountName || null;
  res.json({ accountName: key, account: key ? publicAccount(key) : null, role: roleOf(key), accounts: publicAccounts(), queue: data.queue, match: data.match, tournaments: data.tournaments, tournamentEntries: data.tournamentEntries, bans: data.bans, leaderboard: data.leaderboard });
});

app.get("/api/accounts", (req, res) => res.json({ accounts: publicAccounts() }));

app.get("/api/events", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  res.write("data: {\"type\":\"connected\"}\n\n");
  sseClients.add(res);
  req.on("close", () => sseClients.delete(res));
});

app.post("/api/auth/register", async (req, res) => {
  const name = String(req.body.name || "").trim();
  const password = String(req.body.password || "");
  const trackerUrl = String(req.body.trackerUrl || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const key = name.toLowerCase();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) return res.status(400).json({ error: "Use 3–20 letters, numbers, or underscores." });
  if (password.length < 10) return res.status(400).json({ error: "Password must contain at least 10 characters." });
  if (!validateTracker(trackerUrl)) return res.status(400).json({ error: "Enter a valid Breachers Tracker HTTPS profile link." });
  if (data.accounts[key]) return res.status(409).json({ error: "That account name is already registered." });
  if (isBanned(key)) return res.status(403).json({ error: "This account is banned." });
  const passwordHash = await bcrypt.hash(password, 12);
  data.accounts[key] = { name, trackerUrl, email, passwordHash, role: key === "lab" ? "owner" : "", avatar: null, banner: null, createdAt: new Date().toISOString() };
  saveData();
  req.session.accountName = key;
  res.json({ accountName: key, account: publicAccount(key), role: roleOf(key) });
});

app.post("/api/auth/login", async (req, res) => {
  const key = String(req.body.name || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const account = data.accounts[key];
  if (!account) return res.status(404).json({ error: "No account with that name exists." });
  if (isBanned(key)) return res.status(403).json({ error: "This account is banned." });
  if (!await bcrypt.compare(password, account.passwordHash || "")) return res.status(401).json({ error: "That password does not match." });
  req.session.accountName = key;
  res.json({ accountName: key, account: publicAccount(key), role: roleOf(key) });
});

app.post("/api/auth/logout", (req, res) => req.session.destroy(() => res.json({ ok: true })));

app.post("/api/profile", (req, res) => {
  const key = requireAccount(req, res);
  if (!key) return;
  const account = data.accounts[key];
  if (typeof req.body.trackerUrl === "string" && !validateTracker(req.body.trackerUrl)) return res.status(400).json({ error: "Enter a valid Breachers Tracker HTTPS profile link." });
  if (typeof req.body.trackerUrl === "string") account.trackerUrl = req.body.trackerUrl.trim();
  if (typeof req.body.email === "string") account.email = req.body.email.trim().toLowerCase();
  if (typeof req.body.avatar === "string" || req.body.avatar === null) account.avatar = req.body.avatar;
  if (typeof req.body.banner === "string" || req.body.banner === null) account.banner = req.body.banner;
  saveData();
  res.json({ account: publicAccount(key) });
});

app.post("/api/queue/join", (req, res) => {
  const key = requireAccount(req, res);
  if (!key) return;
  if (isBanned(key)) return res.status(403).json({ error: "This account is banned." });
  if (data.queue.some((entry) => entry.accountName === key)) return res.status(409).json({ error: "You are already in the queue." });
  if (data.queue.length >= 10) return res.status(409).json({ error: "The lobby is full." });
  data.queue.push({ id: `${Date.now()}-${Math.random().toString(16).slice(2)}`, accountName: key, name: data.accounts[key].name });
  rebuildMatch(); saveData();
  res.json({ queue: data.queue, match: data.match });
});

app.post("/api/queue/leave", (req, res) => {
  const key = requireAccount(req, res);
  if (!key) return;
  data.queue = data.queue.filter((entry) => entry.accountName !== key);
  rebuildMatch(); saveData();
  res.json({ queue: data.queue, match: data.match });
});

app.delete("/api/queue", (req, res) => {
  const key = requireAccount(req, res);
  if (!key) return;
  data.queue = data.queue.filter((entry) => entry.accountName !== key);
  rebuildMatch(); saveData();
  res.json({ queue: data.queue, match: data.match });
});

app.get("/api/tournaments", (req, res) => res.json({ tournaments: data.tournaments, entries: data.tournamentEntries }));

app.post("/api/tournaments/:id/register", (req, res) => {
  const key = requireAccount(req, res);
  if (!key) return;
  const id = req.params.id;
  const tournament = data.tournaments.find((item) => item.id === id);
  if (!data.tournaments.some((item) => item.id === id) && !["community-open", "mixed-showdown"].includes(id)) return res.status(404).json({ error: "Tournament not found." });
  const exists = data.tournamentEntries.some((entry) => entry.accountName === key && entry.tournamentId === id);
  if (exists) data.tournamentEntries = data.tournamentEntries.filter((entry) => !(entry.accountName === key && entry.tournamentId === id));
  else data.tournamentEntries.push({ accountName: key, tournamentId: id, registeredAt: new Date().toISOString() });
  saveData(); res.json({ entries: data.tournamentEntries, registered: !exists });
});

app.post("/api/admin/moderator", (req, res) => {
  const owner = requireStaff(req, res);
  if (!owner) return;
  if (roleOf(owner) !== "owner") return res.status(403).json({ error: "Only the owner can manage moderators." });
  const key = String(req.body.accountName || "").trim().toLowerCase();
  if (!data.accounts[key]) return res.status(404).json({ error: "Account not found." });
  if (key === "lab") return res.status(400).json({ error: "Cannot change the owner role." });
  data.accounts[key].role = req.body.enabled ? "moderator" : "";
  saveData(); res.json({ account: publicAccount(key) });
});

app.post("/api/admin/ban", (req, res) => {
  if (!requireStaff(req, res)) return;
  const key = String(req.body.accountName || "").trim().toLowerCase();
  if (!data.accounts[key]) return res.status(404).json({ error: "Account not found." });
  if (key === "lab") return res.status(400).json({ error: "Cannot ban the owner." });
  const reason = String(req.body.reason || "").trim();
  if (!isBanned(key)) data.bans.push({ accountName: key, reason, createdAt: new Date().toISOString() });
  data.queue = data.queue.filter((entry) => entry.accountName !== key);
  rebuildMatch(); saveData(); res.json({ bans: data.bans, queue: data.queue });
});

app.post("/api/admin/unban", (req, res) => {
  if (!requireStaff(req, res)) return;
  const key = String(req.body.accountName || "").trim().toLowerCase();
  data.bans = data.bans.filter((entry) => (typeof entry === "string" ? entry : entry.accountName).toLowerCase() !== key);
  saveData(); res.json({ bans: data.bans });
});

app.post("/api/admin/queue/remove", (req, res) => {
  if (!requireStaff(req, res)) return;
  data.queue = data.queue.filter((entry) => entry.id !== req.body.entryId);
  rebuildMatch(); saveData(); res.json({ queue: data.queue, match: data.match });
});

app.post("/api/admin/queue/clear", (req, res) => { if (!requireStaff(req, res)) return; data.queue = []; data.match = null; saveData(); res.json({ queue: [], match: null }); });

app.post("/api/admin/tournament", (req, res) => {
  if (!requireStaff(req, res)) return;
  const name = String(req.body.name || "").trim();
  if (!name) return res.status(400).json({ error: "Tournament name is required." });
  const tournament = { id: `event-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`, name, description: String(req.body.description || ""), format: String(req.body.format || "Open"), date: String(req.body.date || "TBA") , createdAt: new Date().toISOString() };
  data.tournaments.push(tournament); saveData(); res.json({ tournament });
});

app.delete("/api/admin/tournament/:id", (req, res) => { if (!requireStaff(req, res)) return; data.tournaments = data.tournaments.filter((item) => item.id !== req.params.id); data.tournamentEntries = data.tournamentEntries.filter((entry) => entry.tournamentId !== req.params.id); saveData(); res.json({ tournaments: data.tournaments }); });

app.use(express.static(ROOT, { extensions: ["html"] }));

app.listen(PORT, () => console.log(`Breachers Scrim ORG server listening on http://localhost:${PORT}`));
