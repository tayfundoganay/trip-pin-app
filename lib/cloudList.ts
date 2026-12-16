"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";

type Row<T> = { id: string; data: T };

/** Son yüklenen liste bu tarayıcıda da tutulur: internet yokken pinler yine görünür. */
const cacheKey = (table: string, userId: string) => `tripPin.cache.${table}.${userId}`;

function readCache<T>(table: string, userId: string): T[] | null {
  try {
    const raw = localStorage.getItem(cacheKey(table, userId));
    return raw ? (JSON.parse(raw) as T[]) : null;
  } catch {
    return null;
  }
}

/**
 * Supabase tablosuyla senkronize liste (kullanıcının kendi satırları).
 * Değişiklikler önce ekranda uygulanır, ardından sırayla sunucuya yazılır:
 * referansı değişen/yeni öğeler upsert edilir, listeden çıkanlar silinir.
 */
export function useCloudList<T extends { id: string }>(table: "pins" | "plans" | "trips", userId: string | null) {
  const [items, setItems] = useState<T[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const synced = useRef<Map<string, T> | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!reloadKey) {
      synced.current = null;
      setItems([]);
      setLoaded(false);
    }
    setError(null);
    if (!supabase || !userId) return;
    const db = supabase;
    let cancelled = false;
    // Bekleyen yazmalar bittikten sonra oku; yalnızca kullanıcının kendi satırları
    // (birlikte düzenlenen seyahatlerin satırları ayrı yüklenir, bkz. sharedTrips.ts).
    queue.current
      .then(() => db.from(table).select("id, data").eq("user_id", userId).order("created_at", { ascending: true }))
      .then(({ data, error: err }) => {
        if (cancelled) return;
        if (err) {
          const cached = readCache<T>(table, userId);
          if (cached) {
            // Çevrimdışı: son kaydedilen kopyayı göster.
            synced.current = new Map(cached.map((i) => [i.id, i]));
            setItems(cached);
            setLoaded(true);
            if (navigator.onLine) setError("Verilerin yüklenemedi; bu cihazdaki son kopya gösteriliyor. Sayfayı yenilemeyi dene.");
            return;
          }
          setError("Verilerin yüklenemedi. Sayfayı yenilemeyi dene.");
          return;
        }
        const list = ((data ?? []) as Row<T>[]).map((r) => ({ ...r.data, id: r.id }));
        synced.current = new Map(list.map((i) => [i.id, i]));
        setItems(list);
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [table, userId, reloadKey]);

  // Sekmeye uzun süre sonra dönüldüğünde yeniden yükle: birlikte düzenlenen seyahatlerde
  // diğer kişinin değişiklikleri böylece görünür.
  useEffect(() => {
    if (!userId) return;
    let hiddenAt = 0;
    const onVis = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 30_000) setReloadKey(Date.now());
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [userId]);

  useEffect(() => {
    if (!userId || !loaded) return;
    try {
      localStorage.setItem(cacheKey(table, userId), JSON.stringify(items));
    } catch {
      // kota dolu: önbelleksiz devam
    }
  }, [items, loaded, table, userId]);

  useEffect(() => {
    const prev = synced.current;
    const db = supabase;
    if (!db || !userId || !prev) return;
    const next = new Map(items.map((i) => [i.id, i]));
    const upserts = items.filter((i) => prev.get(i.id) !== i);
    const deletes = [...prev.keys()].filter((id) => !next.has(id));
    synced.current = next;
    if (!upserts.length && !deletes.length) return;

    const fail = () =>
      setError(
        navigator.onLine
          ? "Bazı değişiklikler kaydedilemedi. İnternet bağlantını kontrol et."
          : "Çevrimdışısın: değişikliklerin sunucuya kaydedilemedi. İnternet gelince tekrar yap.",
      );
    queue.current = queue.current.then(async () => {
      if (upserts.length) {
        const now = new Date().toISOString();
        const { error: err } = await db
          .from(table)
          .upsert(
            upserts.map((i) => ({ user_id: userId, id: i.id, data: i, updated_at: now })),
            { onConflict: "user_id,id" },
          );
        if (err) fail();
      }
      if (deletes.length) {
        const { error: err } = await db.from(table).delete().eq("user_id", userId).in("id", deletes);
        if (err) fail();
      }
    });
  }, [items, table, userId]);

  const clearError = useCallback(() => setError(null), []);

  return { items, setItems, loaded, error, clearError };
}
