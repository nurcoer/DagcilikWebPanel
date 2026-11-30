// Reading and writing the data files. Every write goes to "<file>.tmp" first and is then renamed,
// so a crash never leaves a half-written file.
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { BACKUP_DIR } = require("../config");

function writeFileAtomic(file, text, options) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, text, options);
  fs.renameSync(tmp, file);
}

// Private JSON files in data/
function readJsonFile(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
function writeJsonFile(file, data, indent = 1, options) {
  writeFileAtomic(file, JSON.stringify(data, null, indent), options);
}

// Public data files (js/events-data.js, js/content-data.js, js/gallery-data.js) are plain scripts
// ("const events = [...]") so the pages work on any static host. This reads the value of `name`.
function readScriptValue(file, name) {
  return vm.runInNewContext(fs.readFileSync(file, "utf8") + "\n;" + name, {}, { timeout: 1000 });
}

// Back up the current file (last 30 per file in data/backups), then replace it atomically
function writeDataFile(file, src) {
  const name = path.basename(file, ".js");
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  if (fs.existsSync(file)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    fs.copyFileSync(file, path.join(BACKUP_DIR, `${name}-${stamp}.js`));
    fs.readdirSync(BACKUP_DIR).filter((f) => f.startsWith(name + "-")).sort().slice(0, -30)
      .forEach((f) => fs.unlinkSync(path.join(BACKUP_DIR, f)));
  }
  writeFileAtomic(file, src);
}

module.exports = { writeFileAtomic, readJsonFile, writeJsonFile, readScriptValue, writeDataFile };
