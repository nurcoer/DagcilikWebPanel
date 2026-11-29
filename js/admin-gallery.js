// Admin panel → Galeri: per activity, a QR code with a secret upload link for participants
// (yukle.html), plus the photo list where the admin can add and delete photos.
(function () {
  const $ = (id) => document.getElementById(id);
  const { call, status, getEvents } = window.Admin || {};
  if (!call) return;

  let photos = typeof gallery !== "undefined" ? JSON.parse(JSON.stringify(gallery)) : {};
  let links = {};
  let pending = {};   // participant photos waiting for approval, per activity
  let publicUrl = "";
  let current = null; // activity id shown in the detail view
  let selected = new Set();
  let pSelected = new Set();

  // Red "waiting for approval" counter next to "Galeri" in the sidebar
  function alertBadge() {
    const n = Object.values(pending).reduce((s, l) => s + l.length, 0);
    const link = document.querySelector('.side-link[data-s="gallery"]');
    if (!link) return;
    let b = link.querySelector(".side-alert");
    if (!b) {
      b = document.createElement("span");
      b.className = "side-alert";
      link.appendChild(b);
    }
    b.textContent = n || "";
    b.title = n ? `${n} fotoğraf onay bekliyor` : "";
  }

  const total = () => Object.values(photos).reduce((n, l) => n + l.length, 0);
  const countBadge = () => {
    document.dispatchEvent(new CustomEvent("admincount", { detail: { section: "gallery", count: total() } }));
    document.dispatchEvent(new Event("admingallery"));
  };
  const fmtDate = (s) => { const [y, m, d] = s.split("-"); return `${d}.${m}.${y}`; };
  const fmtTime = (iso) => new Date(iso).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const eventById = (id) => getEvents().find((e) => e.id === id);
  const titleOf = (id) => { const e = eventById(id); return e ? e.title.tr || e.title.en : `Silinmiş faaliyet (${id})`; };

  // the full activity list (incl. unpublished) arrives from the server after start-up
  document.addEventListener("adminevents", () => { if (location.hash === "#gallery" && !current) showList(); });
  document.addEventListener("adminsection", (ev) => {
    if (ev.detail.section !== "gallery") { current = null; return; }
    const want = window.Admin.galleryOpen; // from the activity list's gallery button
    window.Admin.galleryOpen = "";
    showList();
    if (want) openDetail(want);
    loadLinks().then(() => { if (want && current === want) openDetail(want); })
      .catch((err) => status($("g-list-status"), err.message, "error"));
  });
  // photo count per activity, shown in the activity list's gallery button
  window.Admin.galleryCount = (id) => ({ published: (photos[id] || []).length, pending: (pending[id] || []).length });
  const galleryChanged = () => document.dispatchEvent(new Event("admingallery"));
  // Plain fetch: when not logged in, admin.js already sends the user to login.html
  async function loadLinks() {
    const resp = await fetch("/api/gallery/links");
    if (resp.status === 401) return;
    const r = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(r.error === "Bulunamadı" || resp.status === 404
      ? "Sunucu galeri işlemlerini tanımıyor: sunucuyu yeniden başlatın (pencerede Ctrl+C, sonra baslat.cmd)."
      : r.error || "Galeri bilgileri alınamadı");
    links = r.links || {};
    pending = r.pending || {};
    publicUrl = r.publicUrl || "";
    alertBadge();
    renderList();
    galleryChanged();
  }
  // Show the approval counter as soon as the panel opens
  if (location.protocol !== "file:") setTimeout(() => { if (!current) loadLinks().catch(() => {}); }, 0);

  // ---------- List of activities ----------
  function showList() {
    current = null;
    $("g-detail-view").hidden = true;
    $("g-list-view").hidden = false;
    renderList();
  }

  function renderList() {
    const rows = $("g-rows");
    rows.innerHTML = "";
    // Most recent activity first: those that already took place (newest on top), then upcoming ones
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const evs = getEvents().slice().sort((a, b) => {
      const aPast = a.date <= today, bPast = b.date <= today;
      if (aPast !== bPast) return aPast ? -1 : 1;
      return aPast ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
    });
    // albums whose activity was deleted, so their photos can still be removed
    const orphans = [...new Set(Object.keys(photos).concat(Object.keys(pending)))].filter((id) => !eventById(id));
    const add = (id, e) => {
      const tr = document.createElement("tr");
      const link = links[id];
      const n = (photos[id] || []).length;
      const p = (pending[id] || []).length;
      tr.innerHTML = `
        <td><img alt="" width="64" height="48" loading="lazy"><span class="no-thumb" hidden>—</span></td>
        <td class="nowrap"></td>
        <td class="t-title"><strong></strong></td>
        <td></td>
        <td>${p ? `<span class="st st-closed">${p} fotoğraf</span>` : "—"}</td>
        <td><span class="st"></span></td>
        <td class="t-actions"><button type="button">${p ? "Onayla / Yönet" : "Yönet"}</button></td>`;
      const img = tr.querySelector("img");
      const cover = n ? photos[id][n - 1].thumb : e && e.image;
      if (cover) img.src = cover; else { img.remove(); tr.querySelector(".no-thumb").hidden = false; }
      tr.children[1].textContent = e ? fmtDate(e.date) : "—";
      tr.querySelector("strong").textContent = titleOf(id);
      tr.children[3].textContent = n ? `${n} fotoğraf` : "—";
      const st = tr.querySelector(".st");
      if (!e) { st.textContent = "—"; st.classList.add("st-expired"); }
      else if (!link) { st.textContent = "Oluşturulmadı"; st.classList.add("st-expired"); }
      else if (link.open) { st.textContent = "Açık"; st.classList.add("st-open"); }
      else { st.textContent = "Kapalı"; st.classList.add("st-closed"); }
      tr.querySelector("button").addEventListener("click", () => openDetail(id));
      rows.appendChild(tr);
    };
    evs.forEach((e) => add(e.id, e));
    orphans.forEach((id) => add(id, null));
  }

  // ---------- Detail: QR + photos ----------
  function openDetail(id) {
    current = id;
    selected = new Set();
    pSelected = new Set();
    status($("g-p-status"), "");
    const e = eventById(id);
    $("g-title").textContent = titleOf(id);
    $("g-sub").textContent = e ? `${fmtDate(e.date)} · fotoğraflar galeride bu faaliyetin albümünde görünür` : "Bu faaliyet silinmiş; fotoğraflarını silebilirsiniz.";
    $("g-qr-card").hidden = !e;
    status($("g-qr-status"), "");
    status($("g-ph-status"), "");
    $("g-list-view").hidden = true;
    $("g-detail-view").hidden = false;
    renderQr();
    renderPending();
    renderPhotos();
    window.scrollTo(0, 0);
  }

  // ---------- Approval queue ----------
  const pendingUrl = (id, full) => `/api/gallery/pending-image?e=${current}&id=${id}${full ? "&s=full" : ""}`;
  function renderPending() {
    const list = pending[current] || [];
    $("g-pending-card").hidden = list.length === 0;
    $("g-pcount").textContent = list.length || "";
    // the server deletes unapproved photos one week after the activity
    const ev = eventById(current);
    const exp = $("g-pending-expiry");
    exp.hidden = !ev || !list.length;
    if (ev && list.length) {
      const [y, m, d] = ev.date.split("-").map(Number);
      const until = new Date(y, m - 1, d + 7);
      const daysLeft = Math.round((until - new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())) / 86400000);
      exp.textContent = `Onaylanmayan fotoğraflar ${until.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })} günü bitince otomatik silinecek` +
        (daysLeft <= 0 ? " (bugün son gün)." : ` (${daysLeft} gün kaldı).`) + " Katılımcılar da o tarihten sonra fotoğraf yükleyemez.";
    }
    const ul = $("g-pending");
    ul.innerHTML = "";
    list.forEach((p) => {
      const li = document.createElement("li");
      li.className = "g-photo" + (pSelected.has(p.id) ? " is-selected" : "");
      li.innerHTML = `
        <a target="_blank" rel="noopener"><img alt="" loading="lazy"></a>
        <label class="g-pick"><input type="checkbox"><span class="visually-hidden">Seç</span></label>
        <div class="g-review">
          <button type="button" class="g-ok">✓ Onayla</button>
          <button type="button" class="g-no" aria-label="Reddet" title="Reddet ve sil">✕</button>
        </div>
        <p class="g-meta"></p>`;
      li.querySelector("a").href = pendingUrl(p.id, true);
      li.querySelector("img").src = pendingUrl(p.id);
      li.querySelector(".g-meta").textContent = `${p.by || "İsimsiz katılımcı"} · ${fmtTime(p.at)}`;
      const cb = li.querySelector("input");
      cb.checked = pSelected.has(p.id);
      cb.addEventListener("change", () => {
        if (cb.checked) pSelected.add(p.id); else pSelected.delete(p.id);
        li.classList.toggle("is-selected", cb.checked);
        pToolbar();
      });
      li.querySelector(".g-ok").addEventListener("click", () => review([p.id], true));
      li.querySelector(".g-no").addEventListener("click", () => review([p.id], false));
      ul.appendChild(li);
    });
    pToolbar();
  }
  function pToolbar() {
    const n = pSelected.size;
    $("g-approve-sel").disabled = $("g-reject-sel").disabled = n === 0;
    $("g-approve-sel").textContent = n ? `Seçilenleri onayla (${n})` : "Seçilenleri onayla";
    $("g-reject-sel").textContent = n ? `Seçilenleri reddet (${n})` : "Seçilenleri reddet";
    const list = pending[current] || [];
    $("g-pall").checked = list.length > 0 && n === list.length;
  }
  $("g-pall").addEventListener("change", () => {
    pSelected = $("g-pall").checked ? new Set((pending[current] || []).map((p) => p.id)) : new Set();
    renderPending();
  });
  $("g-approve-sel").addEventListener("click", () => review([...pSelected], true));
  $("g-reject-sel").addEventListener("click", () => review([...pSelected], false));
  $("g-approve-all").addEventListener("click", () => review((pending[current] || []).map((p) => p.id), true));

  async function review(ids, approve) {
    if (!ids.length) return;
    if (!approve && !confirm(ids.length === 1 ? "Bu fotoğraf reddedilip silinsin mi?" : `${ids.length} fotoğraf reddedilip silinsin mi?`)) return;
    try {
      const res = await call(`/api/gallery/${approve ? "approve" : "reject"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: current, ids })
      });
      if (res.pending.length) pending[current] = res.pending; else delete pending[current];
      if (approve) { if (res.photos.length) photos[current] = res.photos; else delete photos[current]; }
      ids.forEach((id) => pSelected.delete(id));
      renderPending();
      renderPhotos();
      alertBadge();
      countBadge();
      status($("g-p-status"), approve ? `${ids.length} fotoğraf onaylandı ve galeride yayınlandı.` : `${ids.length} fotoğraf reddedildi.`, "success");
    } catch (err) {
      status($("g-p-status"), err.message, "error");
    }
  }
  $("g-back").addEventListener("click", showList);

  const isLocal = (u) => /^https?:\/\/(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:|\/|$)/i.test(u);
  const uploadUrl = (id) => `${publicUrl || location.origin}/yukle.html?e=${id}&k=${links[id].token}`;

  function renderQr() {
    const link = current && links[current];
    $("g-qr-empty").hidden = !!link;
    $("g-qr-ready").hidden = !link;
    if (!link) return;
    const url = uploadUrl(current);
    const title = titleOf(current);
    $("g-link").value = url;
    const st = $("g-state");
    st.className = "st " + (link.open ? "st-open" : "st-closed");
    st.textContent = link.open ? "Açık — katılımcılar yükleyebilir" : "Kapalı — yeni yükleme kabul edilmiyor";
    $("g-toggle").textContent = link.open ? "Yüklemeyi kapat" : "Yüklemeyi aç";
    const warn = $("g-local-warn");
    warn.hidden = !isLocal(url);
    warn.textContent = "Dikkat: bu bağlantı \"localhost\" içerdiği için yalnızca bu bilgisayarda çalışır; katılımcıların telefonları açamaz. Siteyi internette yayınlayıp sunucuyu PUBLIC_URL ayarıyla başlatın (örn. PUBLIC_URL=https://manisadagcilik.org).";
    const text = `${title} faaliyetinde çektiğiniz fotoğrafları bu bağlantıdan galeriye yükleyebilirsiniz: ${url}`;
    $("g-wa").href = "https://wa.me/?text=" + encodeURIComponent(text);
    $("g-share").hidden = !navigator.share;
    $("g-share").onclick = () => navigator.share({ title, text, url }).catch(() => {});
    drawQr(url, title);
  }

  // QR code + activity name on a canvas (also used for the PNG download)
  function drawQr(url, title) {
    const canvas = $("g-qr");
    const ok = typeof window.qrcode === "function";
    canvas.hidden = !ok;
    $("g-qr-missing").hidden = ok;
    $("g-png").disabled = !ok;
    if (!ok) return;
    const qr = window.qrcode(0, "M");
    qr.addData(url);
    qr.make();
    const n = qr.getModuleCount(), cell = 8, quiet = 4;
    const size = (n + quiet * 2) * cell;
    const ctx = canvas.getContext("2d");
    ctx.font = "bold 22px system-ui, sans-serif";
    const lines = wrap(ctx, title, size - 40).slice(0, 2);
    canvas.width = size;
    canvas.height = size + 34 + lines.length * 28 + 20;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#173F53";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
    }
    ctx.textAlign = "center";
    ctx.font = "bold 22px system-ui, sans-serif";
    lines.forEach((l, i) => ctx.fillText(l, size / 2, size + 8 + i * 28));
    ctx.font = "18px system-ui, sans-serif";
    ctx.fillStyle = "#C1262E";
    ctx.fillText("Fotoğraflarını galeriye yükle", size / 2, size + 14 + lines.length * 28);
  }
  function wrap(ctx, text, width) {
    const out = [];
    let line = "";
    text.split(/\s+/).forEach((w) => {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > width && line) { out.push(line); line = w; } else line = test;
    });
    if (line) out.push(line);
    return out;
  }

  async function linkAction(action) {
    const res = await call("/api/gallery/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: current, action })
    });
    links[current] = res.link;
    renderQr();
  }
  $("g-create").addEventListener("click", () => linkAction("create").catch((err) => status($("g-qr-status"), err.message, "error")));
  $("g-toggle").addEventListener("click", async () => {
    try {
      await linkAction(links[current].open ? "close" : "open");
      status($("g-qr-status"), links[current].open ? "Yükleme açıldı." : "Yükleme kapatıldı. Bağlantı açılsa bile yeni fotoğraf kabul edilmez.", "success");
    } catch (err) { status($("g-qr-status"), err.message, "error"); }
  });
  $("g-regen").addEventListener("click", async () => {
    if (!confirm("Yeni QR kod oluşturulursa eski QR kod ve bağlantı artık çalışmaz. Devam edilsin mi?")) return;
    try {
      await linkAction("regenerate");
      status($("g-qr-status"), "Yeni QR kod oluşturuldu. Eski bağlantı artık çalışmıyor.", "success");
    } catch (err) { status($("g-qr-status"), err.message, "error"); }
  });
  $("g-copy").addEventListener("click", async () => {
    const input = $("g-link");
    try { await navigator.clipboard.writeText(input.value); }
    catch { input.select(); document.execCommand("copy"); }
    status($("g-qr-status"), "Bağlantı kopyalandı.", "success");
  });
  $("g-png").addEventListener("click", () => {
    $("g-qr").toBlob((blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `galeri-qr-${current}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, "image/png");
  });

  // ---------- Photos ----------
  function renderPhotos() {
    const list = photos[current] || [];
    const ul = $("g-photos");
    ul.innerHTML = "";
    list.slice().reverse().forEach((p) => { // newest first
      const li = document.createElement("li");
      li.className = "g-photo" + (selected.has(p.id) ? " is-selected" : "");
      li.innerHTML = `
        <a target="_blank" rel="noopener"><img alt="" loading="lazy"></a>
        <label class="g-pick"><input type="checkbox"><span class="visually-hidden">Seç</span></label>
        <button type="button" class="g-del" aria-label="Fotoğrafı sil" title="Fotoğrafı sil">×</button>
        <p class="g-meta"></p>`;
      li.querySelector("a").href = p.src;
      li.querySelector("img").src = p.thumb;
      li.querySelector(".g-meta").textContent = `${p.admin ? "Yönetici" : p.by || "İsimsiz katılımcı"} · ${fmtTime(p.at)}`;
      const cb = li.querySelector("input");
      cb.checked = selected.has(p.id);
      cb.addEventListener("change", () => {
        if (cb.checked) selected.add(p.id); else selected.delete(p.id);
        li.classList.toggle("is-selected", cb.checked);
        toolbar();
      });
      li.querySelector(".g-del").addEventListener("click", () => remove([p.id]));
      ul.appendChild(li);
    });
    $("g-count").textContent = list.length || "";
    $("g-empty").hidden = list.length > 0;
    $("g-toolbar").hidden = list.length === 0;
    toolbar();
  }
  function toolbar() {
    const list = photos[current] || [];
    $("g-del-sel").disabled = selected.size === 0;
    $("g-del-sel").textContent = selected.size ? `Seçilenleri sil (${selected.size})` : "Seçilenleri sil";
    $("g-all").checked = list.length > 0 && selected.size === list.length;
  }
  $("g-all").addEventListener("change", () => {
    selected = $("g-all").checked ? new Set((photos[current] || []).map((p) => p.id)) : new Set();
    renderPhotos();
  });
  $("g-del-sel").addEventListener("click", () => remove([...selected]));

  async function remove(ids) {
    if (!ids.length || !confirm(ids.length === 1 ? "Bu fotoğraf silinsin mi?" : `${ids.length} fotoğraf silinsin mi?`)) return;
    try {
      const res = await call("/api/gallery/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: current, ids })
      });
      if (res.photos.length) photos[current] = res.photos; else delete photos[current];
      ids.forEach((id) => selected.delete(id));
      renderPhotos();
      countBadge();
      status($("g-ph-status"), ids.length === 1 ? "Fotoğraf silindi." : `${ids.length} fotoğraf silindi.`, "success");
    } catch (err) {
      status($("g-ph-status"), err.message, "error");
    }
  }

  // Admin upload: same resizing as the participants' page
  $("g-files").addEventListener("change", async () => {
    const files = [...$("g-files").files];
    $("g-files").value = "";
    if (!files.length) return;
    const event = current;
    let done = 0, failed = 0, lastError = "";
    $("g-progress").hidden = false;
    status($("g-ph-status"), "");
    const progress = () => {
      $("g-bar").style.width = Math.round(((done + failed) / files.length) * 100) + "%";
      $("g-progress-text").textContent = `${done + failed} / ${files.length} yüklendi…`;
    };
    progress();
    for (const file of files) {
      try {
        const { full, thumb } = await window.resizePhoto(file);
        const res = await call("/api/gallery/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ event, full, thumb })
        });
        (photos[event] = photos[event] || []).push(res.photo);
        done++;
        if (current === event) renderPhotos();
      } catch (err) {
        failed++;
        lastError = /decode|encode/.test(err.message)
          ? `“${file.name}” okunamadı (HEIC biçimindeyse telefonda JPEG olarak kaydedip tekrar deneyin).`
          : err.message === "Bulunamadı"
            ? "Sunucu bu işlemi tanımıyor: sunucuyu yeniden başlatın (pencerede Ctrl+C, sonra baslat.cmd)."
            : err.message;
      }
      progress();
    }
    $("g-progress").hidden = true;
    countBadge();
    status($("g-ph-status"), `${done} fotoğraf eklendi.` + (failed ? ` ${failed} fotoğraf yüklenemedi: ${lastError}` : ""), failed ? "error" : "success");
  });
})();
