import { isDoneTrip } from "./tripStatus";
import { COUNTRIES, CONTINENTS, type Continent } from "./countries";
import {
  COMPANIONS,
  interestLabel,
  INTERESTS,
  SEASONS,
  TRIP_LENGTHS,
  type Interest,
  type UserProfile,
} from "./profile";
import { READY_TRIP_FIT, type ExtraStop, type TripFit } from "./readyTripFit";
import type { ReadyTrip } from "./readyTrips";
import { haversineKm } from "./route";
import { dreamMatch } from "./dream";
import { spokenIn } from "./languages";
import type { Pin, PlanDay, PlanStop, Trip, TripPlan } from "./types";

/*
 * Kural tabanlı öneri motoru.
 *
 * Hazır rotaları kullanıcının profiline (ilgi alanları, bütçe, tempo, mevsim, süre, yol arkadaşı)
 * ve seyahat geçmişine (gezilen ülke ve yerler, istek listesi) göre puanlar, nedenlerini açıklar
 * ve rotayı kişiye göre uyarlar (görülmüş yerleri çıkarır, ilgi alanına uyan durakları ekler, tempoya göre kısaltır).
 *
 * Her şey tarayıcıda çalışır; API anahtarı ya da sunucu gerekmez. İleride yapay zekaya geçmek için
 * aynı `Recommender` arayüzünü uygulayan bir servis yazılıp `recommendationContext()` çıktısı ona gönderilebilir.
 */

// ---------------------------------------------------------------------------------------------
// Seyahat geçmişi
// ---------------------------------------------------------------------------------------------

export interface TravelHistory {
  visitedPins: Pin[];
  wishPins: Pin[];
  visitedCountries: Set<string>;
  visitedContinents: Set<Continent>;
  /** Gerçekleşmiş seyahatlere dönüşmüş hazır rotalar. */
  doneTemplates: Set<string>;
  /** Geçmiş gezilerden çıkarılan ilgi alanları (0–1, en güçlü olan 1). */
  inferred: Partial<Record<Interest, number>>;
}

const KEYWORDS: Record<Interest, string[]> = {
  nature: ["vadi", "park", "orman", "bahçe", "göl", "dağ", "tepe", "şelale", "doğa", "kanyon", "milli park", "garden", "lake", "forest", "valley", "mountain"],
  history: ["antik", "tarih", "saray", "kale", "cami", "kilise", "katedral", "bazilika", "tapınak", "sinagog", "osmanlı", "bizans", "yeraltı", "forum", "kolezyum", "harabe", "müze", "castle", "palace", "ruins", "temple", "abbey", "tower of"],
  food: ["yemek", "yemeğ", "lezzet", "pazar", "tapas", "balık", "kahvaltı", "sushi", "kumpir", "restoran", "bistro", "şarap", "mutfak", "boyoz", "market", "yakitori", "gevrek", "meyve", "jamón", "deniz ürün", "tatlı", "lokanta", "kebap"],
  beach: ["plaj", "deniz", "kumsal", "koy", "sahil", "beach", "bay"],
  nightlife: ["gece", "bar", "pub", "kulüp", "müzikal", "canlı müzik", "club"],
  art: ["sanat", "müze", "galeri", "fresk", "ressam", "picasso", "van gogh", "rembrandt", "louvre", "dijital", "museum", "gallery"],
  architecture: ["mimari", "gaudí", "cephe", "kubbe", "köprü", "katedral", "kule", "sagrada", "casa", "barok", "bridge"],
  shopping: ["çarşı", "alışveriş", "butik", "cadde", "pazar", "market", "dükkân", "mağaza"],
  photo: ["manzara", "fotoğraf", "gün batımı", "gün doğumu", "kule", "seyir", "teras", "viewpoint"],
  adventure: ["balon", "bisiklet", "yürüyüş", "teleferik", "atv", "dalış", "rafting", "trekking", "kayak"],
  culture: ["geleneksel", "mahalle", "yerel", "atölye", "geyşa", "çömlek", "şinto", "tapınak", "ressamlar"],
  romance: ["gün batımı", "romantik", "tekne", "nehir", "kanal", "şarap"],
};

/** Bir yerin adı ve açıklamasından ilgi alanlarını çıkarır (basit anahtar kelime eşleşmesi). */
export function classifyText(text: string): Interest[] {
  const t = text.toLocaleLowerCase("tr");
  return INTERESTS.map((i) => i.id).filter((id) => KEYWORDS[id].some((k) => t.includes(k)));
}

const stopInterests = (s: PlanStop | ExtraStop) =>
  "interests" in s ? s.interests : classifyText(`${s.name} ${s.description}`);

export function buildHistory(pins: Pin[], trips: Trip[]): TravelHistory {
  const visitedPins = pins.filter((p) => p.status === "visited");
  const wishPins = pins.filter((p) => p.status === "wishlist");
  const visitedCountries = new Set(visitedPins.map((p) => p.countryCode).filter((c): c is string => !!c && !!COUNTRIES[c]));
  const visitedContinents = new Set([...visitedCountries].map((c) => COUNTRIES[c][1]));
  const doneTemplates = new Set(trips.filter((t) => isDoneTrip(t) && t.templateId).map((t) => t.templateId!));

  const raw: Partial<Record<Interest, number>> = {};
  const bump = (i: Interest, n: number) => (raw[i] = (raw[i] ?? 0) + n);
  for (const p of visitedPins) for (const i of classifyText(`${p.name} ${p.note ?? ""}`)) bump(i, 1);
  for (const id of doneTemplates) {
    const fit = READY_TRIP_FIT[id];
    if (fit) for (const [i, w] of Object.entries(fit.interests)) bump(i as Interest, w);
  }
  const max = Math.max(0, ...Object.values(raw));
  const inferred: Partial<Record<Interest, number>> = {};
  // En az iki işaret olan ilgi alanlarını al; tek bir pin yüzünden çıkarım yapma.
  if (max >= 2) for (const [i, n] of Object.entries(raw)) if (n >= 2) inferred[i as Interest] = Math.round((n / max) * 100) / 100;
  return { visitedPins, wishPins, visitedCountries, visitedContinents, doneTemplates, inferred };
}

/** Geçmişten çıkarılan en belirgin ilgi alanları (profil sayfasında gösterilir). */
export function topInferred(h: TravelHistory, n = 3): Interest[] {
  return (Object.entries(h.inferred) as [Interest, number][])
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([i]) => i);
}

// ---------------------------------------------------------------------------------------------
// Ortak yardımcılar
// ---------------------------------------------------------------------------------------------

/** İlgi alanı ağırlıkları: profilde seçilenler 1, yalnızca geçmişten çıkarılanlar en fazla 0,5. */
function interestWeights(profile: UserProfile, h: TravelHistory) {
  const w: Partial<Record<Interest, number>> = {};
  for (const [i, v] of Object.entries(h.inferred) as [Interest, number][]) w[i] = 0.5 * v;
  for (const i of profile.interests) w[i] = 1;
  return w;
}

const norm = (s: string) =>
  s
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ığüşöç ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Pin bu durakla aynı yer mi? (400 m içinde ya da ad eşleşmesi) */
function samePlace(p: Pin, s: PlanStop) {
  if (haversineKm(p, s) <= 0.4) return true;
  const a = norm(s.name);
  return [p.name, p.nameEn].some((n) => {
    if (!n) return false;
    const b = norm(n);
    return b.length >= 4 && a.length >= 4 && (a === b || a.includes(b) || b.includes(a)) && haversineKm(p, s) <= 30;
  });
}

const allStops = (plan: TripPlan) => plan.days.flatMap((d) => d.stops);

function centroid(stops: { lat: number; lng: number }[]) {
  const n = stops.length || 1;
  return { lat: stops.reduce((s, x) => s + x.lat, 0) / n, lng: stops.reduce((s, x) => s + x.lng, 0) / n };
}

const listNames = (names: string[], max = 2) =>
  names.length <= max ? names.join(", ") : `${names.slice(0, max).join(", ")} ve ${names.length - max} yer daha`;

const joinTr = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ve ${xs[xs.length - 1]}`);

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

// ---------------------------------------------------------------------------------------------
// Puanlama
// ---------------------------------------------------------------------------------------------

export interface Recommendation {
  id: string;
  /** 0–100 uygunluk puanı. */
  score: number;
  label: "Tam sana göre" | "Sana uygun" | "Olabilir" | "Pek sana göre değil";
  /** Neden önerildi (olumlu, en önemliden başlayarak). */
  reasons: string[];
  /** Dikkat edilmesi gerekenler (bütçe, mevsim, zaten görülen yerler…). */
  cautions: string[];
  /** Rotadaki daha önce gidilmiş duraklar. */
  visitedStops: string[];
  /** Rotadaki istek listesindeki duraklar. */
  wishStops: string[];
  /** Kullanıcının daha önce gittiği ülke mi? */
  visitedCountry: boolean;
  /** Puan profil ya da geçmişe dayanıyor mu? (Hiç veri yoksa puan gösterilmez.) */
  confident: boolean;
}

function labelFor(score: number): Recommendation["label"] {
  if (score >= 75) return "Tam sana göre";
  if (score >= 58) return "Sana uygun";
  if (score >= 40) return "Olabilir";
  return "Pek sana göre değil";
}

export function scoreTrip(rt: ReadyTrip, profile: UserProfile, h: TravelHistory, now = new Date()): Recommendation {
  const fit: TripFit | undefined = READY_TRIP_FIT[rt.id];
  const stops = allStops(rt.plan);
  const visitedStops = stops.filter((s) => h.visitedPins.some((p) => samePlace(p, s))).map((s) => s.name);
  const wishStops = stops.filter((s) => h.wishPins.some((p) => samePlace(p, s))).map((s) => s.name);
  const visitedCountry = h.visitedCountries.has(rt.countryCode);
  const country = COUNTRIES[rt.countryCode]?.[0] ?? rt.countryCode;
  const reasons: { text: string; weight: number }[] = [];
  const cautions: string[] = [];
  let earned = 0;
  let possible = 0;
  const part = (pts: number, max: number) => {
    earned += pts;
    possible += max;
  };

  if (fit) {
    // İlgi alanları
    const w = interestWeights(profile, h);
    const wSum = Object.values(w).reduce((s, v) => s + v, 0);
    if (wSum > 0) {
      let num = 0;
      const matched: { i: Interest; v: number }[] = [];
      for (const [i, wi] of Object.entries(w) as [Interest, number][]) {
        const f = fit.interests[i] ?? 0;
        num += wi * f;
        if (f >= 2 && wi >= 0.5) matched.push({ i, v: wi * f });
      }
      const ratio = Math.min(1, num / (3 * Math.min(wSum, 4)));
      part(45 * ratio, 45);
      matched.sort((a, b) => b.v - a.v);
      const declared = matched.filter((m) => profile.interests.includes(m.i)).map((m) => interestLabel(m.i).toLocaleLowerCase("tr"));
      const fromHistory = matched.filter((m) => !profile.interests.includes(m.i)).map((m) => interestLabel(m.i).toLocaleLowerCase("tr"));
      if (declared.length) reasons.push({ text: `${joinTr(declared.slice(0, 3))} ilgi alanlarına uyuyor`, weight: 10 + declared.length });
      if (fromHistory.length)
        reasons.push({ text: `Geçmiş gezilerindeki gibi ${joinTr(fromHistory.slice(0, 2))} ağırlıklı`, weight: 6 });
      if (profile.interests.length && ratio < 0.3) cautions.push("Seçtiğin ilgi alanlarıyla az örtüşüyor");
    }

    // Bütçe
    if (profile.budget) {
      const d = fit.budget - profile.budget;
      part(d <= 0 ? 12 : d === 1 ? 5 : 0, 12);
      if (d === 0) reasons.push({ text: "Bütçe tercihine uygun", weight: 5 });
      else if (d < 0) reasons.push({ text: "Bütçeni zorlamaz", weight: 4 });
      else cautions.push(d === 1 ? "Bütçenin biraz üstünde kalabilir" : "Bütçenin epey üstünde kalabilir");
    }

    // Tempo
    if (profile.pace) {
      const order = ["rahat", "dengeli", "yoğun"];
      const d = Math.abs(order.indexOf(fit.pace) - order.indexOf(profile.pace));
      part(d === 0 ? 8 : d === 1 ? 4 : 0, 8);
      if (d === 0) reasons.push({ text: `Temposu senin gibi ${profile.pace}`, weight: 3 });
      else if (d === 2) cautions.push(`Rota ${fit.pace} tempolu; uyarlanmış hâlinde sana göre ayarlandı`);
    }

    // Mevsim
    if (profile.seasons?.length) {
      const liked = SEASONS.filter((s) => profile.seasons!.includes(s.id));
      const hit = liked.filter((s) => s.months.some((m) => fit.months.includes(m)));
      part(hit.length ? 8 : 0, 8);
      if (hit.length) reasons.push({ text: `Sevdiğin ${hit[0].label.toLocaleLowerCase("tr")} mevsiminde en güzel zamanı`, weight: 3 });
      else cautions.push(`En iyi zamanı ${rt.bestSeason}; senin sevdiğin mevsimlere denk gelmiyor`);
    }
    const soon = [1, 2, 3].map((k) => ((now.getMonth() + k) % 12) + 1).filter((m) => fit.months.includes(m));
    if (soon.length) reasons.push({ text: `${MONTHS[soon[0] - 1]} ayında gitmek için ideal`, weight: 1 });

    // Süre
    if (profile.tripLength) {
      const days = rt.plan.days.length;
      const idx = TRIP_LENGTHS.findIndex((l) => days >= l.days[0] && days <= l.days[1]);
      const want = TRIP_LENGTHS.findIndex((l) => l.id === profile.tripLength);
      const d = Math.abs(idx - want);
      part(d === 0 ? 7 : d === 1 ? 3 : 0, 7);
      if (d === 0) reasons.push({ text: `${days} günlük, tam istediğin uzunlukta`, weight: 2 });
    }

    // Yol arkadaşı
    if (profile.companions) {
      const pos = fit.goodFor.indexOf(profile.companions);
      part(pos < 0 ? 0 : pos < 2 ? 5 : 3, 5);
      const c = COMPANIONS.find((x) => x.id === profile.companions)!;
      if (pos >= 0 && pos < 2) reasons.push({ text: `${c.label.split(" /")[0]} gezmek için çok uygun`, weight: 2 });
      if (pos < 0) cautions.push(`${c.label} gezmek için pek düşünülmemiş`);
    }
  }

  // Yenilik: gidilmemiş ülke ve kıta
  const continent = COUNTRIES[rt.countryCode]?.[1];
  const newContinent = !!continent && h.visitedCountries.size > 0 && !h.visitedContinents.has(continent);
  if (profile.novelty === "new") part(visitedCountry ? 0 : 10, 10);
  else part(visitedCountry ? 5 : 8 + (newContinent ? 2 : 0), 10);
  if (!visitedCountry && h.visitedCountries.size > 0) {
    reasons.push({
      text: newContinent
        ? `Yeni bir kıta: ${CONTINENTS.find((c) => c.code === continent)?.name} (${country})`
        : `Henüz gitmediğin bir ülke: ${country}`,
      weight: profile.novelty === "new" ? 9 : 4,
    });
  }

  let score = possible ? (earned / possible) * 100 : 50;

  // İstek listesi: rotada ya da bölgede listende olan yerler puanı artırır.
  const center = centroid(stops);
  const nearWish = h.wishPins.filter((p) => !wishStops.length && haversineKm(p, center) <= 40);
  if (wishStops.length) {
    score += Math.min(12, 5 * wishStops.length);
    reasons.push({ text: `Gitmek istediğin ${listNames(wishStops)} bu rotada`, weight: 12 });
  } else if (nearWish.length) {
    score += 6;
    reasons.push({ text: `İstek listendeki ${listNames(nearWish.map((p) => p.name))} bu bölgede`, weight: 8 });
  }

  // Hayalindeki yer: o ülkedeki rotalar, şehrin kendisinden geçenler daha çok öne çıkar.
  const dm = dreamMatch(rt, profile.dream);
  if (dm && profile.dream) {
    score += dm === "city" ? 15 : 10;
    reasons.push({ text: dm === "city" ? `Hayalindeki yer ${profile.dream.name} bu rotada` : `Hayalindeki ülke: ${country}`, weight: 13 });
  }

  // Dil: yerel dili konuşuyorsan küçük bir artı (kendi ülkende anlamsız olduğu için sayılmaz).
  if (rt.countryCode !== profile.homeCountry) {
    const langs = spokenIn(rt.countryCode, profile.spokenLanguages);
    if (langs.length) {
      score += 2;
      reasons.push({ text: `${langs[0].name} bildiğin için orada rahat anlaşırsın`, weight: 2 });
    }
  }

  // Zaten görülen yerler
  if (h.doneTemplates.has(rt.id)) {
    score *= 0.5;
    cautions.unshift("Bu rotayı daha önce gezdin");
  } else if (visitedStops.length) {
    const ratio = visitedStops.length / stops.length;
    if (ratio >= 0.5) score *= 0.65;
    else score -= 4 * visitedStops.length;
    cautions.unshift(
      `Zaten gördüğün yerler var: ${listNames(visitedStops)}${ratio < 1 ? ". Sana göre rotada yerlerine yenileri var" : ""}`,
    );
  }

  // Yalnızca "yenilik" puanı varsa (profil ve geçmiş boş) puan anlamlı değildir.
  const confident = possible > 10 || !!dm || wishStops.length > 0 || visitedStops.length > 0 || nearWish.length > 0;
  score = Math.max(0, Math.min(100, Math.round(score)));
  return {
    id: rt.id,
    score,
    label: labelFor(score),
    reasons: reasons
      .sort((a, b) => b.weight - a.weight)
      .map((r) => r.text.charAt(0).toLocaleUpperCase("tr") + r.text.slice(1))
      .slice(0, 4),
    cautions: cautions.slice(0, 3),
    visitedStops,
    wishStops,
    visitedCountry,
    confident,
  };
}

// ---------------------------------------------------------------------------------------------
// Rotayı uyarlama
// ---------------------------------------------------------------------------------------------

export interface PersonalizedPlan {
  plan: TripPlan;
  /** Orijinal rotaya göre yapılan değişiklikler (kullanıcıya gösterilir). */
  changes: string[];
  /** Uyarlamada eklenen duraklar. */
  added: Set<string>;
  /** Rotada kalan ama daha önce gidilmiş duraklar. */
  visited: Set<string>;
}

const TIME_ORDER: Record<PlanStop["time_of_day"], number> = { sabah: 0, öğle: 1, akşam: 2 };
const PACE_CAP = { rahat: 3, dengeli: 3, yoğun: 4 } as const;

export function personalizePlan(rt: ReadyTrip, profile: UserProfile, h: TravelHistory): PersonalizedPlan {
  const fit = READY_TRIP_FIT[rt.id];
  const w = interestWeights(profile, h);
  const scoreOf = (s: PlanStop | ExtraStop) => stopInterests(s).reduce((t, i) => t + (w[i] ?? 0), 0);
  const isVisited = (s: PlanStop) => h.visitedPins.some((p) => samePlace(p, s));
  const isWish = (s: PlanStop) => h.wishPins.some((p) => samePlace(p, s));
  const changes: string[] = [];
  const added = new Set<string>();
  const visited = new Set<string>();
  const removedVisited: string[] = [];
  const swapped: string[] = [];
  const trimmed: string[] = [];
  const cap = PACE_CAP[profile.pace ?? "dengeli"];

  // Ek durakları en yakın güne dağıt; görülmüşleri ve ilgi alanına uymayanları ele.
  const pool = new Map<number, ExtraStop[]>();
  for (const e of fit?.extras ?? []) {
    if (isVisited(e) || scoreOf(e) <= 0) continue;
    // Şehir dışında kalan (ör. günübirlik) yerleri yalnızca yakın bir güne ekle.
    let best = 0;
    let bestKm = Infinity;
    rt.plan.days.forEach((d, di) => {
      const km = Math.min(...d.stops.map((s) => haversineKm(s, e)));
      if (km < bestKm) {
        bestKm = km;
        best = di;
      }
    });
    if (bestKm > 25) continue;
    pool.set(best, [...(pool.get(best) ?? []), e]);
  }
  for (const list of pool.values()) list.sort((a, b) => scoreOf(b) - scoreOf(a));

  const days: PlanDay[] = [];
  rt.plan.days.forEach((d, di) => {
    let stops = [...d.stops];
    const extras = pool.get(di) ?? [];
    const take = () => {
      const e = extras.shift()!;
      added.add(e.name);
      const { interests: _i, ...stop } = e;
      return stop as PlanStop;
    };

    // 1) Daha önce gidilen yerleri çıkar (listende olsalar bile tekrar görmene gerek yok).
    const keep: PlanStop[] = [];
    for (const s of stops) {
      if (isVisited(s)) removedVisited.push(s.name);
      else keep.push(s);
    }
    stops = keep;

    // 2) Boşalan yerleri ilgi alanına uyan duraklarla doldur.
    const target = Math.min(cap, d.stops.length);
    while (stops.length < target && extras.length) stops.push(take());

    // 3) İlgi alanına hiç uymayan bir durağı, çok uyan bir ekle değiştir (günde en fazla bir).
    //    Günün ilk durağı genelde rotanın simgesi olduğu için korunur.
    if (profile.interests.length && extras.length) {
      const weakest = stops
        .filter((s) => !added.has(s.name) && !isWish(s) && s !== d.stops[0] && stopInterests(s).length > 0)
        .sort((a, b) => scoreOf(a) - scoreOf(b))[0];
      // Ne olduğu anlaşılamayan duraklar (ilgi alanı çıkarılamayan) değiştirilmez.
      if (weakest && scoreOf(weakest) === 0 && scoreOf(extras[0]) >= 1) {
        const e = take();
        swapped.push(`${weakest.name} → ${e.name}`);
        stops = stops.map((s) => (s === weakest ? e : s));
      }
    }

    // 4) Yoğun tempoda bir durak daha ekle.
    if (profile.pace === "yoğun" && stops.length < cap && extras.length) stops.push(take());

    // 5) Rahat tempoda günü kısalt: en az ilgi çekeni çıkar.
    if (profile.pace === "rahat" && stops.length > 2 && d.stops.length >= 3) {
      const maxStops = stops.length >= 4 ? 3 : stops.length;
      while (stops.length > maxStops) {
        const drop = [...stops].filter((s) => !isWish(s)).sort((a, b) => scoreOf(a) - scoreOf(b))[0];
        if (!drop) break;
        trimmed.push(drop.name);
        stops = stops.filter((s) => s !== drop);
      }
    }

    stops.sort((a, b) => TIME_ORDER[a.time_of_day] - TIME_ORDER[b.time_of_day]);
    if (stops.length) days.push({ ...d, day: days.length + 1, stops });
  });

  if (removedVisited.length) changes.push(`Daha önce gittiğin ${listNames(removedVisited, 3)} çıkarıldı`);
  if (swapped.length) changes.push(`İlgi alanlarına göre değiştirildi: ${swapped.join("; ")}`);
  const filled = [...added].filter((n) => !swapped.some((s) => s.endsWith(`→ ${n}`)));
  if (filled.length) changes.push(`Sana göre eklendi: ${listNames(filled, 3)}`);
  if (trimmed.length) changes.push(`Rahat tempo için ${listNames(trimmed, 3)} çıkarıldı`);
  if (days.length < rt.plan.days.length) changes.push(`Rota ${rt.plan.days.length} günden ${days.length} güne indi`);

  const tips = [...rt.plan.tips];
  if (fit?.tips) {
    if (profile.budget === 1 && fit.tips.budget1) tips.push(fit.tips.budget1);
    if (profile.budget === 3 && fit.tips.budget3) tips.push(fit.tips.budget3);
    if (profile.companions && fit.tips[profile.companions]) tips.push(fit.tips[profile.companions]!);
  }
  if (profile.pace === "rahat") tips.push("Öğleden sonraları bir kafede uzun mola ver; rota buna göre hafifletildi.");
  if (tips.length > rt.plan.tips.length) changes.push("Bütçene ve yol arkadaşına göre ipuçları eklendi");

  for (const s of days.flatMap((d) => d.stops)) if (isVisited(s)) visited.add(s.name);

  const focus = profile.interests.slice(0, 2).map((i) => interestLabel(i).toLocaleLowerCase("tr"));
  const summary = changes.length
    ? `${rt.plan.summary} Sana göre uyarlandı${focus.length ? `: ${joinTr(focus)} ağırlıklı` : ""}${profile.pace ? `, ${profile.pace} tempo` : ""}.`
    : rt.plan.summary;

  return { plan: { ...rt.plan, summary, days, tips }, changes, added, visited };
}

/**
 * Plandan daha önce gidilmiş yerleri çıkarır (B2). Yapay zeka planlayıcıdan dönen rotaya uygulanır:
 * istem "tekrar önerme" dese de model kaçırabilir; burada pinlerin konumu ve adıyla kesin olarak süzülür.
 * Durağı kalmayan günler atılır, günler yeniden numaralanır. Hiç durak kalmazsa plan olduğu gibi döner.
 */
export function removeVisitedStops(plan: TripPlan, h: TravelHistory): { plan: TripPlan; removed: string[] } {
  if (!h.visitedPins.length) return { plan, removed: [] };
  const removed: string[] = [];
  const days: PlanDay[] = [];
  for (const d of plan.days) {
    const stops = d.stops.filter((s) => {
      const seen = h.visitedPins.some((p) => samePlace(p, s));
      if (seen) removed.push(s.name);
      return !seen;
    });
    if (stops.length) days.push({ ...d, day: days.length + 1, stops });
  }
  if (!removed.length || !days.length) return { plan, removed: [] };
  return { plan: { ...plan, days }, removed };
}

// ---------------------------------------------------------------------------------------------
// Değiştirilebilir öneri arayüzü
// ---------------------------------------------------------------------------------------------

/**
 * Öneri sağlayıcı. Şu an kural tabanlı; ileride yapay zeka servisi aynı arayüzü uygulayabilir
 * (ör. `recommendationContext()` çıktısını PLAN_API_URL'e gönderip dönen puan ve rotayı kullanmak).
 */
export interface Recommender {
  rank(trips: ReadyTrip[], profile: UserProfile, history: TravelHistory): Recommendation[];
  personalize(trip: ReadyTrip, profile: UserProfile, history: TravelHistory): PersonalizedPlan;
}

export const ruleBasedRecommender: Recommender = {
  rank: (trips, profile, history) => trips.map((t) => scoreTrip(t, profile, history)).sort((a, b) => b.score - a.score),
  personalize: personalizePlan,
};

/** Yapay zeka planlayıcıya gönderilebilecek özet bağlam (kişisel veri içermez: ad, doğum yılı, e-posta yok). */
export function recommendationContext(profile: UserProfile, h: TravelHistory) {
  return {
    interests: profile.interests,
    inferredInterests: topInferred(h, 5),
    budget: profile.budget ?? null,
    pace: profile.pace ?? null,
    companions: profile.companions ?? null,
    seasons: profile.seasons ?? [],
    tripLength: profile.tripLength ?? null,
    preferNewCountries: profile.novelty === "new",
    homeCountry: profile.homeCountry ?? null,
    visitedCountries: [...h.visitedCountries],
    visitedPlaces: h.visitedPins.slice(0, 200).map((p) => ({ name: p.name, country: p.countryCode ?? null })),
    wishlist: h.wishPins.slice(0, 100).map((p) => ({ name: p.name, country: p.countryCode ?? null })),
  };
}
