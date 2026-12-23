"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import { merge3 } from "./merge";
import { saveTripMerged } from "./tripSync";

type Row<T> = { id: string; data: T };

/** Son yüklenen liste bu tarayıcıda da tutulur: internet yokken pinler yine görünür. */
const cacheKey = (table: string, userId: string) => `tripPin.cache.${table}.${userId}`;
/** Sunucuya henüz yazılamamış değişiklikler: sayfa yenilense de kaybolmaz, bağlantı gelince yeniden gönderilir. */
const pendingKey = (table: string, userId: string) => `tripPin.pending.${table}.${userId}`;

/** Bekleyen değişiklik: sürüm sayacı ve (birleştirme için) değişiklikten önceki sunucu sürümü. */
type Pending<T> = Record<string, { v: number; base?: T }>;

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // kota dolu: önbelleksiz devam
  }
}

/** Supabase bir istekte en fazla 1000 satır verir; daha uzun listeler sayfa sayfa okunur. */
const PAGE = 1000;

async function loadRows<T>(db: NonNullable<typeof supabase>, table: string, userId: string): Promise<{ data: Row<T>[] | null; error: unknown }> {
  const all: Row<T>[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from(table)
      .select("id, data")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) return { data: null, error };
    all.push(...((data ?? []) as Row<T>[]));
    if ((data ?? []).length < PAGE) return { data: all, error: null };
  }
}

/** Bir silme isteğindeki en fazla id: hepsi adrese yazıldığı için uzun liste reddedilir. */
const DELETE_CHUNK = 100;

const RETRY_MS = 20_000;

/**
 * Supabase tablosuyla senkronize liste (kullanıcının kendi satırları).
 * Değişiklikler önce ekranda uygulanır, ardından sırayla sunucuya yazılır:
 * referansı değişen/yeni öğeler upsert edilir, listeden çıkanlar silinir.
 * Yazılamayan değişiklikler "bekleyen" olarak saklanır ve bağlantı gelince yeniden denenir.
 * Seyahatler, ortakların aynı anda yaptığı değişiklikleri ezmemek için sunucudaki sürümle birleştirilerek yazılır.
 */
export function useCloudList<T extends { id: string }>(table: "pins" | "plans" | "trips", userId: string | null) {
  const [items, setItems] = useState<T[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** Ekranda en son görülen liste; değişiklik tespiti için. */
  const synced = useRef<Map<string, T> | null>(null);
  /** Sunucudaki son bilinen sürümler (birleştirmenin ortak atası). */
  const base = useRef<Map<string, T>>(new Map());
  const pending = useRef<Pending<T>>({});
  const latest = useRef<T[]>(items);
  latest.current = items;
  /** Eşitlemenin kendisinin ekrana koyduğu nesneler: yeniden "değişti" sayılmasın. */
  const applied = useRef<WeakSet<object>>(new WeakSet());
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const [reloadKey, setReloadKey] = useState(0);

  const savePending = useCallback(() => {
    if (userId) writeJson(pendingKey(table, userId), pending.current);
  }, [table, userId]);

  /**
   * Bekleyen tüm değişiklikleri sunucuya yazar. Kuyrukta sırayla çalışır; o anda bekleyen ne varsa
   * en güncel hâliyle gönderilir (art arda çağrılar zararsızdır, ikincisi gönderecek bir şey bulamazsa çıkar).
   */
  const flushSoon = useCallback(() => {
    const db = supabase;
    if (!db || !userId) return;
    queue.current = queue.current
      .then(async () => {
        const ids = Object.keys(pending.current);
        if (!ids.length) return;
        const snapshot = Object.fromEntries(ids.map((id) => [id, pending.current[id].v]));
        const current = new Map(latest.current.map((i) => [i.id, i]));
        const done: string[] = [];
        let failed = false;
        const replaced = new Map<string, { sent: T; merged: T }>();

        if (table === "trips") {
          for (const id of ids) {
            const item = current.get(id);
            try {
              if (item) {
                const merged = await saveTripMerged(db, userId, pending.current[id]?.base, item, true);
                if (merged) {
                  base.current.set(id, merged);
                  if (merged !== item) replaced.set(id, { sent: item, merged });
                }
              } else {
                const { error } = await db.from(table).delete().eq("user_id", userId).eq("id", id);
                if (error) throw error;
                base.current.delete(id);
              }
              done.push(id);
            } catch {
              failed = true;
            }
          }
        } else {
          const ups = ids.map((id) => current.get(id)).filter((i): i is T => !!i);
          const dels = ids.filter((id) => !current.has(id));
          const now = new Date().toISOString();
          if (ups.length) {
            const { error } = await db
              .from(table)
              .upsert(
                ups.map((i) => ({ user_id: userId, id: i.id, data: i, updated_at: now })),
                { onConflict: "user_id,id" },
              );
            if (error) failed = true;
            else ups.forEach((i) => (base.current.set(i.id, i), done.push(i.id)));
          }
          for (let i = 0; i < dels.length; i += DELETE_CHUNK) {
            const part = dels.slice(i, i + DELETE_CHUNK);
            const { error } = await db.from(table).delete().eq("user_id", userId).in("id", part);
            if (error) failed = true;
            else part.forEach((id) => (base.current.delete(id), done.push(id)));
          }
        }

        // Yazılırken yeniden değişmeyenler bekleyenden çıkar.
        for (const id of done) if (pending.current[id]?.v === snapshot[id]) delete pending.current[id];
        savePending();

        // Ortağın değişiklikleri birleştirmeyle geldiyse ekrana da yansıt. Bu arada kullanıcı yeniden
        // düzenlediyse onun değişikliği, birleştirilmiş sürümün üstüne uygulanır.
        if (replaced.size) {
          setItems((list) =>
            list.map((i) => {
              const r = replaced.get(i.id);
              if (!r) return i;
              const next = i === r.sent ? r.merged : merge3(r.sent, i, r.merged);
              applied.current.add(next);
              return next;
            }),
          );
        }

        if (failed) {
          setSaveError(
            navigator.onLine
              ? "Bazı değişiklikler henüz kaydedilemedi; birazdan otomatik olarak yeniden denenecek."
              : "Çevrimdışısın: değişikliklerin bu cihazda saklanıyor, internet gelince otomatik kaydedilecek.",
          );
        } else if (!Object.keys(pending.current).length) {
          setSaveError(null);
        }
      })
      .catch(() => setSaveError("Bazı değişiklikler henüz kaydedilemedi; birazdan otomatik olarak yeniden denenecek."));
  }, [table, userId, savePending]);

  useEffect(() => {
    if (!reloadKey) {
      synced.current = null;
      base.current = new Map();
      setItems([]);
      setLoaded(false);
    }
    setLoadError(null);
    if (!supabase || !userId) return;
    pending.current = readJson<Pending<T>>(pendingKey(table, userId)) ?? {};
    const db = supabase;
    let cancelled = false;
    // Bekleyen yazmalar bittikten sonra oku; yalnızca kullanıcının kendi satırları
    // (birlikte düzenlenen seyahatlerin satırları ayrı yüklenir, bkz. sharing.ts).
    queue.current
      .then(() => loadRows<T>(db, table, userId))
      .then(({ data, error: err }) => {
        if (cancelled) return;
        const cached = readJson<T[]>(cacheKey(table, userId));
        if (err) {
          if (cached) {
            // Çevrimdışı: son kaydedilen kopyayı göster.
            synced.current = new Map(cached.map((i) => [i.id, i]));
            // Sunucunun son bilinen hâli olarak bu kopya kullanılır (birleştirme için).
            base.current = new Map(cached.map((i) => [i.id, i]));
            setItems(cached);
            setLoaded(true);
            if (navigator.onLine) setLoadError("Verilerin yüklenemedi; bu cihazdaki son kopya gösteriliyor. Sayfayı yenilemeyi dene.");
            return;
          }
          setLoadError("Verilerin yüklenemedi. Sayfayı yenilemeyi dene.");
          return;
        }
        let list = (data ?? []).map((r) => ({ ...r.data, id: r.id }));
        base.current = new Map(list.map((i) => [i.id, i]));
        // Sunucuya yazılamamış değişiklikler: bu cihazdaki sürüm gösterilir ve yeniden gönderilir.
        const dirty = Object.keys(pending.current);
        if (dirty.length) {
          const local = new Map((cached ?? latest.current).map((i) => [i.id, i]));
          const known = new Set(list.map((i) => i.id));
          list = list.filter((i) => !dirty.includes(i.id) || local.has(i.id)).map((i) => local.get(i.id) ?? i);
          for (const id of dirty) {
            const l = local.get(id);
            if (l && !known.has(id)) list.push(l);
          }
        }
        synced.current = new Map(list.map((i) => [i.id, i]));
        setItems(list);
        setLoaded(true);
        if (dirty.length) flushSoon();
      });
    return () => {
      cancelled = true;
    };
  }, [table, userId, reloadKey, flushSoon]);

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

  // Bağlantı gelince ve kaydedilemeyen değişiklik varken belirli aralıklarla yeniden dene.
  useEffect(() => {
    if (!userId) return;
    const retry = () => Object.keys(pending.current).length && flushSoon();
    window.addEventListener("online", retry);
    const id = window.setInterval(() => saveError && navigator.onLine && retry(), RETRY_MS);
    return () => {
      window.removeEventListener("online", retry);
      window.clearInterval(id);
    };
  }, [userId, saveError, flushSoon]);

  useEffect(() => {
    if (!userId || !loaded) return;
    writeJson(cacheKey(table, userId), items);
  }, [items, loaded, table, userId]);

  useEffect(() => {
    const prev = synced.current;
    if (!supabase || !userId || !prev) return;
    const next = new Map(items.map((i) => [i.id, i]));
    const changed = items.filter((i) => prev.get(i.id) !== i && !applied.current.has(i)).map((i) => i.id);
    const deleted = [...prev.keys()].filter((id) => !next.has(id));
    synced.current = next;
    if (!changed.length && !deleted.length) return;
    for (const id of [...changed, ...deleted]) {
      const cur = pending.current[id];
      pending.current[id] = { v: (cur?.v ?? 0) + 1, base: cur ? cur.base : base.current.get(id) };
    }
    savePending();
    flushSoon();
  }, [items, table, userId, savePending, flushSoon]);

  const clearError = useCallback(() => {
    setLoadError(null);
    setSaveError(null);
  }, []);

  return { items, setItems, loaded, error: loadError ?? saveError, clearError };
}
