// Admin panel → Engellenen IP'ler: IPs banned by fail2ban on the server (per jail) and the site's own
// temporary blocks (wrong logins, form / upload limits). Each ban can be lifted; "Tümünü aç" per jail.
(function () {
  const $ = (id) => document.getElementById(id);
  const { call, status } = window.Admin || {};
  if (!call) return;

  let state = { fail2ban: { available: false, jails: [] }, app: [] };
  let loaded = false;
  const fmtTime = (iso) => new Date(iso).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const post = (url, body) => call(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const total = () => state.app.length + state.fail2ban.jails.reduce((n, j) => n + j.banned.length, 0);
  const badge = () => document.dispatchEvent(new CustomEvent("admincount", { detail: { section: "bans", count: total() } }));
  const query = () => $("b-search").value.trim();
  const match = (ip) => !query() || ip.includes(query());

  async function load() {
    $("b-refresh").disabled = true;
    try {
      const r = await fetch("/api/bans");
      if (r.status === 401) return;
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(r.status === 404 ? "Sunucu bu işlemi tanımıyor: sunucuyu yeniden başlatın (pencerede Ctrl+C, sonra baslat.cmd)." : body.error || "Liste alınamadı");
      state = body;
      loaded = true;
      badge();
      render();
    } finally {
      $("b-refresh").disabled = false;
    }
  }
  if (location.protocol !== "file:") setTimeout(() => load().catch(() => {}), 0);

  document.addEventListener("adminsection", (ev) => {
    if (ev.detail.section !== "bans") return;
    status($("b-status"), loaded ? "" : "Yükleniyor…");
    load().then(() => status($("b-status"), "")).catch((err) => status($("b-status"), err.message, "error"));
  });
  $("b-refresh").addEventListener("click", () => {
    status($("b-status"), "Yenileniyor…");
    load().then(() => status($("b-status"), "Liste güncellendi.", "success")).catch((err) => status($("b-status"), err.message, "error"));
  });
  $("b-search").addEventListener("input", render);

  async function unban(items, label) {
    if (!confirm(`${label} engeli kaldırılsın mı?`)) return;
    status($("b-status"), "Engel kaldırılıyor…");
    let done = 0;
    try {
      for (const it of items) {
        state = await post("/api/bans/unban", it);
        done++;
      }
      badge();
      render();
      status($("b-status"), done === 1 ? `${items[0].ip} engeli kaldırıldı.` : `${done} IP'nin engeli kaldırıldı.`, "success");
    } catch (err) {
      render();
      status($("b-status"), (done ? `${done} engel kaldırıldı, sonra hata: ` : "") + err.message, "error");
    }
  }

  function button(text, cls, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "admin-secondary" + (cls ? " " + cls : "");
    b.textContent = text;
    b.addEventListener("click", onClick);
    return b;
  }

  function render() {
    // ---- fail2ban jails ----
    const f = state.fail2ban || { jails: [] };
    const err = $("b-f2b-error");
    err.hidden = f.available;
    err.textContent = f.available ? "" : (f.error || "fail2ban'a ulaşılamadı.");
    const box = $("b-jails");
    box.innerHTML = "";
    if (f.available && !f.jails.length) {
      const p = document.createElement("p");
      p.className = "admin-empty";
      p.textContent = "fail2ban çalışıyor ama tanımlı jail yok.";
      box.appendChild(p);
    }
    f.jails.forEach((j) => {
      const card = document.createElement("div");
      card.className = "b-jail";
      const head = document.createElement("div");
      head.className = "b-jail-head";
      const title = document.createElement("h3");
      title.textContent = j.name;
      const meta = document.createElement("small");
      meta.textContent = `Şu an engelli: ${j.currentlyBanned} · Toplam engellenen: ${j.totalBanned} · Şu anki hatalı deneme: ${j.currentlyFailed}`;
      title.appendChild(meta);
      head.appendChild(title);
      const shown = j.banned.filter(match);
      if (shown.length > 1) {
        head.appendChild(button(query() ? `Görünenlerin tümünü aç (${shown.length})` : `Tümünü aç (${shown.length})`, "danger",
          () => unban(shown.map((ip) => ({ source: "fail2ban", jail: j.name, ip })), `"${j.name}" içindeki ${shown.length} IP'nin`)));
      }
      card.appendChild(head);
      if (!shown.length) {
        const p = document.createElement("p");
        p.className = "b-none";
        p.textContent = j.banned.length ? "Aramaya uyan IP yok." : "Bu jail'de engelli IP yok.";
        card.appendChild(p);
      } else {
        const ul = document.createElement("ul");
        ul.className = "b-ip-list";
        shown.forEach((ip) => {
          const li = document.createElement("li");
          const code = document.createElement("code");
          code.textContent = ip;
          li.appendChild(code);
          li.appendChild(button("Engeli kaldır", "", () => unban([{ source: "fail2ban", jail: j.name, ip }], ip)));
          ul.appendChild(li);
        });
        card.appendChild(ul);
      }
      box.appendChild(card);
    });

    // ---- the site's own blocks ----
    const rows = $("b-app-rows");
    rows.innerHTML = "";
    const list = state.app.filter((b) => match(b.ip));
    $("b-app-empty").hidden = list.length > 0;
    $("b-app-empty").textContent = state.app.length ? "Aramaya uyan IP yok." : "Şu an sitenin engellediği IP yok.";
    list.forEach((b) => {
      const tr = document.createElement("tr");
      tr.innerHTML = "<td><code></code></td><td></td><td></td><td class=\"nowrap\"></td><td class=\"t-actions\"></td>";
      const td = tr.children;
      td[0].firstElementChild.textContent = b.ip;
      td[1].textContent = b.label;
      td[2].textContent = b.count;
      td[3].textContent = fmtTime(b.until);
      td[4].appendChild(button("Engeli kaldır", "", () => unban([{ source: "app", kind: b.kind, ip: b.ip }], b.ip)));
      rows.appendChild(tr);
    });
  }
})();
