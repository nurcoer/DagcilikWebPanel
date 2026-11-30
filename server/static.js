// Static files: the pages in the project root and the public folders.
"use strict";
const fs = require("fs");
const path = require("path");
const { ROOT } = require("./config");
const { send } = require("./lib/http");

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
// (data/, server.js, server/, notes, working material, README, start script…) is never served.
// (compared in lower case: Windows/macOS file names are case-insensitive)
// admin/: the sections of the admin panel (admin.html loads them; they hold no data, only markup)
const PUBLIC_DIRS = new Set(["css", "js", "img", "dosyalar", "admin"]);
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

module.exports = { serveStatic };
