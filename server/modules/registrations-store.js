// Form registrations on disk. Private list: data/registrations.json
//   [{ id, event, name, phone?, email?, phoneHash, emailHash, tc?, license?, stop?, consentText, at,
//      source?, addedBy?, piiRemovedAt? }]
// T.C. numbers are encrypted in the file (lib/secret.js) and decrypted when read.
// "phoneHash" / "emailHash" are keyed hashes of the phone and e-mail (lib/secret.js). They are never
// deleted and never sent to the panel or shown anywhere: a participant is recognised by them (Kayıtlarım,
// cancelling, duplicate check, Kişiler) also after the phone, e-mail and T.C. were deleted once the
// activity was over (registrations.js → purgePastPersonalData).
"use strict";
const path = require("path");
const { DATA_DIR } = require("../config");
const { isEnc, decrypt, openFields, sealFields, hasPlainField, phoneHash, emailHash } = require("../lib/secret");
const { readJsonFile, writeJsonFile } = require("../lib/storage");

const REG_FILE = path.join(DATA_DIR, "registrations.json");
const SECRET = ["tc"]; // stored only encrypted

// The file as stored (T.C. numbers still encrypted)
function readRawRegs() {
  const list = readJsonFile(REG_FILE, []);
  return Array.isArray(list) ? list : [];
}

// The hashes always follow the phone / e-mail while these are there; once deleted, the hashes stay.
// "phoneEnc" (encrypted phone copy of the previous version) is turned into the hash and dropped.
function addHashes(r) {
  let phone = r.phone;
  if (!phone && isEnc(r.phoneEnc)) { try { phone = decrypt(r.phoneEnc); } catch { /* other key */ } }
  delete r.phoneEnc;
  if (phone && phoneHash(phone)) r.phoneHash = phoneHash(phone);
  if (r.email && emailHash(r.email)) r.emailHash = emailHash(r.email);
}

let warned = false;
function readRegs() {
  const list = readRawRegs();
  list.forEach((r) => {
    // wrong or missing key: the ciphertext is kept untouched so it is written back as it was
    if (openFields(r, SECRET) && !warned) {
      console.error("Uyarı: bazı T.C. numaraları çözülemedi (şifreleme anahtarı farklı).");
      warned = true;
    }
    addHashes(r);
  });
  return list;
}
function writeRegs(list) {
  writeJsonFile(REG_FILE, list.map((r) => { addHashes(r); return sealFields(r, SECRET); }));
}

// One participant = the same phone AND the same e-mail (compared by their hashes)
const personOf = (r) => (r.phoneHash && r.emailHash ? r.phoneHash + ":" + r.emailHash : "");

// True when the file still needs updating from older versions (plain T.C., no hashes, "phoneEnc")
const regsNeedSealing = () => readRawRegs().some((r) => hasPlainField(r, SECRET) || "phoneEnc" in r ||
  (r.phone && !r.phoneHash) || (r.email && !r.emailHash));

// "registered" in events-data.js always comes from the registrations file, never from the client
function syncRegistered(list) {
  const counts = {};
  readRegs().forEach((r) => { counts[r.event] = (counts[r.event] || 0) + 1; });
  list.forEach((e) => { if (counts[e.id]) e.registered = counts[e.id]; else delete e.registered; });
  return list;
}

module.exports = { readRegs, writeRegs, personOf, regsNeedSealing, syncRegistered };
