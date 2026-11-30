// Minimal SMTP client (AUTH LOGIN over TLS / STARTTLS), enough to send one plain-text UTF-8 mail.
// Settings come from modules/mail.js (mailConfig).
"use strict";
const net = require("net");
const tls = require("tls");
const os = require("os");
const crypto = require("crypto");

const DEFAULT_SENDER = "Manisa Dağcılık"; // name shown as the sender of every e-mail

function smtpSend(cfg, { to, replyTo, subject, text }) {
  const mode = cfg.secure || (cfg.port === 465 ? "tls" : "starttls");
  // SNI only for host names (Node refuses an IP address as servername)
  const tlsOpts = { ...(net.isIP(cfg.host) ? {} : { servername: cfg.host }), rejectUnauthorized: !cfg.insecureTls };
  return new Promise((resolve, reject) => {
    let sock = mode === "tls" ? tls.connect({ host: cfg.host, port: cfg.port, ...tlsOpts }) : net.connect({ host: cfg.host, port: cfg.port });
    let buf = "";
    let waiting = null;
    let finished = false;
    const done = (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      sock.destroy();
      if (err) reject(err); else resolve();
    };
    const timer = setTimeout(() => done(new Error("Posta sunucusu zaman aşımı")), 30000);
    const onData = (d) => {
      buf += d.toString("utf8");
      // a reply is complete when its last line has a space after the code ("250 OK", not "250-…")
      const m = /(?:^|\r\n)(\d{3}) [^\r\n]*\r\n$/.exec(buf);
      if (m && waiting) { const w = waiting; waiting = null; const text = buf; buf = ""; w(Number(m[1]), text); }
    };
    const attach = (s) => { s.on("data", onData); s.on("error", (e) => done(e)); };
    attach(sock);
    const reply = () => new Promise((res) => { waiting = (code, text) => res({ code, text }); });
    const cmd = async (line, ok, hide) => {
      if (line !== null) sock.write(line + "\r\n");
      const r = await reply();
      if (![].concat(ok).includes(r.code)) throw new Error(`SMTP ${hide ? "(kimlik doğrulama)" : line ? line.split(" ")[0] : "bağlantı"}: ${r.text.trim().split("\r\n").pop()}`);
      return r;
    };
    const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
    const enc = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
    const clean = (s) => String(s).replace(/[\r\n]+/g, " ");
    const host = os.hostname().replace(/[^A-Za-z0-9.-]/g, "") || "localhost";

    (async () => {
      await cmd(null, 220);
      await cmd(`EHLO ${host}`, 250);
      if (mode === "starttls") {
        await cmd("STARTTLS", 220);
        sock.removeAllListeners("data");
        sock = tls.connect({ socket: sock, ...tlsOpts });
        attach(sock);
        await new Promise((res, rej) => { sock.once("secureConnect", res); sock.once("error", rej); });
        await cmd(`EHLO ${host}`, 250);
      }
      await cmd("AUTH LOGIN", 334);
      await cmd(b64(cfg.user), 334, true);
      await cmd(b64(cfg.pass), 235, true);
      await cmd(`MAIL FROM:<${clean(cfg.from)}>`, 250);
      await cmd(`RCPT TO:<${clean(to)}>`, [250, 251]);
      await cmd("DATA", 354);
      const body = b64(text).replace(/.{1,76}/g, (line) => line + "\r\n");
      const headers = [
        `From: ${enc(clean(cfg.fromName || DEFAULT_SENDER))} <${clean(cfg.from)}>`,
        `To: <${clean(to)}>`,
        replyTo ? `Reply-To: <${clean(replyTo)}>` : "",
        `Subject: ${enc(clean(subject))}`,
        `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`,
        `Message-ID: <${crypto.randomBytes(12).toString("hex")}@${clean(cfg.from).split("@")[1] || "localhost"}>`,
        "MIME-Version: 1.0",
        "Content-Type: text/plain; charset=UTF-8",
        "Content-Transfer-Encoding: base64"
      ].filter(Boolean).join("\r\n");
      await cmd(`${headers}\r\n\r\n${body}.`, 250); // base64 lines never start with "." so no dot-stuffing needed
      sock.write("QUIT\r\n");
      done();
    })().catch(done);
  });
}

module.exports = { smtpSend, DEFAULT_SENDER };
