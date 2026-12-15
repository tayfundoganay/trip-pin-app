import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Hesaplar ve kullanıcıya özel veriler Supabase'de tutulur (Auth + Postgres).
// Adres ve anahtar ayarlı değilse uygulama eskisi gibi yalnızca bu tarayıcıda (localStorage) çalışır.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_KEY ?? "";

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;

/** E-posta doğrulama ve şifre sıfırlama bağlantılarının döneceği adres. */
export function appUrl() {
  if (typeof window === "undefined") return "";
  return `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`;
}
