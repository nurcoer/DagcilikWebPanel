// The site's own temporary blocks, kept in memory: ip -> { count, until }.
// Admin panel → Engellenen IP'ler lists and lifts them (modules/bans.js).
"use strict";

const failures = new Map();    // wrong admin logins / login codes (15 minutes)
const regsByIp = new Map();    // registration form
const contactByIp = new Map(); // contact form
const cancelByIp = new Map();  // participants cancelling a registration
const lookupByIp = new Map();  // "Kayıtlarım" lookups
const uploadsByIp = new Map(); // gallery uploads with a QR link

const HOUR = 60 * 60 * 1000;
// Counts one more attempt from this address (a new one-hour window when the last one is over)
function count(map, ip, windowMs = HOUR) {
  const u = map.get(ip);
  map.set(ip, u && u.until > Date.now() ? { count: u.count + 1, until: u.until } : { count: 1, until: Date.now() + windowMs });
}
// True while the address has used up its attempts
function blocked(map, ip, max) {
  const u = map.get(ip);
  return !!(u && u.until > Date.now() && u.count >= max);
}

// Drops expired entries (keeps memory bounded)
function prune() {
  const now = Date.now();
  [failures, regsByIp, contactByIp, uploadsByIp, cancelByIp, lookupByIp].forEach((m) => m.forEach((v, k) => { if (!(v.until > now)) m.delete(k); }));
}

module.exports = { failures, regsByIp, contactByIp, cancelByIp, lookupByIp, uploadsByIp, count, blocked, prune };
