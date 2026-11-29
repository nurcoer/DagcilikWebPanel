// Site server + admin API. No dependencies (Node 18+).
//
//   node server.js --set-password <kullanici> <sifre>   create/change the admin account
//   node server.js --set-mail <host> <port> <user> <pass> [from]   SMTP for contact form e-mails
//   node server.js                                      start: http://localhost:8080
//
// Env: PORT (8080), HOST (default: this computer only; "0.0.0.0" to serve on the network),
//      DATA_DIR (account + backups, default ./data),
//      SECURE_COOKIE=1 when the site is served over HTTPS,
//      PUBLIC_URL (e.g. https://manisadagcilik.org): address used in the gallery QR links.
//
// The admin panel (admin.html) saves activities to js/events-data.js and the other
// sections (js/content-schema.js) to js/content-data.js, so the public pages stay
// plain static files that work on any host.
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const vm = require("vm");
const os = require("os");

const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data");
const ADMIN_FILE = path.join(DATA_DIR, "admin.json");
const BACKUP_DIR = path.join(DATA_DIR, "backups");
const EVENTS_FILE = path.join(ROOT, "js", "events-data.js");
const PORT = Number(process.env.PORT) || 8080;
const SECURE_COOKIE = process.env.SECURE_COOKIE === "1";
const SESSION_MS = 8 * 60 * 60 * 1000;

// ---------- Password ----------
function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

if (process.argv[2] === "--set-mail") {
  const [host, port, user, pass, from] = process.argv.slice(3);
  if (!host || !port || !user || !pass) {
    console.error("Kullanım: node server.js --set-mail <smtp-sunucusu> <port> <kullanici> <sifre> [gonderen-adres]");
    console.error("Örnek (Gmail, uygulama şifresiyle): node server.js --set-mail smtp.gmail.com 465 kulup@gmail.com abcdefghijklmnop");
    process.exit(1);
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(path.join(DATA_DIR, "mail.json"), JSON.stringify({ host, port: Number(port), user, pass, from: from || user }, null, 2));
  console.log(`E-posta ayarı kaydedildi: ${user} (${host}:${port}). Yönetim paneli → Mesajlar → "Deneme e-postası gönder" ile kontrol edin.`);
  process.exit(0);
}

if (process.argv[2] === "--set-password") {
  const [user, password] = process.argv.slice(3);
  if (!user || !password || password.length < 8) {
    console.error("Kullanım: node server.js --set-password <kullanici> <sifre>  (şifre en az 8 karakter)");
    process.exit(1);
  }
  const salt = crypto.randomBytes(16).toString("hex");
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(ADMIN_FILE, JSON.stringify({ user, salt, hash: hashPassword(password, salt) }, null, 2));
  console.log(`Yönetici hesabı kaydedildi: ${user}`);
  process.exit(0);
}

function readAdmin() {
  try { return JSON.parse(fs.readFileSync(ADMIN_FILE, "utf8")); } catch { return null; }
}

// ---------- Sessions & login throttling ----------
const sessions = new Map(); // token -> { user, expires }
const failures = new Map(); // ip -> { count, until }

function getSession(req) {
  const m = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || "");
  if (!m) return null;
  const s = sessions.get(m[1]);
  if (!s || s.expires < Date.now()) { sessions.delete(m[1]); return null; }
  s.expires = Date.now() + SESSION_MS; // sliding expiry
  return { token: m[1], ...s };
}

function cookie(value, maxAgeSec) {
  return `sid=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSec}${SECURE_COOKIE ? "; Secure" : ""}`;
}

// ---------- Helpers ----------
function send(res, status, body, headers = {}) {
  const isJson = typeof body !== "string" && !Buffer.isBuffer(body);
  res.writeHead(status, {
    "Content-Type": isJson ? "application/json; charset=utf-8" : "text/plain; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
    ...headers
  });
  res.end(isJson ? JSON.stringify(body) : body);
}

function readJson(req, limit) {
  return new Promise((resolve, reject) => {
    if (!/^application\/json\b/.test(req.headers["content-type"] || "")) return reject(Object.assign(new Error("JSON bekleniyor"), { status: 415 }));
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error("İstek çok büyük"), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
      catch { reject(Object.assign(new Error("Geçersiz JSON"), { status: 400 })); }
    });
    req.on("error", reject);
  });
}

// Defense in depth against cross-site requests (the cookie is already SameSite=Strict)
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

// ---------- Activity validation ----------
// "tr-*" are trainings (Eğitim menu)
const CATEGORIES = ["mountaineering", "rock", "hiking", "outdoor", "tr-mountaineering", "tr-rock", "tr-ice", "tr-trad"];
const ID_RE = /^[a-z0-9]{6,20}$/;
const newId = () => crypto.randomBytes(5).toString("hex");
const DIFFICULTIES = ["easy", "moderate", "hard"];
const ACCESS = ["public", "members"];

function str(v, max, field, required) {
  if (v == null || v === "") { if (required) throw new Error(`${field} zorunlu`); return ""; }
  if (typeof v !== "string") throw new Error(`${field} metin olmalı`);
  v = v.trim();
  if (required && !v) throw new Error(`${field} zorunlu`);
  if (v.length > max) throw new Error(`${field} en fazla ${max} karakter olabilir`);
  return v;
}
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
      participants: int(e.participants ?? 0, 0, 100000, "Katılımcı sayısı")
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
      tc: ["off", "optional", "required"].includes(f.tc) ? f.tc : "off",
      license: ["off", "optional", "required"].includes(f.license) ? f.license : "optional",
      stops
    };
    return out;
  } catch (err) {
    throw new Error(where(err.message));
  }
}

// Back up the current file (last 30 per file), then replace it atomically
function writeDataFile(file, src) {
  const name = path.basename(file, ".js");
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  if (fs.existsSync(file)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    fs.copyFileSync(file, path.join(BACKUP_DIR, `${name}-${stamp}.js`));
    fs.readdirSync(BACKUP_DIR).filter((f) => f.startsWith(name + "-")).sort().slice(0, -30)
      .forEach((f) => fs.unlinkSync(path.join(BACKUP_DIR, f)));
  }
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, src);
  fs.renameSync(tmp, file);
}

function writeEvents(list, backup = true) {
  syncRegistered(list);
  const src = "// Faaliyet verileri. admin.html (node server.js) bu dosyayı yeniden yazar; elle düzenlenebilir.\n" +
    "// Alanların açıklaması: js/events.js başı.\n" +
    "const events = " + JSON.stringify(list, null, 2) + ";\n";
  if (backup) return writeDataFile(EVENTS_FILE, src);
  const tmp = EVENTS_FILE + ".tmp"; // registrations: no backup per sign-up
  fs.writeFileSync(tmp, src);
  fs.renameSync(tmp, EVENTS_FILE);
}

// ---------- Site content (board, news, blog, corporate pages…) ----------
const { CONTENT_SCHEMA } = require("./js/content-schema.js");
const CONTENT_FILE = path.join(ROOT, "js", "content-data.js");

function readContent() {
  const out = {};
  if (fs.existsSync(CONTENT_FILE)) {
    const data = vm.runInNewContext(fs.readFileSync(CONTENT_FILE, "utf8") + "\n;siteContent", {}, { timeout: 1000 });
    Object.keys(CONTENT_SCHEMA).forEach((k) => { out[k] = Array.isArray(data && data[k]) ? data[k] : []; });
  } else {
    Object.keys(CONTENT_SCHEMA).forEach((k) => { out[k] = []; });
  }
  return out;
}

function cleanField(f, v) {
  const label = f.label;
  switch (f.type) {
    case "text": return str(v, f.max || 300, label, f.required);
    case "i18n": return langText(v, f.max || 300, label, f.required);
    case "i18nlong": {
      const paras = (arr, l) => (Array.isArray(arr) ? arr : []).slice(0, 300)
        .map((p, k) => str(p, 5000, `${label} ${l} ${k + 1}. paragraf`, false)).filter(Boolean);
      const tr = paras(v && v.tr, "TR"), en = paras(v && v.en, "EN");
      if (f.required && !tr.length) throw new Error(`${label} (TR) zorunlu`);
      return tr.length || en.length ? { tr, en } : null;
    }
    case "date": return v || f.required ? date(v, label) : "";
    case "image": {
      const s = str(v, 200, label, f.required);
      if (s && (!/^img\/[\w\-./]+\.(jpe?g|png|webp|gif|svg)$/i.test(s) || s.includes(".."))) throw new Error(`${label} yolu geçersiz`);
      return s;
    }
    case "url": {
      const s = str(v, 500, label, f.required);
      if (s && !/^https?:\/\/[^\s"<>]+$/i.test(s)) throw new Error(`${label} http:// veya https:// ile başlamalı`);
      return s;
    }
    case "email": {
      const s = str(v, 120, label, f.required);
      if (s && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(s)) throw new Error(`${label} geçersiz`);
      return s;
    }
    case "phone": {
      const s = str(v, 25, label, f.required);
      if (s && !/^[0-9 ()+\-]{7,25}$/.test(s)) throw new Error(`${label} geçersiz`);
      return s;
    }
    case "int":
      if (v === undefined || v === null || v === "") { if (f.required) throw new Error(`${label} zorunlu`); return null; }
      return int(v, f.min ?? 0, f.max ?? 1e9, label);
    case "select":
      if (!v && !f.required) return "";
      if (!Object.prototype.hasOwnProperty.call(f.options, v)) throw new Error(`${label} geçersiz`);
      return v;
    default: throw new Error(`Bilinmeyen alan türü: ${f.type}`);
  }
}

function cleanItem(section, item, i) {
  if (!item || typeof item !== "object") throw new Error(`${i + 1}. kayıt geçersiz`);
  try {
    const out = { id: typeof item.id === "string" && ID_RE.test(item.id) ? item.id : newId() };
    section.fields.forEach((f) => {
      const v = cleanField(f, item[f.key]);
      if (v !== "" && v !== null) out[f.key] = v;
    });
    const msg = section.check ? section.check(out) : "";
    if (msg) throw new Error(msg);
    return out;
  } catch (err) {
    throw new Error(`${i + 1}. kayıt: ${err.message}`);
  }
}

function writeContent(key, list) {
  const all = readContent();
  all[key] = list;
  writeDataFile(CONTENT_FILE,
    "// Site içerikleri (yönetim paneli bölümleri). admin.html (node server.js) bu dosyayı yeniden yazar.\n" +
    "// Alanların açıklaması: js/content-schema.js\n" +
    "const siteContent = " + JSON.stringify(all, null, 2) + ";\n");
}

// ---------- Image upload ----------
const IMAGE_TYPES = {
  jpg: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  png: (b) => b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  webp: (b) => b.slice(0, 4).toString() === "RIFF" && b.slice(8, 12).toString() === "WEBP",
  gif: (b) => b.slice(0, 4).toString() === "GIF8"
};

function saveUpload(body) {
  const name = typeof body.name === "string" ? body.name : "";
  let ext = (name.split(".").pop() || "").toLowerCase();
  if (ext === "jpeg") ext = "jpg";
  if (!IMAGE_TYPES[ext]) throw Object.assign(new Error("Sadece JPG, PNG, WEBP veya GIF yüklenebilir"), { status: 400 });
  const buf = Buffer.from(typeof body.data === "string" ? body.data : "", "base64");
  if (!buf.length || buf.length > 6 * 1024 * 1024) throw Object.assign(new Error("Dosya boş veya 6 MB'tan büyük"), { status: 400 });
  if (!IMAGE_TYPES[ext](buf)) throw Object.assign(new Error("Dosya içeriği bir resim değil"), { status: 400 });
  const tr = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };
  const base = name.replace(/\.[^.]*$/, "").toLowerCase().replace(/[çğıöşü]/g, (c) => tr[c])
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "faaliyet";
  const file = `${base}-${Date.now().toString(36)}.${ext}`;
  // Activity photos → img/faaliyetler, other content → img/icerik
  const folder = body.folder === "icerik" ? "icerik" : "faaliyetler";
  const dir = path.join(ROOT, "img", folder);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, file), buf);
  return `img/${folder}/${file}`;
}

// ---------- Gallery (photos per activity, uploaded by participants via QR link) ----------
// Public list (approved only): js/gallery-data.js   { "<eventId>": [{ id, src, thumb, by?, at, admin? }] }
// Private upload links: data/gallery-links.json      { "<eventId>": { token, open, created } }
// Waiting for approval: data/gallery-pending.json    { "<eventId>": [{ id, by?, at }] }
const GALLERY_FILE = path.join(ROOT, "js", "gallery-data.js");
const LINKS_FILE = path.join(DATA_DIR, "gallery-links.json");
const PUBLIC_URL = (process.env.PUBLIC_URL || "").replace(/\/+$/, "");
const MAX_PHOTOS_PER_EVENT = 3000;
const uploadsByIp = new Map(); // ip -> { count, until }

function readEvents() {
  if (!fs.existsSync(EVENTS_FILE)) return [];
  const list = vm.runInNewContext(fs.readFileSync(EVENTS_FILE, "utf8") + "\n;events", {}, { timeout: 1000 });
  return Array.isArray(list) ? list : [];
}
function findEvent(id) {
  return typeof id === "string" && ID_RE.test(id) ? readEvents().find((e) => e.id === id) : null;
}
function readGallery() {
  if (!fs.existsSync(GALLERY_FILE)) return {};
  const g = vm.runInNewContext(fs.readFileSync(GALLERY_FILE, "utf8") + "\n;gallery", {}, { timeout: 1000 });
  return g && typeof g === "object" ? g : {};
}
function writeGallery(g, backup) {
  const src = "// Galeri fotoğrafları (faaliyet id → fotoğraflar). server.js yazar; elle düzenlemeyin.\n" +
    "const gallery = " + JSON.stringify(g, null, 1) + ";\n";
  if (backup) return writeDataFile(GALLERY_FILE, src);
  const tmp = GALLERY_FILE + ".tmp"; // uploads: no backup per photo
  fs.writeFileSync(tmp, src);
  fs.renameSync(tmp, GALLERY_FILE);
}
function readLinks() {
  try { return JSON.parse(fs.readFileSync(LINKS_FILE, "utf8")); } catch { return {}; }
}
function writeLinks(l) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(LINKS_FILE, JSON.stringify(l, null, 2));
}
function tokenOk(eventId, token) {
  const link = readLinks()[eventId];
  if (!link || typeof token !== "string" || token.length !== link.token.length) return null;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(link.token)) ? link : null;
}
const isJpeg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const httpError = (status, msg) => Object.assign(new Error(msg), { status });

// Participant photos wait for approval: files in data/galeri-bekleyen/<event>/ (never served
// as static files), list in data/gallery-pending.json. Approving moves them to img/galeri/.
const PENDING_DIR = path.join(DATA_DIR, "galeri-bekleyen");
const PENDING_FILE = path.join(DATA_DIR, "gallery-pending.json");
function readPending() {
  try { return JSON.parse(fs.readFileSync(PENDING_FILE, "utf8")); } catch { return {}; }
}
function writePending(p) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = PENDING_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(p, null, 1));
  fs.renameSync(tmp, PENDING_FILE);
}

// Photos arrive already resized/re-encoded to JPEG in the browser (js/image-resize.js),
// which also drops EXIF data such as GPS location.
// Admin uploads are published at once; participant uploads go to the approval queue.
function savePhoto(eventId, body, isAdmin) {
  const full = Buffer.from(typeof body.full === "string" ? body.full : "", "base64");
  const thumb = Buffer.from(typeof body.thumb === "string" ? body.thumb : "", "base64");
  if (!isJpeg(full) || !isJpeg(thumb)) throw httpError(400, "Fotoğraf okunamadı");
  if (full.length > 6 * 1024 * 1024 || thumb.length > 800 * 1024) throw httpError(413, "Fotoğraf çok büyük");
  const g = readGallery();
  const pending = readPending();
  const list = Array.isArray(g[eventId]) ? g[eventId] : [];
  const waiting = Array.isArray(pending[eventId]) ? pending[eventId] : [];
  if (list.length + waiting.length >= MAX_PHOTOS_PER_EVENT) throw httpError(409, "Bu faaliyetin fotoğraf sınırına ulaşıldı");
  const id = newId();
  const by = typeof body.by === "string" ? body.by.trim().replace(/\s+/g, " ").slice(0, 60) : "";
  const at = new Date().toISOString();

  if (!isAdmin) {
    const dir = path.join(PENDING_DIR, eventId);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${id}.jpg`), full);
    fs.writeFileSync(path.join(dir, `${id}-k.jpg`), thumb);
    const photo = { id, at };
    if (by) photo.by = by;
    waiting.push(photo);
    pending[eventId] = waiting;
    writePending(pending);
    return { id, pending: true };
  }

  const dir = path.join(ROOT, "img", "galeri", eventId);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${id}.jpg`), full);
  fs.writeFileSync(path.join(dir, `${id}-k.jpg`), thumb);
  const photo = { id, src: `img/galeri/${eventId}/${id}.jpg`, thumb: `img/galeri/${eventId}/${id}-k.jpg`, at, admin: true };
  list.push(photo);
  g[eventId] = list;
  writeGallery(g, false);
  return photo;
}

// Approve (publish) or reject (delete) photos waiting in the queue
function reviewPending(eventId, ids, approve) {
  const pending = readPending();
  const waiting = Array.isArray(pending[eventId]) ? pending[eventId] : [];
  const pick = new Set(ids.filter((x) => typeof x === "string" && ID_RE.test(x)));
  const from = path.join(PENDING_DIR, eventId);
  const g = readGallery();
  const list = Array.isArray(g[eventId]) ? g[eventId] : [];
  const keep = [];
  waiting.forEach((p) => {
    if (!pick.has(p.id)) return keep.push(p);
    if (approve) {
      const to = path.join(ROOT, "img", "galeri", eventId);
      fs.mkdirSync(to, { recursive: true });
      fs.renameSync(path.join(from, `${p.id}.jpg`), path.join(to, `${p.id}.jpg`));
      fs.renameSync(path.join(from, `${p.id}-k.jpg`), path.join(to, `${p.id}-k.jpg`));
      const photo = { id: p.id, src: `img/galeri/${eventId}/${p.id}.jpg`, thumb: `img/galeri/${eventId}/${p.id}-k.jpg`, at: p.at };
      if (p.by) photo.by = p.by;
      list.push(photo);
    } else {
      fs.rmSync(path.join(from, `${p.id}.jpg`), { force: true });
      fs.rmSync(path.join(from, `${p.id}-k.jpg`), { force: true });
    }
  });
  if (keep.length) pending[eventId] = keep; else delete pending[eventId];
  writePending(pending);
  if (approve) {
    list.sort((a, b) => a.at.localeCompare(b.at)); // album in the order photos were taken/sent
    if (list.length) g[eventId] = list;
    writeGallery(g, true);
  }
  return { pending: keep, photos: Array.isArray(g[eventId]) ? g[eventId] : [] };
}

function deletePhotos(eventId, ids) {
  const g = readGallery();
  const list = Array.isArray(g[eventId]) ? g[eventId] : [];
  const remove = new Set(ids.filter((x) => typeof x === "string" && ID_RE.test(x)));
  const base = path.join(ROOT, "img", "galeri") + path.sep;
  const keep = [];
  list.forEach((p) => {
    if (!remove.has(p.id)) return keep.push(p);
    for (const f of [p.src, p.thumb]) {
      const file = path.join(ROOT, f);
      if (file.startsWith(base)) fs.rmSync(file, { force: true });
    }
  });
  if (keep.length) g[eventId] = keep; else delete g[eventId];
  writeGallery(g, true);
  return keep;
}

// Public part: check a QR link, upload with it (or as a logged-in admin)
async function galleryPublic(req, res, pathname, session) {
  const ip = req.socket.remoteAddress;
  if (pathname === "/api/gallery/check" && req.method === "GET") {
    const q = new URL(req.url, "http://localhost").searchParams;
    const ev = findEvent(q.get("e"));
    const link = ev && tokenOk(ev.id, q.get("k"));
    if (!link) return send(res, 403, { error: "invalid" });
    if (!link.open) return send(res, 403, { error: "closed" });
    return send(res, 200, { id: ev.id, title: ev.title, date: ev.date, image: ev.image });
  }
  if (pathname === "/api/gallery/upload" && req.method === "POST") {
    if (!session) {
      const u = uploadsByIp.get(ip);
      if (u && u.until > Date.now() && u.count >= 300) return send(res, 429, { error: "Çok fazla yükleme. Bir süre sonra tekrar deneyin." });
    }
    const body = await readJson(req, 10 * 1024 * 1024);
    const ev = findEvent(body.event);
    if (!ev) return send(res, 404, { error: "Faaliyet bulunamadı" });
    if (!session) {
      const link = tokenOk(ev.id, body.token);
      if (!link) return send(res, 403, { error: "invalid" });
      if (!link.open) return send(res, 403, { error: "closed" });
      const u = uploadsByIp.get(ip);
      uploadsByIp.set(ip, u && u.until > Date.now() ? { count: u.count + 1, until: u.until } : { count: 1, until: Date.now() + 60 * 60 * 1000 });
    }
    return send(res, 200, { photo: savePhoto(ev.id, body, !!session) });
  }
  return null;
}

// Admin part
async function galleryAdmin(req, res, pathname) {
  if (pathname === "/api/gallery/links" && req.method === "GET") {
    return send(res, 200, { links: readLinks(), pending: readPending(), publicUrl: PUBLIC_URL });
  }
  // Preview of a photo waiting for approval (admins only; the folder is not public)
  if (pathname === "/api/gallery/pending-image" && req.method === "GET") {
    const q = new URL(req.url, "http://localhost").searchParams;
    const e = q.get("e") || "", id = q.get("id") || "";
    if (!ID_RE.test(e) || !ID_RE.test(id)) return send(res, 400, "Bad Request");
    const file = path.join(PENDING_DIR, e, `${id}${q.get("s") === "full" ? "" : "-k"}.jpg`);
    if (!fs.existsSync(file)) return send(res, 404, "Not Found");
    res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" });
    return fs.createReadStream(file).pipe(res);
  }
  if ((pathname === "/api/gallery/approve" || pathname === "/api/gallery/reject") && req.method === "POST") {
    const body = await readJson(req, 256 * 1024);
    if (typeof body.event !== "string" || !ID_RE.test(body.event) || !Array.isArray(body.ids)) return send(res, 400, { error: "Geçersiz istek" });
    return send(res, 200, reviewPending(body.event, body.ids, pathname.endsWith("approve")));
  }
  if (pathname === "/api/gallery/link" && req.method === "POST") {
    const body = await readJson(req, 4096);
    const ev = findEvent(body.event);
    if (!ev) return send(res, 404, { error: "Faaliyet bulunamadı" });
    const links = readLinks();
    const cur = links[ev.id];
    if (body.action === "create" && cur) return send(res, 200, { link: cur });
    if (body.action === "create" || body.action === "regenerate") {
      links[ev.id] = { token: crypto.randomBytes(12).toString("hex"), open: true, created: new Date().toISOString() };
    } else if ((body.action === "open" || body.action === "close") && cur) {
      cur.open = body.action === "open";
    } else {
      return send(res, 400, { error: "Geçersiz işlem" });
    }
    writeLinks(links);
    return send(res, 200, { link: links[ev.id] });
  }
  if (pathname === "/api/gallery/delete" && req.method === "POST") {
    const body = await readJson(req, 256 * 1024);
    if (typeof body.event !== "string" || !ID_RE.test(body.event) || !Array.isArray(body.ids)) return send(res, 400, { error: "Geçersiz istek" });
    return send(res, 200, { photos: deletePhotos(body.event, body.ids) });
  }
  return null;
}

// ---------- Activity registrations (kayit.html) ----------
// Private list: data/registrations.json  [{ id, event, name, phone, email, tc?, license?, stop?, consentText, at }]
// Each activity's form settings live in events-data.js (form: { open, tc, license, stops }); the number of
// form registrations is written there as "registered" so the public pages can show the remaining places.
const REG_FILE = path.join(DATA_DIR, "registrations.json");
const regsByIp = new Map(); // ip -> { count, until }
const ASK = ["off", "optional", "required"];

function readRegs() {
  try { const l = JSON.parse(fs.readFileSync(REG_FILE, "utf8")); return Array.isArray(l) ? l : []; } catch { return []; }
}
function writeRegs(list) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = REG_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(list, null, 1));
  fs.renameSync(tmp, REG_FILE);
}
// "registered" in events-data.js always comes from the registrations file, never from the client
function syncRegistered(list) {
  const counts = {};
  readRegs().forEach((r) => { counts[r.event] = (counts[r.event] || 0) + 1; });
  list.forEach((e) => { if (counts[e.id]) e.registered = counts[e.id]; else delete e.registered; });
  return list;
}
function formOf(e) {
  const f = (e && e.form) || {};
  return { open: f.open !== false, tc: ASK.includes(f.tc) ? f.tc : "off", license: ASK.includes(f.license) ? f.license : "optional", stops: Array.isArray(f.stops) ? f.stops : [] };
}
const seatsLeft = (e) => (e.capacity ? e.capacity - (e.participants || 0) - (e.registered || 0) : Infinity);
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
// T.C. kimlik no: 11 digits, first not 0, two check digits
function tcValid(tc) {
  if (!/^[1-9]\d{10}$/.test(tc)) return false;
  const d = [...tc].map(Number);
  const odd = d[0] + d[2] + d[4] + d[6] + d[8], even = d[1] + d[3] + d[5] + d[7];
  if ((((odd * 7 - even) % 10) + 10) % 10 !== d[9]) return false;
  return d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10];
}
// Same wording as the checkbox on kayit.html (js/register-page.js)
const consentText = (tcAsked) =>
  `Kişisel verilerimin${tcAsked ? " (T.C. kimlik numaram dahil)" : ""} faaliyet organizasyonu, sigorta ve acil durum iletişimi amacıyla KVKK Aydınlatma Metni kapsamında işlenmesini kabul ediyorum.`;

// Checks a person's details against the activity's form settings (used by the public form and by admins)
function regFields(ev, body) {
  const form = formOf(ev);
  const fail = (msg) => { throw httpError(400, msg); };
  const s = (v, max) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "").slice(0, max + 1);
  const name = s(body.name, 80);
  if (name.length < 5 || name.length > 80 || name.split(" ").length < 2) fail("Lütfen adınızı ve soyadınızı yazın.");
  const phone = s(body.phone, 20);
  const digits = phone.replace(/\D/g, "");
  if (!/^[0-9 ()+\-]{10,20}$/.test(phone) || digits.length < 10 || digits.length > 13) fail("Telefon numarası geçersiz.");
  const email = s(body.email, 120).toLowerCase();
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email) || email.length > 120) fail("E-posta adresi geçersiz.");
  let tc = "";
  if (form.tc !== "off") {
    tc = s(body.tc, 11).replace(/\s/g, "");
    if (form.tc === "required" && !tc) fail("T.C. kimlik numarası zorunlu.");
    if (tc && !tcValid(tc)) fail("T.C. kimlik numarası geçersiz.");
  }
  let license = "";
  if (form.license !== "off") {
    license = s(body.license, 30);
    if (form.license === "required" && !license) fail("Lisans numarası zorunlu.");
    if (license && !/^[A-Za-z0-9\-\/. ]{1,30}$/.test(license)) fail("Lisans numarası geçersiz.");
  }
  let stop = null;
  if (form.stops.length) {
    stop = form.stops.find((x) => x.name === body.stop);
    if (!stop) fail("Lütfen katılacağınız durağı seçin.");
  }
  return { name, phone, digits, email, tc, license, stop, tcAsked: form.tc !== "off" };
}

// Saves a registration (no duplicates per activity) and refreshes the remaining places
function saveReg(ev, f, extra) {
  const regs = readRegs();
  const dup = regs.some((r) => r.event === ev.id &&
    (r.email === f.email || r.phone.replace(/\D/g, "").slice(-10) === f.digits.slice(-10) || (f.tc && r.tc === f.tc)));
  if (dup) throw httpError(409, "duplicate");
  const reg = { id: newId(), event: ev.id, name: f.name, phone: f.phone, email: f.email, at: new Date().toISOString(), ...extra };
  if (f.tc) reg.tc = f.tc;
  if (f.license) reg.license = f.license;
  if (f.stop) reg.stop = f.stop.time ? `${f.stop.name} (${f.stop.time})` : f.stop.name;
  regs.push(reg);
  writeRegs(regs);
  writeEvents(readEvents(), false); // refresh "registered" (remaining places) on the public pages
  syncRegistered([ev]);
  return reg;
}

// Public form: only while the activity is open for registration
function register(body, ip) {
  const ev = findEvent(body.event);
  if (!ev) throw httpError(404, "Faaliyet bulunamadı");
  const today = localToday();
  if (!formOf(ev).open) throw httpError(409, "closed");
  if (ev.date < today || ev.deadline < today) throw httpError(409, "deadline");
  syncRegistered([ev]);
  if (seatsLeft(ev) <= 0) throw httpError(409, "full");
  const f = regFields(ev, body);
  if (body.consent !== true) throw httpError(400, "KVKK onay kutusunu işaretlemeniz gerekiyor.");

  const u = regsByIp.get(ip);
  if (u && u.until > Date.now() && u.count >= 20) throw httpError(429, "Çok fazla kayıt denemesi. Bir süre sonra tekrar deneyin.");
  regsByIp.set(ip, u && u.until > Date.now() ? { count: u.count + 1, until: u.until } : { count: 1, until: Date.now() + 60 * 60 * 1000 });

  saveReg(ev, f, { consentText: consentText(f.tcAsked) });
  return { ok: true, remaining: Number.isFinite(seatsLeft(ev)) ? seatsLeft(ev) : null };
}

// Admin panel → Katılımcılar → "+ Katılımcı ekle": also when the form is closed or the deadline
// has passed; over capacity only after confirmation (force).
function adminAddReg(body, user) {
  const ev = findEvent(body.event);
  if (!ev) throw httpError(404, "Faaliyet bulunamadı");
  const f = regFields(ev, body);
  if (body.consent !== true) throw httpError(400, "Kişinin KVKK onayını aldığınızı işaretleyin.");
  syncRegistered([ev]);
  if (seatsLeft(ev) <= 0 && body.force !== true) throw httpError(409, "full");
  const reg = saveReg(ev, f, {
    source: "admin", addedBy: user,
    consentText: consentText(f.tcAsked) + " (Onay yönetici tarafından kişiden alındı.)"
  });
  return { registration: reg, registrations: readRegs(), events: readEvents() };
}

// ---------- Contact form messages (index.html#contact) ----------
// Every message is saved in data/messages.json (admin panel → Mesajlar) and, when SMTP is set up,
// e-mailed to the first "E-posta" entry under admin → İletişim Bilgileri.
// SMTP settings: data/mail.json (node server.js --set-mail …) or SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS/SMTP_FROM.
const MESSAGES_FILE = path.join(DATA_DIR, "messages.json");
const MAIL_FILE = path.join(DATA_DIR, "mail.json");
const contactByIp = new Map();

function mailConfig() {
  let c = {};
  try { c = JSON.parse(fs.readFileSync(MAIL_FILE, "utf8")); } catch {}
  const env = process.env;
  const cfg = {
    host: env.SMTP_HOST || c.host, port: Number(env.SMTP_PORT || c.port || 465),
    user: env.SMTP_USER || c.user, pass: env.SMTP_PASS || c.pass, from: env.SMTP_FROM || c.from || env.SMTP_USER || c.user,
    secure: env.SMTP_SECURE || c.secure, // "tls" (465), "starttls" (587); "none" only for local tests
    insecureTls: c.insecureTls === true // tests with a self-signed certificate only
  };
  return cfg.host && cfg.user && cfg.pass ? cfg : null;
}
function contactEmail() {
  const item = (readContent().contact || []).find((c) => c.type === "email" && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(c.value));
  return item ? item.value : "";
}
function readMessages() {
  try { const l = JSON.parse(fs.readFileSync(MESSAGES_FILE, "utf8")); return Array.isArray(l) ? l : []; } catch { return []; }
}
function writeMessages(list) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = MESSAGES_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(list, null, 1));
  fs.renameSync(tmp, MESSAGES_FILE);
}

// Minimal SMTP client (AUTH LOGIN over TLS / STARTTLS), enough to send one plain-text UTF-8 mail
function smtpSend(cfg, { to, replyTo, subject, text }) {
  const net = require("net");
  const tls = require("tls");
  const mode = cfg.secure || (cfg.port === 465 ? "tls" : "starttls");
  // SNI only for host names (Node refuses an IP address as servername)
  const tlsOpts = { ...(net.isIP(cfg.host) ? {} : { servername: cfg.host }), rejectUnauthorized: !cfg.insecureTls };
  return new Promise((resolve, reject) => {
    let sock = mode === "tls" ? tls.connect({ host: cfg.host, port: cfg.port, ...tlsOpts }) : net.connect({ host: cfg.host, port: cfg.port });
    let buf = "";
    let waiting = null;
    let finished = false;
    const done = (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      sock.destroy();
      if (err) reject(err); else resolve();
    };
    const timer = setTimeout(() => done(new Error("Posta sunucusu zaman aşımı")), 30000);
    const onData = (d) => {
      buf += d.toString("utf8");
      // a reply is complete when its last line has a space after the code ("250 OK", not "250-…")
      const m = /(?:^|\r\n)(\d{3}) [^\r\n]*\r\n$/.exec(buf);
      if (m && waiting) { const w = waiting; waiting = null; const text = buf; buf = ""; w(Number(m[1]), text); }
    };
    const attach = (s) => { s.on("data", onData); s.on("error", (e) => done(e)); };
    attach(sock);
    const reply = () => new Promise((res) => { waiting = (code, text) => res({ code, text }); });
    const cmd = async (line, ok, hide) => {
      if (line !== null) sock.write(line + "\r\n");
      const r = await reply();
      if (![].concat(ok).includes(r.code)) throw new Error(`SMTP ${hide ? "(kimlik doğrulama)" : line ? line.split(" ")[0] : "bağlantı"}: ${r.text.trim().split("\r\n").pop()}`);
      return r;
    };
    const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
    const enc = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
    const clean = (s) => String(s).replace(/[\r\n]+/g, " ");
    const host = require("os").hostname().replace(/[^A-Za-z0-9.-]/g, "") || "localhost";

    (async () => {
      await cmd(null, 220);
      await cmd(`EHLO ${host}`, 250);
      if (mode === "starttls") {
        await cmd("STARTTLS", 220);
        sock.removeAllListeners("data");
        sock = tls.connect({ socket: sock, ...tlsOpts });
        attach(sock);
        await new Promise((res, rej) => { sock.once("secureConnect", res); sock.once("error", rej); });
        await cmd(`EHLO ${host}`, 250);
      }
      await cmd("AUTH LOGIN", 334);
      await cmd(b64(cfg.user), 334, true);
      await cmd(b64(cfg.pass), 235, true);
      await cmd(`MAIL FROM:<${clean(cfg.from)}>`, 250);
      await cmd(`RCPT TO:<${clean(to)}>`, [250, 251]);
      await cmd("DATA", 354);
      const body = b64(text).replace(/.{1,76}/g, (line) => line + "\r\n");
      const headers = [
        `From: ${enc("Web Sitesi")} <${clean(cfg.from)}>`,
        `To: <${clean(to)}>`,
        replyTo ? `Reply-To: <${clean(replyTo)}>` : "",
        `Subject: ${enc(clean(subject))}`,
        `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`,
        `Message-ID: <${crypto.randomBytes(12).toString("hex")}@${clean(cfg.from).split("@")[1] || "localhost"}>`,
        "MIME-Version: 1.0",
        "Content-Type: text/plain; charset=UTF-8",
        "Content-Transfer-Encoding: base64"
      ].filter(Boolean).join("\r\n");
      await cmd(`${headers}\r\n\r\n${body}.`, 250); // base64 lines never start with "." so no dot-stuffing needed
      sock.write("QUIT\r\n");
      done();
    })().catch(done);
  });
}

async function contact(body, ip) {
  if (typeof body.website === "string" && body.website) return { ok: true, mailed: false }; // spam bot honeypot
  const s = (v, max) => (typeof v === "string" ? v.trim() : "").slice(0, max + 1);
  const name = s(body.name, 80).replace(/\s+/g, " ");
  const email = s(body.email, 120);
  const message = s(body.message, 3000).replace(/\r\n/g, "\n");
  if (name.length < 2 || name.length > 80) throw httpError(400, "Lütfen adınızı yazın.");
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email) || email.length > 120) throw httpError(400, "E-posta adresi geçersiz.");
  if (message.length < 5 || message.length > 3000) throw httpError(400, "Mesaj 5–3000 karakter olmalı.");
  const u = contactByIp.get(ip);
  if (u && u.until > Date.now() && u.count >= 5) throw httpError(429, "Çok fazla mesaj gönderildi. Bir süre sonra tekrar deneyin.");
  contactByIp.set(ip, u && u.until > Date.now() ? { count: u.count + 1, until: u.until } : { count: 1, until: Date.now() + 60 * 60 * 1000 });

  const msg = { id: newId(), name, email, message, at: new Date().toISOString(), read: false };
  const cfg = mailConfig();
  const to = contactEmail();
  if (!to) msg.mail = "İletişim Bilgileri'nde e-posta adresi yok";
  else if (!cfg) msg.mail = "E-posta (SMTP) ayarı yapılmamış";
  else {
    try {
      await smtpSend(cfg, {
        to, replyTo: email,
        subject: `Web sitesi iletişim formu: ${name}`,
        text: `Gönderen: ${name}\nE-posta: ${email}\nTarih: ${new Date().toLocaleString("tr-TR")}\n\n${message}\n\n— Bu mesaj web sitesindeki iletişim formundan gönderildi. Yanıtlamak için "Yanıtla"yı kullanabilirsiniz.`
      });
      msg.mailedTo = to;
    } catch (err) {
      msg.mail = "Gönderilemedi: " + err.message.slice(0, 200);
      console.error("İletişim formu e-postası gönderilemedi:", err.message);
    }
  }
  const list = readMessages();
  list.push(msg);
  writeMessages(list);
  return { ok: true, mailed: !!msg.mailedTo };
}

// ---------- Non-form participants (admin → Faaliyetler → Katılımcılar) ----------
// The activity's "participants" number = how many people joined outside the form. Their names
// (optional) are kept privately here, one slot per person: data/manual-participants.json
//   { "<eventId>": [{ name?, phone?, ref? }] }   ref = "board:<id>" etc. when picked from a list
const MANUAL_FILE = path.join(DATA_DIR, "manual-participants.json");
function readManual() {
  try { const m = JSON.parse(fs.readFileSync(MANUAL_FILE, "utf8")); return m && typeof m === "object" ? m : {}; } catch { return {}; }
}
function writeManual(m) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = MANUAL_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(m, null, 1));
  fs.renameSync(tmp, MANUAL_FILE);
}
function saveManual(body) {
  const list = readEvents();
  const ev = typeof body.event === "string" && ID_RE.test(body.event) ? list.find((e) => e.id === body.event) : null;
  if (!ev) throw httpError(404, "Faaliyet bulunamadı");
  if (!Array.isArray(body.slots) || body.slots.length > 1000) throw httpError(400, "Geçersiz liste");
  const slots = body.slots.map((x, i) => {
    const s = (v, max) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
    const name = s(x && x.name), phone = s(x && x.phone);
    if (name.length > 80) throw httpError(400, `${i + 1}. satır: ad soyad en fazla 80 karakter`);
    if (phone && (!/^[0-9 ()+\-]{7,25}$/.test(phone))) throw httpError(400, `${i + 1}. satır: telefon geçersiz`);
    const out = {};
    if (name) out.name = name;
    if (phone) out.phone = phone;
    if (x && typeof x.ref === "string" && /^(board|audit|technical):[a-z0-9]{6,20}$/.test(x.ref) && name) out.ref = x.ref;
    return out;
  });
  syncRegistered(list);
  if (ev.capacity && slots.length + (ev.registered || 0) > ev.capacity && body.force !== true) throw httpError(409, "full");
  ev.participants = slots.length; // the count always matches the rows
  writeEvents(list, true);
  const m = readManual();
  if (slots.some((x) => x.name || x.phone)) m[ev.id] = slots; else delete m[ev.id];
  writeManual(m);
  return { slots, events: readEvents() };
}

// ---------- Files (admin panel → Dosyalar) ----------
// Uploaded files are private: data/dosyalar/<id>.<ext>, list in data/files.json.
// "Public" files are also copied to dosyalar/<id>-<name>.<ext> so the site (even on a static host) can link them.
const FILES_DIR = path.join(DATA_DIR, "dosyalar");
const FILES_FILE = path.join(DATA_DIR, "files.json");
const PUBLIC_FILES_DIR = path.join(ROOT, "dosyalar");
const FILE_TYPES = {
  pdf: { mime: "application/pdf", check: (b) => b.slice(0, 5).toString() === "%PDF-" },
  jpg: { mime: "image/jpeg", check: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  jpeg: { mime: "image/jpeg", check: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  png: { mime: "image/png", check: (b) => b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  webp: { mime: "image/webp", check: (b) => b.slice(0, 4).toString() === "RIFF" && b.slice(8, 12).toString() === "WEBP" },
  gif: { mime: "image/gif", check: (b) => b.slice(0, 4).toString() === "GIF8" },
  // Office / OpenOffice files are zip containers; old .doc/.xls/.ppt use the OLE header
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", check: (b) => b.slice(0, 2).toString() === "PK" },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", check: (b) => b.slice(0, 2).toString() === "PK" },
  pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", check: (b) => b.slice(0, 2).toString() === "PK" },
  odt: { mime: "application/vnd.oasis.opendocument.text", check: (b) => b.slice(0, 2).toString() === "PK" },
  ods: { mime: "application/vnd.oasis.opendocument.spreadsheet", check: (b) => b.slice(0, 2).toString() === "PK" },
  zip: { mime: "application/zip", check: (b) => b.slice(0, 2).toString() === "PK" },
  doc: { mime: "application/msword", check: (b) => b.slice(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0])) },
  xls: { mime: "application/vnd.ms-excel", check: (b) => b.slice(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0])) },
  ppt: { mime: "application/vnd.ms-powerpoint", check: (b) => b.slice(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0])) },
  txt: { mime: "text/plain; charset=utf-8", check: (b) => !b.includes(0) },
  csv: { mime: "text/csv; charset=utf-8", check: (b) => !b.includes(0) }
};
const PREVIEW = new Set(["pdf", "jpg", "jpeg", "png", "webp", "gif", "txt", "csv"]); // safe to show inline
const MAX_FILE = 20 * 1024 * 1024;

function readFilesList() {
  try { const l = JSON.parse(fs.readFileSync(FILES_FILE, "utf8")); return Array.isArray(l) ? l : []; } catch { return []; }
}
function writeFilesList(list) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = FILES_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(list, null, 1));
  fs.renameSync(tmp, FILES_FILE);
}
const slugName = (s) => {
  const tr = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", Ç: "c", Ğ: "g", İ: "i", I: "i", Ö: "o", Ş: "s", Ü: "u" };
  return s.replace(/[çğıöşüÇĞİIÖŞÜ]/g, (c) => tr[c]).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "dosya";
};
const publicPath = (f) => `dosyalar/${f.id}-${slugName(f.name.replace(/\.[^.]*$/, ""))}.${f.ext}`;

// Raw request body (the file itself, not JSON)
function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(httpError(413, "Dosya 20 MB'tan büyük")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function uploadFile(req, user) {
  const q = new URL(req.url, "http://localhost").searchParams;
  let name = (q.get("name") || "").replace(/[\\/:*?"<>|\x00-\x1f]/g, "").trim().slice(0, 120);
  const ext = (name.split(".").pop() || "").toLowerCase();
  if (!name || !FILE_TYPES[ext]) throw httpError(400, "Bu dosya türü yüklenemez. İzin verilenler: PDF, resim (JPG, PNG, WEBP, GIF), Word/Excel/PowerPoint, OpenOffice, TXT, CSV, ZIP.");
  const buf = await readRaw(req, MAX_FILE);
  if (!buf.length) throw httpError(400, "Dosya boş");
  if (!FILE_TYPES[ext].check(buf)) throw httpError(400, `Dosyanın içeriği .${ext} uzantısıyla uyuşmuyor`);
  const f = { id: newId(), name, ext, size: buf.length, at: new Date().toISOString(), by: user, public: false };
  fs.mkdirSync(FILES_DIR, { recursive: true });
  fs.writeFileSync(path.join(FILES_DIR, `${f.id}.${ext}`), buf);
  const list = readFilesList();
  list.push(f);
  writeFilesList(list);
  return f;
}

// Admin preview / download of a (private) file
function serveFile(req, res, f, download) {
  const file = path.join(FILES_DIR, `${f.id}.${f.ext}`);
  if (!fs.existsSync(file)) return send(res, 404, "Not Found");
  const inline = !download && PREVIEW.has(f.ext);
  res.writeHead(200, {
    "Content-Type": FILE_TYPES[f.ext].mime,
    "Content-Length": fs.statSync(file).size,
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${slugName(f.name.replace(/\.[^.]*$/, ""))}.${f.ext}"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    "X-Content-Type-Options": "nosniff",
    // no CSP on PDFs: it can stop the browser PDF viewer (PDFs cannot run scripts in the page)
    ...(f.ext === "pdf" ? {} : { "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'" }),
    "Cache-Control": "private, no-store"
  });
  fs.createReadStream(file).pipe(res);
}

function setPublic(f, on) {
  const pub = path.join(ROOT, f.url && on === false ? f.url : publicPath(f));
  if (on) {
    fs.mkdirSync(PUBLIC_FILES_DIR, { recursive: true });
    fs.copyFileSync(path.join(FILES_DIR, `${f.id}.${f.ext}`), pub);
    f.public = true;
    f.url = publicPath(f);
  } else {
    fs.rmSync(pub, { force: true });
    f.public = false;
    delete f.url;
  }
}

async function filesApi(req, res, pathname, session) {
  const list = () => readFilesList();
  const byId = (id) => list().find((f) => f.id === id);
  if (pathname === "/api/files" && req.method === "GET") return send(res, 200, { files: list() });
  if (pathname === "/api/files" && req.method === "POST") return send(res, 200, { file: await uploadFile(req, session.user), files: list() });
  if (pathname === "/api/files/raw" && req.method === "GET") {
    const q = new URL(req.url, "http://localhost").searchParams;
    const f = byId(q.get("id"));
    return f ? serveFile(req, res, f, q.get("dl") === "1") : send(res, 404, "Not Found");
  }
  if (pathname === "/api/files/update" && req.method === "POST") {
    const body = await readJson(req, 8 * 1024);
    const all = list();
    const f = all.find((x) => x.id === body.id);
    if (!f) return send(res, 404, { error: "Dosya bulunamadı" });
    if (typeof body.name === "string") {
      const name = body.name.replace(/[\\/:*?"<>|\x00-\x1f]/g, "").trim().slice(0, 120);
      if (!name) return send(res, 400, { error: "Dosya adı boş olamaz" });
      // renaming keeps an existing public link unchanged, so links on the site keep working
      f.name = name.toLowerCase().endsWith("." + f.ext) ? name : `${name}.${f.ext}`;
    }
    if (typeof body.note === "string") { const n = body.note.trim().slice(0, 300); if (n) f.note = n; else delete f.note; }
    if (typeof body.public === "boolean" && body.public !== f.public) setPublic(f, body.public);
    writeFilesList(all);
    return send(res, 200, { file: f, files: all });
  }
  if (pathname === "/api/files/delete" && req.method === "POST") {
    const body = await readJson(req, 64 * 1024);
    if (!Array.isArray(body.ids)) return send(res, 400, { error: "Geçersiz istek" });
    const ids = new Set(body.ids);
    const keep = [];
    list().forEach((f) => {
      if (!ids.has(f.id)) return keep.push(f);
      if (f.public) setPublic(f, false);
      fs.rmSync(path.join(FILES_DIR, `${f.id}.${f.ext}`), { force: true });
    });
    writeFilesList(keep);
    return send(res, 200, { files: keep });
  }
  return null;
}

// ---------- API ----------
async function api(req, res, pathname) {
  if (req.method !== "GET" && !sameOrigin(req)) return send(res, 403, { error: "Geçersiz kaynak" });
  const ip = req.socket.remoteAddress;

  if (pathname === "/api/login" && req.method === "POST") {
    const f = failures.get(ip);
    if (f && f.count >= 5 && f.until > Date.now()) {
      return send(res, 429, { error: "Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin." });
    }
    const admin = readAdmin();
    if (!admin) return send(res, 503, { error: "Yönetici hesabı yok. Sunucuda: node server.js --set-password <kullanici> <sifre>" });
    const body = await readJson(req, 4096);
    const user = typeof body.user === "string" ? body.user : "";
    const password = typeof body.password === "string" ? body.password : "";
    const given = Buffer.from(hashPassword(password, admin.salt), "hex");
    const ok = crypto.timingSafeEqual(given, Buffer.from(admin.hash, "hex")) && user === admin.user;
    if (!ok) {
      const cur = failures.get(ip);
      const count = cur && cur.until > Date.now() ? cur.count + 1 : 1;
      failures.set(ip, { count, until: Date.now() + 15 * 60 * 1000 });
      return send(res, 401, { error: "Kullanıcı adı veya şifre hatalı" });
    }
    failures.delete(ip);
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, { user: admin.user, expires: Date.now() + SESSION_MS });
    return send(res, 200, { user: admin.user }, { "Set-Cookie": cookie(token, SESSION_MS / 1000) });
  }

  if (pathname === "/api/logout" && req.method === "POST") {
    const s = getSession(req);
    if (s) sessions.delete(s.token);
    return send(res, 200, { ok: true }, { "Set-Cookie": cookie("", 0) });
  }

  if (pathname === "/api/contact" && req.method === "POST") {
    const body = await readJson(req, 16 * 1024);
    return send(res, 200, await contact(body, req.socket.remoteAddress));
  }
  if (pathname === "/api/register" && req.method === "POST") {
    const body = await readJson(req, 16 * 1024);
    return send(res, 200, register(body, req.socket.remoteAddress));
  }

  const session = getSession(req);
  if (pathname.startsWith("/api/gallery/")) {
    const done = await galleryPublic(req, res, pathname, session);
    if (done !== null) return done;
  }
  if (!session) return send(res, 401, { error: "Oturum açmanız gerekiyor" });
  if (pathname.startsWith("/api/gallery/")) {
    const done = await galleryAdmin(req, res, pathname);
    if (done !== null) return done;
  }

  if (pathname === "/api/me" && req.method === "GET") return send(res, 200, { user: session.user });

  if (pathname === "/api/registrations" && req.method === "GET") return send(res, 200, { registrations: readRegs() });

  // Contact form messages (admin → Mesajlar)
  if (pathname === "/api/messages" && req.method === "GET") {
    const cfg = mailConfig();
    return send(res, 200, { messages: readMessages(), mail: { configured: !!cfg, from: cfg ? cfg.from : "", to: contactEmail() } });
  }
  if (pathname === "/api/messages/read" && req.method === "POST") {
    const list = readMessages();
    list.forEach((m) => { m.read = true; });
    writeMessages(list);
    return send(res, 200, { messages: list });
  }
  if (pathname === "/api/messages/delete" && req.method === "POST") {
    const body = await readJson(req, 64 * 1024);
    if (!Array.isArray(body.ids)) return send(res, 400, { error: "Geçersiz istek" });
    const ids = new Set(body.ids);
    const list = readMessages().filter((m) => !ids.has(m.id));
    writeMessages(list);
    return send(res, 200, { messages: list });
  }
  if (pathname === "/api/messages/test" && req.method === "POST") {
    const cfg = mailConfig();
    const to = contactEmail();
    if (!to) return send(res, 400, { error: "İletişim Bilgileri'nde e-posta adresi yok." });
    if (!cfg) return send(res, 400, { error: "E-posta (SMTP) ayarı yapılmamış." });
    try {
      await smtpSend(cfg, { to, subject: "Web sitesi: deneme e-postası", text: "Bu bir deneme e-postasıdır. İletişim formu mesajları bu adrese gelecek." });
      return send(res, 200, { ok: true, to });
    } catch (err) {
      return send(res, 502, { error: "Gönderilemedi: " + err.message });
    }
  }
  if (pathname.startsWith("/api/files")) {
    const done = await filesApi(req, res, pathname, session);
    if (done !== null) return done;
  }
  if (pathname === "/api/manual" && req.method === "GET") {
    const id = new URL(req.url, "http://localhost").searchParams.get("e") || "";
    return send(res, 200, { slots: (ID_RE.test(id) && readManual()[id]) || [] });
  }
  if (pathname === "/api/manual" && req.method === "PUT") {
    const body = await readJson(req, 256 * 1024);
    return send(res, 200, saveManual(body));
  }
  if (pathname === "/api/registrations/add" && req.method === "POST") {
    const body = await readJson(req, 16 * 1024);
    return send(res, 200, adminAddReg(body, session.user));
  }
  if (pathname === "/api/registrations/delete" && req.method === "POST") {
    const body = await readJson(req, 256 * 1024);
    if (!Array.isArray(body.ids)) return send(res, 400, { error: "Geçersiz istek" });
    const ids = new Set(body.ids);
    const left = readRegs().filter((r) => !ids.has(r.id));
    writeRegs(left);
    writeEvents(readEvents(), false); // frees the places
    return send(res, 200, { registrations: left, events: readEvents() });
  }

  if (pathname === "/api/events" && req.method === "PUT") {
    const body = await readJson(req, 2 * 1024 * 1024);
    if (!Array.isArray(body) || body.length > 1000) return send(res, 400, { error: "Liste bekleniyor" });
    let list;
    try { list = body.map(cleanEvent); } catch (err) { return send(res, 400, { error: err.message }); }
    writeEvents(list);
    return send(res, 200, { ok: true, events: list });
  }

  const m = /^\/api\/content\/([a-z]+)$/.exec(pathname);
  if (m && req.method === "PUT") {
    const section = Object.prototype.hasOwnProperty.call(CONTENT_SCHEMA, m[1]) && CONTENT_SCHEMA[m[1]];
    if (!section) return send(res, 404, { error: "Bölüm bulunamadı" });
    const body = await readJson(req, 4 * 1024 * 1024);
    if (!Array.isArray(body) || body.length > 2000) return send(res, 400, { error: "Liste bekleniyor" });
    let list;
    try { list = body.map((it, i) => cleanItem(section, it, i)); } catch (err) { return send(res, 400, { error: err.message }); }
    writeContent(m[1], list);
    return send(res, 200, { ok: true, items: list });
  }

  if (pathname === "/api/upload" && req.method === "POST") {
    const body = await readJson(req, 9 * 1024 * 1024);
    return send(res, 200, { path: saveUpload(body) });
  }

  return send(res, 404, { error: "Bulunamadı" });
}

// ---------- Static files ----------
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8",
  ".pdf": "application/pdf", ".csv": "text/csv; charset=utf-8", ".zip": "application/zip",
  ".doc": "application/msword", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel", ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint", ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".odt": "application/vnd.oasis.opendocument.text", ".ods": "application/vnd.oasis.opendocument.spreadsheet"
};
// Never served: server code, credentials/backups, working material
// (compared in lower case: Windows/macOS file names are case-insensitive)
const BLOCKED = new Set(["data", "node_modules", "yardimciklasorler", "server.js", "package.json"]);

function serveStatic(req, res, pathname) {
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method Not Allowed");
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return send(res, 400, "Bad Request"); }
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.normalize(path.join(ROOT, rel));
  const parts = path.relative(ROOT, file).split(path.sep);
  if (!file.startsWith(ROOT + path.sep) || BLOCKED.has(parts[0].toLowerCase()) || parts.some((p) => p.startsWith("."))) {
    return send(res, 404, "Not Found");
  }
  const type = MIME[path.extname(file).toLowerCase()];
  fs.stat(file, (err, st) => {
    if (err || !st.isFile() || !type) return send(res, 404, "Not Found");
    const inDocs = parts[0].toLowerCase() === "dosyalar"; // admin uploads made public
    res.writeHead(200, {
      ...(inDocs && !/\.(pdf|jpe?g|png|webp|gif|txt|csv)$/i.test(file) ? { "Content-Disposition": "attachment" } : {}),
      ...(inDocs && !/\.pdf$/i.test(file) ? { "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'" } : {}),
      "Content-Type": type,
      "Content-Length": st.size,
      "X-Content-Type-Options": "nosniff",
      // always revalidate so saved activities show up immediately
      "Cache-Control": "no-cache"
    });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

function handle(req, res) {
  const { pathname } = new URL(req.url, "http://localhost");
  const handler = pathname.startsWith("/api/") ? api(req, res, pathname) : Promise.resolve(serveStatic(req, res, pathname));
  handler.catch((err) => {
    if (res.headersSent) return res.end();
    send(res, err.status || 500, { error: err.status ? err.message : "Sunucu hatası" });
    if (!err.status) console.error(err);
  });
}

// Default: this computer only. "localhost" may resolve to IPv6 (::1) first, so listen on
// both 127.0.0.1 and ::1 (a missing IPv6 stack is ignored).
const hosts = process.env.HOST ? [process.env.HOST] : ["127.0.0.1", "::1"];
let started = 0;
hosts.forEach((host, n) => {
  const server = http.createServer(handle);
  server.on("error", (err) => {
    if (n > 0 && err.code !== "EADDRINUSE") return; // no IPv6: 127.0.0.1 is enough
    if (err.code === "EADDRINUSE") {
      console.error(`Hata: ${PORT} portu başka bir program tarafından kullanılıyor (sunucu zaten açık olabilir).`);
      console.error("Başka port için PowerShell'de:  $env:PORT=8090; node server.js");
    } else {
      console.error("Sunucu başlatılamadı:", err.message);
    }
    process.exit(1);
  });
  server.listen(PORT, host, () => {
    if (started++) return;
    const shown = hosts.length > 1 || host === "0.0.0.0" || host === "::" ? "localhost" : host;
    console.log(`Site:           http://${shown}:${PORT}/`);
    console.log(`Yönetim paneli: http://${shown}:${PORT}/login.html`);
    // helpful when testing the QR with a phone on the same Wi-Fi
    if (host === "0.0.0.0" || host === "::") {
      Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal)
        .forEach((i) => console.log(`Ağdaki adres:   http://${i.address}:${PORT}/`));
    }
    if (!PUBLIC_URL) console.log("Not: galeri QR kodları için sitenin herkese açık adresini PUBLIC_URL ile verin (örn. https://manisadagcilik.org).");
    console.log("Bu pencere açık kaldığı sürece site çalışır. Durdurmak için Ctrl+C.");
    if (!readAdmin()) console.log("Uyarı: yönetici hesabı yok → node server.js --set-password <kullanici> <sifre>");
  });
});
