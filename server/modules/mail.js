// E-mail service settings (admin panel → E-posta Ayarları).
// SMTP account used for the contact form, the login codes and the cancellation e-mails.
// Settings: data/mail.json (saved from the panel, or node server.js --set-mail …) or the
// SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS/SMTP_FROM/SMTP_SECURE environment variables.
// The password is stored encrypted ("enc:v1:…", older files may have it plain) and never sent back to
// the browser; leaving it empty when saving keeps the current one.
"use strict";
const fs = require("fs");
const path = require("path");
const { DATA_DIR } = require("../config");
const { send, readJson, httpError } = require("../lib/http");
const { EMAIL_RE } = require("../lib/validate");
const { isEnc, encrypt, decrypt } = require("../lib/secret");
const { readJsonFile, writeJsonFile } = require("../lib/storage");
const { smtpSend, DEFAULT_SENDER } = require("../lib/smtp");
const { readAdmins, findAdmin, validEmail } = require("../auth/accounts");
const { contactEmail } = require("./content");

const MAIL_FILE = path.join(DATA_DIR, "mail.json");
const SMTP_ENV = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM", "SMTP_SECURE"];

// data/mail.json as saved
function readMailFile() {
  const c = readJsonFile(MAIL_FILE, {});
  return c && typeof c === "object" ? c : {};
}
function writeMailFile(c) {
  const out = { ...c };
  if (out.pass && !isEnc(out.pass)) out.pass = encrypt(out.pass);
  writeJsonFile(MAIL_FILE, out, 2, { mode: 0o600 });
}
function mailPass(c) {
  if (!c.pass) return "";
  if (!isEnc(c.pass)) return c.pass;
  try { return decrypt(c.pass); } catch { console.error("E-posta şifresi çözülemedi (şifreleme anahtarı farklı)."); return ""; }
}

// The settings in use (environment variables first), or null when sending is not set up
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
// Two-step login is on when the settings work and were confirmed by a successful test e-mail
function mailVerified() {
  return !!mailConfig() && readMailFile().verified === true;
}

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

// Sends a test e-mail; success confirms the settings, which turns on the e-mailed login code
async function testMail(body, user) {
  const cfg = mailConfig();
  if (!cfg) throw httpError(400, "E-posta ayarı yapılmamış.");
  const me = findAdmin(readAdmins(), user);
  const to = typeof body.to === "string" && body.to.trim() ? validEmail(body.to) : (me && me.email) || contactEmail();
  if (!to) throw httpError(400, "Deneme için bir alıcı adresi yazın.");
  try {
    await smtpSend(cfg, { to, subject: "Manisa Dağcılık: e-posta ayarı denemesi", text: `Bu bir deneme e-postasıdır. Yönetim panelindeki e-posta ayarları çalışıyor.\n\nGönderen hesap: ${cfg.user} (${cfg.host}:${cfg.port})\nDeneyen: ${user}\nTarih: ${new Date().toLocaleString("tr-TR")}` });
  } catch (err) {
    throw httpError(502, "Gönderilemedi: " + err.message);
  }
  const c = readMailFile();
  if (c.verified !== true) console.log(`E-posta ayarları onaylandı (deneme e-postası: ${to}). Girişte e-posta doğrulama kodu artık zorunlu — ${user}`);
  writeMailFile({ ...c, verified: true, verifiedAt: new Date().toISOString(), verifiedBy: user });
  return { ok: true, to, view: mailSettingsView() };
}

// Start-up: encrypt a plain password left by older versions / --set-mail
function encryptMailPassword() {
  const c = readMailFile();
  if (c.pass && !isEnc(c.pass)) { writeMailFile(c); console.log("E-posta şifresi şifrelendi (data/mail.json)."); }
}

async function routes(req, res, pathname, { session }) {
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
    return send(res, 200, await testMail(await readJson(req, 4096), session.user));
  }
  return null;
}

module.exports = { mailConfig, mailVerified, encryptMailPassword, routes };
