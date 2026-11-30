// Encryption of personal data on disk: T.C. numbers, the board members' phone / e-mail in
// js/content-data.js and the SMTP password. AES-256-GCM: "enc:v1:<iv>:<tag>:<ciphertext>" (base64).
// Key: TC_KEY env (64 hex characters) or data/secret.key, created on first use.
// Without the key the encrypted values cannot be recovered, so back up data/secret.key separately.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { DATA_DIR } = require("../config");

const KEY_FILE = path.join(DATA_DIR, "secret.key");
const ENC_PREFIX = "enc:v1:";
const isEnc = (v) => typeof v === "string" && v.startsWith(ENC_PREFIX);

let key = null;
function getKey() {
  if (key) return key;
  const env = process.env.TC_KEY;
  if (env) {
    if (!/^[0-9a-fA-F]{64}$/.test(env)) throw new Error("TC_KEY 64 karakterlik hex olmalı");
    return (key = Buffer.from(env, "hex"));
  }
  try {
    const hex = fs.readFileSync(KEY_FILE, "utf8").trim();
    if (/^[0-9a-f]{64}$/i.test(hex)) return (key = Buffer.from(hex, "hex"));
    throw new Error(`${KEY_FILE} bozuk`);
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const fresh = crypto.randomBytes(32);
  fs.writeFileSync(KEY_FILE, fresh.toString("hex") + "\n", { mode: 0o600, flag: "wx" });
  console.log(`T.C. şifreleme anahtarı oluşturuldu: ${KEY_FILE} (bu dosyayı ayrıca yedekleyin)`);
  return (key = fresh);
}

function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", getKey(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ENC_PREFIX + [iv, c.getAuthTag(), data].map((b) => b.toString("base64")).join(":");
}
function decrypt(stored) {
  const [iv, tag, data] = stored.slice(ENC_PREFIX.length).split(":").map((x) => Buffer.from(x, "base64"));
  const d = crypto.createDecipheriv("aes-256-gcm", getKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString("utf8");
}

// Record fields kept encrypted in a JSON file (e.g. a registration's "tc").
// openFields decrypts them in place after reading. A value that cannot be decrypted (different key) is
// moved to "<field>Enc" so sealFields writes it back unchanged. Returns true if some value failed.
function openFields(rec, fields) {
  let failed = false;
  fields.forEach((f) => {
    if (!isEnc(rec[f])) return; // older plain values: encrypted on the next write
    try { rec[f] = decrypt(rec[f]); } catch { rec[f + "Enc"] = rec[f]; delete rec[f]; failed = true; }
  });
  return failed;
}
// A copy of the record ready to be written: the fields encrypted
function sealFields(rec, fields) {
  const x = { ...rec };
  fields.forEach((f) => {
    if (x[f + "Enc"]) { x[f] = x[f + "Enc"]; delete x[f + "Enc"]; } else if (x[f]) x[f] = encrypt(x[f]);
  });
  return x;
}
// True when one of the fields is still stored in plain text
const hasPlainField = (rec, fields) => fields.some((f) => typeof rec[f] === "string" && rec[f] && !isEnc(rec[f]));

// Keyed hash (HMAC-SHA256 with the same key) of a phone number or e-mail address: the same value always
// gives the same hash, but the value cannot be read back from it. Registrations keep "phoneHash" and
// "emailHash" after the phone / e-mail themselves are deleted, so a returning participant is recognised.
// Without the key, new hashes no longer match the old ones.
const normPhone = (v) => String(v || "").replace(/\D/g, "").slice(-10);
const normEmail = (v) => String(v || "").trim().toLowerCase();
const keyedHash = (kind, value) => crypto.createHmac("sha256", getKey()).update(kind + ":" + value).digest("hex");
const phoneHash = (phone) => (normPhone(phone).length === 10 ? keyedHash("phone", normPhone(phone)) : "");
const emailHash = (email) => (normEmail(email) ? keyedHash("email", normEmail(email)) : "");

module.exports = { ENC_PREFIX, isEnc, encrypt, decrypt, openFields, sealFields, hasPlainField, keyedHash, phoneHash, emailHash };
