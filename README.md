# 🏔️ Dağcılık Web Paneli

Bir dağcılık kulübü için **Türkçe / İngilizce** web sitesi ve **yönetim paneli**. Kulübün faaliyetleri, eğitimleri, kurulları, haberleri, blog yazıları, galerisi, katılım formları ve iletişim mesajları tek bir panelden yönetilir.

Herkese açık sayfalar tamamen statiktir; herhangi bir statik sunucuda çalışır. Yönetim paneli ise **bağımlılığı olmayan küçük bir Node.js sunucusu** ile çalışır. `npm install` ya da derleme adımı yoktur.

---

## ✨ Özellikler

### Herkese açık site
- **İki dil (TR / EN):** Dil seçimi tarayıcıda saklanır. İlk ziyarette tarayıcının diline uyar, varsayılan dil Türkçedir.
- **Faaliyetler:** Faaliyet kartlarında tarih, son katılım tarihi, kalan kontenjan, "Üyelere özel" ve "Süresi doldu" rozetleri bulunur. Kartlar detay penceresinde açılır.
- **Katılım formu:** Her faaliyetin kendi kayıt sayfası vardır.
  - Formda ad soyad, telefon, e-posta, T.C. ve lisans numarası (faaliyete göre gizli, isteğe bağlı ya da zorunlu), durak seçimi ve KVKK onayı yer alır.
  - Kontenjan dolunca, son katılım tarihi geçince ya da yönetici kapatınca form otomatik kapanır.
- **İçerik sayfaları:** Yönetim, Denetim ve Teknik kurulları; Haberler; Blog (Film, Yazılar, Ekipman, Raporlar); Kurumsal sayfalar (Bilgilendirme, Tüzük, Hakkımızda, Üyelik, KVKK).
- **Galeri:** Her faaliyetin bir albümü vardır; en son faaliyet en üstte listelenir. Fotoğraflar büyük görünümde açılır, ok tuşları ve kaydırma ile gezilir, indirilebilir.
- **QR ile fotoğraf yükleme:** Katılımcılar QR kodu okutup fotoğraflarını yükler.
  - Fotoğraflar tarayıcıda küçültülür ve EXIF/GPS bilgileri silinir.
  - Yönetici onaylamadan yayınlanmaz.
- **İletişim formu:** Gelen mesajlar panelde listelenir ve kulübün e-posta adresine gönderilir.
- Mobil uyumlu tasarım, sosyal medya bağlantıları.

### Yönetim paneli
- Açılır kapanır sol menü ve her bölüm için ekleme, düzenleme, silme ve sıralama (CRUD).
- **Faaliyetler**
  - Liste son katılım tarihine ya da faaliyet tarihine göre sıralanır.
  - Satırlarda simge düğmeler bulunur: katılıma aç/kapat, katılımcılar, galeri, düzenle, kopyala, sil.
  - "Bilgi ve rezervasyon" kişileri kurul listelerinden seçilebilir ya da elle yazılabilir.
- **Katılımcılar**
  - Kayıtlar faaliyete ve kişiye göre listelenir; duraklara göre sayılar gösterilir.
  - Kayıtlar Excel için CSV olarak indirilebilir.
  - Yönetici kendisi katılımcı ekleyebilir.
  - "Form dışı" katılımcı satırları düzenlenebilir: kişiler kurullardan seçilir ya da elle yazılır.
- **Galeri:** QR kodu oluşturma (PNG, bağlantı, WhatsApp), onay bekleyen fotoğraflar (menüde kırmızı sayaç), fotoğraf ekleme ve silme.
- **Mesajlar:** İletişim formundan gelen mesajlar ve deneme e-postası gönderme.
- **Dosyalar**
  - PDF, görsel, Office ve ZIP dosyaları yüklenebilir.
  - PDF ve görseller panelde önizlenir.
  - Bir dosya isteğe bağlı olarak herkese açık bir bağlantıyla paylaşılabilir.
- Her kayıtta önceki sürüm `data/backups/` klasörüne yedeklenir.

### Güvenlik
- Parolalar scrypt ile saklanır. Oturum çerezleri `HttpOnly` ve `SameSite=Strict`'tir.
- Aynı köken (same-origin) denetimi ve giriş denemesi sınırı vardır.
- Kişisel veriler (kayıtlar, mesajlar, dosyalar) `data/` klasöründe tutulur. Bu klasör hiçbir zaman herkese açık sunulmaz ve git'e eklenmez.
- Yüklenen dosyaların içeriği uzantısıyla karşılaştırılır. HTML ve SVG yüklemeleri reddedilir.

---

## 🚀 Kurulum

Gereksinim: **Node.js 18+**

```sh
git clone https://github.com/nurcoer/DagcilikWebPanel.git
cd DagcilikWebPanel

# Yönetici hesabını bir kez oluşturun
node server.js --set-password <kullanici> <sifre>

# Sunucuyu başlatın (veya: npm start, ya da Windows'ta baslat.cmd)
node server.js
```

- Site: http://localhost:8080
- Panel: http://localhost:8080/login.html

### E-posta (iletişim formu için)

```sh
node server.js --set-mail smtp.gmail.com 465 kulup@gmail.com UYGULAMA_SIFRESI
```

- Gmail için bir **uygulama şifresi** kullanın.
- Port 465 TLS, port 587 STARTTLS kullanır.
- Ayarlar `data/mail.json` dosyasına kaydedilir.

### Ortam değişkenleri

| Değişken | Açıklama |
|---|---|
| `PORT` | Sunucu portu (varsayılan `8080`) |
| `HOST` | Dinlenecek adres (varsayılan yalnızca bu bilgisayar; sunucuda `0.0.0.0`) |
| `PUBLIC_URL` | Sitenin genel adresi; QR kodları bu adrese yönlenir |
| `SECURE_COOKIE` | HTTPS arkasında `1` yapın |
| `DATA_DIR` | Özel verilerin klasörü (varsayılan `data/`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | `data/mail.json` dosyasındaki e-posta ayarlarının yerine geçer |

> **Not:** Katılımcıların QR kodla fotoğraf yükleyebilmesi ve form doldurabilmesi için sunucunun internetten erişilebilir olması gerekir. Sunucuyu HTTPS arkasında `HOST=0.0.0.0`, `SECURE_COOKIE=1` ve `PUBLIC_URL=https://alan-adiniz` ile çalıştırın.

### Yalnızca statik yayın

Herkese açık sayfalar sunucu olmadan da çalışır. Klasör (`data/` ve `server.js` hariç) herhangi bir statik sunucuya yüklenebilir. Ancak bu durumda kayıt formu, QR ile fotoğraf yükleme ve iletişim formu çalışmaz.

---

## 📁 Proje yapısı

```
index.html            Ana sayfa
faaliyetler.html      Faaliyet kartları ve detay penceresi
kayit.html            Faaliyet katılım formu
icerik.html           Kurullar, haberler, blog, kurumsal sayfalar
galeri.html           Faaliyet albümleri
yukle.html            QR ile fotoğraf yükleme
login.html, admin.html  Yönetim paneli
server.js             Statik sunucu + yönetim API'si (bağımlılık yok)

css/style.css         Tüm stiller
js/i18n.js            Çeviriler (tr, en)
js/main.js            Dil değişimi, menü, iletişim formu
js/content-schema.js  Bölüm/alan tanımları (panel ve sunucu ortak kullanır)
js/events-data.js     Faaliyet verileri       ┐
js/content-data.js    Diğer bölümlerin verisi ├ panel tarafından yazılır
js/gallery-data.js    Yayınlanan fotoğraflar  ┘
js/admin*.js          Panel modülleri
js/vendor/qrcode.js   QR kütüphanesi
data/                 Özel veriler (git'e girmez)
```

Yeni bir bölüm ya da alan eklemek için `js/content-schema.js` dosyasını düzenlemek yeterlidir. Panel formları da sunucu tarafındaki doğrulama da bu dosyayı okur.

### Yeni çeviri eklemek
1. Anahtarı `js/i18n.js` içinde hem `tr` hem `en` altına ekleyin.
2. HTML'de kullanın: `<p data-i18n="anahtar.adi">Türkçe metin</p>`

---

## 🙏 Teşekkürler

- QR kodları [qrcode-generator](https://www.npmjs.com/package/qrcode-generator) 1.4.4 (Kazuhiko Arase, MIT lisansı) ile çizilir.

> Zirve yükseklikleri ve sezon bilgileri genel bilgilerdir. Tırmanıştan önce güncel koşulları ve izin kurallarını kontrol edin.
