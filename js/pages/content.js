// Content pages (icerik.html?b=<section>[&id=<item>]). Renders the sections managed in
// the admin panel (js/content-data.js) in the current language; re-renders on "langchange".
(function () {
  const root = document.getElementById("content");
  if (!root) return;

  const params = new URLSearchParams(location.search);
  const key = params.get("b") || "";
  const id = params.get("id") || "";

  const KIND = {
    board: "people", audit: "people", technical: "people",
    news: "posts", announcements: "posts", articles: "posts", reports: "posts",
    films: "films", gear: "gear", contact: "contact",
    bylaws: "doc", about: "doc", membership: "doc", kvkk: "doc", license: "doc", prelicense: "doc"
  };
  const NAV = {
    board: "nav.board", audit: "nav.audit", technical: "nav.technical", news: "nav.news",
    announcements: "nav.announcements", articles: "nav.articles", reports: "nav.reports",
    films: "nav.films", gear: "nav.gear", contact: "nav.contact", bylaws: "nav.bylaws",
    about: "nav.aboutUs", membership: "nav.membership", kvkk: "nav.kvkk",
    license: "nav.license", prelicense: "nav.prelicense"
  };
  const valid = Object.prototype.hasOwnProperty.call(KIND, key);
  const kind = valid ? KIND[key] : "";
  if (valid) document.body.dataset.titleKey = NAV[key]; // main.js builds the page title from it

  // Highlight the current page in the menu
  document.querySelectorAll(".nav-links a").forEach((a) => {
    if (valid && a.getAttribute("href") === `icerik.html?b=${key}`) {
      a.setAttribute("aria-current", "page");
      const parent = a.closest(".has-sub");
      if (parent) parent.querySelector(".sub-toggle").classList.add("is-current");
    }
  });

  let t = (k) => k;
  let lang = "tr";
  const L = (o) => (o && (o[lang] || o.tr)) || "";
  const LP = (o) => (o ? (o[lang] && o[lang].length ? o[lang] : o.tr || []) : []);
  const items = () => (typeof siteContent !== "undefined" && valid && Array.isArray(siteContent[key]) ? siteContent[key] : []);
  // Board members' phone / e-mail are stored encrypted in content-data.js; server.js returns them
  // decrypted (/api/people-contacts). Without the server (static host) they are simply not shown.
  let contacts = {};
  const plain = (v) => (typeof v === "string" && v && !v.startsWith("enc:") ? v : "");
  const contactOf = (p, f) => plain((contacts[p.id] || {})[f]) || plain(p[f]);
  const okUrl = (u) => typeof u === "string" && /^https?:\/\/\S+$/i.test(u);
  const okImg = (u) => typeof u === "string" && /^img\/[\w\-./]+$/.test(u) && !u.includes("..");
  const toDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const fmtDate = (s) => new Intl.DateTimeFormat(lang === "tr" ? "tr-TR" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(toDate(s));

  // Small DOM helper: el("p", "cls", "text")
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null && text !== "") n.textContent = text;
    return n;
  }
  function img(src, alt, cls) {
    const i = el("img", cls);
    i.src = src;
    i.alt = alt || "";
    i.loading = "lazy";
    return i;
  }
  function paragraphs(parent, list, cls) {
    list.forEach((p) => parent.appendChild(el("p", cls, p)));
  }
  function extLink(href, text, cls) {
    const a = el("a", cls, text);
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  }

  const ICON = {
    address: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    phone: '<path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/>',
    whatsapp: '<path d="M4 20l1.3-4A8 8 0 1 1 8.4 19z"/><path d="M9 9.5c.3 1.8 2.2 3.8 4 4.3l1.1-1.1 1.7.8c-.2 1-1 1.6-2 1.5-2.8-.3-5.6-3.1-5.9-5.9-.1-1 .5-1.8 1.5-2l.8 1.7z"/>',
    email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>',
    instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8"/>',
    facebook: '<path d="M14 21v-7.5h2.5l.4-3H14V8.6c0-.9.3-1.5 1.5-1.5H17V4.4c-.3 0-1.2-.1-2.2-.1-2.2 0-3.8 1.3-3.8 3.8v2.4H8.5v3H11V21"/>',
    hours: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    other: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'
  };
  const svg = (k) => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[k] || ICON.other}</svg>`;

  function empty() {
    root.appendChild(el("p", "content-empty", t("content.empty")));
  }

  // ---------- People (boards, technical unit) ----------
  function renderPeople(list) {
    const grid = el("div", "people-grid");
    list.forEach((p) => {
      const card = el("article", "person-card");
      if (okImg(p.photo)) card.appendChild(img(p.photo, p.name, "person-photo"));
      else {
        const initials = p.name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toLocaleUpperCase("tr");
        card.appendChild(el("div", "person-photo avatar", initials));
      }
      card.appendChild(el("h3", "", p.name));
      card.appendChild(el("p", "person-role", L(p.role)));
      const links = el("p", "person-links");
      const phone = contactOf(p, "phone"), email = contactOf(p, "email");
      if (phone) {
        const a = el("a", "", phone);
        a.href = "tel:" + (phone.trim().startsWith("+") ? "+" : "+9") + phone.replace(/\D/g, "");
        links.appendChild(a);
      }
      if (email) {
        const a = el("a", "", email);
        a.href = "mailto:" + email;
        links.appendChild(a);
      }
      if (links.children.length) card.appendChild(links);
      const bio = LP(p.bio);
      if (bio.length) {
        const div = el("div", "person-bio");
        paragraphs(div, bio);
        card.appendChild(div);
      }
      grid.appendChild(card);
    });
    root.appendChild(grid);
  }

  // ---------- Posts (news, announcements, articles, reports) ----------
  const byDate = (list) => list.slice().sort((a, b) => (b.date || "").localeCompare(a.date || ""));

  function renderPostList(list) {
    const grid = el("div", "post-grid");
    byDate(list).forEach((p) => {
      const href = `icerik.html?b=${key}&id=${encodeURIComponent(p.id)}`;
      const card = el("article", "post-card");
      if (okImg(p.image)) {
        const media = el("a", "post-media");
        media.href = href;
        media.tabIndex = -1;
        media.setAttribute("aria-hidden", "true");
        media.appendChild(img(p.image, ""));
        card.appendChild(media);
      }
      const body = el("div", "post-body");
      const meta = [p.date ? fmtDate(p.date) : "", p.author, p.location].filter(Boolean).join(" · ");
      if (meta) body.appendChild(el("p", "post-date", meta));
      const h = el("h3");
      const a = el("a", "", L(p.title));
      a.href = href;
      h.appendChild(a);
      body.appendChild(h);
      const summary = L(p.summary) || LP(p.body)[0] || "";
      if (summary) body.appendChild(el("p", "post-summary", summary.length > 260 ? summary.slice(0, 257) + "…" : summary));
      const more = el("a", "read-more", t("content.readMore") + " →");
      more.href = href;
      body.appendChild(more);
      card.appendChild(body);
      grid.appendChild(card);
    });
    root.appendChild(grid);
  }

  function renderPost(p) {
    document.getElementById("page-title").textContent = L(p.title);
    const intro = [p.date ? fmtDate(p.date) : "",
      p.author ? `${t("content.author")}: ${p.author}` : "",
      p.location ? `${t("content.location")}: ${p.location}` : ""].filter(Boolean).join(" · ");
    document.getElementById("page-intro").textContent = intro;
    document.title = `${L(p.title)} | ${t(NAV[key])}`;

    const art = el("article", "post-detail");
    if (okImg(p.image)) art.appendChild(img(p.image, L(p.title), "post-hero"));
    const prose = el("div", "prose");
    if (L(p.summary)) prose.appendChild(el("p", "lead", L(p.summary)));
    paragraphs(prose, LP(p.body));
    art.appendChild(prose);
    if (okUrl(p.link)) art.appendChild(extLink(p.link, (key === "reports" ? t("content.report") : t("content.openLink")) + " ↗", "btn btn-outline"));
    root.appendChild(art);
    const back = el("a", "back-link", t("content.back"));
    back.href = `icerik.html?b=${key}`;
    root.appendChild(back);
  }

  // ---------- Films ----------
  function renderFilms(list) {
    const grid = el("div", "film-grid");
    list.forEach((f) => {
      const card = el("article", "film-card");
      if (okImg(f.image)) card.appendChild(img(f.image, f.title, "film-poster"));
      else card.appendChild(el("div", "film-poster film-poster-empty", "🎬"));
      const body = el("div", "film-body");
      const h = el("h3", "", f.title);
      if (f.year) h.appendChild(el("span", "film-year", ` (${f.year})`));
      body.appendChild(h);
      if (f.director) body.appendChild(el("p", "film-director", `${t("content.director")}: ${f.director}`));
      if (L(f.summary)) body.appendChild(el("p", "", L(f.summary)));
      if (okUrl(f.link)) body.appendChild(extLink(f.link, t("content.watch") + " ↗", "read-more"));
      card.appendChild(body);
      grid.appendChild(card);
    });
    root.appendChild(grid);
  }

  // ---------- Gear (grouped by category) ----------
  const GEAR_ORDER = ["clothing", "footwear", "technical", "camping", "safety", "other"];
  function renderGear(list) {
    GEAR_ORDER.forEach((cat) => {
      const group = list.filter((g) => (g.category || "other") === cat);
      if (!group.length) return;
      root.appendChild(el("h2", "group-title", t("content.cat." + cat)));
      const grid = el("div", "post-grid");
      group.forEach((g) => {
        const card = el("article", "post-card");
        if (okImg(g.image)) {
          const media = el("div", "post-media");
          media.appendChild(img(g.image, L(g.title)));
          card.appendChild(media);
        }
        const body = el("div", "post-body");
        body.appendChild(el("h3", "", L(g.title)));
        if (L(g.summary)) body.appendChild(el("p", "post-summary", L(g.summary)));
        const more = LP(g.body);
        if (more.length) {
          const det = el("details", "more");
          det.appendChild(el("summary", "", t("content.details")));
          paragraphs(det, more);
          body.appendChild(det);
        }
        if (okUrl(g.link)) body.appendChild(extLink(g.link, t("content.openLink") + " ↗", "read-more"));
        card.appendChild(body);
        grid.appendChild(card);
      });
      root.appendChild(grid);
    });
  }

  // ---------- Documents (bylaws, about, membership, KVKK) ----------
  function renderDoc(list) {
    const wrap = el("div", "doc" + (list.length > 2 ? " has-toc" : ""));
    if (list.length > 2) {
      const toc = el("nav", "doc-toc");
      toc.setAttribute("aria-label", t("content.toc"));
      toc.appendChild(el("h2", "", t("content.toc")));
      const ol = el("ol");
      list.forEach((s) => {
        const li = el("li");
        const a = el("a", "", L(s.title));
        a.href = "#s-" + s.id;
        li.appendChild(a);
        ol.appendChild(li);
      });
      toc.appendChild(ol);
      wrap.appendChild(toc);
    }
    const body = el("div", "doc-body prose");
    list.forEach((s) => {
      const sec = el("section", "doc-section");
      sec.id = "s-" + s.id;
      sec.appendChild(el("h2", "", L(s.title)));
      paragraphs(sec, LP(s.body));
      // attached document (PDF, Word…) uploaded in the admin panel
      if (typeof s.file === "string" && /^dosyalar\/kurumsal\/[a-z0-9-]+\.(pdf|docx?|odt|jpe?g|png)$/.test(s.file)) {
        const ext = s.file.split(".").pop().toUpperCase().replace("JPEG", "JPG");
        const a = el("a", "doc-download");
        a.href = s.file;
        if (ext === "PDF" || ext === "JPG" || ext === "PNG") a.target = "_blank";
        a.rel = "noopener";
        a.appendChild(el("span", "doc-download-icon", "⬇"));
        a.appendChild(el("span", "", `${t("content.download")} (${ext})`));
        sec.appendChild(a);
      }
      body.appendChild(sec);
    });
    wrap.appendChild(body);
    root.appendChild(wrap);
  }

  // ---------- Contact ----------
  function contactHref(c) {
    const v = c.value.trim();
    const digits = v.replace(/\D/g, "");
    switch (c.type) {
      case "phone": return "tel:" + (v.startsWith("+") ? "+" : "+9") + digits;
      case "whatsapp": return "https://wa.me/" + (v.startsWith("+") ? digits : "9" + digits);
      case "email": return "mailto:" + v;
      case "address": return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(v);
      case "web": case "instagram": case "facebook": return okUrl(v) ? v : "";
      default: return "";
    }
  }
  function renderContact(list) {
    const grid = el("div", "contact-grid");
    list.forEach((c) => {
      const card = el("div", "contact-card");
      const ic = el("span", "contact-icon");
      ic.innerHTML = svg(c.type);
      card.appendChild(ic);
      const body = el("div");
      body.appendChild(el("h3", "", L(c.label)));
      const href = contactHref(c);
      const shown = ["web", "instagram", "facebook"].includes(c.type) ? c.value.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "") : c.value;
      if (c.type === "address") {
        body.appendChild(el("p", "", c.value));
        body.appendChild(extLink(href, t("content.map") + " ↗", "small-link"));
      } else if (href) {
        const a = el("a", "", shown);
        a.href = href;
        if (/^https?:/.test(href)) { a.target = "_blank"; a.rel = "noopener"; }
        body.appendChild(a);
      } else {
        body.appendChild(el("p", "", c.value));
      }
      card.appendChild(body);
      grid.appendChild(card);
    });
    root.appendChild(grid);
    const box = el("div", "write-us");
    box.appendChild(el("h2", "", t("content.writeUs")));
    box.appendChild(el("p", "", t("content.writeUsText")));
    const a = el("a", "btn", t("content.writeUs"));
    a.href = "index.html#contact";
    box.appendChild(a);
    root.appendChild(box);
  }

  // ---------- Page ----------
  function notFound() {
    document.getElementById("page-title").textContent = t("content.notFound");
    document.getElementById("page-intro").textContent = "";
    const a = el("a", "btn", t("content.home"));
    a.href = "index.html";
    root.appendChild(a);
  }

  function render() {
    root.innerHTML = "";
    root.dataset.kind = kind;
    if (!valid) return notFound();
    document.getElementById("page-title").textContent = t(NAV[key]);
    document.getElementById("page-intro").textContent = t("content.intro." + key);
    const list = items();

    if (kind === "posts" && id) {
      const p = list.find((x) => x.id === id);
      return p ? renderPost(p) : notFound();
    }
    if (!list.length && kind !== "contact") return empty();
    if (kind === "people") renderPeople(list);
    else if (kind === "posts") renderPostList(list);
    else if (kind === "films") renderFilms(list);
    else if (kind === "gear") renderGear(list);
    else if (kind === "doc") renderDoc(list);
    else if (kind === "contact") renderContact(list);
  }

  if (kind === "people" && location.protocol !== "file:") {
    fetch("/api/people-contacts").then((r) => (r.ok ? r.json() : {})).then((d) => {
      contacts = (d && d[key]) || {};
      if (Object.keys(contacts).length) render();
    }).catch(() => {});
  }

  document.addEventListener("langchange", (ev) => {
    t = ev.detail.t;
    lang = ev.detail.lang;
    render();
  });
})();
