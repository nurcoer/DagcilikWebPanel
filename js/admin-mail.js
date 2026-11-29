// Admin panel → E-posta Ayarları: view / edit / delete the SMTP account (data/mail.json, password
// encrypted on the server and never sent to the browser) and send a test e-mail.
(function () {
  const $ = (id) => document.getElementById(id);
  const { call, status } = window.Admin || {};
  if (!call) return;

  const form = $("ms-form");
  let view = null;
  const json = (body) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  async function load() {
    const r = await fetch("/api/mail-settings");
    if (r.status === 401) return;
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 404 ? "Sunucu bu işlemi tanımıyor: sunucuyu yeniden başlatın (pencerede Ctrl+C, sonra baslat.cmd)." : body.error || "Ayarlar alınamadı");
    view = body;
    render();
  }

  document.addEventListener("adminsection", (ev) => {
    if (ev.detail.section !== "mail") return;
    status($("ms-status"), "");
    status($("ms-form-status"), "");
    status($("ms-test-status"), "");
    load().catch((err) => status($("ms-status"), err.message, "error"));
  });

  function render() {
    const v = view;
    // current state
    const box = $("ms-state");
    box.className = "m-mailbox " + (v.configured ? "is-ok" : "is-warn");
    box.innerHTML = '<p class="m-mail-line"></p><p class="m-mail-help"></p>';
    const line = box.querySelector(".m-mail-line"), help = box.querySelector(".m-mail-help");
    if (v.configured) {
      line.textContent = `E-posta gönderimi açık: ${v.effective.user} hesabı (${v.effective.host}:${v.effective.port}), gönderen: ${v.effective.fromName} <${v.effective.from}>.`;
      help.textContent = v.contactTo
        ? `İletişim formu mesajları ${v.contactTo} adresine gönderilir (İletişim Bilgileri'ndeki "E-posta" kaydı).`
        : "İletişim formu mesajlarının gideceği adres yok: İletişim Bilgileri'ne türü \"E-posta\" olan bir kayıt ekleyin.";
    } else {
      line.textContent = "E-posta gönderimi kapalı: posta sunucusu ayarı yapılmamış.";
      help.textContent = "İletişim formu mesajları panelde saklanır ama e-postayla gönderilmez. Aşağıdan ayarları girin.";
    }
    // two-step login: on only when the settings are confirmed by a successful test e-mail
    const vb = $("ms-verify");
    vb.className = "m-mailbox " + (v.verified ? "is-ok" : "is-warn");
    vb.innerHTML = '<p class="m-mail-line"></p><p class="m-mail-help"></p>';
    const vl = vb.querySelector(".m-mail-line"), vh = vb.querySelector(".m-mail-help");
    if (v.verified) {
      vl.textContent = "✓ E-posta ayarları onaylı: girişte e-posta doğrulama kodu zorunlu.";
      vh.textContent = `Onay tarihi: ${new Date(v.verifiedAt).toLocaleString("tr-TR")}. Yöneticiler kullanıcı adı ve şifreden sonra e-postalarına gelen 6 haneli kodu girmeden panele giremez.` +
        (v.noEmail.length ? ` ⚠ E-posta adresi olmayan hesaplar giriş yapamaz: ${v.noEmail.join(", ")}.` : "");
    } else {
      vl.textContent = v.configured
        ? "E-posta ayarları henüz onaylanmadı: giriş şu an yalnızca kullanıcı adı ve şifreyle yapılıyor."
        : "E-posta ayarı yok: giriş yalnızca kullanıcı adı ve şifreyle yapılıyor.";
      vh.textContent = (v.configured
        ? "Aşağıdan bir deneme e-postası başarıyla gönderilince ayarlar onaylanır ve girişte e-posta doğrulama kodu zorunlu olur. Ayarları değiştirirseniz onay sıfırlanır."
        : "Ayarları girip deneme e-postası başarıyla gönderilince girişte e-posta doğrulama kodu zorunlu olur.") +
        (v.noEmail.length ? ` Önce şu hesaplara Yöneticiler bölümünden e-posta ekleyin, yoksa onaydan sonra giriş yapamazlar: ${v.noEmail.join(", ")}.` : "");
    }

    const env = $("ms-env");
    env.hidden = !v.env.length;
    env.textContent = v.env.length ? `Not: sunucu ${v.env.join(", ")} ortam değişkenleriyle başlatılmış; bu değerler aşağıdaki kayıtlı ayarların yerine geçer.` : "";

    // form
    form.host.value = v.host;
    form.port.value = v.port || "";
    form.secure.value = v.secure;
    form.user.value = v.user;
    form.from.value = v.from;
    form.fromName.value = v.fromName || "Manisa Dağcılık";
    form.pass.value = "";
    form.pass.placeholder = v.hasPass ? "•••••••• (değiştirmeyecekseniz boş bırakın)" : "Uygulama şifresi";
    $("ms-pass-label").textContent = v.hasPass ? "Şifre (kayıtlı)" : "Şifre *";
    $("ms-delete").hidden = !v.saved;
    $("ms-test-btn").disabled = !v.configured;
  }

  // port follows the chosen security if the port is empty or a default one
  form.secure.addEventListener("change", () => {
    if (!form.port.value || ["465", "587"].includes(form.port.value)) {
      if (form.secure.value === "tls") form.port.value = 465;
      if (form.secure.value === "starttls") form.port.value = 587;
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const st = $("ms-form-status");
    form.querySelectorAll(".invalid").forEach((x) => x.classList.remove("invalid"));
    const bad = (el, msg) => { el.classList.add("invalid"); el.focus(); status(st, msg, "error"); };
    if (!/^[A-Za-z0-9.-]+$/.test(form.host.value.trim())) return bad(form.host, "SMTP sunucusu geçersiz (örn. smtp.gmail.com).");
    const port = Number(form.port.value);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return bad(form.port, "Port 1–65535 arasında olmalı (genelde 465 veya 587).");
    if (!form.user.value.trim()) return bad(form.user, "Kullanıcı adı gerekli.");
    if (!form.pass.value && !(view && view.hasPass)) return bad(form.pass, "Şifre gerekli.");
    if (form.from.value.trim() && !form.from.checkValidity()) return bad(form.from, "Gönderen adresi geçerli bir e-posta olmalı.");
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    status(st, "Kaydediliyor…");
    try {
      view = await call("/api/mail-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ host: form.host.value.trim(), port, secure: form.secure.value, user: form.user.value.trim(), pass: form.pass.value, from: form.from.value.trim(), fromName: form.fromName.value.trim() })
      });
      render();
      status(st, "Ayarlar kaydedildi. Onaylamak için deneme e-postası gönderin; başarılı olursa girişte e-posta doğrulama kodu zorunlu olur.", "success");
    } catch (err) {
      status(st, err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  $("ms-delete").addEventListener("click", async () => {
    if (!confirm("E-posta ayarları silinsin mi? İletişim formu e-postaları gönderilmez ve girişte e-posta doğrulama kodu istenmez (yalnızca kullanıcı adı + şifre).")) return;
    try {
      view = await call("/api/mail-settings/delete", json({}));
      render();
      status($("ms-form-status"), "E-posta ayarları silindi.", "success");
    } catch (err) {
      status($("ms-form-status"), err.message, "error");
    }
  });

  $("ms-test-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const st = $("ms-test-status");
    const to = e.target.to.value.trim();
    if (to && !e.target.to.checkValidity()) return status(st, "Alıcı adresi geçersiz.", "error");
    const btn = $("ms-test-btn");
    btn.disabled = true;
    status(st, "Gönderiliyor…");
    try {
      const wasVerified = view && view.verified;
      const res = await call("/api/mail-settings/test", json({ to }));
      if (res.view) { view = res.view; render(); }
      status(st, `Deneme e-postası ${res.to} adresine gönderildi. Gelen kutusunu (ve spam klasörünü) kontrol edin.` +
        (!wasVerified ? " Ayarlar onaylandı: bundan sonra girişte e-posta doğrulama kodu zorunlu." : ""), "success");
    } catch (err) {
      status(st, err.message, "error");
    } finally {
      btn.disabled = !(view && view.configured);
    }
  });
})();
