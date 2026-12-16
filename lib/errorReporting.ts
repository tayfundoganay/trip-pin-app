// Hata izleme (D4): tarayıcıda yakalanan hatalar Supabase "client_errors" tablosuna yazılır.
// Kişisel veri gönderilmez: kullanıcı kimliği, e-posta, konum ya da adres çubuğundaki sorgu eklenmez;
// mesaj ve yığın izindeki e-posta, anahtar, uzun kimlik ve koordinat benzeri değerler maskelenir.

import { supabase } from "./supabase";

export type ErrorSource = "error" | "unhandledrejection" | "react";

export interface ErrorReport {
  source: ErrorSource;
  message: string;
  stack: string | null;
  path: string;
  app_version: string | null;
}

const MAX_MESSAGE = 500;
const MAX_STACK = 4000;
/** Bir sayfa açılışında gönderilecek en fazla rapor (hata döngüsünde tabloyu doldurmasın). */
const MAX_REPORTS = 10;

/** Metindeki kişisel ya da gizli olabilecek değerleri maskeler. */
export function scrub(text: string): string {
  return (
    text
      // E-posta adresleri
      .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[e-posta]")
      // JWT ve Supabase anahtarları
      .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[anahtar]")
      .replace(/\bsb_(publishable|secret)_[\w-]+/g, "[anahtar]")
      // Adreslerdeki sorgu ve parça (?token=…, #access_token=…)
      .replace(/(https?:\/\/[^\s?#)'"]*)[?#][^\s)'"]*/g, "$1")
      // UUID (kullanıcı, seyahat, pin kimlikleri)
      .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "[id]")
      // Koordinat benzeri ondalık sayılar (41.00823)
      .replace(/-?\b\d{1,3}\.\d{4,}\b/g, "[sayı]")
      // Uzun rakam dizileri (telefon, kart vb.)
      .replace(/\b\d{9,}\b/g, "[sayı]")
  );
}

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Herhangi bir hata değerinden gönderilecek raporu oluşturur. */
export function buildReport(err: unknown, source: ErrorSource, path: string, appVersion?: string | null, extraStack?: string): ErrorReport {
  let message: string;
  let stack: string | undefined;
  if (err instanceof Error) {
    message = `${err.name}: ${err.message}`;
    stack = err.stack;
  } else if (typeof err === "string") {
    message = err;
  } else {
    try {
      message = JSON.stringify(err) ?? String(err);
    } catch {
      message = String(err);
    }
  }
  if (extraStack) stack = `${stack ?? ""}\n--- bileşen ---${extraStack}`;
  return {
    source,
    message: cut(scrub(message || "Bilinmeyen hata"), MAX_MESSAGE),
    stack: stack ? cut(scrub(stack), MAX_STACK) : null,
    // Yalnızca yol: sorgu ve parça (paylaşım kodu, oturum anahtarı) gönderilmez.
    path: cut(scrub(path.split(/[?#]/)[0] || "/"), 200),
    app_version: appVersion ? cut(appVersion, 64) : null,
  };
}

/** Tarayıcı eklentileri ve ağ kesintisi gibi uygulamaya ait olmayan gürültü. */
export function isNoise(r: ErrorReport) {
  return (
    /ResizeObserver loop/i.test(r.message) ||
    /^Script error\.?$/i.test(r.message) ||
    /(chrome|moz|safari(-web)?)-extension:\/\//i.test(r.stack ?? "")
  );
}

let sent = 0;
const seen = new Set<string>();

/** Hatayı kaydeder. Supabase yoksa yalnızca konsola yazar; kayıt başarısız olursa sessizce vazgeçer. */
export function reportError(err: unknown, source: ErrorSource, componentStack?: string) {
  if (typeof window === "undefined") return;
  const r = buildReport(err, source, window.location.pathname, process.env.NEXT_PUBLIC_APP_VERSION?.slice(0, 7), componentStack);
  if (isNoise(r)) return;
  const key = `${r.source}|${r.message}`;
  if (seen.has(key) || sent >= MAX_REPORTS) return;
  seen.add(key);
  sent++;
  if (!supabase || process.env.NODE_ENV !== "production") return;
  try {
    void supabase
      .from("client_errors")
      .insert(r)
      .then(
        () => {},
        () => {},
      );
  } catch {
    // Raporlama asla yeni bir hataya yol açmasın.
  }
}

let installed = false;

/** window "error" ve "unhandledrejection" olaylarını dinler. Temizleme fonksiyonu döner. */
export function installGlobalErrorHandlers() {
  if (typeof window === "undefined" || installed) return () => {};
  installed = true;
  const onError = (e: ErrorEvent) => reportError(e.error ?? e.message, "error");
  const onRejection = (e: PromiseRejectionEvent) => reportError(e.reason, "unhandledrejection");
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    installed = false;
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
