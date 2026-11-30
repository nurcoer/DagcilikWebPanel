// Command-line options of server.js. Returns true when an option was handled (the process then exits).
"use strict";
const fs = require("fs");
const path = require("path");
const { DATA_DIR } = require("./config");

function runCli(args) {
  if (args[0] === "--set-mail") {
    const [host, port, user, pass, from] = args.slice(1);
    if (!host || !port || !user || !pass) {
      console.error("Kullanım: node server.js --set-mail <smtp-sunucusu> <port> <kullanici> <sifre> [gonderen-adres]");
      console.error("Örnek (Gmail, uygulama şifresiyle): node server.js --set-mail smtp.gmail.com 465 kulup@gmail.com abcdefghijklmnop");
      process.exit(1);
    }
    fs.mkdirSync(DATA_DIR, { recursive: true });
    // the password is encrypted at the next start (modules/mail.js → encryptMailPassword)
    fs.writeFileSync(path.join(DATA_DIR, "mail.json"), JSON.stringify({ host, port: Number(port), user, pass, from: from || user }, null, 2));
    console.log(`E-posta ayarı kaydedildi: ${user} (${host}:${port}). Yönetim paneli → Mesajlar → "Deneme e-postası gönder" ile kontrol edin.`);
    process.exit(0);
  }
  if (args[0] === "--set-password") {
    console.error("Bu komut kaldırıldı. Yöneticiler yalnızca yönetim panelinden (Yöneticiler bölümü) eklenir.");
    console.error("Hiç yönetici yoksa login.html'de admin / admin ile girip Yöneticiler'den ilk hesabı ekleyin.");
    process.exit(1);
  }
  return false;
}

module.exports = { runCli };
