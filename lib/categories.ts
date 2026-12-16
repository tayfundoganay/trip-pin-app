import type { Pin, PinCategory } from "./types";

export interface CategoryInfo {
  id: PinCategory;
  label: string;
  emoji: string;
}

/** Pin kategorileri: haritada işaretçinin içinde simge olarak görünür, listede ve haritada süzmeye yarar. */
export const PIN_CATEGORIES: CategoryInfo[] = [
  { id: "city", label: "Şehir", emoji: "🏙️" },
  { id: "food", label: "Yemek", emoji: "🍽️" },
  { id: "cafe", label: "Kafe", emoji: "☕" },
  { id: "museum", label: "Müze", emoji: "🏛️" },
  { id: "landmark", label: "Simge yapı", emoji: "📸" },
  { id: "nature", label: "Doğa", emoji: "🌲" },
  { id: "beach", label: "Plaj", emoji: "🏖️" },
  { id: "stay", label: "Konaklama", emoji: "🛏️" },
  { id: "shopping", label: "Alışveriş", emoji: "🛍️" },
  { id: "nightlife", label: "Gece hayatı", emoji: "🍸" },
  { id: "other", label: "Diğer", emoji: "📍" },
];

export const CATEGORY_BY_ID = new Map(PIN_CATEGORIES.map((c) => [c.id, c]));

/** Kategori süzgeci: boş liste = hepsi. Kategorisi olmayan pinler "Kategorisiz" (none) sayılır. */
export type CategoryFilter = (PinCategory | "none")[];

export function matchesCategory(pin: Pin, filter: CategoryFilter | undefined) {
  if (!filter?.length) return true;
  return filter.includes(pin.category ?? "none");
}
