"use client";

// Yemek ve simge yapı fotoğrafları: İngilizce Wikipedia makalesinin ana görseli (Wikimedia Commons).
// PageImages API varsayılan olarak yalnızca serbest lisanslı görselleri döndürür. Bir turun bütün
// görselleri tek istekte sorulur ve tarayıcıda önceden yüklenir. Ana görseli uygun olmayan yerler için
// "File:..." biçiminde doğrudan bir Wikimedia Commons dosyası da verilebilir.

export interface WikiImage {
  src: string;
  /** Görselin alındığı makale (kaynak bağlantısı). */
  page: string;
}

const API = "https://en.wikipedia.org/w/api.php";
const THUMB_PX = 640;
const cache = new Map<string, Promise<WikiImage | null>>();

interface ApiResponse {
  query?: {
    normalized?: { from: string; to: string }[];
    redirects?: { from: string; to: string }[];
    pages?: Record<string, { title: string; thumbnail?: { source: string }; imageinfo?: { thumburl?: string }[] }>;
  };
}

const isFile = (t: string) => t.startsWith("File:");

async function fetchBatch(titles: string[]): Promise<Map<string, WikiImage | null>> {
  const out = new Map<string, WikiImage | null>(titles.map((t) => [t, null]));
  const files = titles.filter(isFile);
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "1",
    origin: "*",
    redirects: "1",
    titles: titles.join("|"),
  });
  // Makaleler için ana görsel, Commons dosyaları için doğrudan küçük boyutlu kopya istenir.
  const props: string[] = [];
  if (files.length < titles.length) {
    props.push("pageimages");
    params.set("piprop", "thumbnail");
    params.set("pithumbsize", String(THUMB_PX));
  }
  if (files.length) {
    props.push("imageinfo");
    params.set("iiprop", "url");
    params.set("iiurlwidth", String(THUMB_PX));
  }
  params.set("prop", props.join("|"));
  try {
    const res = await fetch(`${API}?${params}`);
    if (!res.ok) return out;
    const data = (await res.json()) as ApiResponse;
    const q = data.query ?? {};
    const norm = new Map((q.normalized ?? []).map((x) => [x.from, x.to]));
    const redir = new Map((q.redirects ?? []).map((x) => [x.from, x.to]));
    const byTitle = new Map(Object.values(q.pages ?? {}).map((p) => [p.title, p]));
    for (const t of titles) {
      const n = norm.get(t) ?? t;
      const final = redir.get(n) ?? n;
      const page = byTitle.get(final);
      const slug = encodeURIComponent(final.replace(/ /g, "_"));
      if (isFile(t)) {
        const src = page?.imageinfo?.[0]?.thumburl;
        if (src) out.set(t, { src, page: `https://commons.wikimedia.org/wiki/${slug}` });
      } else if (page?.thumbnail?.source) {
        out.set(t, { src: page.thumbnail.source, page: `https://en.wikipedia.org/wiki/${slug}` });
      }
    }
  } catch {
    // ağ hatası: görselsiz devam
  }
  return out;
}

/** Verilen makalelerin görsellerini toplu olarak ister ve tarayıcıda önceden yükler. */
export function preloadWikiImages(titles: string[]) {
  const missing = [...new Set(titles)].filter((t) => !cache.has(t));
  for (let i = 0; i < missing.length; i += 50) {
    const chunk = missing.slice(i, i + 50);
    const batch = fetchBatch(chunk);
    for (const t of chunk) {
      cache.set(
        t,
        batch.then((m) => {
          const img = m.get(t) ?? null;
          if (img && typeof window !== "undefined") new Image().src = img.src;
          return img;
        }),
      );
    }
  }
}

export function wikiImage(title: string): Promise<WikiImage | null> {
  if (!cache.has(title)) preloadWikiImages([title]);
  return cache.get(title)!;
}
