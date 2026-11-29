// Site server + admin API. No dependencies (Node 18+).
//
//   node server.js --set-mail <host> <port> <user> <pass> [from]   SMTP for contact form e-mails
//   node server.js                                      start: http://localhost:8080
//
// Env: PORT (8080), HOST (default: this computer only; "0.0.0.0" to serve on the network),
//      DATA_DIR (account + backups, default ./data),
//      SECURE_COOKIE=1 when the site is served over HTTPS,
//      PUBLIC_URL (e.g. https://manisadagcilik.org): address used in the gallery QR links,
//      TC_KEY (64 hex characters): key for the encrypted T.C. numbers (default: data/secret.key).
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
  console.error("Bu komut kaldırıldı. Yöneticiler yalnızca yönetim panelinden (Yöneticiler bölümü) eklenir.");
  console.error("Hiç yönetici yoksa login.html'de admin / admin ile girip Yöneticiler'den ilk hesabı ekleyin.");
  process.exit(1);
}

// ---------- Admin accounts: data/admin.json { users: [{ user, salt, hash, created, createdBy }] } ----------
// Accounts are added only from the admin panel. While there is none, admin/admin signs in once to add
// the first account (see DEFAULT_USER below).
const USER_RE = /^[a-zA-Z0-9._-]{3,32}$/;
function readAdmins() {
  let d;
  try { d = JSON.parse(fs.readFileSync(ADMIN_FILE, "utf8")); } catch { return []; }
  if (d && Array.isArray(d.users)) return d.users.filter((u) => u && u.user && u.salt && u.hash);
  return d && d.user && d.salt && d.hash ? [{ user: d.user, salt: d.salt, hash: d.hash }] : []; // older single-account file
}
function writeAdmins(users) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = ADMIN_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify({ users }, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, ADMIN_FILE);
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
const publicAdmin = (u) => ({ user: u.user, email: u.email || "", created: u.created || null, createdBy: u.createdBy || null, ref: u.ref || null, name: u.name || null });

// ---------- Panel access for board members (Yönetim / Denetim Kurulu, Teknik Birim) ----------
// A member's record can get a panel password. The account lives in data/admin.json (never in the public
// content file) with ref "board:<id>"; the member signs in with their e-mail + password + the 6-digit code.
// The account follows the record: a changed e-mail is taken over, a deleted record removes the account.
const MEMBER_SECTIONS = { board: "Yönetim Kurulu", audit: "Denetim Kurulu", technical: "Teknik Birim" };
function memberOf(ref) {
  const m = /^(board|audit|technical):([a-z0-9]{6,20})$/.exec(String(ref || ""));
  if (!m) return null;
  const it = (readContent()[m[1]] || []).find((x) => x.id === m[2]);
  return it ? { section: m[1], item: it } : null;
}
function renameSessions(from, to) {
  sessions.forEach((s) => { if (s.user.toLowerCase() === from.toLowerCase()) s.user = to; });
}
function dropUserSessions(name) {
  sessions.forEach((s, t) => { if (s.user.toLowerCase() === name.toLowerCase()) sessions.delete(t); });
}
// After a board section is saved: follow e-mail changes, remove accounts of deleted members
function syncMemberAccounts() {
  const admins = readAdmins();
  let changed = false;
  const keep = admins.filter((a) => {
    if (!a.ref) return true;
    const m = memberOf(a.ref);
    if (!m) {
      if (admins.length === 1) { delete a.ref; changed = true; return true; } // never remove the last account
      dropUserSessions(a.user);
      console.log(`Kurul kaydı silindiği için panel hesabı kaldırıldı: ${a.user}`);
      changed = true;
      return false;
    }
    const email = EMAIL_RE.test(m.item.email || "") ? m.item.email.toLowerCase() : "";
    if (a.name !== m.item.name) { a.name = m.item.name; changed = true; }
    if (email !== (a.email || "")) {
      a.email = email;
      if (email && !admins.some((o) => o !== a && o.user.toLowerCase() === email)) { renameSessions(a.user, email); a.user = email; }
      changed = true;
    }
    return true;
  });
  if (changed) writeAdmins(keep);
}
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
function validEmail(v) {
  const email = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email) || email.length > 120) throw httpError(400, "Geçerli bir e-posta adresi yazın (giriş kodu bu adrese gönderilir).");
  return email;
}
const maskEmail = (e) => e.replace(/^(.)(.*)(@.*)$/, (m, a, b, c) => a + "*".repeat(Math.min(b.length, 6)) + c);

// ---------- Login code (second step): 6 digits e-mailed to the admin, 10 minutes, 5 tries ----------
const CODE_MS = 10 * 60 * 1000;
const CODE_TRIES = 5;
const challenges = new Map(); // id -> { user, code, expires, tries }
function newChallenge(user) {
  challenges.forEach((c, id) => { if (c.expires < Date.now() || c.user === user) challenges.delete(id); });
  const id = crypto.randomBytes(24).toString("hex");
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
  challenges.set(id, { user, code, expires: Date.now() + CODE_MS, tries: 0 });
  return { id, code };
}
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

// ---------- Sessions & login throttling ----------
const sessions = new Map(); // token -> { user, expires }
const failures = new Map(); // ip -> { count, until }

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
      // too big: answer 413 (the rest is read and dropped so the browser gets the reply;
      // a sender that keeps going far beyond the limit is cut off)
      if (size > limit) {
        if (chunks.length || size - c.length <= limit) { chunks.length = 0; reject(Object.assign(new Error("İstek çok büyük"), { status: 413 })); }
        if (size > limit * 4 + 1024 * 1024) req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      if (size > limit) return;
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

// Published activities go to js/events-data.js (public). Unpublished ones (new activities until the
// admin publishes them, or old ones taken off the site) are kept privately in data/events-unpublished.json,
// so they appear nowhere on the site: no card, no registration form, no gallery album.
const UNPUBLISHED_FILE = path.join(DATA_DIR, "events-unpublished.json");
function writeEvents(list, backup = true) {
  syncRegistered(list);
  const pub = [], hidden = [];
  list.forEach((e) => {
    const { published, ...rest } = e;
    (published === false ? hidden : pub).push(rest);
  });
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpU = UNPUBLISHED_FILE + ".tmp";
  fs.writeFileSync(tmpU, JSON.stringify(hidden, null, 1));
  fs.renameSync(tmpU, UNPUBLISHED_FILE);
  const src = "// Yayındaki faaliyetler. admin.html (node server.js) bu dosyayı yeniden yazar; elle düzenlenebilir.\n" +
    "// Yayında olmayanlar data/events-unpublished.json dosyasındadır. Alanların açıklaması: js/events.js başı.\n" +
    "const events = " + JSON.stringify(pub, null, 2) + ";\n";
  if (backup) return writeDataFile(EVENTS_FILE, src);
  const tmp = EVENTS_FILE + ".tmp"; // registrations: no backup per sign-up
  fs.writeFileSync(tmp, src);
  fs.renameSync(tmp, EVENTS_FILE);
}

// ---------- Site content (board, news, blog, corporate pages…) ----------
const { CONTENT_SCHEMA } = require("./js/content-schema.js");
const CONTENT_FILE = path.join(ROOT, "js", "content-data.js");

// Phone and e-mail of the board, audit board and technical unit are stored encrypted in
// js/content-data.js (AES-256-GCM, same key as the T.C. numbers: data/secret.key). The server
// decrypts them: the panel gets them from /api/content, the public pages from /api/people-contacts.
const SECRET_SECTIONS = ["board", "audit", "technical"];
const SECRET_FIELDS = ["phone", "email"];
const isEnc = (v) => typeof v === "string" && v.startsWith(ENC_PREFIX);
let contentWarned = false;
function mapSecrets(all, fn) {
  SECRET_SECTIONS.forEach((k) => (Array.isArray(all[k]) ? all[k] : []).forEach((it) => {
    SECRET_FIELDS.forEach((f) => { if (typeof it[f] === "string" && it[f]) it[f] = fn(it[f]); });
  }));
  return all;
}
const encryptSecrets = (all) => mapSecrets(all, (v) => (isEnc(v) ? v : encryptTc(v)));
const decryptSecrets = (all) => mapSecrets(all, (v) => {
  if (!isEnc(v)) return v;
  try { return decryptTc(v); } catch {
    if (!contentWarned) console.error("Uyarı: kurul üyelerinin bazı iletişim bilgileri çözülemedi (şifreleme anahtarı farklı).");
    contentWarned = true;
    return v; // left encrypted: written back unchanged
  }
});
function parseContent(src) {
  return vm.runInNewContext(src + "\n;siteContent", {}, { timeout: 1000 });
}
const contentSource = (all) =>
  "// Site içerikleri (yönetim paneli bölümleri). admin.html (node server.js) bu dosyayı yeniden yazar.\n" +
  "// Alanların açıklaması: js/content-schema.js. Kurul üyelerinin telefon ve e-postaları şifrelidir (enc:v1:…).\n" +
  "const siteContent = " + JSON.stringify(all, null, 2) + ";\n";

// Decrypted content (for the server and the panel)
function readContent() {
  const out = {};
  if (fs.existsSync(CONTENT_FILE)) {
    const data = parseContent(fs.readFileSync(CONTENT_FILE, "utf8"));
    Object.keys(CONTENT_SCHEMA).forEach((k) => { out[k] = Array.isArray(data && data[k]) ? data[k] : []; });
  } else {
    Object.keys(CONTENT_SCHEMA).forEach((k) => { out[k] = []; });
  }
  return decryptSecrets(out);
}
// Public: only the decrypted phone / e-mail of the people sections, by id
function peopleContacts() {
  const all = readContent();
  const out = {};
  SECRET_SECTIONS.forEach((k) => {
    out[k] = {};
    all[k].forEach((it) => {
      const c = {};
      SECRET_FIELDS.forEach((f) => { if (it[f] && !isEnc(it[f])) c[f] = it[f]; });
      if (Object.keys(c).length) out[k][it.id] = c;
    });
  });
  return out;
}
// Start-up: the home page sections (cover, about, safety rules, basic gear) start with the texts the
// page had before they became editable (js/i18n.js), so the panel shows them ready to edit.
// Only sections missing from content-data.js are filled; an emptied section stays empty.
function seedHomeSections() {
  if (!fs.existsSync(CONTENT_FILE)) return;
  let raw;
  try { raw = parseContent(fs.readFileSync(CONTENT_FILE, "utf8")) || {}; } catch { return; }
  const missing = ["homeHero", "homeAbout", "safety", "basicGear"].filter((k) => !Array.isArray(raw[k]));
  if (!missing.length) return;
  let tr;
  try { tr = vm.runInNewContext(fs.readFileSync(path.join(ROOT, "js", "i18n.js"), "utf8") + "\n;translations", {}, { timeout: 1000 }); } catch { return; }
  const pair = (k) => ({ tr: tr.tr[k] || "", en: tr.en[k] || "" });
  const numbered = (prefix) => Object.keys(tr.tr).filter((k) => new RegExp(`^${prefix}\\.\\d+$`).test(k))
    .sort((a, b) => Number(a.split(".")[1]) - Number(b.split(".")[1]));
  const defaults = {
    homeHero: [{ id: newId(), title: pair("hero.title"), subtitle: pair("hero.subtitle"), buttonText: pair("hero.cta"), buttonLink: "#peaks" }],
    homeAbout: [{ id: newId(), title: pair("about.title"), body: { tr: [tr.tr["about.text"] || ""], en: [tr.en["about.text"] || ""] } }],
    safety: numbered("safety").map((k) => ({ id: newId(), text: pair(k) })),
    basicGear: numbered("gear").map((k) => ({ id: newId(), text: pair(k) }))
  };
  const all = readContent();
  missing.forEach((k) => { all[k] = defaults[k]; });
  writeDataFile(CONTENT_FILE, contentSource(encryptSecrets(all)));
  console.log(`Ana sayfa bölümleri panelden düzenlenebilir hale getirildi: ${missing.join(", ")}`);
}

// Start-up: encrypt plain phone / e-mail values left from older versions, also in the backups
function encryptStoredContacts() {
  const hasPlain = (data) => SECRET_SECTIONS.some((k) => (Array.isArray(data && data[k]) ? data[k] : [])
    .some((it) => SECRET_FIELDS.some((f) => typeof it[f] === "string" && it[f] && !isEnc(it[f]))));
  const files = [CONTENT_FILE].concat(fs.existsSync(BACKUP_DIR)
    ? fs.readdirSync(BACKUP_DIR).filter((f) => /^content-data-.*\.js$/.test(f)).map((f) => path.join(BACKUP_DIR, f)) : []);
  let n = 0;
  files.forEach((file) => {
    if (!fs.existsSync(file)) return;
    let data;
    try { data = parseContent(fs.readFileSync(file, "utf8")); } catch { return; }
    if (!data || !hasPlain(data)) return;
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, contentSource(encryptSecrets(data)));
    fs.renameSync(tmp, file);
    n++;
  });
  if (n) console.log(`Kurul üyelerinin telefon/e-posta bilgileri şifrelendi (${n} dosya, yedekler dahil).`);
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
    case "file": {
      const s = str(v, 200, label, f.required);
      if (s && !DOC_PATH_RE.test(s)) throw new Error(`${label} yolu geçersiz`);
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
  all[key] = JSON.parse(JSON.stringify(list)); // the caller keeps the plain list for its reply
  writeDataFile(CONTENT_FILE, contentSource(encryptSecrets(all)));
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

// All activities (published + unpublished), each with "published": true/false
function readEvents() {
  let pub = [];
  if (fs.existsSync(EVENTS_FILE)) {
    const list = vm.runInNewContext(fs.readFileSync(EVENTS_FILE, "utf8") + "\n;events", {}, { timeout: 1000 });
    if (Array.isArray(list)) pub = list;
  }
  let hidden = [];
  try { const l = JSON.parse(fs.readFileSync(UNPUBLISHED_FILE, "utf8")); if (Array.isArray(l)) hidden = l; } catch { /* none yet */ }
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

// Photos waiting for approval are kept until one week after the activity: then the participants'
// upload link stops accepting photos and the photos nobody approved are deleted (hourly check).
const PENDING_KEEP_DAYS = 7;
function addDays(ymd, days) {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(y, m - 1, d + days);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}
// last day photos can wait for approval (the activity date + 7 days)
const pendingUntil = (ev) => addDays(ev.date, PENDING_KEEP_DAYS);
const uploadsExpired = (ev) => localToday() > pendingUntil(ev);

function purgeExpiredPending() {
  const today = localToday();
  const events = new Map(readEvents().map((e) => [e.id, e]));
  const pending = readPending();
  let removed = 0;
  Object.keys(pending).forEach((id) => {
    const ev = events.get(id);
    const list = Array.isArray(pending[id]) ? pending[id] : [];
    // deleted activity: one week after the photo was sent
    const expired = (p) => (ev ? today > pendingUntil(ev) : Date.now() - Date.parse(p.at || 0) > PENDING_KEEP_DAYS * 86400000);
    const keep = list.filter((p) => {
      if (!expired(p) || !ID_RE.test(String(p.id))) return true;
      fs.rmSync(path.join(PENDING_DIR, id, `${p.id}.jpg`), { force: true });
      fs.rmSync(path.join(PENDING_DIR, id, `${p.id}-k.jpg`), { force: true });
      removed++;
      return false;
    });
    if (keep.length) pending[id] = keep;
    else {
      delete pending[id];
      if (ID_RE.test(id)) fs.rmSync(path.join(PENDING_DIR, id), { recursive: true, force: true });
    }
  });
  if (removed) {
    writePending(pending);
    console.log(`Faaliyetten 1 hafta geçti: onaylanmamış ${removed} fotoğraf silindi.`);
  }
}

// Public part: check a QR link, upload with it (or as a logged-in admin)
async function galleryPublic(req, res, pathname, session) {
  const ip = req.socket.remoteAddress;
  if (pathname === "/api/gallery/check" && req.method === "GET") {
    const q = new URL(req.url, "http://localhost").searchParams;
    const ev = findPublicEvent(q.get("e"));
    const link = ev && tokenOk(ev.id, q.get("k"));
    if (!link) return send(res, 403, { error: "invalid" });
    if (!link.open) return send(res, 403, { error: "closed" });
    if (uploadsExpired(ev)) return send(res, 403, { error: "expired" });
    return send(res, 200, { id: ev.id, title: ev.title, date: ev.date, image: ev.image, until: pendingUntil(ev) });
  }
  if (pathname === "/api/gallery/upload" && req.method === "POST") {
    if (!session) {
      const u = uploadsByIp.get(ip);
      if (u && u.until > Date.now() && u.count >= 300) return send(res, 429, { error: "Çok fazla yükleme. Bir süre sonra tekrar deneyin." });
    }
    const body = await readJson(req, 10 * 1024 * 1024);
    const ev = session ? findEvent(body.event) : findPublicEvent(body.event);
    if (!ev) return send(res, session ? 404 : 403, { error: session ? "Faaliyet bulunamadı" : "invalid" });
    if (!session) {
      const link = tokenOk(ev.id, body.token);
      if (!link) return send(res, 403, { error: "invalid" });
      if (!link.open) return send(res, 403, { error: "closed" });
      if (uploadsExpired(ev)) return send(res, 403, { error: "expired" });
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

// T.C. numbers (and the board members' phone / e-mail in js/content-data.js) are encrypted on disk
// with AES-256-GCM: "enc:v1:<iv>:<tag>:<ciphertext>" (base64).
// Key: TC_KEY env (64 hex characters) or data/secret.key, created on first use.
// Without the key the encrypted values cannot be recovered, so back up data/secret.key separately.
const KEY_FILE = path.join(DATA_DIR, "secret.key");
const ENC_PREFIX = "enc:v1:";
let tcKey = null;
function getTcKey() {
  if (tcKey) return tcKey;
  const env = process.env.TC_KEY;
  if (env) {
    if (!/^[0-9a-fA-F]{64}$/.test(env)) throw new Error("TC_KEY 64 karakterlik hex olmalı");
    return (tcKey = Buffer.from(env, "hex"));
  }
  try {
    const hex = fs.readFileSync(KEY_FILE, "utf8").trim();
    if (/^[0-9a-f]{64}$/i.test(hex)) return (tcKey = Buffer.from(hex, "hex"));
    throw new Error(`${KEY_FILE} bozuk`);
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const key = crypto.randomBytes(32);
  fs.writeFileSync(KEY_FILE, key.toString("hex") + "\n", { mode: 0o600, flag: "wx" });
  console.log(`T.C. şifreleme anahtarı oluşturuldu: ${KEY_FILE} (bu dosyayı ayrıca yedekleyin)`);
  return (tcKey = key);
}
function encryptTc(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", getTcKey(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ENC_PREFIX + [iv, c.getAuthTag(), data].map((b) => b.toString("base64")).join(":");
}
function decryptTc(stored) {
  const [iv, tag, data] = stored.slice(ENC_PREFIX.length).split(":").map((x) => Buffer.from(x, "base64"));
  const d = crypto.createDecipheriv("aes-256-gcm", getTcKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString("utf8");
}

let tcWarned = false;
function readRegs() {
  let list;
  try { list = JSON.parse(fs.readFileSync(REG_FILE, "utf8")); } catch { return []; }
  if (!Array.isArray(list)) return [];
  list.forEach((r) => {
    if (typeof r.tc !== "string" || !r.tc.startsWith(ENC_PREFIX)) return; // older plain entries: encrypted on next write
    try {
      r.tc = decryptTc(r.tc);
    } catch {
      // wrong or missing key: keep the ciphertext untouched so it is written back as it was
      r.tcEnc = r.tc;
      delete r.tc;
      if (!tcWarned) console.error("Uyarı: bazı T.C. numaraları çözülemedi (şifreleme anahtarı farklı).");
      tcWarned = true;
    }
  });
  return list;
}
function writeRegs(list) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const out = list.map((r) => {
    const x = { ...r };
    if (x.tcEnc) { x.tc = x.tcEnc; delete x.tcEnc; } else if (x.tc) x.tc = encryptTc(x.tc);
    return x;
  });
  const tmp = REG_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(out, null, 1));
  fs.renameSync(tmp, REG_FILE);
}

// After an activity's date has passed, the T.C. and phone numbers of its participants are deleted
// (form registrations and non-form rows). Runs at start-up and every hour. Registrations of deleted
// activities are treated the same way. Plain T.C. numbers from older versions get encrypted here too.
function purgePastPersonalData() {
  const today = localToday();
  const dates = new Map(readEvents().map((e) => [e.id, e.date]));
  const past = (id) => !dates.has(id) || dates.get(id) < today;
  let raw = [];
  try { raw = JSON.parse(fs.readFileSync(REG_FILE, "utf8")); } catch { /* none yet */ }
  const hasPlain = Array.isArray(raw) && raw.some((r) => typeof r.tc === "string" && r.tc && !r.tc.startsWith(ENC_PREFIX));
  const regs = readRegs();
  let removed = 0;
  regs.forEach((r) => {
    if (!past(r.event) || !(r.tc || r.tcEnc || r.phone)) return;
    delete r.tc; delete r.tcEnc; delete r.phone;
    r.piiRemovedAt = new Date().toISOString();
    removed++;
  });
  if (removed || hasPlain) writeRegs(regs);

  const m = readManual();
  let manualRemoved = 0;
  Object.keys(m).forEach((id) => {
    if (!past(id) || !Array.isArray(m[id])) return;
    m[id].forEach((s) => { if (s.phone) { delete s.phone; manualRemoved++; } });
    if (!m[id].some((s) => s.name)) delete m[id];
  });
  if (manualRemoved) writeManual(m);
  if (removed || manualRemoved) console.log(`Tarihi geçen faaliyetler: ${removed + manualRemoved} katılımcının T.C./telefon bilgisi silindi.`);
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
    tc = (typeof body.tc === "string" ? body.tc.replace(/\s/g, "") : "").slice(0, 12); // official checksum below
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
    (r.email === f.email || (r.phone || "").replace(/\D/g, "").slice(-10) === f.digits.slice(-10) || (f.tc && r.tc === f.tc)));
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
  const ev = findPublicEvent(body.event);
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

// Participant cancels their own registration (kayit.html → "Kaydımı iptal et"): phone number AND the
// e-mail used when registering must match the same registration, so nobody can remove someone else
// just by knowing a phone number. Possible until the activity day; the place becomes free again.
const cancelByIp = new Map(); // ip -> { count, until }
async function cancelRegistration(body, ip) {
  const u = cancelByIp.get(ip);
  if (u && u.until > Date.now() && u.count >= 10) throw httpError(429, "Çok fazla deneme. Bir süre sonra tekrar deneyin.");
  cancelByIp.set(ip, u && u.until > Date.now() ? { count: u.count + 1, until: u.until } : { count: 1, until: Date.now() + 60 * 60 * 1000 });
  const ev = findPublicEvent(body.event);
  if (!ev) throw httpError(404, "Faaliyet bulunamadı");
  if (ev.date < localToday()) throw httpError(409, "past");
  const digits = (typeof body.phone === "string" ? body.phone : "").replace(/\D/g, "");
  const email = (typeof body.email === "string" ? body.email : "").trim().toLowerCase();
  if (digits.length < 10 || !EMAIL_RE.test(email)) throw httpError(400, "fields");
  const regs = readRegs();
  const mine = regs.filter((r) => r.event === ev.id && r.phone && (r.phone.replace(/\D/g, "").slice(-10) === digits.slice(-10)) &&
    String(r.email || "").toLowerCase() === email);
  if (!mine.length) throw httpError(404, "notfound");
  const ids = new Set(mine.map((r) => r.id));
  writeRegs(regs.filter((r) => !ids.has(r.id)));
  writeEvents(readEvents(), false); // remaining places on the public pages
  cancelByIp.delete(ip);
  console.log(`Katılımcı kaydını iptal etti: ${mine[0].name} — ${ev.title.tr || ev.id}`);
  // confirmation e-mail when the mail service works (failure does not undo the cancellation)
  const cfg = mailConfig();
  if (cfg) {
    smtpSend(cfg, {
      to: mine[0].email,
      subject: `Kaydınız iptal edildi: ${ev.title.tr || ""}`,
      text: `Merhaba ${mine[0].name},\n\n"${ev.title.tr || ""}" (${ev.date}) faaliyetine kaydınız isteğiniz üzerine iptal edildi.\n\nBu işlemi siz yapmadıysanız lütfen faaliyet sorumlusuyla iletişime geçin.`
    }).catch((err) => console.error("İptal e-postası gönderilemedi:", err.message));
  }
  const fresh = findPublicEvent(ev.id) || ev;
  return { ok: true, name: mine[0].name, remaining: Number.isFinite(seatsLeft(fresh)) ? seatsLeft(fresh) : null };
}

// "Kayıtlarım" page (kayitlarim.html): a participant lists every activity they registered for with the
// same phone number + e-mail, and removes the registrations of activities that have not happened yet.
// Only what the person entered themselves is returned (never the T.C. number).
const lookupByIp = new Map(); // ip -> { count, until }
function participantRegs(body, ip) {
  const u = lookupByIp.get(ip);
  if (u && u.until > Date.now() && u.count >= 30) throw httpError(429, "Çok fazla deneme. Bir süre sonra tekrar deneyin.");
  lookupByIp.set(ip, u && u.until > Date.now() ? { count: u.count + 1, until: u.until } : { count: 1, until: Date.now() + 60 * 60 * 1000 });
  const digits = (typeof body.phone === "string" ? body.phone : "").replace(/\D/g, "");
  const email = (typeof body.email === "string" ? body.email : "").trim().toLowerCase();
  if (digits.length < 10 || digits.length > 13 || !EMAIL_RE.test(email)) throw httpError(400, "fields");
  const regs = readRegs();
  const mine = regs.filter((r) => r.phone && r.phone.replace(/\D/g, "").slice(-10) === digits.slice(-10) && String(r.email || "").toLowerCase() === email);
  return { regs, mine };
}
function myRegistrations(body, ip) {
  const { mine } = participantRegs(body, ip);
  const events = new Map(readEvents().map((e) => [e.id, e]));
  const today = localToday();
  const list = mine.map((r) => {
    const ev = events.get(r.event);
    return {
      id: r.id, event: r.event, at: r.at, stop: r.stop || "",
      title: ev ? ev.title : null, date: ev ? ev.date : null, image: ev && ev.published ? ev.image : null,
      published: !!(ev && ev.published),
      canCancel: !!(ev && ev.date >= today)
    };
  }).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  return { registrations: list };
}
function cancelMyRegistration(body, ip) {
  const { regs, mine } = participantRegs(body, ip);
  const reg = mine.find((r) => r.id === body.id);
  if (!reg) throw httpError(404, "notfound");
  const ev = readEvents().find((e) => e.id === reg.event);
  if (!ev || ev.date < localToday()) throw httpError(409, "past");
  writeRegs(regs.filter((r) => r.id !== reg.id));
  writeEvents(readEvents(), false); // remaining places on the public pages
  console.log(`Katılımcı kaydını iptal etti (Kayıtlarım): ${reg.name} — ${ev.title.tr || ev.id}`);
  const cfg = mailConfig();
  if (cfg) {
    smtpSend(cfg, {
      to: reg.email,
      subject: `Kaydınız iptal edildi: ${ev.title.tr || ""}`,
      text: `Merhaba ${reg.name},\n\n"${ev.title.tr || ""}" (${ev.date}) faaliyetine kaydınız isteğiniz üzerine iptal edildi.\n\nBu işlemi siz yapmadıysanız lütfen faaliyet sorumlusuyla iletişime geçin.`
    }).catch((err) => console.error("İptal e-postası gönderilemedi:", err.message));
  }
  return myRegistrations(body, ip);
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

// data/mail.json as saved (the password is encrypted: "enc:v1:…", older files may have it plain)
function readMailFile() {
  try { const c = JSON.parse(fs.readFileSync(MAIL_FILE, "utf8")); return c && typeof c === "object" ? c : {}; } catch { return {}; }
}
function writeMailFile(c) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const out = { ...c };
  if (out.pass && !isEnc(out.pass)) out.pass = encryptTc(out.pass);
  const tmp = MAIL_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(out, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, MAIL_FILE);
}
function mailPass(c) {
  if (!c.pass) return "";
  if (!isEnc(c.pass)) return c.pass;
  try { return decryptTc(c.pass); } catch { console.error("E-posta şifresi çözülemedi (şifreleme anahtarı farklı)."); return ""; }
}
// Two-step login is on when the settings work and were confirmed by a successful test e-mail
function mailVerified() {
  return !!mailConfig() && readMailFile().verified === true;
}
const DEFAULT_SENDER = "Manisa Dağcılık"; // name shown as the sender of every e-mail
const SMTP_ENV = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM", "SMTP_SECURE"];
function mailConfig() {
  const c = readMailFile();
  const env = process.env;
  const cfg = {
    fromName: c.fromName || DEFAULT_SENDER,
    host: env.SMTP_HOST || c.host, port: Number(env.SMTP_PORT || c.port || 465),
    user: env.SMTP_USER || c.user, pass: env.SMTP_PASS || mailPass(c), from: env.SMTP_FROM || c.from || env.SMTP_USER || c.user,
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
        `From: ${enc(clean(cfg.fromName || DEFAULT_SENDER))} <${clean(cfg.from)}>`,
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
        subject: `Manisa Dağcılık iletişim formu: ${name}`,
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

// ---------- Equipment (admin panel → Ekipman) ----------
// Club inventory (e.g. "Kask", 5 pcs) and who got which item on each activity. Admin only: kept in
// data/equipment.json, never written to a public js/*-data.js file.
// { items: [{ id, name, total, note }], loans: { eventId: [{ id, item, person, qty, returned, note }] } }
const EQUIPMENT_FILE = path.join(DATA_DIR, "equipment.json");
function readEquipment() {
  try {
    const d = JSON.parse(fs.readFileSync(EQUIPMENT_FILE, "utf8"));
    return { items: Array.isArray(d.items) ? d.items : [], loans: d.loans && typeof d.loans === "object" ? d.loans : {} };
  } catch { return { items: [], loans: {} }; }
}
function writeEquipment(d) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = EQUIPMENT_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(d, null, 1));
  fs.renameSync(tmp, EQUIPMENT_FILE);
}
const eqText = (v, max, field, line, required) => {
  const s = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
  if (required && !s) throw httpError(400, `${line}. satır: ${field} boş olamaz`);
  if (s.length > max) throw httpError(400, `${line}. satır: ${field} en fazla ${max} karakter`);
  return s;
};
const eqInt = (v, min, max, field, line) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw httpError(400, `${line}. satır: ${field} ${min}–${max} arasında bir tam sayı olmalı`);
  return n;
};
// pieces of each item given out and not returned yet (optionally leaving one activity out)
function itemsOut(loans, exceptEvent) {
  const out = {};
  Object.entries(loans).forEach(([ev, rows]) => {
    if (ev === exceptEvent || !Array.isArray(rows)) return;
    rows.forEach((r) => { if (!r.returned) out[r.item] = (out[r.item] || 0) + r.qty; });
  });
  return out;
}
function saveEquipmentItems(body) {
  if (!Array.isArray(body.items) || body.items.length > 1000) throw httpError(400, "Liste bekleniyor");
  const d = readEquipment();
  const seen = new Set();
  const items = body.items.map((x, i) => {
    const line = i + 1;
    const id = x && typeof x.id === "string" && ID_RE.test(x.id) ? x.id : newId();
    if (seen.has(id)) throw httpError(400, `${line}. satır: yinelenen kayıt`);
    seen.add(id);
    const name = eqText(x && x.name, 80, "ekipman adı", line, true);
    const total = eqInt(x && x.total, 0, 100000, "adet", line);
    const note = eqText(x && x.note, 200, "not", line);
    return note ? { id, name, total, note } : { id, name, total };
  });
  const names = new Set();
  items.forEach((it) => {
    const k = it.name.toLocaleLowerCase("tr");
    if (names.has(k)) throw httpError(400, `“${it.name}” listede iki kez var`);
    names.add(k);
  });
  // an item that is on any activity's list can't be deleted (the history would lose its name)
  const used = new Set(Object.values(d.loans).flat().map((r) => r.item));
  const gone = d.items.filter((it) => !seen.has(it.id) && used.has(it.id));
  if (gone.length) throw httpError(400, `“${gone[0].name}” faaliyetlerde verilmiş olarak kayıtlı, silinemez. Önce o faaliyetlerin ekipman listesinden çıkarın.`);
  d.items = items;
  writeEquipment(d);
  return d;
}
function saveEquipmentLoans(body) {
  const ev = typeof body.event === "string" && ID_RE.test(body.event) ? findEvent(body.event) : null;
  const d = readEquipment();
  // a deleted activity's list can still be edited (e.g. to mark items returned) but not created
  if (!ev && !(typeof body.event === "string" && d.loans[body.event])) throw httpError(404, "Faaliyet bulunamadı");
  if (!Array.isArray(body.rows) || body.rows.length > 2000) throw httpError(400, "Geçersiz liste");
  const byId = new Map(d.items.map((it) => [it.id, it]));
  const rows = body.rows.map((x, i) => {
    const line = i + 1;
    const item = x && byId.has(x.item) ? x.item : null;
    if (!item) throw httpError(400, `${line}. satır: ekipman seçin`);
    const person = eqText(x.person, 80, "kişi", line, true);
    const qty = eqInt(x.qty, 1, 1000, "adet", line);
    const note = eqText(x.note, 200, "not", line);
    const id = typeof x.id === "string" && ID_RE.test(x.id) ? x.id : newId();
    const r = { id, item, person, qty, returned: x.returned === true };
    if (note) r.note = note;
    return r;
  });
  // stock check: given here and not returned + still out on other activities ≤ total
  const out = itemsOut(d.loans, body.event);
  const here = {};
  rows.forEach((r) => { if (!r.returned) here[r.item] = (here[r.item] || 0) + r.qty; });
  const over = Object.keys(here).filter((k) => here[k] + (out[k] || 0) > byId.get(k).total);
  if (over.length && body.force !== true) {
    const it = byId.get(over[0]);
    throw httpError(409, `full:${it.name}: toplam ${it.total} adet, başka faaliyetlerde iade edilmemiş ${out[over[0]] || 0}, bu faaliyette ${here[over[0]]}`);
  }
  if (rows.length) d.loans[body.event] = rows; else delete d.loans[body.event];
  writeEquipment(d);
  return d;
}

// ---------- E-mail service settings (admin panel → E-posta Ayarları) ----------
// SMTP account used for the contact form and the login codes. The password is never sent back to
// the browser; leaving it empty when saving keeps the current one.
function mailSettingsView() {
  const c = readMailFile();
  const cfg = mailConfig();
  return {
    host: c.host || "", port: c.port || "", user: c.user || "", from: c.from || "", secure: c.secure || "",
    fromName: c.fromName || DEFAULT_SENDER,
    hasPass: !!mailPass(c), saved: !!(c.host || c.user), configured: !!cfg,
    verified: !!cfg && c.verified === true, verifiedAt: c.verifiedAt || null,
    noEmail: readAdmins().filter((a) => !a.email).map((a) => a.user), // could not sign in with verification on
    env: SMTP_ENV.filter((k) => process.env[k]), // environment variables override the saved values
    effective: cfg ? { host: cfg.host, port: cfg.port, user: cfg.user, from: cfg.from, fromName: cfg.fromName } : null,
    contactTo: contactEmail()
  };
}
function saveMailSettings(body, user) {
  const s = (v, max) => (typeof v === "string" ? v.trim() : "").slice(0, max + 1);
  const host = s(body.host, 253);
  if (!/^[A-Za-z0-9.-]{1,253}$/.test(host) || host.startsWith(".") || host.endsWith(".")) throw httpError(400, "SMTP sunucusu geçersiz (örn. smtp.gmail.com).");
  const port = Number(body.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw httpError(400, "Port 1–65535 arasında olmalı (genelde 465 veya 587).");
  const login = s(body.user, 200);
  if (!login || /[\r\n]/.test(login)) throw httpError(400, "Kullanıcı adı gerekli (genelde e-posta adresinin kendisi).");
  const from = s(body.from, 120) || (EMAIL_RE.test(login) ? login : "");
  if (!EMAIL_RE.test(from)) throw httpError(400, "Gönderen adresi geçerli bir e-posta olmalı.");
  const secure = ["", "tls", "starttls"].includes(body.secure) ? body.secure : "";
  const fromName = s(body.fromName, 80).replace(/[\r\n"<>]/g, "") || DEFAULT_SENDER;
  const old = readMailFile();
  const pass = typeof body.pass === "string" && body.pass ? body.pass : mailPass(old);
  if (!pass) throw httpError(400, "Şifre gerekli (Gmail için uygulama şifresi).");
  if (pass.length > 500 || /[\r\n]/.test(pass)) throw httpError(400, "Şifre geçersiz.");
  const next = { host, port, user: login, pass, from, fromName };
  if (secure) next.secure = secure;
  if (old.insecureTls === true) next.insecureTls = true;
  next.updated = new Date().toISOString();
  next.updatedBy = user;
  writeMailFile(next);
  console.log(`E-posta ayarları kaydedildi: ${login} (${host}:${port}) — ${user}`);
}
// Start-up: encrypt a plain password left by older versions / --set-mail
function encryptMailPassword() {
  const c = readMailFile();
  if (c.pass && !isEnc(c.pass)) { writeMailFile(c); console.log("E-posta şifresi şifrelendi (data/mail.json)."); }
}

// ---------- Blocked IPs (admin panel → Engellenen IP'ler) ----------
// 1) fail2ban on the host (Linux): "fail2ban-client status [jail]" lists the jails and their banned IPs,
//    "fail2ban-client set <jail> unbanip <ip>" lifts a ban. fail2ban needs root: run the server as root or
//    set FAIL2BAN_SUDO=1 with a sudoers rule for fail2ban-client. FAIL2BAN_CLIENT = path of the command.
// 2) The site's own temporary blocks (wrong logins / login codes, form and upload limits), kept in memory.
const F2B_CLIENT = process.env.FAIL2BAN_CLIENT || "fail2ban-client";
const F2B_SUDO = process.env.FAIL2BAN_SUDO === "1";
const JAIL_RE = /^[A-Za-z0-9_.@-]{1,64}$/;
const validBanIp = (ip) => {
  if (typeof ip !== "string") return false;
  const [addr, bits, extra] = ip.split("/");
  if (extra !== undefined || !require("net").isIP(addr)) return false;
  return bits === undefined || (/^\d{1,3}$/.test(bits) && Number(bits) <= (addr.includes(":") ? 128 : 32));
};
function f2b(args) {
  const [cmd, list] = F2B_SUDO ? ["sudo", ["-n", F2B_CLIENT, ...args]] : [F2B_CLIENT, args];
  return new Promise((resolve, reject) => {
    require("child_process").execFile(cmd, list, { timeout: 15000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (!err) return resolve(String(stdout));
      const text = String(stderr || stdout || err.message).trim();
      let msg;
      if (err.code === "ENOENT") msg = process.platform === "win32"
        ? "fail2ban yalnızca Linux sunucularda çalışır; bu bilgisayar Windows olduğu için fail2ban listesi boş. Site Linux sunucuya taşındığında burada görünür. Aşağıdaki \"Sitenin kendi engelleri\" Windows'ta da çalışır."
        : "fail2ban bu sunucuda kurulu değil (fail2ban-client bulunamadı). Kurulum: sudo apt install fail2ban";
      else if (/permission|izin|denied|password is required|sudo/i.test(text)) msg = "fail2ban'a erişim yetkisi yok. Sunucuyu root olarak çalıştırın ya da FAIL2BAN_SUDO=1 ile sudo kuralı tanımlayın.";
      else if (/not running|connect|socket/i.test(text)) msg = "fail2ban servisi çalışmıyor (fail2ban-server).";
      else msg = "fail2ban hatası: " + text.slice(0, 300);
      reject(httpError(502, msg));
    });
  });
}
// "|- Jail list:\tsshd, nginx" / "`- Banned IP list:\t1.2.3.4 5.6.7.8"
const f2bField = (out, label) => {
  const m = new RegExp(`${label}:\\s*(.*)$`, "mi").exec(out);
  return m ? m[1].trim() : "";
};
function parseJails(out) {
  return f2bField(out, "Jail list").split(/[,\s]+/).filter((j) => JAIL_RE.test(j));
}
function parseJail(name, out) {
  const num = (label) => Number(f2bField(out, label)) || 0;
  return {
    name,
    banned: f2bField(out, "Banned IP list").split(/\s+/).filter(validBanIp),
    currentlyFailed: num("Currently failed"),
    totalFailed: num("Total failed"),
    currentlyBanned: num("Currently banned"),
    totalBanned: num("Total banned")
  };
}
async function fail2banStatus() {
  try {
    const jails = parseJails(await f2b(["status"]));
    const list = [];
    for (const j of jails) list.push(parseJail(j, await f2b(["status", j])));
    return { available: true, jails: list };
  } catch (err) {
    return { available: false, error: err.message, jails: [] };
  }
}
// The site's own blocks: only entries that are blocking right now
const APP_LIMITS = [
  { key: "login", label: "Yönetici girişi (hatalı şifre / giriş kodu)", map: () => failures, max: 5 },
  { key: "register", label: "Kayıt formu (çok fazla kayıt)", map: () => regsByIp, max: 20 },
  { key: "contact", label: "İletişim formu (çok fazla mesaj)", map: () => contactByIp, max: 5 },
  { key: "cancel", label: "Kayıt iptali (çok fazla deneme)", map: () => cancelByIp, max: 10 },
  { key: "lookup", label: "Kayıtlarım sorgusu (çok fazla deneme)", map: () => lookupByIp, max: 30 },
  { key: "upload", label: "Galeri yükleme (çok fazla fotoğraf)", map: () => uploadsByIp, max: 300 }
];
function appBlocks() {
  const now = Date.now();
  const out = [];
  APP_LIMITS.forEach((l) => l.map().forEach((v, ip) => {
    if (v.until > now && v.count >= l.max) out.push({ kind: l.key, label: l.label, ip, count: v.count, until: new Date(v.until).toISOString() });
  }));
  return out.sort((a, b) => a.until.localeCompare(b.until));
}
async function bansApi(req, res, pathname, session) {
  if (pathname === "/api/bans" && req.method === "GET") {
    return send(res, 200, { fail2ban: await fail2banStatus(), app: appBlocks() });
  }
  if (pathname === "/api/bans/unban" && req.method === "POST") {
    const body = await readJson(req, 4096);
    if (!validBanIp(body.ip)) throw httpError(400, "Geçersiz IP adresi");
    if (body.source === "app") {
      const l = APP_LIMITS.find((x) => x.key === body.kind);
      if (!l) throw httpError(400, "Geçersiz engel türü");
      l.map().delete(body.ip);
      console.log(`Engel kaldırıldı (${l.key}): ${body.ip} — ${session.user}`);
    } else if (body.source === "fail2ban") {
      if (typeof body.jail !== "string" || !JAIL_RE.test(body.jail)) throw httpError(400, "Geçersiz jail adı");
      await f2b(["set", body.jail, "unbanip", body.ip]);
      console.log(`fail2ban engeli kaldırıldı (${body.jail}): ${body.ip} — ${session.user}`);
    } else {
      throw httpError(400, "Geçersiz istek");
    }
    return send(res, 200, { fail2ban: await fail2banStatus(), app: appBlocks() });
  }
  return null;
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
// Documents attached to corporate pages (KVKK, bylaws, license, pre-license): public files in dosyalar/kurumsal/
const DOC_DIR = path.join(ROOT, "dosyalar", "kurumsal");
const DOC_TYPES = ["pdf", "doc", "docx", "odt", "jpg", "jpeg", "png"];
const DOC_PATH_RE = /^dosyalar\/kurumsal\/[a-z0-9-]+\.(pdf|docx?|odt|jpe?g|png)$/;
async function uploadDoc(req) {
  const q = new URL(req.url, "http://localhost").searchParams;
  const name = (q.get("name") || "").trim().slice(0, 120);
  const ext = (name.split(".").pop() || "").toLowerCase();
  if (!name || !DOC_TYPES.includes(ext)) throw httpError(400, "Bu dosya türü eklenemez. İzin verilenler: PDF, Word (DOC, DOCX), OpenOffice (ODT), JPG, PNG.");
  const buf = await readRaw(req, MAX_FILE);
  if (!buf.length) throw httpError(400, "Dosya boş");
  if (!FILE_TYPES[ext].check(buf)) throw httpError(400, `Dosyanın içeriği .${ext} uzantısıyla uyuşmuyor`);
  fs.mkdirSync(DOC_DIR, { recursive: true });
  const file = `${slugName(name.replace(/\.[^.]*$/, ""))}-${newId()}.${ext === "jpeg" ? "jpg" : ext}`;
  fs.writeFileSync(path.join(DOC_DIR, file), buf);
  return { path: `dosyalar/kurumsal/${file}`, size: buf.length };
}
const publicPath = (f) => `dosyalar/${f.id}-${slugName(f.name.replace(/\.[^.]*$/, ""))}.${f.ext}`;

// Raw request body (the file itself, not JSON)
function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        if (size - c.length <= limit) { chunks.length = 0; reject(httpError(413, "Dosya 20 MB'tan büyük")); }
        if (size > limit * 4) req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => { if (size <= limit) resolve(Buffer.concat(chunks)); });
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
    const admins = readAdmins();
    const body = await readJson(req, 4096);
    const user = typeof body.user === "string" ? body.user.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!admins.length) {
      if (!isDefaultLogin(user, password)) {
        const cur = failures.get(ip);
        failures.set(ip, { count: cur && cur.until > Date.now() ? cur.count + 1 : 1, until: Date.now() + 15 * 60 * 1000 });
        return send(res, 401, { error: "Kullanıcı adı veya şifre hatalı" });
      }
      failures.delete(ip);
      const token = crypto.randomBytes(32).toString("hex");
      sessions.set(token, { user: DEFAULT_USER, setup: true, expires: Date.now() + SESSION_MS });
      console.log(`İlk kurulum: admin/admin ile giriş yapıldı (${ip}). Bir yönetici eklenince bu hesap silinecek.`);
      return send(res, 200, { user: DEFAULT_USER, setup: true }, { "Set-Cookie": cookie(token, SESSION_MS / 1000) });
    }
    // user name or e-mail (board members sign in with their e-mail)
    const admin = findAdmin(admins, user) || admins.find((a) => a.email && a.email.toLowerCase() === user.toLowerCase()) || null;
    if (!checkPassword(admin, password)) {
      const cur = failures.get(ip);
      const count = cur && cur.until > Date.now() ? cur.count + 1 : 1;
      failures.set(ip, { count, until: Date.now() + 15 * 60 * 1000 });
      return send(res, 401, { error: "Kullanıcı adı veya şifre hatalı" });
    }
    // E-mail verification (two-step login) is on only when the mail server settings are saved AND
    // confirmed (a test e-mail went through). Off: user name + password are enough.
    if (!mailVerified()) {
      failures.delete(ip);
      const token = crypto.randomBytes(32).toString("hex");
      sessions.set(token, { user: admin.user, expires: Date.now() + SESSION_MS });
      return send(res, 200, { user: admin.user }, { "Set-Cookie": cookie(token, SESSION_MS / 1000) });
    }
    // On: nobody gets in without the code sent to their e-mail
    if (!admin.email) {
      return send(res, 403, { error: "Hesabınızda e-posta adresi yok, bu yüzden doğrulama kodu gönderilemiyor. Başka bir yöneticiden Yöneticiler bölümünde e-posta adresinizi eklemesini isteyin." });
    }
    const { id, code } = newChallenge(admin.user);
    try {
      await smtpSend(mailConfig(), {
        to: admin.email,
        subject: `Yönetim paneli giriş kodu: ${code}`,
        text: `Yönetim paneline giriş kodunuz: ${code}

Kod 10 dakika geçerlidir. Bu girişi siz yapmadıysanız şifrenizi hemen değiştirin.

Kullanıcı: ${admin.user}
Tarih: ${new Date().toLocaleString("tr-TR")}`
      });
    } catch (err) {
      challenges.delete(id);
      console.error(`Giriş kodu e-postası gönderilemedi (${admin.user}):`, err.message);
      return send(res, 502, { error: "Doğrulama kodu e-postası gönderilemedi, giriş yapılamıyor. Lütfen biraz sonra tekrar deneyin; sorun sürerse sunucu yöneticisine bildirin." });
    }
    return send(res, 200, { code: true, challenge: id, to: maskEmail(admin.email), via: "mail" });
  }

  if (pathname === "/api/login/verify" && req.method === "POST") {
    const body = await readJson(req, 1024);
    const c = typeof body.challenge === "string" ? challenges.get(body.challenge) : null;
    if (!c || c.expires < Date.now()) {
      if (c) challenges.delete(body.challenge);
      return send(res, 401, { error: "Kodun süresi doldu. Lütfen tekrar giriş yapın.", restart: true });
    }
    const given = typeof body.code === "string" ? body.code.replace(/\s/g, "") : "";
    const ok = given.length === 6 && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(c.code));
    if (!ok) {
      c.tries++;
      if (c.tries >= CODE_TRIES) {
        // 5 wrong codes: the attempt ends and this address cannot sign in for 15 minutes
        challenges.delete(body.challenge);
        failures.set(ip, { count: 5, until: Date.now() + 15 * 60 * 1000 });
        console.log(`Giriş kodu 5 kez yanlış girildi (${c.user}, ${ip}).`);
        return send(res, 403, { error: "Kod 5 kez yanlış girildi. Yönetim paneline giriş engellendi.", redirect: "index.html" });
      }
      return send(res, 401, { error: `Kod hatalı. Kalan deneme: ${CODE_TRIES - c.tries}`, left: CODE_TRIES - c.tries });
    }
    challenges.delete(body.challenge);
    if (!findAdmin(readAdmins(), c.user)) return send(res, 401, { error: "Hesap bulunamadı.", restart: true });
    failures.delete(ip);
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, { user: c.user, expires: Date.now() + SESSION_MS });
    return send(res, 200, { user: c.user }, { "Set-Cookie": cookie(token, SESSION_MS / 1000) });
  }

  if (pathname === "/api/logout" && req.method === "POST") {
    const s = getSession(req);
    if (s) sessions.delete(s.token);
    return send(res, 200, { ok: true }, { "Set-Cookie": cookie("", 0) });
  }

  // Public pages (icerik.html): decrypted phone / e-mail of the board members
  if (pathname === "/api/people-contacts" && req.method === "GET") return send(res, 200, peopleContacts());

  if (pathname === "/api/contact" && req.method === "POST") {
    const body = await readJson(req, 16 * 1024);
    return send(res, 200, await contact(body, req.socket.remoteAddress));
  }
  if (pathname === "/api/register" && req.method === "POST") {
    const body = await readJson(req, 16 * 1024);
    return send(res, 200, register(body, req.socket.remoteAddress));
  }
  if (pathname === "/api/my-registrations" && req.method === "POST") {
    return send(res, 200, myRegistrations(await readJson(req, 4096), req.socket.remoteAddress));
  }
  if (pathname === "/api/my-registrations/cancel" && req.method === "POST") {
    return send(res, 200, cancelMyRegistration(await readJson(req, 4096), req.socket.remoteAddress));
  }
  if (pathname === "/api/register/cancel" && req.method === "POST") {
    const body = await readJson(req, 4096);
    return send(res, 200, await cancelRegistration(body, req.socket.remoteAddress));
  }

  const session = getSession(req);
  if (pathname.startsWith("/api/gallery/")) {
    const done = await galleryPublic(req, res, pathname, session && !session.setup ? session : null);
    if (done !== null) return done;
  }
  if (!session) return send(res, 401, { error: "Oturum açmanız gerekiyor" });
  if (session.setup && !SETUP_PATHS.has(pathname)) return send(res, 403, { error: "İlk kurulum: önce Yöneticiler bölümünden bir yönetici hesabı ekleyin." });
  if (pathname.startsWith("/api/gallery/")) {
    const done = await galleryAdmin(req, res, pathname);
    if (done !== null) return done;
  }

  if (pathname === "/api/me" && req.method === "GET") {
    if (session.setup) return send(res, 200, { user: session.user, setup: true, email: "" });
    const acc = findAdmin(readAdmins(), session.user);
    return send(res, 200, { user: session.user, email: (acc && acc.email) || "", twoFactor: mailVerified() });
  }

  // Panel access of board members (admin → Yönetim/Denetim Kurulu, Teknik Birim → record editor)
  if (pathname === "/api/member-access" && req.method === "GET") {
    const out = {};
    readAdmins().forEach((a) => { if (a.ref) out[a.ref] = { user: a.user, created: a.created || null, email: !!a.email }; });
    return send(res, 200, { access: out });
  }
  if ((pathname === "/api/member-access/set" || pathname === "/api/member-access/remove") && req.method === "POST") {
    const body = await readJson(req, 4096);
    const ref = `${body.section}:${body.id}`;
    const m = Object.prototype.hasOwnProperty.call(MEMBER_SECTIONS, body.section) ? memberOf(ref) : null;
    if (!m) throw httpError(404, "Kurul üyesi bulunamadı. Önce kaydı kaydedin.");
    const admins = readAdmins();
    const acc = admins.find((a) => a.ref === ref);
    if (pathname === "/api/member-access/remove") {
      if (!acc) return send(res, 200, { ok: true });
      if (admins.length < 2) throw httpError(400, "Son yönetici hesabı kaldırılamaz.");
      writeAdmins(admins.filter((a) => a !== acc));
      dropUserSessions(acc.user);
      console.log(`Panel erişimi kaldırıldı: ${acc.user} (${MEMBER_SECTIONS[m.section]}) — ${session.user}`);
      return send(res, 200, { ok: true });
    }
    const email = typeof m.item.email === "string" ? m.item.email.trim().toLowerCase() : "";
    if (!EMAIL_RE.test(email)) throw httpError(400, "Panel erişimi için kurul üyesinin e-posta adresi olmalı (giriş kodu bu adrese gönderilir).");
    const clash = admins.find((a) => a !== acc && (a.user.toLowerCase() === email || (a.email || "").toLowerCase() === email));
    if (clash) throw httpError(409, `Bu e-posta adresi zaten "${clash.user}" hesabında kullanılıyor.`);
    const pw = newPasswordFields(body.password);
    if (acc) {
      Object.assign(acc, pw, { email, name: m.item.name });
      if (acc.user !== email) { renameSessions(acc.user, email); acc.user = email; }
      dropUserSessions(acc.user); // new password: the member signs in again
    } else {
      admins.push({ user: email, email, ...pw, ref, name: m.item.name, created: new Date().toISOString(), createdBy: session.user });
    }
    writeAdmins(admins);
    console.log(`Panel erişimi ${acc ? "güncellendi" : "verildi"}: ${email} (${MEMBER_SECTIONS[m.section]}) — ${session.user}`);
    return send(res, 200, { ok: true, user: email });
  }

  // Admin accounts (admin → Yöneticiler)
  if (pathname.startsWith("/api/admins")) {
    const admins = readAdmins();
    if (pathname === "/api/admins" && req.method === "GET") return send(res, 200, { admins: admins.map(publicAdmin), me: session.user });
    if (req.method !== "POST") return send(res, 404, { error: "Bulunamadı" });
    const body = await readJson(req, 4096);
    const dropSessions = (name, keep) => sessions.forEach((s, t) => {
      if (s.user.toLowerCase() === name.toLowerCase() && t !== keep) sessions.delete(t);
    });
    if (pathname === "/api/admins/add") {
      const user = validUser(body.user);
      if (findAdmin(admins, user)) throw httpError(409, "Bu kullanıcı adı zaten var.");
      const email = validEmail(body.email);
      admins.push({ user, email, ...newPasswordFields(body.password), created: new Date().toISOString(), createdBy: session.setup ? "ilk kurulum" : session.user });
      writeAdmins(admins);
      if (session.setup) {
        sessions.forEach((x, t) => { if (x.setup) sessions.delete(t); }); // admin/admin is removed
        console.log(`İlk yönetici eklendi: ${user}. admin/admin hesabı silindi.`);
        return send(res, 200, { admins: admins.map(publicAdmin), me: "", setupDone: true }, { "Set-Cookie": cookie("", 0) });
      }
      return send(res, 200, { admins: admins.map(publicAdmin), me: session.user });
    }
    const target = findAdmin(admins, body.user);
    if (!target) throw httpError(404, "Yönetici bulunamadı.");
    const self = target.user.toLowerCase() === session.user.toLowerCase();
    if (pathname === "/api/admins/password") {
      // own password: the current one is required; another admin's: reset
      if (self && !checkPassword(target, typeof body.current === "string" ? body.current : "")) throw httpError(400, "Mevcut şifreniz hatalı.");
      Object.assign(target, newPasswordFields(body.password));
      writeAdmins(admins);
      dropSessions(target.user, self ? session.token : null); // sign out the account's other sessions
      return send(res, 200, { admins: admins.map(publicAdmin), me: session.user });
    }
    if (pathname === "/api/admins/email") {
      if (target.ref) throw httpError(400, "Bu hesabın e-postası kurul kaydından gelir; kurul üyesinin kaydını düzenleyin.");
      target.email = validEmail(body.email);
      writeAdmins(admins);
      return send(res, 200, { admins: admins.map(publicAdmin), me: session.user });
    }
    if (pathname === "/api/admins/delete") {
      if (self) throw httpError(400, "Kendi hesabınızı silemezsiniz.");
      if (admins.length < 2) throw httpError(400, "Son yönetici silinemez.");
      const left = admins.filter((u) => u !== target);
      writeAdmins(left);
      dropSessions(target.user, null);
      return send(res, 200, { admins: left.map(publicAdmin), me: session.user });
    }
    return send(res, 404, { error: "Bulunamadı" });
  }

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
      await smtpSend(cfg, { to, subject: "Manisa Dağcılık: deneme e-postası", text: "Bu bir deneme e-postasıdır. İletişim formu mesajları bu adrese gelecek." });
      return send(res, 200, { ok: true, to });
    } catch (err) {
      return send(res, 502, { error: "Gönderilemedi: " + err.message });
    }
  }
  // E-mail service settings (admin → E-posta Ayarları)
  if (pathname === "/api/mail-settings" && req.method === "GET") return send(res, 200, mailSettingsView());
  if (pathname === "/api/mail-settings" && req.method === "PUT") {
    saveMailSettings(await readJson(req, 8192), session.user);
    return send(res, 200, mailSettingsView());
  }
  if (pathname === "/api/mail-settings/delete" && req.method === "POST") {
    fs.rmSync(MAIL_FILE, { force: true });
    console.log(`E-posta ayarları silindi — ${session.user}`);
    return send(res, 200, mailSettingsView());
  }
  if (pathname === "/api/mail-settings/test" && req.method === "POST") {
    const body = await readJson(req, 4096);
    const cfg = mailConfig();
    if (!cfg) return send(res, 400, { error: "E-posta ayarı yapılmamış." });
    const me = findAdmin(readAdmins(), session.user);
    const to = typeof body.to === "string" && body.to.trim() ? validEmail(body.to) : (me && me.email) || contactEmail();
    if (!to) return send(res, 400, { error: "Deneme için bir alıcı adresi yazın." });
    try {
      await smtpSend(cfg, { to, subject: "Manisa Dağcılık: e-posta ayarı denemesi", text: `Bu bir deneme e-postasıdır. Yönetim panelindeki e-posta ayarları çalışıyor.\n\nGönderen hesap: ${cfg.user} (${cfg.host}:${cfg.port})\nDeneyen: ${session.user}\nTarih: ${new Date().toLocaleString("tr-TR")}` });
      // confirmed: from now on the login asks for the e-mailed code
      const c = readMailFile();
      if (c.verified !== true) console.log(`E-posta ayarları onaylandı (deneme e-postası: ${to}). Girişte e-posta doğrulama kodu artık zorunlu — ${session.user}`);
      writeMailFile({ ...c, verified: true, verifiedAt: new Date().toISOString(), verifiedBy: session.user });
      return send(res, 200, { ok: true, to, view: mailSettingsView() });
    } catch (err) {
      return send(res, 502, { error: "Gönderilemedi: " + err.message });
    }
  }

  if (pathname.startsWith("/api/bans")) {
    const done = await bansApi(req, res, pathname, session);
    if (done !== null) return done;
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
  if (pathname === "/api/equipment" && req.method === "GET") return send(res, 200, readEquipment());
  if (pathname === "/api/equipment/items" && req.method === "PUT") return send(res, 200, saveEquipmentItems(await readJson(req, 512 * 1024)));
  if (pathname === "/api/equipment/loans" && req.method === "PUT") return send(res, 200, saveEquipmentLoans(await readJson(req, 512 * 1024)));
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
    // a list without "published" (panel opened before this feature) keeps each activity's current state
    const was = new Map(readEvents().map((e) => [e.id, e.published]));
    body.forEach((e) => {
      if (e && typeof e === "object" && typeof e.published !== "boolean") e.published = was.get(e.id) === true;
    });
    try { list = body.map(cleanEvent); } catch (err) { return send(res, 400, { error: err.message }); }
    writeEvents(list);
    return send(res, 200, { ok: true, events: readEvents() });
  }
  if (pathname === "/api/events" && req.method === "GET") return send(res, 200, { events: readEvents() });

  if (pathname === "/api/content" && req.method === "GET") return send(res, 200, { content: readContent() });

  const m = /^\/api\/content\/([A-Za-z]+)$/.exec(pathname);
  if (m && req.method === "PUT") {
    const section = Object.prototype.hasOwnProperty.call(CONTENT_SCHEMA, m[1]) && CONTENT_SCHEMA[m[1]];
    if (!section) return send(res, 404, { error: "Bölüm bulunamadı" });
    const body = await readJson(req, 4 * 1024 * 1024);
    if (!Array.isArray(body) || body.length > 2000) return send(res, 400, { error: "Liste bekleniyor" });
    if (section.single && body.length > 1) return send(res, 400, { error: "Bu bölümde tek kayıt olabilir" });
    let list;
    try { list = body.map((it, i) => cleanItem(section, it, i)); } catch (err) { return send(res, 400, { error: err.message }); }
    writeContent(m[1], list);
    if (Object.prototype.hasOwnProperty.call(MEMBER_SECTIONS, m[1])) syncMemberAccounts();
    return send(res, 200, { ok: true, items: list });
  }

  if (pathname === "/api/upload-doc" && req.method === "POST") return send(res, 200, await uploadDoc(req));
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
// Only these are served: the pages in the project root and the public folders. Everything else
// (data/, server.js, notes, working material, README, start script…) is never served.
// (compared in lower case: Windows/macOS file names are case-insensitive)
const PUBLIC_DIRS = new Set(["css", "js", "img", "dosyalar"]);
// Pages: scripts only from this site, no framing by other sites (clickjacking), no plugins
const PAGE_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
  "connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

function serveStatic(req, res, pathname) {
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method Not Allowed");
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return send(res, 400, "Bad Request"); }
  if (rel.includes("\0")) return send(res, 400, "Bad Request");
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.normalize(path.join(ROOT, rel));
  const parts = path.relative(ROOT, file).split(path.sep);
  const top = parts[0].toLowerCase();
  const allowed = parts.length === 1 ? /\.html$/i.test(top) : PUBLIC_DIRS.has(top);
  if (!file.startsWith(ROOT + path.sep) || !allowed || parts.some((p) => p.startsWith("."))) {
    return send(res, 404, "Not Found");
  }
  const ext = path.extname(file).toLowerCase();
  const type = MIME[ext];
  fs.stat(file, (err, st) => {
    if (err || !st.isFile() || !type) return send(res, 404, "Not Found");
    const inDocs = top === "dosyalar"; // admin uploads made public
    res.writeHead(200, {
      ...(inDocs && !/\.(pdf|jpe?g|png|webp|gif|txt|csv)$/i.test(file) ? { "Content-Disposition": "attachment" } : {}),
      ...(inDocs && ext !== ".pdf" ? { "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'" } : {}),
      ...(ext === ".html" ? { "Content-Security-Policy": PAGE_CSP, "X-Frame-Options": "DENY" } : {}),
      ...(ext === ".svg" ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" } : {}),
      "Content-Type": type,
      "Content-Length": st.size,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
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
    send(res, err.status || 500, { error: err.status ? err.message : "Sunucu hatası" }, err.status === 413 ? { Connection: "close" } : {});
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
    // expired entries of the in-memory limits / sessions / login codes (keeps memory bounded)
    const prune = () => {
      const now = Date.now();
      [failures, regsByIp, contactByIp, uploadsByIp, cancelByIp, lookupByIp].forEach((m) => m.forEach((v, k) => { if (!(v.until > now)) m.delete(k); }));
      sessions.forEach((s, k) => { if (s.expires < now) sessions.delete(k); });
      challenges.forEach((c, k) => { if (c.expires < now) challenges.delete(k); });
    };
    setInterval(prune, 10 * 60 * 1000).unref();
    const purge = () => {
      try { purgePastPersonalData(); } catch (err) { console.error("Kişisel veri temizliği başarısız:", err.message); }
      try { purgeExpiredPending(); } catch (err) { console.error("Onay bekleyen fotoğraf temizliği başarısız:", err.message); }
    };
    try { encryptStoredContacts(); } catch (err) { console.error("İletişim bilgileri şifrelenemedi:", err.message); }
    try { seedHomeSections(); } catch (err) { console.error("Ana sayfa bölümleri hazırlanamadı:", err.message); }
    try { encryptMailPassword(); } catch (err) { console.error("E-posta şifresi şifrelenemedi:", err.message); }
    purge();
    setInterval(purge, 60 * 60 * 1000).unref();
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
    if (!readAdmins().length) {
      console.log("");
      console.log("İlk kurulum: henüz yönetici yok. login.html'de admin / admin ile girip Yöneticiler'den kendi hesabınızı ekleyin.");
      console.log("İlk yönetici eklenince admin/admin hesabı silinir; sonra yalnızca eklenen yöneticiler giriş yapabilir.");
    }
  });
});
