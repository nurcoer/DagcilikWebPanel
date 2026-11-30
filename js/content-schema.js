// Content sections of the admin panel. Shared by the browser (admin.html) and server.js,
// so the form fields and the server-side validation always match.
//
// Field types:
//   text      single-language text           i18n      { tr, en } short text
//   i18nlong  { tr: [paragraphs], en: [...] } date      "YYYY-MM-DD"
//   image     path under img/                 url       http(s) link
//   email, phone, int (min/max), select (options: { value: label })
//   file      downloadable document (PDF, Word, OpenOffice, image) under dosyalar/kurumsal/
// Every item also gets an "id" (set by the server).

(function () {
  const PEOPLE = [
    { key: "name", label: "Ad Soyad", type: "text", required: true, max: 80 },
    { key: "role", label: "Görev", type: "i18n", required: true, max: 80, placeholder: { tr: "örn. Başkan", en: "e.g. President" } },
    { key: "photo", label: "Fotoğraf", type: "image" },
    { key: "phone", label: "Telefon", type: "phone" },
    { key: "email", label: "E-posta", type: "email" },
    { key: "bio", label: "Kısa özgeçmiş", type: "i18nlong" }
  ];

  const POST = [
    { key: "title", label: "Başlık", type: "i18n", required: true, max: 200 },
    { key: "date", label: "Tarih", type: "date", required: true },
    { key: "image", label: "Görsel", type: "image" },
    { key: "summary", label: "Özet", hint: "listede görünür", type: "i18n", max: 600, long: true },
    { key: "body", label: "Metin", hint: "paragrafları boş satırla ayırın", type: "i18nlong" }
  ];

  const SECTION = [
    { key: "title", label: "Bölüm başlığı", type: "i18n", required: true, max: 200 },
    { key: "body", label: "Metin", hint: "paragrafları boş satırla ayırın", type: "i18nlong", required: true }
  ];

  // Corporate documents (KVKK, bylaws, license, pre-license): text and / or a downloadable file
  const DOC_SECTION = [
    { key: "title", label: "Başlık", type: "i18n", required: true, max: 200 },
    { key: "body", label: "Metin", hint: "paragrafları boş satırla ayırın; dosya eklediyseniz boş bırakılabilir", type: "i18nlong" },
    { key: "file", label: "Dosya", hint: "PDF, Word, OpenOffice veya resim · en fazla 20 MB", type: "file" }
  ];
  const docs = (label, hint) => ({
    label, hint, fields: DOC_SECTION, list: { primary: "title", secondary: "file" },
    check(item) {
      const hasText = item.body && Array.isArray(item.body.tr) && item.body.tr.length;
      return hasText || item.file ? "" : "Metin (TR) yazın ya da bir dosya ekleyin";
    }
  });

  const people = (label, hint) => ({ label, hint, fields: PEOPLE, list: { thumb: "photo", primary: "name", secondary: "role" } });
  const posts = (label, hint, extra = []) => ({
    label, hint, newFirst: true, fields: POST.concat(extra), list: { thumb: "image", primary: "title", secondary: "date" }
  });
  const sections = (label, hint) => ({ label, hint, fields: SECTION, list: { primary: "title", secondary: "body" } });

  const CONTACT_TYPES = {
    address: "Adres", phone: "Telefon", whatsapp: "WhatsApp", email: "E-posta", web: "Web sitesi",
    instagram: "Instagram", facebook: "Facebook", hours: "Çalışma saatleri", other: "Diğer"
  };

  const CONTENT_SCHEMA = {
    board: people("Yönetim Kurulu", "Yönetim kurulu üyeleri. Sırayı ↑ ↓ ile değiştirin."),
    audit: people("Denetim Kurulu", "Denetim kurulu üyeleri."),
    technical: people("Teknik Birim", "Teknik birim üyeleri ve eğitmenler."),
    news: posts("Haberler", "Kulüp haberleri. Yeni kayıtlar en üste eklenir."),

    films: {
      label: "Film Önerileri",
      hint: "Dağcılık ve doğa filmleri.",
      newFirst: true,
      fields: [
        { key: "title", label: "Film adı", type: "text", required: true, max: 150 },
        { key: "year", label: "Yıl", type: "int", min: 1900, max: 2100 },
        { key: "director", label: "Yönetmen", type: "text", max: 100 },
        { key: "image", label: "Afiş", type: "image" },
        { key: "summary", label: "Neden izlemeli?", type: "i18n", max: 800, long: true },
        { key: "link", label: "Fragman / izleme bağlantısı", type: "url" }
      ],
      list: { thumb: "image", primary: "title", secondary: "year" }
    },
    articles: posts("Dağcılık ve Tırmanış Yazıları", "Blog yazıları.", [
      { key: "author", label: "Yazar", type: "text", max: 80 }
    ]),
    gear: {
      label: "Dağcılık Ekipmanları",
      hint: "Ekipman tanıtımları ve önerileri.",
      fields: [
        { key: "title", label: "Ekipman", type: "i18n", required: true, max: 150 },
        { key: "category", label: "Kategori", type: "select", required: true,
          options: { clothing: "Giyim", footwear: "Ayakkabı", technical: "Teknik ekipman", camping: "Kamp", safety: "Güvenlik / ilk yardım", other: "Diğer" } },
        { key: "image", label: "Görsel", type: "image" },
        { key: "summary", label: "Kısa açıklama", type: "i18n", max: 600, long: true },
        { key: "body", label: "Ayrıntılı bilgi", hint: "paragrafları boş satırla ayırın", type: "i18nlong" },
        { key: "link", label: "Bağlantı", type: "url" }
      ],
      list: { thumb: "image", primary: "title", secondary: "category" }
    },
    reports: posts("Faaliyet Raporları", "Gerçekleşen faaliyetlerin raporları.", [
      { key: "location", label: "Yer", type: "text", max: 120 },
      { key: "link", label: "Rapor dosyası / albüm bağlantısı", type: "url" }
    ]),

    contact: {
      label: "İletişim Bilgileri",
      hint: "Adres, telefon, e-posta ve sosyal medya bilgileri.",
      fields: [
        { key: "type", label: "Tür", type: "select", required: true, options: CONTACT_TYPES },
        { key: "label", label: "Etiket", type: "i18n", required: true, max: 80, placeholder: { tr: "örn. Kulüp telefonu", en: "e.g. Club phone" } },
        { key: "value", label: "Değer", hint: "adres, numara, e-posta veya bağlantı", type: "text", required: true, max: 300 }
      ],
      list: { primary: "label", secondary: "value", tag: "type" },
      // Extra check depending on the chosen type
      check(item) {
        const v = item.value || "";
        if (["phone", "whatsapp"].includes(item.type) && !/^[0-9 ()+\-]{7,25}$/.test(v)) return "Telefon numarası geçersiz";
        if (item.type === "email" && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(v)) return "E-posta adresi geçersiz";
        if (["web", "instagram", "facebook"].includes(item.type) && !/^https?:\/\/\S+$/i.test(v)) return "Bağlantı http:// veya https:// ile başlamalı";
        return "";
      }
    },

    // ---- Home page (index.html). "single": exactly one record, no add/delete in the panel ----
    homeHero: {
      label: "Üst Bölüm (Kapak)",
      hint: "Ana sayfanın en üstündeki büyük bölüm: arka plan resmi, başlık, alt yazı ve buton. Resim boşsa dağ çizimli varsayılan arka plan görünür.",
      single: true,
      fields: [
        { key: "image", label: "Arka plan resmi", type: "image" },
        { key: "title", label: "Başlık", type: "i18n", required: true, max: 120 },
        { key: "subtitle", label: "Alt yazı", type: "i18n", max: 300, long: true },
        { key: "buttonText", label: "Buton yazısı", type: "i18n", max: 40 },
        { key: "buttonLink", label: "Buton bağlantısı", hint: "örn. faaliyetler.html, #peaks veya https://…", type: "text", max: 300 }
      ],
      list: { thumb: "image", primary: "title", secondary: "subtitle" },
      check(item) {
        const link = item.buttonLink || "";
        if (link && (!/^(https?:\/\/[^\s"<>]+|#[\w-]*|[\w\-./]+\.html([?#][^\s"<>]*)?)$/i.test(link))) return "Buton bağlantısı geçersiz (örn. faaliyetler.html, #peaks veya https://…)";
        const text = item.buttonText && (item.buttonText.tr || "").trim();
        if (link && !text) return "Buton bağlantısı için buton yazısı (TR) da girin";
        return "";
      }
    },
    homeAbout: {
      label: "Hakkında",
      hint: "Ana sayfadaki “Hakkında” bölümü.",
      single: true,
      fields: [
        { key: "title", label: "Başlık", type: "i18n", required: true, max: 120 },
        { key: "body", label: "Metin", hint: "paragrafları boş satırla ayırın", type: "i18nlong", required: true }
      ],
      list: { primary: "title", secondary: "body" }
    },
    safety: {
      label: "Güvenlik Kuralları",
      hint: "Ana sayfadaki numaralı güvenlik kuralları. Sırayı ↑ ↓ ile değiştirin.",
      fields: [{ key: "text", label: "Kural", type: "i18n", required: true, max: 400, long: true }],
      list: { primary: "text" }
    },
    basicGear: {
      label: "Temel Ekipman Listesi",
      hint: "Ana sayfadaki temel ekipman listesi. Sırayı ↑ ↓ ile değiştirin.",
      fields: [{ key: "text", label: "Ekipman", type: "i18n", required: true, max: 200 }],
      list: { primary: "text" }
    },

    announcements: posts("Bilgilendirmeler", "Duyurular ve bilgilendirmeler."),
    bylaws: docs("Tüzük", "Tüzük maddeleri ve tüzük dosyası. Her madde ayrı bir kayıt; sırayı ↑ ↓ ile değiştirin. Tüzüğün PDF'ini bir kayda dosya olarak ekleyebilirsiniz."),
    about: sections("Hakkımızda", "Hakkımızda sayfasının bölümleri."),
    membership: docs("Üyelik ve Lisans", "Üyelik şartları, lisans işlemleri ve indirilebilir belgeler (üyelik başvuru formu vb.)."),
    kvkk: docs("KVKK Aydınlatma Metni", "KVKK aydınlatma metninin bölümleri ve dosyaları (aydınlatma metni, açık rıza formu vb.)."),
    license: docs("Lisans", "Sporcu lisansı işlemleri: açıklamalar ve indirilebilir başvuru formları / belgeler."),
    prelicense: docs("Ön Lisans", "Ön lisans işlemleri: açıklamalar ve indirilebilir formlar / belgeler.")
  };

  // Admin sidebar order; groups open and close
  const ADMIN_MENU = [
    "events", "registrations",
    { group: "Ekipmanlar", items: ["equipment", "equipmentLoans"] },
    "messages", "mail", "files", "gallery",
    { group: "Ana Sayfa", items: ["homeHero", "homeAbout", "safety", "basicGear"] },
    "board", "audit", "technical", "news",
    { group: "Blog", items: ["films", "articles", "gear", "reports"] },
    "contact",
    { group: "Kurumsal", items: ["announcements", "bylaws", "about", "membership", "license", "prelicense", "kvkk"] },
    "admins", "bans"
  ];

  if (typeof module !== "undefined" && module.exports) module.exports = { CONTENT_SCHEMA, ADMIN_MENU };
  else { window.CONTENT_SCHEMA = CONTENT_SCHEMA; window.ADMIN_MENU = ADMIN_MENU; }
})();
