// API router: sends each /api/… request to the module that handles it.
// Every module exports route functions (req, res, pathname, { ip, session }) that answer the request
// and return, or return null when the path is not theirs.
"use strict";
const { send, sameOrigin } = require("./lib/http");
const { getSession, SETUP_PATHS } = require("./auth/sessions");
const login = require("./auth/login");
const admins = require("./auth/admins");
const events = require("./modules/events");
const registrations = require("./modules/registrations");
const participants = require("./modules/participants");
const equipment = require("./modules/equipment");
const gallery = require("./modules/gallery");
const content = require("./modules/content");
const uploads = require("./modules/uploads");
const messages = require("./modules/messages");
const mail = require("./modules/mail");
const files = require("./modules/files");
const bans = require("./modules/bans");

// Open to everyone (the public pages and the login page)
const PUBLIC = [
  login.routes,               // /api/login, /api/login/verify, /api/logout
  content.publicRoutes,       // /api/people-contacts
  messages.publicRoutes,      // /api/contact
  registrations.publicRoutes  // /api/register, /api/register/cancel, /api/my-registrations…
];

// Admin panel only (signed in)
const ADMIN = [
  gallery.adminRoutes,        // Galeri
  admins.routes,              // /api/me, Yöneticiler, kurul üyelerinin panel erişimi
  registrations.adminRoutes,  // Katılımcılar
  messages.adminRoutes,       // Mesajlar
  mail.routes,                // E-posta Ayarları
  bans.routes,                // Engellenen IP'ler
  files.routes,               // Dosyalar
  participants.routes,        // Faaliyetler → Katılımcılar (form dışı)
  equipment.routes,           // Ekipmanlar
  events.routes,              // Faaliyetler
  content.adminRoutes,        // other sections (js/content-schema.js)
  uploads.routes              // photos and documents from the editors
];

async function first(handlers, req, res, pathname, ctx) {
  for (const h of handlers) {
    const done = await h(req, res, pathname, ctx);
    if (done !== null) return true;
  }
  return false;
}

async function api(req, res, pathname) {
  if (req.method !== "GET" && !sameOrigin(req)) return send(res, 403, { error: "Geçersiz kaynak" });
  const ip = req.socket.remoteAddress;

  if (await first(PUBLIC, req, res, pathname, { ip })) return;

  const session = getSession(req);
  // Gallery uploads: participants with the QR link, or a signed-in admin
  if (await first([gallery.publicRoutes], req, res, pathname, { ip, session: session && !session.setup ? session : null })) return;

  if (!session) return send(res, 401, { error: "Oturum açmanız gerekiyor" });
  if (session.setup && !SETUP_PATHS.has(pathname)) return send(res, 403, { error: "İlk kurulum: önce Yöneticiler bölümünden bir yönetici hesabı ekleyin." });

  if (await first(ADMIN, req, res, pathname, { ip, session })) return;
  return send(res, 404, { error: "Bulunamadı" });
}

module.exports = { api };
