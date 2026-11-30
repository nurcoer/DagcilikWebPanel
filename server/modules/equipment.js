// Equipment (admin panel → Ekipmanlar: Ekipman Listesi, Ekipman Dağılımı).
// Club inventory (e.g. "Kask", 5 pcs) and who got which item on each activity. Admin only: kept in
// data/equipment.json, never written to a public js/*-data.js file.
// { items: [{ id, name, total, note }], loans: { eventId: [{ id, item, person, qty, returned, note }] } }
"use strict";
const path = require("path");
const { DATA_DIR } = require("../config");
const { send, readJson, httpError } = require("../lib/http");
const { ID_RE, newId } = require("../lib/validate");
const { readJsonFile, writeJsonFile } = require("../lib/storage");
const { findEvent } = require("./events");

const EQUIPMENT_FILE = path.join(DATA_DIR, "equipment.json");

function readEquipment() {
  const d = readJsonFile(EQUIPMENT_FILE, null);
  if (!d) return { items: [], loans: {} };
  return { items: Array.isArray(d.items) ? d.items : [], loans: d.loans && typeof d.loans === "object" ? d.loans : {} };
}
function writeEquipment(d) {
  writeJsonFile(EQUIPMENT_FILE, d);
}

// Row checks: the message names the row ("3. satır: …")
const text = (v, max, field, line, required) => {
  const s = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
  if (required && !s) throw httpError(400, `${line}. satır: ${field} boş olamaz`);
  if (s.length > max) throw httpError(400, `${line}. satır: ${field} en fazla ${max} karakter`);
  return s;
};
const whole = (v, min, max, field, line) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw httpError(400, `${line}. satır: ${field} ${min}–${max} arasında bir tam sayı olmalı`);
  return n;
};

// pieces of each item given out and not returned yet (optionally leaving one activity out)
function itemsOut(loans, exceptEvent) {
  const out = {};
  Object.entries(loans).forEach(([ev, rows]) => {
    if (ev === exceptEvent || !Array.isArray(rows)) return;
    rows.forEach((r) => { if (!r.returned) out[r.item] = (out[r.item] || 0) + r.qty; });
  });
  return out;
}

// Ekipman Listesi: the whole inventory is saved at once
function saveItems(body) {
  if (!Array.isArray(body.items) || body.items.length > 1000) throw httpError(400, "Liste bekleniyor");
  const d = readEquipment();
  const seen = new Set();
  const items = body.items.map((x, i) => {
    const line = i + 1;
    const id = x && typeof x.id === "string" && ID_RE.test(x.id) ? x.id : newId();
    if (seen.has(id)) throw httpError(400, `${line}. satır: yinelenen kayıt`);
    seen.add(id);
    const name = text(x && x.name, 80, "ekipman adı", line, true);
    const total = whole(x && x.total, 0, 100000, "adet", line);
    const note = text(x && x.note, 200, "not", line);
    return note ? { id, name, total, note } : { id, name, total };
  });
  const names = new Set();
  items.forEach((it) => {
    const k = it.name.toLocaleLowerCase("tr");
    if (names.has(k)) throw httpError(400, `“${it.name}” listede iki kez var`);
    names.add(k);
  });
  // an item that is on any activity's list can't be deleted (the history would lose its name)
  const used = new Set(Object.values(d.loans).flat().map((r) => r.item));
  const gone = d.items.filter((it) => !seen.has(it.id) && used.has(it.id));
  if (gone.length) throw httpError(400, `“${gone[0].name}” faaliyetlerde verilmiş olarak kayıtlı, silinemez. Önce o faaliyetlerin ekipman listesinden çıkarın.`);
  d.items = items;
  writeEquipment(d);
  return d;
}

// Ekipman Dağılımı: the rows of one activity
function saveLoans(body) {
  const ev = typeof body.event === "string" && ID_RE.test(body.event) ? findEvent(body.event) : null;
  const d = readEquipment();
  // a deleted activity's list can still be edited (e.g. to mark items returned) but not created
  if (!ev && !(typeof body.event === "string" && d.loans[body.event])) throw httpError(404, "Faaliyet bulunamadı");
  if (!Array.isArray(body.rows) || body.rows.length > 2000) throw httpError(400, "Geçersiz liste");
  const byId = new Map(d.items.map((it) => [it.id, it]));
  const rows = body.rows.map((x, i) => {
    const line = i + 1;
    const item = x && byId.has(x.item) ? x.item : null;
    if (!item) throw httpError(400, `${line}. satır: ekipman seçin`);
    const person = text(x.person, 80, "kişi", line, true);
    const qty = whole(x.qty, 1, 1000, "adet", line);
    const note = text(x.note, 200, "not", line);
    const id = typeof x.id === "string" && ID_RE.test(x.id) ? x.id : newId();
    const r = { id, item, person, qty, returned: x.returned === true };
    if (note) r.note = note;
    return r;
  });
  // stock check: given here and not returned + still out on other activities ≤ total
  const out = itemsOut(d.loans, body.event);
  const here = {};
  rows.forEach((r) => { if (!r.returned) here[r.item] = (here[r.item] || 0) + r.qty; });
  const over = Object.keys(here).filter((k) => here[k] + (out[k] || 0) > byId.get(k).total);
  if (over.length && body.force !== true) {
    const it = byId.get(over[0]);
    throw httpError(409, `full:${it.name}: toplam ${it.total} adet, başka faaliyetlerde iade edilmemiş ${out[over[0]] || 0}, bu faaliyette ${here[over[0]]}`);
  }
  if (rows.length) d.loans[body.event] = rows; else delete d.loans[body.event];
  writeEquipment(d);
  return d;
}

async function routes(req, res, pathname) {
  if (pathname === "/api/equipment" && req.method === "GET") return send(res, 200, readEquipment());
  if (pathname === "/api/equipment/items" && req.method === "PUT") return send(res, 200, saveItems(await readJson(req, 512 * 1024)));
  if (pathname === "/api/equipment/loans" && req.method === "PUT") return send(res, 200, saveLoans(await readJson(req, 512 * 1024)));
  return null;
}

module.exports = { routes };
