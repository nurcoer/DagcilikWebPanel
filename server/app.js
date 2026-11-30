// Starts the HTTP server: /api/… goes to the router, everything else is a static file.
// Also runs the start-up tasks and the hourly clean-ups.
"use strict";
const http = require("http");
const os = require("os");
const { PORT, PUBLIC_URL } = require("./config");
const { send } = require("./lib/http");
const limits = require("./lib/limits");
const { api } = require("./router");
const { serveStatic } = require("./static");
const { readAdmins } = require("./auth/accounts");
const { pruneSessions } = require("./auth/sessions");
const { pruneChallenges } = require("./auth/login");
const { purgePastPersonalData } = require("./modules/registrations");
const { purgeExpiredPending } = require("./modules/gallery");
const { seedHomeSections, encryptStoredContacts } = require("./modules/content");
const { encryptMailPassword } = require("./modules/mail");

function handle(req, res) {
  const { pathname } = new URL(req.url, "http://localhost");
  const handler = pathname.startsWith("/api/") ? api(req, res, pathname) : Promise.resolve(serveStatic(req, res, pathname));
  handler.catch((err) => {
    if (res.headersSent) return res.end();
    send(res, err.status || 500, { error: err.status ? err.message : "Sunucu hatası" }, err.status === 413 ? { Connection: "close" } : {});
    if (!err.status) console.error(err);
  });
}

// Runs a start-up / clean-up task; an error is logged and does not stop the server
function task(fn, failMsg) {
  try { fn(); } catch (err) { console.error(failMsg, err.message); }
}

function onStarted(host, hosts) {
  // expired entries of the in-memory limits / sessions / login codes (keeps memory bounded)
  const prune = () => { limits.prune(); pruneSessions(); pruneChallenges(); };
  setInterval(prune, 10 * 60 * 1000).unref();
  const purge = () => {
    task(purgePastPersonalData, "Kişisel veri temizliği başarısız:");
    task(purgeExpiredPending, "Onay bekleyen fotoğraf temizliği başarısız:");
  };
  task(encryptStoredContacts, "İletişim bilgileri şifrelenemedi:");
  task(seedHomeSections, "Ana sayfa bölümleri hazırlanamadı:");
  task(encryptMailPassword, "E-posta şifresi şifrelenemedi:");
  purge();
  // every 10 minutes: an activity's personal data goes soon after its date has passed (midnight)
  setInterval(purge, 10 * 60 * 1000).unref();

  const shown = hosts.length > 1 || host === "0.0.0.0" || host === "::" ? "localhost" : host;
  console.log(`Site:           http://${shown}:${PORT}/`);
  console.log(`Yönetim paneli: http://${shown}:${PORT}/login.html`);
  // helpful when testing the QR with a phone on the same Wi-Fi
  if (host === "0.0.0.0" || host === "::") {
    Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal)
      .forEach((i) => console.log(`Ağdaki adres:   http://${i.address}:${PORT}/`));
  }
  if (!PUBLIC_URL) console.log("Not: galeri QR kodları için sitenin herkese açık adresini PUBLIC_URL ile verin (örn. https://manisadagcilik.org).");
  console.log("Bu pencere açık kaldığı sürece site çalışır. Durdurmak için Ctrl+C.");
  if (!readAdmins().length) {
    console.log("");
    console.log("İlk kurulum: henüz yönetici yok. login.html'de admin / admin ile girip Yöneticiler'den kendi hesabınızı ekleyin.");
    console.log("İlk yönetici eklenince admin/admin hesabı silinir; sonra yalnızca eklenen yöneticiler giriş yapabilir.");
  }
}

// Default: this computer only. "localhost" may resolve to IPv6 (::1) first, so listen on
// both 127.0.0.1 and ::1 (a missing IPv6 stack is ignored).
function start() {
  const hosts = process.env.HOST ? [process.env.HOST] : ["127.0.0.1", "::1"];
  let started = 0;
  hosts.forEach((host, n) => {
    const server = http.createServer(handle);
    server.on("error", (err) => {
      if (n > 0 && err.code !== "EADDRINUSE") return; // no IPv6: 127.0.0.1 is enough
      if (err.code === "EADDRINUSE") {
        console.error(`Hata: ${PORT} portu başka bir program tarafından kullanılıyor (sunucu zaten açık olabilir).`);
        console.error("Başka port için PowerShell'de:  $env:PORT=8090; node server.js");
      } else {
        console.error("Sunucu başlatılamadı:", err.message);
      }
      process.exit(1);
    });
    server.listen(PORT, host, () => {
      if (!started++) onStarted(host, hosts);
    });
  });
}

module.exports = { start };
