// Admin panel → Ekipman: the club's equipment list (e.g. "Kask", 5 pcs) and who got which item on
// each activity, with "returned" ticks. Admin only: stored in data/equipment.json by server.js.
(function () {
  const $ = (id) => document.getElementById(id);
  const { call, status, getEvents } = window.Admin || {};
  if (!call) return;

  let items = [];
  let loans = {};
  let loaded = false;
  let itemsDirty = false, loansDirty = false;
  let current = ""; // activity shown in "Faaliyette verilen ekipman"
  let allMode = false; // "Tüm faaliyetler" chosen: read-only list of every activity's rows
  const ALL = "*";
  const shown = () => (allMode ? ALL : current);
  const fmtDate = (s) => { const [y, m, d] = s.split("-"); return `${d}.${m}.${y}`; };
  const json = (body) => ({ method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const evTitle = (id) => {
    const e = getEvents().find((x) => x.id === id);
    return e ? `${fmtDate(e.date)} · ${e.title.tr || e.title.en}` : "(silinmiş faaliyet)";
  };
  const itemName = (id) => (items.find((it) => it.id === id) || {}).name || "(bilinmeyen)";
  // pieces not returned yet, from the saved lists (the open activity uses the rows on screen)
  function outCounts(withScreen) {
    const out = {};
    Object.entries(loans).forEach(([ev, rows]) => {
      if (withScreen && ev === current) return;
      rows.forEach((r) => { if (!r.returned) out[r.item] = (out[r.item] || 0) + r.qty; });
    });
    if (withScreen && current) readLoans().forEach((r) => { if (!r.returned && r.item) out[r.item] = (out[r.item] || 0) + (Number(r.qty) || 0); });
    return out;
  }

  async function load() {
    const d = await call("/api/equipment");
    items = d.items || [];
    loans = d.loans || {};
    loaded = true;
  }
  window.addEventListener("beforeunload", (e) => { if ((itemsDirty || loansDirty) && !$("equipment-area").hidden) { e.preventDefault(); e.returnValue = ""; } });

  // two menu pages share this data: "Ekipman Listesi" (equipment) and "Ekipman Dağılımı" (equipmentLoans)
  const PAGES = ["equipment", "equipmentLoans"];
  let inside = false;
  document.addEventListener("adminsection", async (ev) => {
    // leaving both pages drops unsaved edits (like the participants view); reload asks first
    if (!PAGES.includes(ev.detail.section)) { itemsDirty = false; loansDirty = false; inside = false; return; }
    const want = window.Admin.equipmentOpen || "";
    window.Admin.equipmentOpen = "";
    // moving between the two pages keeps what is on screen (also unsaved edits)
    if (inside && loaded) {
      if (want && want !== current && (!loansDirty || confirm("Açık faaliyette kaydedilmemiş değişiklikler var. Başka faaliyete geçilsin mi?"))) { fillEvents(want); openEvent(want); }
      return;
    }
    inside = true;
    status($("eq-status"), loaded ? "" : "Yükleniyor…");
    try {
      await load();
      status($("eq-status"), "");
      renderItems();
      fillEvents(want || shown());
      openEvent($("eq-event").value);
      renderOut();
    } catch (err) {
      status($("eq-status"), err.message === "Bulunamadı" ? "Sunucu bu işlemi tanımıyor: sunucuyu yeniden başlatın (pencerede Ctrl+C, sonra baslat.cmd)." : err.message, "error");
    }
  });
  document.addEventListener("adminevents", () => { if (!$("equipment-area").hidden) { fillEvents(shown()); if (allMode) renderAll(); } });

  // ---------- Equipment list ----------
  const number = (box) => [...box.children].forEach((r, i) => { r.querySelector(".p-no").textContent = i + 1; });
  function readItems() {
    return [...$("eq-items").children].map((r) => ({
      id: r.dataset.id || undefined,
      name: r.querySelector('[data-f="name"]').value.trim(),
      total: Number(r.querySelector('[data-f="total"]').value),
      note: r.querySelector('[data-f="note"]').value.trim()
    }));
  }
  function updateCounts() {
    const out = outCounts(true);
    [...$("eq-items").children].forEach((r) => {
      const n = out[r.dataset.id] || 0;
      const free = Number(r.querySelector('[data-f="total"]').value || 0) - n;
      r.querySelector('[data-f="out"]').textContent = n;
      const f = r.querySelector('[data-f="free"]');
      f.textContent = free;
      f.classList.toggle("is-over", free < 0);
    });
    $("eq-item-count").textContent = $("eq-items").children.length || "";
    fillItemSelects();
  }
  function addItem(it = {}) {
    const row = $("eq-item-tpl").content.firstElementChild.cloneNode(true);
    row.dataset.id = it.id || "";
    row.querySelector('[data-f="name"]').value = it.name || "";
    row.querySelector('[data-f="total"]').value = it.total !== undefined ? it.total : 1;
    row.querySelector('[data-f="note"]').value = it.note || "";
    row.querySelectorAll("input").forEach((i) => i.addEventListener("input", () => {
      itemsDirty = true;
      status($("eq-items-status"), "Kaydedilmemiş değişiklik var.");
      updateCounts();
    }));
    row.querySelector(".p-remove").addEventListener("click", () => {
      const name = row.querySelector('[data-f="name"]').value.trim();
      if (row.dataset.id && Object.values(loans).some((l) => l.some((r) => r.item === row.dataset.id))) {
        status($("eq-items-status"), `“${name}” faaliyetlerde verilmiş olarak kayıtlı, silinemez.`, "error");
        return;
      }
      if (name && !confirm(`“${name}” silinsin mi?`)) return;
      row.remove();
      number($("eq-items"));
      itemsDirty = true;
      status($("eq-items-status"), "Kaydedilmemiş değişiklik var.");
      updateCounts();
    });
    $("eq-items").appendChild(row);
    number($("eq-items"));
    return row;
  }
  function renderItems() {
    $("eq-items").innerHTML = "";
    items.forEach(addItem);
    itemsDirty = false;
    updateCounts();
  }
  $("eq-add-item").addEventListener("click", () => {
    addItem().querySelector('[data-f="name"]').focus();
    itemsDirty = true;
    updateCounts();
  });
  $("eq-save-items").addEventListener("click", async () => {
    const btn = $("eq-save-items");
    btn.disabled = true;
    status($("eq-items-status"), "Kaydediliyor…");
    try {
      const d = await call("/api/equipment/items", json({ items: readItems() }));
      items = d.items;
      loans = d.loans;
      const keepLoans = loansDirty ? readLoans() : null;
      renderItems();
      if (keepLoans) { renderLoans(keepLoans); loansDirty = true; }
      if (allMode) renderAll();
      renderOut();
      status($("eq-items-status"), "Kaydedildi.", "success");
    } catch (err) {
      status($("eq-items-status"), err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  // ---------- Equipment given on one activity ----------
  function fillEvents(want) {
    const sel = $("eq-event");
    const list = getEvents().slice().sort((a, b) => b.date.localeCompare(a.date));
    sel.innerHTML = '<option value="">Faaliyet seçin…</option>';
    const all = document.createElement("option");
    all.value = ALL;
    const total = Object.values(loans).reduce((n, l) => n + l.length, 0);
    all.textContent = `Tüm faaliyetler${total ? ` (${total} satır)` : ""}`;
    sel.appendChild(all);
    list.forEach((e) => {
      const o = document.createElement("option");
      o.value = e.id;
      const n = (loans[e.id] || []).length;
      o.textContent = `${fmtDate(e.date)} · ${e.title.tr || e.title.en}${n ? ` (${n} satır)` : ""}`;
      sel.appendChild(o);
    });
    // lists of deleted activities stay reachable (e.g. to mark items returned)
    Object.keys(loans).filter((id) => !list.some((e) => e.id === id)).forEach((id) => {
      const o = document.createElement("option");
      o.value = id;
      o.textContent = `(silinmiş faaliyet ${id}) (${loans[id].length} satır)`;
      sel.appendChild(o);
    });
    if ([...sel.options].some((o) => o.value === want)) sel.value = want;
  }
  $("eq-event").addEventListener("change", () => {
    if (loansDirty && !confirm("Bu faaliyette kaydedilmemiş değişiklikler var. Başka faaliyete geçilsin mi?")) { $("eq-event").value = shown(); return; }
    openEvent($("eq-event").value);
  });

  async function openEvent(id) {
    allMode = id === ALL;
    $("eq-all-box").hidden = !allMode;
    if (allMode) { id = ""; renderAll(); }
    current = id;
    loansDirty = false;
    status($("eq-loans-status"), "");
    $("eq-loan-box").hidden = !id;
    if (!id) { $("eq-loans").innerHTML = ""; updateCounts(); return; }
    renderLoans(loans[id] || []);
    // participants of the activity as suggestions for "Kişi"
    const dl = $("eq-people");
    dl.innerHTML = "";
    try {
      const [r, m] = await Promise.all([call("/api/registrations"), call(`/api/manual?e=${id}`).catch(() => ({ slots: [] }))]);
      if (current !== id) return;
      const names = new Set();
      r.registrations.filter((x) => x.event === id).forEach((x) => names.add(x.name));
      (m.slots || []).forEach((s) => { if (s.name) names.add(s.name); });
      [...names].sort((a, b) => a.localeCompare(b, "tr")).forEach((n) => {
        const o = document.createElement("option");
        o.value = n;
        dl.appendChild(o);
      });
    } catch { /* suggestions only */ }
  }

  // a new row's select gets its options only in fillItemSelects; until then the item is in data-v
  const itemOf = (sel) => (sel.options.length ? sel.value : sel.dataset.v || "");
  function fillItemSelects() {
    const out = outCounts(true);
    $("eq-loans").querySelectorAll('[data-f="item"]').forEach((sel) => {
      const v = itemOf(sel);
      sel.innerHTML = '<option value="">Ekipman seçin…</option>';
      items.forEach((it) => {
        const o = document.createElement("option");
        o.value = it.id;
        o.textContent = `${it.name} (mevcut ${it.total - (out[it.id] || 0)} / ${it.total})`;
        sel.appendChild(o);
      });
      sel.value = v;
    });
  }
  function readLoans() {
    return [...$("eq-loans").children].map((r) => ({
      id: r.dataset.id || undefined,
      person: r.querySelector('[data-f="person"]').value.trim(),
      item: itemOf(r.querySelector('[data-f="item"]')),
      qty: Number(r.querySelector('[data-f="qty"]').value),
      returned: r.querySelector('[data-f="returned"]').checked,
      note: r.querySelector('[data-f="note"]').value.trim()
    }));
  }
  const loanChanged = () => { loansDirty = true; status($("eq-loans-status"), "Kaydedilmemiş değişiklik var."); updateCounts(); };
  function addLoan(l = {}) {
    const row = $("eq-loan-tpl").content.firstElementChild.cloneNode(true);
    row.dataset.id = l.id || "";
    row.querySelector('[data-f="person"]').value = l.person || "";
    row.querySelector('[data-f="item"]').dataset.v = l.item || "";
    row.querySelector('[data-f="qty"]').value = l.qty || 1;
    row.querySelector('[data-f="returned"]').checked = !!l.returned;
    row.querySelector('[data-f="note"]').value = l.note || "";
    row.classList.toggle("is-returned", !!l.returned);
    row.querySelectorAll("input, select").forEach((i) => i.addEventListener(i.type === "checkbox" || i.tagName === "SELECT" ? "change" : "input", () => {
      row.classList.toggle("is-returned", row.querySelector('[data-f="returned"]').checked);
      loanChanged();
    }));
    row.querySelector(".p-remove").addEventListener("click", () => {
      const who = row.querySelector('[data-f="person"]').value.trim();
      if (who && !confirm(`${who} satırı silinsin mi?`)) return;
      row.remove();
      number($("eq-loans"));
      loanChanged();
    });
    $("eq-loans").appendChild(row);
    number($("eq-loans"));
    return row;
  }
  function renderLoans(list) {
    $("eq-loans").innerHTML = "";
    list.forEach(addLoan);
    updateCounts();
  }
  $("eq-add-loan").addEventListener("click", () => {
    if (!items.length) { status($("eq-loans-status"), "Önce Ekipmanlar → Ekipman Listesi sayfasında ekipman ekleyip kaydedin.", "error"); return; }
    addLoan().querySelector('[data-f="person"]').focus();
    loanChanged();
  });
  async function saveLoans(force) {
    return call("/api/equipment/loans", json({ event: current, rows: readLoans(), force }));
  }
  $("eq-save-loans").addEventListener("click", async () => {
    const btn = $("eq-save-loans");
    btn.disabled = true;
    status($("eq-loans-status"), "Kaydediliyor…");
    try {
      let d;
      try { d = await saveLoans(false); } catch (err) {
        if (!err.message.startsWith("full:")) throw err;
        if (!confirm(`Yeterli ekipman yok — ${err.message.slice(5)}.\n\nYine de kaydedilsin mi?`)) { status($("eq-loans-status"), "Kaydedilmedi.", "error"); return; }
        d = await saveLoans(true);
      }
      items = d.items;
      loans = d.loans;
      loansDirty = false;
      renderLoans(loans[current] || []);
      fillEvents(shown());
      renderOut();
      status($("eq-loans-status"), "Kaydedildi.", "success");
    } catch (err) {
      status($("eq-loans-status"), err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  // ---------- Rows of every activity (all / not returned) ----------
  const evDate = (id) => (getEvents().find((e) => e.id === id) || {}).date || "";
  function allRows(keep) {
    const rows = [];
    Object.entries(loans).forEach(([ev, list]) => list.forEach((r) => { if (keep(r)) rows.push({ ev, ...r }); }));
    return rows.sort((a, b) => evDate(b.ev).localeCompare(evDate(a.ev)) || a.person.localeCompare(b.person, "tr"));
  }
  function jumpTo(ev) {
    if (ev === current) return $("eq-loan-box").scrollIntoView({ behavior: "smooth" });
    if (loansDirty && !confirm("Açık faaliyette kaydedilmemiş değişiklikler var. Başka faaliyete geçilsin mi?")) return;
    fillEvents(ev);
    openEvent(ev);
    $("eq-loan-box").scrollIntoView({ behavior: "smooth" });
  }
  // cells: texts of the leading columns; the last column is the "Aç" button
  function tableRow(cells, ev) {
    const tr = document.createElement("tr");
    cells.forEach((c, i) => {
      const td = document.createElement("td");
      if (i === 0) td.className = "t-title";
      td.textContent = c;
      tr.appendChild(td);
    });
    const td = document.createElement("td");
    td.className = "t-actions";
    td.innerHTML = '<button type="button" class="admin-secondary">Aç</button>';
    td.firstElementChild.addEventListener("click", () => jumpTo(ev));
    tr.appendChild(td);
    return tr;
  }

  function renderAll() {
    const tb = $("eq-all");
    tb.innerHTML = "";
    const rows = allRows(() => true);
    rows.forEach((r) => tb.appendChild(tableRow([evTitle(r.ev), r.person, itemName(r.item), r.qty, r.returned ? "Edildi" : "Dışarıda", r.note || ""], r.ev)));
    $("eq-all-empty").hidden = rows.length > 0;
    tb.closest(".admin-table-wrap").hidden = rows.length === 0;
  }

  function renderOut() {
    const tb = $("eq-out");
    tb.innerHTML = "";
    const rows = allRows((r) => !r.returned);
    rows.forEach((r) => tb.appendChild(tableRow([evTitle(r.ev), r.person, itemName(r.item), r.qty], r.ev)));
    $("eq-out-count").textContent = rows.reduce((n, r) => n + r.qty, 0) || "";
    $("eq-out-empty").hidden = rows.length > 0;
    tb.closest(".admin-table-wrap").hidden = rows.length === 0;
  }
})();
