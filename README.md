# 📍 Trip Pin

Gezdiğin yerleri haritada işaretle, gitmek istediklerini listele ve (yakında) yapay zeka ile gün gün gezi rotası planla.

## Özellikler (web MVP)

- **Harita:** MapLibre GL + OpenFreeMap (OpenStreetMap verisi, API anahtarı gerekmez)
- **Pinler:** "Gittim" / "Gitmek istiyorum" pinleri, yer arama (Nominatim) veya haritaya tıklayarak ekleme, tarih ve not
- **İstatistikler:** gezilen yer, ülke ve gidilecek yer sayıları
- **Rota planlama arayüzü:** varış noktası, gün, tempo ve ilgi alanları formu; gelen plan haritada gün gün renkli rota olarak çizilir, planlar kaydedilebilir, duraklar pin olarak eklenebilir
- Veriler şimdilik tarayıcıda (localStorage) saklanır
- Mobil uyumlu (alttan açılan panel)

> Yapay zeka planlama servisi (backend) ayrı olarak kurulacak. Hazır olduğunda deponun
> **Settings → Secrets and variables → Actions → Variables** bölümüne `PLAN_API_URL` değişkeni eklenir;
> servis `POST` isteğine `{ plan: TripPlan }` döndürmelidir (`lib/types.ts`).

## Geliştirme

```bash
npm install
npm run dev     # http://localhost:3000
npm run lint    # tip kontrolü
npm run build   # statik çıktı: out/
```

## Yayınlama

`main` dalına her push'ta GitHub Actions uygulamayı derleyip GitHub Pages'e yayınlar
(`.github/workflows/deploy-pages.yml`). Adres: `https://<kullanıcı>.github.io/trip-pin-app/`

Teknolojiler: Next.js (statik export), React, TypeScript, MapLibre GL.
