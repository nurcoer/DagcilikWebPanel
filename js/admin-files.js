// Admin panel → Dosyalar: upload (choose or drag & drop), list, preview (images, PDF, text),
// download, rename / note, make public (copy to dosyalar/ for links on the site), delete.
(function () {
  const $ = (id) => document.getElementById(id);
  const { call, status } = window.Admin || {};
  if (!call) return;

  let files = [];
  const IMAGE = ["jpg", "jpeg", "png", "webp", "gif"];
  const OFFICE = ["doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods"];
  const PREVIEW = ["pdf", "txt", "csv"].concat(IMAGE);
  const kind = (ext) => (ext === "pdf" ? "pdf" : IMAGE.includes(ext) ? "image" : OFFICE.includes(ext) ? "office" : "other");
  const raw = (f, dl) => `/api/files/raw?id=${f.id}${dl ? "&dl=1" : ""}`;
  const fmtSize = (n) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
  const fmtTime = (iso) => new Date(iso).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const badge = () => document.dispatchEvent(new CustomEvent("admincount", { detail: { section: "files", count: files.length } }));
  const LABEL = { pdf: "PDF", doc: "DOC", docx: "DOCX", xls: "XLS", xlsx: "XLSX", ppt: "PPT", pptx: "PPTX", odt: "ODT", ods: "ODS", txt: "TXT", csv: "CSV", zip: "ZIP" };

  async function load() {
    const r = await fetch("/api/files");
    if (r.status === 401) return;
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 404 ? "Sunucu bu işlemi tanımıyor: sunucuyu yeniden başlatın (pencerede Ctrl+C, sonra baslat.cmd)." : body.error || "Dosyalar alınamadı");
    files = body.files || [];
    badge();
  }
  if (location.protocol !== "file:") setTimeout(() => load().catch(() => {}), 0);

  document.addEventListener("adminsection", (ev) => {
    if (ev.detail.section !== "files") return;
    render();
    load().then(render).catch((err) => status($("f-status"), err.message, "error"));
  });

  function visible() {
    const q = $("f-search").value.trim().toLocaleLowerCase("tr");
    const type = $("f-type").value;
    const sort = $("f-sort").value;
    return files
      .filter((f) => (!type || kind(f.ext) === type) && (!q || (f.name + " " + (f.note || "")).toLocaleLowerCase("tr").includes(q)))
      .sort((a, b) => sort === "name" ? a.name.localeCompare(b.name, "tr") : sort === "size" ? b.size - a.size : b.at.localeCompare(a.at));
  }
  ["f-search", "f-type", "f-sort"].forEach((id) => $(id).addEventListener(id === "f-search" ? "input" : "change", render));

  function render() {
    const ul = $("f-grid");
    ul.innerHTML = "";
    const list = visible();
    list.forEach((f) => {
      const li = document.createElement("li");
      li.className = "f-card";
      const k = kind(f.ext);
      li.innerHTML = `
        <button type="button" class="f-thumb f-${k}" ${PREVIEW.includes(f.ext) ? "" : "disabled"}></button>
        <div class="f-body">
          <p class="f-name"></p>
          <p class="f-meta"></p>
          <p class="f-note"></p>
          <p class="f-public"></p>
          <div class="f-actions">
            ${PREVIEW.includes(f.ext) ? '<button type="button" data-act="view">Önizle</button>' : ""}
            <a data-act="dl">İndir</a>
            <button type="button" data-act="public"></button>
            <button type="button" data-act="edit">Düzenle</button>
            <button type="button" data-act="delete" class="danger">Sil</button>
          </div>
        </div>`;
      const thumb = li.querySelector(".f-thumb");
      thumb.setAttribute("aria-label", `${f.name} önizle`);
      if (k === "image") {
        const img = document.createElement("img");
        img.src = raw(f);
        img.alt = "";
        img.loading = "lazy";
        thumb.appendChild(img);
      } else {
        thumb.innerHTML = `<svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg><span class="f-ext"></span>`;
        thumb.querySelector(".f-ext").textContent = LABEL[f.ext] || f.ext.toUpperCase();
      }
      thumb.addEventListener("click", () => view(f));
      li.querySelector(".f-name").textContent = f.name;
      li.querySelector(".f-name").title = f.name;
      li.querySelector(".f-meta").textContent = `${fmtSize(f.size)} · ${fmtTime(f.at)}${f.by ? " · " + f.by : ""}`;
      li.querySelector(".f-note").textContent = f.note || "";
      const pub = li.querySelector(".f-public");
      if (f.public) {
        pub.innerHTML = `<span class="st st-open">Herkese açık</span> <button type="button" class="f-copy">Bağlantıyı kopyala</button>`;
        pub.querySelector(".f-copy").addEventListener("click", () => copyLink(f));
      } else {
        pub.innerHTML = `<span class="st st-expired">Yalnızca yöneticiler</span>`;
      }
      const dl = li.querySelector('[data-act="dl"]');
      dl.href = raw(f, true);
      li.querySelector('[data-act="public"]').textContent = f.public ? "Gizle" : "Herkese açık yap";
      li.querySelector('[data-act="public"]').addEventListener("click", () => update(f, { public: !f.public }, f.public ? "Dosya artık yalnızca yöneticilere görünüyor." : "Dosya herkese açık; bağlantısını kopyalayıp sitede kullanabilirsiniz."));
      const viewBtn = li.querySelector('[data-act="view"]');
      if (viewBtn) viewBtn.addEventListener("click", () => view(f));
      li.querySelector('[data-act="edit"]').addEventListener("click", () => editFile(f));
      li.querySelector('[data-act="delete"]').addEventListener("click", () => remove(f));
      ul.appendChild(li);
    });
    $("f-empty").hidden = list.length > 0;
    $("f-empty").textContent = files.length ? "Aramaya uyan dosya yok." : "Henüz dosya yok. Yukarıdaki alandan yükleyin.";
  }

  // ---- Preview ----
  const viewer = $("f-viewer");
  function view(f) {
    if (!PREVIEW.includes(f.ext)) return;
    $("f-viewer-title").textContent = f.name;
    $("f-viewer-open").href = raw(f);
    $("f-viewer-dl").href = raw(f, true);
    const body = $("f-viewer-body");
    body.innerHTML = "";
    if (kind(f.ext) === "image") {
      const img = document.createElement("img");
      img.src = raw(f);
      img.alt = f.name;
      body.appendChild(img);
    } else {
      const frame = document.createElement("iframe"); // browser's own PDF / text viewer
      frame.src = raw(f);
      frame.title = f.name;
      body.appendChild(frame);
    }
    viewer.showModal();
  }
  $("f-viewer-close").addEventListener("click", () => viewer.close());
  viewer.addEventListener("click", (e) => { if (e.target === viewer) viewer.close(); });
  viewer.addEventListener("close", () => { $("f-viewer-body").innerHTML = ""; });

  // ---- Changes ----
  async function update(f, change, okMsg) {
    try {
      const res = await call("/api/files/update", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: f.id, ...change }) });
      files = res.files;
      render();
      status($("f-status"), okMsg || "Kaydedildi.", "success");
      return res.file;
    } catch (err) {
      status($("f-status"), err.message, "error");
    }
  }
  function editFile(f) {
    const name = prompt("Dosya adı:", f.name);
    if (name === null) return;
    const note = prompt("Not (isteğe bağlı, örn. \"2026 genel kurul tutanağı\"):", f.note || "");
    if (note === null) return;
    update(f, { name: name.trim() || f.name, note }, "Dosya bilgileri güncellendi.");
  }
  async function copyLink(f) {
    const url = new URL(f.url, location.href).href;
    try { await navigator.clipboard.writeText(url); } catch { prompt("Bağlantıyı kopyalayın:", url); return; }
    status($("f-status"), `Bağlantı kopyalandı: ${url} — sitede kullanırken "${f.url}" yolunu da yazabilirsiniz.`, "success");
  }
  async function remove(f) {
    if (!confirm(`“${f.name}” silinsin mi?${f.public ? " Sitede bu dosyaya verilen bağlantılar çalışmaz hâle gelir." : ""}`)) return;
    try {
      const res = await call("/api/files/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: [f.id] }) });
      files = res.files;
      badge();
      render();
      status($("f-status"), "Dosya silindi.", "success");
    } catch (err) {
      status($("f-status"), err.message, "error");
    }
  }

  // ---- Upload (one request per file, raw bytes) ----
  const ALLOWED = ["pdf", "jpg", "jpeg", "png", "webp", "gif", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "txt", "csv", "zip"];
  async function upload(list) {
    if (!list.length) return;
    const errors = [];
    let done = 0;
    $("f-progress").hidden = false;
    status($("f-status"), "");
    const progress = () => {
      $("f-bar").style.width = Math.round(((done + errors.length) / list.length) * 100) + "%";
      $("f-progress-text").textContent = `${done + errors.length} / ${list.length} dosya işlendi…`;
    };
    progress();
    for (const file of list) {
      const ext = (file.name.split(".").pop() || "").toLowerCase();
      try {
        if (!ALLOWED.includes(ext)) throw new Error("bu dosya türü yüklenemez");
        if (file.size > 20 * 1024 * 1024) throw new Error("20 MB'tan büyük");
        const r = await fetch(`/api/files?name=${encodeURIComponent(file.name)}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file });
        const body = await r.json().catch(() => ({}));
        if (r.status === 401) { location.replace("login.html"); return; }
        if (!r.ok) throw new Error(r.status === 404 ? "sunucuyu yeniden başlatın" : body.error || "yüklenemedi");
        files = body.files;
        done++;
        render();
      } catch (err) {
        errors.push(`${file.name}: ${err.message}`);
      }
      progress();
    }
    $("f-progress").hidden = true;
    badge();
    status($("f-status"), [done ? `${done} dosya yüklendi.` : "", errors.length ? `Yüklenemeyenler — ${errors.join(" · ")}` : ""].filter(Boolean).join(" "), errors.length ? "error" : "success");
  }
  $("f-input").addEventListener("change", () => { const l = [...$("f-input").files]; $("f-input").value = ""; upload(l); });
  const drop = $("f-drop");
  ["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("is-over"); }));
  ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, () => drop.classList.remove("is-over")));
  drop.addEventListener("drop", (e) => { e.preventDefault(); upload([...e.dataTransfer.files]); });
})();
