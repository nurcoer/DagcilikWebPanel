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
  - **Kayıtlarım (`kayitlarim.html`, menü: Giriş Yap → Kayıtlarım):**
    - Katılımcı telefon numarası ve e-postasıyla kayıtlı olduğu tüm faaliyetleri görür, henüz gerçekleşmemiş olanlardaki kaydını iptal eder.
    - Yalnızca kişinin kendi girdiği bilgiler gösterilir; T.C. numarası gösterilmez.
    - Kayıtlar telefon ve e-postanın özetleriyle (hash) bulunduğu için, faaliyetten sonra telefon ve e-posta silinse de geçmiş faaliyetler listede "Gerçekleşti" olarak görünür.
  - **Kaydını iptal etme:** Katılımcı, kayıt sayfasındaki "Kaydınızı iptal etmek mi istiyorsunuz?" bölümünden kendini katılımcı listesinden çıkarabilir. Telefon numarası ve kayıtta kullandığı e-posta aynı kayıtla eşleşmelidir, böylece başkası sadece telefon numarasıyla birinin kaydını silemez. İptal faaliyet gününe kadar yapılabilir; kayıt (telefon, e-posta ve T.C. ile birlikte) silinir ve yer yeniden açılır. E-posta ayarı varsa kişiye iptal onayı gönderilir.
- **İçerik sayfaları:** Yönetim, Denetim ve Teknik kurulları; Haberler; Blog (Film, Yazılar, Ekipman, Raporlar); Kurumsal sayfalar (Bilgilendirme, Tüzük, Hakkımızda, Üyelik, Lisans, Ön Lisans, KVKK).
- **İndirilebilir belgeler:** KVKK, Tüzük, Lisans ve Ön Lisans sayfalarının her bölümüne panelden dosya eklenebilir (PDF, Word, OpenOffice, JPG/PNG; en fazla 20 MB). Dosya sayfada "Dosyayı indir" düğmesiyle görünür ve `dosyalar/kurumsal/` klasöründe herkese açık durur.
- **Galeri:** Her faaliyetin bir albümü vardır; en son faaliyet en üstte listelenir. Fotoğraflar büyük görünümde açılır, ok tuşları ve kaydırma ile gezilir, indirilebilir.
- **QR ile fotoğraf yükleme:** Katılımcılar QR kodu okutup fotoğraflarını yükler.
  - Fotoğraflar tarayıcıda küçültülür ve EXIF/GPS bilgileri silinir.
  - Yönetici onaylamadan yayınlanmaz.
  - Faaliyetten **1 hafta sonra** yükleme kapanır ve **onaylanmamış fotoğraflar otomatik silinir**. Kontrol sunucu açılırken ve 10 dakikada bir yapılır. Panelde kaç gün kaldığı gösterilir.
- **İletişim formu:** Gelen mesajlar panelde listelenir ve kulübün e-posta adresine gönderilir.
- Mobil uyumlu tasarım, sosyal medya bağlantıları.

### Yönetim paneli
- Açılır kapanır sol menü ve her bölüm için ekleme, düzenleme, silme ve sıralama (CRUD).
- **Ana Sayfa** menüsü:
  - **Üst Bölüm (Kapak):** arka plan resmi, başlık, alt yazı, buton yazısı ve buton bağlantısı (örn. `faaliyetler.html`, `#peaks` veya `https://…`).
  - **Hakkında**, **Güvenlik Kuralları** ve **Temel Ekipman Listesi:** TR/EN olarak düzenlenir.
  - Sunucu ilk açıldığında bu bölümlere sayfadaki mevcut metinler aktarılır.
- **Faaliyetler**
  - **Yayınla / yayından kaldır:** Yeni faaliyetler yayında olmadan (taslak olarak) oluşturulur ve sitede görünmez. Yönetici hazır olunca göz simgesiyle yayınlar. Yayında olmayan faaliyetler `js/events-data.js` dosyasına hiç yazılmaz; `data/events-unpublished.json` içinde saklanır. Kartı, kayıt formu, QR yükleme bağlantısı ve galeri albümü sitede görünmez.
  - **1 yılı geçen faaliyetler:** Tarihinin üzerinden 1 yıl geçip hâlâ yayında olan faaliyetler listenin üstünde ayrı bir kutuda gösterilir. Yönetici istediklerini tek tek ya da seçerek yayından kaldırır (pasif). Katılımcıları ve fotoğrafları silinmez, sonra yeniden yayınlanabilir.
  - Liste son katılım tarihine ya da faaliyet tarihine göre sıralanır; "Yayında / Yayında değil" filtresi vardır.
  - Satırlarda simge düğmeler bulunur: katılıma aç/kapat, katılımcılar, galeri, düzenle, kopyala, sil.
  - "Bilgi ve rezervasyon" kişileri kurul listelerinden seçilebilir ya da elle yazılabilir.
- **Katılımcılar**
  - Kayıtlar faaliyete ve kişiye göre listelenir; duraklara göre sayılar gösterilir.
  - Kayıtlar Excel için CSV olarak indirilebilir.
  - Yönetici kendisi katılımcı ekleyebilir.
  - "Form dışı" katılımcı satırları düzenlenebilir: kişiler kurullardan seçilir ya da elle yazılır.
- **Ekipmanlar** menüsü (yalnızca panelde görünür, `data/equipment.json` içinde saklanır)
  - **Ekipman Listesi:** ekipman tanımlanır ya da silinir; her ekipmanın adı, toplam adedi ve notu tutulur (örn. Kask, 5 adet). Dışarıdaki ve mevcut adet de gösterilir.
  - **Ekipman Dağılımı:** faaliyete göre kime hangi ekipmanın kaç adet verildiği girilir. Kişi, faaliyetin katılımcılarından seçilebilir ya da elle yazılabilir. İade edilen ekipman işaretlenir. "Tüm faaliyetler" seçilince bütün faaliyetlerde verilen ekipmanlar tek tabloda görünür.
  - Stok aşılırsa uyarı çıkar. İade edilmemiş ekipmanlar tüm faaliyetler için tek listede görünür.
  - Faaliyet satırındaki kask simgesi Ekipman Dağılımı sayfasında o faaliyeti açar.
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
- Katılımcıların **T.C. kimlik numaraları diskte AES-256-GCM ile şifrelenir.** Bunun için Node.js'in yerleşik `crypto` modülü kullanılır. Anahtar ilk kullanımda `data/secret.key` dosyasına yazılır ya da `TC_KEY` ortam değişkeninden okunur. ⚠️ Anahtar kaybolursa T.C. numaraları geri alınamaz, bu dosyayı ayrıca yedekleyin.
- **Telefon ve e-posta özetleri (hash):** Her kayıtta telefon ve e-postanın yanında `phoneHash` ve `emailHash` alanları tutulur (aynı anahtarla HMAC-SHA256; özetten numara ya da adres geri elde edilemez). Form dışı katılımcılarda yalnızca `phoneHash` vardır. Bu alanlar panele gönderilmez ve hiçbir ekranda görünmez.
  - Katılımcı **aynı telefon ve aynı e-posta** ile tanınır. Kayıtlarım, kayıt iptali, aynı kişinin aynı faaliyete iki kez kaydolmasının engellenmesi ve paneldeki **Kişiler** görünümü yalnızca bu özetlerle eşleştirir. Kişiler görünümü, sunucunun özetlerden türettiği `personKey` ile gruplar.
  - ⚠️ Özetler de `data/secret.key` ile üretilir: anahtar değişirse eski katılımcılar tanınmaz.
- **Yönetim Kurulu, Denetim Kurulu ve Teknik Birim** üyelerinin telefon ve e-posta bilgileri de `js/content-data.js` içinde aynı anahtarla şifreli tutulur (`enc:v1:…`), böylece GitHub'a ve yedeklere şifreli gider. Sunucu bu bilgileri çözerek panele (`/api/content`) ve herkese açık sayfaya (`/api/people-contacts`) şifresiz verir. Site sunucusuz (yalnızca statik) yayınlanırsa bu bilgiler sayfada görünmez.
- **Faaliyet tarihi geçince** o faaliyetin kayıtlarındaki **telefon, e-posta ve T.C. numarası otomatik silinir** (form dışı katılımcılarda telefon). Ad ve özetler (`phoneHash`, `emailHash`) kalır; panelde bu alanlar "silindi" görünür. Kontrol sunucu açılırken, 10 dakikada bir, her kayıt/iptal sonrasında ve faaliyetler kaydedildiğinde (tarih geçmişe alınırsa ya da faaliyet silinirse) hemen yapılır. Silinmiş faaliyetlerin kayıtları da aynı şekilde temizlenir.
  - **Yeniden kaydolan katılımcı:** Aynı telefon ve e-postayla yeni bir faaliyete kaydolan kişi özetlerden tanınır. Eski kayıtlarına telefon ve e-posta yeniden yazılır ve yeni faaliyet bitene kadar dolu kalır. Faaliyet bitince ya da kişi kaydını iptal edince yeniden silinir. T.C. numarası eski kayıtlara geri yazılmaz.
- Kişisel veriler (kayıtlar, mesajlar, dosyalar) `data/` klasöründe tutulur. Bu klasör hiçbir zaman herkese açık sunulmaz ve git'e eklenmez.
- Yüklenen dosyaların içeriği uzantısıyla karşılaştırılır. HTML ve SVG yüklemeleri reddedilir.
- **Sunulan dosyalar izin listesiyle belirlenir:** yalnızca kök klasördeki `.html` sayfaları ve `css/`, `js/`, `img/`, `dosyalar/`, `admin/` (panel bölümlerinin HTML'i, veri içermez) klasörleri sunulur. `data/`, `server.js`, `server/`, `notlar/`, README, başlatma betiği vb. hiçbir zaman sunulmaz. Yol geçme (`../`, `%2e%2e`, `\`) denemeleri reddedilir.
- **Sayfalarda güvenlik başlıkları vardır:**
  - Content-Security-Policy: yalnızca sitenin kendi betikleri çalışır, satır içi betik yoktur.
  - `X-Frame-Options: DENY` ve `frame-ancestors 'none'`: sayfalar başka sitelerde çerçeve içinde açılamaz (clickjacking koruması).
  - `Referrer-Policy` ve `nosniff`.
- CSV dışa aktarımında formül enjeksiyonuna karşı koruma vardır. Bellekteki sayaçlar, oturumlar ve giriş kodları düzenli olarak temizlenir.
- HTTPS arkasında çalıştırırken `SECURE_COOKIE=1` verin; oturum çerezi yalnızca HTTPS üzerinden gönderilir.

---

## 🚀 Kurulum

Gereksinim: **Node.js 18+**

```sh
git clone https://github.com/nurcoer/DagcilikWebPanel.git
cd DagcilikWebPanel

# Sunucuyu başlatın (veya: npm start, ya da Windows'ta baslat.cmd)
node server.js
```

- Site: http://localhost:8080
- Panel: http://localhost:8080/login.html

### Yönetici hesapları

Yöneticiler **yalnızca panelden** eklenir (**Yöneticiler** bölümü). Komut satırından parola oluşturma yoktur.

- **İlk açılış:** Hiç yönetici yokken panele **`admin` / `admin`** ile girilir. Bu oturumda yalnızca **Yöneticiler** bölümü açıktır ve sadece yönetici eklenebilir. İlk gerçek yönetici eklendiği anda `admin` / `admin` silinir, o oturum kapanır; bundan sonra yalnızca eklenen yönetici ekibi giriş yapabilir. ⚠️ Sunucuyu internete açmadan önce ilk yöneticiyi ekleyin.
- **Yöneticiler bölümünde yapılabilenler:**
  - Yeni yönetici ekleme.
  - Kendi şifrenizi değiştirme. Mevcut şifre istenir ve diğer cihazlardaki oturumlarınız kapanır.
  - Başka bir yöneticinin şifresini sıfırlama.
  - Başka bir yöneticinin hesabını silme. Kendi hesabınızı ve son kalan yöneticiyi silemezsiniz.
- **Kurul üyelerinin panel erişimi:** Yönetim Kurulu, Denetim Kurulu ve Teknik Birim kayıtlarında **"Panel erişimi"** bölümü vardır.
  - Yönetici buradan bir şifre belirleyince kişi panele **e-posta adresi + şifre** ile girer; girişte e-postasına 6 haneli kod gelir.
  - Kayıtta e-posta adresi olmalıdır.
  - Hesap `data/admin.json` içinde tutulur, herkese açık içerik dosyasına şifre bilgisi yazılmaz.
  - Kayıttaki e-posta değişirse hesap yeni adrese geçer; kayıt silinirse hesap ve açık oturumları da silinir.
  - Bu hesaplar Yöneticiler listesinde "… üyesi" olarak görünür.
- **İki adımlı giriş (e-posta doğrulaması):**
  - **E-posta ayarı yoksa ya da henüz onaylanmadıysa:** giriş yalnızca kullanıcı adı + şifre ile yapılır.
  - **Ne zaman açılır:** E-posta Ayarları'ndan **deneme e-postası başarıyla gönderilince** ayarlar onaylanır. Bundan sonra şifre doğru girilse de e-postaya gelen **6 haneli kod** girilmeden panele girilemez. Ayarlar değiştirilirse onay sıfırlanır.
  - **Doğrulama açıkken:** E-posta adresi olmayan hesaplar giriş yapamaz. Kod e-postası gönderilemezse de giriş yapılamaz. Onaylamadan önce tüm yöneticilere e-posta ekleyin; panel bunun için uyarır.
  - **Kod kuralları:** Kod 10 dakika geçerlidir ve tek kullanımlıktır. Kod **5 kez yanlış** girilirse giriş iptal edilir, kişi ana sayfaya (`index.html`) yönlendirilir ve o adresten 15 dakika giriş yapılamaz.
  - **Kilitlenme durumu:** E-posta sunucusu bozulur ve kimse giremezse, sunucuda `data/mail.json` dosyası silinerek doğrulama kapatılabilir.
- Hesaplar `data/admin.json` dosyasında saklanır, şifreler scrypt ile özetlenir.

### Engellenen IP'ler (fail2ban)

Panel → **Engellenen IP'ler** bölümünde iki liste vardır:
- **fail2ban:** Linux sunucuda `fail2ban-client status` ile her jail'de engellenen IP'ler listelenir. Engeller tek tek ya da jail başına toplu olarak kaldırılabilir (`fail2ban-client set <jail> unbanip <ip>`).
- **Sitenin kendi engelleri:** Hatalı giriş, giriş kodu, kayıt formu, iletişim formu ve galeri yükleme sınırları yüzünden geçici olarak engellenen IP'ler. Bu engeller de buradan kaldırılabilir.

fail2ban root yetkisi ister. Sunucu root olarak çalışmıyorsa `FAIL2BAN_SUDO=1` verin ve yalnızca bu komuta izin veren bir sudo kuralı ekleyin (`node` yerine sunucuyu çalıştıran kullanıcıyı yazın):

```
# /etc/sudoers.d/dagcilik  (visudo -f /etc/sudoers.d/dagcilik)
node ALL=(root) NOPASSWD: /usr/bin/fail2ban-client status, /usr/bin/fail2ban-client status *, /usr/bin/fail2ban-client set * unbanip *
```

fail2ban kurulu değilse (örneğin Windows'ta) panel bunu bildirir; sitenin kendi engelleri yine çalışır.

### E-posta (iletişim formu ve giriş kodları)

E-posta hesabı panelden yönetilir: **E-posta Ayarları** bölümü.
- Bu bölümde SMTP sunucusu, port, bağlantı güvenliği, kullanıcı adı, şifre ve gönderen adresi görülür ve düzenlenir. Ayarlar silinebilir ve deneme e-postası gönderilebilir.
- Şifre `data/mail.json` içinde **şifreli** saklanır ve tarayıcıya hiç gönderilmez. Kaydederken şifre alanı boş bırakılırsa kayıtlı şifre korunur.
- Gmail için bir **uygulama şifresi** kullanın. Port 465 TLS, port 587 STARTTLS kullanır.
- Komut satırından da ayarlanabilir: `node server.js --set-mail smtp.gmail.com 465 kulup@gmail.com UYGULAMA_SIFRESI`. Şifre, sunucu açılınca şifrelenir.

### Ortam değişkenleri

| Değişken | Açıklama |
|---|---|
| `PORT` | Sunucu portu (varsayılan `8080`) |
| `HOST` | Dinlenecek adres (varsayılan yalnızca bu bilgisayar; sunucuda `0.0.0.0`) |
| `PUBLIC_URL` | Sitenin genel adresi; QR kodları bu adrese yönlenir |
| `SECURE_COOKIE` | HTTPS arkasında `1` yapın |
| `TC_KEY` | T.C. şifreleme anahtarı (64 karakter hex). Verilmezse `data/secret.key` kullanılır |
| `FAIL2BAN_CLIENT` | fail2ban-client komutunun yolu (varsayılan `fail2ban-client`) |
| `FAIL2BAN_SUDO` | `1` ise komut `sudo -n` ile çalıştırılır (sunucu root değilse) |
| `DATA_DIR` | Özel verilerin klasörü (varsayılan `data/`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | `data/mail.json` dosyasındaki e-posta ayarlarının yerine geçer |

> **Not:** Katılımcıların QR kodla fotoğraf yükleyebilmesi ve form doldurabilmesi için sunucunun internetten erişilebilir olması gerekir. Sunucuyu HTTPS arkasında `HOST=0.0.0.0`, `SECURE_COOKIE=1` ve `PUBLIC_URL=https://alan-adiniz` ile çalıştırın.

### Yalnızca statik yayın

Herkese açık sayfalar sunucu olmadan da çalışır. Klasör (`data/`, `server.js` ve `server/` hariç) herhangi bir statik sunucuya yüklenebilir. Ancak bu durumda kayıt formu, QR ile fotoğraf yükleme ve iletişim formu çalışmaz.

---

## 📁 Proje yapısı

```
index.html                 Ana sayfa
faaliyetler.html           Faaliyet kartları ve detay penceresi
kayit.html, kayitlarim.html  Faaliyet katılım formu, katılımcının kendi kayıtları
icerik.html                Kurullar, haberler, blog, kurumsal sayfalar
galeri.html, yukle.html    Faaliyet albümleri, QR ile fotoğraf yükleme
login.html                 Yönetim paneli girişi
admin.html                 Yönetim paneli (iskelet: menü + bölümleri yükler)
server.js                  Sunucuyu başlatır (kod server/ klasöründe)

admin/                     Panel bölümlerinin HTML'i, her bölüm ayrı dosya
  events.html                Faaliyetler      registrations.html  Katılımcılar
  equipment.html             Ekipmanlar       messages.html       Mesajlar
  files.html                 Dosyalar         gallery.html        Galeri
  mail.html                  E-posta Ayarları bans.html           Engellenen IP'ler
  admins.html                Yöneticiler      content.html        Diğer bölümler (şemadan)

css/style.css              Tüm stiller
js/
  common/                  Her sayfada ortak: i18n.js (çeviriler), main.js (dil, menü,
                           iletişim formu), image-resize.js (fotoğraf küçültme)
  pages/                   Sayfa betikleri: events.js (faaliyetler.html), register.js (kayit.html),
                           my-registrations.js, content.js (icerik.html), gallery.js,
                           upload.js (yukle.html), login.js
  admin/                   Panel betikleri, admin/*.html bölümleriyle aynı adlarla;
                           loader.js bölümleri ve betikleri yükler
  vendor/qrcode.js         QR kütüphanesi
  content-schema.js        Bölüm/alan tanımları (panel ve sunucu ortak kullanır)
  events-data.js           Faaliyet verileri       ┐
  content-data.js          Diğer bölümlerin verisi ├ panel tarafından yazılır
  gallery-data.js          Yayınlanan fotoğraflar  ┘

server/                    Sunucu (bağımlılık yok, hiçbir zaman dışarıya sunulmaz)
  app.js                   HTTP sunucusu, açılış görevleri, saatlik temizlik
  router.js                Hangi /api/… adresine hangi modülün cevap verdiği
  static.js                Sayfa ve dosyaların sunulması (izin listesi)
  config.js, cli.js        Ayarlar (ortam değişkenleri), komut satırı (--set-mail)
  lib/                     Ortak yardımcılar: http, doğrulama, dosya yazma/yedek,
                           şifreleme, hız sınırları, SMTP istemcisi
  auth/                    Hesaplar, oturumlar, giriş (e-posta kodu), Yöneticiler,
                           kurul üyelerinin panel erişimi
  modules/                 Panel bölümlerinin API'si: events (Faaliyetler), registrations
                           (kayıt formu, Kayıtlarım, Katılımcılar), participants (form dışı
                           katılımcılar), equipment, gallery, content, uploads, files,
                           messages, mail, bans

data/                      Özel veriler (git'e girmez)
```

Yeni bir bölüm ya da alan eklemek için `js/content-schema.js` dosyasını düzenlemek yeterlidir. Panel formları da sunucu tarafındaki doğrulama da bu dosyayı okur.

Kendi ekranı olan yeni bir panel bölümü için: `admin/<ad>.html` (HTML), `js/admin/<ad>.js` (panel betiği) ve gerekiyorsa `server/modules/<ad>.js` (API) ekleyin; bölümü `js/admin/loader.js`, `js/content-schema.js` (`ADMIN_MENU`), `js/admin/content.js` (`CUSTOM` ve alanın gösterilmesi) ve `server/router.js` listelerine yazın.

### Yeni çeviri eklemek
1. Anahtarı `js/common/i18n.js` içinde hem `tr` hem `en` altına ekleyin.
2. HTML'de kullanın: `<p data-i18n="anahtar.adi">Türkçe metin</p>`

---

## 🙏 Teşekkürler

- QR kodları [qrcode-generator](https://www.npmjs.com/package/qrcode-generator) 1.4.4 (Kazuhiko Arase, MIT lisansı) ile çizilir.

> Zirve yükseklikleri ve sezon bilgileri genel bilgilerdir. Tırmanıştan önce güncel koşulları ve izin kurallarını kontrol edin.
