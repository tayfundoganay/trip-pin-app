"use client";

// Yemek ve simge yapı fotoğrafları: İngilizce Wikipedia makalesinin ana görseli (Wikimedia Commons).
// PageImages API varsayılan olarak yalnızca serbest lisanslı görselleri döndürür. Bir turun bütün
// görselleri tek istekte sorulur ve tarayıcıda önceden yüklenir.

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
    pages?: Record<string, { title: string; thumbnail?: { source: string } }>;
  };
}

async function fetchBatch(titles: string[]): Promise<Map<string, WikiImage | null>> {
  const out = new Map<string, WikiImage | null>(titles.map((t) => [t, null]));
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "1",
    origin: "*",
    prop: "pageimages",
    piprop: "thumbnail",
    pithumbsize: String(THUMB_PX),
    redirects: "1",
    titles: titles.join("|"),
  });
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
      if (page?.thumbnail?.source) {
        out.set(t, { src: page.thumbnail.source, page: `https://en.wikipedia.org/wiki/${encodeURIComponent(final.replace(/ /g, "_"))}` });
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
