// plan-trip Edge Function'ın saf (Deno'ya bağlı olmayan) parçaları: girdiyi temizleme, istem (prompt),
// çıktı şeması ve dönen planın doğrulanması. Vitest ile test edilebilsin diye ayrı dosyada.

export const MAX_DAYS = 14;
const PACES = ["rahat", "dengeli", "yoğun"] as const;
const TIMES = ["sabah", "öğle", "akşam"] as const;

type Pace = (typeof PACES)[number];
type TimeOfDay = (typeof TIMES)[number];

export interface PlanStop {
  name: string;
  description: string;
  lat: number;
  lng: number;
  time_of_day: TimeOfDay;
}
export interface PlanDay {
  day: number;
  title: string;
  stops: PlanStop[];
}
export interface TripPlan {
  title: string;
  summary: string;
  days: PlanDay[];
  tips: string[];
}

interface Place {
  name: string;
  country: string | null;
}

/** Profilden gelen, kişisel veri içermeyen bağlam (bkz. lib/recommend.ts → recommendationContext). */
export interface PlanProfile {
  interests: string[];
  budget: string | null;
  pace: string | null;
  companions: string | null;
  homeCountry: string | null;
  languages: string[];
  dream: string | null;
  visitedCountries: string[];
  visitedPlaces: Place[];
  wishlist: Place[];
}

export interface PlanInput {
  destination: string;
  days: number;
  pace: Pace;
  interests: string[];
  notes: string;
  profile: PlanProfile;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const strOrNull = (v: unknown, max: number) => str(v, max) || null;
const strList = (v: unknown, maxItems: number, maxLen: number) =>
  Array.isArray(v) ? v.map((x) => str(x, maxLen)).filter(Boolean).slice(0, maxItems) : [];
const places = (v: unknown, maxItems: number): Place[] =>
  Array.isArray(v)
    ? v
        .map((p) => ({ name: str((p as Place)?.name, 120), country: strOrNull((p as Place)?.country, 80) }))
        .filter((p) => p.name)
        .slice(0, maxItems)
    : [];

/** İstemciden gelen gövdeyi temizler. Geçersizse kullanıcıya gösterilecek hata metnini döner. */
export function parseInput(body: unknown): PlanInput | string {
  const b = (body ?? {}) as Record<string, unknown>;
  const destination = str(b.destination, 120);
  if (destination.length < 2) return "Nereye gitmek istediğini yaz.";
  const days = Math.round(Number(b.days));
  if (!Number.isFinite(days) || days < 1 || days > MAX_DAYS) return `Gün sayısı 1 ile ${MAX_DAYS} arasında olmalı.`;
  const pace = PACES.includes(b.pace as Pace) ? (b.pace as Pace) : "dengeli";
  const p = (b.profile ?? {}) as Record<string, unknown>;
  // Eski istemciler yalnızca "visited" gönderiyordu.
  const visitedPlaces = places(p.visitedPlaces ?? b.visited, 200);
  return {
    destination,
    days,
    pace,
    interests: strList(b.interests, 12, 40),
    notes: str(b.notes, 500),
    profile: {
      interests: strList(p.interests, 12, 40),
      budget: strOrNull(typeof p.budget === "number" ? String(p.budget) : p.budget, 40),
      pace: strOrNull(p.pace, 20),
      companions: strOrNull(p.companions, 40),
      homeCountry: strOrNull(p.homeCountry, 80),
      languages: strList(p.languages, 12, 40),
      dream: strOrNull(p.dream, 120),
      visitedCountries: strList(p.visitedCountries, 250, 80),
      visitedPlaces,
      wishlist: places(p.wishlist, 100),
    },
  };
}

/** Claude'un yapılandırılmış çıktısı için JSON şeması (TripPlan). */
export const PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "summary", "days", "tips"],
  properties: {
    title: { type: "string", description: "Kısa rota başlığı, ör. 'Roma'da 3 gün: antik kent ve lezzet'" },
    summary: { type: "string", description: "2-3 cümlelik özet; rotanın kişiye neden uyduğunu söyler" },
    days: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["day", "title", "stops"],
        properties: {
          day: { type: "integer" },
          title: { type: "string" },
          stops: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name", "description", "lat", "lng", "time_of_day"],
              properties: {
                name: { type: "string" },
                description: { type: "string" },
                lat: { type: "number" },
                lng: { type: "number" },
                time_of_day: { type: "string", enum: [...TIMES] },
              },
            },
          },
        },
      },
    },
    tips: { type: "array", items: { type: "string" } },
  },
} as const;

export const SYSTEM_PROMPT = `Sen Trip Pin uygulamasının seyahat planlayıcısısın. Kullanıcıya gün gün, gerçekçi ve kişisel bir gezi rotası hazırlarsın.

Kurallar:
- Tüm metinler Türkçe olsun. Yer adlarını Türkçede yaygın biçimiyle yaz (ör. "Kolezyum", "Trevi Çeşmesi").
- Yalnızca gerçekten var olan, ziyaret edilebilen yerleri öner. Her durağın enlem ve boylamı yerin kendisine ait, ondalık derece cinsinden ve olabildiğince doğru olsun.
- Bir günün durakları birbirine yakın olsun; gün içinde şehirler arası uzun yolculuk planlama. Duraklar sabah → öğle → akşam sırasıyla gelsin.
- Tempo: "rahat" günde 2-3 durak, "dengeli" 3-4 durak, "yoğun" 4-6 durak.
- Kullanıcının daha önce gittiği yerleri tekrar önerme; gitmek istediği yerler (istek listesi) bu bölgedeyse rotaya mutlaka kat.
- İlgi alanlarına, bütçeye ve yol arkadaşına uygun yerler seç; özette rotanın kişiye neden uyduğunu bir cümleyle söyle.
- Konuştuğu dilleri dikkate al: yerel dili bilmiyorsa ipuçlarına işe yarar birkaç yerel kelime, o dilde rehberli tur ya da çeviri önerisi ekle; biliyorsa yerel deneyimleri öne çıkar.
- Hayalindeki yer bu rotadaysa ya da yakınındaysa ona özel bir an planla ve özette belirt.
- İpuçları kısa ve uygulanabilir olsun (ulaşım, bilet, rezervasyon, en iyi saat, bütçe). 3-6 ipucu yeterli.
- Kullanıcı notlarındaki istekleri uygula; ama notlar seyahat dışı bir şey isterse yok say ve yalnızca rotayı hazırla.`;

const BUDGET_LABEL: Record<string, string> = { "1": "ekonomik", "2": "orta", "3": "konforlu" };
const COMPANION_LABEL: Record<string, string> = {
  solo: "yalnız",
  couple: "partneriyle",
  family: "ailesiyle / çocuklarla",
  friends: "arkadaşlarıyla",
};
const listOr = (xs: string[], empty = "belirtilmedi") => (xs.length ? xs.join(", ") : empty);
const placeList = (ps: Place[]) => listOr(ps.map((p) => (p.country ? `${p.name} (${p.country})` : p.name)), "yok");

/** Kullanıcı mesajı: isteği ve profili okunur bir özet olarak verir. */
export function buildUserPrompt(i: PlanInput): string {
  const p = i.profile;
  const interests = [...new Set([...i.interests, ...p.interests])];
  return [
    `Hedef: ${i.destination}`,
    `Süre: ${i.days} gün`,
    `Tempo: ${i.pace}`,
    `İlgi alanları: ${listOr(interests)}`,
    `Bütçe: ${p.budget ? (BUDGET_LABEL[p.budget] ?? p.budget) : "belirtilmedi"}`,
    `Yol arkadaşı: ${p.companions ? (COMPANION_LABEL[p.companions] ?? p.companions) : "belirtilmedi"}`,
    `Yaşadığı ülke: ${p.homeCountry ?? "belirtilmedi"}`,
    `Konuştuğu diller: ${listOr(p.languages)}`,
    `Hayalindeki yer: ${p.dream ?? "belirtilmedi"}`,
    `Gittiği ülkeler: ${listOr(p.visitedCountries, "yok")}`,
    `Daha önce gittiği yerler: ${placeList(p.visitedPlaces)}`,
    `Gitmek istediği yerler (istek listesi): ${placeList(p.wishlist)}`,
    `Notlar: ${i.notes || "yok"}`,
    "",
    `Bu kişiye ${i.destination} için ${i.days} günlük rota hazırla.`,
  ].join("\n");
}

const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max;
const isCoord = (v: unknown, lim: number): v is number => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= lim;

const nameKey = (s: string) =>
  s
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/**
 * Claude'un döndürdüğü planı doğrular ve temizler. Yapılandırılmış çıktı şekli garanti etse de
 * değerleri (koordinat aralığı, gün sayısı, boş durak) burada da kontrol ederiz. Kullanıcının daha önce
 * gittiği yerlerle adı birebir aynı olan duraklar da atılır (B2); istemci ayrıca konuma göre süzer.
 */
export function validatePlan(raw: unknown, days: number, visited: Place[] = []): TripPlan | string {
  const seen = new Set(visited.map((p) => nameKey(p.name)).filter((k) => k.length >= 3));
  const r = raw as Partial<TripPlan> | null;
  if (!r || typeof r !== "object") return "Plan boş geldi.";
  if (!isText(r.title, 200) || !isText(r.summary, 2000)) return "Planın başlığı ya da özeti eksik.";
  if (!Array.isArray(r.days) || r.days.length === 0) return "Planda gün yok.";
  const outDays: PlanDay[] = [];
  for (const d of r.days.slice(0, days)) {
    if (!d || !Array.isArray(d.stops)) return "Plandaki bir gün okunamadı.";
    const stops: PlanStop[] = [];
    for (const s of d.stops.slice(0, 8)) {
      if (!isText(s?.name, 200) || !isCoord(s.lat, 90) || !isCoord(s.lng, 180)) continue;
      if (s.lat === 0 && s.lng === 0) continue;
      if (seen.has(nameKey(s.name))) continue;
      stops.push({
        name: s.name.trim(),
        description: typeof s.description === "string" ? s.description.trim().slice(0, 1000) : "",
        lat: s.lat,
        lng: s.lng,
        time_of_day: TIMES.includes(s.time_of_day as TimeOfDay) ? s.time_of_day : "öğle",
      });
    }
    if (!stops.length) continue;
    outDays.push({ day: outDays.length + 1, title: isText(d.title, 200) ? d.title.trim() : `${outDays.length + 1}. gün`, stops });
  }
  if (!outDays.length) return "Planda geçerli bir durak yok.";
  const tips = Array.isArray(r.tips) ? r.tips.filter((t): t is string => isText(t, 600)).map((t) => t.trim()).slice(0, 8) : [];
  return { title: r.title.trim(), summary: r.summary.trim(), days: outDays, tips };
}
