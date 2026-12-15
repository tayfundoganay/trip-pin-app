import { CONTINENTS, COUNTRIES, type Continent } from "./countries";

/** Bayrak bilmecenin soru havuzu: "all", bir kıta ya da yalnızca gezilen ülkeler. */
export type QuizMode = "all" | Continent | "visited";

export interface FlagQuestion {
  /** Doğru cevabın ülke kodu (ISO alpha-2). */
  code: string;
  /** 4 şık (ülke kodları), karışık sırada; biri `code`. */
  options: string[];
}

export const QUESTIONS_PER_ROUND = 10;
const OPTION_COUNT = 4;

/** Bağımsız ülkeler + bayrağı tanınan birkaç bölge. Şıklar bu havuzdan seçilir. */
const EXTRA = new Set(["TW", "XK", "PS"]);
export const QUIZ_CODES = Object.keys(COUNTRIES).filter((c) => COUNTRIES[c][2] === 1 || EXTRA.has(c));

/** Kıta filtresinde gösterilecek kıtalar (yeterince ülkesi olanlar). */
export const QUIZ_CONTINENTS = CONTINENTS.filter(
  (c) => QUIZ_CODES.filter((x) => COUNTRIES[x][1] === c.code).length >= OPTION_COUNT,
);

export const countryNameTr = (code: string) => COUNTRIES[code]?.[0] ?? code;

export function flagUrl(code: string) {
  return `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/flags/${code.toLowerCase()}.svg`;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Sorulabilecek ülke kodları. */
export function questionPool(mode: QuizMode, visited: Iterable<string>): string[] {
  if (mode === "visited") return [...new Set(visited)].filter((c) => COUNTRIES[c]);
  if (mode === "all") return QUIZ_CODES;
  return QUIZ_CODES.filter((c) => COUNTRIES[c][1] === mode);
}

export type Difficulty = "kolay" | "normal" | "zor";

export const DIFFICULTIES: { id: Difficulty; label: string; seconds: number; hint: string }[] = [
  { id: "kolay", label: "Kolay", seconds: 20, hint: "Şıklar farklı kıtalardan, soru başına 20 sn" },
  { id: "normal", label: "Normal", seconds: 15, hint: "Şıklar aynı kıtadan, soru başına 15 sn" },
  { id: "zor", label: "Zor", seconds: 8, hint: "Şıklar aynı kıtadan, soru başına 8 sn" },
];

export const difficultyInfo = (d: Difficulty) => DIFFICULTIES.find((x) => x.id === d) ?? DIFFICULTIES[1];

/** Doğru cevabın taban puanı; hız ve seri bonusu bunun üstüne eklenir. */
const BASE_POINTS = 100;
const SPEED_POINTS = 50;
const STREAK_STEP = 10;
const STREAK_MAX = 50;
/** Bir turda alınabilecek en yüksek puan (10 soru × 200). */
export const MAX_ROUND_POINTS = QUESTIONS_PER_ROUND * (BASE_POINTS + SPEED_POINTS + STREAK_MAX);

/**
 * Bir sorunun puanı: doğruysa 100, ne kadar hızlıysa o kadar (en çok +50) hız bonusu,
 * üst üste doğrularda her seri adımı için +10 (en çok +50). Yanlış ya da süre biterse 0.
 */
export function questionPoints(correct: boolean, elapsedMs: number, limitMs: number, streak: number) {
  if (!correct) return 0;
  const speed = Math.round(SPEED_POINTS * Math.max(0, 1 - elapsedMs / limitMs));
  const bonus = Math.min(STREAK_MAX, Math.max(0, streak - 1) * STREAK_STEP);
  return BASE_POINTS + speed + bonus;
}

/**
 * Bir tur soru üretir. Normal ve zorda yanlış şıklar mümkünse aynı kıtadan seçilir
 * (bayraklar komşu ülkelerde birbirine daha çok benzediği için oyun daha keyifli olur);
 * kolayda farklı kıtalardan seçilir.
 */
export function buildRound(pool: string[], difficulty: Difficulty = "normal", count = QUESTIONS_PER_ROUND): FlagQuestion[] {
  const answers = shuffle(pool).slice(0, Math.min(count, pool.length));
  return answers.map((code) => {
    const continent = COUNTRIES[code][1];
    const same = shuffle(QUIZ_CODES.filter((c) => c !== code && COUNTRIES[c][1] === continent));
    const rest = shuffle(QUIZ_CODES.filter((c) => c !== code && COUNTRIES[c][1] !== continent));
    const wrong = (difficulty === "kolay" ? [...rest, ...same] : [...same, ...rest]).slice(0, OPTION_COUNT - 1);
    return { code, options: shuffle([code, ...wrong]) };
  });
}

export const modeName = (m: QuizMode) =>
  m === "all" ? "Tüm dünya" : m === "visited" ? "Gezdiğin ülkeler" : (CONTINENTS.find((c) => c.code === m)?.name ?? m);
