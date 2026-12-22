// Gerçek yol çizgisi istemcisi (E1). Araba, otobüs ve yürüyüş bacaklarının gerçek güzergâhı `road-route`
// Edge Function'ından (OpenRouteService) bir kez alınır ve cihazda saklanır; aynı bacak bir daha sorulmaz.
// Servis ayarlı değilse ya da kullanıcı giriş yapmamışsa hiçbir şey değişmez: rota kuş uçuşu çizilir.

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { decodePolyline, type RoadProfile } from "../supabase/functions/road-route/road";
import type { RouteLeg } from "./route";
import { supabase } from "./supabase";
import type { LegMode } from "./types";

/** Servisin adresi (GitHub Pages derlemesinde `vars.ROUTE_API_URL`). Boşsa özellik kapalı. */
export const ROUTE_API_URL = process.env.NEXT_PUBLIC_ROUTE_API_URL ?? "";

export interface RoadInfo {
  /** [boylam, enlem] noktaları. */
  coords: [number, number][];
  km: number;
  hours: number;
}

type Stored = { p: string; km: number; s: number } | { none: 1 };

const STORE_KEY = "tripPin.roads.v1";
const MAX_STORED = 300;
const BATCH = 12;

/** Bacağın yol profili: araba ve otobüs karayolu, yürüyüş yaya yolu; diğerleri için gerçek yol yok. */
export function roadProfile(mode: LegMode): RoadProfile | null {
  if (mode === "car" || mode === "bus") return "driving-car";
  if (mode === "walk") return "foot-walking";
  return null;
}

const r5 = (n: number) => n.toFixed(5);
/** Bacağın saklama anahtarı: profil ve iki ucun koordinatı. */
export function roadKey(leg: RouteLeg): string | null {
  const profile = roadProfile(leg.mode);
  if (!profile) return null;
  if (profile === "foot-walking" && leg.km > 60) return null;
  if (profile === "driving-car" && (leg.km > 3000 || leg.km < 0.05)) return null;
  return `${profile}:${r5(leg.from.lng)},${r5(leg.from.lat)}>${r5(leg.to.lng)},${r5(leg.to.lat)}`;
}

// --- Saklama ---------------------------------------------------------------

let stored: Map<string, Stored> | null = null;
const decoded = new Map<string, RoadInfo | null>();
/** Bu oturumda sorulmuş (ya da sorulamayan) anahtarlar: tekrar istenmez. */
const asked = new Set<string>();
let paused = false;
let version = 0;
const listeners = new Set<() => void>();

function load(): Map<string, Stored> {
  if (stored) return stored;
  stored = new Map();
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORE_KEY) : null;
    if (raw) for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, Stored>)) stored.set(k, v);
  } catch {
    // bozuk kayıt: boş başla
  }
  return stored;
}

function save() {
  const m = load();
  while (m.size > MAX_STORED) m.delete(m.keys().next().value as string);
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(m)));
  } catch {
    // dolu depolama: yalnızca bellekte kalır
  }
}

function notify() {
  version++;
  listeners.forEach((l) => l());
}

/** Bacağın gerçek yolu (saklıysa); yoksa null. */
export function roadFor(leg: RouteLeg): RoadInfo | null {
  const key = roadKey(leg);
  if (!key) return null;
  if (decoded.has(key)) return decoded.get(key)!;
  const v = load().get(key);
  if (!v) return null;
  const info = "none" in v ? null : { coords: decodePolyline(v.p), km: v.km, hours: v.s / 3600 };
  decoded.set(key, info);
  return info;
}

// --- İstek -----------------------------------------------------------------

async function fetchRoads(legs: RouteLeg[]) {
  if (!ROUTE_API_URL || !supabase || paused) return;
  const want = legs.filter((l) => {
    const k = roadKey(l);
    return k && !asked.has(k) && !load().has(k);
  });
  if (!want.length) return;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return;

  // Aynı bacak iki kez gönderilmesin.
  const unique = [...new Map(want.map((l) => [roadKey(l)!, l])).values()];
  unique.forEach((l) => asked.add(roadKey(l)!));
  for (let i = 0; i < unique.length && !paused; i += BATCH) {
    const batch = unique.slice(i, i + BATCH);
    try {
      const res = await fetch(ROUTE_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          apikey: process.env.NEXT_PUBLIC_SUPABASE_KEY ?? "",
        },
        body: JSON.stringify({
          legs: batch.map((l) => ({ from: [l.from.lng, l.from.lat], to: [l.to.lng, l.to.lat], profile: roadProfile(l.mode) })),
        }),
      });
      if (!res.ok) {
        // Kota, ayar ya da servis hatası: bu oturumda bir daha denenmez.
        paused = true;
        break;
      }
      const body = (await res.json()) as { routes?: Record<string, { polyline: string; km: number; sec: number }>; none?: number[] };
      const m = load();
      for (const [idx, r] of Object.entries(body.routes ?? {})) {
        const l = batch[Number(idx)];
        if (l) m.set(roadKey(l)!, { p: r.polyline, km: r.km, s: r.sec });
      }
      for (const idx of body.none ?? []) {
        const l = batch[idx];
        if (l) m.set(roadKey(l)!, { none: 1 });
      }
      save();
      notify();
    } catch {
      paused = true;
    }
  }
}

/**
 * Bacakların gerçek yolunu ister (eksik olanları arka planda) ve okuyucu döner.
 * Yeni bir yol geldiğinde bileşen yeniden çizilir.
 */
export function useRoadRoutes(legs: RouteLeg[] | undefined): (leg: RouteLeg) => RoadInfo | null {
  const v = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => version,
    () => 0,
  );
  const keys = (legs ?? []).map((l) => roadKey(l) ?? "").join("|");
  useEffect(() => {
    if (legs?.length && ROUTE_API_URL) void fetchRoads(legs);
    // Anahtar listesi değişmedikçe yeniden istenmez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys]);
  // Yeni yol gelince okuyucunun kimliği değişir; ona bağlı useMemo'lar yenilenir.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useCallback((leg: RouteLeg) => roadFor(leg), [v]);
}
