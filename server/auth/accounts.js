// Admin accounts: data/admin.json { users: [{ user, salt, hash, email?, ref?, name?, created, createdBy }] }
// Accounts are added only from the admin panel (Yöneticiler). While there is none, admin/admin signs in
// once to add the first account (auth/sessions.js).
"use strict";
const path = require("path");
const crypto = require("crypto");
const { DATA_DIR } = require("../config");
const { httpError } = require("../lib/http");
const { EMAIL_RE } = require("../lib/validate");
const { readJsonFile, writeJsonFile } = require("../lib/storage");

const ADMIN_FILE = path.join(DATA_DIR, "admin.json");
const USER_RE = /^[a-zA-Z0-9._-]{3,32}$/;

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function readAdmins() {
  const d = readJsonFile(ADMIN_FILE, null);
  if (d && Array.isArray(d.users)) return d.users.filter((u) => u && u.user && u.salt && u.hash);
  return d && d.user && d.salt && d.hash ? [{ user: d.user, salt: d.salt, hash: d.hash }] : []; // older single-account file
}
function writeAdmins(users) {
  writeJsonFile(ADMIN_FILE, { users }, 2, { mode: 0o600 });
}
const findAdmin = (users, name) => users.find((u) => u.user.toLowerCase() === String(name).toLowerCase());

function checkPassword(account, password) {
  // a dummy hash for unknown users keeps the timing the same
  const salt = account ? account.salt : "0".repeat(32);
  const given = Buffer.from(hashPassword(password, salt), "hex");
  const expected = account ? Buffer.from(account.hash, "hex") : Buffer.alloc(64);
  return crypto.timingSafeEqual(given, expected) && !!account;
}
function newPasswordFields(password) {
  if (typeof password !== "string" || password.length < 8) throw httpError(400, "Şifre en az 8 karakter olmalı.");
  if (password.length > 200) throw httpError(400, "Şifre en fazla 200 karakter olabilir.");
  const salt = crypto.randomBytes(16).toString("hex");
  return { salt, hash: hashPassword(password, salt) };
}
function validUser(name) {
  const user = typeof name === "string" ? name.trim() : "";
  if (!USER_RE.test(user)) throw httpError(400, "Kullanıcı adı 3–32 karakter olmalı; harf, rakam, nokta, alt çizgi ve tire kullanılabilir.");
  return user;
}
function validEmail(v) {
  const email = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email) || email.length > 120) throw httpError(400, "Geçerli bir e-posta adresi yazın (giriş kodu bu adrese gönderilir).");
  return email;
}
// What the panel gets about an account (never the password hash)
const publicAdmin = (u) => ({ user: u.user, email: u.email || "", created: u.created || null, createdBy: u.createdBy || null, ref: u.ref || null, name: u.name || null });
// "a*****@example.com", shown on the login code step
const maskEmail = (e) => e.replace(/^(.)(.*)(@.*)$/, (m, a, b, c) => a + "*".repeat(Math.min(b.length, 6)) + c);

module.exports = { readAdmins, writeAdmins, findAdmin, checkPassword, newPasswordFields, validUser, validEmail, publicAdmin, maskEmail };
