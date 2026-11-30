// Admin login (login.html): password step, then the e-mailed code when e-mail verification is on.
(function () {
  const form = document.getElementById("login-form");
  const status = document.getElementById("login-status");
  const fail = (msg) => { status.textContent = msg; status.className = "form-status error"; };

  if (location.protocol === "file:") {
    fail("Giriş için sunucuyu başlatın: node server.js — ardından http://127.0.0.1:8080/login.html adresini açın.");
    form.querySelector("button").disabled = true;
    return;
  }
  // Already logged in → straight to the panel
  fetch("/api/me").then((r) => { if (r.ok) location.replace("admin.html"); }).catch(() => {});

  // Second step: the code e-mailed to the admin (5 wrong tries → back to the home page)
  const codeForm = document.getElementById("code-form");
  const codeStatus = document.getElementById("code-status");
  let challenge = "";
  function showCode(d) {
    challenge = d.challenge;
    form.hidden = true;
    codeForm.hidden = false;
    document.getElementById("code-info").textContent = `${d.to} adresine 6 haneli bir doğrulama kodu gönderdik. Kod 10 dakika geçerlidir; gelmediyse spam klasörüne bakın.`;
    codeForm.code.focus();
  }
  codeForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = (m) => { codeStatus.textContent = m; codeStatus.className = "form-status error"; };
    const code = codeForm.code.value.replace(/\s/g, "");
    if (!/^\d{6}$/.test(code)) return err("6 haneli kodu yazın.");
    const btn = codeForm.querySelector("button");
    btn.disabled = true;
    try {
      const r = await fetch("/api/login/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challenge, code })
      });
      const data = await r.json().catch(() => ({}));
      if (data.redirect) {
        alert(data.error);
        location.replace(data.redirect);
        return;
      }
      if (data.restart) { alert(data.error); location.replace("login.html"); return; }
      if (!r.ok) throw new Error(data.error || "Doğrulama başarısız.");
      location.replace("admin.html");
    } catch (e2) {
      err(e2.message === "Failed to fetch" ? "Sunucuya ulaşılamadı." : e2.message);
      codeForm.code.value = "";
      codeForm.code.focus();
      btn.disabled = false;
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!form.checkValidity()) return fail("Kullanıcı adı ve şifre gerekli.");
    const btn = form.querySelector("button");
    btn.disabled = true;
    status.textContent = "";
    try {
      const r = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user: form.user.value.trim(), password: form.password.value })
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || "Giriş başarısız.");
      // first start (admin/admin): only adding the first admin is possible
      if (data.setup) { location.replace("admin.html#admins"); return; }
      if (data.code) { showCode(data); return; }
      location.replace("admin.html");
    } catch (err) {
      fail(err.message === "Failed to fetch" ? "Sunucuya ulaşılamadı." : err.message);
      form.password.value = "";
      btn.disabled = false;
    }
  });
})();
