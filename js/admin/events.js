// Admin panel (admin.html): list, add, edit, copy and delete activities.
// Saves the whole list through server.js, which rewrites js/events-data.js.
(function () {
  const $ = (id) => document.getElementById(id);
  const main = $("admin-main");
  const listView = $("list-view");
  const editView = $("edit-view");
  const form = $("event-form");
  const rows = $("event-rows");
  const contactRows = $("contact-rows");

  const CATEGORY = {
    mountaineering: "Dağcılık", rock: "Kaya Tırmanış", hiking: "Doğa Yürüyüşü", outdoor: "Doğa Sporları",
    "tr-mountaineering": "Eğitim · Dağcılık", "tr-rock": "Eğitim · Kaya Tırmanış", "tr-ice": "Eğitim · Buz Tırmanış", "tr-trad": "Eğitim · Geleneksel Tırmanış"
  };
  const ACCESS = { public: "Herkese açık", members: "Üyelere özel" };

  // events-data.js holds only the published activities; the full list comes from the server (/api/events)
  let data = typeof events !== "undefined" ? JSON.parse(JSON.stringify(events)).map((e) => ({ ...e, published: true })) : [];
  let editing = -1; // index in data, -1 = new

  function status(el, msg, kind) {
    el.textContent = msg;
    el.className = "form-status" + (kind ? " " + kind : "");
  }

  async function call(url, options) {
    const r = await fetch(url, options);
    const body = await r.json().catch(() => ({}));
    if (r.status === 401) {
      alert("Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
      location.replace("login.html");
      throw new Error("Oturum yok");
    }
    if (!r.ok) throw new Error(body.error || "İşlem başarısız");
    return body;
  }
  // Shared with js/admin/content.js
  window.Admin = {
    call, status,
    getEvents: () => data,
    // the participants section updates the registration counts after deleting
    setEvents: (list) => { data = list; renderList(); }
  };

  // ---- Session ----
  if (location.protocol === "file:") {
    document.body.insertAdjacentHTML("beforeend",
      '<p class="container form-status error" style="padding-top:2rem">Panel için sunucuyu başlatın: node server.js — ardından http://127.0.0.1:8080/login.html adresini açın.</p>');
    return;
  }
  fetch("/api/me").then(async (r) => {
    if (!r.ok) return location.replace("login.html");
    const meInfo = await r.json();
    $("admin-user").textContent = meInfo.user;
    if (meInfo.setup) { // first start with admin/admin: only "add the first admin"
      document.body.classList.add("setup-mode");
      $("setup-warn").hidden = false;
      main.hidden = false;
      if (location.hash !== "#admins") location.hash = "#admins";
      return;
    }
    $("no-email-warn").hidden = !!meInfo.email;
    main.hidden = false;
    renderList();
    const all = await call("/api/events").catch(() => null);
    if (all && Array.isArray(all.events)) {
      data = all.events;
      renderList();
      document.dispatchEvent(new CustomEvent("adminevents"));
    }
  }).catch(() => location.replace("login.html"));

  $("logout").addEventListener("click", async () => {
    await fetch("/api/logout", { method: "POST" }).catch(() => {});
    location.replace("login.html");
  });

  // ---- List ----
  const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const fmtDate = (s) => { const [y, m, d] = s.split("-"); return `${d}.${m}.${y}`; };

  // List order. "deadline": still open for registration first (nearest deadline on top),
  // then those whose deadline has passed (most recent first). "date": activity date, newest first.
  const sortSel = $("event-sort");
  try { if (localStorage.getItem("admin-event-sort")) sortSel.value = localStorage.getItem("admin-event-sort"); } catch { /* private mode */ }
  sortSel.addEventListener("change", () => {
    try { localStorage.setItem("admin-event-sort", sortSel.value); } catch { /* private mode */ }
    renderList();
  });
  function compare(a, b, today) {
    if (sortSel.value === "date") return b.date.localeCompare(a.date);
    const aOpen = a.deadline >= today, bOpen = b.deadline >= today;
    if (aOpen !== bOpen) return aOpen ? -1 : 1;
    return aOpen ? a.deadline.localeCompare(b.deadline) || a.date.localeCompare(b.date)
                 : b.deadline.localeCompare(a.deadline) || b.date.localeCompare(a.date);
  }

  // Icon buttons for the activity rows (the label is the tooltip and the accessible name)
  const ICONS = {
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
    people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c2.8.3 5 2.6 5 5.8"/>',
    gallery: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="M21 16l-5-5-9 9"/>',
    helmet: '<path d="M4 15a8 8 0 0 1 16 0v2H4z"/><path d="M12 7V4M9 7.6l-1-2.6M15 7.6l1-2.6M2 19h20"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7c1.8 0 3.4-.5 4.8-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const iconBtn = (act, icon, label, cls = "") =>
    `<button type="button" data-act="${act}" class="icon-btn ${cls}" title="${esc(label)}" aria-label="${esc(label)}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[icon]}</svg></button>`;
  const galleryLabel = (id) => {
    const c = window.Admin.galleryCount ? window.Admin.galleryCount(id) : { published: 0, pending: 0 };
    return "Galeri" + (c.published || c.pending ? ` (${c.published} fotoğraf${c.pending ? `, ${c.pending} onay bekliyor` : ""})` : "");
  };
  const hasPending = (id) => (window.Admin.galleryCount ? window.Admin.galleryCount(id).pending > 0 : false);
  document.addEventListener("admingallery", () => { if (!listView.hidden) renderList(); });

  // Filter: all / published / not published
  const filterSel = $("event-filter");
  filterSel.addEventListener("change", renderList);

  // Published activities whose date is more than one year ago: offered to take off the site
  const yearAgo = () => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const oldSelected = new Set();
  function renderOld() {
    const limit = yearAgo();
    const old = data.filter((e) => e.published !== false && e.date < limit).sort((a, b) => a.date.localeCompare(b.date));
    [...oldSelected].forEach((id) => { if (!old.some((e) => e.id === id)) oldSelected.delete(id); });
    $("old-events").hidden = old.length === 0;
    $("old-events-title").textContent = `Üzerinden 1 yıl geçen ve hâlâ yayında olan ${old.length} faaliyet var: pasif yapmak için inceleyin`;
    const ul = $("old-list");
    ul.innerHTML = "";
    old.forEach((e) => {
      const li = document.createElement("li");
      li.innerHTML = `<label class="check"><input type="checkbox"> <span><strong></strong> <small></small></span></label>`;
      const cb = li.querySelector("input");
      cb.checked = oldSelected.has(e.id);
      cb.addEventListener("change", () => {
        if (cb.checked) oldSelected.add(e.id); else oldSelected.delete(e.id);
        oldToolbar(old);
      });
      li.querySelector("strong").textContent = e.title.tr || e.title.en;
      li.querySelector("small").textContent = `${fmtDate(e.date)} · ${CATEGORY[e.category] || e.category}`;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "admin-secondary danger";
      b.textContent = "Yayından kaldır";
      b.addEventListener("click", () => setPublished([e.id], false));
      li.appendChild(b);
      ul.appendChild(li);
    });
    oldToolbar(old);
  }
  function oldToolbar(old) {
    $("old-unpublish").disabled = oldSelected.size === 0;
    $("old-unpublish").textContent = oldSelected.size ? `Seçilenleri yayından kaldır (${oldSelected.size})` : "Seçilenleri yayından kaldır";
    $("old-all").checked = old.length > 0 && oldSelected.size === old.length;
  }
  $("old-all").addEventListener("change", () => {
    const limit = yearAgo();
    oldSelected.clear();
    if ($("old-all").checked) data.filter((e) => e.published !== false && e.date < limit).forEach((e) => oldSelected.add(e.id));
    renderOld();
  });
  $("old-unpublish").addEventListener("click", () => setPublished([...oldSelected], false));

  async function setPublished(ids, on) {
    const pick = new Set(ids);
    const names = data.filter((e) => pick.has(e.id)).map((e) => `“${e.title.tr || e.title.en}”`);
    if (!names.length) return;
    if (!on && !confirm(`${names.length === 1 ? names[0] : names.length + " faaliyet"} yayından kaldırılsın mı?\n\nSitede görünmez (kart, kayıt formu, galeri albümü); paneldeki bilgileri silinmez ve sonra yeniden yayınlanabilir.`)) return;
    try {
      await save(data.map((e) => (pick.has(e.id) ? { ...e, published: on } : e)));
      ids.forEach((id) => oldSelected.delete(id));
      status($("list-status"), on
        ? `${names.length === 1 ? names[0] : names.length + " faaliyet"} yayınlandı; sitede görünüyor.`
        : `${names.length === 1 ? names[0] : names.length + " faaliyet"} yayından kaldırıldı (pasif).`, "success");
    } catch (err) {
      status($("list-status"), err.message, "error");
    }
  }

  function renderList() {
    const today = todayStr();
    rows.innerHTML = "";
    renderOld();
    const want = filterSel.value;
    const order = data.map((e, i) => i)
      .filter((i) => !want || (want === "published") === (data[i].published !== false))
      .sort((a, b) => compare(data[a], data[b], today));
    order.forEach((i) => {
      const e = data[i];
      const totalP = (e.participants || 0) + (e.registered || 0);
      const isOpen = !e.form || e.form.open !== false;
      // Registration state (same order as the public cards in js/pages/events.js)
      const state = e.date < today ? ["Süresi doldu", "st-expired"]
        : e.deadline < today ? ["Kayıt süresi doldu", "st-closed"]
        : !isOpen ? ["Katılıma kapalı", "st-closed"]
        : e.capacity && totalP >= e.capacity ? ["Kontenjan doldu", "st-closed"]
        : ["Kayıt açık", "st-open"];
      const canToggle = e.date >= today;
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><img alt="" width="64" height="48" loading="lazy"></td>
        <td class="nowrap"></td>
        <td class="t-title"><strong></strong><small></small></td>
        <td></td><td></td><td></td>
        <td><span class="st"></span><span class="st st-pub"></span></td>
        <td class="t-actions t-icons">
          ${e.published !== false ? iconBtn("unpublish", "eye", "Yayında — yayından kaldırmak için tıklayın") : iconBtn("publish", "eyeOff", "Yayında değil — yayınlamak için tıklayın", "is-closed")}
          ${canToggle ? iconBtn("toggle", isOpen ? "lock" : "unlock", isOpen ? "Katılıma kapat (sitede “Katılıma kapalı” görünür)" : "Katılıma aç", isOpen ? "" : "is-closed") : ""}
          ${iconBtn("people", "people", "Katılımcılar")}
          ${iconBtn("equipment", "helmet", "Verilen ekipman")}
          ${iconBtn("gallery", "gallery", galleryLabel(e.id), hasPending(e.id) ? "has-alert" : "")}
          ${iconBtn("edit", "edit", "Düzenle")}
          ${iconBtn("copy", "copy", "Kopyala")}
          ${iconBtn("delete", "trash", "Sil", "danger")}
        </td>`;
      const td = tr.children;
      td[0].firstElementChild.src = e.image;
      td[1].textContent = fmtDate(e.date);
      td[2].querySelector("strong").textContent = e.title.tr || e.title.en;
      td[2].querySelector("small").textContent = `Son katılım: ${fmtDate(e.deadline)}`;
      td[3].textContent = CATEGORY[e.category] || e.category;
      td[4].textContent = ACCESS[e.access] || e.access;
      td[5].textContent = e.capacity ? `${totalP} / ${e.capacity}` : totalP;
      if (e.registered) td[5].title = `Form: ${e.registered}, form dışı: ${e.participants || 0}`;
      const st = td[6].firstElementChild;
      st.textContent = state[0];
      st.classList.add(state[1]);
      const pub = td[6].lastElementChild;
      pub.textContent = e.published !== false ? "Yayında" : "Yayında değil";
      pub.classList.add(e.published !== false ? "st-live" : "st-draft");
      if (e.published === false) tr.classList.add("is-draft");
      tr.querySelectorAll("button").forEach((b) => (b.dataset.i = i));
      rows.appendChild(tr);
    });
    $("list-empty").hidden = order.length > 0;
    $("list-empty").textContent = data.length ? "Bu filtreye uyan faaliyet yok." : "Henüz faaliyet yok. “+ Yeni faaliyet” ile ekleyin.";
    rows.closest(".admin-table-wrap").hidden = order.length === 0;
    document.dispatchEvent(new CustomEvent("admincount", { detail: { section: "events", count: data.length } }));
  }

  // Sidebar navigation (js/admin/content.js): leaving the section closes the editor
  document.addEventListener("adminsection", () => {
    editView.hidden = true;
    listView.hidden = false;
  });

  rows.addEventListener("click", async (ev) => {
    const b = ev.target.closest("button[data-act]");
    if (!b) return;
    const i = Number(b.dataset.i);
    if (b.dataset.act === "edit") openEditor(i);
    if (b.dataset.act === "publish") setPublished([data[i].id], true);
    if (b.dataset.act === "unpublish") setPublished([data[i].id], false);
    if (b.dataset.act === "people") document.dispatchEvent(new CustomEvent("adminparticipants", { detail: { id: data[i].id } }));
    if (b.dataset.act === "gallery") { // opens this activity in Galeri (QR code, photos, approvals)
      window.Admin.galleryOpen = data[i].id;
      location.hash = "#gallery";
    }
    if (b.dataset.act === "equipment") { // who got which item on this activity (Ekipman)
      window.Admin.equipmentOpen = data[i].id;
      location.hash = "#equipmentLoans";
    }
    if (b.dataset.act === "copy") openEditor(i, true);
    if (b.dataset.act === "toggle") {
      const e = data[i];
      const open = !e.form || e.form.open !== false;
      const next = data.slice();
      next[i] = { ...e, form: { ...(e.form || {}), open: !open } };
      try {
        await save(next);
        status($("list-status"), open
          ? `“${e.title.tr}” katılıma kapatıldı. Sitede “Katılıma kapalı” görünüyor; yönetici yine de Katılımcılar'dan kişi ekleyebilir.`
          : `“${e.title.tr}” katılıma açıldı.`, "success");
      } catch (err) {
        status($("list-status"), err.message, "error");
      }
    }
    if (b.dataset.act === "delete") {
      if (!confirm(`“${data[i].title.tr}” silinsin mi? Bu işlem geri alınamaz.`)) return;
      const next = data.filter((_, k) => k !== i);
      try {
        await save(next);
        status($("list-status"), "Faaliyet silindi.", "success");
      } catch (err) {
        status($("list-status"), err.message, "error");
      }
    }
  });

  async function save(next) {
    const res = await call("/api/events", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next)
    });
    data = res.events;
    renderList();
  }

  // ---- Editor ----
  // Stops of the registration form
  const stopRows = $("stop-rows");
  function addStop(s = { name: "", time: "" }) {
    const row = $("stop-tpl").content.firstElementChild.cloneNode(true);
    row.querySelector('[data-f="name"]').value = s.name;
    row.querySelector('[data-f="time"]').value = s.time || "";
    row.querySelector(".contact-remove").addEventListener("click", () => row.remove());
    stopRows.appendChild(row);
  }
  $("add-stop").addEventListener("click", () => {
    addStop();
    stopRows.lastElementChild.querySelector("input").focus();
  });

  function addContact(c = { name: "", phone: "" }) {
    const row = $("contact-tpl").content.firstElementChild.cloneNode(true);
    row.querySelector('[data-f="name"]').value = c.name;
    row.querySelector('[data-f="phone"]').value = c.phone;
    row.querySelector(".contact-remove").addEventListener("click", () => {
      if (contactRows.children.length > 1) row.remove();
      else row.querySelectorAll("input").forEach((inp) => (inp.value = ""));
    });
    contactRows.appendChild(row);
  }
  $("add-contact").addEventListener("click", () => {
    addContact();
    contactRows.lastElementChild.querySelector("input").focus();
  });

  // "Listeden seç": people from Yönetim Kurulu / Denetim Kurulu / Teknik Birim (admin → those sections).
  // Picking copies the name and phone into a contact row; rows can still be typed by hand.
  const PICK_SECTIONS = [["board", "Yönetim Kurulu"], ["audit", "Denetim Kurulu"], ["technical", "Teknik Birim"]];
  const people = (key) => (window.Admin.getContent ? window.Admin.getContent(key) : []);
  function fillPicker() {
    const sel = $("pick-contact");
    sel.innerHTML = '<option value="">Kişi seçin…</option>';
    let n = 0;
    PICK_SECTIONS.forEach(([key, label]) => {
      const list = people(key);
      if (!list.length) return;
      const group = document.createElement("optgroup");
      group.label = label;
      list.forEach((p) => {
        const o = document.createElement("option");
        o.value = `${key}:${p.id}`;
        const role = p.role ? p.role.tr || p.role.en : "";
        o.textContent = `${p.name}${role ? " — " + role : ""}${p.phone ? " · " + p.phone : " · telefon yok"}`;
        group.appendChild(o);
        n++;
      });
      sel.appendChild(group);
    });
    sel.disabled = n === 0;
    if (!n) sel.options[0].textContent = "Listelerde kişi yok (Yönetim/Denetim/Teknik)";
    status($("pick-status"), "");
  }
  $("pick-contact").addEventListener("change", () => {
    const sel = $("pick-contact");
    const [key, id] = sel.value.split(":");
    sel.value = "";
    const p = people(key).find((x) => x.id === id);
    if (!p) return;
    const rows = [...contactRows.children];
    const nameOf = (r) => r.querySelector('[data-f="name"]').value.trim().toLocaleLowerCase("tr");
    if (rows.some((r) => nameOf(r) === p.name.toLocaleLowerCase("tr"))) {
      return status($("pick-status"), `${p.name} zaten listede.`, "error");
    }
    // fill an empty row first, otherwise add a new one
    let row = rows.find((r) => [...r.querySelectorAll("input")].every((i) => !i.value.trim()));
    if (!row) { addContact(); row = contactRows.lastElementChild; }
    row.querySelector('[data-f="name"]').value = p.name;
    row.querySelector('[data-f="phone"]').value = p.phone || "";
    if (p.phone) status($("pick-status"), `${p.name} eklendi.`, "success");
    else {
      status($("pick-status"), `${p.name} eklendi; listede telefonu yok, lütfen telefonu yazın.`, "error");
      row.querySelector('[data-f="phone"]').focus();
    }
  });

  function setPreview(src) {
    const img = $("photo-preview");
    img.hidden = !src;
    $("photo-empty").hidden = !!src;
    if (src) img.src = src;
  }
  form.image.addEventListener("change", () => setPreview(form.image.value.trim()));

  function openEditor(i, copy) {
    editing = copy ? -1 : i;
    const e = i >= 0 ? data[i] : null;
    form.reset();
    status($("form-status"), "");
    status($("photo-status"), "");
    $("edit-title").textContent = e && !copy ? "Faaliyeti düzenle" : copy ? "Faaliyet kopyası" : "Yeni faaliyet";

    const v = (o, l) => (o && o[l]) || "";
    if (e) {
      form.category.value = e.category;
      form.difficulty.value = e.difficulty;
      form.access.value = e.access;
      form.date.value = copy ? "" : e.date;
      form.deadline.value = copy ? "" : e.deadline;
      form.participants.value = copy ? 0 : e.participants;
      form.capacity.value = e.capacity || "";
      form.image.value = e.image;
      ["title", "info", "lead", "deadlineNote"].forEach((k) => {
        form[k + "_tr"].value = v(e[k], "tr");
        form[k + "_en"].value = v(e[k], "en");
      });
      form.details_tr.value = ((e.details && e.details.tr) || []).join("\n\n");
      form.details_en.value = ((e.details && e.details.en) || []).join("\n\n");
      form.whatsapp.checked = !!e.whatsapp;
      form.published.checked = !copy && e.published !== false; // copies start unpublished
    } else {
      form.participants.value = 0;
    }
    const f = (e && e.form) || {};
    form.form_open.checked = f.open !== false;
    form.form_tc.value = f.tc || "off";
    form.form_license.value = f.license || "optional";
    stopRows.innerHTML = "";
    (f.stops || []).forEach(addStop);
    const reg = e && !copy ? e.registered || 0 : 0;
    $("reg-count-hint").textContent = reg
      ? `Telefonla vb. kaydolanlar. Formdan kaydolan ${reg} kişi ayrıca sayılıyor (toplam ${(e.participants || 0) + reg}).`
      : "Telefonla vb. kaydolanlar. Formdan kaydolanlar otomatik eklenir.";
    $("reg-count-hint").textContent += " İsimleri faaliyet listesindeki “Katılımcılar” sayfasından girebilirsiniz.";
    contactRows.innerHTML = "";
    const contacts = e ? (e.contacts && e.contacts.length ? e.contacts : [{ name: e.contact, phone: e.phone }]) : [{ name: "", phone: "" }];
    contacts.forEach(addContact);
    fillPicker();
    setPreview(form.image.value);

    listView.hidden = true;
    editView.hidden = false;
    window.scrollTo(0, 0);
    form.title_tr.focus();
  }

  function closeEditor() {
    editView.hidden = true;
    listView.hidden = false;
    window.scrollTo(0, 0);
  }
  $("new-event").addEventListener("click", () => openEditor(-1));
  document.querySelectorAll("[data-cancel]").forEach((b) => b.addEventListener("click", closeEditor));

  // Photo upload
  // (shrunk in the browser first by js/common/image-resize.js, so large phone photos work)
  $("photo-file").addEventListener("change", async () => {
    const file = $("photo-file").files[0];
    if (!file) return;
    const st = $("photo-status");
    status(st, "Yükleniyor…");
    try {
      const { name, data } = await window.prepareUpload(file);
      const res = await call("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, data })
      });
      form.image.value = res.path;
      setPreview(res.path);
      status(st, "Fotoğraf yüklendi.", "success");
    } catch (err) {
      status(st, err.message, "error");
    }
    $("photo-file").value = "";
  });

  const paragraphs = (s) => s.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
  const pair = (k) => ({ tr: form[k + "_tr"].value.trim(), en: form[k + "_en"].value.trim() });

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const st = $("form-status");
    form.querySelectorAll(".invalid").forEach((el) => el.classList.remove("invalid"));
    const bad = [...form.querySelectorAll("input, select, textarea")].filter((el) => !el.checkValidity());
    if (bad.length) {
      bad.forEach((el) => el.classList.add("invalid"));
      bad[0].focus();
      return status(st, "Lütfen işaretli zorunlu alanları doldurun.", "error");
    }
    if (form.deadline.value > form.date.value) {
      form.deadline.classList.add("invalid");
      form.deadline.focus();
      return status(st, "Son katılım tarihi faaliyet tarihinden sonra olamaz.", "error");
    }

    const e = {
      category: form.category.value,
      date: form.date.value,
      deadline: form.deadline.value,
      image: form.image.value.trim(),
      title: pair("title"),
      info: pair("info"),
      difficulty: form.difficulty.value,
      access: form.access.value,
      participants: Number(form.participants.value),
      capacity: form.capacity.value ? Number(form.capacity.value) : undefined,
      lead: pair("lead"),
      details: { tr: paragraphs(form.details_tr.value), en: paragraphs(form.details_en.value) },
      deadlineNote: pair("deadlineNote"),
      contacts: [...contactRows.children].map((r) => ({
        name: r.querySelector('[data-f="name"]').value.trim(),
        phone: r.querySelector('[data-f="phone"]').value.trim()
      })),
      whatsapp: form.whatsapp.checked,
      published: form.published.checked,
      form: {
        open: form.form_open.checked,
        tc: form.form_tc.value,
        license: form.form_license.value,
        stops: [...stopRows.children].map((r) => ({
          name: r.querySelector('[data-f="name"]').value.trim(),
          time: r.querySelector('[data-f="time"]').value
        })).filter((s) => s.name || s.time)
      }
    };
    const registered = editing >= 0 ? data[editing].registered || 0 : 0;
    if (e.capacity && e.participants + registered > e.capacity) {
      form.participants.classList.add("invalid");
      return status(st, `Katılımcı sayısı kontenjandan büyük olamaz (formdan kaydolan: ${registered}).`, "error");
    }

    const next = data.slice();
    // keep the id when editing: the gallery and its QR link are tied to it
    if (editing >= 0) { e.id = data[editing].id; next[editing] = e; } else next.push(e);
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    status(st, "Kaydediliyor…");
    try {
      await save(next);
      closeEditor();
      status($("list-status"), e.published
        ? "Faaliyet kaydedildi ve yayında: Faaliyetler sayfasında görünüyor."
        : "Faaliyet kaydedildi ama yayında değil: sitede görünmez. Yayınlamak için listede göz simgesine tıklayın.", "success");
    } catch (err) {
      status(st, err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });
})();
