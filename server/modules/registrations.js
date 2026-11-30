// Activity registrations: the public form (kayit.html), cancelling one's own registration,
// "Kayıtlarım" (kayitlarim.html) and admin panel → Katılımcılar.
// Each activity's form settings live in events-data.js (form: { open, tc, license, stops }); the number of
// form registrations is written there as "registered" so the public pages can show the remaining places.
"use strict";
const { send, readJson, httpError } = require("../lib/http");
const { EMAIL_RE, newId, localToday } = require("../lib/validate");
const { keyedHash, phoneHash, emailHash } = require("../lib/secret");
const limits = require("../lib/limits");
const { smtpSend } = require("../lib/smtp");
const { mailConfig } = require("./mail");
const { ASK, readEvents, findEvent, findPublicEvent, refreshEvents } = require("./events");
const { readRegs, writeRegs, personOf, regsNeedSealing, syncRegistered } = require("./registrations-store");
const { purgeManual } = require("./participants");

function formOf(e) {
  const f = (e && e.form) || {};
  return { open: f.open !== false, tc: ASK.includes(f.tc) ? f.tc : "off", license: ASK.includes(f.license) ? f.license : "optional", stops: Array.isArray(f.stops) ? f.stops : [] };
}
const seatsLeft = (e) => (e.capacity ? e.capacity - (e.participants || 0) - (e.registered || 0) : Infinity);
const remaining = (e) => (Number.isFinite(seatsLeft(e)) ? seatsLeft(e) : null);
// The registrations of the person with this phone AND e-mail, compared by the hashes only
// (the phone / e-mail themselves are deleted after the activity)
function regsOf(regs, phone, email) {
  const ph = phoneHash(phone), eh = emailHash(email);
  return ph && eh ? regs.filter((r) => r.phoneHash === ph && r.emailHash === eh) : [];
}
// What the admin panel gets: no hashes. "personKey" (derived from both hashes, not shown) groups one
// person's registrations in Katılımcılar → Kişiler.
const forPanel = (list) => list.map((r) => {
  const { phoneHash: ph, emailHash: eh, ...x } = r;
  x.personKey = personOf(r) ? keyedHash("person", personOf(r)).slice(0, 20) : "";
  return x;
});

// T.C. kimlik no: 11 digits, first not 0, two check digits
function tcValid(tc) {
  if (!/^[1-9]\d{10}$/.test(tc)) return false;
  const d = [...tc].map(Number);
  const odd = d[0] + d[2] + d[4] + d[6] + d[8], even = d[1] + d[3] + d[5] + d[7];
  if ((((odd * 7 - even) % 10) + 10) % 10 !== d[9]) return false;
  return d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10];
}
// Same wording as the checkbox on kayit.html (js/pages/register.js)
const consentText = (tcAsked) =>
  `Kişisel verilerimin${tcAsked ? " (T.C. kimlik numaram dahil)" : ""} faaliyet organizasyonu, sigorta ve acil durum iletişimi amacıyla KVKK Aydınlatma Metni kapsamında işlenmesini kabul ediyorum.`;

// Checks a person's details against the activity's form settings (used by the public form and by admins)
function regFields(ev, body) {
  const form = formOf(ev);
  const fail = (msg) => { throw httpError(400, msg); };
  const s = (v, max) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "").slice(0, max + 1);
  const name = s(body.name, 80);
  if (name.length < 5 || name.length > 80 || name.split(" ").length < 2) fail("Lütfen adınızı ve soyadınızı yazın.");
  const phone = s(body.phone, 20);
  const digits = phone.replace(/\D/g, "");
  if (!/^[0-9 ()+\-]{10,20}$/.test(phone) || digits.length < 10 || digits.length > 13) fail("Telefon numarası geçersiz.");
  const email = s(body.email, 120).toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 120) fail("E-posta adresi geçersiz.");
  let tc = "";
  if (form.tc !== "off") {
    tc = (typeof body.tc === "string" ? body.tc.replace(/\s/g, "") : "").slice(0, 12); // official checksum below
    if (form.tc === "required" && !tc) fail("T.C. kimlik numarası zorunlu.");
    if (tc && !tcValid(tc)) fail("T.C. kimlik numarası geçersiz.");
  }
  let license = "";
  if (form.license !== "off") {
    license = s(body.license, 30);
    if (form.license === "required" && !license) fail("Lisans numarası zorunlu.");
    if (license && !/^[A-Za-z0-9\-\/. ]{1,30}$/.test(license)) fail("Lisans numarası geçersiz.");
  }
  let stop = null;
  if (form.stops.length) {
    stop = form.stops.find((x) => x.name === body.stop);
    if (!stop) fail("Lütfen katılacağınız durağı seçin.");
  }
  return { name, phone, digits, email, tc, license, stop, tcAsked: form.tc !== "off" };
}

// Saves a registration (no duplicates per activity) and refreshes the remaining places
function saveReg(ev, f, extra) {
  const regs = readRegs();
  const ph = phoneHash(f.phone), eh = emailHash(f.email);
  const dup = regs.some((r) => r.event === ev.id &&
    (r.emailHash === eh || (ph && r.phoneHash === ph) || (f.tc && r.tc === f.tc)));
  if (dup) throw httpError(409, "duplicate");
  const reg = { id: newId(), event: ev.id, name: f.name, phone: f.phone, email: f.email, at: new Date().toISOString(), ...extra };
  if (f.tc) reg.tc = f.tc;
  if (f.license) reg.license = f.license;
  if (f.stop) reg.stop = f.stop.time ? `${f.stop.name} (${f.stop.time})` : f.stop.name;
  regs.push(reg);
  writeRegs(regs);
  purgePastPersonalData(); // a returning participant: phone / e-mail filled again on the earlier registrations
  refreshEvents(); // "registered" (remaining places) on the public pages
  syncRegistered([ev]);
  return reg;
}

// Confirmation e-mail after a participant cancelled (when the mail service works; a failure does not
// undo the cancellation)
function mailCancelled(reg, ev) {
  const cfg = mailConfig();
  if (!cfg) return;
  smtpSend(cfg, {
    to: reg.email,
    subject: `Kaydınız iptal edildi: ${ev.title.tr || ""}`,
    text: `Merhaba ${reg.name},\n\n"${ev.title.tr || ""}" (${ev.date}) faaliyetine kaydınız isteğiniz üzerine iptal edildi.\n\nBu işlemi siz yapmadıysanız lütfen faaliyet sorumlusuyla iletişime geçin.`
  }).catch((err) => console.error("İptal e-postası gönderilemedi:", err.message));
}

// ---------- Public form: only while the activity is open for registration ----------
function register(body, ip) {
  const ev = findPublicEvent(body.event);
  if (!ev) throw httpError(404, "Faaliyet bulunamadı");
  const today = localToday();
  if (!formOf(ev).open) throw httpError(409, "closed");
  if (ev.date < today || ev.deadline < today) throw httpError(409, "deadline");
  syncRegistered([ev]);
  if (seatsLeft(ev) <= 0) throw httpError(409, "full");
  const f = regFields(ev, body);
  if (body.consent !== true) throw httpError(400, "KVKK onay kutusunu işaretlemeniz gerekiyor.");

  if (limits.blocked(limits.regsByIp, ip, 20)) throw httpError(429, "Çok fazla kayıt denemesi. Bir süre sonra tekrar deneyin.");
  limits.count(limits.regsByIp, ip);

  saveReg(ev, f, { consentText: consentText(f.tcAsked) });
  return { ok: true, remaining: remaining(ev) };
}

// Participant cancels their own registration (kayit.html → "Kaydımı iptal et"): phone number AND the
// e-mail used when registering must match the same registration, so nobody can remove someone else
// just by knowing a phone number. Possible until the activity day; the place becomes free again.
function cancelRegistration(body, ip) {
  if (limits.blocked(limits.cancelByIp, ip, 10)) throw httpError(429, "Çok fazla deneme. Bir süre sonra tekrar deneyin.");
  limits.count(limits.cancelByIp, ip);
  const ev = findPublicEvent(body.event);
  if (!ev) throw httpError(404, "Faaliyet bulunamadı");
  if (ev.date < localToday()) throw httpError(409, "past");
  const digits = (typeof body.phone === "string" ? body.phone : "").replace(/\D/g, "");
  const email = (typeof body.email === "string" ? body.email : "").trim().toLowerCase();
  if (digits.length < 10 || !EMAIL_RE.test(email)) throw httpError(400, "fields");
  const regs = readRegs();
  const mine = regsOf(regs, digits, email).filter((r) => r.event === ev.id);
  if (!mine.length) throw httpError(404, "notfound");
  const ids = new Set(mine.map((r) => r.id));
  writeRegs(regs.filter((r) => !ids.has(r.id)));
  purgePastPersonalData(); // no activity left ahead: details filled again on earlier registrations deleted
  refreshEvents(); // remaining places on the public pages
  limits.cancelByIp.delete(ip);
  console.log(`Katılımcı kaydını iptal etti: ${mine[0].name} — ${ev.title.tr || ev.id}`);
  mailCancelled(mine[0], ev);
  const fresh = findPublicEvent(ev.id) || ev;
  return { ok: true, name: mine[0].name, remaining: remaining(fresh) };
}

// ---------- "Kayıtlarım" (kayitlarim.html) ----------
// A participant lists every activity they registered for with the same phone number + e-mail, and
// removes the registrations of activities that have not happened yet.
// Only what the person entered themselves is returned (never the T.C. number).
function participantRegs(body, ip) {
  if (limits.blocked(limits.lookupByIp, ip, 30)) throw httpError(429, "Çok fazla deneme. Bir süre sonra tekrar deneyin.");
  limits.count(limits.lookupByIp, ip);
  const digits = (typeof body.phone === "string" ? body.phone : "").replace(/\D/g, "");
  const email = (typeof body.email === "string" ? body.email : "").trim().toLowerCase();
  if (digits.length < 10 || digits.length > 13 || !EMAIL_RE.test(email)) throw httpError(400, "fields");
  const regs = readRegs();
  const mine = regsOf(regs, digits, email);
  return { regs, mine };
}
function myRegistrations(body, ip) {
  const { mine } = participantRegs(body, ip);
  const events = new Map(readEvents().map((e) => [e.id, e]));
  const today = localToday();
  const list = mine.map((r) => {
    const ev = events.get(r.event);
    return {
      id: r.id, event: r.event, at: r.at, stop: r.stop || "",
      title: ev ? ev.title : null, date: ev ? ev.date : null, image: ev && ev.published ? ev.image : null,
      published: !!(ev && ev.published),
      canCancel: !!(ev && ev.date >= today)
    };
  }).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  return { registrations: list };
}
function cancelMyRegistration(body, ip) {
  const { regs, mine } = participantRegs(body, ip);
  const reg = mine.find((r) => r.id === body.id);
  if (!reg) throw httpError(404, "notfound");
  const ev = readEvents().find((e) => e.id === reg.event);
  if (!ev || ev.date < localToday()) throw httpError(409, "past");
  writeRegs(regs.filter((r) => r.id !== reg.id));
  purgePastPersonalData();
  refreshEvents(); // remaining places on the public pages
  console.log(`Katılımcı kaydını iptal etti (Kayıtlarım): ${reg.name} — ${ev.title.tr || ev.id}`);
  mailCancelled(reg, ev);
  return myRegistrations(body, ip);
}

// ---------- Admin ----------
// Katılımcılar → "+ Katılımcı ekle": also when the form is closed or the deadline has passed;
// over capacity only after confirmation (force).
function adminAddReg(body, user) {
  const ev = findEvent(body.event);
  if (!ev) throw httpError(404, "Faaliyet bulunamadı");
  const f = regFields(ev, body);
  if (body.consent !== true) throw httpError(400, "Kişinin KVKK onayını aldığınızı işaretleyin.");
  syncRegistered([ev]);
  if (seatsLeft(ev) <= 0 && body.force !== true) throw httpError(409, "full");
  const reg = saveReg(ev, f, {
    source: "admin", addedBy: user,
    consentText: consentText(f.tcAsked) + " (Onay yönetici tarafından kişiden alındı.)"
  });
  const all = forPanel(readRegs());
  return { registration: all.find((r) => r.id === reg.id) || reg, registrations: all, events: readEvents() };
}

// Personal data after the activity. Runs at start-up, every hour and after every change of the list.
// - Activity over (or deleted): phone, e-mail and T.C. of its registrations are deleted ("piiRemovedAt"
//   → "silindi" in the panel). phoneHash / emailHash stay, so the person is still recognised.
// - The same person (same phone + e-mail hashes) registered again for an activity still ahead: phone and
//   e-mail are filled again on the earlier registrations, until that activity is over too (or the
//   registration is cancelled / deleted). T.C. numbers are never filled again.
// Older files are brought up to date here too (plain T.C. encrypted, hashes added, "phoneEnc" dropped).
function purgePastPersonalData() {
  const today = localToday();
  const dates = new Map(readEvents().map((e) => [e.id, e.date]));
  const past = (id) => !dates.has(id) || dates.get(id) < today;
  const old = regsNeedSealing();
  const regs = readRegs();
  // people with an activity ahead → their latest registration's phone / e-mail
  const ahead = new Map();
  regs.forEach((r) => {
    const k = personOf(r);
    if (!k || past(r.event) || !r.phone || !r.email) return;
    if (!ahead.has(k) || r.at > ahead.get(k).at) ahead.set(k, r);
  });
  let removed = 0, refilled = 0;
  const now = new Date().toISOString();
  regs.forEach((r) => {
    if (!past(r.event)) return;
    let gone = false;
    if (r.tc || r.tcEnc) { delete r.tc; delete r.tcEnc; gone = true; }
    const a = ahead.get(personOf(r));
    if (a) {
      if (r.phone !== a.phone || r.email !== a.email) { r.phone = a.phone; r.email = a.email; refilled++; }
    } else if (r.phone || r.email) {
      delete r.phone; delete r.email; gone = true;
    }
    if (gone) { r.piiRemovedAt = now; removed++; }
  });
  if (removed || refilled || old) writeRegs(regs);
  if (old) console.log("Kayıtlar güncellendi: T.C. numaraları şifrelendi, telefon / e-posta özetleri (hash) eklendi.");
  if (removed) console.log(`Tarihi geçen faaliyetler: ${removed} kaydın telefon, e-posta ve T.C. bilgisi silindi.`);
  if (refilled) console.log(`Yeniden kaydolan katılımcılar: ${refilled} eski kayıtta telefon ve e-posta yeniden dolduruldu.`);

  const manual = purgeManual();
  if (manual) console.log(`Tarihi geçen faaliyetler: ${manual} form dışı katılımcının telefonu silindi.`);
}

// ---------- Routes ----------
async function publicRoutes(req, res, pathname, { ip }) {
  if (req.method !== "POST") return null;
  if (pathname === "/api/register") return send(res, 200, register(await readJson(req, 16 * 1024), ip));
  if (pathname === "/api/register/cancel") return send(res, 200, cancelRegistration(await readJson(req, 4096), ip));
  if (pathname === "/api/my-registrations") return send(res, 200, myRegistrations(await readJson(req, 4096), ip));
  if (pathname === "/api/my-registrations/cancel") return send(res, 200, cancelMyRegistration(await readJson(req, 4096), ip));
  return null;
}

async function adminRoutes(req, res, pathname, { session }) {
  if (pathname === "/api/registrations" && req.method === "GET") return send(res, 200, { registrations: forPanel(readRegs()) });
  if (pathname === "/api/registrations/add" && req.method === "POST") {
    return send(res, 200, adminAddReg(await readJson(req, 16 * 1024), session.user));
  }
  if (pathname === "/api/registrations/delete" && req.method === "POST") {
    const body = await readJson(req, 256 * 1024);
    if (!Array.isArray(body.ids)) return send(res, 400, { error: "Geçersiz istek" });
    const ids = new Set(body.ids);
    writeRegs(readRegs().filter((r) => !ids.has(r.id)));
    purgePastPersonalData();
    refreshEvents(); // frees the places
    return send(res, 200, { registrations: forPanel(readRegs()), events: readEvents() });
  }
  return null;
}

module.exports = { purgePastPersonalData, publicRoutes, adminRoutes };
