// Uploads from the panel's editors: photos of activities / content (img/faaliyetler, img/icerik) and
// documents attached to corporate pages (KVKK, bylaws, license, pre-license: dosyalar/kurumsal/).
"use strict";
const fs = require("fs");
const path = require("path");
const { ROOT } = require("../config");
const { send, readJson, readRaw, query, httpError } = require("../lib/http");
const { newId } = require("../lib/validate");
const { FILE_TYPES, MAX_FILE, slugName } = require("./files");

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
  if (!IMAGE_TYPES[ext]) throw httpError(400, "Sadece JPG, PNG, WEBP veya GIF yüklenebilir");
  const buf = Buffer.from(typeof body.data === "string" ? body.data : "", "base64");
  if (!buf.length || buf.length > 6 * 1024 * 1024) throw httpError(400, "Dosya boş veya 6 MB'tan büyük");
  if (!IMAGE_TYPES[ext](buf)) throw httpError(400, "Dosya içeriği bir resim değil");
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

// ---------- Documents of the corporate pages ----------
const DOC_DIR = path.join(ROOT, "dosyalar", "kurumsal");
const DOC_TYPES = ["pdf", "doc", "docx", "odt", "jpg", "jpeg", "png"];
const DOC_PATH_RE = /^dosyalar\/kurumsal\/[a-z0-9-]+\.(pdf|docx?|odt|jpe?g|png)$/; // also checked in saved content

async function uploadDoc(req) {
  const name = (query(req).get("name") || "").trim().slice(0, 120);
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

async function routes(req, res, pathname) {
  if (req.method !== "POST") return null;
  if (pathname === "/api/upload-doc") return send(res, 200, await uploadDoc(req));
  if (pathname === "/api/upload") return send(res, 200, { path: saveUpload(await readJson(req, 9 * 1024 * 1024)) });
  return null;
}

module.exports = { DOC_PATH_RE, routes };
