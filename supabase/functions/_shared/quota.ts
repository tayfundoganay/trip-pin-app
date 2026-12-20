// Günlük kota (A4): Edge Function'ların ortak yardımcısı.
// Sayaçlar 014_ai_usage.sql (kullanıcı başına) ve 015_rate_limits.sql (tüm kullanıcılar) tablolarındadır.
// Kullanıcı başına hak bitince 429, genel hak bitince 503 döndürülmesi beklenir.
// Yeni bir uç (ör. e-posta gönderen C4 fonksiyonu) kendi `kind` adıyla aynı yardımcıyı kullanır.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

export type QuotaResult =
  | { ok: true; used: number; remaining: number; refund: () => Promise<void> }
  | { ok: false; reason: "user"; limit: number }
  | { ok: false; reason: "global"; limit: number }
  | { ok: false; reason: "setup"; error: unknown };

/** Ortam değişkenindeki pozitif tam sayıyı okur; yoksa ya da geçersizse varsayılanı döner. */
export function envLimit(name: string, fallback: number): number {
  const n = Math.floor(Number(Deno.env.get(name)));
  return Number.isFinite(n) && n >= 1 ? n : fallback;
}

/**
 * Kullanıcının bugünkü hakkından, ardından tüm kullanıcıların ortak hakkından birer tane düşer.
 * İkincisi tutmazsa ilki geri verilir. İş başarısız olursa `refund()` ikisini de geri verir.
 * `globalLimit` verilmezse genel sınır uygulanmaz.
 */
export async function takeDailyQuota(
  admin: SupabaseClient,
  uid: string,
  kind: string,
  userLimit: number,
  globalLimit?: number,
): Promise<QuotaResult> {
  const { data: used, error } = await admin.rpc("ai_quota_take", { p_user: uid, p_kind: kind, p_limit: userLimit });
  if (error) return { ok: false, reason: "setup", error };
  if (typeof used !== "number" || used < 0) return { ok: false, reason: "user", limit: userLimit };
  const refundUser = async () => {
    await admin.rpc("ai_quota_refund", { p_user: uid, p_kind: kind });
  };

  if (globalLimit) {
    const { data: total, error: gError } = await admin.rpc("global_quota_take", { p_kind: kind, p_limit: globalLimit });
    if (gError) {
      await refundUser();
      return { ok: false, reason: "setup", error: gError };
    }
    if (typeof total !== "number" || total < 0) {
      await refundUser();
      return { ok: false, reason: "global", limit: globalLimit };
    }
    return {
      ok: true,
      used,
      remaining: Math.max(0, userLimit - used),
      refund: async () => {
        await refundUser();
        await admin.rpc("global_quota_refund", { p_kind: kind });
      },
    };
  }
  return { ok: true, used, remaining: Math.max(0, userLimit - used), refund: refundUser };
}
