// Gallery page (galeri.html): one album per activity (js/gallery-data.js), newest first.
// galeri.html?e=<activity id> opens an album; photos open in a lightbox (← → keys, swipe).
(function () {
  const root = document.getElementById("gallery");
  if (!root) return;
  const albumId = new URLSearchParams(location.search).get("e") || "";
  const data = typeof gallery !== "undefined" ? gallery : {};
  const evs = typeof events !== "undefined" ? events : [];

  let t = (k) => k;
  let lang = "tr";
  const L = (o) => (o && (o[lang] || o.tr)) || "";
  const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  const okPath = (p) => typeof p === "string" && /^img\/galeri\/[a-z0-9]+\/[a-z0-9-]+\.jpg$/.test(p);
  const fmtDate = (s) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Intl.DateTimeFormat(lang === "tr" ? "tr-TR" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(y, m - 1, d));
  };
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };

  // Albums of activities that still exist and have photos, newest activity first
  function albums() {
    return evs.filter((e) => Array.isArray(data[e.id]) && data[e.id].some((p) => okPath(p.thumb)))
      .map((e) => ({ ev: e, photos: data[e.id].filter((p) => okPath(p.src) && okPath(p.thumb)) }))
      // most recent activity first: past ones newest on top, then upcoming ones
      .sort((a, b) => {
        const d = new Date();
        const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const aPast = a.ev.date <= today, bPast = b.ev.date <= today;
        if (aPast !== bPast) return aPast ? -1 : 1;
        return aPast ? b.ev.date.localeCompare(a.ev.date) : a.ev.date.localeCompare(b.ev.date);
      });
  }

  function renderAlbums() {
    const list = albums();
    if (!list.length) return root.appendChild(el("p", "content-empty", t("gallery.empty")));
    const grid = el("div", "album-grid");
    list.forEach(({ ev, photos }) => {
      const a = el("a", "album-card");
      a.href = "galeri.html?e=" + encodeURIComponent(ev.id);
      const cover = el("div", "album-cover");
      photos.slice(0, 3).forEach((p) => {
        const img = el("img");
        img.src = p.thumb;
        img.alt = "";
        img.loading = "lazy";
        cover.appendChild(img);
      });
      cover.dataset.count = Math.min(photos.length, 3);
      a.appendChild(cover);
      const body = el("div", "album-body");
      body.appendChild(el("p", "post-date", fmtDate(ev.date)));
      body.appendChild(el("h3", "", L(ev.title)));
      body.appendChild(el("p", "album-count", fill(t("gallery.photos"), { n: photos.length })));
      a.appendChild(body);
      grid.appendChild(a);
    });
    root.appendChild(grid);
  }

  let current = [];
  function renderAlbum() {
    const album = albums().find((x) => x.ev.id === albumId);
    const back = el("a", "back-link", t("gallery.back"));
    back.href = "galeri.html";
    if (!album) {
      root.appendChild(el("p", "content-empty", t("gallery.notFound")));
      return root.appendChild(back);
    }
    document.getElementById("page-title").textContent = L(album.ev.title);
    document.getElementById("page-intro").textContent = `${fmtDate(album.ev.date)} · ${fill(t("gallery.photos"), { n: album.photos.length })}`;
    document.title = `${L(album.ev.title)} | ${t("nav.gallery")}`;
    current = album.photos;
    const grid = el("div", "photo-grid");
    current.forEach((p, i) => {
      const b = el("button", "photo-thumb");
      b.type = "button";
      b.setAttribute("aria-label", `${i + 1} / ${current.length}`);
      const img = el("img");
      img.src = p.thumb;
      img.alt = "";
      img.loading = "lazy";
      b.appendChild(img);
      b.addEventListener("click", () => openPhoto(i));
      grid.appendChild(b);
    });
    root.appendChild(grid);
    root.appendChild(back);
  }

  // ---- Lightbox ----
  const box = document.getElementById("lightbox");
  const boxImg = box.querySelector("img");
  let index = 0;
  function showPhoto() {
    const p = current[index];
    boxImg.src = p.src;
    box.querySelector(".lb-caption").textContent = p.by ? fill(t("gallery.by"), { name: p.by }) : "";
    box.querySelector(".lb-count").textContent = `${index + 1} / ${current.length}`;
    const dl = box.querySelector(".lb-download");
    dl.href = p.src;
    dl.setAttribute("download", `${albumId}-${index + 1}.jpg`);
    // keep the grid columns: hide the arrows without removing them
    box.querySelector(".lb-prev").style.visibility = current.length < 2 ? "hidden" : "";
    box.querySelector(".lb-next").style.visibility = current.length < 2 ? "hidden" : "";
  }
  function openPhoto(i) { index = i; showPhoto(); box.showModal(); }
  const step = (d) => { index = (index + d + current.length) % current.length; showPhoto(); };
  box.querySelector(".lb-close").addEventListener("click", () => box.close());
  box.querySelector(".lb-prev").addEventListener("click", () => step(-1));
  box.querySelector(".lb-next").addEventListener("click", () => step(1));
  box.addEventListener("click", (e) => { if (e.target === box) box.close(); });
  box.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });
  let touchX = null;
  box.addEventListener("touchstart", (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  box.addEventListener("touchend", (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
    touchX = null;
  });

  function render() {
    root.innerHTML = "";
    if (albumId) renderAlbum(); else renderAlbums();
    if (box.open) showPhoto();
  }
  document.addEventListener("langchange", (ev) => {
    t = ev.detail.t;
    lang = ev.detail.lang;
    render();
  });
})();
