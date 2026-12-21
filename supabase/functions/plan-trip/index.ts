// Yapay zeka rota planlayıcı (B1): kullanıcının isteği ve profilinden Claude ile gün gün TripPlan üretir.
// Claude API anahtarı yalnızca burada, Supabase secret'ından (ANTHROPIC_API_KEY) okunur.
//
// Akış:
//   1. Giriş zorunlu: kimlik oturum anahtarından doğrulanır.
//   2. Günlük kota (A4): kullanıcının o günkü hakkından ve tüm kullanıcıların ortak günlük hakkından
//      birer tane düşülür (_shared/quota.ts, 014_ai_usage.sql ve 015_rate_limits.sql).
//   3. Claude, PLAN_SCHEMA'ya uyan JSON döndürür; validatePlan() değerleri ayrıca denetler.
//   4. Bir hata olursa düşülen hak geri verilir.
//
// Ayarlar (Supabase secrets, isteğe bağlı olanların varsayılanı parantezde):
//   ANTHROPIC_API_KEY (zorunlu), PLAN_DAILY_LIMIT (5), PLAN_GLOBAL_DAILY_LIMIT (200),
//   PLAN_MODEL (claude-opus-5-5), PLAN_EFFORT (low)
import Anthropic from "npm:@anthropic-ai/sdk@1.22.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import { envLimit, takeDailyQuota } from "../_shared/quota.ts";
import { buildUserPrompt, parseInput, PLAN_SCHEMA, SYSTEM_PROMPT, validatePlan } from "./plan.ts";

const KIND = "plan-trip";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

type Effort = "low" | "medium" | "high";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Yalnızca POST" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!url || !serviceKey || !apiKey) return json({ error: "Rota servisi henüz ayarlanmadı." }, 500);
  const dailyLimit = envLimit("PLAN_DAILY_LIMIT", 5);
  const globalLimit = envLimit("PLAN_GLOBAL_DAILY_LIMIT", 200);
  const model = Deno.env.get("PLAN_MODEL") || "claude-opus-5-5";
  const effortEnv = Deno.env.get("PLAN_EFFORT");
  const effort: Effort = effortEnv === "medium" || effortEnv === "high" ? effortEnv : "low";

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Rota oluşturmak için giriş yapmalısın." }, 401);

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
  const input = parseInput(body);
  if (typeof input === "string") return json({ error: input }, 400);

  const quota = await takeDailyQuota(admin, uid, KIND, dailyLimit, globalLimit);
  if (!quota.ok) {
    if (quota.reason === "user") {
      return json({ error: `Bugünkü ${dailyLimit} rota hakkını kullandın. Yarın tekrar deneyebilirsin.` }, 429);
    }
    if (quota.reason === "global") {
      return json({ error: "Rota servisi bugünlük çok yoğun. Yarın tekrar deneyebilirsin." }, 503);
    }
    console.error("plan-trip kota", quota.error);
    return json({ error: "Rota servisi henüz ayarlanmadı (kota tablosu yok)." }, 500);
  }
  const { refund } = quota;

  try {
    const client = new Anthropic({ apiKey });
    const response = await client.beta.messages.create({
      model,
      max_tokens: 16000,
      // Reddedilen isteği sunucu tarafında uygun bir modelle yeniden dener.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort, format: { type: "json_schema", schema: PLAN_SCHEMA } },
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserPrompt(input) }],
    });

    if (response.stop_reason === "refusal") {
      await refund();
      return json({ error: "Bu istek için rota hazırlanamadı. Hedefi ya da notları değiştirip tekrar dene." }, 422);
    }
    if (response.stop_reason === "max_tokens") throw new Error("Yanıt yarıda kesildi");
    const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const plan = validatePlan(JSON.parse(text), input.days, input.profile.visitedPlaces);
    if (typeof plan === "string") throw new Error(plan);

    return json({ plan, remaining: quota.remaining });
  } catch (e) {
    await refund();
    console.error("plan-trip", uid, e);
    if (e instanceof Anthropic.RateLimitError) {
      return json({ error: "Rota servisi şu an çok yoğun. Birkaç dakika sonra tekrar dene." }, 503);
    }
    if (e instanceof Anthropic.AuthenticationError) {
      return json({ error: "Rota servisi ayarında bir sorun var (API anahtarı)." }, 500);
    }
    return json({ error: "Rota oluşturulamadı. Biraz sonra tekrar dene." }, 502);
  }
});
