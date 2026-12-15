"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocalStorage } from "./storage";
import { supabase } from "./supabase";

/** Denenen yemeklerin anahtarı: "<ülke kodu>:<yemek adı>". */
export const dishKey = (code: string, dish: string) => `${code}:${dish}`;

const META_KEY = "tried_dishes";

/**
 * "Bu yemeği denedin mi?" listesi. Giriş yapılmışsa hesabın kullanıcı verisinde (her cihazdan erişilir),
 * yoksa bu tarayıcıda saklanır. Ek tablo gerekmez.
 */
export function useTriedDishes(userId: string | null) {
  const [local, setLocal] = useLocalStorage<string[]>("tripPin.triedDishes.v1", []);
  const [cloud, setCloud] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCloud(null);
    if (!supabase || !userId) return;
    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      if (cancelled) return;
      const v = data.user?.user_metadata?.[META_KEY];
      setCloud(Array.isArray(v) ? (v as string[]) : []);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const useCloud = !!supabase && !!userId;
  const tried = useCloud ? (cloud ?? []) : local;

  const toggle = useCallback(
    (key: string) => {
      const next = tried.includes(key) ? tried.filter((k) => k !== key) : [...tried, key];
      if (!useCloud) {
        setLocal(next);
        return;
      }
      setCloud(next);
      setError(null);
      supabase!.auth.updateUser({ data: { [META_KEY]: next } }).then(({ error: err }) => {
        if (err) setError("Değişiklik kaydedilemedi. İnternet bağlantını kontrol et.");
      });
    },
    [tried, useCloud, setLocal],
  );

  return { tried, toggle, loaded: !useCloud || cloud !== null, error };
}
