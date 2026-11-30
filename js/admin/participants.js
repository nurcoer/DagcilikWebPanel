// Admin panel → Faaliyetler → "Katılımcılar": everyone joining one activity.
// Form registrations are listed read-only (managed in the Katılımcılar menu); the non-form
// participants get one editable row each (count = the activity's "participants" number):
// pick from Yönetim/Denetim/Teknik, type by hand, or leave empty. Stored privately by server.js.
(function () {
  const $ = (id) => document.getElementById(id);
  const { call, status, getEvents, setEvents } = window.Admin || {};
  if (!call) return;

  const view = $("participants-view");
  let ev = null;
  let regs = [];
  let dirty = false;
  const SECTIONS = [["board", "Yönetim Kurulu"], ["audit", "Denetim Kurulu"], ["technical", "Teknik Birim"]];
  const people = (key) => (window.Admin.getContent ? window.Admin.getContent(key) : []);
  const fmtDate = (s) => { const [y, m, d] = s.split("-"); return `${d}.${m}.${y}`; };
  const fmtTime = (iso) => new Date(iso).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const maskTc = (tc) => (tc ? tc.slice(0, 3) + "*****" + tc.slice(-3) : "—");

  function show(on) {
    view.hidden = !on;
    $("list-view").hidden = on;
    if (on) $("edit-view").hidden = true;
    window.scrollTo(0, 0);
  }
  const leave = () => !dirty || confirm("Kaydedilmemiş değişiklikler var. Sayfadan çıkılsın mı?");
  $("p-back").addEventListener("click", () => { if (leave()) { dirty = false; show(false); } });
  document.addEventListener("adminsection", () => { view.hidden = true; dirty = false; });
  window.addEventListener("beforeunload", (e) => { if (dirty && !view.hidden) { e.preventDefault(); e.returnValue = ""; } });

  document.addEventListener("adminparticipants", async (e) => {
    ev = getEvents().find((x) => x.id === e.detail.id);
    if (!ev) return;
    dirty = false;
    show(true);
    $("p-title").textContent = ev.title.tr || ev.title.en;
    $("p-sub").textContent = `${fmtDate(ev.date)} · son katılım ${fmtDate(ev.deadline)}`;
    $("p-slots").innerHTML = "";
    $("p-regs").innerHTML = "";
    status($("p-status"), "Yükleniyor…");
    status($("p-save-status"), "");
    try {
      const [r, m] = await Promise.all([call("/api/registrations"), call(`/api/manual?e=${ev.id}`)]);
      regs = r.registrations.filter((x) => x.event === ev.id).sort((a, b) => a.at.localeCompare(b.at));
      status($("p-status"), "");
      renderRegs();
      // one row per non-form participant; names saved earlier beyond a lowered count stay visible
      const saved = m.slots || [];
      const lastFilled = saved.reduce((n, s, i) => (s.name || s.phone || s.phoneRemoved ? i + 1 : n), 0);
      const n = Math.max(ev.participants || 0, lastFilled);
      for (let i = 0; i < n; i++) addSlot(saved[i] || {});
      if (lastFilled > (ev.participants || 0)) {
        status($("p-save-status"), `Form dışı sayısı ${ev.participants || 0} ama ${lastFilled} satırda kayıtlı isim var; kaydedince sayı ${n} olur. İstemediğiniz satırları silin.`, "error");
        dirty = true;
      }
      summary();
    } catch (err) {
      status($("p-status"), err.message === "Bulunamadı" ? "Sunucu bu işlemi tanımıyor: sunucuyu yeniden başlatın (pencerede Ctrl+C, sonra baslat.cmd)." : err.message, "error");
    }
  });

  function summary() {
    const slots = $("p-slots").children.length;
    const total = slots + regs.length;
    const named = [...$("p-slots").children].filter((r) => r.querySelector('[data-f="name"]').value.trim()).length;
    const box = $("p-summary");
    box.innerHTML = `
      <div class="r-stat"><strong></strong><span>Formdan kayıt</span></div>
      <div class="r-stat"><strong></strong><span>Form dışı (isimli)</span></div>
      <div class="r-stat"><strong></strong><span>Toplam / kontenjan</span></div>
      <div class="r-stat"><strong></strong><span>Kalan yer</span></div>
      <p class="r-form-state"></p>`;
    const s = box.querySelectorAll("strong");
    s[0].textContent = regs.length;
    s[1].textContent = `${slots} (${named})`;
    s[2].textContent = ev.capacity ? `${total} / ${ev.capacity}` : total;
    s[3].textContent = ev.capacity ? Math.max(0, ev.capacity - total) : "Sınırsız";
    if (ev.capacity && total > ev.capacity) s[2].classList.add("is-over");
    const f = ev.form || {};
    box.querySelector(".r-form-state").textContent = `Kayıt formu ${f.open === false ? "kapalı (Katılıma kapalı)" : "açık"} · Kayıt bağlantısı: kayit.html?e=${ev.id}`;
    $("p-reg-count").textContent = regs.length || "";
    $("p-slot-count").textContent = slots || "";
  }

  function renderRegs() {
    const tb = $("p-regs");
    tb.innerHTML = "";
    regs.forEach((r, i) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td></td><td class="t-title"><strong></strong><small></small></td><td class="nowrap"></td><td></td><td class="nowrap mono"></td><td></td><td class="nowrap"></td>`;
      const td = tr.children;
      td[0].textContent = i + 1;
      td[1].querySelector("strong").textContent = r.name;
      td[1].querySelector("small").textContent = r.email || (r.piiRemovedAt ? "e-posta silindi" : "");
      td[2].textContent = r.phone || (r.piiRemovedAt ? "silindi" : "—");
      td[3].textContent = r.stop || "—";
      td[4].textContent = r.tc ? maskTc(r.tc) : r.piiRemovedAt ? "silindi" : "—";
      td[5].textContent = r.license || "—";
      td[6].textContent = fmtTime(r.at);
      if (r.source === "admin") { const t = document.createElement("small"); t.className = "r-src"; t.textContent = "Yönetici ekledi"; td[6].appendChild(t); }
      tb.appendChild(tr);
    });
    $("p-regs-empty").hidden = regs.length > 0;
    tb.closest(".admin-table-wrap").hidden = regs.length === 0;
  }

  // ---- Non-form rows ----
  function fillPick(sel) {
    sel.innerHTML = '<option value="">Listeden seç…</option>';
    SECTIONS.forEach(([key, label]) => {
      const list = people(key);
      if (!list.length) return;
      const g = document.createElement("optgroup");
      g.label = label;
      list.forEach((p) => {
        const o = document.createElement("option");
        o.value = `${key}:${p.id}`;
        const role = p.role ? p.role.tr || p.role.en : "";
        o.textContent = `${p.name}${role ? " — " + role : ""}`;
        g.appendChild(o);
      });
      sel.appendChild(g);
    });
  }
  function number() {
    [...$("p-slots").children].forEach((r, i) => { r.querySelector(".p-no").textContent = i + 1; });
  }
  const changed = () => { dirty = true; status($("p-save-status"), "Kaydedilmemiş değişiklik var.", ""); summary(); };

  function addSlot(s = {}) {
    const row = $("slot-tpl").content.firstElementChild.cloneNode(true);
    const sel = row.querySelector('[data-f="pick"]');
    const name = row.querySelector('[data-f="name"]');
    const phone = row.querySelector('[data-f="phone"]');
    fillPick(sel);
    name.value = s.name || "";
    phone.value = s.phone || "";
    // phone deleted after the activity: the server keeps its hash for this row ("hashOf", not shown)
    row.dataset.hashOf = Number.isInteger(s.hashOf) ? s.hashOf : "";
    if (s.phoneRemoved) phone.placeholder = "silindi";
    row.dataset.ref = s.ref || "";
    if (s.ref && [...sel.options].some((o) => o.value === s.ref)) sel.value = s.ref;
    sel.addEventListener("change", () => {
      const [key, id] = sel.value.split(":");
      const p = people(key).find((x) => x.id === id);
      if (!p) { row.dataset.ref = ""; return changed(); }
      const others = [...$("p-slots").children].filter((r) => r !== row);
      if (others.some((r) => r.dataset.ref === sel.value)) status($("p-status"), `${p.name} başka bir satırda da seçili.`, "error");
      name.value = p.name;
      phone.value = p.phone || "";
      row.dataset.hashOf = "";
      row.dataset.ref = sel.value;
      if (!p.phone) phone.focus();
      changed();
    });
    // typing by hand: the row is no longer linked to a list entry
    name.addEventListener("input", () => { sel.value = ""; row.dataset.ref = ""; row.dataset.hashOf = ""; changed(); });
    phone.addEventListener("input", changed);
    row.querySelector(".p-clear").addEventListener("click", () => { sel.value = ""; name.value = ""; phone.value = ""; row.dataset.ref = ""; row.dataset.hashOf = ""; changed(); });
    row.querySelector(".p-remove").addEventListener("click", () => {
      if ((name.value.trim() || phone.value.trim()) && !confirm(`${name.value.trim() || "Bu satır"} silinsin mi? Form dışı katılımcı sayısı bir azalır.`)) return;
      row.remove();
      number();
      changed();
    });
    $("p-slots").appendChild(row);
    number();
    return row;
  }
  $("p-add-slot").addEventListener("click", () => {
    const row = addSlot();
    changed();
    row.querySelector('[data-f="pick"]').focus();
  });

  async function save(force) {
    const slots = [...$("p-slots").children].map((r) => ({
      name: r.querySelector('[data-f="name"]').value.trim(),
      phone: r.querySelector('[data-f="phone"]').value.trim(),
      ref: r.dataset.ref || undefined,
      hashOf: r.dataset.hashOf === "" || r.dataset.hashOf == null ? undefined : Number(r.dataset.hashOf)
    }));
    return call("/api/manual", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event: ev.id, slots, force }) });
  }
  $("p-save").addEventListener("click", async () => {
    const btn = $("p-save");
    btn.disabled = true;
    status($("p-save-status"), "Kaydediliyor…");
    try {
      let res;
      try { res = await save(false); } catch (err) {
        if (err.message !== "full") throw err;
        if (!confirm("Bu satır sayısıyla kontenjan aşılıyor. Yine de kaydedilsin mi?")) { status($("p-save-status"), "Kaydedilmedi.", "error"); return; }
        res = await save(true);
      }
      setEvents(res.events); // updates the activity list (participant counts)
      ev = res.events.find((x) => x.id === ev.id) || ev;
      dirty = false;
      // the rows' positions in the saved list (keeps the hash of a deleted phone on the next save)
      [...$("p-slots").children].forEach((r, i) => {
        const s = res.slots[i];
        r.dataset.hashOf = s && Number.isInteger(s.hashOf) ? s.hashOf : "";
        if (s && s.phoneRemoved) { r.querySelector('[data-f="phone"]').value = ""; r.querySelector('[data-f="phone"]').placeholder = "silindi"; }
      });
      summary();
      status($("p-save-status"), `Kaydedildi. Form dışı katılımcı sayısı: ${res.slots.length}.`, "success");
    } catch (err) {
      status($("p-save-status"), err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  $("p-manage").addEventListener("click", () => {
    if (!leave()) return;
    dirty = false;
    window.Admin.regFilter = ev.id;
    location.hash = "#registrations";
  });

  // CSV: everyone joining this activity (form + non-form), for bus lists, insurance etc.
  $("p-export").addEventListener("click", () => {
    const esc = (v) => {
      let s = v === undefined || v === null ? "" : String(v);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = [["#", "Kayıt türü", "Ad Soyad", "Telefon", "E-posta", "Durak", "T.C. Kimlik No", "Lisans No"]];
    let n = 0;
    regs.forEach((r) => rows.push([++n, r.source === "admin" ? "Form (yönetici ekledi)" : "Form", r.name, r.phone, r.email, r.stop, r.tc, r.license]));
    [...$("p-slots").children].forEach((r) => rows.push([++n, "Form dışı", r.querySelector('[data-f="name"]').value.trim() || "(isim girilmedi)", r.querySelector('[data-f="phone"]').value.trim(), "", "", "", ""]));
    const csv = "﻿" + rows.map((r) => r.map(esc).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `katilimcilar-${ev.date}-${ev.id}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
})();
