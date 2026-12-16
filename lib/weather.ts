"use client";

import type { Pin } from "./types";

/** Günlük hava: Open-Meteo (ücretsiz, anahtarsız). */
export interface DayWeather {
  date: string; // YYYY-MM-DD
  code: number;
  tMax: number;
  tMin: number;
  /** Yağış olasılığı (%); geçmiş verilerde yok. */
  rainChance?: number;
  /** Yağış miktarı (mm). */
  rain?: number;
}

export type WeatherSource = "forecast" | "lastYear" | "past";

export interface TripWeather {
  source: WeatherSource;
  days: DayWeather[];
}

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return isoDate(d);
};
const shiftYear = (iso: string, n: number) => `${Number(iso.slice(0, 4)) + n}${iso.slice(4)}`.replace(/-02-29$/, "-02-28");

/** WMO hava kodu → simge ve Türkçe açıklama. */
export function weatherLabel(code: number): { icon: string; label: string } {
  if (code === 0) return { icon: "☀️", label: "Açık" };
  if (code <= 2) return { icon: "🌤️", label: "Az bulutlu" };
  if (code === 3) return { icon: "☁️", label: "Bulutlu" };
  if (code === 45 || code === 48) return { icon: "🌫️", label: "Sisli" };
  if (code >= 51 && code <= 57) return { icon: "🌦️", label: "Çisenti" };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { icon: "🌧️", label: code >= 80 ? "Sağanak" : "Yağmurlu" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { icon: "❄️", label: "Karlı" };
  if (code >= 95) return { icon: "⛈️", label: "Fırtına" };
  return { icon: "🌡️", label: "" };
}

export const isSnow = (code: number) => (code >= 71 && code <= 77) || code === 85 || code === 86;

interface DailyResponse {
  daily?: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max?: (number | null)[];
    precipitation_sum?: (number | null)[];
  };
}

function parse(j: DailyResponse): DayWeather[] {
  const d = j.daily;
  if (!d) return [];
  return d.time
    .map((date, i) => ({
      date,
      code: d.weather_code[i],
      tMax: d.temperature_2m_max[i],
      tMin: d.temperature_2m_min[i],
      rainChance: d.precipitation_probability_max?.[i] ?? undefined,
      rain: d.precipitation_sum?.[i] ?? undefined,
    }))
    .filter((x) => x.tMax != null && x.tMin != null && x.code != null);
}

const cache = new Map<string, Promise<TripWeather>>();

/**
 * Seyahat tarihleri için hava durumu:
 * - önümüzdeki 16 gün içindeyse tahmin,
 * - daha ileriyse geçen yılın aynı günlerinde gerçekleşen hava (fikir vermesi için),
 * - geçmişteyse o günlerde gerçekleşen hava.
 * Tarih yoksa önümüzdeki 7 günün tahmini.
 */
export function fetchTripWeather(lat: number, lng: number, start?: string, end?: string): Promise<TripWeather> {
  const today = isoDate(new Date());
  const horizon = addDays(today, 15);
  let s = start ?? end ?? today;
  let e = end ?? start ?? addDays(today, 6);
  if (e < s) [s, e] = [e, s];
  // En fazla 16 gün göster.
  if (addDays(s, 15) < e) e = addDays(s, 15);
  const key = `${lat.toFixed(2)},${lng.toFixed(2)},${s},${e}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const loc = `latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&timezone=auto`;
  let p: Promise<TripWeather>;
  if (e >= today && s <= horizon) {
    // Tahmin (bugünden itibaren 16 gün).
    const from = s < today ? today : s;
    const to = e > horizon ? horizon : e;
    p = fetch(
      `https://api.open-meteo.com/v1/forecast?${loc}&start_date=${from}&end_date=${to}` +
        "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum",
    )
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j: DailyResponse) => ({ source: "forecast" as const, days: parse(j) }));
  } else {
    // Arşiv (ERA5): birkaç gün gecikmeli. Gelecekteki tarihler için geçen yılın aynı günleri.
    const past = e < today;
    let from = past ? s : shiftYear(s, -1);
    let to = past ? e : shiftYear(e, -1);
    const latest = addDays(today, -6);
    if (to > latest) {
      // Arşivde henüz olmayan günler: bir yıl öncesi.
      from = shiftYear(from, -1);
      to = shiftYear(to, -1);
    }
    p = fetch(
      `https://archive-api.open-meteo.com/v1/archive?${loc}&start_date=${from}&end_date=${to}` +
        "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum",
    )
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j: DailyResponse) => ({ source: past && from === s ? ("past" as const) : ("lastYear" as const), days: parse(j) }));
  }
  p.catch(() => cache.delete(key));
  cache.set(key, p);
  return p;
}

export interface WeatherPlace {
  key: string;
  name: string;
  lat: number;
  lng: number;
  /** Bu yere (yakınındaki aynı şehre) düşen pinler. */
  pinIds: string[];
}

/** Seyahatin yerlerini yaklaşık 50 km'lik kümelere ayırır (her şehir için ayrı hava). */
export function weatherPlaces(pins: Pin[], max = 6): WeatherPlace[] {
  const out: WeatherPlace[] = [];
  for (const p of pins) {
    const near = out.find((o) => Math.abs(o.lat - p.lat) < 0.45 && Math.abs(o.lng - p.lng) < 0.6);
    if (near) {
      near.pinIds.push(p.id);
      continue;
    }
    if (out.length >= max) continue;
    out.push({ key: p.id, name: p.name, lat: p.lat, lng: p.lng, pinIds: [p.id] });
  }
  return out;
}

export interface PackSuggestion {
  text: string;
  why: string;
}

/** Hava ve yerlere göre bavul önerileri. */
export function packingSuggestions(days: DayWeather[], pins: Pin[]): PackSuggestion[] {
  if (!days.length) return [];
  const min = Math.min(...days.map((d) => d.tMin));
  const max = Math.max(...days.map((d) => d.tMax));
  const rainy = days.filter((d) => (d.rainChance ?? 0) >= 50 || (d.rain ?? 0) >= 2 || (d.code >= 51 && d.code <= 67) || (d.code >= 80 && d.code <= 82) || d.code >= 95);
  const snowy = days.some((d) => isSnow(d.code));
  const beach = pins.some((p) => p.category === "beach");
  const out: PackSuggestion[] = [];
  const add = (text: string, why: string) => out.push({ text, why });
  const range = `${Math.round(min)}° / ${Math.round(max)}°`;
  if (min < 0) {
    add("Kalın mont", `Gece ${Math.round(min)}°'ye kadar düşüyor`);
    add("Bere, atkı ve eldiven", "Sıfırın altı");
    add("Termal içlik", "Sıfırın altı");
  } else if (min < 8) {
    add("Mont / kalın ceket", `En düşük ${Math.round(min)}°`);
    add("Atkı", `En düşük ${Math.round(min)}°`);
  } else if (min < 15) {
    add("Hırka ya da ince ceket", `Akşamlar serin (${range})`);
  }
  if (snowy) add("Su geçirmez bot", "Kar bekleniyor");
  if (rainy.length) {
    add("Şemsiye", `${rainy.length} gün yağış ihtimali`);
    add("Yağmurluk", `${rainy.length} gün yağış ihtimali`);
    if (!snowy) add("Su geçirmez ayakkabı", "Yağışlı günler için");
  }
  if (max >= 24) {
    add("Güneş kremi", `En yüksek ${Math.round(max)}°`);
    add("Güneş gözlüğü", `En yüksek ${Math.round(max)}°`);
    add("Şapka", `En yüksek ${Math.round(max)}°`);
    add("İnce, açık renk kıyafetler", `En yüksek ${Math.round(max)}°`);
  }
  if (max >= 30) add("Su matarası", "Çok sıcak günler");
  if (beach || max >= 27) add("Mayo ve plaj havlusu", beach ? "Rotanda plaj var" : "Deniz havası");
  if (max - min >= 12) add("Katmanlı giyinmek için tişört + kazak", `Gün içinde fark büyük (${range})`);
  return out;
}
