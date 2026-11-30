// Gallery (photos per activity, uploaded by participants via a QR link; admin panel → Galeri).
// Public list (approved only): js/gallery-data.js   { "<eventId>": [{ id, src, thumb, by?, at, admin? }] }
// Private upload links: data/gallery-links.json      { "<eventId>": { token, open, created } }
// Waiting for approval: data/gallery-pending.json    { "<eventId>": [{ id, by?, at }] }
// Participant photos wait in data/galeri-bekleyen/<event>/ (never served as static files);
// approving moves them to img/galeri/<event>/.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { ROOT, DATA_DIR, PUBLIC_URL } = require("../config");
const { send, readJson, query, httpError } = require("../lib/http");
const { ID_RE, newId, localToday, addDays } = require("../lib/validate");
const { readJsonFile, writeJsonFile, writeFileAtomic, readScriptValue, writeDataFile } = require("../lib/storage");
const limits = require("../lib/limits");
const { readEvents, findEvent, findPublicEvent } = require("./events");

const GALLERY_FILE = path.join(ROOT, "js", "gallery-data.js");
const LINKS_FILE = path.join(DATA_DIR, "gallery-links.json");
const PENDING_DIR = path.join(DATA_DIR, "galeri-bekleyen");
const PENDING_FILE = path.join(DATA_DIR, "gallery-pending.json");
const GALLERY_DIR = path.join(ROOT, "img", "galeri");
const MAX_PHOTOS_PER_EVENT = 3000;
const MAX_UPLOADS_PER_HOUR = 300; // per address, with a QR link

// ---------- Files ----------
function readGallery() {
  if (!fs.existsSync(GALLERY_FILE)) return {};
  const g = readScriptValue(GALLERY_FILE, "gallery");
  return g && typeof g === "object" ? g : {};
}
// backup: false for uploads (no backup per photo)
function writeGallery(g, backup) {
  const src = "// Galeri fotoğrafları (faaliyet id → fotoğraflar). server.js yazar; elle düzenlemeyin.\n" +
    "const gallery = " + JSON.stringify(g, null, 1) + ";\n";
  if (backup) return writeDataFile(GALLERY_FILE, src);
  writeFileAtomic(GALLERY_FILE, src);
}
const readLinks = () => readJsonFile(LINKS_FILE, {});
const writeLinks = (l) => writeJsonFile(LINKS_FILE, l, 2);
const readPending = () => readJsonFile(PENDING_FILE, {});
const writePending = (p) => writeJsonFile(PENDING_FILE, p);

function tokenOk(eventId, token) {
  const link = readLinks()[eventId];
  if (!link || typeof token !== "string" || token.length !== link.token.length) return null;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(link.token)) ? link : null;
}
const isJpeg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const photoPaths = (eventId, id) => ({ src: `img/galeri/${eventId}/${id}.jpg`, thumb: `img/galeri/${eventId}/${id}-k.jpg` });

// Photos arrive already resized/re-encoded to JPEG in the browser (js/common/image-resize.js),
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

  const dir = path.join(GALLERY_DIR, eventId);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${id}.jpg`), full);
  fs.writeFileSync(path.join(dir, `${id}-k.jpg`), thumb);
  const photo = { id, ...photoPaths(eventId, id), at, admin: true };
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
      const to = path.join(GALLERY_DIR, eventId);
      fs.mkdirSync(to, { recursive: true });
      fs.renameSync(path.join(from, `${p.id}.jpg`), path.join(to, `${p.id}.jpg`));
      fs.renameSync(path.join(from, `${p.id}-k.jpg`), path.join(to, `${p.id}-k.jpg`));
      const photo = { id: p.id, ...photoPaths(eventId, p.id), at: p.at };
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
  const base = GALLERY_DIR + path.sep;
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

// ---------- Routes ----------
// Public part: check a QR link, upload with it (or as a logged-in admin: session)
async function publicRoutes(req, res, pathname, { ip, session }) {
  if (pathname === "/api/gallery/check" && req.method === "GET") {
    const q = query(req);
    const ev = findPublicEvent(q.get("e"));
    const link = ev && tokenOk(ev.id, q.get("k"));
    if (!link) return send(res, 403, { error: "invalid" });
    if (!link.open) return send(res, 403, { error: "closed" });
    if (uploadsExpired(ev)) return send(res, 403, { error: "expired" });
    return send(res, 200, { id: ev.id, title: ev.title, date: ev.date, image: ev.image, until: pendingUntil(ev) });
  }
  if (pathname === "/api/gallery/upload" && req.method === "POST") {
    if (!session && limits.blocked(limits.uploadsByIp, ip, MAX_UPLOADS_PER_HOUR)) {
      return send(res, 429, { error: "Çok fazla yükleme. Bir süre sonra tekrar deneyin." });
    }
    const body = await readJson(req, 10 * 1024 * 1024);
    const ev = session ? findEvent(body.event) : findPublicEvent(body.event);
    if (!ev) return send(res, session ? 404 : 403, { error: session ? "Faaliyet bulunamadı" : "invalid" });
    if (!session) {
      const link = tokenOk(ev.id, body.token);
      if (!link) return send(res, 403, { error: "invalid" });
      if (!link.open) return send(res, 403, { error: "closed" });
      if (uploadsExpired(ev)) return send(res, 403, { error: "expired" });
      limits.count(limits.uploadsByIp, ip);
    }
    return send(res, 200, { photo: savePhoto(ev.id, body, !!session) });
  }
  return null;
}

// Admin part
async function adminRoutes(req, res, pathname) {
  if (pathname === "/api/gallery/links" && req.method === "GET") {
    return send(res, 200, { links: readLinks(), pending: readPending(), publicUrl: PUBLIC_URL });
  }
  // Preview of a photo waiting for approval (admins only; the folder is not public)
  if (pathname === "/api/gallery/pending-image" && req.method === "GET") {
    const q = query(req);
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

module.exports = { purgeExpiredPending, publicRoutes, adminRoutes };
