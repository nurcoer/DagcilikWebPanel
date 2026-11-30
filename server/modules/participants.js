// Non-form participants (admin → Faaliyetler → Katılımcılar).
// The activity's "participants" number = how many people joined outside the form. Their names
// (optional) are kept privately here, one slot per person: data/manual-participants.json
//   { "<eventId>": [{ name?, phone?, phoneHash?, ref? }] }   ref = "board:<id>" etc. when picked from a list
// Like the form registrations, the phone has a keyed hash ("phoneHash", lib/secret.js): once the
// activity is over the phone is deleted and only the hash stays (purgeManual).
"use strict";
const path = require("path");
const { DATA_DIR } = require("../config");
const { send, readJson, query, httpError } = require("../lib/http");
const { ID_RE, localToday } = require("../lib/validate");
const { isEnc, decrypt, phoneHash } = require("../lib/secret");
const { readJsonFile, writeJsonFile } = require("../lib/storage");
const { readEvents, writeEvents } = require("./events");
const { syncRegistered } = require("./registrations-store");

const MANUAL_FILE = path.join(DATA_DIR, "manual-participants.json");
const HASH_RE = /^[a-f0-9]{64}$/;

function readRawManual() {
  const m = readJsonFile(MANUAL_FILE, {});
  return m && typeof m === "object" ? m : {};
}
const eachSlot = (m, fn) => Object.values(m).forEach((slots) => { if (Array.isArray(slots)) slots.forEach((s) => { if (s) fn(s); }); });

// Hash from the phone (or from "phoneEnc", the encrypted copy of the previous version, which is dropped)
function addHash(s) {
  let phone = s.phone;
  if (!phone && isEnc(s.phoneEnc)) { try { phone = decrypt(s.phoneEnc); } catch { /* other key */ } }
  delete s.phoneEnc;
  if (phone && phoneHash(phone)) s.phoneHash = phoneHash(phone);
}
function readManual() {
  const m = readRawManual();
  eachSlot(m, addHash);
  return m;
}
function writeManual(m) {
  eachSlot(m, addHash);
  writeJsonFile(MANUAL_FILE, m);
}

// After the activity date: phones deleted, hashes kept. Also brings older files up to date.
// Returns how many phones were deleted.
function purgeManual() {
  const today = localToday();
  const dates = new Map(readEvents().map((e) => [e.id, e.date]));
  let old = false;
  eachSlot(readRawManual(), (s) => { if ("phoneEnc" in s || (s.phone && !s.phoneHash)) old = true; });
  const m = readManual();
  let removed = 0;
  Object.keys(m).forEach((id) => {
    if (dates.has(id) && dates.get(id) >= today) return;
    eachSlot({ [id]: m[id] }, (s) => { if (s.phone) { delete s.phone; removed++; } });
  });
  if (old || removed) writeManual(m);
  return removed;
}

function saveManual(body) {
  const list = readEvents();
  const ev = typeof body.event === "string" && ID_RE.test(body.event) ? list.find((e) => e.id === body.event) : null;
  if (!ev) throw httpError(404, "Faaliyet bulunamadı");
  if (!Array.isArray(body.slots) || body.slots.length > 1000) throw httpError(400, "Geçersiz liste");
  const m = readManual();
  // the panel never sees the hashes: a slot keeps its hash by its position in the saved list ("hashOf")
  const before = Array.isArray(m[ev.id]) ? m[ev.id] : [];
  const slots = body.slots.map((x, i) => {
    const s = (v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
    const name = s(x && x.name), phone = s(x && x.phone);
    if (name.length > 80) throw httpError(400, `${i + 1}. satır: ad soyad en fazla 80 karakter`);
    if (phone && (!/^[0-9 ()+\-]{7,25}$/.test(phone))) throw httpError(400, `${i + 1}. satır: telefon geçersiz`);
    const out = {};
    if (name) out.name = name;
    if (phone) out.phone = phone;
    else {
      const old = Number.isInteger(x && x.hashOf) && before[x.hashOf];
      if (old && HASH_RE.test(old.phoneHash || "") && !old.phone) out.phoneHash = old.phoneHash;
    }
    if (x && typeof x.ref === "string" && /^(board|audit|technical):[a-z0-9]{6,20}$/.test(x.ref) && name) out.ref = x.ref;
    return out;
  });
  syncRegistered(list);
  if (ev.capacity && slots.length + (ev.registered || 0) > ev.capacity && body.force !== true) throw httpError(409, "full");
  ev.participants = slots.length; // the count always matches the rows
  writeEvents(list, true);
  if (slots.some((x) => x.name || x.phone || x.phoneHash)) m[ev.id] = slots; else delete m[ev.id];
  writeManual(m);
  purgeManual(); // a past activity: the phone is not kept
  return { slots: forPanel(readManual()[ev.id]), events: readEvents() };
}

// What the panel gets: no hashes; a slot whose phone was deleted carries its position ("hashOf") so
// saving the list again keeps the hash
const forPanel = (slots) => (slots || []).map((s, i) => {
  const { phoneHash: h, ...x } = s;
  if (h && !s.phone) { x.hashOf = i; x.phoneRemoved = true; }
  return x;
});

async function routes(req, res, pathname) {
  if (pathname !== "/api/manual") return null;
  if (req.method === "GET") {
    const id = query(req).get("e") || "";
    return send(res, 200, { slots: ID_RE.test(id) ? forPanel(readManual()[id]) : [] });
  }
  if (req.method === "PUT") return send(res, 200, saveManual(await readJson(req, 256 * 1024)));
  return null;
}

module.exports = { purgeManual, routes };
