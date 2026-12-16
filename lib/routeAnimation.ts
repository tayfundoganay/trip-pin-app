import { haversineKm, legKey, legMode } from "./route";
import type { LegMode, Pin, TravelMode } from "./types";

export type Vehicle = Exclude<TravelMode, "auto">;

/** Animasyondaki bir bacak: çizilecek noktalar, ulaşım şekli ve süresi. */
export interface AnimLeg {
  from: Pin;
  to: Pin;
  mode: Vehicle;
  km: number;
  /** [lng, lat] noktaları; uçuşlarda büyük daire yayı. Boylamlar sürekli (±180'i aşabilir). */
  coords: [number, number][];
  /** Her noktaya kadarki birikimli uzunluk (0…1). */
  cum: number[];
  /** Hareket süresi (sn). */
  dur: number;
}

export interface AnimPlan {
  legs: AnimLeg[];
  /** Durakların konumları (boylamlar bacaklarla aynı şekilde sürekli). */
  stops: [number, number][];
  /** Durakta bekleme (sn). */
  pause: number;
  /** Sondaki bekleme (sn). */
  tail: number;
  total: number;
}

const rad = Math.PI / 180;

/** İki nokta arasındaki büyük daire yayı (n parça). */
function greatCircle(a: [number, number], b: [number, number], n: number): [number, number][] {
  const [l1, p1] = [a[0] * rad, a[1] * rad];
  const [l2, p2] = [b[0] * rad, b[1] * rad];
  const d = 2 * Math.asin(Math.sqrt(Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2));
  if (d < 1e-9) return [a, b];
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
    const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
    const z = A * Math.sin(p1) + B * Math.sin(p2);
    out.push([Math.atan2(y, x) / rad, Math.atan2(z, Math.sqrt(x * x + y * y)) / rad]);
  }
  return out;
}

/** Boylamları bir öncekine en yakın olacak şekilde ±360 kaydır (180. meridyende çizgi kopmasın). */
function unwrap(coords: [number, number][], startLng: number): [number, number][] {
  let prev = startLng;
  return coords.map(([lng, lat]) => {
    let x = lng;
    while (x - prev > 180) x -= 360;
    while (prev - x > 180) x += 360;
    prev = x;
    return [x, lat];
  });
}

/**
 * Çizgiyi hafif bir yay hâline getirir: başı ve sonu yerinde kalır, ortası kirişe dik yönde (yolun soluna) esner.
 * Düz çizgiler yerine akıcı, kavisli bir rota; gidiş-dönüş bacakları ters yöne esneyip üst üste binmez.
 */
function bow(coords: [number, number][], amount: number, n = 48): [number, number][] {
  const a = coords[0];
  const b = coords[coords.length - 1];
  const k = Math.cos(((a[1] + b[1]) / 2) * rad) || 1;
  const dx = (b[0] - a[0]) * k;
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-6 || amount === 0) return coords;
  // Düz bacak iki noktadır: yayı pürüzsüz çizmek için sık örnekle.
  const pts: [number, number][] =
    coords.length > 2 ? coords : Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  const nx = -dy / len;
  const ny = dx / len;
  const h = len * amount;
  const last = pts.length - 1;
  return pts.map(([x, y], i) => {
    const f = i / last;
    const o = 4 * f * (1 - f) * h;
    return [x + (nx * o) / k, y + ny * o];
  });
}

function cumulative(coords: [number, number][]) {
  const seg = [0];
  for (let i = 1; i < coords.length; i++) {
    const [x1, y1] = coords[i - 1];
    const [x2, y2] = coords[i];
    const k = Math.cos(((y1 + y2) / 2) * rad);
    seg.push(seg[i - 1] + Math.hypot((x2 - x1) * k, y2 - y1));
  }
  const total = seg[seg.length - 1] || 1;
  return seg.map((s) => s / total);
}

/** Rota animasyonunun planı. Uzun rotalarda toplam süre ~40 sn'ye sığdırılır. */
export function buildAnimPlan(pins: Pin[], mode: TravelMode = "auto", legModes?: Record<string, LegMode>): AnimPlan {
  const legs: AnimLeg[] = [];
  const stops: [number, number][] = [];
  let lng = pins[0]?.lng ?? 0;
  if (pins[0]) stops.push([pins[0].lng, pins[0].lat]);
  for (let i = 1; i < pins.length; i++) {
    const a = pins[i - 1];
    const b = pins[i];
    const km = haversineKm(a, b);
    const m = legModes?.[legKey(b)] ?? legMode(km, mode);
    const raw: [number, number][] = m === "flight" && km > 50 ? greatCircle([a.lng, a.lat], [b.lng, b.lat], 64) : [[a.lng, a.lat], [b.lng, b.lat]];
    // Uçuşlar daha belirgin, kara yolları hafif kavisli.
    const coords = bow(unwrap(raw, lng), m === "flight" ? 0.16 : 0.1);
    lng = coords[coords.length - 1][0];
    stops.push(coords[coords.length - 1]);
    legs.push({ from: a, to: b, mode: m, km, coords, cum: cumulative(coords), dur: 1.4 + 0.5 * Math.log10(1 + km) });
  }
  let pause = 0.7;
  const tail = 1.8;
  const move = legs.reduce((s, l) => s + l.dur, 0);
  const budget = 40;
  const sum = move + pause * legs.length + tail;
  if (sum > budget) {
    const k = (budget - tail) / (move + pause * legs.length);
    for (const l of legs) l.dur *= k;
    pause *= k;
  }
  const total = legs.reduce((s, l) => s + l.dur + pause, 0) + tail;
  return { legs, stops, pause, tail, total };
}

/** Bacakta f (0…1) oranındaki nokta, gidiş yönü (derece, kuzey 0) ve o ana kadarki çizgi. */
export function pointOnLeg(leg: AnimLeg, f: number) {
  const { coords, cum } = leg;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < f) i++;
  const [x1, y1] = coords[i - 1];
  const [x2, y2] = coords[i];
  const span = cum[i] - cum[i - 1] || 1;
  const t = Math.min(1, Math.max(0, (f - cum[i - 1]) / span));
  const pos: [number, number] = [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
  const k = Math.cos(((y1 + y2) / 2) * rad);
  const bearing = (Math.atan2((x2 - x1) * k, y2 - y1) / rad + 360) % 360;
  const line = [...coords.slice(0, i), pos];
  return { pos, bearing, line };
}

/** Animasyonun t anındaki durumu. */
export interface AnimState {
  /** Şu anki bacak (bekleme dahil); bitti ise legs.length. */
  leg: number;
  /** Bacaktaki ilerleme (0…1); beklemede 0. */
  f: number;
  /** Ulaşılan son durak (0'dan). */
  reached: number;
  done: boolean;
}

export function stateAt(plan: AnimPlan, t: number): AnimState {
  let acc = 0;
  for (let i = 0; i < plan.legs.length; i++) {
    if (t < acc + plan.pause) return { leg: i, f: 0, reached: i, done: false };
    acc += plan.pause;
    const d = plan.legs[i].dur;
    if (t < acc + d) return { leg: i, f: ease((t - acc) / d), reached: i, done: false };
    acc += d;
  }
  return { leg: plan.legs.length, f: 1, reached: plan.legs.length, done: t >= plan.total };
}

function ease(x: number) {
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}

/** Tarayıcı video kaydını destekliyor mu? Destekliyorsa en uygun biçim (MP4 öncelikli, yoksa WebM). */
export function recordingMime(): string | null {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return null;
  if (typeof HTMLCanvasElement.prototype.captureStream !== "function") return null;
  const types = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  return types.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}
