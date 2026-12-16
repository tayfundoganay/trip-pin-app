// Liderlik tablosu için sunucudaki soru bankası: hangi soru sorulabilir ve doğru cevabı ne?
// Sunucu turun sorularını (tür, ülke, öğe sırası) bu bankadan seçer, cevapları da buna göre puanlar.
// facts.ts ya da soru türleri değişince `node scripts/build-quiz-bank.mjs` ile SQL yeniden üretilir.

import { continentOf, eligible, GAMES, type QType } from "./engine";
import { FACTS } from "./facts";

export interface BankRow {
  type: QType;
  country: string;
  /** Öğenin sırası (yemek, meşhur şey, simge yapı ya da haritada bul yeri); diğer türlerde 0. */
  variant: number;
  /** Doğru şıkkın id'si; haritada bul için boş. */
  answer: string;
  lat: number | null;
  lng: number | null;
  continent: string;
  /** Ülkenin bilgi kaydı var mı (bayrak dışındaki oyunlarda havuz yalnızca bunlardan oluşur). */
  facts: boolean;
}

export function quizBank(): BankRow[] {
  const rows: BankRow[] = [];
  const types = [...new Set(GAMES.flatMap((g) => g.types))];
  for (const type of types) {
    for (const country of eligible(type)) {
      const f = FACTS[country];
      const base = { type, country, lat: null, lng: null, continent: continentOf(country) ?? "", facts: !!f };
      const add = (variant: number, answer: string, lat: number | null = null, lng: number | null = null) =>
        rows.push({ ...base, variant, answer, lat, lng });
      switch (type) {
        case "flag":
        case "shape":
          add(0, country);
          break;
        case "food":
          f.dish?.forEach((_, i) => add(i, country));
          break;
        case "famous":
          f.fam?.forEach((_, i) => add(i, country));
          break;
        case "landmark":
          f.land?.forEach((_, i) => add(i, country));
          break;
        case "famousRev":
          f.fam?.forEach((x, i) => add(i, x.n));
          break;
        case "capital":
          add(0, f.cap[0]);
          break;
        case "currency":
          add(0, f.cur);
          break;
        case "language":
          add(0, f.lang[0]);
          break;
        case "map":
          [f.cap, ...(f.city ?? [])].forEach(([, lat, lng], i) => add(i, "", lat, lng));
          break;
      }
    }
  }
  return rows;
}

/** Oyun → soru türleri. */
export const gameTypes = () => GAMES.flatMap((g) => g.types.map((type) => ({ game: g.id, type })));
