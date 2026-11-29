// Admin panel → Mesajlar: messages from the home page contact form, the e-mail status of each,
// and the mail setup (recipient = first "E-posta" under İletişim Bilgileri, SMTP via server.js).
(function () {
  const $ = (id) => document.getElementById(id);
  const { call, status } = window.Admin || {};
  if (!call) return;

  let messages = [];
  let mail = null;
  const fmtTime = (iso) => new Date(iso).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

  // Red counter next to "Mesajlar" in the sidebar: unread messages
  function alertBadge() {
    const n = messages.filter((m) => !m.read).length;
    const link = document.querySelector('.side-link[data-s="messages"]');
    if (!link) return;
    let b = link.querySelector(".side-alert");
    if (!b) { b = document.createElement("span"); b.className = "side-alert"; link.appendChild(b); }
    b.textContent = n || "";
    b.title = n ? `${n} okunmamış mesaj` : "";
    document.dispatchEvent(new CustomEvent("admincount", { detail: { section: "messages", count: messages.length } }));
  }

  async function load() {
    const r = await fetch("/api/messages");
    if (r.status === 401) return;
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 404 ? "Sunucu bu işlemi tanımıyor: sunucuyu yeniden başlatın (pencerede Ctrl+C, sonra baslat.cmd)." : body.error || "Mesajlar alınamadı");
    messages = body.messages || [];
    mail = body.mail || null;
    alertBadge();
  }
  if (location.protocol !== "file:") setTimeout(() => load().catch(() => {}), 0);

  document.addEventListener("adminsection", async (ev) => {
    if (ev.detail.section !== "messages") return;
    render();
    try {
      await load();
      render();
      if (messages.some((m) => !m.read)) { // opening the inbox marks everything as read
        const res = await call("/api/messages/read", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
        messages = res.messages;
        alertBadge();
        setTimeout(render, 4000); // keep the "new" highlight visible for a moment
      }
    } catch (err) {
      status($("m-status"), err.message, "error");
    }
  });

  function renderMailbox() {
    const box = $("m-mailbox");
    if (!mail) { box.innerHTML = ""; return; }
    const ok = mail.configured && mail.to;
    box.className = "m-mailbox " + (ok ? "is-ok" : "is-warn");
    box.innerHTML = `<p class="m-mail-line"></p><p class="m-mail-help"></p>${ok ? '<button type="button" class="admin-secondary" id="m-test">Deneme e-postası gönder</button>' : ""}`;
    const line = box.querySelector(".m-mail-line");
    const help = box.querySelector(".m-mail-help");
    if (ok) {
      line.textContent = `E-posta açık: mesajlar ${mail.to} adresine gönderiliyor (gönderen: ${mail.from}).`;
      help.textContent = "Alıcı adresini değiştirmek için İletişim Bilgileri'ndeki \"E-posta\" kaydını düzenleyin.";
      box.querySelector("#m-test").addEventListener("click", testMail);
    } else if (!mail.to) {
      line.textContent = "E-posta gönderilmiyor: İletişim Bilgileri'nde \"E-posta\" türünde bir kayıt yok.";
      help.innerHTML = 'Mesajlar yine de burada saklanır. <a href="#contact">İletişim Bilgileri</a>\'ne türü "E-posta" olan bir kayıt ekleyin.';
    } else {
      line.textContent = `E-posta gönderilmiyor: posta sunucusu (SMTP) ayarı yapılmamış. Alıcı adres hazır: ${mail.to}.`;
      help.textContent = "Mesajlar yine de burada saklanır. Ayar için sunucuda bir kez çalıştırın: node server.js --set-mail smtp.gmail.com 465 kulup@gmail.com UYGULAMA_SIFRESI — ardından sunucuyu yeniden başlatmanız gerekmez.";
    }
  }

  async function testMail() {
    const btn = $("m-test");
    btn.disabled = true;
    status($("m-status"), "Deneme e-postası gönderiliyor…");
    try {
      const res = await call("/api/messages/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      status($("m-status"), `Deneme e-postası ${res.to} adresine gönderildi. Gelen kutusunu (ve spam klasörünü) kontrol edin.`, "success");
    } catch (err) {
      status($("m-status"), err.message, "error");
    } finally {
      btn.disabled = false;
    }
  }

  function render() {
    renderMailbox();
    const ul = $("m-list");
    ul.innerHTML = "";
    messages.slice().sort((a, b) => b.at.localeCompare(a.at)).forEach((m) => {
      const li = document.createElement("li");
      li.className = "m-item" + (m.read ? "" : " is-new");
      li.innerHTML = `
        <div class="m-head">
          <div><strong class="m-name"></strong> <a class="m-email"></a></div>
          <span class="m-time"></span>
        </div>
        <p class="m-text"></p>
        <div class="m-foot">
          <span class="st m-mail"></span>
          <span class="m-actions">
            <a class="admin-secondary m-reply">Yanıtla</a>
            <button type="button" class="admin-secondary danger m-del">Sil</button>
          </span>
        </div>`;
      li.querySelector(".m-name").textContent = m.name;
      const a = li.querySelector(".m-email");
      a.textContent = m.email;
      a.href = "mailto:" + m.email;
      li.querySelector(".m-time").textContent = fmtTime(m.at);
      li.querySelector(".m-text").textContent = m.message;
      const st = li.querySelector(".m-mail");
      if (m.mailedTo) { st.textContent = `E-posta gönderildi → ${m.mailedTo}`; st.classList.add("st-open"); }
      else { st.textContent = m.mail || "E-posta gönderilmedi"; st.classList.add("st-closed"); }
      li.querySelector(".m-reply").href = `mailto:${m.email}?subject=${encodeURIComponent("Re: Web sitesi mesajınız")}&body=${encodeURIComponent(`\n\n---\n${m.name} yazdı (${fmtTime(m.at)}):\n${m.message}`)}`;
      li.querySelector(".m-del").addEventListener("click", () => remove(m.id));
      ul.appendChild(li);
    });
    $("m-empty").hidden = messages.length > 0;
  }

  async function remove(id) {
    if (!confirm("Bu mesaj silinsin mi?")) return;
    try {
      const res = await call("/api/messages/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: [id] }) });
      messages = res.messages;
      alertBadge();
      render();
      status($("m-status"), "Mesaj silindi.", "success");
    } catch (err) {
      status($("m-status"), err.message, "error");
    }
  }
})();
