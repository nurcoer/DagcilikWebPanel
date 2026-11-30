// Input checks and small helpers shared by the modules. The checks throw an Error whose message is
// shown to the admin (the routes answer 400 with it).
"use strict";
const crypto = require("crypto");

const ID_RE = /^[a-z0-9]{6,20}$/;
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const newId = () => crypto.randomBytes(5).toString("hex");

function str(v, max, field, required) {
  if (v == null || v === "") { if (required) throw new Error(`${field} zorunlu`); return ""; }
  if (typeof v !== "string") throw new Error(`${field} metin olmalı`);
  v = v.trim();
  if (required && !v) throw new Error(`${field} zorunlu`);
  if (v.length > max) throw new Error(`${field} en fazla ${max} karakter olabilir`);
  return v;
}
// { tr, en } text; only Turkish can be required
function langText(v, max, field, required) {
  v = v || {};
  const tr = str(v.tr, max, `${field} (TR)`, required);
  const en = str(v.en, max, `${field} (EN)`, false);
  return tr || en ? { tr, en } : null;
}
function date(v, field) {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v))) throw new Error(`${field} geçersiz`);
  return v;
}
function int(v, min, max, field) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${field} ${min}–${max} arası tam sayı olmalı`);
  return n;
}

// Today as "YYYY-MM-DD" in the server's time zone (activity dates are compared as text)
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const localToday = () => ymd(new Date());
function addDays(day, days) {
  const [y, m, d] = day.split("-").map(Number);
  return ymd(new Date(y, m - 1, d + days));
}

module.exports = { ID_RE, EMAIL_RE, newId, str, langText, date, int, localToday, addDays };
