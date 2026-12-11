"use strict";

const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "data.json");
const SESSION_FILE = path.join(__dirname, "sessions.json");
const PUBLIC_DIR = __dirname;

function defaultData() {
  return { accounts: {}, queue: [], match: null, tournaments: [], tournamentEntries: [], bans: [], leaderboard: [] };
}

function readData() {
  try {
    const data = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    return { ...defaultData(), ...data };
  } catch (_) {
    return defaultData();
  }
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
  clients.forEach((response) => {
    response.write(`data: ${JSON.stringify({ type: "state" })}\n\n`);
  });
}

const clients = new Set();
let data = readData();

app.use(express.json({ limit: "5mb" }));

class FileSessionStore extends session.Store {
  readSessions() {
    try { return JSON.parse(fs.readFileSync(SESSION_FILE, "utf8")) || {}; } catch (_) { return {}; }
  }
  writeSessions(sessions) {
    fs.writeFileSync(SESSION_FILE, JSON.stringify(sessions, null, 2));
  }
  get(sid, callback) {
    const sessions = this.readSessions();
    const saved = sessions[sid];
    if (!saved || (saved.expires && saved.expires < Date.now())) {
      delete sessions[sid];
      this.writeSessions(sessions);
      return callback(null, null);
    }
    callback(null, saved.data);
  }
  set(sid, sessionData, callback) {
    const sessions = this.readSessions();
    sessions[sid] = { expires: Date.now() + (1000 * 60 * 60 * 24 * 30), data: sessionData };
    this.writeSessions(sessions);
    callback?.(null);
  }
  destroy(sid, callback) {
    const sessions = this.readSessions();
    delete sessions[sid];
    this.writeSessions(sessions);
    callback?.(null);
  }
  touch(sid, sessionData, callback) {
    const sessions = this.readSessions();
    if (sessions[sid]) {
      sessions[sid].expires = Date.now() + (1000 * 60 * 60 * 24 * 30);
      sessions[sid].data = sessionData;
      this.writeSessions(sessions);
    }
    callback?.(null);
  }
}

app.use(session({
  secret: process.env.SESSION_SECRET || "breachers-scrim-local-development-secret",
  resave: false,
  saveUninitialized: false,
  rolling: true,
  store: new FileSessionStore(),
  cookie: { httpOnly: true, sameSite: "lax", maxAge: 1000 * 60 * 60 * 24 * 30 }
}));

function publicAccount(accountName) {
  const account = data.accounts[accountName];
  if (!account) return null;
  const { passwordHash, ...publicData } = account;
  return publicData;
}

function publicAccounts() {
  return Object.fromEntries(Object.entries(data.accounts).map(([key, account]) => [key, publicAccount(key)]));
}

app.get("/api/me", (req, res) => {
  const key = req.session.accountName || null;
  res.json({ accountName: key, account: key ? publicAccount(key) : null });
});

app.get("/api/state", (req, res) => {
  const key = req.session.accountName || null;
  res.json({
    accountName: key,
    account: key ? publicAccount(key) : null,
    accounts: publicAccounts(),
    queue: data.queue,
    match: data.match,
    tournaments: data.tournaments,
    tournamentEntries: data.tournamentEntries,
    bans: data.bans,
    leaderboard: data.leaderboard
  });
});

app.get("/api/events", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  res.write("data: {\"type\":\"connected\"}\n\n");
  clients.add(res);
  req.on("close", () => clients.delete(res));
});

app.post("/api/auth/register", async (req, res) => {
  const name = String(req.body.name || "").trim();
  const password = String(req.body.password || "");
  const trackerUrl = String(req.body.trackerUrl || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const key = name.toLowerCase();

  if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) return res.status(400).json({ error: "Use 3–20 letters, numbers, or underscores." });
  if (password.length < 10) return res.status(400).json({ error: "Choose a password with at least 10 characters." });
  try {
    const url = new URL(trackerUrl);
    if (url.protocol !== "https:" || !["breacherstracker.com", "www.breacherstracker.com"].includes(url.hostname) || url.pathname.split("/").filter(Boolean).length === 0) throw new Error();
  } catch (_) { return res.status(400).json({ error: "Enter a valid Breachers Tracker HTTPS profile link." }); }
  if (data.accounts[key]) return res.status(409).json({ error: "That account name is already registered." });

  const passwordHash = await bcrypt.hash(password, 12);
  data.accounts[key] = { name, trackerUrl, email, passwordHash, role: key === "lab" ? "owner" : "", avatar: null, banner: null };
  writeData(data);
  req.session.accountName = key;
  res.json({ accountName: key, account: publicAccount(key) });
});

app.post("/api/auth/login", async (req, res) => {
  const key = String(req.body.name || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const account = data.accounts[key];
  if (!account) return res.status(404).json({ error: "No account with that name exists." });
  if (!account.passwordHash) return res.status(400).json({ error: "This account must be registered again on the server." });
  const valid = await bcrypt.compare(password, account.passwordHash);
  if (!valid) return res.status(401).json({ error: "That password doesn’t match this account." });
  req.session.accountName = key;
  res.json({ accountName: key, account: publicAccount(key) });
});

app.post("/api/auth/logout", (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.post("/api/profile", (req, res) => {
  const key = req.session.accountName;
  if (!key || !data.accounts[key]) return res.status(401).json({ error: "Sign in first." });
  const account = data.accounts[key];
  if (typeof req.body.trackerUrl === "string") {
    try {
      const url = new URL(req.body.trackerUrl);
      if (url.protocol !== "https:" || !["breacherstracker.com", "www.breacherstracker.com"].includes(url.hostname)) throw new Error();
      account.trackerUrl = req.body.trackerUrl;
    } catch (_) { return res.status(400).json({ error: "Enter a valid Breachers Tracker URL." }); }
  }
  if (typeof req.body.email === "string") account.email = req.body.email.trim().toLowerCase();
  if (typeof req.body.avatar === "string") account.avatar = req.body.avatar;
  if (Object.prototype.hasOwnProperty.call(req.body, "avatar") && req.body.avatar === null) account.avatar = null;
  if (typeof req.body.banner === "string") account.banner = req.body.banner;
  if (Object.prototype.hasOwnProperty.call(req.body, "banner") && req.body.banner === null) account.banner = null;
  writeData(data);
  res.json({ account: publicAccount(key) });
});

app.get("/api/accounts", (req, res) => res.json({ accounts: publicAccounts() }));

app.post("/api/queue/join", (req, res) => {
  const key = req.session.accountName;
  if (!key || !data.accounts[key]) return res.status(401).json({ error: "Sign in before joining the queue." });
  if (data.queue.some((entry) => entry.accountName === key)) return res.status(409).json({ error: "You’re already in the queue." });
  if (data.queue.length >= 10) return res.status(409).json({ error: "This lobby is full." });
  if (data.bans.includes(key)) return res.status(403).json({ error: "This account is banned." });
  data.queue.push({ id: `${Date.now()}-${Math.random().toString(16).slice(2)}`, accountName: key, name: data.accounts[key].name });
  writeData(data);
  res.json({ queue: data.queue });
});

app.post("/api/queue/leave", (req, res) => {
  const key = req.session.accountName;
  if (!key) return res.status(401).json({ error: "Sign in first." });

  const before = data.queue.length;
  data.queue = data.queue.filter((entry) => String(entry.accountName || "").toLowerCase() !== String(key).toLowerCase());
  if (before !== data.queue.length && data.queue.length < 2) data.match = null;
  writeData(data);
  res.json({ queue: data.queue, match: data.match });
});

app.delete("/api/queue", (req, res) => {
  const key = req.session.accountName;
  if (!key) return res.status(401).json({ error: "Sign in first." });
  data.queue = data.queue.filter((entry) => String(entry.accountName || "").toLowerCase() !== String(key).toLowerCase());
  if (data.queue.length < 2) data.match = null;
  writeData(data);
  res.json({ queue: data.queue, match: data.match });
});

app.use(express.static(PUBLIC_DIR, { extensions: ["html"] }));

app.listen(PORT, () => console.log(`Breachers Scrim ORG running at http://localhost:${PORT}`));
