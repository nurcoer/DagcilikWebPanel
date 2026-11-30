// Panel sessions (in memory, cookie "sid") and the first-start admin/admin session.
"use strict";
const crypto = require("crypto");
const { SECURE_COOKIE, SESSION_MS } = require("../config");
const { readAdmins } = require("./accounts");

const sessions = new Map(); // token -> { user, setup?, expires }

// First start: while there is no account at all, "admin" / "admin" signs in. That session can only add
// the first real admin (Yöneticiler); as soon as an account exists, admin/admin stops working and its
// sessions end, so from then on only the added management team can sign in.
const DEFAULT_USER = "admin", DEFAULT_PASS = "admin";
const isDefaultLogin = (user, password) =>
  user.length === DEFAULT_USER.length && password.length === DEFAULT_PASS.length &&
  crypto.timingSafeEqual(Buffer.from(user.toLowerCase()), Buffer.from(DEFAULT_USER)) &&
  crypto.timingSafeEqual(Buffer.from(password), Buffer.from(DEFAULT_PASS));
// API paths the default admin/admin session may use
const SETUP_PATHS = new Set(["/api/me", "/api/admins", "/api/admins/add", "/api/logout"]);

function getSession(req) {
  const m = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || "");
  if (!m) return null;
  const s = sessions.get(m[1]);
  if (!s || s.expires < Date.now()) { sessions.delete(m[1]); return null; }
  if (s.setup && readAdmins().length) { sessions.delete(m[1]); return null; } // admin/admin is gone
  s.expires = Date.now() + SESSION_MS; // sliding expiry
  return { token: m[1], ...s };
}

function cookie(value, maxAgeSec) {
  return `sid=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSec}${SECURE_COOKIE ? "; Secure" : ""}`;
}
// Signs the user in: returns the Set-Cookie header for the reply
function startSession(user, extra = {}) {
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, { user, ...extra, expires: Date.now() + SESSION_MS });
  return { "Set-Cookie": cookie(token, SESSION_MS / 1000) };
}
const endSessionHeader = () => ({ "Set-Cookie": cookie("", 0) });

const sameUser = (s, name) => s.user.toLowerCase() === name.toLowerCase();
function renameSessions(from, to) {
  sessions.forEach((s) => { if (sameUser(s, from)) s.user = to; });
}
// Signs out every session of the account (except the token `keep`, e.g. the admin's own)
function dropUserSessions(name, keep = null) {
  sessions.forEach((s, t) => { if (sameUser(s, name) && t !== keep) sessions.delete(t); });
}

function pruneSessions() {
  const now = Date.now();
  sessions.forEach((s, k) => { if (s.expires < now) sessions.delete(k); });
}

module.exports = {
  sessions, DEFAULT_USER, isDefaultLogin, SETUP_PATHS,
  getSession, startSession, endSessionHeader, renameSessions, dropUserSessions, pruneSessions
};
