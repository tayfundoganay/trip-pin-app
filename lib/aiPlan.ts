// Yapay zeka rota planlayıcı istemcisi (B1). İş `plan-trip` Supabase Edge Function'ında yapılır;
// Claude API anahtarı yalnızca orada durur. Buradan yalnızca istek ve kişisel veri içermeyen profil özeti gider.

import { COUNTRIES } from "./countries";
import { dreamLabel } from "./dream";
import { languageName } from "./languages";
import { interestLabel, type UserProfile } from "./profile";
import { recommendationContext, removeVisitedStops, type TravelHistory } from "./recommend";
import { supabase } from "./supabase";
import type { PlanRequest, TripPlan } from "./types";

/** Servisin adresi (GitHub Pages derlemesinde `vars.PLAN_API_URL`). Boşsa planlayıcı "yakında" görünür. */
export const PLAN_API_URL = process.env.NEXT_PUBLIC_PLAN_API_URL ?? "";

const countryName = (code: string | null) => (code ? (COUNTRIES[code]?.[0] ?? code) : null);

/**
 * Plan isteğine eklenen profil özeti: ilgi alanları, bütçe, tempo, yol arkadaşı, konuşulan diller,
 * hayalindeki yer, gidilen ve gidilmek istenen yerler. Ad, doğum yılı, e-posta gibi kişisel bilgi yok.
 */
export function planProfileContext(profile: UserProfile, history: TravelHistory) {
  const ctx = recommendationContext(profile, history);
  const interests = [...new Set([...ctx.interests, ...ctx.inferredInterests])].map(interestLabel);
  return {
    interests,
    budget: ctx.budget,
    pace: ctx.pace,
    companions: ctx.companions,
    homeCountry: countryName(ctx.homeCountry),
    languages: (profile.spokenLanguages ?? []).map(languageName),
    dream: profile.dream ? dreamLabel(profile.dream) : null,
    visitedCountries: ctx.visitedCountries.map((c) => countryName(c) ?? c),
    visitedPlaces: ctx.visitedPlaces.map((p) => ({ name: p.name, country: countryName(p.country) })),
    wishlist: ctx.wishlist.map((p) => ({ name: p.name, country: countryName(p.country) })),
  };
}

/** `removedVisited`: plandan çıkarılan, daha önce gidilmiş durakların adları (kullanıcıya gösterilir). */
export type AiPlanResult = { plan: TripPlan; remaining: number | null; removedVisited: string[] } | { error: string };

/** Planı ister. Giriş yapılmamışsa ya da servis hata verirse kullanıcıya gösterilecek metni döner. */
export async function requestAiPlan(req: PlanRequest, profile: UserProfile, history: TravelHistory): Promise<AiPlanResult> {
  if (!PLAN_API_URL) return { error: "Yapay zeka planlayıcı henüz açılmadı." };
  if (!supabase) return { error: "Hesap sistemi ayarlı değil." };
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { error: "Yapay zeka ile rota oluşturmak için giriş yapmalısın." };

  try {
    const res = await fetch(PLAN_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        apikey: process.env.NEXT_PUBLIC_SUPABASE_KEY ?? "",
      },
      body: JSON.stringify({ ...req, notes: req.notes || undefined, profile: planProfileContext(profile, history) }),
    });
    const body = (await res.json().catch(() => ({}))) as { plan?: TripPlan; remaining?: number; error?: string };
    if (!res.ok || !body.plan) return { error: body.error ?? "Plan oluşturulamadı. Biraz sonra tekrar dene." };
    // Gidilmiş yerler önerilmez: model istemi kaçırsa bile pinlerin konumu ve adıyla burada süzülür.
    const { plan, removed } = removeVisitedStops(body.plan, history);
    return { plan, remaining: typeof body.remaining === "number" ? body.remaining : null, removedVisited: removed };
  } catch {
    return { error: "Rota servisine ulaşılamadı. İnternet bağlantını kontrol et." };
  }
}
