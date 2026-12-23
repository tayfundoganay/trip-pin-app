import { PIN_CATEGORIES } from "./categories";
import { foldText } from "./cities";
import { findDuplicatePin } from "./duplicatePin";
import { PRIORITY_LABELS } from "./sorting";
import { newId } from "./storage";
import type { Pin, PinStatus, SavedPlan, Trip } from "./types";

/** Bir seferde alınabilecek en fazla pin. */
export const MAX_IMPORT = 2000;

/** Dosyadan okunan yer; durumu dosyada yoksa kullanıcı seçer. */
export type ImportedPlace = Pick<Pin, "name" | "lat" | "lng"> & Partial<Omit<Pin, "id" | "createdAt" | "photos" | "tripId">>;

export type ImportFile =
  | { kind: "backup"; pins: Pin[]; trips: Trip[]; plans: SavedPlan[] }
  /** `noCoords`: konumu olmadığı için alınamayan satır sayısı. */
  | { kind: "places"; places: ImportedPlace[]; noCoords: number };

export class ImportError extends Error {}

const validAt = (lat: unknown, lng: unknown) =>
  typeof lat === "number" && typeof lng === "number" && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
const day = (s?: string | null) => /^\d{4}-\d{2}-\d{2}/.exec(s?.trim() ?? "")?.[0];
const clean = (s: string | null | undefined, max: number) => s?.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "").trim().slice(0, max) || undefined;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Uygulamanın "Verilerimi indir (JSON)" yedeği. Başka hesabın depolama yollarını gösteren dosya bağlantıları alınmaz. */
export function parseBackup(text: string, userId: string | null): ImportFile {
  let d: unknown;
  try {
    d = JSON.parse(text);
  } catch {
    throw new ImportError("Dosya okunamadı: geçerli bir JSON değil.");
  }
  if (!isObj(d) || d.app !== "Trip Pin" || !Array.isArray(d.pins)) throw new ImportError("Bu dosya bir Trip Pin yedeği değil.");
  const mine = (path?: string) => !!userId && !!path?.startsWith(`${userId}/`);
  const rows = <T,>(v: unknown) => (Array.isArray(v) ? v : []).filter((x) => isObj(x) && typeof x.id === "string") as T[];
  const trips = rows<Trip>(d.trips)
    .filter((t) => typeof t.title === "string")
    .map((t) => (t.documents ? { ...t, documents: t.documents.filter((x) => mine(x.path)) } : t));
  const tripIds = new Set(trips.map((t) => t.id));
  const pins = rows<Pin>(d.pins)
    .filter((p) => typeof p.name === "string" && validAt(p.lat, p.lng) && (p.status === "visited" || p.status === "wishlist"))
    .map((p) => ({
      ...p,
      createdAt: p.createdAt ?? new Date().toISOString(),
      tripId: p.tripId && tripIds.has(p.tripId) ? p.tripId : undefined,
      ...(p.photos ? { photos: p.photos.filter((x) => mine(x.path)) } : {}),
    }));
  const plans = rows<SavedPlan>(d.plans).filter((p) => Array.isArray(p.plan?.days));
  return { kind: "backup", pins, trips, plans };
}

/** Yedekten yalnızca listede olmayanlar eklenir; var olan kayıtların üzerine yazılmaz. */
export const missingById = <T extends { id: string }>(current: T[], incoming: T[]) => {
  const have = new Set(current.map((x) => x.id));
  return incoming.filter((x) => !have.has(x.id) && !!have.add(x.id));
};

/** Tırnaklı alanları destekleyen CSV okuyucu; ayırıcı (, ; sekme) ilk satırdan anlaşılır. */
export function parseCsvRows(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const first = src.slice(0, src.search(/\r?\n|$/));
  const sep = [",", ";", "\t"].reduce((a, b) => (first.split(b).length > first.split(a).length ? b : a));
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') cell += src[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === sep) row.push(cell), (cell = "");
    else if (c === "\n") rows.push([...row, cell.replace(/\r$/, "")]), (row = []), (cell = "");
    else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows.filter((r) => r.some((x) => x.trim()));
}

// Sütun adları: uygulamanın kendi CSV'si ve yaygın İngilizce adlar.
const COLUMNS = {
  name: ["ad", "isim", "yer", "name", "title", "place", "baslik"],
  nameEn: ["ingilizce ad"],
  lat: ["enlem", "lat", "latitude"],
  lng: ["boylam", "lng", "lon", "long", "longitude"],
  status: ["durum", "status"],
  category: ["tur", "kategori", "category", "type"],
  date: ["tarih", "date", "visited on"],
  note: ["not", "note", "notes", "aciklama", "description", "comment"],
  rating: ["puan", "rating"],
  again: ["tekrar giderim"],
  priority: ["oncelik", "priority"],
} as const;

const num = (s?: string) => {
  const v = s?.trim();
  return v ? Number(v.replace(",", ".")) : NaN;
};

export function parseCsv(text: string): ImportFile {
  const [head, ...rows] = parseCsvRows(text);
  const keys = (head ?? []).map(foldText);
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([k, names]) => [k, keys.findIndex((h) => (names as readonly string[]).includes(h))])) as Record<
    keyof typeof COLUMNS,
    number
  >;
  if (at.name < 0 || at.lat < 0 || at.lng < 0)
    throw new ImportError("CSV dosyasında ad, enlem ve boylam sütunları olmalı (ör. Ad, Enlem, Boylam ya da name, lat, lng).");
  const places: ImportedPlace[] = [];
  let noCoords = 0;
  for (const r of rows) {
    const get = (k: keyof typeof COLUMNS) => (at[k] < 0 ? undefined : r[at[k]]?.trim());
    const lat = num(get("lat"));
    const lng = num(get("lng"));
    const name = clean(get("name"), 200);
    if (!name || !validAt(lat, lng)) {
      noCoords++;
      continue;
    }
    const st = foldText(get("status") ?? "");
    const status: PinStatus | undefined = ["gittim", "visited"].includes(st) ? "visited" : ["gitmek istiyorum", "wishlist"].includes(st) ? "wishlist" : undefined;
    const cat = foldText(get("category") ?? "");
    const rating = num(get("rating"));
    const pr = foldText(get("priority") ?? "");
    const priority = ([3, 2, 1] as const).find((n) => foldText(PRIORITY_LABELS[n]) === pr);
    places.push({
      name,
      lat,
      lng,
      nameEn: clean(get("nameEn"), 200),
      status,
      category: PIN_CATEGORIES.find((c) => c.id === cat || foldText(c.label) === cat)?.id,
      visitedOn: day(get("date")),
      note: clean(get("note"), 4000),
      ...(rating >= 1 && rating <= 5 ? { rating: Math.round(rating) } : {}),
      ...(foldText(get("again") ?? "") === "evet" ? { again: true } : {}),
      ...(priority ? { priority } : {}),
    });
  }
  return { kind: "places", places, noCoords };
}

/** KML (Google My Maps, Google Earth) ve GPX (gezi uygulamaları) içindeki işaretli noktalar; çizgi ve alanlar alınmaz. */
export function parseXml(text: string): ImportFile {
  const doc = new DOMParser().parseFromString(text, "text/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new ImportError("Dosya okunamadı: bozuk KML ya da GPX.");
  const places: ImportedPlace[] = [];
  let noCoords = 0;
  // Yalnızca doğrudan alt öğe: iç içe öğelerin adı karışmasın.
  const child = (el: Element, tag: string) => [...el.children].find((c) => c.localName === tag)?.textContent;
  const add = (name: string | null | undefined, lat: number, lng: number, note?: string | null, date?: string | null) =>
    places.push({ name: clean(name, 200) ?? "Adsız yer", lat, lng, note: clean(note, 4000), visitedOn: day(date) });
  for (const w of doc.getElementsByTagNameNS("*", "wpt")) {
    const lat = parseFloat(w.getAttribute("lat") ?? "");
    const lng = parseFloat(w.getAttribute("lon") ?? "");
    if (validAt(lat, lng)) add(child(w, "name"), lat, lng, child(w, "desc") ?? child(w, "cmt"), child(w, "time"));
    else noCoords++;
  }
  for (const p of doc.getElementsByTagNameNS("*", "Placemark")) {
    const point = p.getElementsByTagNameNS("*", "Point")[0];
    const [lng, lat] = (point?.getElementsByTagNameNS("*", "coordinates")[0]?.textContent ?? "").trim().split(",").map(Number);
    if (validAt(lat, lng)) add(child(p, "name"), lat, lng, child(p, "description"));
    else noCoords++;
  }
  return { kind: "places", places, noCoords };
}

export async function readImportFile(file: File, userId: string | null): Promise<ImportFile> {
  if (file.size > 20 * 1024 * 1024) throw new ImportError("Dosya çok büyük (en fazla 20 MB).");
  const ext = file.name.toLowerCase().split(".").pop();
  if (ext === "kmz") throw new ImportError("KMZ sıkıştırılmış bir dosya: haritayı KML olarak dışa aktarıp yeniden dene.");
  const text = await file.text();
  if (ext === "json") return parseBackup(text, userId);
  if (ext === "csv") return parseCsv(text);
  if (ext === "kml" || ext === "gpx") return parseXml(text);
  throw new ImportError("Desteklenen dosyalar: JSON (Trip Pin yedeği), CSV, KML ve GPX.");
}

/** Yerleri pine çevirir; listede (ya da dosyada ikinci kez) olanları atlar. Ülke konumdan bulunur. */
export async function placesToPins(
  places: ImportedPlace[],
  existing: Pin[],
  fallback: PinStatus,
  countryAt: (lat: number, lng: number) => Promise<{ country?: string; countryCode?: string }>,
): Promise<{ pins: Pin[]; duplicates: number }> {
  const pins: Pin[] = [];
  let duplicates = 0;
  const now = new Date().toISOString();
  for (const p of places.slice(0, MAX_IMPORT)) {
    if (findDuplicatePin(p, existing) || findDuplicatePin(p, pins)) {
      duplicates++;
      continue;
    }
    const status = p.status ?? fallback;
    const { visitedOn, ...rest } = p;
    pins.push({ ...rest, ...(await countryAt(p.lat, p.lng)), id: newId(), status, ...(status === "visited" ? { visitedOn } : {}), createdAt: now });
  }
  return { pins, duplicates };
}
