// Paths and settings shared by every server module. Values come from the environment (see server.js).
"use strict";
const path = require("path");

const ROOT = path.join(__dirname, ".."); // project folder: the public pages, js/, img/, dosyalar/
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data");

module.exports = {
  ROOT,
  DATA_DIR, // private: accounts, registrations, backups… (never served)
  BACKUP_DIR: path.join(DATA_DIR, "backups"),
  PORT: Number(process.env.PORT) || 8080,
  SECURE_COOKIE: process.env.SECURE_COOKIE === "1",
  SESSION_MS: 8 * 60 * 60 * 1000,
  // public address of the site, used in the gallery QR links
  PUBLIC_URL: (process.env.PUBLIC_URL || "").replace(/\/+$/, "")
};
