"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { appUrl, supabase } from "./supabase";
import type { Pin, Trip } from "./types";
import { merge3 } from "./merge";
import { saveTripMerged } from "./tripSync";

export type ShareRole = "view" | "edit";

export interface TripShare {
  token: string;
  role: ShareRole;
}

export interface TripMember {
  member_id: string;
  member_name: string | null;
  created_at: string;
}

export function shareUrl(s: TripShare) {
  return `${appUrl()}?${s.role === "view" ? "share" : "join"}=${s.token}`;
}

export async function listShares(tripId: string): Promise<TripShare[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from("trip_shares").select("token, role").eq("trip_id", tripId);
  if (error) throw error;
  return (data ?? []) as TripShare[];
}

export async function createShare(tripId: string, role: ShareRole, ownerName: string): Promise<TripShare> {
  if (!supabase) throw new Error("no-supabase");
  const { data, error } = await supabase
    .from("trip_shares")
    .insert({ trip_id: tripId, role, owner_name: ownerName.slice(0, 80) })
    .select("token, role")
    .single();
  if (error) throw error;
  return data as TripShare;
}

export async function deleteShare(token: string) {
  if (!supabase) return;
  const { error } = await supabase.from("trip_shares").delete().eq("token", token);
  if (error) throw error;
}

export async function listMembers(tripId: string, ownerId: string): Promise<TripMember[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("trip_members")
    .select("member_id, member_name, created_at")
    .eq("owner_id", ownerId)
    .eq("trip_id", tripId)
    .order("created_at");
  if (error) throw error;
  return (data ?? []) as TripMember[];
}

export async function removeMember(ownerId: string, tripId: string, memberId: string) {
  if (!supabase) return;
  const { error } = await supabase
    .from("trip_members")
    .delete()
    .eq("owner_id", ownerId)
    .eq("trip_id", tripId)
    .eq("member_id", memberId);
  if (error) throw error;
}

/** Seyahat silinince bağlantıları ve ortaklıkları da kaldır. */
export async function cleanupTripSharing(tripId: string, ownerId: string) {
  if (!supabase) return;
  await supabase.from("trip_shares").delete().eq("owner_id", ownerId).eq("trip_id", tripId);
  await supabase.from("trip_members").delete().eq("owner_id", ownerId).eq("trip_id", tripId);
}

export async function acceptInvite(token: string) {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("accept_trip_invite", { p_token: token });
  if (error) throw error;
  return data as { owner_id: string; trip_id: string; own: boolean } | null;
}

export interface PublicTrip {
  owner_id: string;
  owner_name: string | null;
  trip: Trip;
  pins: Pin[];
}

export async function fetchSharedTrip(token: string): Promise<PublicTrip | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("get_shared_trip", { p_token: token });
  if (error) throw error;
  return (data as PublicTrip | null) ?? null;
}

/** Adresteki bir parametreyi okuyup temizleyen yardımcı (ör. ?join=...). */
export function useUrlParam(name: string): [string | null, () => void] {
  const [v, setV] = useState<string | null>(null);
  useEffect(() => {
    setV(new URLSearchParams(window.location.search).get(name));
  }, [name]);
  const clear = useCallback(() => {
    setV(null);
    const url = new URL(window.location.href);
    url.searchParams.delete(name);
    window.history.replaceState(null, "", url.toString());
  }, [name]);
  return [v, clear];
}

interface MemberRow {
  owner_id: string;
  trip_id: string;
  owner_name: string | null;
}

/**
 * Kullanıcının ortak olduğu (başkasına ait) seyahatler ve onlara bağlı pinler.
 * Değişiklikler, sahibinin satırlarına yazılır (RLS ortaklara izin verir).
 */
export function useSharedTrips(userId: string | null) {
  const [rows, setRows] = useState<MemberRow[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [pins, setPins] = useState<Pin[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const syncedTrips = useRef<Map<string, Trip> | null>(null);
  const syncedPins = useRef<Map<string, Pin> | null>(null);
  /** Sunucudaki son bilinen seyahat sürümleri (birleştirmenin ortak atası). */
  const tripBase = useRef(new Map<string, Trip>());
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const ownerOf = useMemo(() => new Map(rows.map((r) => [r.trip_id, r.owner_id])), [rows]);
  const ownerNames = useMemo(() => new Map(rows.map((r) => [r.trip_id, r.owner_name ?? "Bir arkadaşın"])), [rows]);

  useEffect(() => {
    if (!supabase || !userId) return;
    const db = supabase;
    let cancelled = false;
    queue.current
      .then(async () => {
        const m = await db.from("trip_members").select("owner_id, trip_id, owner_name").eq("member_id", userId);
        if (m.error) {
          // Tablo henüz yoksa (SQL çalıştırılmadıysa) sessizce geç.
          return null;
        }
        const list = (m.data ?? []) as MemberRow[];
        if (!list.length) return { list, trips: [] as Trip[], pins: [] as Pin[] };
        const tripIds = list.map((r) => r.trip_id);
        const owners = [...new Set(list.map((r) => r.owner_id))];
        const [t, p] = await Promise.all([
          db.from("trips").select("id, data").in("user_id", owners).in("id", tripIds),
          db.from("pins").select("id, data").in("user_id", owners).in("data->>tripId", tripIds).order("created_at"),
        ]);
        if (t.error || p.error) throw t.error ?? p.error;
        return {
          list,
          trips: (t.data ?? []).map((r) => ({ ...(r.data as Trip), id: r.id as string })),
          pins: (p.data ?? []).map((r) => ({ ...(r.data as Pin), id: r.id as string })),
        };
      })
      .then((res) => {
        if (cancelled || !res) return;
        // Kaydedilmeyi bekleyen değişiklikler yeniden yüklemede kaybolmasın.
        const keep = new Map(latestTrips.current.map((x) => [x.id, x]));
        tripBase.current = new Map(res.trips.map((x) => [x.id, x]));
        res.trips = res.trips.map((x) => (pendingTrips.current.has(x.id) ? keep.get(x.id) ?? x : x));
        const keepPins = new Map(latestPins.current.map((x) => [x.id, x]));
        res.pins = res.pins
          .filter((x) => !pendingPins.current.has(x.id) || keepPins.has(x.id))
          .map((x) => (pendingPins.current.has(x.id) ? keepPins.get(x.id) ?? x : x));
        for (const [id] of pendingPins.current) {
          const l = keepPins.get(id);
          if (l && !res.pins.some((x) => x.id === id)) res.pins.push(l);
        }
        syncedTrips.current = new Map(res.trips.map((x) => [x.id, x]));
        syncedPins.current = new Map(res.pins.map((x) => [x.id, x]));
        setRows(res.list.filter((r) => res.trips.some((x) => x.id === r.trip_id)));
        setTrips(res.trips);
        setPins(res.pins);
      })
      .catch(() => !cancelled && setError("Paylaşılan seyahatler yüklenemedi."));
    return () => {
      cancelled = true;
    };
  }, [userId, reloadKey]);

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

  // Kaydedilemeyen değişiklikler: bağlantı gelince yeniden denenir.
  const pendingTrips = useRef(new Map<string, { v: number; base?: Trip }>());
  const pendingPins = useRef(new Map<string, { v: number; owner: string }>());
  const latestTrips = useRef(trips);
  latestTrips.current = trips;
  const latestPins = useRef(pins);
  latestPins.current = pins;
  const ownerRef = useRef(ownerOf);
  ownerRef.current = ownerOf;
  const applied = useRef(new WeakSet<object>());

  const flush = useCallback(() => {
    const db = supabase;
    if (!db) return;
    queue.current = queue.current.then(async () => {
      if (!pendingTrips.current.size && !pendingPins.current.size) return;
      let failed = false;
      const replaced = new Map<string, { sent: Trip; merged: Trip }>();

      // Seyahat: sahibinin satırına, sunucudaki sürümle birleştirerek yaz (diğer ortakların değişiklikleri korunur).
      for (const [id, p] of [...pendingTrips.current]) {
        const t = latestTrips.current.find((x) => x.id === id);
        const owner = ownerRef.current.get(id);
        if (!t || !owner) {
          pendingTrips.current.delete(id);
          continue;
        }
        try {
          const merged = await saveTripMerged(db, owner, p.base, t, false);
          if (merged) {
            tripBase.current.set(id, merged);
            if (merged !== t) replaced.set(id, { sent: t, merged });
          }
          if (pendingTrips.current.get(id)?.v === p.v) pendingTrips.current.delete(id);
        } catch {
          failed = true;
        }
      }

      // Pinler: seyahatin sahibinin satırlarına.
      const now = new Date().toISOString();
      const current = new Map(latestPins.current.map((x) => [x.id, x]));
      const snap = [...pendingPins.current];
      const ups = snap.filter(([id]) => current.has(id));
      const dels = snap.filter(([id]) => !current.has(id));
      if (ups.length) {
        const rows = ups
          .map(([id]) => {
            const pin = current.get(id)!;
            return { user_id: ownerRef.current.get(pin.tripId ?? ""), id, data: pin, updated_at: now };
          })
          .filter((r) => r.user_id);
        const { error: err } = rows.length
          ? await db.from("pins").upsert(rows, { onConflict: "user_id,id" })
          : { error: null };
        if (err) failed = true;
        else for (const [id, p] of ups) if (pendingPins.current.get(id)?.v === p.v) pendingPins.current.delete(id);
      }
      for (const [id, p] of dels) {
        const { error: err } = await db.from("pins").delete().eq("user_id", p.owner).eq("id", id);
        if (err) failed = true;
        else if (pendingPins.current.get(id)?.v === p.v) pendingPins.current.delete(id);
      }

      if (replaced.size) {
        setTrips((list) =>
          list.map((t) => {
            const r = replaced.get(t.id);
            if (!r) return t;
            const next = t === r.sent ? r.merged : merge3(r.sent, t, r.merged);
            applied.current.add(next);
            return next;
          }),
        );
      }
      if (failed) setError("Ortak seyahatteki bazı değişiklikler henüz kaydedilemedi; otomatik olarak yeniden denenecek.");
      else if (!pendingTrips.current.size && !pendingPins.current.size) setError(null);
    });
  }, []);

  // Seyahat değişikliklerini işaretle ve gönder.
  useEffect(() => {
    const prev = syncedTrips.current;
    if (!supabase || !prev) return;
    const changed = trips.filter((t) => prev.get(t.id) !== t && !applied.current.has(t));
    syncedTrips.current = new Map(trips.map((t) => [t.id, t]));
    if (!changed.length) return;
    for (const t of changed) {
      const cur = pendingTrips.current.get(t.id);
      pendingTrips.current.set(t.id, { v: (cur?.v ?? 0) + 1, base: cur ? cur.base : tripBase.current.get(t.id) });
    }
    flush();
  }, [trips, flush]);

  // Pin değişikliklerini işaretle ve gönder.
  useEffect(() => {
    const prev = syncedPins.current;
    if (!supabase || !prev) return;
    const next = new Map(pins.map((p) => [p.id, p]));
    const changed = pins.filter((p) => prev.get(p.id) !== p);
    const deleted = [...prev.values()].filter((p) => !next.has(p.id));
    syncedPins.current = next;
    if (!changed.length && !deleted.length) return;
    for (const p of [...changed, ...deleted]) {
      const owner = ownerOf.get(p.tripId ?? "");
      if (!owner) continue;
      const cur = pendingPins.current.get(p.id);
      pendingPins.current.set(p.id, { v: (cur?.v ?? 0) + 1, owner });
    }
    flush();
  }, [pins, ownerOf, flush]);

  useEffect(() => {
    const retry = () => flush();
    window.addEventListener("online", retry);
    const id = window.setInterval(() => {
      if ((pendingTrips.current.size || pendingPins.current.size) && navigator.onLine) flush();
    }, 20_000);
    return () => {
      window.removeEventListener("online", retry);
      window.clearInterval(id);
    };
  }, [flush]);

  const leave = useCallback(
    async (tripId: string) => {
      const owner = ownerOf.get(tripId);
      if (!owner || !userId) return;
      await removeMember(owner, tripId, userId);
      setReloadKey(Date.now());
    },
    [ownerOf, userId],
  );

  const reload = useCallback(() => setReloadKey(Date.now()), []);
  const clearError = useCallback(() => setError(null), []);

  return { trips, setTrips, pins, setPins, ownerOf, ownerNames, leave, reload, error, clearError };
}

export type AddFriendResult = {
  status: "added" | "not_found" | "not_friend" | "rate_limited";
  name?: string | null;
  /** rate_limited: günlük ekleme hakkı (bkz. 015_rate_limits.sql). */
  limit?: number;
};

/** Arkadaşlar listesindeki birini davet bağlantısı olmadan seyahate ortak yapar (bkz. 007_trip_friends.sql). */
export async function addTripFriend(tripId: string, friendId: string): Promise<AddFriendResult> {
  if (!supabase) throw new Error("no-supabase");
  const { data, error } = await supabase.rpc("add_trip_friend", { p_trip: tripId, p_friend: friendId });
  if (error) throw error;
  return data as AddFriendResult;
}

export interface TripPerson {
  id: string;
  name: string;
  /** Seyahatin sahibi mi? */
  owner?: boolean;
  /** Hesabıyla seyahate ortak olan kişi mi? (bütçeye elle eklenen kişilerden ayırmak için) */
  member?: boolean;
}

/**
 * Seyahatteki kişiler: sahibi, ortaklar ve bütçe bölüşmeye elle eklenen kişiler.
 * Görev dağılımında kullanılır. Giriş yapılmamışsa yalnızca bütçedeki kişiler döner.
 */
export function useTripPeople(trip: Trip | null, owner: { id: string; name: string } | null, reloadKey = 0): TripPerson[] {
  const [members, setMembers] = useState<TripMember[]>([]);
  useEffect(() => {
    let cancelled = false;
    if (!owner || !trip) {
      setMembers([]);
      return;
    }
    listMembers(trip.id, owner.id)
      .then((m) => !cancelled && setMembers(m))
      .catch(() => !cancelled && setMembers([]));
    return () => {
      cancelled = true;
    };
  }, [trip?.id, owner?.id, reloadKey]);
  return useMemo(() => {
    const out: TripPerson[] = [];
    const seen = new Set<string>();
    const push = (p: TripPerson) => {
      if (seen.has(p.id)) return;
      seen.add(p.id);
      out.push(p);
    };
    if (!trip) return out;
    if (owner) push({ id: owner.id, name: owner.name, owner: true });
    for (const m of members) push({ id: m.member_id, name: m.member_name ?? "Adsız", member: true });
    for (const t of trip.travelers ?? []) push({ id: t.id, name: t.name });
    return out;
  }, [trip, owner?.id, owner?.name, members]);
}
