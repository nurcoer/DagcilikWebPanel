// "Kayıtlarım" (kayitlarim.html): the participant enters the phone number + e-mail used when registering,
// sees every activity they registered for and cancels the ones that have not happened yet.
// server.js checks the phone + e-mail on every request; nothing is stored in the browser.
(function () {
  const $ = (id) => document.getElementById(id);
  const form = $("my-form");
  if (!form) return;

  let t = (k) => k;
  let lang = "tr";
  let who = null;      // { phone, email } of the last successful lookup
  let list = null;     // registrations from the server
  const L = (o) => (o && (o[lang] || o.tr)) || "";
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
  const okImg = (u) => typeof u === "string" && /^img\/[\w\-./]+$/.test(u) && !u.includes("..");
  const fmtDate = (s) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Intl.DateTimeFormat(lang === "tr" ? "tr-TR" : "en-GB", { day: "numeric", month: "long", year: "numeric", weekday: "long" }).format(new Date(y, m - 1, d));
  };
  const status = (msg, kind) => { $("my-status").textContent = msg; $("my-status").className = "form-status" + (kind ? " " + kind : ""); };
  const errorText = (r, body) =>
    body.error === "fields" ? t("reg.errFields") : r.status === 429 ? body.error : body.error === "past" ? t("reg.cancelPast") : t("reg.errServer");

  async function post(url, data) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(errorText(r, body)), { code: body.error });
    return body;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const phone = form.phone.value.trim(), email = form.email.value.trim();
    form.querySelectorAll(".invalid").forEach((x) => x.classList.remove("invalid"));
    if (phone.replace(/\D/g, "").length < 10) { form.phone.classList.add("invalid"); return status(t("reg.errPhone"), "error"); }
    if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) { form.email.classList.add("invalid"); return status(t("reg.errEmail"), "error"); }
    const btn = form.querySelector("button");
    btn.disabled = true;
    status(t("reg.sending"));
    try {
      const res = await post("/api/my-registrations", { phone, email });
      who = { phone, email };
      list = res.registrations;
      status("");
      render();
    } catch (err) {
      status(err.message === "Failed to fetch" ? t("reg.errServer") : err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  async function cancel(reg, btn) {
    if (!confirm(fill(t("my.confirm"), { title: L(reg.title) }))) return;
    btn.disabled = true;
    try {
      const res = await post("/api/my-registrations/cancel", { ...who, id: reg.id });
      list = res.registrations;
      render();
      status(fill(t("my.cancelled"), { title: L(reg.title) }), "success");
    } catch (err) {
      btn.disabled = false;
      status(err.message === "Failed to fetch" ? t("reg.errServer") : err.message, "error");
    }
  }

  function render() {
    if (!list) return;
    $("my-result").hidden = false;
    $("my-empty").hidden = list.length > 0;
    const ul = $("my-list");
    ul.innerHTML = "";
    list.forEach((r) => {
      const li = document.createElement("li");
      li.className = "my-item reg-card" + (r.canCancel ? "" : " is-past");
      const img = document.createElement("img");
      img.alt = "";
      img.loading = "lazy";
      if (okImg(r.image)) img.src = r.image; else img.hidden = true;
      const body = document.createElement("div");
      body.className = "my-body";
      const h = document.createElement("h3");
      h.textContent = r.title ? L(r.title) : t("my.deleted");
      const meta = document.createElement("p");
      meta.className = "my-meta";
      meta.textContent = [r.date ? fmtDate(r.date) : "", r.stop ? `${t("reg.stop")}: ${r.stop}` : ""].filter(Boolean).join(" · ");
      const st = document.createElement("span");
      st.className = "st " + (r.canCancel ? "st-open" : "st-expired");
      st.textContent = r.canCancel ? t("my.active") : t("my.past");
      body.append(h, meta, st);
      li.append(img, body);
      if (r.canCancel) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn btn-outline my-cancel";
        b.textContent = t("reg.cancelSubmit");
        b.addEventListener("click", () => cancel(r, b));
        li.appendChild(b);
      }
      ul.appendChild(li);
    });
  }

  document.addEventListener("langchange", (e) => {
    t = e.detail.t;
    lang = e.detail.lang;
    render();
  });
})();
