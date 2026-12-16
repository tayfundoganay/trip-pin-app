# Trip Pin: ajanlar için notlar

Yol haritası ve iş kolları: [ROADMAP.md](ROADMAP.md). Özellikler ve kurulum: [README.md](README.md).

- Next.js statik export (GitHub Pages) + Supabase. Sunucu kodu yalnızca Supabase Edge Function olarak yazılır.
- Kontroller: `npm run lint` (tsc) ve `npm run build`. İkisi de geçmeden PR açma.
- **Birleştirme yapma.** PR aç, Tayfun onaylar ve birleştirir.
- **Supabase'de SQL çalıştırma.** Şema değişikliği `supabase/migrations/NNN_ad.sql` dosyası olarak PR'a eklenir,
  PR açıklamasında "Çalıştırılması gereken SQL" başlığıyla belirtilir.
- Gizli anahtar (Claude API, Resend, service role) depoya veya `NEXT_PUBLIC_*` değişkenine girmez.
- Arayüz metinleri ve commit mesajları Türkçe. Görünür değişiklikte README özellik listesini güncelle.
- Bir PR = bir roadmap maddesi (ör. `A1`), ilgili issue'ya `Closes #N` ile bağlanır.
