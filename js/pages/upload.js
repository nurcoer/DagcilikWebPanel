// Photo upload page for participants (yukle.html?e=<activity id>&k=<token>), opened from
// the activity's QR code. Photos are resized in the browser (js/common/image-resize.js) and
// sent one by one to server.js, which adds them to the gallery.
(function () {
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const eventId = params.get("e") || "";
  const token = params.get("k") || "";
  const NAME_KEY = "dagcilik-upload-name";

  let t = (k) => k;
  let lang = "tr";
  let info = null;     // activity returned by the server
  let errorKey = "";   // shown instead of the form
  const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));

  function showError(key) {
    errorKey = key;
    $("upload-card").hidden = true;
    $("upload-error").hidden = false;
    $("u-error").textContent = t(key);
  }

  function renderInfo() {
    if (errorKey) return showError(errorKey);
    if (!info) return;
    const L = (o) => (o && (o[lang] || o.tr)) || "";
    $("u-title").textContent = L(info.title);
    const [y, m, d] = info.date.split("-").map(Number);
    $("u-date").textContent = new Intl.DateTimeFormat(lang === "tr" ? "tr-TR" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(y, m - 1, d));
    if (info.image && /^img\//.test(info.image)) { $("u-cover").src = info.image; $("u-cover").hidden = false; }
    $("u-gallery").href = "galeri.html?e=" + encodeURIComponent(info.id);
    document.title = `${t("upload.pageTitle")} · ${L(info.title)}`;
    $("upload-card").hidden = false;
  }

  document.addEventListener("langchange", (ev) => {
    t = ev.detail.t;
    lang = ev.detail.lang;
    renderInfo();
  });

  if (!/^[a-z0-9]{6,20}$/.test(eventId) || !/^[a-f0-9]{8,64}$/.test(token)) {
    showError("upload.invalid");
    return;
  }
  if (location.protocol === "file:") { showError("upload.unavailable"); return; }

  fetch(`/api/gallery/check?e=${encodeURIComponent(eventId)}&k=${encodeURIComponent(token)}`)
    .then(async (r) => {
      const body = await r.json().catch(() => ({}));
      if (r.ok) { info = body; errorKey = ""; }
      else errorKey = body.error === "closed" ? "upload.closed" : body.error === "expired" ? "upload.expired" : r.status === 403 ? "upload.invalid" : "upload.unavailable";
      renderInfo();
    })
    .catch(() => showError("upload.unavailable"));

  // Remember the name on this device (convenience only)
  try { $("u-name").value = localStorage.getItem(NAME_KEY) || ""; } catch { /* private mode */ }

  const status = (msg, kind) => { $("u-status").textContent = msg; $("u-status").className = "form-status" + (kind ? " " + kind : ""); };

  async function upload(file, name) {
    const { full, thumb } = await window.resizePhoto(file);
    const r = await fetch("/api/gallery/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: eventId, token, by: name, full, thumb })
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(body.error || "upload"), { status: r.status });
    return thumb; // shown from the local copy: the photo is not public until approved
  }

  $("u-files").addEventListener("change", async () => {
    const files = [...$("u-files").files].filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
    $("u-files").value = "";
    if (!files.length) return;
    const name = $("u-name").value.trim();
    try { localStorage.setItem(NAME_KEY, name); } catch { /* private mode */ }

    const input = $("u-files");
    input.disabled = true;
    input.closest(".upload-drop").classList.add("is-busy");
    $("u-progress").hidden = false;
    status("");
    let done = 0, failed = 0;
    const progress = () => {
      $("u-bar").style.width = Math.round(((done + failed) / files.length) * 100) + "%";
      $("u-progress-text").textContent = fill(t("upload.progress"), { done: done + failed, total: files.length });
    };
    progress();
    for (const file of files) {
      try {
        const thumb = await upload(file, name);
        done++;
        const li = document.createElement("li");
        const img = document.createElement("img");
        img.src = "data:image/jpeg;base64," + thumb;
        img.alt = "";
        li.appendChild(img);
        $("u-thumbs").prepend(li);
      } catch (err) {
        failed++;
        if (err.status === 403) { // link closed or revoked while uploading
          showError(err.message === "closed" ? "upload.closed" : err.message === "expired" ? "upload.expired" : "upload.invalid");
          return;
        }
      }
      progress();
    }
    $("u-progress").hidden = true;
    input.disabled = false;
    input.closest(".upload-drop").classList.remove("is-busy");
    const msg = [done ? fill(t("upload.done"), { n: done }) : "", failed ? fill(t("upload.failed"), { n: failed }) : ""].filter(Boolean).join(" ");
    status(msg, failed ? "error" : "success");
  });
})();
