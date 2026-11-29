// Registration form for one activity (kayit.html?e=<activity id>). The form's fields follow the
// activity's settings (form: { open, tc, license, stops }) entered in the admin panel; server.js
// checks everything again, saves the registration and lowers the remaining places.
(function () {
  const $ = (id) => document.getElementById(id);
  const eventId = new URLSearchParams(location.search).get("e") || "";
  const ev = (typeof events !== "undefined" ? events : []).find((e) => e.id === eventId);
  const form = $("reg-form");

  let t = (k) => k;
  let lang = "tr";
  let done = null;     // { name } after a successful registration
  let blocked = "";    // i18n key when registration is not possible
  const L = (o) => (o && (o[lang] || o.tr)) || "";
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
  const cfg = ev ? { open: true, tc: "off", license: "optional", stops: [], ...(ev.form || {}) } : null;
  const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const total = (e) => (e.participants || 0) + (e.registered || 0);
  const left = (e) => (e.capacity ? Math.max(0, e.capacity - total(e)) : Infinity);
  const fmtDate = (s) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Intl.DateTimeFormat(lang === "tr" ? "tr-TR" : "en-GB", { day: "numeric", month: "long", year: "numeric", weekday: "long" }).format(new Date(y, m - 1, d));
  };

  function check() {
    if (!ev) return "reg.errNotFound";
    const today = todayStr();
    if (!cfg.open) return "reg.errClosed";
    if (ev.date < today || ev.deadline < today) return "reg.errDeadline";
    if (left(ev) <= 0) return "reg.errFull";
    return "";
  }
  blocked = check();

  // T.C. kimlik no checksum (same rule as server.js)
  function tcValid(tc) {
    if (!/^[1-9]\d{10}$/.test(tc)) return false;
    const d = [...tc].map(Number);
    const odd = d[0] + d[2] + d[4] + d[6] + d[8], even = d[1] + d[3] + d[5] + d[7];
    if ((((odd * 7 - even) % 10) + 10) % 10 !== d[9]) return false;
    return d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10];
  }

  // Live check while typing: digits only; the error shows once 11 digits are in (or on leaving the field)
  const tcInput = form.elements.tc;
  const tcErr = $("tc-err");
  function tcLive(final) {
    const val = tcInput.value;
    const bad = val.length > 0 && (val.length === 11 || final) && !tcValid(val);
    tcInput.classList.toggle("invalid", bad);
    tcInput.setAttribute("aria-invalid", bad ? "true" : "false");
    tcErr.hidden = !bad;
  }
  tcInput.addEventListener("input", () => {
    const digits = tcInput.value.replace(/\D/g, "").slice(0, 11);
    if (digits !== tcInput.value) tcInput.value = digits;
    tcLive(false);
  });
  tcInput.addEventListener("blur", () => tcLive(true));

  function message(titleKey, text) {
    $("reg-main").hidden = true;
    $("reg-message").hidden = false;
    $("r-msg-title").textContent = titleKey ? t(titleKey) : "";
    $("r-msg").textContent = text;
  }

  function render() {
    $("r-title").textContent = ev ? L(ev.title) : t("reg.errNotFound");
    $("r-sub").textContent = ev ? fmtDate(ev.date) : "";
    if (ev) document.title = `${t("reg.pageTitle")} · ${L(ev.title)}`;
    // cancelling one's own registration: until the activity day
    $("reg-cancel").hidden = !ev || ev.date < todayStr() || location.protocol === "file:";
    if (done) return message("reg.successTitle", fill(t("reg.success"), { name: done.name, title: L(ev.title) }));
    if (blocked) return message("", t(blocked));
    $("reg-main").hidden = false;

    $("r-members").hidden = ev.access !== "members";
    // optional fields: shown or not, required or optional
    [["f-tc", cfg.tc], ["f-license", cfg.license]].forEach(([id, mode]) => {
      const box = $(id);
      box.hidden = mode === "off";
      box.querySelector(".req").hidden = mode !== "required";
      box.querySelector(".opt").textContent = mode === "optional" ? ` (${t("reg.optional")})` : "";
      box.querySelector("input").required = mode === "required";
    });
    // stops (keep the current choice when the language changes)
    const box = $("r-stops");
    const chosen = form.querySelector("input[name=stop]:checked");
    box.innerHTML = "";
    cfg.stops.forEach((s, i) => {
      const lab = document.createElement("label");
      lab.className = "reg-stop";
      lab.innerHTML = `<input type="radio" name="stop" required><span class="reg-stop-name"></span><span class="reg-stop-time"></span>`;
      const input = lab.querySelector("input");
      input.value = s.name;
      if (chosen ? chosen.value === s.name : cfg.stops.length === 1 && i === 0) input.checked = true;
      lab.querySelector(".reg-stop-name").textContent = s.name;
      lab.querySelector(".reg-stop-time").textContent = s.time || "";
      box.appendChild(lab);
    });
    $("f-stop").hidden = cfg.stops.length === 0;
    // KVKK consent text with a link to the privacy notice
    const parts = fill(t("reg.consent"), { tc: cfg.tc !== "off" ? t("reg.consentTc") : "" }).split("{kvkk}");
    const c = $("r-consent");
    c.textContent = parts[0];
    const a = document.createElement("a");
    a.href = "icerik.html?b=kvkk";
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = t("reg.kvkk");
    c.appendChild(a);
    c.appendChild(document.createTextNode(parts[1] || ""));
    // summary next to the form
    const sum = $("r-summary");
    sum.innerHTML = `<img alt=""><dl class="event-meta">
      <dt>${t("reg.date")}</dt><dd class="s-date"></dd>
      <dt>${t("reg.deadline")}</dt><dd class="s-deadline"></dd>
      <dt>${t("peaks.difficulty")}</dt><dd><span class="diff diff-${ev.difficulty}"></span></dd>
      <dt>${t("reg.places")}</dt><dd class="s-left"></dd></dl><a class="back-link" href="faaliyetler.html"></a>`;
    sum.querySelector("img").src = ev.image;
    sum.querySelector(".s-date").textContent = fmtDate(ev.date);
    sum.querySelector(".s-deadline").textContent = fmtDate(ev.deadline) + (ev.deadlineNote ? " " + L(ev.deadlineNote) : "");
    sum.querySelector(".diff").textContent = t("events.diff." + ev.difficulty);
    sum.querySelector(".s-left").textContent = ev.capacity ? `${left(ev)} / ${ev.capacity}` : t("reg.unlimited");
    sum.querySelector(".back-link").textContent = t("reg.back");
  }

  // ---- Cancel own registration (phone + e-mail must match the same registration) ----
  const cancelForm = $("cancel-form");
  const cancelStatus = (msg, kind) => { $("cancel-status").textContent = msg; $("cancel-status").className = "form-status" + (kind ? " " + kind : ""); };
  cancelForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const phone = cancelForm.phone.value.trim(), email = cancelForm.email.value.trim();
    cancelForm.querySelectorAll(".invalid").forEach((x) => x.classList.remove("invalid"));
    if (phone.replace(/\D/g, "").length < 10) { cancelForm.phone.classList.add("invalid"); return cancelStatus(t("reg.errPhone"), "error"); }
    if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) { cancelForm.email.classList.add("invalid"); return cancelStatus(t("reg.errEmail"), "error"); }
    if (!confirm(t("reg.cancelConfirm"))) return;
    const btn = cancelForm.querySelector("button");
    btn.disabled = true;
    cancelStatus(t("reg.sending"));
    try {
      const r = await fetch("/api/register/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: eventId, phone, email })
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) {
        const key = { notfound: "reg.cancelNotFound", past: "reg.cancelPast", fields: "reg.errFields" }[body.error];
        throw new Error(key ? t(key) : r.status === 429 ? body.error : t("reg.errServer"));
      }
      cancelForm.reset();
      cancelStatus(fill(t("reg.cancelDone"), { name: body.name }), "success");
      // the place is free again: update the remaining places on this page
      if (ev && ev.registered) ev.registered -= 1;
      if (done) done = null;
      blocked = check();
      render();
    } catch (err) {
      cancelStatus(err.message === "Failed to fetch" ? t("reg.errServer") : err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  document.addEventListener("langchange", (e) => {
    t = e.detail.t;
    lang = e.detail.lang;
    render();
  });

  const status = (msg, kind) => { $("r-status").textContent = msg; $("r-status").className = "form-status" + (kind ? " " + kind : ""); };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    form.querySelectorAll(".invalid").forEach((x) => x.classList.remove("invalid"));
    const v = (n) => (form.elements[n] ? form.elements[n].value.trim() : "");
    const errors = [];
    const bad = (el, key) => { if (el) el.classList.add("invalid"); errors.push(t(key)); };
    if (v("name").split(/\s+/).filter(Boolean).length < 2) bad(form.elements.name, "reg.errName");
    if (v("phone").replace(/\D/g, "").length < 10 || !/^[0-9 ()+\-]+$/.test(v("phone"))) bad(form.elements.phone, "reg.errPhone");
    if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(v("email"))) bad(form.elements.email, "reg.errEmail");
    const tc = v("tc").replace(/\s/g, "");
    if (cfg.tc !== "off" && (tc ? !tcValid(tc) : cfg.tc === "required")) bad(form.elements.tc, "reg.errTc");
    if (cfg.license === "required" && !v("license")) bad(form.elements.license, "reg.errLicense");
    const stop = form.querySelector("input[name=stop]:checked");
    if (cfg.stops.length && !stop) bad($("f-stop"), "reg.errStop");
    if (!form.elements.consent.checked) bad($("f-consent"), "reg.errConsent");
    if (errors.length) {
      const first = form.querySelector(".invalid");
      (first.matches("input") ? first : first.querySelector("input") || first).focus();
      return status(errors.join(" "), "error");
    }
    if (location.protocol === "file:") return status(t("reg.errServer"), "error");

    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    status(t("reg.sending"));
    try {
      const r = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: ev.id, name: v("name"), phone: v("phone"), email: v("email"),
          tc: cfg.tc !== "off" ? tc : undefined, license: cfg.license !== "off" ? v("license") : undefined,
          stop: stop ? stop.value : undefined, consent: true
        })
      });
      const body = await r.json().catch(() => ({}));
      if (r.ok) {
        done = { name: v("name") };
        if (typeof body.remaining === "number") ev.registered = (ev.registered || 0) + 1;
        render();
        window.scrollTo(0, 0);
        return;
      }
      const map = { closed: "reg.errClosed", deadline: "reg.errDeadline", full: "reg.errFull", duplicate: "reg.errDuplicate" };
      if (map[body.error] && body.error !== "duplicate") { blocked = map[body.error]; return render(); }
      status(map[body.error] ? t(map[body.error]) : body.error || t("reg.errServer"), "error");
    } catch {
      status(t("reg.errServer"), "error");
    } finally {
      btn.disabled = false;
    }
  });
})();
