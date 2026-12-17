// "Hesabımı sil" (KVKK): oturum açmış kullanıcının tüm verilerini kalıcı olarak siler.
// Service role anahtarı yalnızca burada, Supabase'in sunucu tarafındaki ortam değişkeninden okunur.
//
// Sıra:
//   1. Storage: trip-photos ve trip-docs içinde "<kullanıcı id>/" altındaki tüm dosyalar
//   2. Tablolar: kullanıcının satırları (yabancı anahtarlar zaten "on delete cascade", burada açıkça da siliyoruz)
//   3. auth.users kaydı
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const BUCKETS = ["trip-photos", "trip-docs"];

// Kullanıcıya bağlı satırları olan tablolar ve kullanıcıyı gösteren sütunlar.
const TABLES: [string, string][] = [
  ["trip_poll_votes", "user_id"],
  ["trip_poll_votes", "owner_id"],
  ["trip_members", "member_id"],
  ["trip_members", "owner_id"],
  ["trip_shares", "owner_id"],
  ["activities", "user_id"],
  ["friendships", "requester"],
  ["friendships", "addressee"],
  ["quiz_sessions", "user_id"],
  ["ai_usage", "user_id"],
  ["quiz_scores", "user_id"],
  ["plans", "user_id"],
  ["pins", "user_id"],
  ["trips", "user_id"],
  ["public_profiles", "user_id"],
];

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

/** Bir klasörün altındaki tüm dosya yollarını (alt klasörler dahil) toplar. */
async function listAll(admin: SupabaseClient, bucket: string, prefix: string): Promise<string[]> {
  const out: string[] = [];
  const limit = 1000;
  for (let offset = 0; ; offset += limit) {
    const { data, error } = await admin.storage.from(bucket).list(prefix, { limit, offset });
    if (error) throw new Error(`${bucket} listelenemedi: ${error.message}`);
    if (!data?.length) break;
    for (const item of data) {
      const path = `${prefix}/${item.name}`;
      // Klasörlerin id'si yoktur.
      if (item.id === null) out.push(...(await listAll(admin, bucket, path)));
      else out.push(path);
    }
    if (data.length < limit) break;
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Yalnızca POST" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Sunucu ayarı eksik" }, 500);

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Giriş gerekli" }, 401);

  let body: { confirm?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    // gövde yoksa aşağıdaki kontrol reddeder
  }
  if (body.confirm !== "SİL") return json({ error: "Onay eksik" }, 400);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // Kimliği istemciden gelen id'ye değil, oturum anahtarına göre belirle.
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  const uid = userData?.user?.id;
  if (userError || !uid) return json({ error: "Oturum geçersiz" }, 401);

  try {
    for (const bucket of BUCKETS) {
      const paths = await listAll(admin, bucket, uid);
      for (let i = 0; i < paths.length; i += 500) {
        const { error } = await admin.storage.from(bucket).remove(paths.slice(i, i + 500));
        if (error) throw new Error(`${bucket} silinemedi: ${error.message}`);
      }
    }

    for (const [table, column] of TABLES) {
      const { error } = await admin.from(table).delete().eq(column, uid);
      // Tablo henüz oluşturulmamışsa (eski şema) atla; diğer hatalarda dur.
      if (error && error.code !== "42P01" && error.code !== "PGRST205") {
        throw new Error(`${table} silinemedi: ${error.message}`);
      }
    }

    const { error: authError } = await admin.auth.admin.deleteUser(uid);
    if (authError) throw new Error(`Hesap silinemedi: ${authError.message}`);
  } catch (e) {
    console.error("delete-account", uid, e);
    return json({ error: e instanceof Error ? e.message : "Bilinmeyen hata" }, 500);
  }

  return json({ ok: true });
});
