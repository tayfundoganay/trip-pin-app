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

/**
 * Bir tur soru üretir. Yanlış şıklar mümkünse aynı kıtadan seçilir
 * (bayraklar komşu ülkelerde birbirine daha çok benzediği için oyun daha keyifli olur).
 */
export function buildRound(pool: string[], count = QUESTIONS_PER_ROUND): FlagQuestion[] {
  const answers = shuffle(pool).slice(0, Math.min(count, pool.length));
  return answers.map((code) => {
    const continent = COUNTRIES[code][1];
    const same = shuffle(QUIZ_CODES.filter((c) => c !== code && COUNTRIES[c][1] === continent));
    const rest = shuffle(QUIZ_CODES.filter((c) => c !== code && COUNTRIES[c][1] !== continent));
    const wrong = [...same, ...rest].slice(0, OPTION_COUNT - 1);
    return { code, options: shuffle([code, ...wrong]) };
  });
}
