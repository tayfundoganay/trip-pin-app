import type { CategoryFilter } from "@/lib/categories";
import type { PinCategory } from "@/lib/types";

// Harita ayarları ve tipleri. maplibre-gl içermez; ilk yüklemede harita paketini çekmeden kullanılabilir.

// OpenFreeMap: ücretsiz, API anahtarı gerektirmeyen OSM tabanlı vektör harita.
export const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
// Karanlık modda aynı servisin gece teması.
export const DARK_STYLE_URL = "https://tiles.openfreemap.org/styles/dark";

export const DAY_COLORS = ["#e4572e", "#2e86ab", "#7b2cbf", "#2a9d8f", "#f4a261", "#d62828", "#3a86ff"];

export type PinLayer = "all" | "visited" | "wishlist" | "none";

export interface MapLayers {
  /** Gezilen ülkeleri boya. */
  visitedCountries: boolean;
  /** Yalnızca "gitmek istiyorum" pini olan ülkeleri ayrı renkle boya. */
  wishCountries: boolean;
  /** Gezilen yerlerin ısı haritası. */
  heatmap: boolean;
  pins: PinLayer;
  /** Gösterilecek pin kategorileri (boş: hepsi). */
  categories?: CategoryFilter;
}

export const DEFAULT_LAYERS: MapLayers = { visitedCountries: true, wishCountries: true, heatmap: false, pins: "all", categories: [] };

/** Seyahat rotası: sıralı noktalar ve her bacağın uçuş olup olmadığı. */
export interface RouteLine {
  coords: [number, number][];
  flights: boolean[];
  /** Bacakların gerçek yol çizgisi (E1); olmayan bacak düz çizilir. */
  paths?: ([number, number][] | null)[];
}

export interface FocusTarget {
  lat: number;
  lng: number;
  zoom?: number;
  /** Verilirse harita bu alana sığdırılır: [güney, kuzey, batı, doğu]. */
  bbox?: [number, number, number, number];
  /** Yakınlık değişmeden yalnızca ortalanır. */
  keepZoom?: boolean;
  key: number;
}

/** Haritada dokunulan nokta: yakınlık ve (varsa) dokunulan yer etiketi. */
export interface MapTap {
  zoom: number;
  poi?: { name: string; nameEn?: string; lat: number; lng: number; category?: PinCategory };
}

/** Aramada seçilen, henüz pin olmayan yer. */
export interface MapPreview {
  lat: number;
  lng: number;
  name: string;
}
