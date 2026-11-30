// Admin panel → Yöneticiler: list the admin accounts, add one, set an admin's e-mail (where the
// 6-digit login code is sent), change your own password, reset another admin's password,
// delete another admin (not yourself, not the last one).
(function () {
  const $ = (id) => document.getElementById(id);
  const { call, status } = window.Admin || {};
  if (!call) return;

  let admins = [];
  let me = "";
  let mode = null; // { kind: "add" | "password" | "email", user? }
  const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
  const fmtTime = (iso) => (iso ? new Date(iso).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
  const isMe = (u) => u.toLowerCase() === me.toLowerCase();
  const post = (url, body) => call(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const badge = () => document.dispatchEvent(new CustomEvent("admincount", { detail: { section: "admins", count: admins.length } }));

  function apply(body) {
    if (body.setupDone) { // first admin added: admin/admin is gone, sign in with the new account
      alert("Yönetici hesabınız oluşturuldu. Varsayılan admin / admin hesabı silindi. Şimdi yeni kullanıcı adınız ve şifrenizle giriş yapın.");
      location.replace("login.html");
      return;
    }
    admins = body.admins || [];
    me = body.me || me;
    const mine = admins.find((u) => isMe(u.user));
    if (mine && $("no-email-warn")) $("no-email-warn").hidden = !!mine.email;
    badge();
    render();
  }
  async function load() {
    const r = await fetch("/api/admins");
    if (r.status === 401) return;
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 404 ? "Sunucu bu işlemi tanımıyor: sunucuyu yeniden başlatın (pencerede Ctrl+C, sonra baslat.cmd)." : body.error || "Yöneticiler alınamadı");
    apply(body);
  }
  if (location.protocol !== "file:") setTimeout(() => load().catch(() => {}), 0);

  document.addEventListener("adminsection", (ev) => {
    if (ev.detail.section !== "admins") return;
    status($("u-status"), "");
    load().catch((err) => status($("u-status"), err.message, "error"));
  });

  function button(text, cls, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "admin-secondary" + (cls ? " " + cls : "");
    b.textContent = text;
    b.addEventListener("click", onClick);
    return b;
  }

  function render() {
    const missing = admins.filter((u) => !u.email);
    const warn = $("u-warn");
    warn.hidden = !missing.length;
    warn.textContent = missing.length
      ? `Uyarı: ${missing.map((u) => u.user).join(", ")} hesabında e-posta adresi yok. E-posta doğrulaması açıkken (E-posta Ayarları onaylıyken) bu hesaplar giriş yapamaz. "E-posta" düğmesiyle adres ekleyin.`
      : "";
    const tbody = $("u-rows");
    tbody.innerHTML = "";
    admins.slice().sort((a, b) => a.user.localeCompare(b.user, "tr")).forEach((u) => {
      const tr = document.createElement("tr");
      tr.innerHTML = "<td><strong></strong></td><td></td><td class=\"nowrap\"></td><td></td><td class=\"t-actions u-actions\"></td>";
      const td = tr.children;
      td[0].firstElementChild.textContent = u.user;
      if (isMe(u.user)) {
        const s = document.createElement("small");
        s.className = "r-src";
        s.textContent = " (siz)";
        td[0].appendChild(s);
      }
      if (u.ref) { // board member: the account follows their record
        const sec = { board: "Yönetim Kurulu", audit: "Denetim Kurulu", technical: "Teknik Birim" }[u.ref.split(":")[0]] || "";
        const s = document.createElement("small");
        s.className = "u-member";
        s.textContent = `${u.name || ""} · ${sec} üyesi`;
        td[0].appendChild(s);
      }
      if (u.email) td[1].textContent = u.email;
      else {
        const w = document.createElement("span");
        w.className = "u-missing";
        w.textContent = "⚠ Yok";
        td[1].appendChild(w);
      }
      td[2].textContent = fmtTime(u.created);
      td[3].textContent = u.createdBy || "—";
      if (!u.ref) td[4].appendChild(button("E-posta", "", () => openDialog({ kind: "email", user: u.user })));
      td[4].appendChild(button(isMe(u.user) ? "Şifremi değiştir" : "Şifreyi sıfırla", "", () => openDialog({ kind: "password", user: u.user })));
      if (!isMe(u.user)) {
        const del = button("Sil", "danger", () => remove(u.user));
        del.disabled = admins.length < 2;
        td[4].appendChild(del);
      }
      tbody.appendChild(tr);
    });
  }

  async function remove(user) {
    if (!confirm(`"${user}" yönetici hesabı silinsin mi? Bu kişi panele bir daha giriş yapamaz.`)) return;
    try {
      apply(await post("/api/admins/delete", { user }));
      status($("u-status"), `"${user}" silindi.`, "success");
    } catch (err) {
      status($("u-status"), err.message, "error");
    }
  }

  // ---- Add / e-mail / password dialog ----
  const dialog = $("u-dialog");
  const form = $("u-form");
  function openDialog(m) {
    mode = m;
    form.reset();
    status($("u-form-status"), "");
    const add = m.kind === "add", email = m.kind === "email", pass = m.kind === "password";
    const own = pass && isMe(m.user);
    $("u-title").textContent = add ? "Yönetici ekle" : email ? `"${m.user}" e-posta adresi` : own ? "Şifremi değiştir" : `"${m.user}" için yeni şifre`;
    $("u-hint").textContent = add
      ? "Kullanıcı adı 3–32 karakter olmalı (harf, rakam, nokta, alt çizgi, tire). Şifre en az 8 karakter. Girişte 6 haneli kod bu e-posta adresine gönderilir."
      : email ? "Panele girişte 6 haneli kod bu adrese gönderilir. Adresin doğru olduğundan emin olun; yanlış adreste hesap giriş yapamaz."
        : own ? "Şifreniz değişince diğer cihazlardaki oturumlarınız kapanır."
          : "Bu yöneticinin açık oturumları kapanır; yeni şifreyi kendisine güvenli bir yoldan iletin.";
    $("u-user-row").hidden = !add;
    $("u-email-row").hidden = !(add || email);
    $("u-current-row").hidden = !own;
    $("u-pass-row").hidden = email;
    $("u-pass2-row").hidden = email;
    $("u-pass-label").textContent = add ? "Şifre *" : "Yeni şifre *";
    if (email) form.email.value = (admins.find((u) => u.user === m.user) || {}).email || "";
    dialog.showModal();
    (add ? form.user : email ? form.email : own ? form.current : form.password).focus();
  }
  $("u-add").addEventListener("click", () => openDialog({ kind: "add" }));
  $("u-cancel").addEventListener("click", () => dialog.close());

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const st = $("u-form-status");
    const kind = mode.kind;
    const user = kind === "add" ? form.user.value.trim() : mode.user;
    const email = form.email.value.trim();
    if (kind === "add" && !/^[A-Za-z0-9._-]{3,32}$/.test(user)) return status(st, "Kullanıcı adı 3–32 karakter olmalı; harf, rakam, nokta, alt çizgi ve tire kullanılabilir.", "error");
    if ((kind === "add" || kind === "email") && !EMAIL_RE.test(email)) return status(st, "Geçerli bir e-posta adresi yazın.", "error");
    if (kind !== "email") {
      if (kind === "password" && isMe(user) && !form.current.value) return status(st, "Mevcut şifrenizi yazın.", "error");
      if (form.password.value.length < 8) return status(st, "Şifre en az 8 karakter olmalı.", "error");
      if (form.password.value !== form.password2.value) return status(st, "Şifreler aynı değil.", "error");
    }
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const body = kind === "add" ? await post("/api/admins/add", { user, email, password: form.password.value })
        : kind === "email" ? await post("/api/admins/email", { user, email })
          : await post("/api/admins/password", { user, password: form.password.value, current: form.current.value });
      apply(body);
      dialog.close();
      status($("u-status"),
        kind === "add" ? `"${user}" yönetici olarak eklendi.`
          : kind === "email" ? `"${user}" e-posta adresi kaydedildi.`
            : isMe(user) ? "Şifreniz değiştirildi." : `"${user}" kullanıcısının şifresi sıfırlandı.`, "success");
    } catch (err) {
      status(st, err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });
})();
