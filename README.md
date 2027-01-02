# 📍 Trip Pin

Gezdiğin yerleri haritada işaretle, gitmek istediklerini listele ve seyahatlerini gün gün planla.

## Özellikler (web MVP)

- **Harita:** MapLibre GL + OpenFreeMap (OpenStreetMap verisi, API anahtarı gerekmez)
- **Pinler:** "Gittim" / "Gitmek istiyorum" pinleri, yer arama (Nominatim; seçilen yer "Pin eklensin mi?" kartında Gittim / Gitmek istiyorum ile onaylanınca eklenir) veya haritada bir yere dokunup çıkan karttan ekleme (dokunmak tek başına pin bırakmaz), tarih ve not
- **Pin listesi:** liste panelin başında görünür; süzme (durum, tür, seyahat), sıralama, "Yakınımdakiler" ve toplu seçim "Süz ve sırala" menüsünde durur.
  Açık süzgeçler menü kapalıyken çip olarak görünür, dokununca kalkar. 6 ve üzeri pinde "Pinlerimde ara" kutusu (ad, ülke ve nota göre, Türkçe karakterlere duyarsız);
  "gezilen yer" ve "gidilecek" sayaçlarına dokununca liste o duruma süzülür. Hiç pin yokken tek dokunuşluk şehir önerileri çıkar.
  Silinen pin 7 saniye boyunca alttaki bildirimden "Geri al" ile geri getirilir (fotoğrafları süre dolunca silinir)
- **Haritada dokunulan yer:** yakından bakarken adı yazan bir yere (müze, restoran, park…) dokununca o yerin adı ve türü gelir; uzaktan dokununca şehir gelir.
  Eklenmek istenen yer listede zaten varsa "zaten listende" uyarısı ve "Pini aç" çıkar, yine de ikinci kez eklenebilir (`lib/duplicatePin.ts`).
  Listeden bir pin seçilince harita uzaklaşmaz, liste seçilen pine kayar
- **Pin kartı:** haritada bir pine dokununca fotoğrafları, notu, tarihi ve seyahatiyle küçük bir kart açılır; "Yol tarifi" Google Maps'i açar,
  gidilecek yer karttan "Gittim" yapılır, "Düzenle" listedeki formu açar (`components/PinCard.tsx`)
- **Kümeleme:** uzaktan bakınca üst üste binen pinler sayılı tek işarette toplanır, dokununca yaklaşır (açık seyahatin rotasında kapalı; `lib/clusterPins.ts`)
- **Puan ve öncelik:** gezilen yere 1–5 yıldız ve "Tekrar giderim", gidilecek yere öncelik (çok istiyorum / orta / bir gün) verilir; liste "Puan / öncelik"e göre sıralanır
- **Fotoğraf konumundan pin:** seçilen fotoğraflardaki GPS konumu ve çekim tarihi cihazda okunur, aynı yerde çekilenler tek pin önerisi olur;
  ad yer servisinden gelir ve değiştirilebilir, onaylanmadan pin eklenmez. Girişliyken fotoğraflar da pine yüklenir (`lib/photoPins.ts`, `lib/exif.ts`)
- **Pini taşıma:** düzenleme alanındaki "Haritada yerini değiştir" ile pin sürüklenir ya da doğru yere dokunulur, "Kaydet" denince ülke de güncellenir
- **Toplu düzenleme:** "Birden çok pin seç" ile pinler birlikte seyahate bağlanır, seyahatten çıkarılır ya da silinir ("Geri al" hepsini geri getirir)
- **Yakınımdakiler:** bulunduğun konuma göre gidilecek yerler en yakından uzağa sıralanır ve uzaklığı yazılır; konum cihazda kalır, saklanmaz
- **Arkadaşa yer önerme:** haritadaki pin kartında "Öner" ile yer, isteğe bağlı bir mesajla arkadaşa gönderilir; arkadaş Arkadaşlar sekmesinde görür ve
  tek dokunuşla gidilecek yerlerine ekler. Yalnızca yerin adı ve konumu gider; günde en fazla 30 öneri. [`supabase/migrations/016_place_suggestions.sql`](supabase/migrations/016_place_suggestions.sql) çalıştırılmalı
- **Klavye kısayolları:** masaüstünde `/` haritadaki arama kutusuna odaklanır, `Esc` açık yer kartını ya da pin aramasını kapatır
- **Seyahat günlüğü:** her seyahat ayrı kayıt (başlık, tarih aralığı, günlük notu, harcama). Pinler seyahate bağlanır;
  bir seyahat açıldığında harita yalnızca onun yerlerini gösterir, pin listesi seyahate göre süzülebilir.
  Yeni seyahat ekleme ve Bilgi bölümündeki "✏️ Düzenle" ekranda açılır pencerede açılır (telefonda alttan gelen sayfa);
  başlık, tarihler ve notlar tek seferde kaydedilir
- **Seyahat bölümleri:** açılan seyahatte Bilgi, Günlük, Rota, Bütçe, Liste ve Paylaş sekmeleri
  - **Günlük (zaman çizelgesi):** yerler gün gün, notları ve fotoğraflarıyla
  - **Rota:** duraklar sırayla haritada çizgiyle bağlanır (numaralı pinler, uçuşlar kesikli), toplam km ve tahmini yol süresi;
    sıra tarihe göre gelir, ok tuşlarıyla değiştirilebilir; ulaşım otomatik (mesafeye göre), araba, toplu taşıma, yürüyüş veya uçak
  - **Google Maps yol tarifi:** her bacakta "Yol tarifi ↗" bağlantısı bacağı Google Maps'te açar (araba, yürüyüş; tren, otobüs ve
    toplu taşımada sefer ve aktarmalarla). Arka arkaya arabayla gidilen duraklar tek yol tarifinde açılır (bağlantı başına masaüstünde 9,
    mobilde 3 ara durak; fazlası bölümlere ayrılır). Anahtar ve kota gerekmez
  - **Gerçek yol çizgisi (`ROUTE_API_URL` ile açılır):** giriş yapılmışsa araba, otobüs ve yürüyüş bacakları haritada kuş uçuşu yerine
    gerçek yoldan çizilir, mesafe ve süre gerçek yoldan gösterilir (🛣️). Yol `road-route` Edge Function'ında OpenRouteService'ten
    alınır, her bacak bir kez sorulup cihazda saklanır. Tren ve uçak bacakları kavisli çizgi olarak kalır
  - **Bütçe:** planlanan bütçe ve kategorili harcama kalemleri; TL, USD ve EUR karışık girilebilir, toplamlar seçilen para biriminde
    güncel kurla gösterilir (Frankfurter: Avrupa Merkez Bankası/TCMB kurları, anahtarsız; kurlar 12 saat önbellekte tutulur)
  - **Liste:** bavul listesi ve yapılacaklar, önerilen maddelerle
  - **Paylaş:** giriş gerektirmeyen salt okunur bağlantı (bütçe ve listeler paylaşılmaz) ve birlikte düzenleme daveti
    (açan kişi giriş yapınca seyahate ortak olur; sahibi ortakları çıkarabilir, bağlantıyı kapatabilir)
  - **Seyahat hikâyesi:** Paylaş sekmesinde dikey (9:16, 1080×1920) kareler: fotoğraflı kapak, ülke sınırlarıyla rota haritası,
    fotoğraflar (her yerden sırayla en fazla 6) ve özet (gün, yer, ülke, km, fotoğraf, rota, bayraklar). Kareler kaydırılarak önizlenir,
    tek tek ya da hep birlikte PNG olarak paylaşılır/indirilir; "Video yap" kareleri geçişli bir videoya (MP4/WebM) çevirir.
    Tarayıcıda çizilir, giriş gerektirmez (`components/share/TripStory.tsx`, `lib/tripStory.ts`)
- **Fotoğraflar:** pinlere fotoğraf eklenir (pin başına 8). Yüklemeden önce tarayıcıda 1600 px / ~250 KB'a küçültülür,
  360 px önizleme ayrıca saklanır; EXIF (konum) bilgisi atılır. Supabase Storage'da özel kovada tutulur
- **Harita katmanları:** gezilen ülkeler, yalnızca "gitmek istiyorum" pini olan ülkeler (mavi, kesikli), gezilen yerlerin ısı haritası
  ve pin süzme (tümü / gittiklerim / gitmek istediklerim / gizle); seçim tarayıcıda hatırlanır
- **Yıllık özet:** İstatistik sekmesinde yıl yıl ülke, şehir, km, seyahat ve gün sayısı, en çok gün geçirilen ülke; paylaşılabilir 1080×1350 kart (PNG)
- **Kazı-kazan dünya posteri:** İstatistik sekmesinde gezilen ülkelerin kıta rengiyle boyandığı, diğerlerinin altın kaplı kaldığı dünya haritası;
  başlığı değiştirilebilir, A4 (300 dpi) ya da A3 (yaklaşık 290 dpi) PDF ve PNG olarak iner ya da paylaşılır. Tarayıcıda çizilir, sunucuya veri gitmez (`lib/worldPoster.ts`)
- **Hayalimdeki seyahatler:** gitmek istediğin seyahatler ayrı listede (planlanan tarih, bütçe, gidilecek yerler);
  gidince "Bu seyahate gittim" ile gerçekleşmiş seyahate çevrilir, bağlı yerler "Gittim" olur
- **Yaklaşan seyahatte gidilecek yerler:** henüz yapılmamış (yaklaşan ya da hayal) seyahate yalnızca "gidilecek" yer eklenir,
  gidilmemiş yer "Gittim" pini olup istatistiğe girmez. Henüz pini olmayan yer, seyahatin Bilgi bölümündeki "+ Gidilecek yer ara ve ekle"
  kutusundan doğrudan seyahate eklenir (aynı yerde seyahatsiz bir "gidilecek" pini varsa yenisi açılmaz, o bağlanır). Gidilmiş bir pin bağlanırsa anısı yerinde kalır, seyahate gidilecek kopyası eklenir.
  Seyahatin tarihi geçince bağlı yerler kendiliğinden "Gittim" pinlerine geçer; kaç yere ilk kez gidildiği bildirilir
- **Hazır rotalar:** 10 hazır seyahat kartı (İstanbul, Kapadokya, Ege, Roma, Paris, Barselona, Amsterdam, Prag, Londra, Tokyo–Kyoto);
  gün gün duraklar haritada önizlenir, tek dokunuşla hayallere eklenir (`lib/readyTrips.ts`)
- **Profil:** sağ üstteki avatardan açılır. Görünen ad, avatar (emoji + renk), memleket ve ülke, doğum yılı, diller, hayalindeki yer, kısa tanıtım;
  seyahat tarzı olarak ilgi alanları (doğa, tarih, yeme-içme, deniz, gece hayatı, sanat, mimari…), bütçe, tempo, yol arkadaşı, sevilen mevsimler,
  ideal süre ve "gitmediğim ülkeleri öne çıkar" tercihi. Giriş yapılmışsa hesabın kullanıcı verisinde saklanır (ek tablo/SQL gerekmez)
- **Kişisel rota önerileri:** hazır rotalar profile ve geçmişe göre puanlanır (%0–100) ve "Sana uygun" sırasıyla listelenir;
  her rotada "Neden önerildi?" açıklaması, gezilen (✓ gittin) ve istek listesindeki (★ listende) duraklar işaretlenir.
  "Sana göre uyarlanmış" rota daha önce gidilen yerleri çıkarır, ilgi alanına uyan ek duraklar koyar, tempoya göre kısaltır/uzatır ve bütçeye göre ipucu ekler.
  Motor kural tabanlıdır ve tarayıcıda çalışır (`lib/recommend.ts`, rota özellikleri `lib/readyTripFit.ts`); `Recommender` arayüzü ve
  `recommendationContext()` ile yapay zeka planlayıcıya da bağlam olarak gönderilir
- **Yapay zeka rota planlayıcı (şimdilik kapalı, `PLAN_API_URL` ile açılır):** Rota planla sekmesinde hedef, gün sayısı, tempo ve ilgi alanı seçilir; Claude gün gün duraklı bir rota hazırlar,
  rota haritada çizilir, kaydedilir ve durakları tek dokunuşla pine dönüşür. İstek profille zenginleşir: ilgi alanları, bütçe, yol arkadaşı,
  konuşulan diller (yerel dili bilmiyorsan işe yarar kelimeler ve rehberli tur önerisi), hayalindeki yer, gidilen yerler (tekrar önerilmez: dönen plandan konum ve adla eşleşen duraklar çıkarılır ve kullanıcıya hangilerinin çıkarıldığı yazılır)
  ve istek listesi (rotaya katılır). Giriş zorunludur, kullanıcı başına günlük kota vardır (varsayılan 5). İş `plan-trip` Edge Function'ında yapılır,
  Claude API anahtarı yalnızca Supabase secret'ındadır. [`supabase/migrations/014_ai_usage.sql`](supabase/migrations/014_ai_usage.sql) çalıştırılmalı
- **Kıta istatistikleri:** kıta → ülke → şehir şeklinde açılır kapanır liste, ülke başına gezilen şehir sayısı (müze, restoran gibi yerler ayrı şehir sayılmaz, konumlarına göre bulundukları şehre yazılır; pinin "Şehir" alanından değiştirilebilir, `lib/pinCity.ts`); gezilen ülkeler kıtalara göre gruplanır, kıta ve dünya ilerleme çubukları (bağımsız ülkelere göre),
  gezilen ülkeler haritada boyanır (ülke sınırları: Natural Earth 1:10m, ülke başına ayrı dosya ve yalnızca boyanan ülkeler indirilir; oyunlar için tek dosyada 1:50m; `scripts/build-countries.py`; boyama altlık haritanın su katmanının altında kaldığı için kıyılar haritayla birebir çakışır; kıta eşlemesi: mledoze/countries)
- **Oyunlar:** bayrak, mutfak, neyle meşhur (ve tersi), simge yapılar, başkentler, para ve dil, silüet, haritada bul (km sapmasına göre puan)
  ve karışık mod. Hepsinde kıta/gezilen ülke filtresi, zorluk, seri bonusu, haftalık ve tüm zamanlar liderlik tablosu (skorlar sunucuda doğrulanır), oda koduyla canlı düello.
  Oyunlar sekmesinin başında herkese aynı gelen "Günün sorusu" var. İçerik genel bilinen 67 ülkeyle sınırlı (`lib/games/facts.ts`);
  yemek ve simge yapı fotoğrafları oyun sırasında Wikipedia'dan (Wikimedia Commons'taki serbest lisanslı ana görsel) yüklenir
- **Rozetler ve mutfak listesi:** İstatistik sekmesinde gezilen ülke, kıta, şehir ve denenen yemek sayısına göre rozetler;
  gezdiğin ülkelerin meşhur yemekleri için "Bu yemeği denedin mi?" listesi (hesapta saklanır)
- **Rota planlama arayüzü:** varış noktası, gün, tempo ve ilgi alanları formu; gelen plan haritada gün gün renkli rota olarak çizilir, planlar kaydedilebilir, duraklar pin olarak eklenebilir
- **Hesaplar:** e-posta ve şifre ile kayıt/giriş, şifre sıfırlama. Her kullanıcının pinleri ve planları kendi hesabında
  (Supabase) saklanır ve her cihazdan erişilir. Giriş öncesi bu tarayıcıda eklenen veriler hesaba aktarılabilir.
- Supabase ayarlanmamışsa uygulama giriş istemeden çalışır ve veriler tarayıcıda (localStorage) saklanır
- Masaüstünde sol panel sağ kenarından sürüklenerek genişletilebilir (genişlik hatırlanır, çift tıklayınca varsayılana döner)
- Mobil uyumlu: ana menü ekranın altında simgelerle, içerik alttan açılan panelde
- Harita sunucusu yanıt vermezse harita kendiliğinden yeniden denenir (`lib/mapRetry.ts`)
- Harita açılışta pinlerin olduğu yere sığar; telefonda seçilen yer panelin altında kalmaz, üstteki görünür alana ortalanır
- **Haritada arama:** haritanın üstündeki kutuya şehir, ülke ya da yer adı yazınca harita oraya gider (ülke/şehir sınırına sığar);
  açılan kartta tek dokunuşla "Gittim" ya da "Gitmek istiyorum" pini bırakılır (Nominatim)
- **Pin kategorileri:** şehir, yemek, kafe, müze, simge yapı, doğa, plaj, konaklama, alışveriş, gece hayatı, diğer.
  Kategori pin işaretçisinin içinde simge olarak görünür; aramadan eklenen yerlerde OSM türünden otomatik tahmin edilir.
  Pin listesinde ve Katmanlar menüsünde kategoriye göre süzülür (`lib/categories.ts`)
- **Karanlık mod:** sağ üstteki düğme ya da Profil → Görünüm (cihaza göre / açık / koyu); harita da OpenFreeMap'in gece temasına geçer
- **Telefona yüklenebilir uygulama (PWA):** ana ekrana eklenir, tam ekran açılır. Service worker (`public/sw.js`) uygulama dosyalarını
  ve gezilen harita parçalarını önbelleğe alır; hesaptaki pin, seyahat ve planların son kopyası tarayıcıda tutulur, internet yokken de görünür
- **Android ve iOS uygulaması (hazırlık):** web ile aynı kod Capacitor ile telefon uygulamasına paketlenir; aynı hesap aynı pin ve seyahatleri gösterir.
  Uygulamada hatırlatmalar yerel bildirimdir (uygulama kapalıyken de gelir), paylaşma ve indirme telefonun paylaşım menüsünü açar
  (`lib/native.ts`, `lib/nativeReminders.ts`). Henüz mağazada değil
- **Verilerimi indir:** Profil → Verilerim: tüm veriler JSON (tam yedek), pinler CSV (Excel/Google E-Tablolar) olarak iner
- **Dosyadan içe aktar:** Profil → Verilerim: Trip Pin yedeği (JSON) geri yüklenir (yalnızca eksik pin, seyahat ve planlar eklenir, var olanın üzerine yazılmaz);
  CSV, KML (Google My Maps) ve GPX dosyalarındaki yerler pin olur. Listede olanlar atlanır, ülke sınır dosyasından çevrimdışı bulunur (`lib/importPins.ts`)
- **Hesabımı sil (KVKK):** Profil → Verilerim: "SİL" yazarak onaylanan kalıcı silme; tüm tablolar, fotoğraf/belge dosyaları ve giriş kaydı `delete-account` Edge Function ile silinir
- **Arkadaşlar:** Arkadaşlar sekmesinde herkesin bir arkadaş kodu ve davet bağlantısı (`?friend=KOD`) var; istek kabul edilince
  arkadaşların gezdiği ülkeler görünür. "Kim daha çok ülke gezdi?" sıralaması, seçilen arkadaşla karşılaştırma (ortak ülkeler,
  yalnızca sende / yalnızca onda, onun gitmek isteyip senin gittiğin ülkeler) ve arkadaşın ülkelerini haritada mor boyama.
  Arkadaşlara pinlerin değil yalnızca ülke kodları ve sayılar açılır (`public_profiles`). İstek kabul edilene kadar
  karşı taraf yalnızca adı ve avatarı görür; ülke listesi ve akış kabulden sonra açılır
- **Hız sınırlama:** kullanıcı başına günlük kota: yapay zeka rota planı 5, arkadaşlık isteği 20, seyahate arkadaş ekleme 30;
  rota planlayıcıda tüm kullanıcılar için ayrıca günlük üst sınır (varsayılan 200). Kota dolunca uygulama Türkçe mesajla bildirir.
  Herkesin yazabildiği hata kayıtları dakikada 30 ile sınırlı, aynı hata 10 dakikada bir kez yazılır.
  Ayrıntılar: [`supabase/migrations/015_rate_limits.sql`](supabase/migrations/015_rate_limits.sql), `supabase/functions/_shared/quota.ts`
- **Aktivite akışı:** "Ayşe ilk kez yeni bir ülkeye gitti: Japonya" gibi kayıtlar (gittim/gitmek istiyorum pini, yeni ülke,
  tamamlanan seyahat, hazır rotadan hayal seyahati). Yalnızca arkadaşlar görür; "Arkadaşlarım görsün" ile kapatılabilir
- **Masraf bölüşme:** Bütçe sekmesinde kişiler eklenir (ortak seyahatte sahibi ve ortaklar önerilir), her harcamada ödeyen ve
  bölüşülecek kişiler seçilir; kişi başı ödenen/düşen pay ve en az transferle "kim kime ne kadar göndermeli" hesaplanır
- **Kur çevirici:** Bütçe sekmesinin başında güncel kurla TL, USD ve EUR arasında anlık çeviri (Frankfurter)
- **Hava durumu:** seyahatin Hava sekmesinde her şehir için seyahat tarihlerindeki hava (Open-Meteo, anahtarsız).
  Tarih 16 günden yakınsa tahmin, daha uzaksa geçen yılın aynı günleri, geçmişteyse o günlerde gerçekleşen hava.
  Sıcaklık ve yağışa göre bavul önerileri tek dokunuşla bavul listesine eklenir
- **Belgeler:** uçak bileti, otel rezervasyonu, vize, sigorta gibi dosyalar seyahate eklenir (PDF, JPEG, PNG, HEIC, Wallet kartı;
  en fazla 10 MB, seyahat başına 20). Özel `trip-docs` kovasında tutulur; yalnızca sahibi ve ortaklar 5 dakikalık imzalı bağlantıyla açar
- **Hatırlatmalar:** seyahatin Hatırlat sekmesinde zamanlı hatırlatmalar ve başlangıç tarihine göre öneriler (1 hafta önce,
  online check-in, bir gün önce "pasaportunu unutma"). Zamanı gelince uygulama açıkken tarayıcı bildirimi ve üstte şerit çıkar.
  GitHub Pages statik olduğu için push sunucusu yok: uygulama tamamen kapalıyken bildirim gelmez. Bunun için "Takvime ekle (.ics)"
  hatırlatmaları alarmlı takvim etkinliği olarak indirir; telefonun takvimi zamanında hatırlatır
- **Paylaşım önizlemesi:** site bağlantısı WhatsApp, Telegram, X gibi uygulamalarda resimli kartla görünür (`public/og-image.jpg`, Open Graph).
  GitHub Pages statik olduğu için kart her bağlantıda aynıdır; seyahat paylaşımında mesaja seyahatin adı eklenir ve WhatsApp düğmesi vardır

- **Rota animasyonu:** seyahatin Rota sekmesindeki "Rotayı oynat" düğmesi rotayı ayrı bir haritada oynatır: uçuşlar büyük daire yayıyla ✈️,
  kara yolu 🚗/🚆/🚶 simgesiyle ilerler, duraklar sırayla yanar, altta durak ve kat edilen km görünür. "Video olarak kaydet" aynı animasyonu
  tarayıcıda (MediaRecorder + canvas) kaydeder, hiçbir sunucuya yüklemez; Safari ve güncel Chrome MP4, diğerleri WebM üretir.
  Dosya telefonun paylaş menüsüyle gönderilir ya da indirilir (`lib/routeAnimation.ts`, `components/trip/RouteAnimation.tsx`)
- **Ziyaret hedefleri:** İstatistik sekmesinde "2027'de 5 yeni ülke", "Toplam 50 ülke", "2027'de Japonya ve Peru" gibi hedefler;
  yeni ülke, ülke, şehir, kıta, seyahat, km ya da belirli ülkeler. İlerleme yıllık özetle aynı ölçüyle sayılır.
  Giriş yapılmışsa hesabın kullanıcı verisinde saklanır, ek tablo gerekmez (`lib/goals.ts`)
- **Yerel ipuçları:** seyahatin İpuçları sekmesinde seyahatteki her ülke için Türk vatandaşına vize durumu, priz tipi ve gerilim
  (Türkiye fişleri uyar mı), anlık saat ve Türkiye ile saat farkı (yaz saati dahil, tarayıcı hesaplar), tıklanınca aranan acil numaralar ve
  soldan akan trafik uyarısı. 80 ülkelik statik veri (`lib/localTips.ts`); kimlikle girilen ülkeler (KKTC, Gürcistan, Azerbaycan, Ukrayna, Moldova) ayrıca belirtilir; vize kuralları değişebildiği için konsolosluk.gov.tr'ye yönlendirir
- **Seyahat anketi:** seyahatin Anket sekmesinde ekip "Hangi otel?", "Hangi tarih?" gibi sorular açar; tek ya da çok seçimli oylama,
  canlı yüzde çubukları, kimin neye oy verdiği ve kimin oy vermediği. Soru seyahatin verisinde, oylar `trip_poll_votes` tablosunda
  (herkes yalnızca kendi oy satırını yazar, aynı anda oy verenler birbirini ezmez). [`supabase/migrations/008_trip_polls.sql`](supabase/migrations/008_trip_polls.sql) çalıştırılmalı
- **Hata ekranı ve hata izleme:** bir bölüm çökerse beyaz sayfa yerine "Bir şeyler ters gitti · Sayfayı yenile" ekranı çıkar.
  Yakalanmayan hatalar `client_errors` tablosuna yazılır; kullanıcı kimliği, e-posta, konum ve adresteki sorgu gönderilmez,
  mesajdaki e-posta/anahtar/koordinat benzeri değerler maskelenir (`lib/errorReporting.ts`). [`supabase/migrations/010_client_errors.sql`](supabase/migrations/010_client_errors.sql) çalıştırılmalı

> Yapay zeka planlayıcı şu an kapalı: "Rota planla" sekmesi yalnızca deponun **Settings → Secrets and variables → Actions → Variables**
> bölümünde `PLAN_API_URL` değişkeni tanımlıyken görünür. Açmak için aşağıdaki kurulumun 7. adımını yapıp değişkeni ekle ve yeniden yayınla.

## Hesaplar ve veritabanı (Supabase) kurulumu

1. [supabase.com](https://supabase.com) üzerinde ücretsiz bir proje oluştur.
2. **SQL Editor → New query** bölümüne [`supabase/schema.sql`](supabase/schema.sql) dosyasının içeriğini yapıştırıp **Run** de.
   Bu, `pins`, `plans` ve `trips` tablolarını oluşturur; her kullanıcı yalnızca kendi satırlarını görebilir (Row Level Security).
   Oyunların liderlik tablosu için `quiz_scores` tablosu da oluşur: giriş yapan herkes okuyabilir, skoru istemci doğrudan yazamaz.
   Sıralamalı turlar için [`supabase/migrations/011_quiz_sessions.sql`](supabase/migrations/011_quiz_sessions.sql) ve ardından
   [`supabase/migrations/012_quiz_bank.sql`](supabase/migrations/012_quiz_bank.sql) dosyalarını çalıştır: soruları sunucu seçer,
   her cevabı sunucu saatiyle puanlar ve skoru kendisi yazar. Soru verisi (`lib/games/facts.ts`) değişince
   `node scripts/build-quiz-bank.mjs` ile 012 yeniden üretilip tekrar çalıştırılır.
   Canlı düello Supabase Realtime (broadcast + presence) kullanır; tablo veya ek ayar gerekmez.
   Fotoğraflar ve seyahat paylaşımı için [`supabase/migrations/005_photos_sharing.sql`](supabase/migrations/005_photos_sharing.sql) dosyasını da çalıştır
   (paylaşım tabloları, ortaklar için RLS kuralları, `trip-photos` Storage kovası ve kuralları).
   Arkadaşlar, aktivite akışı ve seyahat belgeleri için ardından [`supabase/migrations/006_social_travel.sql`](supabase/migrations/006_social_travel.sql) dosyasını çalıştır
   (`public_profiles`, `friendships`, `activities` tabloları ve `trip-docs` Storage kovası).
   Seyahat anketleri için [`supabase/migrations/008_trip_polls.sql`](supabase/migrations/008_trip_polls.sql) dosyasını çalıştır (`trip_poll_votes` tablosu).
   Bekleyen arkadaşlık isteğinde profili gizlemek için [`supabase/migrations/013_pending_profile_privacy.sql`](supabase/migrations/013_pending_profile_privacy.sql) dosyasını çalıştır;
   doğrulamak için [`supabase/tests/013_pending_profile_privacy_test.sql`](supabase/tests/013_pending_profile_privacy_test.sql) hatasız bitmeli (her şeyi geri alır).
   Hata kayıtları için [`supabase/migrations/010_client_errors.sql`](supabase/migrations/010_client_errors.sql) dosyasını çalıştır (`client_errors` tablosu; yalnızca ekleme izni var, okuma panelden).
   Mevcut bir kuruluma yalnızca yeni tabloları eklemek için [`supabase/migrations/`](supabase/migrations) içindeki dosyaları çalıştırman yeterli.
3. **Authentication → URL Configuration** bölümünde:
   - **Site URL:** `https://<kullanıcı>.github.io/trip-pin-app/`
   - **Redirect URLs:** aynı adres ve yerel geliştirme için `http://localhost:3000/**`
4. **Project Settings → API** bölümünden *Project URL* ve *publishable* (eski adıyla *anon public*) anahtarı al.
   Bu anahtar tarayıcıda çalışmak üzere tasarlanmıştır, gizli değildir; verileri RLS kuralları korur.
5. GitHub deposunda **Settings → Secrets and variables → Actions → Variables** bölümüne ekle:
   `SUPABASE_URL` ve `SUPABASE_KEY`. Sonraki yayında giriş ekranı açılır.
   Yerelde aynı değerleri `.env.local` dosyasına `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_KEY` olarak yaz.
6. Edge Function'ların otomatik yayınlanması için bir kez: Supabase'de **Account → Access Tokens** bölümünden bir token oluştur,
   GitHub deposunda **Settings → Secrets and variables → Actions → Secrets** bölümüne `SUPABASE_ACCESS_TOKEN` adıyla ekle.
   Bundan sonra `supabase/functions` altında değişiklik main'e birleştiğinde fonksiyonlar
   ([`deploy-functions.yml`](.github/workflows/deploy-functions.yml) ile) kendiliğinden yüklenir; Actions sekmesinden elle de çalıştırılabilir.
   Elle yüklemek istersen (Supabase CLI ile, depo kökünde):
   `supabase functions deploy delete-account --project-ref <proje-ref>`.
   `SUPABASE_URL` ve `SUPABASE_SERVICE_ROLE_KEY` Supabase tarafından otomatik verilir; service role anahtarı hiçbir zaman depoya
   ya da `NEXT_PUBLIC_*` değişkenine yazılmaz.
7. Yapay zeka rota planlayıcı için:
   - [`supabase/migrations/014_ai_usage.sql`](supabase/migrations/014_ai_usage.sql) ve
     [`supabase/migrations/015_rate_limits.sql`](supabase/migrations/015_rate_limits.sql) dosyalarını çalıştır (günlük kota tabloları).
     015 çalıştırılmadan fonksiyonun yeni sürümü yayınlanırsa planlayıcı "kota tablosu yok" der.
   - [console.anthropic.com](https://console.anthropic.com) üzerinden bir Claude API anahtarı al ve Supabase secret'ı olarak kaydet:
     `supabase secrets set ANTHROPIC_API_KEY=<anahtar> --project-ref <proje-ref>`
     (isteğe bağlı: `PLAN_DAILY_LIMIT` (varsayılan 5), `PLAN_GLOBAL_DAILY_LIMIT` (tüm kullanıcılar, varsayılan 200), `PLAN_MODEL` (varsayılan `claude-opus-5-5`), `PLAN_EFFORT` (`low`/`medium`/`high`, varsayılan `low`)).
   - Fonksiyon 6. adımdaki otomatik yayınla yüklenir (elle: `supabase functions deploy plan-trip --project-ref <proje-ref>`).
   - GitHub deposunun Actions değişkenlerine `PLAN_API_URL` = `https://<proje-ref>.supabase.co/functions/v1/plan-trip` ekle.
8. Gerçek yol çizgisi için (isteğe bağlı; açılmazsa rota kuş uçuşu çizilir, Google Maps bağlantıları yine çalışır):
   - OpenRouteService artık HeiGIT hesabıyla çalışıyor: [account.heigit.org/signup](https://account.heigit.org/signup) üzerinden ücretsiz hesap aç,
     panelde anahtarı **Copy** düğmesiyle kopyala (yıldızlı görünen kısaltmayı değil). Fonksiyon `api.heigit.org` adresini kullanır.
   - Anahtarı Supabase secret'ı olarak kaydet: `supabase secrets set ORS_API_KEY=<anahtar> --project-ref <proje-ref>`
     (isteğe bağlı: `ROUTE_DAILY_LIMIT` (kullanıcı başına günlük istek, varsayılan 60), `ROUTE_GLOBAL_DAILY_LIMIT` (tüm kullanıcılar, varsayılan 150)).
     Kota tabloları 7. adımdaki `014` ve `015` dosyalarıdır; yeni SQL gerekmez.
   - Fonksiyon 6. adımdaki otomatik yayınla yüklenir (elle: `supabase functions deploy road-route --project-ref <proje-ref>`).
   - GitHub deposunun Actions değişkenlerine `ROUTE_API_URL` = `https://<proje-ref>.supabase.co/functions/v1/road-route` ekle.

> Supabase'in ücretsiz e-posta gönderimi saatte birkaç e-postayla sınırlıdır. Çok kullanıcı olacaksa
> **Authentication → Emails → SMTP Settings** ile kendi e-posta servisini bağla ya da e-posta doğrulamasını kapat.
> Kendi SMTP'ni bağladığında kayıt, doğrulama ve şifre sıfırlama e-postalarının sınırını **Authentication → Rate Limits**
> bölümünden ayarla (ör. saatte 30 e-posta); aynı adrese 60 saniyeden sık e-posta zaten gönderilmez.
> Uygulamanın kendi gönderdiği e-postalar (C4) `_shared/quota.ts` ile kullanıcı başına günlük kotaya bağlanır.

## Geliştirme

```bash
npm install
npm run dev     # http://localhost:3000
npm run lint    # tip kontrolü
npm test        # birim testleri (Vitest, lib/__tests__)
npm run build   # statik çıktı: out/
npx playwright install chromium   # bir kez
npm run e2e     # uçtan uca duman testi (Playwright, e2e/): out/ yerel modda sunulur
```

Duman testi Supabase ayarı olmadan derlenmiş `out/` üzerinde çalışır (giriş yok, veriler localStorage'da):
pin ekler, seyahat oluşturur ve seyahatin Rota bölümünün açıldığını doğrular. Her PR'da `pr-check.yml` ile de çalışır.

## Android ve iOS uygulaması

`android/` ve `ios/` klasörleri Capacitor projeleridir; uygulama ekranları ayrı yazılmaz, web derlemesi (`out/`) pakete kopyalanır.
Node 24 gerekir (Capacitor 9).

```bash
npm run mobile:sync        # web'i derler ve iki projeye kopyalar (NEXT_PUBLIC_SUPABASE_* değerleri .env.local'dan gelir)
npx cap open android       # Android Studio
npx cap open ios           # Xcode (yalnızca Mac)
```

Her PR'da [`mobile.yml`](.github/workflows/mobile.yml) iki uygulamayı da derler, emülatörde ve simülatörde açar. Telefonda denemek için
GitHub'da çalışmanın **Artifacts** bölümünden `trip-pin-android-apk` indirilip kurulur (her derleme farklı imzalandığı için önce eski sürüm kaldırılır).
Uygulama kimliği (`com.tayfundoganay.trippin`, `capacitor.config.ts`) mağazaya ilk yüklemeden sonra değiştirilemez.

## Yayınlama

`main` dalına her push'ta GitHub Actions uygulamayı derleyip GitHub Pages'e yayınlar
(`.github/workflows/deploy-pages.yml`). Adres: `https://<kullanıcı>.github.io/trip-pin-app/`

`supabase/functions` altında değişiklik içeren her birleştirmede Edge Function'lar da Supabase'e yüklenir
(`.github/workflows/deploy-functions.yml`, `SUPABASE_ACCESS_TOKEN` secret'ı gerekir).

Teknolojiler: Next.js (statik export), React, TypeScript, MapLibre GL.
