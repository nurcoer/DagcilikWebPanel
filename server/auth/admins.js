// Admin panel → Yöneticiler (accounts) and the board members' panel access; also /api/me.
"use strict";
const { send, readJson, httpError } = require("../lib/http");
const { EMAIL_RE } = require("../lib/validate");
const { mailVerified } = require("../modules/mail");
const { readAdmins, writeAdmins, findAdmin, checkPassword, newPasswordFields, validUser, validEmail, publicAdmin } = require("./accounts");
const { sessions, renameSessions, dropUserSessions, endSessionHeader } = require("./sessions");
const { MEMBER_SECTIONS, isMemberSection, memberOf } = require("./members");

function me(res, session) {
  if (session.setup) return send(res, 200, { user: session.user, setup: true, email: "" });
  const acc = findAdmin(readAdmins(), session.user);
  return send(res, 200, { user: session.user, email: (acc && acc.email) || "", twoFactor: mailVerified() });
}

// Panel access of board members (admin → Yönetim/Denetim Kurulu, Teknik Birim → record editor)
function memberAccessList(res) {
  const out = {};
  readAdmins().forEach((a) => { if (a.ref) out[a.ref] = { user: a.user, created: a.created || null, email: !!a.email }; });
  return send(res, 200, { access: out });
}
async function memberAccessChange(req, res, pathname, session) {
  const body = await readJson(req, 4096);
  const ref = `${body.section}:${body.id}`;
  const m = isMemberSection(body.section) ? memberOf(ref) : null;
  if (!m) throw httpError(404, "Kurul üyesi bulunamadı. Önce kaydı kaydedin.");
  const admins = readAdmins();
  const acc = admins.find((a) => a.ref === ref);
  if (pathname === "/api/member-access/remove") {
    if (!acc) return send(res, 200, { ok: true });
    if (admins.length < 2) throw httpError(400, "Son yönetici hesabı kaldırılamaz.");
    writeAdmins(admins.filter((a) => a !== acc));
    dropUserSessions(acc.user);
    console.log(`Panel erişimi kaldırıldı: ${acc.user} (${MEMBER_SECTIONS[m.section]}) — ${session.user}`);
    return send(res, 200, { ok: true });
  }
  const email = typeof m.item.email === "string" ? m.item.email.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email)) throw httpError(400, "Panel erişimi için kurul üyesinin e-posta adresi olmalı (giriş kodu bu adrese gönderilir).");
  const clash = admins.find((a) => a !== acc && (a.user.toLowerCase() === email || (a.email || "").toLowerCase() === email));
  if (clash) throw httpError(409, `Bu e-posta adresi zaten "${clash.user}" hesabında kullanılıyor.`);
  const pw = newPasswordFields(body.password);
  if (acc) {
    Object.assign(acc, pw, { email, name: m.item.name });
    if (acc.user !== email) { renameSessions(acc.user, email); acc.user = email; }
    dropUserSessions(acc.user); // new password: the member signs in again
  } else {
    admins.push({ user: email, email, ...pw, ref, name: m.item.name, created: new Date().toISOString(), createdBy: session.user });
  }
  writeAdmins(admins);
  console.log(`Panel erişimi ${acc ? "güncellendi" : "verildi"}: ${email} (${MEMBER_SECTIONS[m.section]}) — ${session.user}`);
  return send(res, 200, { ok: true, user: email });
}

// Admin accounts (admin → Yöneticiler)
async function adminsApi(req, res, pathname, session) {
  const admins = readAdmins();
  const reply = (list = admins) => send(res, 200, { admins: list.map(publicAdmin), me: session.user });
  if (pathname === "/api/admins" && req.method === "GET") return reply();
  if (req.method !== "POST") return send(res, 404, { error: "Bulunamadı" });
  const body = await readJson(req, 4096);
  if (pathname === "/api/admins/add") {
    const user = validUser(body.user);
    if (findAdmin(admins, user)) throw httpError(409, "Bu kullanıcı adı zaten var.");
    const email = validEmail(body.email);
    admins.push({ user, email, ...newPasswordFields(body.password), created: new Date().toISOString(), createdBy: session.setup ? "ilk kurulum" : session.user });
    writeAdmins(admins);
    if (session.setup) {
      sessions.forEach((x, t) => { if (x.setup) sessions.delete(t); }); // admin/admin is removed
      console.log(`İlk yönetici eklendi: ${user}. admin/admin hesabı silindi.`);
      return send(res, 200, { admins: admins.map(publicAdmin), me: "", setupDone: true }, endSessionHeader());
    }
    return reply();
  }
  const target = findAdmin(admins, body.user);
  if (!target) throw httpError(404, "Yönetici bulunamadı.");
  const self = target.user.toLowerCase() === session.user.toLowerCase();
  if (pathname === "/api/admins/password") {
    // own password: the current one is required; another admin's: reset
    if (self && !checkPassword(target, typeof body.current === "string" ? body.current : "")) throw httpError(400, "Mevcut şifreniz hatalı.");
    Object.assign(target, newPasswordFields(body.password));
    writeAdmins(admins);
    dropUserSessions(target.user, self ? session.token : null); // sign out the account's other sessions
    return reply();
  }
  if (pathname === "/api/admins/email") {
    if (target.ref) throw httpError(400, "Bu hesabın e-postası kurul kaydından gelir; kurul üyesinin kaydını düzenleyin.");
    target.email = validEmail(body.email);
    writeAdmins(admins);
    return reply();
  }
  if (pathname === "/api/admins/delete") {
    if (self) throw httpError(400, "Kendi hesabınızı silemezsiniz.");
    if (admins.length < 2) throw httpError(400, "Son yönetici silinemez.");
    const left = admins.filter((u) => u !== target);
    writeAdmins(left);
    dropUserSessions(target.user);
    return reply(left);
  }
  return send(res, 404, { error: "Bulunamadı" });
}

async function routes(req, res, pathname, { session }) {
  if (pathname === "/api/me" && req.method === "GET") return me(res, session);
  if (pathname === "/api/member-access" && req.method === "GET") return memberAccessList(res);
  if ((pathname === "/api/member-access/set" || pathname === "/api/member-access/remove") && req.method === "POST") {
    return memberAccessChange(req, res, pathname, session);
  }
  if (pathname.startsWith("/api/admins")) return adminsApi(req, res, pathname, session);
  return null;
}

module.exports = { routes };
