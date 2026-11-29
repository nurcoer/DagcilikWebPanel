(function () {
  const STORAGE_KEY = "dagcilik-lang";
  const SUPPORTED = Object.keys(translations);

  function detectLang() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (SUPPORTED.includes(saved)) return saved;
    const browser = (navigator.language || "tr").slice(0, 2).toLowerCase();
    return SUPPORTED.includes(browser) ? browser : "tr";
  }

  let currentLang = detectLang();
  const t = (key) => translations[currentLang][key] ?? translations.tr[key] ?? key;

  function renderPeaks() {
    const container = document.getElementById("peak-cards");
    if (!container) return;
    const nf = new Intl.NumberFormat(currentLang === "tr" ? "tr-TR" : "en-US");
    container.innerHTML = "";
    peaks.forEach((p) => {
      const card = document.createElement("article");
      card.className = "card";
      card.innerHTML = `
        <div class="card-elev">${nf.format(p.elevation)} m</div>
        <h3></h3>
        <p class="card-region"></p>
        <p class="card-desc"></p>
        <dl>
          <dt>${t("peaks.difficulty")}</dt><dd></dd>
          <dt>${t("peaks.season")}</dt><dd></dd>
        </dl>`;
      card.querySelector("h3").textContent = p.name[currentLang];
      card.querySelector(".card-region").textContent = p.region[currentLang];
      card.querySelector(".card-desc").textContent = p.desc[currentLang];
      const dds = card.querySelectorAll("dd");
      dds[0].textContent = p.difficulty[currentLang];
      dds[1].textContent = p.season[currentLang];
      container.appendChild(card);
    });
  }

  function applyLang(lang) {
    currentLang = lang;
    localStorage.setItem(STORAGE_KEY, lang);
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
      el.setAttribute("aria-label", t(el.dataset.i18nAria));
    });
    document.querySelectorAll(".lang-switch button").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.lang === lang));
    });
    const titleKey = document.body.dataset.titleKey;
    document.title = titleKey ? `${t(titleKey)} | ${t("brand")}` : t("brand");
    const formStatus = document.getElementById("form-status");
    if (formStatus) formStatus.textContent = "";
    renderPeaks();
    // Page scripts (e.g. js/events.js) re-render on this event
    document.dispatchEvent(new CustomEvent("langchange", { detail: { lang, t } }));
  }

  // Language buttons
  document.querySelectorAll(".lang-switch button").forEach((btn) => {
    btn.addEventListener("click", () => applyLang(btn.dataset.lang));
  });

  // Mobile menu
  const toggle = document.querySelector(".menu-toggle");
  const links = document.getElementById("nav-links");
  toggle.addEventListener("click", () => {
    const open = links.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
  });
  // Dropdown submenus: click/tap to open, one at a time; hover also opens on desktop (CSS)
  const subItems = links.querySelectorAll(".has-sub");
  function closeSubs(except) {
    subItems.forEach((li) => {
      if (li === except) return;
      li.classList.remove("open");
      li.querySelector(".sub-toggle").setAttribute("aria-expanded", "false");
    });
  }
  subItems.forEach((li) => {
    const btn = li.querySelector(".sub-toggle");
    btn.addEventListener("click", () => {
      const open = li.classList.toggle("open");
      btn.setAttribute("aria-expanded", String(open));
      closeSubs(li);
    });
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".has-sub")) closeSubs();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeSubs();
  });

  links.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", () => {
      links.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
      closeSubs();
    })
  );

  // Contact form: server.js saves the message (admin → Mesajlar) and e-mails it to the
  // address under admin → İletişim Bilgileri
  const form = document.getElementById("contact-form");
  const status = document.getElementById("form-status");
  const setStatus = (key, kind) => { status.textContent = t(key); status.className = "form-status" + (kind ? " " + kind : ""); };
  if (form) form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!form.checkValidity()) return setStatus("contact.invalid", "error");
    if (location.protocol === "file:") return setStatus("contact.error", "error");
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    setStatus("contact.sending");
    try {
      const r = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.elements.name.value, email: form.elements.email.value,
          message: form.elements.message.value, website: form.elements.website ? form.elements.website.value : ""
        })
      });
      if (!r.ok) throw new Error(String(r.status));
      setStatus("contact.success", "success");
      form.reset();
    } catch {
      setStatus("contact.error", "error");
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById("year").textContent = new Date().getFullYear();
  applyLang(currentLang);
})();
