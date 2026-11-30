// Site server + admin API. No dependencies (Node 18+). The code is in server/ (see README → Klasör yapısı).
//
//   node server.js --set-mail <host> <port> <user> <pass> [from]   SMTP for contact form e-mails
//   node server.js                                      start: http://localhost:8080
//
// Env: PORT (8080), HOST (default: this computer only; "0.0.0.0" to serve on the network),
//      DATA_DIR (account + backups, default ./data),
//      SECURE_COOKIE=1 when the site is served over HTTPS,
//      PUBLIC_URL (e.g. https://manisadagcilik.org): address used in the gallery QR links,
//      TC_KEY (64 hex characters): key for the encrypted T.C. numbers (default: data/secret.key).
//
// The admin panel (admin.html) saves activities to js/events-data.js and the other
// sections (js/content-schema.js) to js/content-data.js, so the public pages stay
// plain static files that work on any host.
"use strict";
const { runCli } = require("./server/cli");

if (!runCli(process.argv.slice(2))) require("./server/app").start();
