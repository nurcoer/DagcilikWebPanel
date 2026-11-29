// Admin panel: sidebar menu, section routing (#hash) and generic CRUD for every
// section in js/content-schema.js. Activities ("events") are handled by js/admin.js.
(function () {
  const $ = (id) => document.getElementById(id);
  const SCHEMA = window.CONTENT_SCHEMA || {};
  const MENU = window.ADMIN_MENU || [];
  const layout = $("admin-main");
  const sidebar = $("sidebar");
  const toggle = $("side-toggle");
  const backdrop = $("side-backdrop");
  const { call, status } = window.Admin || {};
  if (!call) return; // admin.js stopped (e.g. opened as file://)

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } }
  };

  let content = {};
  Object.keys(SCHEMA).forEach((k) => {
    content[k] = typeof siteContent !== "undefined" && Array.isArray(siteContent[k]) ? JSON.parse(JSON.stringify(siteContent[k])) : [];
  });
  // Up-to-date section lists for other parts of the panel (e.g. contact picker in js/admin.js)
  window.Admin.getContent = (key) => content[key] || [];
  const counts = { events: typeof events !== "undefined" ? events.length : 0 };
  counts.gallery = typeof gallery !== "undefined" ? Object.values(gallery).reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0) : 0;
  const CUSTOM = { events: "Faaliyetler", registrations: "Katılımcılar", messages: "Mesajlar", files: "Dosyalar", gallery: "Galeri" }; // sections with their own script
  Object.keys(content).forEach((k) => (counts[k] = content[k].length));

  // ---------- Sidebar ----------
  const ICON = {
    events: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    registrations: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h4"/>',
    messages: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    files: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    gallery: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="M21 16l-5-5-9 9"/>',
    board: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c2.8.3 5 2.6 5 5.8"/>',
    audit: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    technical: '<path d="M3 20l6.5-11 3.5 6 2.5-3.5L21 20z"/><path d="M14 6l3-3M17 6l-3-3"/>',
    news: '<rect x="3" y="4" width="15" height="16" rx="2"/><path d="M18 8h3v10a2 2 0 0 1-2 2M7 8h7M7 12h7M7 16h4"/>',
    Blog: '<path d="M4 4h6a3 3 0 0 1 3 3v13a2.5 2.5 0 0 0-2.5-2.5H4zM20 4h-6a3 3 0 0 0-3 3"/><path d="M20 4v13.5h-6.5A2.5 2.5 0 0 0 11 20"/>',
    contact: '<path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/>',
    Kurumsal: '<path d="M3 21h18M5 21V9l7-5 7 5v12"/><path d="M9 21v-6h6v6M9 11h.01M15 11h.01"/>'
  };
  const icon = (k) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[k] || ""}</svg>`;
  const labelOf = (k) => CUSTOM[k] || SCHEMA[k].label;

  function link(k, withIcon) {
    return `<li><a href="#${k}" class="side-link" data-s="${k}">${withIcon ? icon(k) : ""}<span class="side-text">${labelOf(k)}</span><span class="side-count" data-count="${k}"></span></a></li>`;
  }
  $("side-nav").innerHTML = `<ul class="side-list">${MENU.map((m) => {
    if (typeof m === "string") return link(m, true);
    const id = "g-" + m.group.toLowerCase();
    return `<li class="side-group">
      <button type="button" class="side-link side-group-btn" aria-expanded="false" aria-controls="${id}" data-group="${m.group}">
        ${icon(m.group)}<span class="side-text">${m.group}</span><span class="side-caret" aria-hidden="true">▾</span>
      </button>
      <ul class="side-sub" id="${id}" hidden>${m.items.map((k) => link(k, false)).join("")}</ul>
    </li>`;
  }).join("")}</ul>`;

  function setGroup(btn, open) {
    btn.setAttribute("aria-expanded", String(open));
    $(btn.getAttribute("aria-controls")).hidden = !open;
  }
  document.querySelectorAll(".side-group-btn").forEach((btn) => {
    setGroup(btn, store.get("admin-group-" + btn.dataset.group) === "1");
    btn.addEventListener("click", () => {
      const open = btn.getAttribute("aria-expanded") !== "true";
      setGroup(btn, open);
      store.set("admin-group-" + btn.dataset.group, open ? "1" : "0");
    });
  });

  function renderCounts() {
    document.querySelectorAll("[data-count]").forEach((el) => {
      el.textContent = counts[el.dataset.count] || "";
    });
  }
  document.addEventListener("admincount", (ev) => {
    counts[ev.detail.section] = ev.detail.count;
    renderCounts();
  });

  // Collapse: desktop hides the sidebar, mobile slides it in over the page
  const mobile = window.matchMedia("(max-width: 900px)");
  function setSidebar(open) {
    if (mobile.matches) {
      layout.classList.toggle("side-open", open);
      backdrop.hidden = !open;
    } else {
      layout.classList.toggle("side-collapsed", !open);
      store.set("admin-side-collapsed", open ? "0" : "1");
    }
    toggle.setAttribute("aria-expanded", String(open));
  }
  const isOpen = () => (mobile.matches ? layout.classList.contains("side-open") : !layout.classList.contains("side-collapsed"));
  toggle.addEventListener("click", () => setSidebar(!isOpen()));
  backdrop.addEventListener("click", () => setSidebar(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && mobile.matches && isOpen()) setSidebar(false); });
  function initSidebar() {
    layout.classList.remove("side-open");
    backdrop.hidden = true;
    layout.classList.toggle("side-collapsed", !mobile.matches && store.get("admin-side-collapsed") === "1");
    toggle.setAttribute("aria-expanded", String(isOpen()));
  }
  mobile.addEventListener("change", initSidebar);
  initSidebar();

  // ---------- Routing ----------
  let current = "";
  function route() {
    let key = location.hash.slice(1);
    if (!CUSTOM[key] && !Object.prototype.hasOwnProperty.call(SCHEMA, key)) key = "events";
    current = key;
    document.dispatchEvent(new CustomEvent("adminsection", { detail: { section: key } }));
    document.querySelectorAll(".side-link[data-s]").forEach((a) => {
      if (a.dataset.s === key) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    // open the group that holds the current section
    const active = document.querySelector(`.side-link[data-s="${key}"]`);
    const sub = active && active.closest(".side-sub");
    if (sub) setGroup(document.querySelector(`[aria-controls="${sub.id}"]`), true);

    $("events-area").hidden = key !== "events";
    $("gallery-area").hidden = key !== "gallery";
    $("registrations-area").hidden = key !== "registrations";
    $("messages-area").hidden = key !== "messages";
    $("files-area").hidden = key !== "files";
    $("content-area").hidden = !!CUSTOM[key];
    document.title = `${labelOf(key)} | Yönetim Paneli`;
    if (!CUSTOM[key]) showList();
    if (mobile.matches) setSidebar(false);
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);

  // ---------- Generic list ----------
  const fmtDate = (s) => { const [y, m, d] = s.split("-"); return `${d}.${m}.${y}`; };
  const field = (sec, key) => sec.fields.find((f) => f.key === key);
  function text(f, v) {
    if (!f || v === undefined || v === null || v === "") return "";
    let s;
    switch (f.type) {
      case "i18n": s = v.tr || v.en || ""; break;
      case "i18nlong": s = (v.tr && v.tr[0]) || (v.en && v.en[0]) || ""; break;
      case "date": s = fmtDate(v); break;
      case "select": s = f.options[v] || v; break;
      default: s = String(v);
    }
    return s.length > 140 ? s.slice(0, 137) + "…" : s;
  }

  function showList() {
    const sec = SCHEMA[current];
    $("c-edit-view").hidden = true;
    $("c-list-view").hidden = false;
    $("c-title").textContent = sec.label;
    $("c-hint").textContent = sec.hint || "";
    status($("c-list-status"), "");
    renderList();
  }

  function renderList() {
    const sec = SCHEMA[current];
    const items = content[current];
    const L = sec.list;
    $("c-head").innerHTML = `<tr>${L.thumb ? "<th>Görsel</th>" : ""}<th>Kayıt</th>${L.tag ? "<th>Tür</th>" : ""}<th>Sıra</th><th><span class="visually-hidden">İşlemler</span></th></tr>`;
    const rows = $("c-rows");
    rows.innerHTML = "";
    items.forEach((it, i) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        ${L.thumb ? `<td><img alt="" width="64" height="48" loading="lazy"><span class="no-thumb" hidden>—</span></td>` : ""}
        <td class="t-title"><strong></strong><small></small></td>
        ${L.tag ? `<td><span class="st st-open"></span></td>` : ""}
        <td class="t-order">
          <button type="button" data-act="up" aria-label="Yukarı taşı" title="Yukarı taşı" ${i === 0 ? "disabled" : ""}>↑</button>
          <button type="button" data-act="down" aria-label="Aşağı taşı" title="Aşağı taşı" ${i === items.length - 1 ? "disabled" : ""}>↓</button>
        </td>
        <td class="t-actions">
          <button type="button" data-act="edit">Düzenle</button>
          <button type="button" data-act="delete" class="danger">Sil</button>
        </td>`;
      if (L.thumb) {
        const img = tr.querySelector("img");
        if (it[L.thumb]) img.src = it[L.thumb];
        else { img.remove(); tr.querySelector(".no-thumb").hidden = false; }
      }
      tr.querySelector("strong").textContent = text(field(sec, L.primary), it[L.primary]);
      tr.querySelector("small").textContent = text(field(sec, L.secondary), it[L.secondary]);
      if (L.tag) tr.querySelector(".st").textContent = text(field(sec, L.tag), it[L.tag]);
      tr.querySelectorAll("button").forEach((b) => (b.dataset.i = i));
      rows.appendChild(tr);
    });
    $("c-empty").hidden = items.length > 0;
    rows.closest(".admin-table-wrap").hidden = items.length === 0;
  }

  async function save(key, next) {
    const res = await call(`/api/content/${key}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next)
    });
    content[key] = res.items;
    counts[key] = res.items.length;
    renderCounts();
    if (key === current) renderList();
  }

  $("c-rows").addEventListener("click", async (ev) => {
    const b = ev.target.closest("button[data-act]");
    if (!b) return;
    const i = Number(b.dataset.i);
    const key = current;
    const items = content[key];
    const st = $("c-list-status");
    if (b.dataset.act === "edit") return openEditor(i);
    let next;
    if (b.dataset.act === "delete") {
      const sec = SCHEMA[key];
      const name = text(field(sec, sec.list.primary), items[i][sec.list.primary]);
      if (!confirm(`“${name}” silinsin mi? Bu işlem geri alınamaz.`)) return;
      next = items.filter((_, k) => k !== i);
    } else {
      const j = b.dataset.act === "up" ? i - 1 : i + 1;
      if (j < 0 || j >= items.length) return;
      next = items.slice();
      [next[i], next[j]] = [next[j], next[i]];
    }
    try {
      await save(key, next);
      status(st, b.dataset.act === "delete" ? "Kayıt silindi." : "Sıra güncellendi.", "success");
      if (b.dataset.act !== "delete") {
        const moved = $("c-rows").querySelector(`button[data-act="${b.dataset.act}"][data-i="${b.dataset.act === "up" ? i - 1 : i + 1}"]`);
        if (moved && !moved.disabled) moved.focus();
      }
    } catch (err) {
      status(st, err.message, "error");
    }
  });

  // ---------- Generic editor ----------
  let editing = -1;
  const form = $("c-form");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function control(f, name, lang) {
    const req = f.required && lang !== "en" ? "required" : "";
    const ph = f.placeholder ? `placeholder="${esc(lang ? f.placeholder[lang] || "" : f.placeholder)}"` : "";
    const max = f.max && f.type !== "int" ? `maxlength="${f.max}"` : "";
    switch (f.type) {
      case "i18nlong": return `<textarea name="${name}" rows="10" ${req}></textarea>`;
      case "i18n": return f.long ? `<textarea name="${name}" rows="3" ${max} ${req} ${ph}></textarea>` : `<input type="text" name="${name}" ${max} ${req} ${ph}>`;
      case "date": return `<input type="date" name="${name}" ${req}>`;
      case "int": return `<input type="number" name="${name}" step="1" min="${f.min ?? 0}" max="${f.max ?? ""}" ${req}>`;
      case "url": return `<input type="url" name="${name}" maxlength="500" placeholder="https://" ${req}>`;
      case "email": return `<input type="email" name="${name}" maxlength="120" ${req}>`;
      case "phone": return `<input type="tel" name="${name}" maxlength="25" placeholder="0(5xx) xxx xx xx" ${req}>`;
      case "select":
        return `<select name="${name}" ${req}>${f.required ? "" : '<option value="">—</option>'}${Object.entries(f.options)
          .map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("")}</select>`;
      default: return `<input type="text" name="${name}" ${max} ${req} ${ph}>`;
    }
  }
  const lbl = (f, suffix, req) =>
    `<span>${esc(f.label)}${suffix}${req ? " *" : ""}${f.hint && suffix !== " (EN)" ? ` <small>(${esc(f.hint)})</small>` : ""}</span>`;

  function buildForm(sec) {
    const general = sec.fields.filter((f) => !["i18n", "i18nlong", "image"].includes(f.type));
    const images = sec.fields.filter((f) => f.type === "image");
    const texts = sec.fields.filter((f) => f.type === "i18n" || f.type === "i18nlong");
    let html = "";
    if (general.length) {
      html += `<fieldset><legend>Genel bilgiler</legend><div class="form-grid">${general.map((f) =>
        `<label class="${f.type === "url" || (f.max || 0) > 150 ? "span-2" : ""}">${lbl(f, "", f.required)}${control(f, f.key)}</label>`).join("")}</div></fieldset>`;
    }
    images.forEach((f) => {
      html += `<fieldset><legend>${esc(f.label)}</legend>
        <div class="photo-row">
          <div class="photo-preview"><img data-preview="${f.key}" alt="" hidden><span data-empty="${f.key}">Görsel yok</span></div>
          <div class="photo-inputs">
            <label><span>Bilgisayardan yükle (JPG, PNG, WEBP · en fazla 6 MB)</span>
              <input type="file" data-upload="${f.key}" accept="image/jpeg,image/png,image/webp,image/gif"></label>
            <label><span>veya dosya yolu${f.required ? " *" : ""}</span>
              <input type="text" name="${f.key}" maxlength="200" placeholder="img/icerik/ornek.jpg" ${f.required ? "required" : ""}></label>
            <p class="form-status" data-upload-status="${f.key}" role="status"></p>
          </div>
        </div></fieldset>`;
    });
    if (texts.length) {
      const col = (lang, title) => `<div><h3>${title}</h3>${texts.map((f) =>
        `<label>${lbl(f, lang === "tr" ? "" : " (EN)", f.required && lang === "tr")}${control(f, `${f.key}__${lang}`, lang)}</label>`).join("")}</div>`;
      html += `<fieldset><legend>Metinler</legend>
        <p class="hint">İngilizce alanlar boş bırakılırsa İngilizce sayfada Türkçe metin gösterilir. Uzun metinlerde paragrafları boş satırla ayırın.</p>
        <div class="lang-cols">${col("tr", "Türkçe")}${col("en", "English")}</div></fieldset>`;
    }
    $("c-fields").innerHTML = html;

    form.querySelectorAll("[data-upload]").forEach((inp) => inp.addEventListener("change", () => upload(inp)));
    images.forEach((f) => form.elements[f.key].addEventListener("change", () => preview(f.key)));
  }

  function preview(key) {
    const src = form.elements[key].value.trim();
    const img = form.querySelector(`[data-preview="${key}"]`);
    img.hidden = !src;
    form.querySelector(`[data-empty="${key}"]`).hidden = !!src;
    if (src) img.src = src;
  }

  // (shrunk in the browser first by js/image-resize.js, so large phone photos work)
  async function upload(inp) {
    const key = inp.dataset.upload;
    const file = inp.files[0];
    const st = form.querySelector(`[data-upload-status="${key}"]`);
    if (!file) return;
    status(st, "Yükleniyor…");
    try {
      const { name, data } = await window.prepareUpload(file);
      const res = await call("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, data, folder: "icerik" })
      });
      form.elements[key].value = res.path;
      preview(key);
      status(st, "Görsel yüklendi.", "success");
    } catch (err) {
      status(st, err.message, "error");
    }
    inp.value = "";
  }

  function openEditor(i) {
    const sec = SCHEMA[current];
    editing = i;
    const it = i >= 0 ? content[current][i] : {};
    buildForm(sec);
    $("c-edit-title").textContent = `${sec.label}: ${i >= 0 ? "kaydı düzenle" : "yeni kayıt"}`;
    status($("c-form-status"), "");
    sec.fields.forEach((f) => {
      const v = it[f.key];
      if (f.type === "i18n") {
        form.elements[f.key + "__tr"].value = (v && v.tr) || "";
        form.elements[f.key + "__en"].value = (v && v.en) || "";
      } else if (f.type === "i18nlong") {
        form.elements[f.key + "__tr"].value = ((v && v.tr) || []).join("\n\n");
        form.elements[f.key + "__en"].value = ((v && v.en) || []).join("\n\n");
      } else {
        if (v !== undefined && v !== null) form.elements[f.key].value = v;
        if (f.type === "image") preview(f.key);
      }
    });
    $("c-list-view").hidden = true;
    $("c-edit-view").hidden = false;
    window.scrollTo(0, 0);
    const first = form.querySelector("input:not([type=file]), select, textarea");
    if (first) first.focus();
  }
  $("c-new").addEventListener("click", () => openEditor(-1));
  document.querySelectorAll("[data-c-cancel]").forEach((b) => b.addEventListener("click", () => {
    $("c-edit-view").hidden = true;
    $("c-list-view").hidden = false;
    window.scrollTo(0, 0);
  }));

  const paragraphs = (s) => s.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const key = current;
    const sec = SCHEMA[key];
    const st = $("c-form-status");
    form.querySelectorAll(".invalid").forEach((el) => el.classList.remove("invalid"));
    const bad = [...form.querySelectorAll("input:not([type=file]), select, textarea")].filter((el) => !el.checkValidity());
    if (bad.length) {
      bad.forEach((el) => el.classList.add("invalid"));
      bad[0].focus();
      return status(st, "Lütfen işaretli alanları kontrol edin.", "error");
    }

    const item = editing >= 0 ? { id: content[key][editing].id } : {};
    sec.fields.forEach((f) => {
      if (f.type === "i18n") item[f.key] = { tr: form.elements[f.key + "__tr"].value.trim(), en: form.elements[f.key + "__en"].value.trim() };
      else if (f.type === "i18nlong") item[f.key] = { tr: paragraphs(form.elements[f.key + "__tr"].value), en: paragraphs(form.elements[f.key + "__en"].value) };
      else if (f.type === "int") item[f.key] = form.elements[f.key].value === "" ? null : Number(form.elements[f.key].value);
      else item[f.key] = form.elements[f.key].value.trim();
    });
    const msg = sec.check ? sec.check(item) : "";
    if (msg) return status(st, msg, "error");

    const next = content[key].slice();
    if (editing >= 0) next[editing] = item;
    else if (sec.newFirst) next.unshift(item);
    else next.push(item);

    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    status(st, "Kaydediliyor…");
    try {
      await save(key, next);
      $("c-edit-view").hidden = true;
      $("c-list-view").hidden = false;
      status($("c-list-status"), "Kayıt kaydedildi.", "success");
      window.scrollTo(0, 0);
    } catch (err) {
      status(st, err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  renderCounts();
  route();
})();
