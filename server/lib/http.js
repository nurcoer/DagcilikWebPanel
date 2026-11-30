// Request / response helpers used by every API module.
"use strict";

// An error with an HTTP status: the router answers with { error: message } and this status
const httpError = (status, msg) => Object.assign(new Error(msg), { status });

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
    if (!/^application\/json\b/.test(req.headers["content-type"] || "")) return reject(httpError(415, "JSON bekleniyor"));
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      // too big: answer 413 (the rest is read and dropped so the browser gets the reply;
      // a sender that keeps going far beyond the limit is cut off)
      if (size > limit) {
        if (chunks.length || size - c.length <= limit) { chunks.length = 0; reject(httpError(413, "İstek çok büyük")); }
        if (size > limit * 4 + 1024 * 1024) req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      if (size > limit) return;
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
      catch { reject(httpError(400, "Geçersiz JSON")); }
    });
    req.on("error", reject);
  });
}

// Raw request body (an uploaded file itself, not JSON)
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

// Query string parameters of the request
const query = (req) => new URL(req.url, "http://localhost").searchParams;

// Defense in depth against cross-site requests (the cookie is already SameSite=Strict)
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

module.exports = { httpError, send, readJson, readRaw, query, sameOrigin };
