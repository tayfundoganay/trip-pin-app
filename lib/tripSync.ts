import type { SupabaseClient } from "@supabase/supabase-js";
import { merge3, same } from "./merge";

/**
 * Seyahat satırını, sunucudaki güncel sürümle birleştirerek yazar.
 * Seyahat tek bir JSON olarak saklandığı için doğrudan yazmak, aynı anda düzenleyen ortağın
 * değişikliklerini silerdi. Önce satır okunur, üç yönlü birleştirilir, sonra yalnızca satır
 * o arada değişmediyse (updated_at aynıysa) yazılır; değiştiyse baştan denenir.
 *
 * Dönen değer sunucuya yazılan (ya da zaten orada olan) sürümdür; diğer kişinin değişikliklerini de içerir.
 * Satır yoksa: `create` açıksa eklenir (sahibinin yeni seyahati), değilse null döner (seyahat silinmiş).
 */
export async function saveTripMerged<T extends { id: string }>(
  db: SupabaseClient,
  owner: string,
  base: T | undefined,
  local: T,
  create: boolean,
): Promise<T | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: row, error } = await db
      .from("trips")
      .select("data, updated_at")
      .eq("user_id", owner)
      .eq("id", local.id)
      .maybeSingle();
    if (error) throw error;
    const now = new Date().toISOString();
    if (!row) {
      if (!create) return null;
      const { error: err } = await db
        .from("trips")
        .upsert({ user_id: owner, id: local.id, data: local, updated_at: now }, { onConflict: "user_id,id" });
      if (err) throw err;
      return local;
    }
    const remote = { ...(row.data as T), id: local.id };
    const merged = base ? merge3(base, local, remote) : local;
    if (same(merged, remote)) return remote;
    const { data: upd, error: err } = await db
      .from("trips")
      .update({ data: merged, updated_at: now })
      .eq("user_id", owner)
      .eq("id", local.id)
      .eq("updated_at", row.updated_at as string)
      .select("id");
    if (err) throw err;
    if (upd?.length) return merged;
    // Bu arada başka biri yazdı: tekrar oku ve birleştir.
  }
  throw new Error("trip-save-conflict");
}
