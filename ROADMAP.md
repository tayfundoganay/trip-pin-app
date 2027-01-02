# 🗺️ Trip Pin: Vizyon ve Yol Haritası

_Son güncelleme: 16 Aralık 2026_

## Vizyon

**Trip Pin, gezginin hem hafızası hem de planlayıcısı olsun.** Gittiğin her yer haritanda kalıcı bir iz bırakır,
gitmek istediğin her yer için yapay zeka sana uygun, gerçekçi ve paylaşılabilir bir rota hazırlar.
Arkadaşlarınla birlikte planlar, gezdikten sonra hikâyeni tek dokunuşla paylaşırsın.

Üç temel söz:

1. **Hatırla:** pinler, seyahat günlüğü, fotoğraflar, istatistikler ve yıllık özet (büyük ölçüde hazır).
2. **Planla:** gün gün rota, bütçe, liste, hava, belgeler; yapay zeka ile kişisel rota (sıradaki büyük adım).
3. **Paylaş:** arkadaşlar, ortak seyahat, oyunlar; seyahat hikâyesi, poster ve video ile büyüme.

## Bugün neredeyiz (Aralık 2026)

- Web MVP GitHub Pages'te yayında (Next.js statik export + Supabase). PR #1–#31 birleşti.
- Hazır olanlar: pinler, seyahat günlüğü ve bölümleri (rota, bütçe, liste, hava, belgeler, hatırlatma, anket),
  arkadaşlar ve aktivite akışı, oyunlar ve liderlik, PWA ve çevrimdışı, karanlık mod, kural tabanlı rota önerileri.
- Eksikler: otomatik test yok, PR'larda CI yok, hata izleme yok, yapay zeka servisi (`PLAN_API_URL`) yok,
  liderlik skorları istemciden geldiği için hile yapılabilir, hesap silme yok.

## Fazlar

| Faz | Hedef | Zaman (tahmini) | Bitti sayılır, eğer… |
|---|---|---|---|
| **1. Sağlamlaştırma** | Güvenli, ölçülebilir, test edilen bir temel | Ocak 2027 | PR'larda CI çalışıyor, liderlik hilesi kapalı, hesap silme var, hata izleme açık |
| **2. Yapay zeka** | "Yakında" yazan rota planlayıcı gerçekten çalışsın | Şubat 2027 | Kullanıcı bir yer ve gün sayısı girip 1 dakikadan kısa sürede kaydedilebilir bir plan alıyor |
| **3. Paylaşım ve büyüme** | Her seyahat yeni kullanıcı getirsin | Mart 2027 | Seyahat hikâyesi, kazı-kazan poster ve e-posta davetleri yayında |
| **4. Ölçüm ve lansman** | Gerçek kullanıcıya açılış | Nisan 2027 | Analitik panosu, alan adı ve tanıtım sayfası, mağaza (TWA/PWA) listelemesi |

## İş kolları (ajanlar)

Her iş kolu ayrı bir Claude ajanına (ayrı proje başlığı / thread) verilebilir. Ajanlar birbirinin dosyalarına
dokunmamaya çalışır; ortak dosyalar (`TripPinApp.tsx`, `lib/types.ts`, `README.md`) küçük ve odaklı değişikliklerle düzenlenir.
Her iş maddesinin GitHub'da bir issue'su vardır (`roadmap` etiketi + iş kolu etiketi + faz milestone'u).

### A. 🛡️ Güvenlik ve Altyapı (`ws:guvenlik`)

**Kapsam:** Supabase şeması, RLS kuralları, Edge Function'lar, kimlik doğrulama, KVKK.
**Dosyalar:** `supabase/`, `lib/supabase.ts`, `lib/leaderboard.ts`, `lib/social.ts`, `components/AuthScreen.tsx`, `components/ProfilePanel.tsx` (hesap bölümü).

| # | İş | Faz | Kabul ölçütü |
|---|---|---|---|
| A1 | Liderlik hilesini kapat | 1 | Skor doğrudan `quiz_scores`'a yazılamıyor; bir RPC/Edge Function oyun oturumunu (soru sayısı, süre, üst sınır) doğrulayıp yazıyor. Elle atılan 999999 puan reddediliyor |
| A2 | Bekleyen arkadaşlık isteğinde profil görünürlüğü | 1 | İstek kabul edilmeden karşı taraf yalnızca ad ve avatarı görür; ülke listesi kabulden sonra açılır (RLS testiyle doğrulanır) |
| A3 | "Hesabımı sil" (KVKK) | 1 | Profil → Verilerim'de onaylı silme; tüm tablolar, Storage dosyaları ve `auth.users` kaydı silinir (Edge Function, service role yalnızca sunucuda) |
| A4 | Hız sınırlama ve kötüye kullanım | 2 | Yapay zeka ve e-posta uçlarında kullanıcı başına günlük kota ✅ bu PR ile (`015_rate_limits.sql`, `_shared/quota.ts`; Auth e-postaları panelden) |
| A5 | Yedekleme ve geri dönüş notu | 4 | `docs/operasyon.md`: Supabase yedeği, anahtar döndürme, olay anında yapılacaklar |

### B. 🤖 Yapay Zeka (`ws:yapay-zeka`)

**Kapsam:** Supabase Edge Function + Claude API ile planlama ve tanıma.
**Dosyalar:** `supabase/functions/`, `components/PlanPanel.tsx`, `lib/recommend.ts`, `lib/types.ts` (`TripPlan`).

| # | İş | Faz | Kabul ölçütü |
|---|---|---|---|
| B1 | Yapay zeka rota planlayıcı | 2 | `supabase/functions/plan-trip` Claude ile `TripPlan` JSON üretir (şema doğrulamalı); anahtar Supabase secret'ında; `PLAN_API_URL` tanımlanınca "yakında" yazısı kalkar; giriş zorunlu, günlük kota (A4) |
| B2 | Profile göre kişiselleştirme | 2 | İstek `recommendationContext()` (ilgi, tempo, bütçe, gidilen yerler) ile zenginleşir; gidilmiş yerler önerilmez |
| B3 | Planı sohbetle düzenleme | 3 | "2. günü daha sakin yap" gibi bir istekle plan güncellenir, fark gösterilir |
| B4 | Fotoğraftan pin | 3 | Yüklenen fotoğrafın EXIF konumu yoksa Claude görüntüden yer tahmini önerir; kullanıcı onaylamadan pin oluşmaz |
| B5 | Seyahat özeti yazarı | 3 | Günlük notları ve duraklardan kısa bir seyahat hikâyesi metni (C1 ile birlikte) |

### C. 📣 Paylaşım ve Büyüme (`ws:paylasim`)

**Kapsam:** Görsel paylaşım çıktıları, davetler, e-posta, tanıtım.
**Dosyalar:** `components/YearSummary.tsx`, `components/trip/RouteAnimation.tsx`, `components/trip/TripShare.tsx`, yeni `components/share/`.

| # | İş | Faz | Kabul ölçütü |
|---|---|---|---|
| C1 | Seyahat hikâyesi | 3 | 9:16 kaydırmalı hikâye (kapak, harita, fotoğraflar, istatistik); PNG/video olarak iner ve paylaşılır |
| C2 | Kazı-kazan dünya posteri | 3 | Gezilen ülkeler boyalı, yazdırılabilir A3/A4 PDF ya da yüksek çözünürlüklü PNG ✅ bu PR ile |
| C3 | Rota videosu paylaşımı | 3 | Rota animasyonu müzik/başlık kartıyla tek dokunuşla paylaşılır; dikey (9:16) seçenek |
| C4 | E-posta (Resend) | 3 | Seyahat daveti, arkadaşlık isteği ve hatırlatma e-postaları Edge Function üzerinden; kullanıcı kapatabilir |
| C5 | Alan adı ve tanıtım sayfası | 4 | Özel alan adı, giriş yapmamış ziyaretçiye tanıtım sayfası, SEO ve Open Graph |
| C6 | Mağaza listelemesi | 4 | PWA → Android TWA (Play Store); iOS için ana ekrana ekleme rehberi |

### D. ✅ Kalite, Test ve Performans (`ws:kalite`)

**Kapsam:** Test altyapısı, CI, performans, erişilebilirlik, hata izleme, analitik.
**Dosyalar:** `.github/workflows/`, `tests/`, `next.config.ts`, `package.json`, büyük bileşenlerin bölünmesi.

| # | İş | Faz | Kabul ölçütü |
|---|---|---|---|
| D1 | PR'larda CI | 1 | Her PR'da tip kontrolü ve derleme çalışır (`pr-check.yml`) ✅ bu PR ile |
| D2 | Birim testleri | 1 | Vitest; `lib/` içindeki saf fonksiyonlar (stats, split, stays, route, merge, sorting, goals) için testler CI'da |
| D3 | Uçtan uca duman testi | 1 | Playwright: giriş yapmadan pin ekle → seyahat oluştur → rota sekmesi açılır ✅ bu PR ile |
| D4 | Hata izleme | 1 | Global hata yakalayıcı + `ErrorBoundary`; hatalar Supabase `client_errors` tablosuna (ya da Sentry'ye) düşer, kişisel veri gönderilmez |
| D5 | Performans ve tembel yükleme | 1 | Oyunlar, rota animasyonu, istatistik ve harita katmanları `dynamic()` ile ayrı parçalarda; ilk JS boyutu en az %30 küçülür (önce/sonra ölçümü PR'da) |
| D6 | `TripPinApp.tsx` ve `TripsPanel.tsx`'i bölme | 2 | 800+ satırlık dosyalar davranış değişmeden daha küçük bileşenlere ayrılır |
| D7 | Gizlilik dostu analitik | 4 | Çerezsiz sayım (ör. Plausible/Umami ya da kendi `events` tablosu); kayıt, pin, seyahat, paylaşım hunisi |
| D8 | Erişilebilirlik turu | 4 | Klavyeyle gezinme, kontrast, ekran okuyucu etiketleri; Lighthouse erişilebilirlik ≥ 90 |

### E. 🗺️ Harita ve Rota (`ws:harita`)

**Kapsam:** Seyahat rotasının haritada çizimi, mesafe/süre, dış harita uygulamalarına bağlantı.
**Dosyalar:** `components/trip/TripRoute.tsx`, `components/MapView.tsx`, `lib/route.ts`, `lib/googleMaps.ts`, `lib/roadRoute.ts`, `supabase/functions/road-route/`.

| # | İş | Faz | Kabul ölçütü |
|---|---|---|---|
| E1 | Gerçek yol tarifi ve yol çizgisi | 2 | Her bacak Google Maps'te açılır (araba, yürüyüş, tren/toplu taşıma); arabalı bölümler tek bağlantıda. `ROUTE_API_URL` tanımlıysa araba ve yürüyüş bacakları OpenRouteService ile gerçek yoldan çizilir, km ve süre gerçek yoldan gelir; anahtar Supabase secret'ında, günlük kota (A4) ✅ bu PR ile |

### F. 📱 Mobil ve senkron (`ws:mobil`)

**Kapsam:** Aynı koddan Android ve iOS uygulaması, cihazlar arası anlık eşitleme, mağaza ve lisans şartları.
**Dosyalar:** `android/`, `ios/`, `capacitor.config.ts`, `lib/native.ts`, `lib/nativeReminders.ts`, `lib/cloudList.ts`, `lib/geocode.ts`.

| # | İş | Hedef | Kabul ölçütü |
|---|---|---|---|
| F1 | Yer aramasını lisansa uydur | Ocak | Nominatim'e yazarken istek gitmez, yalnızca "Ara" ile sorulur; ardından anahtarlı servis (Geoapify) Edge Function üzerinden |
| F2 | Kaynaklar, lisanslar ve gizlilik | Ocak | GeoNames, OpenStreetMap ve Wikimedia yazar/lisans bilgisi görünür; gizlilik politikası ve KVKK metni uygulamadan açılır |
| F3 | Android ve iOS kabuğu | Ocak | Capacitor ile iki uygulama derlenir ve açılır; hatırlatma yerel bildirim, paylaşım telefonun menüsü ✅ bu PR ile |
| F4 | Uygulamada açılan bağlantılar | Şubat | Davet, paylaşım ve şifre bağlantısı uygulamayı açar (alan adı, C5 gerekir) |
| F5 | Anlık eşitleme | Şubat | Pinlerde de alan alan birleştirme; açık iki cihazda değişiklik 5 saniyede görünür (Supabase Realtime, SQL gerekir) |
| F6 | Şikayet etme ve engelleme | Mart | Arkadaş ve yer önerisinde şikayet/engelleme ve iletişim adresi (App Store 1.2) |
| F7 | Mağaza yayını | Mart | Play'de 12 kişiyle 14 günlük kapalı test, TestFlight, iki mağazada onay (C6'nın yerini alır) |

## Çalışma kuralları (insan ve ajanlar için)

1. **Birleştirme (merge) her zaman Tayfun'un onayıyla.** Ajanlar PR açar, birleştirmez.
2. **SQL her zaman elle çalıştırılır.** Şema değişiklikleri `supabase/migrations/NNN_ad.sql` olarak PR'a eklenir ve PR açıklamasında
   "Çalıştırılması gereken SQL" diye belirtilir; Supabase'de ajan tarafından çalıştırılmaz. Ayrıca proje dosyalarına `sql/` altına kopyalanır.
3. Gizli anahtarlar (Claude API, Resend, service role) asla depoya ya da istemci koduna girmez; yalnızca Supabase secrets / GitHub secrets.
4. Her PR tek bir iş maddesini (ör. `A1`) kapatır, başlıkta ya da açıklamada kodunu anar ve ilgili issue'ya bağlanır (`Closes #N`).
5. PR'dan önce `npm run lint` ve `npm run build` geçmeli; görünür değişikliklerde masaüstü ve mobil ekran görüntüsü eklenir.
6. Arayüz metinleri Türkçe; README'deki özellik listesi güncellenir.

## Otomatik düzen

| Görev | Sıklık | Ne yapar | Ne yapmaz |
|---|---|---|---|
| **Günlük ilerleme raporu** | Her gün 09:00 (İstanbul) | Son 24 saatte birleşen/açılan PR'lar, açık roadmap issue'ları, sıradaki 3 iş | Kod değiştirmez |
| **Haftalık geliştirme turu** | Her Pazartesi 10:00 (İstanbul) | Sıradaki en öncelikli, SQL gerektirmeyen ya da migration dosyasıyla çözülebilen roadmap issue'sunu seçer, bir dalda uygular, PR açar | Birleştirmez, SQL çalıştırmaz, aynı anda birden fazla açık otomatik PR bırakmaz |

Öncelik sırası: açık faz içinde `ws:kalite` ve `ws:guvenlik` önce, sonra issue numarası küçük olan.
Bir iş insan kararı gerektiriyorsa (ör. ücretli servis seçimi, API anahtarı), otomatik tur PR açmak yerine issue'ya soru yazar ve
bir sonrakine geçer.
