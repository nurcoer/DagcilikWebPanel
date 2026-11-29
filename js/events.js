// Activities page (faaliyetler.html): renders the cards and the detail window.
// The data is in js/events-data.js (edited from admin.html, or by hand). Fields:
//   category:   "mountaineering" | "rock" | "hiking" | "outdoor"
//   date:       activity day,              "YYYY-MM-DD"
//   deadline:   last day to register,      "YYYY-MM-DD"
//   difficulty: "easy" | "moderate" | "hard"
//   access:     "public" (herkese açık) | "members" (üyelere özel)
//   participants: registered count; capacity: optional upper limit
// Optional, shown in the detail window that opens when a card is clicked:
//   lead:         bold opening line                      { tr, en }
//   details:      paragraphs (falls back to info)        { tr: [...], en: [...] }
//   deadlineNote: added after the deadline, e.g. "akşamı" { tr, en }
//   contacts:     [{ name, phone }] (falls back to contact/phone)
//   whatsapp:     true → WhatsApp links + "contact via WhatsApp" note
// Registration (kayit.html):
//   form:         { open, tc: "off"|"optional"|"required", license: same, stops: [{ name, time? }] }
//   registered:   number of form registrations, written by server.js (do not edit by hand);
//                 places taken = participants (registered outside the form) + registered

(function () {
  const list = document.getElementById("event-cards");
  if (!list) return;

  const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  // "YYYY-MM-DD" as a local date (new Date("YYYY-MM-DD") would be UTC)
  const toDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };

  let t = (k) => k;
  let lang = "tr";
  // Category → translation key ("tr-*" are trainings, listed under the Eğitim menu)
  const CAT_KEY = {
    mountaineering: "nav.mountaineering", rock: "nav.rock", hiking: "nav.hiking", outdoor: "nav.outdoor",
    "tr-mountaineering": "nav.trMountaineering", "tr-rock": "nav.trRock", "tr-ice": "nav.trIce", "tr-trad": "nav.trTrad"
  };
  // Text in the current language; empty English falls back to Turkish
  const L = (o) => (o && (o[lang] || o.tr)) || "";

  function sorted() {
    const today = todayStr();
    const upcoming = events.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
    const past = events.filter((e) => e.date < today).sort((a, b) => b.date.localeCompare(a.date));
    return { upcoming, past, today };
  }

  // Places: manual count (participants) + form registrations (registered, written by server.js)
  const total = (e) => (e.participants || 0) + (e.registered || 0);
  const left = (e) => (e.capacity ? Math.max(0, e.capacity - total(e)) : Infinity);
  // Registration state: "" = open, otherwise why it is closed
  const regState = (e, today) =>
    e.date < today ? "expired" : e.deadline < today ? "deadline" : e.form && e.form.open === false ? "closed" : left(e) <= 0 ? "full" : "";
  const canRegister = (e, today) => regState(e, today) === "";
  const REG_TEXT = { deadline: "events.closed", closed: "events.regClosed", full: "events.full" };
  function regClosedTag(e, today) {
    const key = REG_TEXT[regState(e, today)];
    if (!key) return null;
    const span = document.createElement("span");
    span.className = "event-reg-closed";
    span.textContent = t(key);
    return span;
  }
  const countText = (e, expired) => {
    if (!e.capacity) return String(total(e));
    const base = `${total(e)} / ${e.capacity}`;
    if (expired) return base;
    return left(e) > 0 ? `${base} · ${t("events.remaining").replace("{n}", left(e))}` : `${base} · ${t("events.full")}`;
  };
  function registerLink(e) {
    const a = document.createElement("a");
    a.className = "btn event-register";
    a.href = "kayit.html?e=" + encodeURIComponent(e.id);
    a.textContent = t("events.register");
    return a;
  }

  function card(e, today) {
    const fmt = new Intl.DateTimeFormat(lang === "tr" ? "tr-TR" : "en-GB", { day: "numeric", month: "long", year: "numeric", weekday: "long" });
    const fmtShort = new Intl.DateTimeFormat(lang === "tr" ? "tr-TR" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
    const expired = e.date < today;
    const closed = !expired && e.deadline < today;

    const el = document.createElement("article");
    el.className = "event-card" + (expired ? " is-expired" : "");
    el.innerHTML = `
      <div class="event-media">
        <img alt="" loading="lazy">
        <span class="event-access"></span>
        ${expired ? `<span class="event-expired"></span>` : ""}
      </div>
      <div class="event-body">
        <p class="event-date"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" stroke-width="2"/></svg><time></time><span class="event-cat"></span></p>
        <h3></h3>
        <p class="event-info"></p>
        <dl class="event-meta">
          <dt>${t("peaks.difficulty")}</dt><dd><span class="diff diff-${e.difficulty}"></span></dd>
          <dt>${t("events.participants")}</dt><dd class="event-count"></dd>
          ${expired ? "" : `<dt>${t("events.deadline")}</dt><dd class="event-deadline"></dd>`}
          <dt>${t("events.info")}</dt><dd><a class="event-phone"></a></dd>
        </dl>
      </div>`;

    const img = el.querySelector("img");
    img.src = e.image;
    img.alt = L(e.title);
    const access = el.querySelector(".event-access");
    access.textContent = t(e.access === "members" ? "events.members" : "events.public");
    access.classList.add(e.access === "members" ? "is-members" : "is-public");
    if (expired) el.querySelector(".event-expired").textContent = t("events.expired");

    const time = el.querySelector("time");
    time.dateTime = e.date;
    time.textContent = fmt.format(toDate(e.date));
    el.querySelector("h3").textContent = L(e.title);
    const cat = el.querySelector(".event-cat");
    cat.textContent = t(CAT_KEY[e.category] || "");
    if (e.category.startsWith("tr-")) cat.classList.add("is-training");
    el.querySelector(".event-info").textContent = L(e.info);
    el.querySelector(".diff").textContent = t("events.diff." + e.difficulty);
    const count = el.querySelector(".event-count");
    count.textContent = countText(e, expired);
    if (!expired && e.capacity && left(e) === 0) count.classList.add("is-full");

    const dl = el.querySelector(".event-deadline");
    if (dl) {
      dl.textContent = closed ? t("events.closed") : fmtShort.format(toDate(e.deadline));
      if (closed) dl.classList.add("is-closed");
    }
    const phone = el.querySelector(".event-phone");
    phone.href = telHref(e.phone);
    phone.textContent = `${e.phone} (${e.contact})`;

    // Open details: whole card is clickable (except links); the button keeps it keyboard-accessible
    const more = document.createElement("button");
    more.type = "button";
    more.className = "event-more";
    more.textContent = t("events.details");
    const actions = document.createElement("div");
    actions.className = "event-actions";
    if (canRegister(e, today)) actions.appendChild(registerLink(e));
    else { const tag = regClosedTag(e, today); if (tag) actions.appendChild(tag); }
    actions.appendChild(more);
    // manually closed or full: badge on the photo too (expired activities already have one)
    const st = regState(e, today);
    if (st === "closed" || st === "full") {
      const b = document.createElement("span");
      b.className = "event-expired event-closed-badge";
      b.textContent = t(REG_TEXT[st]);
      el.querySelector(".event-media").appendChild(b);
    }
    el.querySelector(".event-body").appendChild(actions);
    el.addEventListener("click", (ev) => {
      if (ev.target.closest("a")) return;
      openDialog(e);
    });
    return el;
  }

  // "0(532) 393 18 53" → tel:+905323931853 / https://wa.me/905323931853
  const telHref = (p) => "tel:+9" + p.replace(/\D/g, "");
  const waHref = (p) => "https://wa.me/9" + p.replace(/\D/g, "");

  // ---- Detail window ----
  const dialog = document.getElementById("event-dialog");
  const dialogBody = dialog.querySelector(".event-dialog-content");
  let current = null;

  function fillDialog(e) {
    const today = todayStr();
    const loc = lang === "tr" ? "tr-TR" : "en-GB";
    const fmt = new Intl.DateTimeFormat(loc, { day: "numeric", month: "long", year: "numeric", weekday: "long" });
    const expired = e.date < today;
    const closed = !expired && e.deadline < today;
    const catKey = CAT_KEY[e.category];
    const contacts = e.contacts || [{ name: e.contact, phone: e.phone }];
    const paragraphs = e.details
      ? (e.details[lang] && e.details[lang].length ? e.details[lang] : e.details.tr)
      : [L(e.info)];

    dialogBody.innerHTML = `
      <div class="event-media event-dialog-media">
        <img alt="">
        <span class="event-access"></span>
        ${expired ? `<span class="event-expired"></span>` : ""}
      </div>
      <div class="event-dialog-body">
        <p class="event-date"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" stroke-width="2"/></svg><time></time></p>
        <h2 id="event-dialog-title"></h2>
        <dl class="event-meta event-dialog-meta">
          <dt>${t("events.category")}</dt><dd class="m-cat"></dd>
          <dt>${t("peaks.difficulty")}</dt><dd><span class="diff diff-${e.difficulty}"></span></dd>
          <dt>${t("events.participants")}</dt><dd class="m-count"></dd>
          <dt>${t("events.deadline")}</dt><dd class="m-deadline"></dd>
        </dl>
        <div class="event-dialog-text"></div>
        <h3>${t("events.contacts")}</h3>
        <ul class="event-contacts"></ul>
        ${e.whatsapp ? `<p class="event-wa-note">${t("events.whatsappNote")}</p>` : ""}
      </div>`;

    const img = dialogBody.querySelector("img");
    img.src = e.image;
    img.alt = L(e.title);
    const access = dialogBody.querySelector(".event-access");
    access.textContent = t(e.access === "members" ? "events.members" : "events.public");
    access.classList.add(e.access === "members" ? "is-members" : "is-public");
    if (expired) dialogBody.querySelector(".event-expired").textContent = t("events.expired");

    const time = dialogBody.querySelector("time");
    time.dateTime = e.date;
    time.textContent = fmt.format(toDate(e.date));
    dialogBody.querySelector("h2").textContent = L(e.title);
    dialogBody.querySelector(".m-cat").textContent = t(catKey);
    dialogBody.querySelector(".diff").textContent = t("events.diff." + e.difficulty);
    dialogBody.querySelector(".m-count").textContent = countText(e, expired);
    const regBox = document.createElement("p");
    regBox.className = "event-dialog-register";
    if (canRegister(e, today)) regBox.appendChild(registerLink(e));
    else { const tag = regClosedTag(e, today); if (tag) regBox.appendChild(tag); }
    if (regBox.firstChild) dialogBody.querySelector(".event-dialog-meta").after(regBox);

    const dl = dialogBody.querySelector(".m-deadline");
    let deadlineText = fmt.format(toDate(e.deadline)) + (e.deadlineNote ? " " + L(e.deadlineNote) : "");
    if (expired || closed) {
      deadlineText += ` (${t("events.closed")})`;
      dl.classList.add("is-closed");
    }
    dl.textContent = deadlineText;

    const text = dialogBody.querySelector(".event-dialog-text");
    if (e.lead) {
      const p = document.createElement("p");
      p.className = "event-lead";
      p.textContent = L(e.lead);
      text.appendChild(p);
    }
    paragraphs.forEach((s) => {
      const p = document.createElement("p");
      p.textContent = s;
      text.appendChild(p);
    });

    const ul = dialogBody.querySelector(".event-contacts");
    contacts.forEach((c) => {
      const li = document.createElement("li");
      li.innerHTML = `<span class="c-name"></span>
        <a class="c-tel"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z" fill="currentColor"/></svg><span></span></a>
        ${e.whatsapp ? `<a class="c-wa" target="_blank" rel="noopener">WhatsApp</a>` : ""}`;
      li.querySelector(".c-name").textContent = c.name;
      const tel = li.querySelector(".c-tel");
      tel.href = telHref(c.phone);
      tel.querySelector("span").textContent = c.phone;
      const wa = li.querySelector(".c-wa");
      if (wa) {
        wa.href = waHref(c.phone);
        wa.setAttribute("aria-label", `WhatsApp: ${c.name}`);
      }
      ul.appendChild(li);
    });
  }

  function openDialog(e) {
    current = e;
    fillDialog(e);
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  dialog.querySelector(".event-dialog-close").addEventListener("click", () => dialog.close());
  // Click on the dark backdrop closes the window
  dialog.addEventListener("click", (ev) => { if (ev.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => { current = null; });

  function render() {
    const filter = location.hash.slice(1);
    const known = Object.keys(CAT_KEY).concat("training");
    const cat = known.includes(filter) ? filter : "";

    document.querySelectorAll(".event-filters a").forEach((a) => {
      const key = a.hash === "#tumu" ? "" : a.hash.slice(1);
      a.setAttribute("aria-current", String(key === cat));
    });

    const { upcoming, past, today } = sorted();
    list.innerHTML = "";
    const match = (e) => !cat || (cat === "training" ? e.category.startsWith("tr-") : e.category === cat);
    const shown = [...upcoming, ...past].filter(match);
    shown.forEach((e) => list.appendChild(card(e, today)));
    document.getElementById("event-empty").hidden = shown.length > 0;
  }

  document.addEventListener("langchange", (ev) => {
    t = ev.detail.t;
    lang = ev.detail.lang;
    render();
    if (current && dialog.open) fillDialog(current);
  });
  window.addEventListener("hashchange", render);
})();
