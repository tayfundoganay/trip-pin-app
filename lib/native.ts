// Android ve iOS uygulaması (Capacitor): web ile aynı kod çalışır, telefona özgü farklar burada toplanır.
// Eklentiler yalnızca uygulamada, ihtiyaç anında yüklenir; web paketini büyütmez.
import { Capacitor } from "@capacitor/core";

export const isNative = () => Capacitor.isNativePlatform();

/** Eklentinin iptal hatası, tarayıcıdaki gibi AbortError olarak iletilir (çağıran taraf iptali hata saymaz). */
export function asShareError(e: unknown): Error {
  const message = e instanceof Error ? e.message : String(e);
  return /cancel/i.test(message) ? new DOMException(message, "AbortError") : new Error(message);
}

function base64Of(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Dosya adı telefonun dosya sisteminde güvenli olsun ("/" klasör sayılmasın). */
export const safeFileName = (name: string) => name.replace(/[\\/:*?"<>|]/g, "-").trim() || "trip-pin";

/** Telefonun paylaşım menüsü. Dosyalar önce uygulamanın geçici klasörüne yazılır. */
export async function nativeShare(data: ShareData) {
  const [{ Share }, { Filesystem, Directory }] = await Promise.all([import("@capacitor/share"), import("@capacitor/filesystem")]);
  const files: string[] = [];
  for (const f of data.files ?? []) {
    const { uri } = await Filesystem.writeFile({
      path: `paylasim/${safeFileName(f.name)}`,
      data: await base64Of(f),
      directory: Directory.Cache,
      recursive: true,
    });
    files.push(uri);
  }
  try {
    await Share.share({ title: data.title, text: data.text, url: data.url, ...(files.length ? { files } : {}) });
  } catch (e) {
    throw asShareError(e);
  }
}

/**
 * Uygulama açılışında bir kez çalışır: Android WebView'de olmayan navigator.share yerine telefonun paylaşım
 * menüsünü koyar (uygulamadaki bütün "Paylaş" düğmeleri bunu kullanır) ve Android geri tuşunu bağlar.
 */
export function setupNative(): () => void {
  if (!isNative()) return () => {};
  Object.defineProperty(navigator, "share", { configurable: true, value: nativeShare });
  Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });

  let cancelled = false;
  let remove: (() => void) | undefined;
  void import("@capacitor/app").then(async ({ App }) => {
    const handle = await App.addListener("backButton", ({ canGoBack }) => {
      if (canGoBack) window.history.back();
      else void App.minimizeApp();
    });
    if (cancelled) void handle.remove();
    else remove = () => void handle.remove();
  });
  return () => {
    cancelled = true;
    remove?.();
  };
}
