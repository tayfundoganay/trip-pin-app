import { COUNTRIES } from "./countries";
import { isRevisit } from "./route";
import type { Pin, PinPhoto } from "./types";

/** Seyahat hikâyesinin kareleri için hazırlanan veri. */
export interface StoryData {
  title: string;
  dateText: string;
  days: number | null;
  /** Rota sırasındaki duraklar (yeniden uğramalar dahil). */
  stops: { name: string; lat: number; lng: number }[];
  /** Ayrı yer sayısı (yeniden uğramalar bir kez). */
  places: number;
  /** Ülke kodları, en çok yer gezilenden aza. */
  countries: string[];
  km: number;
  /** Hikâyede gösterilecek fotoğraflar: önce her yerden bir tane, sonra kalanlar. */
  photos: { photo: PinPhoto; place: string }[];
  /** Seyahatteki toplam fotoğraf. */
  photoCount: number;
}

export const STORY_MAX_PHOTOS = 6;

/** ordered: seyahatin rota sırasındaki durakları (orderTripPins). */
export function storyData(
  input: { title: string; dateText: string; days: number | null; km: number },
  ordered: Pin[],
  maxPhotos = STORY_MAX_PHOTOS,
): StoryData {
  const real = ordered.filter((p) => !isRevisit(p));
  const perCountry = new Map<string, number>();
  for (const p of real) {
    if (!p.countryCode || !COUNTRIES[p.countryCode]) continue;
    perCountry.set(p.countryCode, (perCountry.get(p.countryCode) ?? 0) + 1);
  }
  const countries = [...perCountry.keys()].sort((a, b) => perCountry.get(b)! - perCountry.get(a)!);

  // Her yerden sırayla birer fotoğraf: hikâye tek bir yerin fotoğraflarıyla dolmasın.
  const lists = real.map((p) => (p.photos ?? []).map((photo) => ({ photo, place: p.name })));
  const photos: StoryData["photos"] = [];
  for (let round = 0; photos.length < maxPhotos; round++) {
    let added = false;
    for (const l of lists) {
      if (round < l.length && photos.length < maxPhotos) {
        photos.push(l[round]);
        added = true;
      }
    }
    if (!added) break;
  }

  return {
    title: input.title.trim() || "Seyahatim",
    dateText: input.dateText,
    days: input.days,
    stops: ordered.map((p) => ({ name: p.name, lat: p.lat, lng: p.lng })),
    places: real.length,
    countries,
    km: Math.round(input.km),
    photos,
    photoCount: lists.reduce((s, l) => s + l.length, 0),
  };
}

const mercY = (lat: number) => {
  const l = Math.max(-85, Math.min(85, lat));
  return Math.log(Math.tan(Math.PI / 4 + (l * Math.PI) / 360));
};
const RAD = Math.PI / 180;

export interface Projection {
  project: (lng: number, lat: number) => [number, number];
  /** Görünen alan: [güney, kuzey, batı, doğu] */
  bounds: [number, number, number, number];
}

/**
 * Noktaları (x, y, w, h) kutusuna sığdıran Web Mercator izdüşümü. Çok yakın noktalarda (tek şehir) en az minSpanDeg
 * derecelik bir alan gösterilir; böylece harita anlamsız derecede yakınlaşmaz.
 */
export function fitProjection(
  points: { lat: number; lng: number }[],
  box: { x: number; y: number; w: number; h: number },
  pad = 0.15,
  minSpanDeg = 1.5,
): Projection {
  const pts = points.length ? points : [{ lat: 39, lng: 35 }];
  let w = Infinity, e = -Infinity, s = Infinity, n = -Infinity;
  for (const p of pts) {
    w = Math.min(w, p.lng);
    e = Math.max(e, p.lng);
    s = Math.min(s, p.lat);
    n = Math.max(n, p.lat);
  }
  const cx = (w + e) / 2;
  const cyM = (mercY(s) + mercY(n)) / 2;
  let spanX = Math.max((e - w) * RAD, minSpanDeg * RAD);
  let spanY = Math.max(mercY(n) - mercY(s), minSpanDeg * RAD);
  spanX *= 1 + pad * 2;
  spanY *= 1 + pad * 2;
  // Kutunun en-boy oranına göre geniş olan eksene göre ölçekle.
  const scale = Math.min(box.w / spanX, box.h / spanY);
  const project = (lng: number, lat: number): [number, number] => [
    box.x + box.w / 2 + (lng - cx) * RAD * scale,
    box.y + box.h / 2 - (mercY(lat) - cyM) * scale,
  ];
  const halfX = box.w / 2 / scale / RAD;
  const toLat = (m: number) => (2 * Math.atan(Math.exp(m)) - Math.PI / 2) / RAD;
  const halfY = box.h / 2 / scale;
  return { project, bounds: [toLat(cyM - halfY), toLat(cyM + halfY), cx - halfX, cx + halfX] };
}

/** Uzun metni en fazla maxLines satıra böler; sığmayan son satır "…" ile biter. measure: piksel genişliği. */
export function wrapText(text: string, maxWidth: number, measure: (s: string) => number, maxLines = 2): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  let i = 0;
  for (; i < words.length; i++) {
    const next = cur ? `${cur} ${words[i]}` : words[i];
    if (measure(next) <= maxWidth || !cur) {
      cur = next;
    } else {
      lines.push(cur);
      cur = words[i];
      if (lines.length === maxLines) break;
    }
  }
  if (lines.length < maxLines && cur) {
    lines.push(cur);
    cur = "";
  }
  let last = lines[lines.length - 1] ?? "";
  const truncated = i < words.length || measure(last) > maxWidth;
  if (truncated && last) {
    while (last.length > 1 && measure(`${last}…`) > maxWidth) last = last.slice(0, -1);
    lines[lines.length - 1] = `${last.trimEnd()}…`;
  }
  return lines;
}

/** Dosya adı için sade ad: "Balkan Turu 2026" → "balkan-turu-2026". */
export function fileSlug(s: string) {
  const map: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };
  return (
    s
      .toLocaleLowerCase("tr")
      .replace(/[çğıöşü]/g, (c) => map[c])
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "seyahat"
  );
}
