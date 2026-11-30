// Panel login (login.html): user name or e-mail + password, then — when e-mail verification is on —
// a 6-digit code e-mailed to the admin (10 minutes, 5 tries). Also logout.
"use strict";
const crypto = require("crypto");
const { send, readJson } = require("../lib/http");
const { failures } = require("../lib/limits");
const { smtpSend } = require("../lib/smtp");
const { mailConfig, mailVerified } = require("../modules/mail");
const { readAdmins, findAdmin, checkPassword, maskEmail } = require("./accounts");
const { sessions, DEFAULT_USER, isDefaultLogin, getSession, startSession, endSessionHeader } = require("./sessions");

const BLOCK_MS = 15 * 60 * 1000; // wrong passwords / codes block the address this long
const CODE_MS = 10 * 60 * 1000;
const CODE_TRIES = 5;
const challenges = new Map(); // id -> { user, code, expires, tries }

function newChallenge(user) {
  challenges.forEach((c, id) => { if (c.expires < Date.now() || c.user === user) challenges.delete(id); });
  const id = crypto.randomBytes(24).toString("hex");
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
  challenges.set(id, { user, code, expires: Date.now() + CODE_MS, tries: 0 });
  return { id, code };
}
function failed(ip) {
  const cur = failures.get(ip);
  failures.set(ip, { count: cur && cur.until > Date.now() ? cur.count + 1 : 1, until: Date.now() + BLOCK_MS });
}

async function login(req, res, ip) {
  const f = failures.get(ip);
  if (f && f.count >= 5 && f.until > Date.now()) {
    return send(res, 429, { error: "Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin." });
  }
  const admins = readAdmins();
  const body = await readJson(req, 4096);
  const user = typeof body.user === "string" ? body.user.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!admins.length) {
    if (!isDefaultLogin(user, password)) {
      failed(ip);
      return send(res, 401, { error: "Kullanıcı adı veya şifre hatalı" });
    }
    failures.delete(ip);
    console.log(`İlk kurulum: admin/admin ile giriş yapıldı (${ip}). Bir yönetici eklenince bu hesap silinecek.`);
    return send(res, 200, { user: DEFAULT_USER, setup: true }, startSession(DEFAULT_USER, { setup: true }));
  }
  // user name or e-mail (board members sign in with their e-mail)
  const admin = findAdmin(admins, user) || admins.find((a) => a.email && a.email.toLowerCase() === user.toLowerCase()) || null;
  if (!checkPassword(admin, password)) {
    failed(ip);
    return send(res, 401, { error: "Kullanıcı adı veya şifre hatalı" });
  }
  // E-mail verification (two-step login) is on only when the mail server settings are saved AND
  // confirmed (a test e-mail went through). Off: user name + password are enough.
  if (!mailVerified()) {
    failures.delete(ip);
    return send(res, 200, { user: admin.user }, startSession(admin.user));
  }
  // On: nobody gets in without the code sent to their e-mail
  if (!admin.email) {
    return send(res, 403, { error: "Hesabınızda e-posta adresi yok, bu yüzden doğrulama kodu gönderilemiyor. Başka bir yöneticiden Yöneticiler bölümünde e-posta adresinizi eklemesini isteyin." });
  }
  const { id, code } = newChallenge(admin.user);
  try {
    await smtpSend(mailConfig(), {
      to: admin.email,
      subject: `Yönetim paneli giriş kodu: ${code}`,
      text: `Yönetim paneline giriş kodunuz: ${code}

Kod 10 dakika geçerlidir. Bu girişi siz yapmadıysanız şifrenizi hemen değiştirin.

Kullanıcı: ${admin.user}
Tarih: ${new Date().toLocaleString("tr-TR")}`
    });
  } catch (err) {
    challenges.delete(id);
    console.error(`Giriş kodu e-postası gönderilemedi (${admin.user}):`, err.message);
    return send(res, 502, { error: "Doğrulama kodu e-postası gönderilemedi, giriş yapılamıyor. Lütfen biraz sonra tekrar deneyin; sorun sürerse sunucu yöneticisine bildirin." });
  }
  return send(res, 200, { code: true, challenge: id, to: maskEmail(admin.email), via: "mail" });
}

async function verifyCode(req, res, ip) {
  const body = await readJson(req, 1024);
  const c = typeof body.challenge === "string" ? challenges.get(body.challenge) : null;
  if (!c || c.expires < Date.now()) {
    if (c) challenges.delete(body.challenge);
    return send(res, 401, { error: "Kodun süresi doldu. Lütfen tekrar giriş yapın.", restart: true });
  }
  const given = typeof body.code === "string" ? body.code.replace(/\s/g, "") : "";
  const ok = given.length === 6 && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(c.code));
  if (!ok) {
    c.tries++;
    if (c.tries >= CODE_TRIES) {
      // 5 wrong codes: the attempt ends and this address cannot sign in for 15 minutes
      challenges.delete(body.challenge);
      failures.set(ip, { count: 5, until: Date.now() + BLOCK_MS });
      console.log(`Giriş kodu 5 kez yanlış girildi (${c.user}, ${ip}).`);
      return send(res, 403, { error: "Kod 5 kez yanlış girildi. Yönetim paneline giriş engellendi.", redirect: "index.html" });
    }
    return send(res, 401, { error: `Kod hatalı. Kalan deneme: ${CODE_TRIES - c.tries}`, left: CODE_TRIES - c.tries });
  }
  challenges.delete(body.challenge);
  if (!findAdmin(readAdmins(), c.user)) return send(res, 401, { error: "Hesap bulunamadı.", restart: true });
  failures.delete(ip);
  return send(res, 200, { user: c.user }, startSession(c.user));
}

// Public routes (no session needed)
async function routes(req, res, pathname, { ip }) {
  if (pathname === "/api/login" && req.method === "POST") return login(req, res, ip);
  if (pathname === "/api/login/verify" && req.method === "POST") return verifyCode(req, res, ip);
  if (pathname === "/api/logout" && req.method === "POST") {
    const s = getSession(req);
    if (s) sessions.delete(s.token);
    return send(res, 200, { ok: true }, endSessionHeader());
  }
  return null;
}

function pruneChallenges() {
  const now = Date.now();
  challenges.forEach((c, k) => { if (c.expires < now) challenges.delete(k); });
}

module.exports = { routes, pruneChallenges };
