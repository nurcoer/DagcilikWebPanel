// Translations. Add a key here and use it with data-i18n="key" in the HTML.
const translations = {
  tr: {
    "brand": "Dağcılık",
    "menu": "Menü",
    "nav.about": "Hakkında",
    "nav.peaks": "Zirveler",
    "nav.safety": "Güvenlik",
    "nav.gear": "Ekipman",
    "nav.contact": "İletişim",
    "hero.title": "Zirveye giden yol burada başlar",
    "hero.subtitle": "Türkiye'nin dağlarını keşfedin, güvenle tırmanın ve doğaya saygı gösterin.",
    "hero.cta": "Zirveleri keşfet",
    "about.title": "Hakkında",
    "about.text": "Dağcılık; dayanıklılık, planlama ve ekip çalışması gerektiren bir spordur. Bu site, yeni başlayanlardan deneyimli dağcılara kadar herkes için zirve bilgileri, güvenlik kuralları ve ekipman önerileri sunar.",
    "peaks.title": "Öne çıkan zirveler",
    "peaks.elevation": "Yükseklik",
    "peaks.difficulty": "Zorluk",
    "peaks.season": "Sezon",
    "safety.title": "Güvenlik kuralları",
    "safety.1": "Asla yalnız tırmanmayın; rotanızı ve dönüş saatinizi birine bildirin.",
    "safety.2": "Hava durumunu takip edin ve kötüleşirse geri dönmekten çekinmeyin.",
    "safety.3": "Yükseklik hastalığına karşı yavaş yükselin ve aklimatize olun.",
    "safety.4": "Bol su için, enerji verici yiyecekler taşıyın.",
    "safety.5": "Acil durumlar için 112'yi arayın; ilk yardım çantasını yanınızdan ayırmayın.",
    "gear.title": "Temel ekipman listesi",
    "gear.1": "Su geçirmez dağ botu",
    "gear.2": "Katmanlı giyim ve rüzgarlık",
    "gear.3": "Kask, emniyet kemeri ve ip",
    "gear.4": "Kazma ve krampon (karlı rotalar için)",
    "gear.5": "Kafa lambası ve yedek pil",
    "gear.6": "Harita, pusula ve GPS",
    "gear.7": "Güneş gözlüğü ve güneş kremi",
    "gear.8": "İlk yardım çantası",
    "contact.title": "İletişim",
    "contact.text": "Sorularınız veya grup tırmanışlarına katılmak için bize yazın.",
    "contact.name": "Adınız",
    "contact.email": "E-posta",
    "contact.message": "Mesajınız",
    "contact.send": "Gönder",
    "contact.invalid": "Lütfen tüm alanları doğru doldurun.",
    "contact.success": "Teşekkürler! Mesajınız alındı.",
    "footer.rights": "Tüm hakları saklıdır."
  },
  en: {
    "brand": "Mountaineering",
    "menu": "Menu",
    "nav.about": "About",
    "nav.peaks": "Peaks",
    "nav.safety": "Safety",
    "nav.gear": "Gear",
    "nav.contact": "Contact",
    "hero.title": "The road to the summit starts here",
    "hero.subtitle": "Explore Türkiye's mountains, climb safely and respect nature.",
    "hero.cta": "Explore the peaks",
    "about.title": "About",
    "about.text": "Mountaineering is a sport that takes endurance, planning and teamwork. This site offers peak information, safety rules and gear advice for everyone from beginners to experienced climbers.",
    "peaks.title": "Featured peaks",
    "peaks.elevation": "Elevation",
    "peaks.difficulty": "Difficulty",
    "peaks.season": "Season",
    "safety.title": "Safety rules",
    "safety.1": "Never climb alone; tell someone your route and expected return time.",
    "safety.2": "Watch the weather, and don't hesitate to turn back if it worsens.",
    "safety.3": "Ascend slowly and acclimatize to prevent altitude sickness.",
    "safety.4": "Drink plenty of water and carry high-energy food.",
    "safety.5": "Call 112 in an emergency, and always carry a first aid kit.",
    "gear.title": "Essential gear list",
    "gear.1": "Waterproof mountaineering boots",
    "gear.2": "Layered clothing and a windbreaker",
    "gear.3": "Helmet, harness and rope",
    "gear.4": "Ice axe and crampons (for snowy routes)",
    "gear.5": "Headlamp and spare batteries",
    "gear.6": "Map, compass and GPS",
    "gear.7": "Sunglasses and sunscreen",
    "gear.8": "First aid kit",
    "contact.title": "Contact",
    "contact.text": "Write to us with questions or to join a group climb.",
    "contact.name": "Your name",
    "contact.email": "Email",
    "contact.message": "Your message",
    "contact.send": "Send",
    "contact.invalid": "Please fill in all fields correctly.",
    "contact.success": "Thank you! Your message has been received.",
    "footer.rights": "All rights reserved."
  }
};

// Peak data. Names and descriptions per language; numbers are shared.
const peaks = [
  {
    elevation: 5137,
    name: { tr: "Ağrı Dağı", en: "Mount Ararat" },
    region: { tr: "Ağrı, Doğu Anadolu", en: "Ağrı, Eastern Anatolia" },
    difficulty: { tr: "Zor", en: "Hard" },
    season: { tr: "Temmuz – Eylül", en: "July – September" },
    desc: {
      tr: "Türkiye'nin en yüksek dağı. Zirve buzulla kaplıdır; izin ve rehber gerektirir.",
      en: "Türkiye's highest mountain. The summit is glaciated; a permit and guide are required."
    }
  },
  {
    elevation: 4058,
    name: { tr: "Süphan Dağı", en: "Mount Süphan" },
    region: { tr: "Bitlis, Van Gölü kıyısı", en: "Bitlis, shore of Lake Van" },
    difficulty: { tr: "Orta", en: "Moderate" },
    season: { tr: "Haziran – Eylül", en: "June – September" },
    desc: {
      tr: "Van Gölü manzarasıyla ünlü sönmüş bir volkan.",
      en: "An extinct volcano famous for its view over Lake Van."
    }
  },
  {
    elevation: 3937,
    name: { tr: "Kaçkar Dağı", en: "Mount Kaçkar" },
    region: { tr: "Rize, Karadeniz", en: "Rize, Black Sea" },
    difficulty: { tr: "Orta", en: "Moderate" },
    season: { tr: "Temmuz – Ağustos", en: "July – August" },
    desc: {
      tr: "Buzul gölleri ve yaylalarıyla Karadeniz'in en yüksek noktası.",
      en: "The highest point of the Black Sea region, with glacial lakes and highland pastures."
    }
  },
  {
    elevation: 3917,
    name: { tr: "Erciyes Dağı", en: "Mount Erciyes" },
    region: { tr: "Kayseri, İç Anadolu", en: "Kayseri, Central Anatolia" },
    difficulty: { tr: "Orta", en: "Moderate" },
    season: { tr: "Haziran – Ekim", en: "June – October" },
    desc: {
      tr: "İç Anadolu'nun en yüksek dağı; kışın kayak, yazın tırmanış için popüler.",
      en: "Central Anatolia's highest peak; popular for skiing in winter and climbing in summer."
    }
  },
  {
    elevation: 2543,
    name: { tr: "Uludağ", en: "Uludağ" },
    region: { tr: "Bursa, Marmara", en: "Bursa, Marmara" },
    difficulty: { tr: "Kolay", en: "Easy" },
    season: { tr: "Mayıs – Ekim", en: "May – October" },
    desc: {
      tr: "Yeni başlayanlar için ideal; Marmara'nın en yüksek zirvesi.",
      en: "Ideal for beginners; the highest summit in the Marmara region."
    }
  }
];
