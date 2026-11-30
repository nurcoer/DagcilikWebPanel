// Blocked IPs (admin panel → Engellenen IP'ler).
// 1) fail2ban on the host (Linux): "fail2ban-client status [jail]" lists the jails and their banned IPs,
//    "fail2ban-client set <jail> unbanip <ip>" lifts a ban. fail2ban needs root: run the server as root or
//    set FAIL2BAN_SUDO=1 with a sudoers rule for fail2ban-client. FAIL2BAN_CLIENT = path of the command.
// 2) The site's own temporary blocks (wrong logins / login codes, form and upload limits): lib/limits.js.
"use strict";
const net = require("net");
const { execFile } = require("child_process");
const { send, readJson, httpError } = require("../lib/http");
const limits = require("../lib/limits");

const F2B_CLIENT = process.env.FAIL2BAN_CLIENT || "fail2ban-client";
const F2B_SUDO = process.env.FAIL2BAN_SUDO === "1";
const JAIL_RE = /^[A-Za-z0-9_.@-]{1,64}$/;
const validBanIp = (ip) => {
  if (typeof ip !== "string") return false;
  const [addr, bits, extra] = ip.split("/");
  if (extra !== undefined || !net.isIP(addr)) return false;
  return bits === undefined || (/^\d{1,3}$/.test(bits) && Number(bits) <= (addr.includes(":") ? 128 : 32));
};
function f2b(args) {
  const [cmd, list] = F2B_SUDO ? ["sudo", ["-n", F2B_CLIENT, ...args]] : [F2B_CLIENT, args];
  return new Promise((resolve, reject) => {
    execFile(cmd, list, { timeout: 15000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (!err) return resolve(String(stdout));
      const text = String(stderr || stdout || err.message).trim();
      let msg;
      if (err.code === "ENOENT") msg = process.platform === "win32"
        ? "fail2ban yalnızca Linux sunucularda çalışır; bu bilgisayar Windows olduğu için fail2ban listesi boş. Site Linux sunucuya taşındığında burada görünür. Aşağıdaki \"Sitenin kendi engelleri\" Windows'ta da çalışır."
        : "fail2ban bu sunucuda kurulu değil (fail2ban-client bulunamadı). Kurulum: sudo apt install fail2ban";
      else if (/permission|izin|denied|password is required|sudo/i.test(text)) msg = "fail2ban'a erişim yetkisi yok. Sunucuyu root olarak çalıştırın ya da FAIL2BAN_SUDO=1 ile sudo kuralı tanımlayın.";
      else if (/not running|connect|socket/i.test(text)) msg = "fail2ban servisi çalışmıyor (fail2ban-server).";
      else msg = "fail2ban hatası: " + text.slice(0, 300);
      reject(httpError(502, msg));
    });
  });
}
// "|- Jail list:\tsshd, nginx" / "`- Banned IP list:\t1.2.3.4 5.6.7.8"
const f2bField = (out, label) => {
  const m = new RegExp(`${label}:\\s*(.*)$`, "mi").exec(out);
  return m ? m[1].trim() : "";
};
function parseJails(out) {
  return f2bField(out, "Jail list").split(/[,\s]+/).filter((j) => JAIL_RE.test(j));
}
function parseJail(name, out) {
  const num = (label) => Number(f2bField(out, label)) || 0;
  return {
    name,
    banned: f2bField(out, "Banned IP list").split(/\s+/).filter(validBanIp),
    currentlyFailed: num("Currently failed"),
    totalFailed: num("Total failed"),
    currentlyBanned: num("Currently banned"),
    totalBanned: num("Total banned")
  };
}
async function fail2banStatus() {
  try {
    const jails = parseJails(await f2b(["status"]));
    const list = [];
    for (const j of jails) list.push(parseJail(j, await f2b(["status", j])));
    return { available: true, jails: list };
  } catch (err) {
    return { available: false, error: err.message, jails: [] };
  }
}
// The site's own blocks: only entries that are blocking right now
const APP_LIMITS = [
  { key: "login", label: "Yönetici girişi (hatalı şifre / giriş kodu)", map: limits.failures, max: 5 },
  { key: "register", label: "Kayıt formu (çok fazla kayıt)", map: limits.regsByIp, max: 20 },
  { key: "contact", label: "İletişim formu (çok fazla mesaj)", map: limits.contactByIp, max: 5 },
  { key: "cancel", label: "Kayıt iptali (çok fazla deneme)", map: limits.cancelByIp, max: 10 },
  { key: "lookup", label: "Kayıtlarım sorgusu (çok fazla deneme)", map: limits.lookupByIp, max: 30 },
  { key: "upload", label: "Galeri yükleme (çok fazla fotoğraf)", map: limits.uploadsByIp, max: 300 }
];
function appBlocks() {
  const now = Date.now();
  const out = [];
  APP_LIMITS.forEach((l) => l.map.forEach((v, ip) => {
    if (v.until > now && v.count >= l.max) out.push({ kind: l.key, label: l.label, ip, count: v.count, until: new Date(v.until).toISOString() });
  }));
  return out.sort((a, b) => a.until.localeCompare(b.until));
}

async function routes(req, res, pathname, { session }) {
  if (pathname === "/api/bans" && req.method === "GET") {
    return send(res, 200, { fail2ban: await fail2banStatus(), app: appBlocks() });
  }
  if (pathname === "/api/bans/unban" && req.method === "POST") {
    const body = await readJson(req, 4096);
    if (!validBanIp(body.ip)) throw httpError(400, "Geçersiz IP adresi");
    if (body.source === "app") {
      const l = APP_LIMITS.find((x) => x.key === body.kind);
      if (!l) throw httpError(400, "Geçersiz engel türü");
      l.map.delete(body.ip);
      console.log(`Engel kaldırıldı (${l.key}): ${body.ip} — ${session.user}`);
    } else if (body.source === "fail2ban") {
      if (typeof body.jail !== "string" || !JAIL_RE.test(body.jail)) throw httpError(400, "Geçersiz jail adı");
      await f2b(["set", body.jail, "unbanip", body.ip]);
      console.log(`fail2ban engeli kaldırıldı (${body.jail}): ${body.ip} — ${session.user}`);
    } else {
      throw httpError(400, "Geçersiz istek");
    }
    return send(res, 200, { fail2ban: await fail2banStatus(), app: appBlocks() });
  }
  return null;
}

module.exports = { routes };
