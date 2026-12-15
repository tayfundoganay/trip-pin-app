import type { TripPlan } from "./types";

/** Uygulamayla gelen, tek dokunuşla "Hayalimdekiler"e eklenebilen hazır seyahat rotası. */
export interface ReadyTrip {
  id: string;
  emoji: string;
  /** Kart arka planı (CSS gradient). */
  cover: string;
  countryCode: string;
  city: string;
  bestSeason: string;
  tags: string[];
  plan: TripPlan;
}

type S = [name: string, description: string, lat: number, lng: number, time: "sabah" | "öğle" | "akşam"];

const day = (n: number, title: string, stops: S[]) => ({
  day: n,
  title,
  stops: stops.map(([name, description, lat, lng, time_of_day]) => ({ name, description, lat, lng, time_of_day })),
});

export const READY_TRIPS: ReadyTrip[] = [
  {
    id: "istanbul-hafta-sonu",
    emoji: "🕌",
    cover: "linear-gradient(135deg,#1d3557,#e63946)",
    countryCode: "TR",
    city: "İstanbul",
    bestSeason: "Nisan–Haziran, Eylül–Ekim",
    tags: ["Tarih", "Yeme-içme", "Şehir"],
    plan: {
      title: "İstanbul hafta sonu",
      summary: "İki günde tarihi yarımada, Galata ve Boğaz: İstanbul'un klasiklerini rahat bir tempoda gör.",
      days: [
        day(1, "Tarihi Yarımada", [
          ["Ayasofya", "Bizans ve Osmanlı'nın izlerini taşıyan, şehrin simgesi.", 41.0086, 28.9802, "sabah"],
          ["Topkapı Sarayı", "Osmanlı padişahlarının sarayı; Harem bölümünü atlama.", 41.0115, 28.9834, "öğle"],
          ["Kapalıçarşı", "Dünyanın en eski kapalı çarşılarından; halı, lamba, baharat.", 41.0107, 28.9681, "öğle"],
          ["Eminönü ve Galata Köprüsü", "Balık ekmek ve gün batımında Haliç manzarası.", 41.0175, 28.9706, "akşam"],
        ]),
        day(2, "Galata, Beyoğlu ve Boğaz", [
          ["Galata Kulesi", "Şehrin 360 derece manzarası; sabah erken git, sıra kısa olur.", 41.0256, 28.9741, "sabah"],
          ["İstiklal Caddesi", "Nostaljik tramvay, pasajlar ve kafeler.", 41.0335, 28.9778, "öğle"],
          ["Ortaköy", "Boğaz kıyısında kumpir ve köprü manzarası.", 41.0473, 29.027, "akşam"],
        ]),
      ],
      tips: ["İstanbulkart al; vapur, metro ve tramvayda geçer.", "Müze Kart İstanbul birçok müzede sıra beklemeyi azaltır."],
    },
  },
  {
    id: "kapadokya",
    emoji: "🎈",
    cover: "linear-gradient(135deg,#f4a261,#e76f51)",
    countryCode: "TR",
    city: "Kapadokya",
    bestSeason: "Nisan–Haziran, Eylül–Kasım",
    tags: ["Doğa", "Tarih", "Fotoğraf"],
    plan: {
      title: "Kapadokya 3 gün",
      summary: "Peri bacaları, balonlar, yeraltı şehirleri ve vadiler: Kapadokya'nın en güzel üç günü.",
      days: [
        day(1, "Göreme ve Uçhisar", [
          ["Göreme Açık Hava Müzesi", "Fresklerle dolu kaya kiliseleri; Karanlık Kilise'yi kaçırma.", 38.64, 34.845, "sabah"],
          ["Uçhisar Kalesi", "Bölgenin en yüksek noktası, geniş vadi manzarası.", 38.6306, 34.805, "öğle"],
          ["Kızılçukur Vadisi", "Gün batımında kızıla dönen kayalar.", 38.656, 34.865, "akşam"],
        ]),
        day(2, "Balon ve yeraltı şehri", [
          ["Göreme balon turu", "Gün doğumunda sıcak hava balonu; önceden rezervasyon şart.", 38.6431, 34.8289, "sabah"],
          ["Derinkuyu Yeraltı Şehri", "Sekiz kat aşağı inen antik yeraltı şehri.", 38.3735, 34.7347, "öğle"],
          ["Ihlara Vadisi", "Melendiz Çayı boyunca kaya kiliseli yürüyüş.", 38.247, 34.301, "öğle"],
        ]),
        day(3, "Paşabağı, Avanos, Ürgüp", [
          ["Paşabağı", "Çok başlı peri bacaları; sabah ışığında fotoğraf.", 38.672, 34.855, "sabah"],
          ["Avanos", "Kızılırmak kıyısında çömlek atölyeleri.", 38.715, 34.847, "öğle"],
          ["Ürgüp", "Şarap evleri ve taş konaklar arasında akşam yemeği.", 38.631, 34.912, "akşam"],
        ]),
      ],
      tips: ["Balon uçuşları hava koşuluna bağlı; ilk sabaha koy ki iptal olursa ertesi güne kaydırabilesin.", "Vadiler için rahat yürüyüş ayakkabısı al."],
    },
  },
  {
    id: "ege-izmir-efes-cesme",
    emoji: "🏛️",
    cover: "linear-gradient(135deg,#0077b6,#90e0ef)",
    countryCode: "TR",
    city: "İzmir",
    bestSeason: "Mayıs–Ekim",
    tags: ["Deniz", "Tarih", "Yeme-içme"],
    plan: {
      title: "Ege: İzmir, Efes, Çeşme",
      summary: "Kordon'da akşam, Efes'te antik çağ, Alaçatı'da deniz: Ege'nin özeti üç günde.",
      days: [
        day(1, "İzmir", [
          ["Tarihi Asansör", "Karataş'ta körfez manzaralı tarihi asansör.", 38.4086, 27.1257, "sabah"],
          ["Kemeraltı Çarşısı", "Boyoz, gevrek ve çarşı keşfi.", 38.4189, 27.1287, "öğle"],
          ["Kordon", "Gün batımında körfez kıyısında yürüyüş.", 38.431, 27.138, "akşam"],
        ]),
        day(2, "Efes ve Şirince", [
          ["Efes Antik Kenti", "Celsus Kütüphanesi ve Büyük Tiyatro; sıcaktan önce git.", 37.9395, 27.3417, "sabah"],
          ["Şirince", "Taş evler ve meyve şarapları.", 37.944, 27.433, "öğle"],
          ["Kuşadası", "Marinada akşam yemeği.", 37.8579, 27.261, "akşam"],
        ]),
        day(3, "Çeşme ve Alaçatı", [
          ["Alaçatı", "Rüzgâr değirmenleri, taş sokaklar ve kahvaltı.", 38.269, 26.376, "sabah"],
          ["Ilıca Plajı", "Sığ ve berrak suyla günü denizde geçir.", 38.311, 26.372, "öğle"],
          ["Çeşme Kalesi", "Kale ve çevresinde akşam yürüyüşü.", 38.323, 26.303, "akşam"],
        ]),
      ],
      tips: ["Efes için Müze Kart Ege geçerli.", "Alaçatı yazın çok kalabalık; konaklamayı erken ayarla."],
    },
  },
  {
    id: "roma",
    emoji: "🍝",
    cover: "linear-gradient(135deg,#bc4749,#f2e8cf)",
    countryCode: "IT",
    city: "Roma",
    bestSeason: "Nisan–Haziran, Eylül–Ekim",
    tags: ["Tarih", "Sanat", "Yeme-içme"],
    plan: {
      title: "Roma 3 gün",
      summary: "Antik Roma, Vatikan ve meydanlar: üç günde Ebedi Şehir'in başlıca noktaları.",
      days: [
        day(1, "Antik Roma", [
          ["Kolezyum", "Antik dünyanın en büyük amfitiyatrosu; online bilet al.", 41.8902, 12.4922, "sabah"],
          ["Roma Forumu", "Antik şehrin kalbi; aynı biletle girilir.", 41.8925, 12.4853, "öğle"],
          ["Trastevere", "Arnavut kaldırımlı sokaklarda akşam yemeği.", 41.8897, 12.4695, "akşam"],
        ]),
        day(2, "Vatikan", [
          ["Vatikan Müzeleri", "Sistina Şapeli dahil; açılışta gir.", 41.9065, 12.4536, "sabah"],
          ["Aziz Petrus Bazilikası", "Kubbeye çıkış manzarası harika.", 41.9022, 12.4539, "öğle"],
          ["Castel Sant'Angelo", "Tiber kıyısında gün batımı.", 41.9031, 12.4663, "akşam"],
        ]),
        day(3, "Meydanlar ve çeşmeler", [
          ["Pantheon", "2000 yıllık kubbe.", 41.8986, 12.4769, "sabah"],
          ["Trevi Çeşmesi", "Bir bozuk para at, geri dön.", 41.9009, 12.4833, "öğle"],
          ["İspanyol Merdivenleri", "Akşamüstü merdivenlerde mola.", 41.906, 12.4828, "akşam"],
        ]),
      ],
      tips: ["Kiliselerde omuz ve diz kapalı olmalı.", "Musluk suyu (nasoni) içilebilir, şişeni doldur."],
    },
  },
  {
    id: "paris",
    emoji: "🗼",
    cover: "linear-gradient(135deg,#22223b,#9a8c98)",
    countryCode: "FR",
    city: "Paris",
    bestSeason: "Nisan–Haziran, Eylül–Ekim",
    tags: ["Sanat", "Romantik", "Şehir"],
    plan: {
      title: "Paris 3 gün",
      summary: "Eyfel, Louvre ve Montmartre: Paris'e ilk gidiş için dengeli bir rota.",
      days: [
        day(1, "Eyfel ve Seine", [
          ["Trocadéro", "Eyfel'in en iyi fotoğraf noktası.", 48.8616, 2.2893, "sabah"],
          ["Eyfel Kulesi", "Zirveye bileti önceden al.", 48.8584, 2.2945, "öğle"],
          ["Seine tekne turu", "Akşam ışıklar yanarken nehirde tur.", 48.857, 2.3413, "akşam"],
        ]),
        day(2, "Louvre ve Latin Mahallesi", [
          ["Louvre Müzesi", "Mona Lisa'dan önce Denon kanadına erken git.", 48.8606, 2.3376, "sabah"],
          ["Notre-Dame", "Restorasyon sonrası yeniden açılan katedral.", 48.853, 2.3499, "öğle"],
          ["Latin Mahallesi", "Kitapçılar, bistrolar ve öğrenci havası.", 48.8493, 2.347, "akşam"],
        ]),
        day(3, "Montmartre ve Champs-Élysées", [
          ["Sacré-Cœur ve Montmartre", "Ressamlar meydanı ve şehir manzarası.", 48.8867, 2.3431, "sabah"],
          ["Champs-Élysées", "Ünlü cadde boyunca yürüyüş.", 48.8698, 2.3076, "öğle"],
          ["Zafer Takı", "Terastan gün batımında Paris.", 48.8738, 2.295, "akşam"],
        ]),
      ],
      tips: ["Paris Museum Pass çok müze gezeceksen avantajlı.", "Metro için Navigo Easy kartı al."],
    },
  },
  {
    id: "barselona",
    emoji: "🏖️",
    cover: "linear-gradient(135deg,#ffb703,#fb8500)",
    countryCode: "ES",
    city: "Barselona",
    bestSeason: "Mayıs–Haziran, Eylül–Ekim",
    tags: ["Mimari", "Deniz", "Yeme-içme"],
    plan: {
      title: "Barselona 3 gün",
      summary: "Gaudí'nin eserleri, Gotik sokaklar ve Akdeniz kıyısı.",
      days: [
        day(1, "Gaudí", [
          ["Sagrada Família", "Gaudí'nin bitmeyen başyapıtı; bileti haftalar önce al.", 41.4036, 2.1744, "sabah"],
          ["Casa Batlló", "Passeig de Gràcia'da masalsı cephe.", 41.3917, 2.1649, "öğle"],
          ["Gotik Mahalle", "Dar sokaklarda tapas turu.", 41.3839, 2.1763, "akşam"],
        ]),
        day(2, "Park ve sahil", [
          ["Park Güell", "Mozaik terastan şehir manzarası.", 41.4145, 2.1527, "sabah"],
          ["La Boqueria", "Taze meyve suyu ve jamón.", 41.3817, 2.1716, "öğle"],
          ["Barceloneta", "Kumsal ve deniz ürünleri.", 41.3784, 2.1925, "akşam"],
        ]),
        day(3, "Montjuïc ve manzara", [
          ["Montjuïc", "Teleferik, kale ve bahçeler.", 41.3633, 2.165, "sabah"],
          ["Picasso Müzesi", "Ustanın erken dönem eserleri.", 41.3852, 2.181, "öğle"],
          ["Bunkers del Carmel", "Şehrin en güzel gün batımı noktası.", 41.4193, 2.1617, "akşam"],
        ]),
      ],
      tips: ["Las Ramblas'ta cüzdanına dikkat et.", "Akşam yemeği 21.00'den önce pek başlamaz."],
    },
  },
  {
    id: "amsterdam",
    emoji: "🚲",
    cover: "linear-gradient(135deg,#ff7b00,#3a86ff)",
    countryCode: "NL",
    city: "Amsterdam",
    bestSeason: "Nisan–Mayıs (laleler), Haziran–Eylül",
    tags: ["Müze", "Şehir", "Bisiklet"],
    plan: {
      title: "Amsterdam 2 gün",
      summary: "Kanallar, müzeler ve bisiklet: kısa bir Amsterdam kaçamağı.",
      days: [
        day(1, "Müzeler Meydanı", [
          ["Rijksmuseum", "Rembrandt'ın Gece Devriyesi.", 52.36, 4.8852, "sabah"],
          ["Van Gogh Müzesi", "Dünyanın en büyük Van Gogh koleksiyonu; saatli bilet.", 52.3584, 4.8811, "öğle"],
          ["Jordaan", "Kanal kenarı kafeler ve butikler.", 52.374, 4.88, "akşam"],
        ]),
        day(2, "Kanallar ve parklar", [
          ["Anne Frank Evi", "Biletler yalnızca online ve hızla tükeniyor.", 52.3752, 4.884, "sabah"],
          ["Dam Meydanı", "Kraliyet Sarayı ve şehir merkezi.", 52.3731, 4.8926, "öğle"],
          ["Vondelpark", "Bisikletle tur ve piknik.", 52.358, 4.8686, "akşam"],
        ]),
      ],
      tips: ["Bisiklet yollarında yürüme, zil çalınırsa kenara çekil.", "Kanal turu için akşam saatlerini seç."],
    },
  },
  {
    id: "prag",
    emoji: "🏰",
    cover: "linear-gradient(135deg,#6a4c93,#ffca3a)",
    countryCode: "CZ",
    city: "Prag",
    bestSeason: "Nisan–Haziran, Eylül–Aralık",
    tags: ["Tarih", "Mimari", "Uygun fiyatlı"],
    plan: {
      title: "Prag 2 gün",
      summary: "Masalsı Eski Şehir, Karl Köprüsü ve Prag Kalesi.",
      days: [
        day(1, "Eski Şehir", [
          ["Eski Şehir Meydanı", "Astronomik Saat her saat başı çalar.", 50.0875, 14.4213, "sabah"],
          ["Josefov", "Tarihi Yahudi Mahallesi ve sinagoglar.", 50.09, 14.418, "öğle"],
          ["Karl Köprüsü", "Heykellerle dolu köprüde gün batımı.", 50.0865, 14.4114, "akşam"],
        ]),
        day(2, "Kale ve Malá Strana", [
          ["Prag Kalesi", "Aziz Vitus Katedrali ve Altın Sokak.", 50.0911, 14.4016, "sabah"],
          ["Malá Strana", "Barok sokaklar ve öğle yemeği.", 50.088, 14.404, "öğle"],
          ["Petřín Tepesi", "Gözetleme kulesinden şehir manzarası.", 50.0833, 14.395, "akşam"],
        ]),
      ],
      tips: ["Döviz bürolarında komisyona dikkat; kartla ödemek genelde daha iyi.", "Aralık'ta Noel pazarları çok güzel."],
    },
  },
  {
    id: "londra",
    emoji: "💂",
    cover: "linear-gradient(135deg,#003049,#d62828)",
    countryCode: "GB",
    city: "Londra",
    bestSeason: "Mayıs–Eylül",
    tags: ["Müze", "Şehir", "Alışveriş"],
    plan: {
      title: "Londra 3 gün",
      summary: "Westminster'dan Tower Bridge'e, ücretsiz müzelerden pazarlara.",
      days: [
        day(1, "Westminster ve South Bank", [
          ["Big Ben ve Westminster", "Parlamento binası ve Westminster Abbey.", 51.5007, -0.1246, "sabah"],
          ["Borough Market", "Londra'nın en lezzetli pazarı.", 51.5055, -0.091, "öğle"],
          ["London Eye", "Akşam ışıklarında şehir manzarası.", 51.5033, -0.1196, "akşam"],
        ]),
        day(2, "Müzeler ve West End", [
          ["British Museum", "Ücretsiz; Rosetta Taşı burada.", 51.5194, -0.127, "sabah"],
          ["Covent Garden", "Sokak sanatçıları ve pazar.", 51.5117, -0.124, "öğle"],
          ["Soho", "Restoranlar ve West End müzikalleri.", 51.5136, -0.1365, "akşam"],
        ]),
        day(3, "Tower ve Doğu Londra", [
          ["Tower of London", "Kraliyet mücevherleri.", 51.5081, -0.0759, "sabah"],
          ["Tower Bridge", "Cam zeminli yürüyüş yolu.", 51.5055, -0.0754, "öğle"],
          ["Shoreditch", "Sokak sanatı ve canlı gece hayatı.", 51.5246, -0.078, "akşam"],
        ]),
      ],
      tips: ["Toplu taşımada temassız kartla öde; günlük tavan uygulanır.", "Büyük müzelerin çoğu ücretsiz."],
    },
  },
  {
    id: "tokyo-kyoto",
    emoji: "🌸",
    cover: "linear-gradient(135deg,#ff8fab,#3a0ca3)",
    countryCode: "JP",
    city: "Tokyo ve Kyoto",
    bestSeason: "Mart–Nisan (sakura), Ekim–Kasım",
    tags: ["Kültür", "Yeme-içme", "Şehir"],
    plan: {
      title: "Tokyo ve Kyoto 5 gün",
      summary: "Neon Tokyo'dan tapınaklarla dolu Kyoto'ya: Japonya'ya ilk yolculuk için klasik rota.",
      days: [
        day(1, "Asakusa ve Shibuya", [
          ["Sensō-ji", "Tokyo'nun en eski tapınağı, Asakusa'da.", 35.7148, 139.7967, "sabah"],
          ["Ueno Parkı", "Müzeler ve bahar kirazları.", 35.7156, 139.7745, "öğle"],
          ["Shibuya Kavşağı", "Dünyanın en kalabalık yaya geçidi.", 35.6595, 139.7005, "akşam"],
        ]),
        day(2, "Harajuku ve Shinjuku", [
          ["Meiji Tapınağı", "Ormanın içinde huzurlu bir Şinto tapınağı.", 35.6764, 139.6993, "sabah"],
          ["Takeshita Sokağı", "Harajuku'nun renkli sokak modası ve tatlıları.", 35.6715, 139.7031, "öğle"],
          ["Omoide Yokochō", "Shinjuku'da minik yakitori barları.", 35.693, 139.6995, "akşam"],
        ]),
        day(3, "Tokyo modern", [
          ["Tsukiji Dış Pazarı", "Sabah sushi ve tamagoyaki.", 35.6655, 139.7707, "sabah"],
          ["teamLab Planets", "Dijital sanat deneyimi; bilet şart.", 35.6491, 139.7898, "öğle"],
          ["Tokyo Skytree", "Gece manzarası.", 35.7101, 139.8107, "akşam"],
        ]),
        day(4, "Kyoto tapınakları", [
          ["Fushimi Inari", "Binlerce kırmızı torii kapısı; sabah erken git.", 34.9671, 135.7727, "sabah"],
          ["Kiyomizu-dera", "Ahşap terastan Kyoto manzarası.", 34.9949, 135.785, "öğle"],
          ["Gion", "Geyşa mahallesinde akşam yürüyüşü.", 35.0037, 135.7752, "akşam"],
        ]),
        day(5, "Arashiyama ve Altın Köşk", [
          ["Arashiyama Bambu Ormanı", "Kalabalık olmadan görmek için gün doğumunda.", 35.017, 135.6713, "sabah"],
          ["Kinkaku-ji", "Altın Köşk ve göl yansıması.", 35.0394, 135.7292, "öğle"],
          ["Nishiki Pazarı", "Kyoto'nun mutfağı; sokak lezzetleri.", 35.005, 135.765, "akşam"],
        ]),
      ],
      tips: ["Tokyo–Kyoto arası Shinkansen ile ~2,5 saat.", "Suica/Pasmo kartı metroda ve marketlerde geçer."],
    },
  },
];
