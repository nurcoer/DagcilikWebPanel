// Files (admin panel → Dosyalar).
// Uploaded files are private: data/dosyalar/<id>.<ext>, list in data/files.json.
// "Public" files are also copied to dosyalar/<id>-<name>.<ext> so the site (even on a static host) can link them.
"use strict";
const fs = require("fs");
const path = require("path");
const { ROOT, DATA_DIR } = require("../config");
const { send, readJson, readRaw, query, httpError } = require("../lib/http");
const { newId } = require("../lib/validate");
const { readJsonFile, writeJsonFile } = require("../lib/storage");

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
  const l = readJsonFile(FILES_FILE, []);
  return Array.isArray(l) ? l : [];
}
const writeFilesList = (list) => writeJsonFile(FILES_FILE, list);

const slugName = (s) => {
  const tr = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", Ç: "c", Ğ: "g", İ: "i", I: "i", Ö: "o", Ş: "s", Ü: "u" };
  return s.replace(/[çğıöşüÇĞİIÖŞÜ]/g, (c) => tr[c]).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "dosya";
};
const publicPath = (f) => `dosyalar/${f.id}-${slugName(f.name.replace(/\.[^.]*$/, ""))}.${f.ext}`;

async function uploadFile(req, user) {
  const q = query(req);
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

async function routes(req, res, pathname, { session }) {
  const list = () => readFilesList();
  const byId = (id) => list().find((f) => f.id === id);
  if (pathname === "/api/files" && req.method === "GET") return send(res, 200, { files: list() });
  if (pathname === "/api/files" && req.method === "POST") return send(res, 200, { file: await uploadFile(req, session.user), files: list() });
  if (pathname === "/api/files/raw" && req.method === "GET") {
    const q = query(req);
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

module.exports = { FILE_TYPES, MAX_FILE, slugName, routes };
