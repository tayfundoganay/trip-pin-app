import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isNative } from "./native";

// Hesaplar ve kullanıcıya özel veriler Supabase'de tutulur (Auth + Postgres).
// Adres ve anahtar ayarlı değilse uygulama eskisi gibi yalnızca bu tarayıcıda (localStorage) çalışır.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_KEY ?? "";

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;

/**
 * Davet, paylaşım ve e-posta bağlantılarının adresi. Telefon uygulamasının kendi adresi (localhost) başka cihazda
 * açılamayacağı için orada web sitesinin adresi kullanılır.
 */
export function appUrl() {
  if (typeof window === "undefined") return "";
  if (isNative()) return process.env.NEXT_PUBLIC_SITE_URL || "https://tayfundoganay.github.io/trip-pin-app/";
  return `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`;
}
