// Contact form messages (index.html#contact; admin panel → Mesajlar).
// Every message is saved in data/messages.json and, when SMTP is set up (modules/mail.js), e-mailed to
// the first "E-posta" entry under admin → İletişim Bilgileri.
"use strict";
const path = require("path");
const { DATA_DIR } = require("../config");
const { send, readJson, httpError } = require("../lib/http");
const { EMAIL_RE, newId } = require("../lib/validate");
const { readJsonFile, writeJsonFile } = require("../lib/storage");
const limits = require("../lib/limits");
const { smtpSend } = require("../lib/smtp");
const { mailConfig } = require("./mail");
const { contactEmail } = require("./content");

const MESSAGES_FILE = path.join(DATA_DIR, "messages.json");

function readMessages() {
  const l = readJsonFile(MESSAGES_FILE, []);
  return Array.isArray(l) ? l : [];
}
const writeMessages = (list) => writeJsonFile(MESSAGES_FILE, list);

async function contact(body, ip) {
  if (typeof body.website === "string" && body.website) return { ok: true, mailed: false }; // spam bot honeypot
  const s = (v, max) => (typeof v === "string" ? v.trim() : "").slice(0, max + 1);
  const name = s(body.name, 80).replace(/\s+/g, " ");
  const email = s(body.email, 120);
  const message = s(body.message, 3000).replace(/\r\n/g, "\n");
  if (name.length < 2 || name.length > 80) throw httpError(400, "Lütfen adınızı yazın.");
  if (!EMAIL_RE.test(email) || email.length > 120) throw httpError(400, "E-posta adresi geçersiz.");
  if (message.length < 5 || message.length > 3000) throw httpError(400, "Mesaj 5–3000 karakter olmalı.");
  if (limits.blocked(limits.contactByIp, ip, 5)) throw httpError(429, "Çok fazla mesaj gönderildi. Bir süre sonra tekrar deneyin.");
  limits.count(limits.contactByIp, ip);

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

// Public: the contact form
async function publicRoutes(req, res, pathname, { ip }) {
  if (pathname === "/api/contact" && req.method === "POST") return send(res, 200, await contact(await readJson(req, 16 * 1024), ip));
  return null;
}

async function adminRoutes(req, res, pathname) {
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
  return null;
}

module.exports = { publicRoutes, adminRoutes };
