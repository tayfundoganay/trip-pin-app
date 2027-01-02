import { isNative, nativeShare } from "./native";

/** Dosyayı cihaza indirir. Telefon uygulamasında indirme olmadığı için paylaşım menüsü açılır ("Dosyalara kaydet" oradadır). */
export function download(blob: Blob, name: string) {
  if (isNative()) {
    nativeShare({ files: [new File([blob], name, { type: blob.type })] }).catch((e: Error) => {
      if (e.name !== "AbortError") console.error("dosya paylaşımı", e);
    });
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Dosyaları paylaşım menüsüyle paylaşır; desteklenmiyorsa indirir, kullanıcı iptal ederse bir şey yapmaz. */
export async function shareFiles(files: File[], title: string) {
  if (navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files, title });
      return;
    } catch (e) {
      if ((e as Error)?.name === "AbortError" || isNative()) return;
    }
  }
  files.forEach((f, i) => setTimeout(() => download(f, f.name), i * 400));
}
