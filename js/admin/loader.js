// Admin panel (admin.html): puts the sections from admin/*.html into the page, then starts the panel
// scripts in order. To add a section: create admin/<name>.html and js/admin/<name>.js, list them below,
// and add the menu entry in js/content-schema.js (ADMIN_MENU) and js/admin/content.js (CUSTOM).
(function () {
  // markup of each section (admin/<name>.html)
  const SECTIONS = ["events", "registrations", "equipment", "messages", "files", "gallery", "mail", "bans", "admins", "content"];
  // in this order: events.js starts the session and shares window.Admin; content.js (menu + routing) runs last
  const SCRIPTS = [
    "js/vendor/qrcode.js",
    "js/common/image-resize.js",
    "js/admin/events.js",        // Faaliyetler (+ session, window.Admin)
    "js/admin/gallery.js",       // Galeri
    "js/admin/registrations.js", // Katılımcılar
    "js/admin/participants.js",  // Faaliyetler → Katılımcılar
    "js/admin/equipment.js",     // Ekipmanlar
    "js/admin/files.js",         // Dosyalar
    "js/admin/messages.js",      // Mesajlar
    "js/admin/users.js",         // Yöneticiler
    "js/admin/bans.js",          // Engellenen IP'ler
    "js/admin/mail.js",          // E-posta Ayarları
    "js/admin/content.js"        // menu, routing (#section) and the other sections
  ];

  const main = document.querySelector("main.admin-content");
  const fail = (msg) => {
    document.body.insertAdjacentHTML("beforeend", '<p class="container form-status error" style="padding-top:2rem"></p>');
    document.body.lastElementChild.textContent = msg;
  };
  if (location.protocol === "file:") {
    fail("Panel için sunucuyu başlatın: node server.js — ardından http://127.0.0.1:8080/login.html adresini açın.");
    return;
  }

  Promise.all(SECTIONS.map((name) => fetch(`admin/${name}.html`).then((r) => {
    if (!r.ok) throw new Error(name);
    return r.text();
  }))).then((parts) => {
    main.insertAdjacentHTML("beforeend", parts.join("\n"));
    SCRIPTS.forEach((src) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = false; // dynamically added scripts would otherwise run in any order
      document.body.appendChild(s);
    });
  }).catch(() => {
    fail("Panel bölümleri yüklenemedi. Sunucuyu yeniden başlatıp (baslat.cmd) sayfayı yenileyin.");
  });
})();
