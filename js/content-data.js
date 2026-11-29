// Site içerikleri (yönetim paneli bölümleri). admin.html (node server.js) bu dosyayı yeniden yazar.
// Alanların açıklaması: js/content-schema.js. Kurul üyelerinin telefon ve e-postaları şifrelidir (enc:v1:…).
const siteContent = {
  "board": [
    {
      "id": "b1f471bcbd",
      "name": "Mehmet Kaya",
      "role": {
        "tr": "Başkan Yardımcısı",
        "en": "Vice President"
      },
      "photo": "img/icerik/ekran-goruntusu-2026-11-29-140606-mx1wwgvx.jpg",
      "phone": "enc:v1:AkeO5eV2cEDjsVga:m+Ytl23ZFJnyhsVlUBvnAg==:ryBI3k3NC802X+BI49RUxg==",
      "email": "enc:v1:mzPGiM/VHGm7tV2J:+XvrRisuqejynm7Q4WpZHg==:sy9qLAWNfcEwi8G3fgUYHUtXK2q0qQA=",
      "bio": {
        "tr": [
          "Kaya tırmanışı ve arama kurtarma alanında 15 yıllık deneyime sahip."
        ],
        "en": [
          "15 years of experience in rock climbing and search and rescue."
        ]
      }
    },
    {
      "id": "e5a6285141",
      "name": "Ayşe Demir",
      "role": {
        "tr": "Başkan",
        "en": "President"
      },
      "photo": "img/icerik/ornek-kisi-1.svg",
      "phone": "enc:v1:Q81z5R878CuBt0xy:BdtfDijoFzVONINrbhlmVg==:3098/8qJxkbTaFYcVD5Wuw==",
      "email": "enc:v1:rZg0O5dzx1VIFlRG:qW4g3RRx1vSKQURQ4HV4YA==:W2xiBYSMIOgohvsdzOwiKr3V",
      "bio": {
        "tr": [
          "2005 yılından beri dağcılık yapıyor; Ağrı, Erciyes ve Kaçkar zirvelerine tırmandı.",
          "TDF lisanslı dağcılık eğitmeni ve kulübün kurucu üyelerinden."
        ],
        "en": [
          "Has been mountaineering since 2005 and has climbed Ararat, Erciyes and Kaçkar.",
          "Licensed TDF mountaineering instructor and a founding member of the club."
        ]
      }
    },
    {
      "id": "e206e0c81f",
      "name": "Elif Şahin",
      "role": {
        "tr": "Genel Sekreter",
        "en": "General Secretary"
      },
      "phone": "enc:v1:RhTcsgyRfR2KYnxU:xknZ21TjeJZybd3P9nc/bQ==:q91apw/KDY+KLoxm2M/HOQ==",
      "email": "enc:v1:/MTCLdu0w+qX+0J1:dIZXlSdUhfkXUAWzMoihew==:Z4zu3AmwNpsM9u22hwaMainUvIQ=",
      "bio": {
        "tr": [
          "Kulübün yazışmalarını, üyelik işlemlerini ve faaliyet duyurularını yürütüyor."
        ],
        "en": [
          "Runs the club's correspondence, memberships and activity announcements."
        ]
      }
    },
    {
      "id": "640f011c7d",
      "name": "Burak Öztürk",
      "role": {
        "tr": "Sayman",
        "en": "Treasurer"
      },
      "email": "enc:v1:PbCRt2RcekaJOhMb:Z9M5GhStAW8GJ5fzT0oEPQ==:nWzWuOxF2UooqqBhOwvpkwE5",
      "bio": {
        "tr": [
          "Mali işlerden ve ekipman envanterinden sorumlu."
        ],
        "en": [
          "Responsible for finances and the gear inventory."
        ]
      }
    },
    {
      "id": "bb3aa82639",
      "name": "Zeynep Arslan",
      "role": {
        "tr": "Yönetim Kurulu Üyesi",
        "en": "Board Member"
      },
      "bio": {
        "tr": [
          "Doğa yürüyüşü rotalarının planlanmasını koordine ediyor."
        ],
        "en": [
          "Coordinates the planning of hiking routes."
        ]
      }
    }
  ],
  "audit": [
    {
      "id": "9c3a4aaf7d",
      "name": "Hasan Çelik",
      "role": {
        "tr": "Denetim Kurulu Başkanı",
        "en": "Chair of the Audit Board"
      },
      "photo": "img/icerik/ornek-kisi-3.svg",
      "email": "enc:v1:6enW49l6A0A0PsZn:y88Um4/cQYfAjFZhVPFQ+w==:xJ3DC3vyQ8aTpWU039j0wPk8iQ==",
      "bio": {
        "tr": [
          "Mali müşavir; derneğin hesaplarını yılda iki kez denetler."
        ],
        "en": [
          "Certified accountant; audits the association's accounts twice a year."
        ]
      }
    },
    {
      "id": "be5b518837",
      "name": "Selin Aydın",
      "role": {
        "tr": "Denetim Kurulu Üyesi",
        "en": "Audit Board Member"
      },
      "phone": "enc:v1:fVfyDsjyZLvdRNM+:bYdq/QcxbXOwfEDtlEFrTg==:YXDXk8aNit4pzU+Q6kgcGg=="
    },
    {
      "id": "e61ba66613",
      "name": "Okan Yıldız",
      "role": {
        "tr": "Denetim Kurulu Üyesi",
        "en": "Audit Board Member"
      },
      "bio": {
        "tr": [
          "2015'ten beri kulüp üyesi."
        ],
        "en": [
          "Club member since 2015."
        ]
      }
    }
  ],
  "technical": [
    {
      "id": "5639f9bbf9",
      "name": "Murat Koç",
      "role": {
        "tr": "Teknik Sorumlu",
        "en": "Technical Director"
      },
      "photo": "img/icerik/ornek-kisi-2.svg",
      "phone": "enc:v1:zUEVcoPu7i7p39MU:MpoLPKleEWJMTRou1bsumA==:RLKx4XIIdEeZI8rnVZjJow==",
      "email": "enc:v1:37pCMdqJz9HeJ9nf:79DLUVH2uddywLmYY6jAWA==:5oSb37JcjP3jPD1HA7PTv4w2",
      "bio": {
        "tr": [
          "Tüm faaliyetlerin rota, risk ve ekipman planlamasından sorumlu.",
          "Kış dağcılığı ve çığ güvenliği eğitmeni."
        ],
        "en": [
          "Responsible for route, risk and gear planning for all activities.",
          "Winter mountaineering and avalanche safety instructor."
        ]
      }
    },
    {
      "id": "e27a928856",
      "name": "Deniz Aksoy",
      "role": {
        "tr": "Kaya Tırmanış Eğitmeni",
        "en": "Rock Climbing Instructor"
      },
      "email": "enc:v1:s3uhfjAFxitXbYfh:hPqK0wliVGhbEdxLv/QKsQ==:f6RbbQjw8K/QPoLUu8v0zQ==",
      "bio": {
        "tr": [
          "Spor ve geleneksel tırmanış eğitimlerini veriyor."
        ],
        "en": [
          "Teaches sport and traditional climbing courses."
        ]
      }
    },
    {
      "id": "7690b338cd",
      "name": "Cem Erdem",
      "role": {
        "tr": "Arama Kurtarma Sorumlusu",
        "en": "Search and Rescue Lead"
      },
      "phone": "enc:v1:I6rwQdHhED2+DlP1:WiaP/OJIh4dl0DPczlLevw==:oT27uNhGqlx2A63gL+PjyQ==",
      "bio": {
        "tr": [
          "AFAD gönüllüsü; ip teknikleri ve kurtarma eğitmeni."
        ],
        "en": [
          "AFAD volunteer; rope techniques and rescue instructor."
        ]
      }
    },
    {
      "id": "aa8ec8d514",
      "name": "Gamze Tekin",
      "role": {
        "tr": "İlk Yardım Eğitmeni",
        "en": "First Aid Instructor"
      },
      "photo": "img/icerik/ornek-kisi-1.svg",
      "bio": {
        "tr": [
          "Hemşire; doğada ilk yardım eğitimlerini yürütüyor."
        ],
        "en": [
          "Nurse; runs wilderness first aid courses."
        ]
      }
    }
  ],
  "news": [
    {
      "id": "5e81e8b1a7",
      "title": {
        "tr": "Kış sezonu faaliyet takvimi yayınlandı",
        "en": "Winter season activity calendar published"
      },
      "date": "2026-11-25",
      "image": "img/icerik/ornek-takvim.svg",
      "summary": {
        "tr": "Aralık–Mart dönemi zirve, eğitim ve kamp faaliyetlerimiz Faaliyetler sayfasında.",
        "en": "Our summit, training and camping activities for December–March are on the Activities page."
      },
      "body": {
        "tr": [
          "Kış sezonunda toplam 12 faaliyet planladık: 5 zirve tırmanışı, 4 eğitim ve 3 kış kampı.",
          "Kış faaliyetlerine katılım için temel kış ekipmanı zorunludur. Ayrıntılar her faaliyetin detay sayfasında yer alıyor."
        ],
        "en": [
          "We have planned 12 activities for the winter: 5 summit climbs, 4 courses and 3 winter camps.",
          "Basic winter gear is required for winter activities. Details are on each activity's page."
        ]
      }
    },
    {
      "id": "d125e5be7f",
      "title": {
        "tr": "Spil Dağı'nda patika temizliği yaptık",
        "en": "We cleaned the trails on Mount Spil"
      },
      "date": "2026-11-12",
      "image": "img/icerik/ornek-patika.svg",
      "summary": {
        "tr": "32 gönüllüyle 8 km'lik patikadan 60 kg atık topladık.",
        "en": "With 32 volunteers we collected 60 kg of waste along 8 km of trail."
      },
      "body": {
        "tr": [
          "Spil Dağı Milli Parkı yönetimiyle birlikte düzenlenen etkinlikte patikalardaki işaretler de yenilendi.",
          "Katılan tüm gönüllülerimize teşekkür ederiz."
        ],
        "en": [
          "During the event, organised with the Spil Mountain National Park, the trail markers were also renewed.",
          "Thank you to all our volunteers."
        ]
      }
    },
    {
      "id": "853a91d7b7",
      "title": {
        "tr": "Temel dağcılık eğitimi sertifika töreni",
        "en": "Basic mountaineering course certificate ceremony"
      },
      "date": "2026-09-30",
      "image": "img/icerik/ornek-sertifika.svg",
      "summary": {
        "tr": "Eğitimi başarıyla tamamlayan 18 kursiyer sertifikalarını aldı.",
        "en": "18 trainees who completed the course received their certificates."
      },
      "body": {
        "tr": [
          "Altı hafta süren eğitimde harita-pusula, ip teknikleri, kamp ve ilk yardım konuları işlendi."
        ],
        "en": [
          "The six-week course covered map and compass, rope techniques, camping and first aid."
        ]
      }
    },
    {
      "id": "4daab7a661",
      "title": {
        "tr": "Kulübümüze 25 yeni üye katıldı",
        "en": "25 new members joined our club"
      },
      "date": "2026-10-20",
      "image": "img/icerik/ornek-uyeler.svg",
      "summary": {
        "tr": "Sonbahar döneminde aramıza katılan üyelerimize hoş geldiniz diyoruz.",
        "en": "A warm welcome to the members who joined us this autumn."
      },
      "body": {
        "tr": [
          "Yeni üyelerimiz için tanışma toplantısı ve kolay bir tanışma yürüyüşü düzenledik."
        ],
        "en": [
          "We held a welcome meeting and an easy introductory hike for our new members."
        ]
      }
    }
  ],
  "films": [
    {
      "id": "8cba67c358",
      "title": "Free Solo",
      "year": 2018,
      "director": "Jimmy Chin, Elizabeth Chai Vasarhelyi",
      "image": "img/icerik/maninpageicon-mx28psgx.jpg",
      "summary": {
        "tr": "Alex Honnold'un El Capitan'a ipsiz tırmanışını anlatan, Oscar ödüllü belgesel.",
        "en": "Oscar-winning documentary about Alex Honnold's rope-free ascent of El Capitan."
      },
      "link": "https://www.youtube.com/results?search_query=Free+Solo+trailer"
    },
    {
      "id": "3943736278",
      "title": "Touching the Void",
      "year": 2003,
      "director": "Kevin Macdonald",
      "image": "img/icerik/ornek-film-2.svg",
      "summary": {
        "tr": "Peru And Dağları'nda yaşanan inanılmaz bir hayatta kalma hikâyesi.",
        "en": "An incredible survival story from the Peruvian Andes."
      },
      "link": "https://www.youtube.com/results?search_query=Touching+the+Void+trailer"
    },
    {
      "id": "82506b690b",
      "title": "The Dawn Wall",
      "year": 2017,
      "director": "Josh Lowell, Peter Mortimer",
      "image": "img/icerik/ornek-film-3.svg",
      "summary": {
        "tr": "El Capitan'ın en zor duvarının serbest tırmanışı ve bir dostluğun hikâyesi.",
        "en": "The free climb of El Capitan's hardest wall and the story of a friendship."
      },
      "link": "https://www.youtube.com/results?search_query=The+Dawn+Wall+trailer"
    },
    {
      "id": "3950841904",
      "title": "Meru",
      "year": 2015,
      "director": "Jimmy Chin, Elizabeth Chai Vasarhelyi",
      "image": "img/icerik/ornek-film-4.svg",
      "summary": {
        "tr": "Himalayalar'daki Shark's Fin rotasına yapılan zorlu tırmanış.",
        "en": "The demanding climb of the Shark's Fin route in the Himalayas."
      },
      "link": "https://www.youtube.com/results?search_query=Meru+documentary+trailer"
    }
  ],
  "articles": [
    {
      "id": "b935adfe6e",
      "title": {
        "tr": "Katmanlı giyim: üç katman kuralı",
        "en": "Layering: the three-layer rule"
      },
      "date": "2026-10-28",
      "image": "img/icerik/ornek-katman.svg",
      "summary": {
        "tr": "Dağda sıcak ve kuru kalmanın sırrı doğru katmanlarda.",
        "en": "The secret to staying warm and dry in the mountains is the right layers."
      },
      "body": {
        "tr": [
          "İç katman teri uzaklaştırır, orta katman ısıyı tutar, dış katman rüzgâr ve yağmurdan korur.",
          "Pamuklu giysilerden kaçının: ıslandığında kurumaz ve ısı kaybına yol açar."
        ],
        "en": [
          "The base layer wicks sweat, the mid layer keeps heat in and the shell protects from wind and rain.",
          "Avoid cotton: it does not dry when wet and causes heat loss."
        ]
      },
      "author": "Gamze Tekin"
    },
    {
      "id": "d7cf8f6fa4",
      "title": {
        "tr": "Yeni başlayanlar için ilk zirve rehberi",
        "en": "A first-summit guide for beginners"
      },
      "date": "2026-11-18",
      "image": "img/icerik/ornek-ilk-zirve.svg",
      "summary": {
        "tr": "İlk zirveniz için rota seçimi, hazırlık ve güvenlik ipuçları.",
        "en": "Route choice, preparation and safety tips for your first summit."
      },
      "body": {
        "tr": [
          "İlk zirve için 2.000 metrenin altında, işaretli bir rota seçin ve mutlaka deneyimli bir grupla gidin.",
          "Bir gün önce hava durumunu kontrol edin, rotanızı ve dönüş saatinizi birine bildirin.",
          "Yanınıza en az 2 litre su, enerji verici yiyecek, yedek giysi ve kafa lambası alın."
        ],
        "en": [
          "For your first summit, choose a marked route below 2,000 m and always go with an experienced group.",
          "Check the weather the day before and tell someone your route and return time.",
          "Take at least 2 litres of water, energy food, spare clothes and a headlamp."
        ]
      },
      "author": "Murat Koç"
    },
    {
      "id": "7c8edabbe7",
      "title": {
        "tr": "Kaya tırmanışında temel düğümler",
        "en": "Basic knots for rock climbing"
      },
      "date": "2026-10-05",
      "image": "img/icerik/ornek-dugum.svg",
      "summary": {
        "tr": "Her tırmanıcının bilmesi gereken dört düğüm.",
        "en": "Four knots every climber should know."
      },
      "body": {
        "tr": [
          "Sekiz düğümü, ayarlı sekiz, prusik ve mastar bağı en sık kullanılan düğümlerdir.",
          "Düğümleri önce yerde, bir eğitmen eşliğinde tekrar tekrar çalışın."
        ],
        "en": [
          "The figure eight, figure eight on a bight, prusik and clove hitch are the most used knots.",
          "Practise them on the ground, again and again, with an instructor."
        ]
      },
      "author": "Deniz Aksoy"
    }
  ],
  "gear": [
    {
      "id": "9a9427c166",
      "title": {
        "tr": "Su geçirmez mont",
        "en": "Waterproof shell jacket"
      },
      "category": "clothing",
      "image": "img/icerik/ornek-mont.svg",
      "summary": {
        "tr": "Rüzgâr ve yağmura karşı dış katman.",
        "en": "Outer layer against wind and rain."
      },
      "body": {
        "tr": [
          "Nefes alabilen membranlı, kapüşonlu ve koltuk altı havalandırmalı modelleri tercih edin."
        ],
        "en": [
          "Choose a breathable membrane with a hood and underarm vents."
        ]
      },
      "link": "https://example.com/ekipman/mont"
    },
    {
      "id": "95c6464d34",
      "title": {
        "tr": "Dağ botu",
        "en": "Mountaineering boots"
      },
      "category": "footwear",
      "image": "img/icerik/ornek-bot.svg",
      "summary": {
        "tr": "Bileği destekleyen, su geçirmez bot.",
        "en": "Waterproof boots with ankle support."
      },
      "body": {
        "tr": [
          "Kış tırmanışları için krampon uyumlu sert tabanlı bot gerekir. Yeni botları faaliyetten önce mutlaka alıştırın."
        ],
        "en": [
          "Winter climbs need stiff, crampon-compatible boots. Always break in new boots before an activity."
        ]
      }
    },
    {
      "id": "aa70437cc2",
      "title": {
        "tr": "Kask",
        "en": "Helmet"
      },
      "category": "technical",
      "image": "img/icerik/ornek-kask.svg",
      "summary": {
        "tr": "Kaya ve buz tırmanışında zorunlu.",
        "en": "Required for rock and ice climbing."
      },
      "body": {
        "tr": [
          "UIAA veya CE EN 12492 sertifikalı, başınıza tam oturan bir kask seçin."
        ],
        "en": [
          "Choose a UIAA or CE EN 12492 certified helmet that fits well."
        ]
      },
      "link": "https://example.com/ekipman/kask"
    },
    {
      "id": "9e0ef883da",
      "title": {
        "tr": "Dört mevsim çadır",
        "en": "Four-season tent"
      },
      "category": "camping",
      "image": "img/icerik/ornek-cadir.svg",
      "summary": {
        "tr": "Kar ve sert rüzgâra dayanıklı kamp çadırı.",
        "en": "A tent that stands up to snow and strong wind."
      },
      "body": {
        "tr": [
          "Alçak profilli, çift duvarlı ve sağlam direkli modeller kış kampları için uygundur."
        ],
        "en": [
          "Low-profile, double-wall tents with strong poles suit winter camps."
        ]
      }
    },
    {
      "id": "19de1f1a5c",
      "title": {
        "tr": "İlk yardım çantası",
        "en": "First aid kit"
      },
      "category": "safety",
      "image": "img/icerik/ornek-ilkyardim.svg",
      "summary": {
        "tr": "Her grupta en az bir tane bulunmalı.",
        "en": "Every group needs at least one."
      },
      "body": {
        "tr": [
          "Bandaj, steril gazlı bez, elastik sargı, ağrı kesici, yara bandı ve acil durum battaniyesi içermeli."
        ],
        "en": [
          "It should contain bandages, sterile gauze, an elastic bandage, painkillers, plasters and an emergency blanket."
        ]
      }
    },
    {
      "id": "74b9728912",
      "title": {
        "tr": "Kafa lambası",
        "en": "Headlamp"
      },
      "category": "other",
      "image": "img/icerik/ornek-lamba.svg",
      "summary": {
        "tr": "Erken başlayan ve geç biten faaliyetler için.",
        "en": "For activities that start early or end late."
      },
      "body": {
        "tr": [
          "Yanınıza mutlaka yedek pil alın."
        ],
        "en": [
          "Always carry spare batteries."
        ]
      },
      "link": "https://example.com/ekipman/kafa-lambasi"
    },
    {
      "id": "f99824a508",
      "title": {
        "tr": "kaz tüyü mont",
        "en": ""
      },
      "category": "clothing",
      "image": "img/icerik/mont1-mx29da6r.jpg",
      "summary": {
        "tr": "asdasd",
        "en": ""
      },
      "body": {
        "tr": [
          "asfdasdasdas"
        ],
        "en": []
      },
      "link": "https://www.k2outdoor.com.tr/kategori/kaz-tuyu-ve-elyaf-kiyafetler"
    }
  ],
  "reports": [
    {
      "id": "f805d83e2f",
      "title": {
        "tr": "Sultan Şelalesi Doğa Yürüyüşü Raporu",
        "en": "Sultan Waterfall Nature Walk Report"
      },
      "date": "2026-11-09",
      "image": "img/icerik/ornek-sultan.svg",
      "summary": {
        "tr": "34 katılımcıyla 9 km'lik şelale rotası 4 saatte tamamlandı.",
        "en": "34 participants completed the 9 km waterfall route in 4 hours."
      },
      "body": {
        "tr": [
          "Sabah 08:00'de Manisa'dan hareket ettik; yürüyüşe 09:30'da başladık.",
          "Hava açık ve serindi; rota boyunca herhangi bir sakatlık yaşanmadı.",
          "Fotoğraflar galeride yer alıyor."
        ],
        "en": [
          "We left Manisa at 8 am and started walking at 9:30.",
          "The weather was clear and cool; there were no injuries along the route.",
          "Photos are in the gallery."
        ]
      },
      "location": "Spil Dağı Milli Parkı, Manisa",
      "link": "http://localhost:8080/galeri.html?e=1e55569bea"
    },
    {
      "id": "04a45a61ec",
      "title": {
        "tr": "Bozdağ Zirve Faaliyeti Raporu",
        "en": "Bozdağ Summit Activity Report"
      },
      "date": "2026-10-19",
      "image": "img/icerik/ornek-bozdag.svg",
      "summary": {
        "tr": "14 üyemizle 2.157 m'lik zirveye ulaştık.",
        "en": "14 of our members reached the 2,157 m summit."
      },
      "body": {
        "tr": [
          "Zirve tırmanışı 6 saat, iniş 3 saat sürdü.",
          "Zirvede kısa bir anma töreni yapıldı."
        ],
        "en": [
          "The ascent took 6 hours and the descent 3 hours.",
          "A short commemoration was held on the summit."
        ]
      },
      "location": "Bozdağ, İzmir",
      "link": "https://example.com/raporlar/bozdag.pdf"
    },
    {
      "id": "bc8e1b7960",
      "title": {
        "tr": "Uludağ Kış Kampı Raporu",
        "en": "Uludağ Winter Camp Report"
      },
      "date": "2026-02-16",
      "image": "img/icerik/ornek-kamp.svg",
      "summary": {
        "tr": "İki gecelik kış kampında kar sığınağı yapımı ve çığ güvenliği çalışıldı.",
        "en": "During the two-night winter camp we practised snow shelters and avalanche safety."
      },
      "body": {
        "tr": [
          "Kampa 20 üye katıldı; gece sıcaklığı -12 °C'ye kadar düştü."
        ],
        "en": [
          "20 members joined the camp; night temperatures dropped to -12 °C."
        ]
      },
      "location": "Uludağ, Bursa"
    }
  ],
  "contact": [
    {
      "id": "31b34c8d19",
      "type": "instagram",
      "label": {
        "tr": "Instagram",
        "en": "Instagram"
      },
      "value": "https://www.instagram.com/manisadagcilik/"
    },
    {
      "id": "f7d3c32c2f",
      "type": "web",
      "label": {
        "tr": "Türkiye Dağcılık Federasyonu – Manisa",
        "en": "Turkish Mountaineering Federation – Manisa"
      },
      "value": "https://tdf.tr/tag/manisa/"
    },
    {
      "id": "69838641e5",
      "type": "address",
      "label": {
        "tr": "Kulüp lokali",
        "en": "Club room"
      },
      "value": "Örnek Mah. Spil Cad. No: 1, Şehzadeler / Manisa"
    },
    {
      "id": "f3c17591e9",
      "type": "phone",
      "label": {
        "tr": "Kulüp telefonu",
        "en": "Club phone"
      },
      "value": "0(236) 000 00 00"
    },
    {
      "id": "08c1c1e804",
      "type": "facebook",
      "label": {
        "tr": "Facebook",
        "en": "Facebook"
      },
      "value": "https://www.facebook.com/manisaspildagcilik/"
    },
    {
      "id": "ba85a485c7",
      "type": "whatsapp",
      "label": {
        "tr": "WhatsApp bilgi hattı",
        "en": "WhatsApp info line"
      },
      "value": "0(500) 000 00 09"
    },
    {
      "id": "7ec804f84e",
      "type": "email",
      "label": {
        "tr": "E-posta",
        "en": "Email"
      },
      "value": "kadriyecoer@gmail.com"
    },
    {
      "id": "4b0a474d1c",
      "type": "hours",
      "label": {
        "tr": "Lokal açık saatleri",
        "en": "Club room hours"
      },
      "value": "Hafta içi 19:00–21:00, Cumartesi 10:00–14:00"
    },
    {
      "id": "f64f549ff9",
      "type": "other",
      "label": {
        "tr": "Dernek kütük numarası",
        "en": "Association registry number"
      },
      "value": "45-000-000 (örnek)"
    }
  ],
  "homeHero": [
    {
      "id": "41500b3276",
      "image": "img/icerik/maninpageicon-mx28ktea.jpg",
      "title": {
        "tr": "Faliyetlerimiz",
        "en": "The road to the summit starts here"
      },
      "subtitle": {
        "tr": "Faliyetlere  katılım için",
        "en": "Explore Türkiye's mountains, climb safely and respect nature."
      },
      "buttonText": {
        "tr": "Faliyetler",
        "en": "Explore the peaks"
      },
      "buttonLink": "http://localhost:8080/faaliyetler.html"
    }
  ],
  "homeAbout": [
    {
      "id": "a18396be83",
      "title": {
        "tr": "Hakkında",
        "en": "About"
      },
      "body": {
        "tr": [
          "Dağcılık; yalnızca sarp kayalıklara tırmanmak, dondurucu rüzgârlara göğüs germek ya da binlerce metre yüksekliğe ulaşmaktan ibaret değildir. O, şehrin gürültüsünden sıyrılıp doğanın en saf ve en görkemli hâliyle baş başa kalma sanatıdır. Her adımda insanın kendi fiziksel ve zihinsel sınırlarını yeniden keşfettiği, sabrı ve dayanıklılığı öğrendiği derin bir içsel yolculuktur. Zirveye giden patikada atılan her adım; ekip ruhunu, birbirine koşulsuz güvenmeyi ve doğaya duyulan derin saygıyı pekiştirir. Dağcılıkta asıl hedef hiçbir zaman sadece en tepeye ulaşmak değil, o yolda değişen insanı tanımak ve doğayla uyum içinde var olabilmektir. Bulutların üzerine çıkıldığında hissedilen o eşsiz özgürlük duygusu, verilen tüm emeklerin ve aşılan her zorluğun en anlamlı karşılığıdır."
        ],
        "en": [
          "Mountaineering is a sport that takes endurance, planning and teamwork. This site offers peak information, safety rules and gear advice for everyone from beginners to experienced climbers."
        ]
      }
    }
  ],
  "safety": [
    {
      "id": "ae8fce27e9",
      "text": {
        "tr": "Asla yalnız tırmanmayın; rotanızı ve dönüş saatinizi birine bildirin.",
        "en": "Never climb alone; tell someone your route and expected return time."
      }
    },
    {
      "id": "55596ee920",
      "text": {
        "tr": "Hava durumunu takip edin ve kötüleşirse geri dönmekten çekinmeyin.",
        "en": "Watch the weather, and don't hesitate to turn back if it worsens."
      }
    },
    {
      "id": "38c998bd69",
      "text": {
        "tr": "Yükseklik hastalığına karşı yavaş yükselin ve aklimatize olun.",
        "en": "Ascend slowly and acclimatize to prevent altitude sickness."
      }
    },
    {
      "id": "efb5e37add",
      "text": {
        "tr": "Bol su için, enerji verici yiyecekler taşıyın.",
        "en": "Drink plenty of water and carry high-energy food."
      }
    },
    {
      "id": "cdf13cc261",
      "text": {
        "tr": "Acil durumlar için 112'yi arayın; ilk yardım çantasını yanınızdan ayırmayın.",
        "en": "Call 112 in an emergency, and always carry a first aid kit."
      }
    }
  ],
  "basicGear": [
    {
      "id": "dbad28a5d0",
      "text": {
        "tr": "Su geçirmez dağ botu",
        "en": "Waterproof mountaineering boots"
      }
    },
    {
      "id": "8f2425688d",
      "text": {
        "tr": "Katmanlı giyim ve rüzgarlık",
        "en": "Layered clothing and a windbreaker"
      }
    },
    {
      "id": "d011eea855",
      "text": {
        "tr": "Kask, emniyet kemeri ve ip",
        "en": "Helmet, harness and rope"
      }
    },
    {
      "id": "70845f75f8",
      "text": {
        "tr": "Kazma ve krampon (karlı rotalar için)",
        "en": "Ice axe and crampons (for snowy routes)"
      }
    },
    {
      "id": "3d9b637cc6",
      "text": {
        "tr": "Kafa lambası ve yedek pil",
        "en": "Headlamp and spare batteries"
      }
    },
    {
      "id": "66fe6f99b7",
      "text": {
        "tr": "Harita, pusula ve GPS",
        "en": "Map, compass and GPS"
      }
    },
    {
      "id": "900eb272ba",
      "text": {
        "tr": "Güneş gözlüğü ve güneş kremi",
        "en": "Sunglasses and sunscreen"
      }
    },
    {
      "id": "0ced9d227f",
      "text": {
        "tr": "İlk yardım çantası",
        "en": "First aid kit"
      }
    },
    {
      "id": "4e96dbaa37",
      "text": {
        "tr": "batonlar",
        "en": ""
      }
    }
  ],
  "announcements": [
    {
      "id": "69bae8bbbc",
      "title": {
        "tr": "2027 yılı üyelik aidatları",
        "en": "2027 membership fees"
      },
      "date": "2026-11-20",
      "image": "img/icerik/ornek-duyuru.svg",
      "summary": {
        "tr": "2027 yılı aidatlarının 31 Ocak'a kadar ödenmesi gerekmektedir.",
        "en": "2027 membership fees are due by 31 January."
      },
      "body": {
        "tr": [
          "Aidatlarınızı dernek hesabına veya kulüp lokalinde ödeyebilirsiniz.",
          "Aidatını ödemeyen üyeler üyelere özel faaliyetlere katılamaz."
        ],
        "en": [
          "You can pay by bank transfer or at the club room.",
          "Members who have not paid cannot join members-only activities."
        ]
      }
    },
    {
      "id": "a986e5d61b",
      "title": {
        "tr": "Olağan genel kurul toplantısı",
        "en": "Ordinary general assembly"
      },
      "date": "2026-11-10",
      "image": "img/icerik/ornek-genel-kurul.svg",
      "summary": {
        "tr": "Olağan genel kurul 15 Aralık Pazar saat 14:00'te kulüp lokalinde yapılacaktır.",
        "en": "The ordinary general assembly will be held on Sunday 15 December at 2 pm at the club room."
      },
      "body": {
        "tr": [
          "Gündem: faaliyet ve mali raporlar, yönetim ve denetim kurulu seçimleri, dilek ve temenniler."
        ],
        "en": [
          "Agenda: activity and financial reports, board and audit board elections, wishes and suggestions."
        ]
      }
    },
    {
      "id": "b7331bcaa0",
      "title": {
        "tr": "Kış faaliyetleri için ekipman zorunluluğu",
        "en": "Required gear for winter activities"
      },
      "date": "2026-11-01",
      "summary": {
        "tr": "Kış faaliyetlerinde krampon, kazma ve kask zorunludur.",
        "en": "Crampons, an ice axe and a helmet are required for winter activities."
      },
      "body": {
        "tr": [
          "Ekipmanı olmayan üyelerimiz kulüp envanterinden sınırlı sayıda ekipman kiralayabilir."
        ],
        "en": [
          "Members without their own gear can rent a limited number of items from the club inventory."
        ]
      }
    }
  ],
  "bylaws": [
    {
      "id": "00e3a8f7cd",
      "title": {
        "tr": "Madde 1 – Derneğin adı ve merkezi",
        "en": "Article 1 – Name and seat"
      },
      "body": {
        "tr": [
          "Bu metin örnek amaçlıdır; yayınlamadan önce derneğin gerçek metniyle değiştirin.",
          "Derneğin adı \"Örnek Dağcılık ve Doğa Sporları Kulübü Derneği\"dir. Merkezi Manisa'dır."
        ],
        "en": [
          "This is sample text; replace it with the association's real text before publishing.",
          "The name of the association is \"Sample Mountaineering and Outdoor Sports Club Association\". Its seat is in Manisa."
        ]
      },
      "file": "dosyalar/kurumsal/41ad105d97e47cef3e0c4043f4eae63c-89ce4ed4f9.pdf"
    },
    {
      "id": "b43e54174d",
      "title": {
        "tr": "Madde 2 – Amaç",
        "en": "Article 2 – Purpose"
      },
      "body": {
        "tr": [
          "Dağcılık, tırmanış ve doğa sporlarını yaygınlaştırmak, bu sporları güvenli biçimde yapmayı öğretmek ve doğayı korumak."
        ],
        "en": [
          "To promote mountaineering, climbing and outdoor sports, to teach how to practise them safely, and to protect nature."
        ]
      }
    },
    {
      "id": "d197c01573",
      "title": {
        "tr": "Madde 3 – Faaliyet alanları",
        "en": "Article 3 – Fields of activity"
      },
      "body": {
        "tr": [
          "Zirve tırmanışları, doğa yürüyüşleri, kamp ve eğitim faaliyetleri düzenlemek; ulusal ve uluslararası kuruluşlarla iş birliği yapmak."
        ],
        "en": [
          "Organising summit climbs, hikes, camps and training; cooperating with national and international organisations."
        ]
      }
    },
    {
      "id": "5558a7d71a",
      "title": {
        "tr": "Madde 4 – Üyelik",
        "en": "Article 4 – Membership"
      },
      "body": {
        "tr": [
          "Fiil ehliyetine sahip, derneğin amaç ve ilkelerini benimseyen her gerçek kişi üye olabilir.",
          "Üyelik başvurusu yönetim kurulunca en geç 30 gün içinde karara bağlanır."
        ],
        "en": [
          "Any person with legal capacity who accepts the association's aims and principles can become a member.",
          "The board decides on membership applications within 30 days."
        ]
      }
    },
    {
      "id": "b10d6b1a2b",
      "title": {
        "tr": "Madde 5 – Organlar",
        "en": "Article 5 – Bodies"
      },
      "body": {
        "tr": [
          "Derneğin zorunlu organları genel kurul, yönetim kurulu ve denetim kuruludur."
        ],
        "en": [
          "The association's bodies are the general assembly, the board of directors and the audit board."
        ]
      }
    },
    {
      "id": "812efb8e5f",
      "title": {
        "tr": "Madde 6 – Gelir kaynakları",
        "en": "Article 6 – Sources of income"
      },
      "body": {
        "tr": [
          "Üye aidatları, bağışlar, faaliyet gelirleri ve diğer yasal gelirler."
        ],
        "en": [
          "Membership fees, donations, activity income and other legal income."
        ]
      }
    }
  ],
  "about": [
    {
      "id": "40f85a951e",
      "title": {
        "tr": "Biz kimiz?",
        "en": "Who are we?"
      },
      "body": {
        "tr": [
          "2017 yılında Manisa'da kurulan kulübümüz, dağcılık ve doğa sporlarını seven herkesi bir araya getiriyor.",
          "Bugün 300'ü aşkın üyemiz ve deneyimli eğitmen kadromuzla her yıl 40'tan fazla faaliyet düzenliyoruz."
        ],
        "en": [
          "Founded in Manisa in 2017, our club brings together everyone who loves mountaineering and outdoor sports.",
          "Today, with more than 300 members and experienced instructors, we organise over 40 activities every year."
        ]
      }
    },
    {
      "id": "5af8594e62",
      "title": {
        "tr": "Misyonumuz",
        "en": "Our mission"
      },
      "body": {
        "tr": [
          "Dağcılığı güvenli, erişilebilir ve doğaya saygılı biçimde yaygınlaştırmak."
        ],
        "en": [
          "To make mountaineering safe, accessible and respectful of nature."
        ]
      }
    },
    {
      "id": "0d472a8af8",
      "title": {
        "tr": "Neler yapıyoruz?",
        "en": "What do we do?"
      },
      "body": {
        "tr": [
          "Zirve tırmanışları, doğa yürüyüşleri, kaya ve buz tırmanışı eğitimleri, kış kampları ve doğa temizliği etkinlikleri düzenliyoruz."
        ],
        "en": [
          "We organise summit climbs, hikes, rock and ice climbing courses, winter camps and clean-up events."
        ]
      }
    }
  ],
  "membership": [
    {
      "id": "d66f5ebc5c",
      "title": {
        "tr": "Başvuru süreci",
        "en": "How to apply"
      },
      "body": {
        "tr": [
          "Üyelik formunu doldurup kulüp lokaline teslim edin.",
          "Başvurunuz yönetim kurulunda değerlendirilir ve sonuç size bildirilir."
        ],
        "en": [
          "Fill in the membership form and hand it in at the club room.",
          "The board reviews your application and lets you know the result."
        ]
      },
      "file": "dosyalar/kurumsal/41ad105d97e47cef3e0c4043f4eae63c-0a90d7aa40.pdf"
    },
    {
      "id": "dce81d67bc",
      "title": {
        "tr": "Aidat",
        "en": "Membership fee"
      },
      "body": {
        "tr": [
          "Yıllık aidat genel kurulda belirlenir; 2027 yılı aidatı örnek olarak 600 TL'dir."
        ],
        "en": [
          "The annual fee is set by the general assembly; as an example, the 2027 fee is 600 TL."
        ]
      }
    },
    {
      "id": "4cbd495f52",
      "title": {
        "tr": "TDF sporcu lisansı",
        "en": "TDF athlete license"
      },
      "body": {
        "tr": [
          "Federasyon faaliyetlerine katılmak için Türkiye Dağcılık Federasyonu sporcu lisansı gerekir. Lisans işlemlerinde kulübümüz size yardımcı olur."
        ],
        "en": [
          "A Turkish Mountaineering Federation athlete license is required for federation activities. Our club helps you with the process."
        ]
      }
    },
    {
      "id": "556224fbf2",
      "title": {
        "tr": "Üyelik şartları",
        "en": "Membership requirements"
      },
      "body": {
        "tr": [
          "18 yaşını doldurmuş olmak ve dernek tüzüğünü kabul etmek yeterlidir. 18 yaş altı adaylar veli izniyle başvurabilir."
        ],
        "en": [
          "You must be 18 or older and accept the bylaws. Applicants under 18 can apply with parental consent."
        ]
      }
    }
  ],
  "kvkk": [
    {
      "id": "a667079b7e",
      "title": {
        "tr": "Veri sorumlusu",
        "en": "Data controller"
      },
      "body": {
        "tr": [
          "Bu metin örnek amaçlıdır; yayınlamadan önce derneğin gerçek metniyle değiştirin.",
          "6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında veri sorumlusu Örnek Dağcılık ve Doğa Sporları Kulübü Derneği'dir."
        ],
        "en": [
          "This is sample text; replace it with the association's real text before publishing.",
          "Under Law No. 6698 on the Protection of Personal Data, the data controller is the Sample Mountaineering and Outdoor Sports Club Association."
        ]
      },
      "file": "dosyalar/kurumsal/41ad105d97e47cef3e0c4043f4eae63c-655ab9a73b.pdf"
    },
    {
      "id": "ad332f313a",
      "title": {
        "tr": "İşlenen kişisel veriler",
        "en": "Personal data processed"
      },
      "body": {
        "tr": [
          "Kimlik, iletişim, sağlık (faaliyet güvenliği için gerekli olduğu ölçüde) ve faaliyet fotoğrafları."
        ],
        "en": [
          "Identity, contact, health (as far as needed for activity safety) and activity photos."
        ]
      }
    },
    {
      "id": "2ce0ca79dc",
      "title": {
        "tr": "İşleme amaçları",
        "en": "Purposes of processing"
      },
      "body": {
        "tr": [
          "Üyelik işlemleri, faaliyet organizasyonu, sigorta ve acil durum iletişimi, yasal yükümlülüklerin yerine getirilmesi."
        ],
        "en": [
          "Membership administration, organising activities, insurance and emergency contact, and meeting legal obligations."
        ]
      }
    },
    {
      "id": "402d63aed0",
      "title": {
        "tr": "Verilerin aktarılması",
        "en": "Transfer of data"
      },
      "body": {
        "tr": [
          "Veriler yalnızca yasal zorunluluk hâlinde yetkili kamu kurumlarıyla ve sigorta şirketleriyle paylaşılır."
        ],
        "en": [
          "Data is shared only with authorised public bodies and insurers where the law requires it."
        ]
      }
    },
    {
      "id": "1f450c28a0",
      "title": {
        "tr": "Toplama yöntemi ve hukuki sebep",
        "en": "Collection method and legal basis"
      },
      "body": {
        "tr": [
          "Veriler üyelik ve faaliyet formları ile toplanır; KVKK md. 5 ve 6'daki hukuki sebeplere dayanılarak işlenir."
        ],
        "en": [
          "Data is collected through membership and activity forms and processed on the legal grounds in Articles 5 and 6 of the KVKK."
        ]
      }
    },
    {
      "id": "95401d2c91",
      "title": {
        "tr": "Haklarınız",
        "en": "Your rights"
      },
      "body": {
        "tr": [
          "KVKK md. 11 uyarınca verilerinize erişme, düzeltilmesini veya silinmesini isteme haklarına sahipsiniz. Başvurularınızı info@example.com adresine iletebilirsiniz."
        ],
        "en": [
          "Under Article 11 of the KVKK you have the right to access your data and request its correction or deletion. Send requests to info@example.com."
        ]
      }
    }
  ],
  "license": [],
  "prelicense": []
};
