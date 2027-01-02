"use client";

import { useEffect, useMemo, useState } from "react";
import { useCloudList } from "@/lib/cloudList";
import { fixCyprus } from "@/lib/cyprus";
import { useSharedTrips } from "@/lib/sharing";
import { useLocalStorage } from "@/lib/storage";
import type { Pin, SavedPlan, Trip } from "@/lib/types";

/**
 * Uygulamanın verisi: pinler, planlar ve seyahatler. Giriş yapılmışsa Supabase'den, yapılmamışsa bu tarayıcıdan
 * (localStorage) okunur. Benimle paylaşılan ortak seyahatler ve pinleri ayrıca `shared` içindedir.
 */
export function useAppData(userId: string | null, online: boolean) {
  const [localPins, setLocalPins, localPinsLoaded] = useLocalStorage<Pin[]>("tripPin.pins.v1", []);
  const [localPlans, setLocalPlans] = useLocalStorage<SavedPlan[]>("tripPin.plans.v1", []);
  const cloudPins = useCloudList<Pin>("pins", userId);
  const cloudPlans = useCloudList<SavedPlan>("plans", userId);
  const [localTrips, setLocalTrips, localTripsLoaded] = useLocalStorage<Trip[]>("tripPin.trips.v1", []);
  const cloudTrips = useCloudList<Trip>("trips", userId);
  const signedIn = !!userId;
  const trips = signedIn ? cloudTrips.items : localTrips;
  const setTrips = signedIn ? cloudTrips.setItems : setLocalTrips;
  const pins = signedIn ? cloudPins.items : localPins;
  const setPins = signedIn ? cloudPins.setItems : setLocalPins;
  const savedPlans = signedIn ? cloudPlans.items : localPlans;
  const setSavedPlans = signedIn ? cloudPlans.setItems : setLocalPlans;
  // Başkalarının benimle birlikte düzenlemek için paylaştığı seyahatler.
  const shared = useSharedTrips(userId);
  // Kıbrıs adasındaki pinleri konuma göre KKTC / Güney Kıbrıs olarak ayır (eski kayıtlar da bir kez düzeltilir).
  useEffect(() => {
    if (pins.some((p) => fixCyprus(p) !== p)) setPins((ps) => ps.map(fixCyprus));
  }, [pins, setPins]);
  useEffect(() => {
    if (shared.pins.some((p) => fixCyprus(p) !== p)) shared.setPins((ps) => ps.map(fixCyprus));
  }, [shared.pins, shared.setPins]);
  const sharedTripIds = useMemo(() => new Set(shared.ownerOf.keys()), [shared.ownerOf]);
  const allTrips = useMemo(() => [...trips, ...shared.trips], [trips, shared.trips]);
  const allPins = useMemo(() => [...pins, ...shared.pins], [pins, shared.pins]);
  // Çevrimdışıyken ortak seyahatler yüklenemez; bunun için ayrıca hata gösterme.
  const cloudError = cloudPins.error ?? cloudPlans.error ?? cloudTrips.error ?? (online ? shared.error : null);
  const clearErrors = () => {
    cloudPins.clearError();
    cloudPlans.clearError();
    cloudTrips.clearError();
    shared.clearError();
  };
  const [importHidden, setImportHidden] = useState(false);
  const canImport =
    signedIn &&
    cloudPins.loaded &&
    cloudPlans.loaded &&
    cloudTrips.loaded &&
    !importHidden &&
    (localPins.length > 0 || localPlans.length > 0 || localTrips.length > 0);

  // Giriş öncesinde bu tarayıcıda oluşturulan pin ve planları hesaba taşır.
  const importLocal = () => {
    cloudPins.setItems((ps) => [...ps, ...localPins.filter((l) => !ps.some((p) => p.id === l.id))]);
    cloudPlans.setItems((ps) => [...localPlans.filter((l) => !ps.some((p) => p.id === l.id)), ...ps]);
    cloudTrips.setItems((ts) => [...ts, ...localTrips.filter((l) => !ts.some((t) => t.id === l.id))]);
    setLocalPins([]);
    setLocalPlans([]);
    setLocalTrips([]);
  };
  const discardLocal = () => {
    if (!window.confirm("Bu cihazdaki eski pin, plan ve seyahatler silinsin mi? Hesabındaki veriler etkilenmez.")) return;
    setLocalPins([]);
    setLocalPlans([]);
    setLocalTrips([]);
  };

  return {
    pins,
    setPins,
    trips,
    setTrips,
    savedPlans,
    setSavedPlans,
    shared,
    sharedTripIds,
    allTrips,
    allPins,
    cloudError,
    clearErrors,
    /** Listeler yüklendi mi (girişliyken buluttan, değilse bu tarayıcıdan). */
    pinsLoaded: signedIn ? cloudPins.loaded : localPinsLoaded,
    dataReady: signedIn ? cloudTrips.loaded && cloudPins.loaded : localTripsLoaded && localPinsLoaded,
    localImport: {
      show: canImport,
      pins: localPins.length,
      plans: localPlans.length,
      trips: localTrips.length,
      onImport: importLocal,
      onLater: () => setImportHidden(true),
      onDiscard: discardLocal,
    },
  };
}
