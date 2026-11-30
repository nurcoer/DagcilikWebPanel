// Site content: every section of js/content-schema.js (board, news, blog, corporate pages, home page…),
// saved to js/content-data.js. Admin panel → the sections in the menu (js/admin/content.js).
// Phone and e-mail of the board, audit board and technical unit are stored encrypted in
// js/content-data.js (lib/secret.js). The server decrypts them: the panel gets them from /api/content,
// the public pages from /api/people-contacts.
"use strict";
const fs = require("fs");
const path = require("path");
const { ROOT, BACKUP_DIR } = require("../config");
const { send, readJson } = require("../lib/http");
const { ID_RE, EMAIL_RE, newId, str, langText, date, int } = require("../lib/validate");
const { isEnc, encrypt, decrypt } = require("../lib/secret");
const { writeFileAtomic, readScriptValue, writeDataFile } = require("../lib/storage");
const { DOC_PATH_RE } = require("./uploads");

const { CONTENT_SCHEMA } = require(path.join(ROOT, "js", "content-schema.js"));
const CONTENT_FILE = path.join(ROOT, "js", "content-data.js");
const SECRET_SECTIONS = ["board", "audit", "technical"];
const SECRET_FIELDS = ["phone", "email"];

// ---------- Encrypted contact details ----------
let contentWarned = false;
function mapSecrets(all, fn) {
  SECRET_SECTIONS.forEach((k) => (Array.isArray(all[k]) ? all[k] : []).forEach((it) => {
    SECRET_FIELDS.forEach((f) => { if (typeof it[f] === "string" && it[f]) it[f] = fn(it[f]); });
  }));
  return all;
}
const encryptSecrets = (all) => mapSecrets(all, (v) => (isEnc(v) ? v : encrypt(v)));
const decryptSecrets = (all) => mapSecrets(all, (v) => {
  if (!isEnc(v)) return v;
  try { return decrypt(v); } catch {
    if (!contentWarned) console.error("Uyarı: kurul üyelerinin bazı iletişim bilgileri çözülemedi (şifreleme anahtarı farklı).");
    contentWarned = true;
    return v; // left encrypted: written back unchanged
  }
});

// ---------- Reading / writing ----------
const parseContent = (file) => readScriptValue(file, "siteContent");
const contentSource = (all) =>
  "// Site içerikleri (yönetim paneli bölümleri). admin.html (node server.js) bu dosyayı yeniden yazar.\n" +
  "// Alanların açıklaması: js/content-schema.js. Kurul üyelerinin telefon ve e-postaları şifrelidir (enc:v1:…).\n" +
  "const siteContent = " + JSON.stringify(all, null, 2) + ";\n";

// Decrypted content (for the server and the panel)
function readContent() {
  const out = {};
  if (fs.existsSync(CONTENT_FILE)) {
    const data = parseContent(CONTENT_FILE);
    Object.keys(CONTENT_SCHEMA).forEach((k) => { out[k] = Array.isArray(data && data[k]) ? data[k] : []; });
  } else {
    Object.keys(CONTENT_SCHEMA).forEach((k) => { out[k] = []; });
  }
  return decryptSecrets(out);
}
function writeContent(key, list) {
  const all = readContent();
  all[key] = JSON.parse(JSON.stringify(list)); // the caller keeps the plain list for its reply
  writeDataFile(CONTENT_FILE, contentSource(encryptSecrets(all)));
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

// First "E-posta" entry under admin → İletişim Bilgileri: contact form messages go there
function contactEmail() {
  const item = (readContent().contact || []).find((c) => c.type === "email" && EMAIL_RE.test(c.value));
  return item ? item.value : "";
}

// ---------- Start-up tasks ----------
// The home page sections (cover, about, safety rules, basic gear) start with the texts the page had
// before they became editable (js/common/i18n.js), so the panel shows them ready to edit.
// Only sections missing from content-data.js are filled; an emptied section stays empty.
function seedHomeSections() {
  if (!fs.existsSync(CONTENT_FILE)) return;
  let raw;
  try { raw = parseContent(CONTENT_FILE) || {}; } catch { return; }
  const missing = ["homeHero", "homeAbout", "safety", "basicGear"].filter((k) => !Array.isArray(raw[k]));
  if (!missing.length) return;
  let tr;
  try { tr = readScriptValue(path.join(ROOT, "js", "common", "i18n.js"), "translations"); } catch { return; }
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

// Encrypt plain phone / e-mail values left from older versions, also in the backups
function encryptStoredContacts() {
  const hasPlain = (data) => SECRET_SECTIONS.some((k) => (Array.isArray(data && data[k]) ? data[k] : [])
    .some((it) => SECRET_FIELDS.some((f) => typeof it[f] === "string" && it[f] && !isEnc(it[f]))));
  const files = [CONTENT_FILE].concat(fs.existsSync(BACKUP_DIR)
    ? fs.readdirSync(BACKUP_DIR).filter((f) => /^content-data-.*\.js$/.test(f)).map((f) => path.join(BACKUP_DIR, f)) : []);
  let n = 0;
  files.forEach((file) => {
    if (!fs.existsSync(file)) return;
    let data;
    try { data = parseContent(file); } catch { return; }
    if (!data || !hasPlain(data)) return;
    writeFileAtomic(file, contentSource(encryptSecrets(data)));
    n++;
  });
  if (n) console.log(`Kurul üyelerinin telefon/e-posta bilgileri şifrelendi (${n} dosya, yedekler dahil).`);
}

// ---------- Validation of one record (fields from js/content-schema.js) ----------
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
      if (s && !EMAIL_RE.test(s)) throw new Error(`${label} geçersiz`);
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

// ---------- Routes ----------
// Public pages (icerik.html): decrypted phone / e-mail of the board members
async function publicRoutes(req, res, pathname) {
  if (pathname === "/api/people-contacts" && req.method === "GET") return send(res, 200, peopleContacts());
  return null;
}

async function adminRoutes(req, res, pathname) {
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
    // board sections: their members' panel accounts follow the records (required here, not at the top:
    // auth/members.js itself reads the content through this module)
    const members = require("../auth/members");
    if (members.isMemberSection(m[1])) members.syncMemberAccounts();
    return send(res, 200, { ok: true, items: list });
  }
  return null;
}

module.exports = { readContent, contactEmail, seedHomeSections, encryptStoredContacts, publicRoutes, adminRoutes };
