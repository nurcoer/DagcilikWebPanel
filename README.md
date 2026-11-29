# Dağcılık / Mountaineering

A bilingual (Turkish + English) static website about mountaineering: featured peaks in Türkiye, safety rules, a gear list and a contact form.

## Run

No build step. Open `index.html` in a browser, or serve the folder:

```sh
npx serve .
# or
python -m http.server 8000
```

## Admin panel (activities)

Activities and the other site sections (boards, news, blog, contact info, corporate pages) are managed at `login.html` → `admin.html`, which has a collapsible sidebar with add / edit / delete / reorder for every section. This needs the small Node server (Node 18+, no dependencies):

```sh
node server.js --set-password <kullanici> <sifre>   # once: create the admin account (data/admin.json)
node server.js     # or: npm start, or double-click baslat.cmd → http://localhost:8080/login.html
```

Saving rewrites `js/events-data.js` (activities) or `js/content-data.js` (all other sections); previous versions go to `data/backups/`. Photo uploads go to `img/faaliyetler/` and `img/icerik/`. To add a section or a field, edit `js/content-schema.js`: the panel forms and the server validation both read it. The public pages stay static: after editing, the folder can be uploaded to any static host as before (`data/` and `server.js` are not needed there). To run the panel on a server instead, use `HOST=0.0.0.0` behind HTTPS with `SECURE_COOKIE=1`.


## Gallery and QR photo upload

Every activity can have a photo album (`galeri.html`). In the admin panel → Galeri, create a QR code for an activity and share it (PNG download, link, WhatsApp) with the participants after the activity. Scanning it opens `yukle.html`, where they upload their photos; the photos are resized in the browser (EXIF/GPS data removed) and wait for approval: they appear in the album only after the admin approves them in the panel (Galeri → Onay bekleyenler; a red counter in the sidebar shows how many are waiting). Rejected photos are deleted. The admin can also delete published photos, add photos (published at once), close the upload link or replace it with a new QR code.

- Participants must be able to reach the server, so uploads only work when the site runs with `node server.js` on a public address (not on a plain static host, and not via `localhost`). Start it with `PUBLIC_URL=https://your-domain` so the QR codes point there.
- Upload links (secret tokens) are kept in `data/gallery-links.json`. Photos waiting for approval are in `data/galeri-bekleyen/` (not publicly served) with their list in `data/gallery-pending.json`; approved photos are listed in `js/gallery-data.js` with files in `img/galeri/<activity id>/`.
- The QR image is drawn with `js/vendor/qrcode.js` ([qrcode-generator](https://www.npmjs.com/package/qrcode-generator) 1.4.4 by Kazuhiko Arase, MIT license, copied unmodified from the npm package).


## Registration forms and participants

Every activity has a registration page (`kayit.html?e=<activity id>`, "Kayıt ol" on the cards). In the activity editor (Katılım formu) the admin opens/closes the form, chooses whether the T.C. number and the license number are not asked, optional or required, and edits the pickup stops. Name, phone, e-mail and the KVKK consent are always required. Each registration lowers the remaining places (capacity − participants entered by hand − form registrations); the form closes when the activity is full, past its deadline or closed.

Registrations are kept in `data/registrations.json` (never served publicly). Admin panel → Katılımcılar lists them per activity (with per-stop counts) and per person (which activities they joined), exports CSV for Excel and deletes registrations (which frees the places). T.C. numbers are masked on screen and included in full only in the CSV.

## Contact form

Messages from the home page contact form are saved in `data/messages.json` (admin panel → Mesajlar) and e-mailed to the first "E-posta" entry under İletişim Bilgileri. Sending needs an SMTP account, set once with:

```sh
node server.js --set-mail smtp.gmail.com 465 club@gmail.com APP_PASSWORD   # saved in data/mail.json
```

(For Gmail use an app password; port 465 = TLS, 587 = STARTTLS. Environment variables SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM override the file.) Mesajlar → "Deneme e-postası gönder" sends a test mail.


## Files

Admin panel → Dosyalar: upload files (PDF, images, Word/Excel/PowerPoint, OpenOffice, TXT, CSV, ZIP; max 20 MB each; content is checked against the extension, HTML/SVG are refused), search/filter, preview images and PDFs, download, rename/add a note, delete. Files are private (`data/dosyalar/`, list in `data/files.json`). "Herkese açık yap" copies a file to `dosyalar/` and gives a link that also works on a static host; the link stays the same when the file is renamed.

## Structure

```
index.html      Page markup (Turkish text by default)
css/style.css   Styles, responsive layout
js/i18n.js      Translations (tr, en) and peak data
js/main.js      Language switching, peak cards, mobile menu, form
faaliyetler.html  Activities page; js/events.js renders cards + detail window
js/events-data.js Activity data (written by the admin panel)
login.html, admin.html  Admin login and panel
js/admin.js     Panel: activities editor
js/admin-content.js  Panel: sidebar + CRUD for the other sections
js/content-schema.js Section/field definitions (shared with server.js)
js/content-data.js   Content of those sections
icerik.html, js/content-page.js  Public pages for those sections (icerik.html?b=board, ?b=news&id=…)
galeri.html, js/gallery-page.js  Gallery: albums per activity, lightbox
yukle.html, js/upload-page.js    Participant photo upload (opened from the QR code)
js/admin-gallery.js  Panel: QR links and photo management
js/image-resize.js   Resizes photos in the browser before upload
kayit.html, js/register-page.js  Activity registration form
js/admin-registrations.js  Panel: participants
js/admin-messages.js       Panel: contact form messages
js/admin-participants.js   Panel: participants of one activity (incl. non-form rows)
js/admin-files.js          Panel: files
server.js       Static server + admin API (login, save, photo upload)
```

## Adding text in both languages

1. Add the key to both `tr` and `en` in `js/i18n.js`.
2. Use it in HTML: `<p data-i18n="your.key">Türkçe metin</p>`.

The chosen language is saved in `localStorage`; on the first visit it follows the browser language and falls back to Turkish.

## Notes

- The contact form only validates in the browser. To actually receive messages, connect it to a backend or a form service.
- Peak elevations and seasons are general information. Check current conditions and permit rules before any climb.
