"use client";

import { useMemo } from "react";
import { hasPreferences, type UserProfile } from "@/lib/profile";
import { READY_TRIPS } from "@/lib/readyTrips";
import { buildHistory, ruleBasedRecommender } from "@/lib/recommend";
import { useLocalStorage } from "@/lib/storage";
import type { Pin, Trip } from "@/lib/types";
import type { ReadyPersonalization } from "../ReadyTrips";

/**
 * Profile göre kişisel öneriler (kural tabanlı; bkz. lib/recommend.ts): gezi geçmişi, hazır rotaların puanı ve
 * uyarlanmış hâlleri, haritada önizlenen hazır rotanın planı.
 */
export function useReadyPersonal(
  profile: UserProfile,
  pins: Pin[],
  trips: Trip[],
  readyPreviewId: string | null,
  onOpenProfile: () => void,
) {
  const history = useMemo(() => buildHistory(pins, trips), [pins, trips]);
  const recommendations = useMemo(() => ruleBasedRecommender.rank(READY_TRIPS, profile, history), [profile, history]);
  const personalPlans = useMemo(
    () => new Map(READY_TRIPS.map((rt) => [rt.id, ruleBasedRecommender.personalize(rt, profile, history)])),
    [profile, history],
  );
  const [usePersonal, setUsePersonal] = useLocalStorage<boolean>("tripPin.readyPersonal.v1", true);
  const readyPersonal: ReadyPersonalization = {
    recs: new Map(recommendations.map((r) => [r.id, r])),
    plans: personalPlans,
    usePersonal,
    onUsePersonal: setUsePersonal,
    hasProfile: hasPreferences(profile),
    onOpenProfile,
  };
  const readyPreview = useMemo(() => {
    const rt = READY_TRIPS.find((r) => r.id === readyPreviewId);
    if (!rt) return null;
    const pp = personalPlans.get(rt.id);
    return usePersonal && pp?.changes.length ? pp.plan : rt.plan;
  }, [readyPreviewId, personalPlans, usePersonal]);
  return { history, recommendations, readyPersonal, readyPreview };
}
