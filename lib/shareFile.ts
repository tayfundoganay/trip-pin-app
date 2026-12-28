/** Dosyayı cihaza indirir. */
export function download(blob: Blob, name: string) {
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
      if ((e as Error)?.name === "AbortError") return;
    }
  }
  files.forEach((f, i) => setTimeout(() => download(f, f.name), i * 400));
}
