"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";

type Row<T> = { id: string; data: T };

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

  useEffect(() => {
    synced.current = null;
    setItems([]);
    setLoaded(false);
    setError(null);
    if (!supabase || !userId) return;
    let cancelled = false;
    supabase
      .from(table)
      .select("id, data")
      .order("created_at", { ascending: true })
      .then(({ data, error: err }) => {
        if (cancelled) return;
        if (err) {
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
  }, [table, userId]);

  useEffect(() => {
    const prev = synced.current;
    const db = supabase;
    if (!db || !userId || !prev) return;
    const next = new Map(items.map((i) => [i.id, i]));
    const upserts = items.filter((i) => prev.get(i.id) !== i);
    const deletes = [...prev.keys()].filter((id) => !next.has(id));
    synced.current = next;
    if (!upserts.length && !deletes.length) return;

    const fail = () => setError("Bazı değişiklikler kaydedilemedi. İnternet bağlantını kontrol et.");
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
