// Gerçek yol çizgisi (E1): araba ve yürüyüş bacakları için OpenRouteService'ten gerçek güzergâh,
// mesafe ve süre alır. API anahtarı yalnızca burada, Supabase secret'ından (ORS_API_KEY) okunur.
//
// Akış:
//   1. Giriş zorunlu: kimlik oturum anahtarından doğrulanır.
//   2. Günlük kota (A4, _shared/quota.ts): istek başına kullanıcının ve tüm kullanıcıların hakkından birer tane düşer.
//      İstemci her bacağın sonucunu cihazda sakladığı için aynı bacak bir daha sorulmaz.
//   3. Arka arkaya gelen aynı profildeki bacaklar tek çağrıda istenir; çağrı başarısız olursa bacaklar tek tek denenir.
//   4. Hiçbir bacak alınamazsa düşülen hak geri verilir.
//
// Ayarlar (Supabase secrets, isteğe bağlı olanların varsayılanı parantezde):
//   ORS_API_KEY (zorunlu, https://account.heigit.org/signup ücretsiz hesap), ROUTE_DAILY_LIMIT (60), ROUTE_GLOBAL_DAILY_LIMIT (150),
//   ORS_API_URL (https://api.heigit.org/openrouteservice/v2/directions)
//   OpenRouteService'in ücretsiz planı günde yaklaşık 2.000 rota isteğine izin verir; istek başına en fazla
//   MAX_CALLS çağrı yapıldığı için genel sınır bunun altında tutulur.
import { createClient } from "npm:@supabase/supabase-js@2";
import { envLimit, takeDailyQuota } from "../_shared/quota.ts";
import { decodePolyline, groupRuns, MAX_CALLS, parseInput, splitRoute, type LegRoute, type RoadLegInput } from "./road.ts";

const KIND = "road-route";
// Eski adres (api.openrouteservice.org) Kasım 2026'da kapandı; servis HeiGIT altında sürüyor. ORS_API_URL ile değiştirilebilir.
const ORS_DEFAULT = "https://api.heigit.org/openrouteservice/v2/directions";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

type OrsRoute = { geometry?: string; way_points?: number[]; segments?: { distance: number; duration: number }[] };

/** Duraklar arasında tek bir rota ister; bulunamazsa null. Kota ya da anahtar hatasında fırlatır. */
async function orsRoute(base: string, apiKey: string, legs: RoadLegInput[]): Promise<LegRoute[] | null> {
  const coordinates = [legs[0].from, ...legs.map((l) => l.to)];
  const res = await fetch(`${base}/${legs[0].profile}`, {
    method: "POST",
    headers: { Authorization: apiKey, "Content-Type": "application/json", Accept: "application/json" },
    // Bacak başına mesafe ve süre `segments` içinde gelir; ORS bunu yalnızca adım listesiyle (instructions) döndürür.
    body: JSON.stringify({ coordinates, radiuses: coordinates.map(() => 5000), units: "m" }),
  });
  if (res.status === 401 || res.status === 403) throw new Error("ORS anahtarı geçersiz");
  if (res.status === 429) throw new Error("ORS kotası doldu");
  if (!res.ok) return null; // ör. denizle ayrılan noktalar: yol yok
  const body = (await res.json()) as { routes?: OrsRoute[] };
  const r = body.routes?.[0];
  if (!r?.geometry || !r.way_points || !r.segments) return null;
  return splitRoute(decodePolyline(r.geometry), r.way_points, r.segments);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Yalnızca POST" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const apiKey = Deno.env.get("ORS_API_KEY");
  if (!url || !serviceKey || !apiKey) return json({ error: "Yol servisi henüz ayarlanmadı." }, 500);
  const dailyLimit = envLimit("ROUTE_DAILY_LIMIT", 60);
  const globalLimit = envLimit("ROUTE_GLOBAL_DAILY_LIMIT", 150);
  const base = (Deno.env.get("ORS_API_URL") || ORS_DEFAULT).replace(/\/+$/, "");

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Gerçek yolu görmek için giriş yapmalısın." }, 401);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  const uid = userData?.user?.id;
  if (userError || !uid) return json({ error: "Oturumun geçersiz. Çıkış yapıp tekrar giriş yap." }, 401);

  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    // parseInput boş gövdeyi reddeder
  }
  const legs = parseInput(body);
  if (typeof legs === "string") return json({ error: legs }, 400);

  const quota = await takeDailyQuota(admin, uid, KIND, dailyLimit, globalLimit);
  if (!quota.ok) {
    if (quota.reason === "user") return json({ error: "Bugünkü yol hakkın doldu. Yarın tekrar denenecek." }, 429);
    if (quota.reason === "global") return json({ error: "Yol servisi bugünlük çok yoğun." }, 503);
    console.error("road-route kota", quota.error);
    return json({ error: "Yol servisi henüz ayarlanmadı (kota tablosu yok)." }, 500);
  }

  // Sonuç: bacak indeksi → rota; yol bulunamayan bacaklar `none` listesinde.
  const routes: Record<number, LegRoute> = {};
  const none: number[] = [];
  let calls = 0;
  try {
    for (const run of groupRuns(legs)) {
      if (calls >= MAX_CALLS) break;
      calls++;
      const got = await orsRoute(base, apiKey, run.map((i) => legs[i]));
      if (got) {
        run.forEach((i, k) => (routes[i] = got[k]));
        continue;
      }
      // Grup tutmadıysa (ör. araya deniz giren tek bir bacak) bacakları tek tek dene.
      for (const i of run) {
        if (run.length === 1 || calls >= MAX_CALLS) {
          if (run.length === 1) none.push(i);
          continue;
        }
        calls++;
        const one = await orsRoute(base, apiKey, [legs[i]]);
        if (one) routes[i] = one[0];
        else none.push(i);
      }
    }
  } catch (e) {
    console.error("road-route", uid, e);
    if (!Object.keys(routes).length) {
      await quota.refund();
      return json({ error: "Yol servisi şu an yanıt vermiyor." }, 503);
    }
  }
  if (!Object.keys(routes).length && !none.length) await quota.refund();
  return json({ routes, none });
});
