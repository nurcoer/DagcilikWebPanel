// Admin panel → Katılımcılar: registrations from the activity forms (kayit.html).
// Two views: every registration (filter by activity, per-stop counts, delete = frees the place)
// and people grouped by phone/e-mail with the activities they joined. CSV export for Excel.
(function () {
  const $ = (id) => document.getElementById(id);
  const { call, status, getEvents, setEvents } = window.Admin || {};
  if (!call) return;

  let regs = [];
  let view = "regs";
  let selected = new Set();

  const eventById = (id) => getEvents().find((e) => e.id === id);
  const titleOf = (id) => { const e = eventById(id); return e ? e.title.tr || e.title.en : "Silinmiş faaliyet"; };
  const fmtDate = (s) => { const [y, m, d] = s.split("-"); return `${d}.${m}.${y}`; };
  const fmtTime = (iso) => new Date(iso).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const maskTc = (tc) => (tc ? tc.slice(0, 3) + "*****" + tc.slice(-3) : "");
  // T.C. kimlik no: same official rule as kayit.html and server.js
  function tcValid(tc) {
    if (!/^[1-9]\d{10}$/.test(tc)) return false;
    const d = [...tc].map(Number);
    const odd = d[0] + d[2] + d[4] + d[6] + d[8], even = d[1] + d[3] + d[5] + d[7];
    if ((((odd * 7 - even) % 10) + 10) % 10 !== d[9]) return false;
    return d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10];
  }
  // The server deletes phone, e-mail and T.C. once the activity date has passed (they come back on the
  // earlier registrations while the same person is registered for an activity still ahead).
  const piiGone = (r) => {
    const s = document.createElement("span");
    s.textContent = r.piiRemovedAt ? "silindi" : "—";
    if (r.piiRemovedAt) s.title = "Faaliyet tarihi geçtiği için telefon, e-posta ve T.C. silindi";
    return s;
  };
  const badge = () => document.dispatchEvent(new CustomEvent("admincount", { detail: { section: "registrations", count: regs.length } }));

  // Quiet fetch: when not logged in, admin.js already sends the user to login.html
  async function load() {
    const r = await fetch("/api/registrations");
    if (r.status === 401) return;
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 404 ? "Sunucu bu işlemi tanımıyor: sunucuyu yeniden başlatın (pencerede Ctrl+C, sonra baslat.cmd)." : body.error || "Kayıtlar alınamadı");
    regs = body.registrations || [];
    badge();
  }
  if (location.protocol !== "file:") setTimeout(() => load().catch(() => {}), 0);

  // the full activity list (incl. unpublished) arrives from the server after start-up
  document.addEventListener("adminevents", () => { if (location.hash === "#registrations") { fillEventFilter(); render(); } });
  document.addEventListener("adminsection", (ev) => {
    if (ev.detail.section !== "registrations") return;
    fillEventFilter();
    render();
    load().then(() => { fillEventFilter(); window.Admin.regFilter = ""; render(); }).catch((err) => status($("r-list-status"), err.message, "error"));
  });

  function fillEventFilter() {
    const sel = $("r-event");
    const cur = sel.value;
    const counts = {};
    regs.forEach((r) => { counts[r.event] = (counts[r.event] || 0) + 1; });
    const evs = getEvents().slice().sort((a, b) => b.date.localeCompare(a.date));
    const orphan = [...new Set(regs.map((r) => r.event))].filter((id) => !eventById(id));
    sel.innerHTML = `<option value="">Tüm faaliyetler (${regs.length})</option>`;
    evs.forEach((e) => {
      const o = document.createElement("option");
      o.value = e.id;
      o.textContent = `${fmtDate(e.date)} · ${e.title.tr} (${counts[e.id] || 0})`;
      sel.appendChild(o);
    });
    orphan.forEach((id) => {
      const o = document.createElement("option");
      o.value = id;
      o.textContent = `Silinmiş faaliyet (${counts[id]})`;
      sel.appendChild(o);
    });
    sel.value = [...sel.options].some((o) => o.value === cur) ? cur : "";
    const want = window.Admin.regFilter;
    if (want && [...sel.options].some((o) => o.value === want)) sel.value = want;
  }

  function filtered() {
    const ev = $("r-event").value;
    const q = $("r-search").value.trim().toLocaleLowerCase("tr");
    return regs.filter((r) => (!ev || r.event === ev) &&
      (!q || [r.name, r.phone, r.email, r.tc, r.license, r.stop].some((x) => x && x.toLocaleLowerCase("tr").includes(q))))
      .sort((a, b) => b.at.localeCompare(a.at));
  }

  // People: one person = the same phone AND e-mail, with every activity they registered for. The server
  // sends "personKey", derived from the phone / e-mail hashes (also there after the phone and e-mail were
  // deleted): the grouping matches on that, never on the plain fields.
  function people(list) {
    const map = new Map();
    list.forEach((r) => {
      const key = r.personKey || r.id;
      if (!map.has(key)) map.set(key, { name: r.name, phone: r.phone, email: r.email, tc: r.tc, license: r.license, items: [] });
      const p = map.get(key);
      if (r.at > (p.last || "")) { p.name = r.name; p.last = r.at; }
      if (r.email && !p.email) p.email = r.email;
      if (r.tc) p.tc = r.tc;
      if (r.phone && !p.phone) p.phone = r.phone;
      if (r.license) p.license = r.license;
      p.items.push(r);
    });
    return [...map.values()].sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name, "tr"));
  }

  function summary(list) {
    const box = $("r-summary");
    const e = eventById($("r-event").value);
    box.hidden = !e;
    if (!e) return;
    const reg = regs.filter((r) => r.event === e.id).length;
    const totalP = (e.participants || 0) + reg;
    const stops = {};
    regs.filter((r) => r.event === e.id).forEach((r) => { const k = r.stop || "Durak seçilmedi"; stops[k] = (stops[k] || 0) + 1; });
    const f = e.form || {};
    box.innerHTML = `
      <div class="r-stat"><strong></strong><span>Formdan kayıt</span></div>
      <div class="r-stat"><strong></strong><span>Form dışı</span></div>
      <div class="r-stat"><strong></strong><span>Toplam / kontenjan</span></div>
      <div class="r-stat"><strong></strong><span>Kalan yer</span></div>
      <div class="r-stops"><span class="r-stops-title">Duraklara göre</span><ul></ul></div>
      <p class="r-form-state"></p>`;
    const s = box.querySelectorAll(".r-stat strong");
    s[0].textContent = reg;
    s[1].textContent = e.participants || 0;
    s[2].textContent = e.capacity ? `${totalP} / ${e.capacity}` : totalP;
    s[3].textContent = e.capacity ? Math.max(0, e.capacity - totalP) : "Sınırsız";
    const ul = box.querySelector("ul");
    const entries = Object.entries(stops);
    if (!entries.length) ul.innerHTML = "<li>—</li>";
    entries.forEach(([k, n]) => { const li = document.createElement("li"); li.textContent = `${k}: ${n}`; ul.appendChild(li); });
    box.querySelector(".r-form-state").textContent = `Kayıt formu ${f.open === false ? "kapalı" : "açık"} · T.C.: ${{ off: "sorulmuyor", optional: "isteğe bağlı", required: "zorunlu" }[f.tc || "off"]} · Lisans no: ${{ off: "sorulmuyor", optional: "isteğe bağlı", required: "zorunlu" }[f.license || "optional"]} · Kayıt bağlantısı: kayit.html?e=${e.id}`;
  }

  function render() {
    const list = filtered();
    selected = new Set([...selected].filter((id) => list.some((r) => r.id === id)));
    summary(list);
    document.querySelectorAll(".r-tabs [role=tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.view === view)));
    const head = $("r-head");
    const rows = $("r-rows");
    rows.innerHTML = "";
    $("r-toolbar").hidden = view !== "regs" || list.length === 0;

    if (view === "regs") {
      head.innerHTML = `<tr><th><span class="visually-hidden">Seç</span></th><th>Ad Soyad</th><th>Telefon</th><th>Faaliyet</th><th>Durak</th><th>T.C.</th><th>Lisans no</th><th>Kayıt</th><th><span class="visually-hidden">İşlemler</span></th></tr>`;
      list.forEach((r) => {
        const e = eventById(r.event);
        const tr = document.createElement("tr");
        tr.innerHTML = `<td><input type="checkbox" aria-label="Seç"></td>
          <td class="t-title"><strong></strong><small></small></td><td class="nowrap"><a></a></td>
          <td class="t-title"><span class="r-ev"></span><small></small></td><td></td><td class="nowrap mono"></td><td></td>
          <td class="nowrap"></td><td class="t-actions"><button type="button" class="danger">Sil</button></td>`;
        const td = tr.children;
        const cb = td[0].firstElementChild;
        cb.checked = selected.has(r.id);
        cb.addEventListener("change", () => { if (cb.checked) selected.add(r.id); else selected.delete(r.id); toolbar(list); });
        td[1].querySelector("strong").textContent = r.name;
        td[1].querySelector("small").textContent = r.email || (r.piiRemovedAt ? "e-posta silindi" : "");
        const a = td[2].firstElementChild;
        if (r.phone) {
          a.textContent = r.phone;
          a.href = "tel:" + (r.phone.trim().startsWith("+") ? "+" : "+9") + r.phone.replace(/\D/g, "");
        } else {
          a.replaceWith(piiGone(r));
        }
        td[3].querySelector(".r-ev").textContent = titleOf(r.event);
        td[3].querySelector("small").textContent = e ? fmtDate(e.date) : "";
        td[4].textContent = r.stop || "—";
        td[5].textContent = maskTc(r.tc) || (r.piiRemovedAt ? "silindi" : "—");
        if (r.tc) td[5].title = "Tam numara Excel dosyasında";
        td[6].textContent = r.license || "—";
        td[7].textContent = fmtTime(r.at);
        if (r.source === "admin") {
          const tag = document.createElement("small");
          tag.className = "r-src";
          tag.textContent = "Yönetici ekledi";
          tag.title = r.addedBy ? `Ekleyen: ${r.addedBy}` : "";
          td[7].appendChild(tag);
        }
        td[8].querySelector("button").addEventListener("click", () => remove([r.id]));
        rows.appendChild(tr);
      });
      toolbar(list);
    } else {
      head.innerHTML = `<tr><th>Ad Soyad</th><th>Telefon</th><th>E-posta</th><th>Faaliyet sayısı</th><th>Katıldığı faaliyetler</th></tr>`;
      people(list).forEach((p) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `<td class="t-title"><strong></strong><small></small></td><td class="nowrap"></td><td></td><td><span class="st st-open"></span></td><td><ul class="r-evlist"></ul></td>`;
        tr.querySelector("strong").textContent = p.name;
        tr.querySelector("small").textContent = [p.tc ? "T.C. " + maskTc(p.tc) : "", p.license ? "Lisans " + p.license : ""].filter(Boolean).join(" · ");
        tr.children[1].textContent = p.phone || "silindi";
        tr.children[2].textContent = p.email || "silindi";
        tr.querySelector(".st").textContent = p.items.length;
        const ul = tr.querySelector("ul");
        p.items.slice().sort((a, b) => (eventById(b.event) || {}).date > (eventById(a.event) || {}).date ? 1 : -1).forEach((r) => {
          const e = eventById(r.event);
          const li = document.createElement("li");
          li.textContent = `${e ? fmtDate(e.date) + " · " : ""}${titleOf(r.event)}${r.stop ? " — " + r.stop : ""}`;
          ul.appendChild(li);
        });
        rows.appendChild(tr);
      });
    }
    $("r-empty").hidden = list.length > 0;
    rows.closest(".admin-table-wrap").hidden = list.length === 0;
  }

  function toolbar(list) {
    $("r-del-sel").disabled = selected.size === 0;
    $("r-del-sel").textContent = selected.size ? `Seçilen kayıtları sil (${selected.size})` : "Seçilen kayıtları sil";
    $("r-all").checked = list.length > 0 && selected.size === list.length;
  }

  $("r-all").addEventListener("change", () => {
    selected = $("r-all").checked ? new Set(filtered().map((r) => r.id)) : new Set();
    render();
  });
  $("r-del-sel").addEventListener("click", () => remove([...selected]));
  $("r-event").addEventListener("change", () => { selected = new Set(); render(); });
  $("r-search").addEventListener("input", render);
  document.querySelectorAll(".r-tabs [role=tab]").forEach((b) => b.addEventListener("click", () => { view = b.dataset.view; render(); }));

  async function remove(ids) {
    if (!ids.length) return;
    if (!confirm(ids.length === 1 ? "Bu kayıt silinsin mi? Kişinin yeri boşalır." : `${ids.length} kayıt silinsin mi? Yerleri boşalır.`)) return;
    try {
      const res = await call("/api/registrations/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids })
      });
      regs = res.registrations;
      if (Array.isArray(res.events)) setEvents(res.events); // updated place counts
      ids.forEach((id) => selected.delete(id));
      badge();
      fillEventFilter();
      render();
      status($("r-list-status"), ids.length === 1 ? "Kayıt silindi." : `${ids.length} kayıt silindi.`, "success");
    } catch (err) {
      status($("r-list-status"), err.message, "error");
    }
  }

  // CSV for Excel (Turkish locale): UTF-8 BOM, ";" separator, full T.C. numbers
  $("r-export").addEventListener("click", () => {
    const list = filtered();
    if (!list.length) return status($("r-list-status"), "Aktarılacak kayıt yok.", "error");
    const esc = (v) => {
      let s = v === undefined || v === null ? "" : String(v);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // keep Excel from running cell content as a formula
      return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    let rows;
    if (view === "regs") {
      rows = [["Ad Soyad", "Telefon", "E-posta", "T.C. Kimlik No", "Lisans No", "Durak", "Faaliyet", "Faaliyet tarihi", "Kayıt zamanı", "KVKK onayı"]]
        .concat(list.map((r) => { const e = eventById(r.event); return [r.name, r.phone, r.email, r.tc, r.license, r.stop, titleOf(r.event), e ? fmtDate(e.date) : "", fmtTime(r.at), "Evet"]; }));
    } else {
      rows = [["Ad Soyad", "Telefon", "E-posta", "T.C. Kimlik No", "Lisans No", "Faaliyet sayısı", "Katıldığı faaliyetler"]]
        .concat(people(list).map((p) => [p.name, p.phone, p.email, p.tc, p.license, p.items.length, p.items.map((r) => titleOf(r.event)).join(" | ")]));
    }
    const csv = "﻿" + rows.map((r) => r.map(esc).join(";")).join("\r\n");
    const ev = eventById($("r-event").value);
    const name = (ev ? "katilimcilar-" + ev.date : "katilimcilar") + (view === "people" ? "-kisiler" : "") + ".csv";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  // ---------- "+ Katılımcı ekle" (phone / in-person sign-ups) ----------
  const dlg = $("r-add-dialog");
  const addForm = $("r-add-form");
  const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const ASK = { off: "", optional: " (isteğe bağlı)", required: " *" };

  // Shows the activity's state and its form fields (T.C., license, stops)
  function fitToEvent() {
    const e = eventById(addForm.elements.event.value);
    if (!e) return;
    const f = { tc: "off", license: "optional", stops: [], open: true, ...(e.form || {}) };
    const reg = regs.filter((r) => r.event === e.id).length;
    const totalP = (e.participants || 0) + reg;
    const today = todayStr();
    const notes = [];
    if (e.date < today) notes.push("faaliyet tarihi geçmiş");
    else if (e.deadline < today) notes.push("son katılım tarihi geçmiş");
    if (f.open === false) notes.push("katılıma kapalı");
    const full = e.capacity && totalP >= e.capacity;
    const st = $("r-add-state");
    st.textContent = (e.capacity ? `Dolu yer: ${totalP} / ${e.capacity}.` : `Kayıtlı: ${totalP} (kontenjan yok).`) +
      (notes.length ? ` Bu faaliyet ${notes.join(", ")}; yönetici olarak yine de ekleyebilirsiniz.` : "") +
      (full ? " Kontenjan dolu: eklemeden önce onay istenecek." : "");
    st.className = "r-add-state" + (notes.length || full ? " is-warn" : "");
    [["r-add-tc", "tc", "T.C. kimlik no"], ["r-add-license", "license", "Lisans no"]].forEach(([id, key, label]) => {
      const box = $(id);
      box.hidden = f[key] === "off";
      box.querySelector("span").textContent = label + ASK[f[key]];
      box.querySelector("input").required = f[key] === "required";
    });
    const sel = addForm.elements.stop;
    sel.innerHTML = '<option value="">Durak seçin</option>';
    f.stops.forEach((s) => {
      const o = document.createElement("option");
      o.value = s.name;
      o.textContent = s.time ? `${s.name} (${s.time})` : s.name;
      sel.appendChild(o);
    });
    $("r-add-stop").hidden = f.stops.length === 0;
    sel.required = f.stops.length > 0;
    if (f.stops.length === 1) sel.value = f.stops[0].name;
  }

  $("r-add").addEventListener("click", () => {
    addForm.reset();
    status($("r-add-status"), "");
    addForm.querySelectorAll(".invalid").forEach((x) => x.classList.remove("invalid"));
    const sel = addForm.elements.event;
    sel.innerHTML = "";
    const today = todayStr();
    // upcoming activities first (soonest first), then past ones
    const evs = getEvents().slice().sort((a, b) =>
      (a.date < today) - (b.date < today) || (a.date < today ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
    evs.forEach((e) => {
      const o = document.createElement("option");
      o.value = e.id;
      o.textContent = `${fmtDate(e.date)} · ${e.title.tr}${e.date < today ? " (geçmiş)" : ""}`;
      sel.appendChild(o);
    });
    const filter = $("r-event").value;
    if (filter && eventById(filter)) sel.value = filter;
    fitToEvent();
    dlg.showModal();
    addForm.elements.name.focus();
  });
  addForm.elements.event.addEventListener("change", fitToEvent);
  $("r-add-cancel").addEventListener("click", () => dlg.close());

  addForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const st = $("r-add-status");
    addForm.querySelectorAll(".invalid").forEach((x) => x.classList.remove("invalid"));
    const bad = [...addForm.querySelectorAll("input, select")].filter((x) => !x.closest("[hidden]") && !x.checkValidity());
    if (bad.length) {
      bad.forEach((x) => x.classList.add("invalid"));
      bad[0].focus();
      return status(st, "Lütfen işaretli alanları doldurun.", "error");
    }
    const v = (n) => addForm.elements[n].value.trim();
    const tcVal = v("tc").replace(/\s/g, "");
    if (!$("r-add-tc").hidden && tcVal && !tcValid(tcVal)) {
      addForm.elements.tc.classList.add("invalid");
      addForm.elements.tc.focus();
      return status(st, "T.C. kimlik numarası geçersiz (resmi kontrol hanesi tutmuyor).", "error");
    }
    const body = {
      event: v("event"), name: v("name"), phone: v("phone"), email: v("email"),
      tc: $("r-add-tc").hidden ? undefined : v("tc"),
      license: $("r-add-license").hidden ? undefined : v("license"),
      stop: $("r-add-stop").hidden ? undefined : v("stop"),
      consent: addForm.elements.consent.checked
    };
    const btn = addForm.querySelector("button[type=submit]");
    btn.disabled = true;
    const send = (force) => call("/api/registrations/add", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, force })
    });
    try {
      let res;
      try {
        res = await send(false);
      } catch (err) {
        if (err.message !== "full") throw err;
        if (!confirm("Bu faaliyetin kontenjanı dolu. Yine de kontenjanın üzerine eklensin mi?")) { status(st, "Eklenmedi.", ""); return; }
        res = await send(true);
      }
      regs = res.registrations;
      if (Array.isArray(res.events)) setEvents(res.events);
      badge();
      dlg.close();
      $("r-event").value = body.event;
      fillEventFilter();
      $("r-event").value = body.event;
      render();
      status($("r-list-status"), `${res.registration.name} eklendi.`, "success");
    } catch (err) {
      status(st, err.message === "duplicate" ? "Bu kişi (aynı telefon, e-posta veya T.C.) bu faaliyete zaten kayıtlı." : err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });
})();
