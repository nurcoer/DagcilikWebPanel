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
    document.title = t("brand");
    document.getElementById("form-status").textContent = "";
    renderPeaks();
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
  links.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", () => {
      links.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
    })
  );

  // Contact form (front-end only; connect to a backend or form service to actually send)
  const form = document.getElementById("contact-form");
  const status = document.getElementById("form-status");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!form.checkValidity()) {
      status.textContent = t("contact.invalid");
      status.className = "form-status error";
      return;
    }
    status.textContent = t("contact.success");
    status.className = "form-status success";
    form.reset();
  });

  document.getElementById("year").textContent = new Date().getFullYear();
  applyLang(currentLang);
})();
