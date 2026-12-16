import { supabase } from "./supabase";

/** Onay metni: kullanıcı bunu yazmadan silme düğmesi açılmaz, sunucu da aynısını ister. */
export const DELETE_CONFIRM_WORD = "SİL";

/**
 * Hesabı ve tüm verileri (tablolar, fotoğraflar, belgeler, giriş kaydı) kalıcı olarak siler.
 * İşi `delete-account` Edge Function yapar; service role anahtarı yalnızca sunucudadır.
 * Başarılıysa null, değilse kullanıcıya gösterilecek hata metnini döner.
 */
export async function deleteAccount(): Promise<string | null> {
  if (!supabase) return "Hesap sistemi ayarlı değil.";
  const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>("delete-account", {
    body: { confirm: DELETE_CONFIRM_WORD },
  });
  if (error) {
    let message = error.message;
    try {
      const body = await (error as { context?: Response }).context?.json();
      if (body?.error) message = body.error;
    } catch {
      // gövde okunamadıysa genel mesajı kullan
    }
    return `Hesap silinemedi: ${message}`;
  }
  return data?.ok ? null : `Hesap silinemedi: ${data?.error ?? "bilinmeyen hata"}`;
}
