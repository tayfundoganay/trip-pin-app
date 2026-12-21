// Gerçek yol çizgisi (E1) için saf yardımcılar: girdi denetimi, bacakları gruplama,
// OpenRouteService yanıtını bacaklara bölme, çizgiyi sadeleştirme ve polyline kodlama.
// Deno'ya özgü bir şey içermez; Vitest ile lib/__tests__/roadRoute.test.ts'te sınanır.

export type RoadProfile = "driving-car" | "foot-walking";
export type LngLat = [number, number];

export interface RoadLegInput {
  from: LngLat;
  to: LngLat;
  profile: RoadProfile;
}

/** Bir istekte en fazla bu kadar bacak. */
export const MAX_LEGS = 12;
/** Bir istekte OpenRouteService'e en fazla bu kadar çağrı. */
export const MAX_CALLS = 12;
/** Profil başına en uzun bacak (km, kuş uçuşu). OpenRouteService yürüyüşte uzun rotaları reddeder. */
export const MAX_KM: Record<RoadProfile, number> = { "driving-car": 3000, "foot-walking": 60 };

const isLngLat = (v: unknown): v is LngLat =>
  Array.isArray(v) &&
  v.length === 2 &&
  typeof v[0] === "number" &&
  typeof v[1] === "number" &&
  Number.isFinite(v[0]) &&
  Number.isFinite(v[1]) &&
  Math.abs(v[0]) <= 180 &&
  Math.abs(v[1]) <= 90;

export function haversineKm(a: LngLat, b: LngLat) {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLng = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** İstek gövdesini denetler; geçersizse kullanıcıya gösterilecek hata metnini döner. */
export function parseInput(body: unknown): RoadLegInput[] | string {
  const legs = (body as { legs?: unknown } | null)?.legs;
  if (!Array.isArray(legs) || legs.length === 0) return "Bacak listesi boş.";
  if (legs.length > MAX_LEGS) return `Bir istekte en fazla ${MAX_LEGS} bacak gönderilebilir.`;
  const out: RoadLegInput[] = [];
  for (const l of legs as Record<string, unknown>[]) {
    if (!l || !isLngLat(l.from) || !isLngLat(l.to)) return "Bacak koordinatı geçersiz.";
    if (l.profile !== "driving-car" && l.profile !== "foot-walking") return "Ulaşım şekli geçersiz.";
    if (haversineKm(l.from, l.to) > MAX_KM[l.profile]) return "Bacak bu ulaşım şekli için çok uzun.";
    out.push({ from: l.from, to: l.to, profile: l.profile });
  }
  return out;
}

const same = (a: LngLat, b: LngLat) => a[0] === b[0] && a[1] === b[1];

/**
 * Arka arkaya gelen ve aynı profildeki bacakları tek çağrıda birleştirir: tek istekte birden çok durak.
 * Döner: her grup için bacakların sırası (indeksleri).
 */
export function groupRuns(legs: RoadLegInput[]): number[][] {
  const runs: number[][] = [];
  legs.forEach((l, i) => {
    const run = runs[runs.length - 1];
    const prev = run && legs[run[run.length - 1]];
    if (prev && prev.profile === l.profile && same(prev.to, l.from) && run.length < 40) run.push(i);
    else runs.push([i]);
  });
  return runs;
}

export interface LegRoute {
  /** Sadeleştirilmiş çizgi, Google polyline biçiminde (5 basamak, [enlem, boylam]). */
  polyline: string;
  km: number;
  /** Saniye. */
  sec: number;
}

/**
 * OpenRouteService'in tek rotasını bacaklara böler. `points`: [boylam, enlem] noktaları,
 * `wayPoints`: her durağın `points` içindeki indeksi, `segments`: her bacağın metre ve saniyesi.
 */
export function splitRoute(
  points: LngLat[],
  wayPoints: number[],
  segments: { distance: number; duration: number }[],
): LegRoute[] | null {
  if (wayPoints.length !== segments.length + 1) return null;
  const out: LegRoute[] = [];
  for (let i = 0; i < segments.length; i++) {
    const part = points.slice(wayPoints[i], wayPoints[i + 1] + 1);
    if (part.length < 2) return null;
    const km = segments[i].distance / 1000;
    // Uzun rotada daha kaba sadeleştirme: harita ölçeğinde fark edilmez, veri küçük kalır.
    const tol = km > 300 ? 0.002 : km > 50 ? 0.0007 : 0.0001;
    out.push({ polyline: encodePolyline(simplify(part, tol)), km: Math.round(km * 10) / 10, sec: Math.round(segments[i].duration) });
  }
  return out;
}

/** Douglas-Peucker sadeleştirmesi (derece cinsinden tolerans). */
export function simplify(points: LngLat[], tol: number): LngLat[] {
  if (points.length <= 2) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const [ax, ay] = points[s];
    const [bx, by] = points[e];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let maxD = 0;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const [px, py] = points[i];
      let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2;
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (idx >= 0 && maxD > tol * tol) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** [boylam, enlem] noktalarını Google polyline biçimine (5 basamak, enlem önce) kodlar. */
export function encodePolyline(points: LngLat[]): string {
  let out = "";
  let pLat = 0;
  let pLng = 0;
  const enc = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    let s = "";
    while (n >= 0x20) {
      s += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>= 5;
    }
    return s + String.fromCharCode(n + 63);
  };
  for (const [lng, lat] of points) {
    const la = Math.round(lat * 1e5);
    const ln = Math.round(lng * 1e5);
    out += enc(la - pLat) + enc(ln - pLng);
    pLat = la;
    pLng = ln;
  }
  return out;
}

/** Google polyline'ı [boylam, enlem] noktalarına çözer. */
export function decodePolyline(str: string, precision = 5): LngLat[] {
  const f = 10 ** precision;
  const out: LngLat[] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  const next = () => {
    let shift = 0;
    let result = 0;
    let b: number;
    do {
      b = str.charCodeAt(i++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < str.length) {
    lat += next();
    lng += next();
    out.push([lng / f, lat / f]);
  }
  return out;
}
