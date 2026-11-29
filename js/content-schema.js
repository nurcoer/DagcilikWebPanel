// Content sections of the admin panel. Shared by the browser (admin.html) and server.js,
// so the form fields and the server-side validation always match.
//
// Field types:
//   text      single-language text           i18n      { tr, en } short text
//   i18nlong  { tr: [paragraphs], en: [...] } date      "YYYY-MM-DD"
//   image     path under img/                 url       http(s) link
//   email, phone, int (min/max), select (options: { value: label })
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

    announcements: posts("Bilgilendirmeler", "Duyurular ve bilgilendirmeler."),
    bylaws: sections("Tüzük", "Tüzük maddeleri. Her madde ayrı bir kayıt; sırayı ↑ ↓ ile değiştirin."),
    about: sections("Hakkımızda", "Hakkımızda sayfasının bölümleri."),
    membership: sections("Üyelik ve Lisans", "Üyelik şartları, lisans işlemleri vb."),
    kvkk: sections("KVKK Aydınlatma Metni", "KVKK aydınlatma metninin bölümleri.")
  };

  // Admin sidebar order; groups open and close
  const ADMIN_MENU = [
    "events", "registrations", "messages", "files", "gallery", "board", "audit", "technical", "news",
    { group: "Blog", items: ["films", "articles", "gear", "reports"] },
    "contact",
    { group: "Kurumsal", items: ["announcements", "bylaws", "about", "membership", "kvkk"] }
  ];

  if (typeof module !== "undefined" && module.exports) module.exports = { CONTENT_SCHEMA, ADMIN_MENU };
  else { window.CONTENT_SCHEMA = CONTENT_SCHEMA; window.ADMIN_MENU = ADMIN_MENU; }
})();
