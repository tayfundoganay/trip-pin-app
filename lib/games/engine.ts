// Bütün bilgi yarışmalarının ortak soru motoru: soru üretme, puanlama, zorluk ve bölge filtresi.
// Bir oyun bir ya da daha fazla soru türünden oluşur (karışık mod hepsini kullanır).

import { CONTINENTS, COUNTRIES, type Continent } from "../countries";
import { FACT_CODES, FACTS, type FactItem } from "./facts";

export type GameId = "flags" | "food" | "famous" | "landmarks" | "capitals" | "currency" | "shapes" | "map" | "mixed";

export type QType =
  | "flag"
  | "food"
  | "famous"
  | "famousRev"
  | "landmark"
  | "capital"
  | "currency"
  | "language"
  | "shape"
  | "map";

export type Prompt =
  /** Bayrak görseli. */
  | { kind: "flag"; code: string }
  /** Ülke bayrağı ve adı (başkent, para birimi, dil, neyle meşhur sorularında). */
  | { kind: "country"; code: string }
  /** Wikipedia görseli; `caption` cevaptan önce de görünür, `hidden` yalnızca cevaptan sonra. */
  | { kind: "image"; wiki: string; caption?: string; hidden?: string; emoji?: string }
  /** Emoji ve metin ipucu. */
  | { kind: "text"; emoji?: string; text: string }
  /** Ülkenin silüeti. */
  | { kind: "shape"; code: string }
  /** Haritada bulunacak yer. */
  | { kind: "map"; place: string; lat: number; lng: number; code: string; highlight: boolean };

export interface Choice {
  id: string;
  label: string;
  /** Şıkta küçük bayrak göstermek için ülke kodu. */
  flag?: string;
}

export interface Question {
  type: QType;
  /** Sorunun ilgili olduğu ülke. */
  country: string;
  /** Soru cümlesi. */
  title: string;
  prompt: Prompt;
  /** Çoktan seçmeli şıklar (haritada bul sorusunda yok). */
  choices: Choice[];
  /** Doğru şıkkın id'si (haritada bul sorusunda boş). */
  answer: string;
  /** Doğru cevabın okunur hali. */
  answerLabel: string;
  /** Sonuçta "Bilemediklerin" listesinde görünen konu (ör. "Paella", "Japonya"). */
  subject: string;
}

export type RegionMode = "all" | Continent | "visited";
export type Difficulty = "kolay" | "normal" | "zor";

export const QUESTIONS_PER_ROUND = 10;
const OPTION_COUNT = 4;
/** Haritada bul: bu kadar km içindeki tahminler "doğru" sayılır. */
export const MAP_CORRECT_KM = 300;

export const DIFFICULTIES: { id: Difficulty; label: string; seconds: number; hint: string }[] = [
  { id: "kolay", label: "Kolay", seconds: 20, hint: "Şıklar farklı kıtalardan, soru başına 20 sn" },
  { id: "normal", label: "Normal", seconds: 15, hint: "Şıklar aynı kıtadan, soru başına 15 sn" },
  { id: "zor", label: "Zor", seconds: 8, hint: "Şıklar aynı kıtadan, soru başına 8 sn" },
];
const MAP_SECONDS: Record<Difficulty, number> = { kolay: 30, normal: 20, zor: 12 };

export const difficultyInfo = (d: Difficulty) => DIFFICULTIES.find((x) => x.id === d) ?? DIFFICULTIES[1];

export function difficultyHint(game: GameId, d: Difficulty) {
  if (game !== "map") return difficultyInfo(d).hint;
  return d === "kolay"
    ? `Ülke haritada vurgulanır, soru başına ${MAP_SECONDS.kolay} sn`
    : `Ülke vurgulanmaz, soru başına ${MAP_SECONDS[d]} sn`;
}

export function questionLimitMs(q: Pick<Question, "type">, d: Difficulty) {
  return (q.type === "map" ? MAP_SECONDS[d] : difficultyInfo(d).seconds) * 1000;
}

export interface GameInfo {
  id: GameId;
  icon: string;
  title: string;
  description: string;
  /** Bu oyunda sorulabilecek soru türleri. */
  types: QType[];
}

export const GAMES: GameInfo[] = [
  { id: "flags", icon: "🏳️", title: "Bayrak bilmece", description: "Bayrağı gör, dört şıktan ülkeyi bul.", types: ["flag"] },
  { id: "food", icon: "🍜", title: "Mutfak bilmecesi", description: "Pizza, suşi, paella… Yemek hangi ülkenin?", types: ["food"] },
  { id: "famous", icon: "⭐", title: "Neyle meşhur?", description: "Tango, kanguru, sauna… İpucundan ülkeyi bul ya da ülkenin neyle ünlü olduğunu seç.", types: ["famous", "famousRev"] },
  { id: "landmarks", icon: "🏛️", title: "Simge yapılar", description: "Fotoğraftaki yer hangi ülkede?", types: ["landmark"] },
  { id: "capitals", icon: "🏙️", title: "Başkentler", description: "Ülkeyi gör, başkentini bul.", types: ["capital"] },
  { id: "currency", icon: "💱", title: "Para ve dil", description: "Yen, peso, rupi… Ülkenin parasını ve dilini bil.", types: ["currency", "language"] },
  { id: "shapes", icon: "🗺️", title: "Silüet bilmece", description: "Sınır çizgisinden ülkeyi tanı.", types: ["shape"] },
  { id: "map", icon: "🎯", title: "Haritada bul", description: "Şehri haritada işaretle; ne kadar yaklaşırsan o kadar puan.", types: ["map"] },
  {
    id: "mixed",
    icon: "🎲",
    title: "Karışık",
    description: "Her kategoriden rastgele sorular. Düello için ideal.",
    types: ["flag", "food", "famous", "famousRev", "landmark", "capital", "currency", "language", "shape"],
  },
];

export const gameInfo = (id: GameId) => GAMES.find((g) => g.id === id) ?? GAMES[0];

// ── Rastgelelik ──

export type Rng = () => number;

/** Tohumlu rastgele sayı üreteci (günün sorusu herkese aynı gelsin diye). */
export function seededRng(seed: string): Rng {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const pickOne = <T>(arr: readonly T[], rng: Rng) => arr[Math.floor(rng() * arr.length)];
/** `variant` verilmişse o sıradaki öğe (sunucunun seçtiği soru), yoksa rastgele biri. */
const pickVariant = <T>(arr: readonly T[], rng: Rng, variant?: number): T | undefined =>
  variant === undefined ? pickOne(arr, rng) : arr[variant];

// ── Ülke havuzları ──

/** Bayrak bilmece: bağımsız ülkeler + bayrağı tanınan birkaç bölge. */
const FLAG_EXTRA = new Set(["TW", "XK", "PS"]);
export const FLAG_CODES = Object.keys(COUNTRIES).filter((c) => COUNTRIES[c][2] === 1 || FLAG_EXTRA.has(c));

export const countryNameTr = (code: string) => COUNTRIES[code]?.[0] ?? code;
export const continentOf = (code: string) => COUNTRIES[code]?.[1];

export function flagUrl(code: string) {
  return `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/flags/${code.toLowerCase()}.svg`;
}

/** Silüeti tanınabilir ülkeler (küçük ada ülkeleri ve parçalı sınırlar hariç). */
const SHAPE_SKIP = new Set(["SG", "FJ", "JM"]);

/** Bir soru türünün sorulabileceği ülkeler. */
export function eligible(type: QType): string[] {
  switch (type) {
    case "flag":
      return FLAG_CODES;
    case "food":
      return FACT_CODES.filter((c) => FACTS[c].dish?.length);
    case "famous":
    case "famousRev":
      return FACT_CODES.filter((c) => FACTS[c].fam?.length);
    case "landmark":
      return FACT_CODES.filter((c) => FACTS[c].land?.length);
    case "currency":
      // Euro gibi birçok ülkenin ortak para birimi sorulmaz.
      return FACT_CODES.filter((c) => FACT_CODES.filter((o) => FACTS[o].cur === FACTS[c].cur).length < 3);
    case "shape":
      return FACT_CODES.filter((c) => !SHAPE_SKIP.has(c));
    default:
      return FACT_CODES;
  }
}

/** Oyundaki sorulabilecek ülke kodları (bölge filtresine göre). */
export function questionPool(game: GameId, region: RegionMode, visited: Iterable<string>): string[] {
  const all = new Set(gameInfo(game).types.flatMap(eligible));
  // Karışık modda bayrak soruları da yalnızca bilinen ülkelerden gelir.
  const base = game === "flags" ? [...all] : [...all].filter((c) => FACTS[c]);
  if (region === "visited") {
    const v = new Set(visited);
    return base.filter((c) => v.has(c));
  }
  if (region === "all") return base;
  return base.filter((c) => continentOf(c) === region);
}

/** Bölge filtresinde gösterilecek kıtalar (yeterince ülkesi olanlar). */
export function regionContinents(game: GameId) {
  return CONTINENTS.filter((c) => questionPool(game, c.code, []).length >= OPTION_COUNT);
}

export const regionName = (m: RegionMode) =>
  m === "all" ? "Tüm dünya" : m === "visited" ? "Gezdiğin ülkeler" : (CONTINENTS.find((c) => c.code === m)?.name ?? m);

// ── Şık üretme ──

/** Ülke şıkları: zorlukta yanlışlar mümkünse aynı kıtadan seçilir. */
function countryChoices(code: string, from: string[], d: Difficulty, rng: Rng, exclude: string[] = [], withFlag = true): Choice[] {
  const cont = continentOf(code);
  const skip = new Set([code, ...exclude]);
  const same = shuffle(from.filter((c) => !skip.has(c) && continentOf(c) === cont), rng);
  const rest = shuffle(from.filter((c) => !skip.has(c) && continentOf(c) !== cont), rng);
  const wrong = (d === "kolay" ? [...rest, ...same] : [...same, ...rest]).slice(0, OPTION_COUNT - 1);
  return shuffle([code, ...wrong], rng).map((c) => ({ id: c, label: countryNameTr(c), ...(withFlag ? { flag: c } : {}) }));
}

/** Değer şıkları (başkent, para, dil, meşhur şey): başka ülkelerin değerlerinden, tekrarsız. */
function valueChoices(
  code: string,
  answer: string,
  valuesOf: (c: string) => string[],
  d: Difficulty,
  rng: Rng,
  banned: Set<string> = new Set(),
): Choice[] {
  const cont = continentOf(code);
  const others = FACT_CODES.filter((c) => c !== code);
  const ordered = [
    ...shuffle(others.filter((c) => continentOf(c) === cont), rng),
    ...shuffle(others.filter((c) => continentOf(c) !== cont), rng),
  ];
  if (d === "kolay") ordered.reverse();
  const seen = new Set([answer, ...banned]);
  const wrong: string[] = [];
  for (const c of ordered) {
    const v = shuffle(valuesOf(c), rng).find((x) => !seen.has(x));
    if (!v) continue;
    seen.add(v);
    wrong.push(v);
    if (wrong.length === OPTION_COUNT - 1) break;
  }
  return shuffle([answer, ...wrong], rng).map((v) => ({ id: v, label: v }));
}

// ── Soru üretme ──

/** Birden çok öğeden birini soran türler; diğerlerinde `variant` hep 0'dır. */
const VARIANT_TYPES = { food: 1, famous: 1, famousRev: 1, landmark: 1, map: 1 } as const;

const DISH_FROM = () => eligible("food");
const FACT_FROM = () => FACT_CODES;

function itemQuestion(
  type: "food" | "famous" | "landmark",
  code: string,
  d: Difficulty,
  rng: Rng,
  variant?: number,
): Question | null {
  const f = FACTS[code];
  const list = type === "food" ? f.dish : type === "famous" ? f.fam : f.land;
  if (!list?.length) return null;
  const item: FactItem | undefined = pickVariant(list, rng, variant);
  if (!item) return null;
  const from = type === "food" ? DISH_FROM() : FACT_FROM();
  const choices = countryChoices(code, from, d, rng, item.x);
  const name = countryNameTr(code);
  if (type === "food")
    return {
      type, country: code, title: "Bu yemek hangi ülkenin mutfağından?",
      prompt: { kind: "image", wiki: item.w ?? item.n, caption: item.n, emoji: "🍽️" },
      choices, answer: code, answerLabel: name, subject: item.n,
    };
  if (type === "landmark")
    return {
      type, country: code, title: "Bu yer hangi ülkede?",
      prompt: { kind: "image", wiki: item.w ?? item.n, hidden: item.n, emoji: "🏛️" },
      choices, answer: code, answerLabel: name, subject: item.n,
    };
  return {
    type, country: code, title: "Hangi ülke bununla meşhur?",
    prompt: { kind: "text", emoji: item.e, text: item.n },
    choices, answer: code, answerLabel: name, subject: item.n,
  };
}

/**
 * Tek soru üretir. `variant` sunucunun seçtiği öğenin sırasıdır (yemek, meşhur şey, simge yapı ya da
 * haritada bul için başkent + şehirler listesi); verilmezse rastgele seçilir. Bkz. `quizBank` (bank.ts).
 */
export function buildQuestion(type: QType, code: string, d: Difficulty, rng: Rng = Math.random, variant?: number): Question | null {
  const name = countryNameTr(code);
  const f = FACTS[code];
  if (variant !== undefined && !(type in VARIANT_TYPES) && variant !== 0) return null;
  switch (type) {
    case "flag":
      return {
        type, country: code, title: "Hangi ülkenin bayrağı?", prompt: { kind: "flag", code },
        choices: countryChoices(code, FLAG_CODES, d, rng, [], false), answer: code, answerLabel: name, subject: name,
      };
    case "shape":
      return {
        type, country: code, title: "Bu silüet hangi ülkenin?", prompt: { kind: "shape", code },
        choices: countryChoices(code, eligible("shape"), d, rng), answer: code, answerLabel: name, subject: name,
      };
    case "food":
    case "famous":
    case "landmark":
      return itemQuestion(type, code, d, rng, variant);
  }
  if (!f) return null;
  switch (type) {
    case "capital":
      return {
        type, country: code, title: "Başkenti neresi?", prompt: { kind: "country", code },
        choices: valueChoices(code, f.cap[0], (c) => [FACTS[c].cap[0]], d, rng), answer: f.cap[0], answerLabel: f.cap[0], subject: name,
      };
    case "currency":
      return {
        type, country: code, title: "Para birimi hangisi?", prompt: { kind: "country", code },
        choices: valueChoices(code, f.cur, (c) => [FACTS[c].cur], d, rng), answer: f.cur, answerLabel: f.cur, subject: name,
      };
    case "language":
      return {
        type, country: code, title: f.lang.length > 1 ? "Resmî dillerinden biri hangisi?" : "Resmî dili hangisi?",
        prompt: { kind: "country", code },
        choices: valueChoices(code, f.lang[0], (c) => FACTS[c].lang, d, rng, new Set(f.lang)),
        answer: f.lang[0], answerLabel: f.lang[0], subject: name,
      };
    case "famousRev": {
      if (!f.fam?.length) return null;
      const item = pickVariant(f.fam, rng, variant);
      if (!item) return null;
      // Bu ülke için de kısmen doğru sayılabilecek şeyler yanlış şık olmasın.
      const banned = new Set([
        ...f.fam.map((x) => x.n),
        ...FACT_CODES.flatMap((c) => (FACTS[c].fam ?? []).filter((x) => x.x?.includes(code)).map((x) => x.n)),
      ]);
      banned.delete(item.n);
      const valuesOf = (c: string) => (FACTS[c].fam ?? []).filter((x) => !x.x?.includes(code)).map((x) => x.n);
      return {
        type, country: code, title: "Bu ülke neyle meşhur?", prompt: { kind: "country", code },
        choices: valueChoices(code, item.n, valuesOf, d, rng, banned), answer: item.n, answerLabel: item.n, subject: name,
      };
    }
    case "map": {
      const places: [string, number, number][] = [f.cap, ...(f.city ?? [])];
      const target = pickVariant(places, rng, variant);
      if (!target) return null;
      const [place, lat, lng] = target;
      return {
        type, country: code, title: "Haritada nerede?",
        prompt: { kind: "map", place, lat, lng, code, highlight: d === "kolay" },
        choices: [], answer: "", answerLabel: `${place}, ${name}`, subject: `${place}, ${name}`,
      };
    }
  }
  return null;
}

/** Bir tur soru üretir; her ülke en çok bir kez sorulur. */
export function buildRound(
  game: GameId,
  pool: string[],
  d: Difficulty,
  rng: Rng = Math.random,
  count = QUESTIONS_PER_ROUND,
): Question[] {
  const types = gameInfo(game).types;
  const inPool = new Set(pool);
  const used = new Set<string>();
  const out: Question[] = [];
  let typeOrder = shuffle(types, rng);
  for (let i = 0; out.length < count && i < count * 4; i++) {
    if (!typeOrder.length) typeOrder = shuffle(types, rng);
    const type = typeOrder.pop()!;
    const candidates = eligible(type).filter((c) => inPool.has(c) && !used.has(c));
    if (!candidates.length) continue;
    const code = pickOne(candidates, rng);
    const q = buildQuestion(type, code, d, rng);
    if (!q || (type !== "map" && q.choices.length < 2)) continue;
    used.add(code);
    out.push(q);
  }
  return out;
}

// ── Puanlama ──

const BASE_POINTS = 100;
const SPEED_POINTS = 50;
const STREAK_STEP = 10;
const STREAK_MAX = 50;
/** Bir sorudan alınabilecek en yüksek puan. */
export const MAX_QUESTION_POINTS = BASE_POINTS + SPEED_POINTS + STREAK_MAX;
/** Haritada bul: mesafe puanı bu km'de sıfıra iner. */
const MAP_ZERO_KM = 2500;

/** İki nokta arası kuş uçuşu mesafe (km). */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const r = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Haritada bul cevabı "enlem,boylam" metni olarak saklanır (düelloda da böyle gönderilir). */
export const encodePoint = (lat: number, lng: number) => `${lat.toFixed(3)},${lng.toFixed(3)}`;
export function decodePoint(s: string): [number, number] | null {
  const [a, b] = s.split(",").map(Number);
  return Number.isFinite(a) && Number.isFinite(b) ? [a, b] : null;
}

export function guessKm(q: Question, choice: string) {
  if (q.prompt.kind !== "map") return null;
  const p = decodePoint(choice);
  return p ? distanceKm(p[0], p[1], q.prompt.lat, q.prompt.lng) : null;
}

export function isCorrect(q: Question, choice: string) {
  if (q.type === "map") {
    const km = guessKm(q, choice);
    return km !== null && km <= MAP_CORRECT_KM;
  }
  return choice === q.answer;
}

/**
 * Bir sorunun puanı. Çoktan seçmelide: doğruysa 100, hız bonusu (en çok +50), üst üste doğrularda
 * her seri adımı için +10 (en çok +50). Haritada bul: mesafeye göre en çok 150 (2.500 km ve ötesi 0),
 * 300 km içindeyse hız bonusu da eklenir. Yanlış ya da süre biterse 0.
 */
export function questionPoints(q: Question, choice: string, elapsedMs: number, limitMs: number, streak: number) {
  const speed = Math.round(SPEED_POINTS * Math.max(0, 1 - elapsedMs / limitMs));
  if (q.type === "map") {
    const km = guessKm(q, choice);
    if (km === null) return 0;
    const dist = Math.round((BASE_POINTS + SPEED_POINTS) * Math.max(0, 1 - Math.max(0, km - 25) / MAP_ZERO_KM));
    return dist + (km <= MAP_CORRECT_KM ? speed : 0);
  }
  if (choice !== q.answer) return 0;
  const bonus = Math.min(STREAK_MAX, Math.max(0, streak - 1) * STREAK_STEP);
  return BASE_POINTS + speed + bonus;
}

export const formatKm = (km: number) =>
  km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km).toLocaleString("tr-TR")} km`;
