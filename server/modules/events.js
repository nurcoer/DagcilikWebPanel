// Activities (admin panel → Faaliyetler).
// Published activities go to js/events-data.js (public). Unpublished ones (new activities until the
// admin publishes them, or old ones taken off the site) are kept privately in data/events-unpublished.json,
// so they appear nowhere on the site: no card, no registration form, no gallery album.
"use strict";
const fs = require("fs");
const path = require("path");
const { ROOT, DATA_DIR } = require("../config");
const { send, readJson } = require("../lib/http");
const { ID_RE, newId, str, langText, date, int } = require("../lib/validate");
const { readJsonFile, writeJsonFile, writeFileAtomic, readScriptValue, writeDataFile } = require("../lib/storage");
const { syncRegistered } = require("./registrations-store");

const EVENTS_FILE = path.join(ROOT, "js", "events-data.js");
const UNPUBLISHED_FILE = path.join(DATA_DIR, "events-unpublished.json");

// "tr-*" are trainings (Eğitim menu)
const CATEGORIES = ["mountaineering", "rock", "hiking", "outdoor", "tr-mountaineering", "tr-rock", "tr-ice", "tr-trad"];
const DIFFICULTIES = ["easy", "moderate", "hard"];
const ACCESS = ["public", "members"];
const ASK = ["off", "optional", "required"]; // registration form fields: not asked / optional / required

// ---------- Validation of one activity sent by the panel ----------
function cleanEvent(e, i) {
  if (!e || typeof e !== "object") throw new Error("Geçersiz kayıt");
  const where = (msg) => `${i + 1}. faaliyet: ${msg}`;
  try {
    if (!CATEGORIES.includes(e.category)) throw new Error("kategori geçersiz");
    if (!DIFFICULTIES.includes(e.difficulty)) throw new Error("zorluk geçersiz");
    if (!ACCESS.includes(e.access)) throw new Error("katılım türü geçersiz");
    const image = str(e.image, 200, "Fotoğraf", true);
    if (!/^img\/[\w\-./]+\.(jpe?g|png|webp|gif|svg)$/i.test(image) || image.includes("..")) throw new Error("fotoğraf yolu geçersiz");

    // Older entries only have contact/phone
    const given = Array.isArray(e.contacts) && e.contacts.length ? e.contacts
      : e.contact || e.phone ? [{ name: e.contact, phone: e.phone }] : [];
    const contacts = given.slice(0, 20).map((c, k) => {
      const name = str(c && c.name, 80, `${k + 1}. kişi adı`, true);
      const phone = str(c && c.phone, 25, `${k + 1}. kişi telefonu`, true);
      if (!/^[0-9 ()+\-]{7,25}$/.test(phone) || !/\d{7}/.test(phone.replace(/\D/g, ""))) throw new Error(`${k + 1}. kişi telefonu geçersiz`);
      return { name, phone };
    });
    if (!contacts.length) throw new Error("en az bir iletişim kişisi gerekli");

    const out = {
      id: typeof e.id === "string" && ID_RE.test(e.id) ? e.id : newId(), // the gallery is linked to this
      category: e.category,
      date: date(e.date, "Tarih"),
      deadline: date(e.deadline, "Son katılım tarihi"),
      image,
      title: langText(e.title, 200, "Başlık", true),
      info: langText(e.info, 600, "Kısa bilgi", true),
      contact: contacts[0].name,
      phone: contacts[0].phone,
      difficulty: e.difficulty,
      access: e.access,
      participants: int(e.participants ?? 0, 0, 100000, "Katılımcı sayısı"),
      published: e.published === true // new activities stay off the site until the admin publishes them
    };
    if (e.capacity !== undefined && e.capacity !== null && e.capacity !== "") out.capacity = int(e.capacity, 1, 100000, "Kontenjan");
    const lead = langText(e.lead, 300, "Giriş cümlesi", false);
    if (lead) out.lead = lead;
    if (e.details) {
      const paras = (arr, l) => (Array.isArray(arr) ? arr : []).slice(0, 50).map((p, k) => str(p, 3000, `Detay ${l} ${k + 1}. paragraf`, false)).filter(Boolean);
      const tr = paras(e.details.tr, "TR"), en = paras(e.details.en, "EN");
      if (tr.length || en.length) out.details = { tr, en };
    }
    const note = langText(e.deadlineNote, 50, "Son katılım notu", false);
    if (note) out.deadlineNote = note;
    out.contacts = contacts;
    if (e.whatsapp === true) out.whatsapp = true;
    // Registration form (kayit.html): open/closed, which optional fields are asked, pickup stops
    const f = e.form && typeof e.form === "object" ? e.form : {};
    const stops = (Array.isArray(f.stops) ? f.stops : []).slice(0, 30).map((st, k) => {
      const name = str(st && st.name, 100, `${k + 1}. durak adı`, true);
      const time = str(st && st.time, 5, `${k + 1}. durak saati`, false);
      if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error(`${k + 1}. durak saati SS:DD biçiminde olmalı`);
      return time ? { name, time } : { name };
    });
    if (new Set(stops.map((x) => x.name)).size !== stops.length) throw new Error("aynı isimde iki durak olamaz");
    out.form = {
      open: f.open !== false,
      tc: ASK.includes(f.tc) ? f.tc : "off",
      license: ASK.includes(f.license) ? f.license : "optional",
      stops
    };
    return out;
  } catch (err) {
    throw new Error(where(err.message));
  }
}

// ---------- Reading / writing ----------
// All activities (published + unpublished), each with "published": true/false
function readEvents() {
  let pub = [];
  if (fs.existsSync(EVENTS_FILE)) {
    const list = readScriptValue(EVENTS_FILE, "events");
    if (Array.isArray(list)) pub = list;
  }
  const l = readJsonFile(UNPUBLISHED_FILE, []);
  const hidden = Array.isArray(l) ? l : [];
  return pub.map((e) => ({ ...e, published: true })).concat(hidden.map((e) => ({ ...e, published: false })));
}
function findEvent(id) {
  return typeof id === "string" && ID_RE.test(id) ? readEvents().find((e) => e.id === id) : null;
}
// Public endpoints (registration form, participants' photo upload) only know published activities
function findPublicEvent(id) {
  const e = findEvent(id);
  return e && e.published ? e : null;
}

// backup: false for registrations (no backup per sign-up, only the remaining places change)
function writeEvents(list, backup = true) {
  syncRegistered(list);
  const pub = [], hidden = [];
  list.forEach((e) => {
    const { published, ...rest } = e;
    (published === false ? hidden : pub).push(rest);
  });
  writeJsonFile(UNPUBLISHED_FILE, hidden);
  const src = "// Yayındaki faaliyetler. admin.html (node server.js) bu dosyayı yeniden yazar; elle düzenlenebilir.\n" +
    "// Yayında olmayanlar data/events-unpublished.json dosyasındadır. Alanların açıklaması: js/pages/events.js başı.\n" +
    "const events = " + JSON.stringify(pub, null, 2) + ";\n";
  if (backup) return writeDataFile(EVENTS_FILE, src);
  writeFileAtomic(EVENTS_FILE, src);
}
// Rewrites the public file after registrations changed (remaining places)
const refreshEvents = () => writeEvents(readEvents(), false);

// ---------- Routes (admin) ----------
async function routes(req, res, pathname) {
  if (pathname === "/api/events" && req.method === "GET") return send(res, 200, { events: readEvents() });
  if (pathname === "/api/events" && req.method === "PUT") {
    const body = await readJson(req, 2 * 1024 * 1024);
    if (!Array.isArray(body) || body.length > 1000) return send(res, 400, { error: "Liste bekleniyor" });
    let list;
    // a list without "published" (panel opened before this feature) keeps each activity's current state
    const was = new Map(readEvents().map((e) => [e.id, e.published]));
    body.forEach((e) => {
      if (e && typeof e === "object" && typeof e.published !== "boolean") e.published = was.get(e.id) === true;
    });
    try { list = body.map(cleanEvent); } catch (err) { return send(res, 400, { error: err.message }); }
    writeEvents(list);
    // a date moved into the past or an activity deleted: its participants' T.C. / phone / e-mail go now
    // (lazy require: registrations.js needs this module)
    try { require("./registrations").purgePastPersonalData(); } catch (err) { console.error("Kişisel veri temizliği başarısız:", err.message); }
    return send(res, 200, { ok: true, events: readEvents() });
  }
  return null;
}

module.exports = { ASK, readEvents, findEvent, findPublicEvent, writeEvents, refreshEvents, routes };
