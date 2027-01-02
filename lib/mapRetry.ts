import type { ErrorEvent, Map as MLMap } from "maplibre-gl";

/** n. denemeden önce beklenen süre: 2, 4, 8, 16 sn, sonra 30 sn'de bir. */
export const retryDelay = (n: number) => Math.min(30_000, 2000 * 2 ** n);

/** Aynı karo en çok bu kadar yeniden istenir (sunucuda gerçekten olmayan karo sürekli sorulmasın). */
const TILE_TRIES = 3;

interface TileError {
  sourceId?: string;
  tile?: { tileID: { canonical: { x: number; y: number; z: number } } };
}

/**
 * Harita sunucusu yanıt vermezse haritayı kendiliğinden yeniden yükler. Stil ya da kaynak tanımı gelmediyse
 * stil baştan istenir (internet geri gelince beklemeden); tek tek gelmeyen karolar yalnızca kendileri yenilenir.
 * `onFailed`: harita şu an yüklenemiyor mu. Dönen işlev zamanlayıcıları ve dinleyicileri kaldırır.
 */
export function retryMapLoads(map: MLMap, styleUrl: () => string, onFailed: (failed: boolean) => void) {
  let tries = 0;
  let styleTimer = 0;
  const tileTries = new Map<string, number>();
  const tileTimers = new Set<number>();

  const reloadStyle = () => {
    window.clearTimeout(styleTimer);
    styleTimer = 0;
    map.setStyle(styleUrl(), { diff: false });
  };

  const onError = (e: ErrorEvent & TileError) => {
    const url = (e.error as { url?: string } | undefined)?.url;
    if (!url) return; // ağ hatası değil
    if (e.tile && e.sourceId) {
      const { sourceId } = e;
      const { x, y, z } = e.tile.tileID.canonical;
      const key = `${sourceId}/${z}/${x}/${y}`;
      const n = tileTries.get(key) ?? 0;
      if (n >= TILE_TRIES) return;
      tileTries.set(key, n + 1);
      const t = window.setTimeout(() => {
        tileTimers.delete(t);
        if (map.getSource(sourceId)) map.refreshTiles(sourceId, [{ x, y, z }]);
      }, retryDelay(n));
      tileTimers.add(t);
      return;
    }
    // Yazı tipi ve simge dosyaları haritayı boş bırakmaz; yalnızca stil ve kaynak tanımı için baştan yüklenir.
    if ((url !== styleUrl() && !e.sourceId) || styleTimer) return;
    onFailed(true);
    styleTimer = window.setTimeout(reloadStyle, retryDelay(tries++));
  };
  // Altlık haritanın tüm kaynakları tanımını alınca yükleme başarılı sayılır; biri eksikse bekleme süresi sıfırlanmaz.
  const ready = new Set<string>();
  const onLoading = () => ready.clear();
  const onSource = (e: { sourceId?: string; sourceDataType?: string }) => {
    if (e.sourceDataType !== "metadata" || !e.sourceId || styleTimer) return;
    ready.add(e.sourceId);
    const sources = Object.entries(map.getStyle()?.sources ?? {});
    // Kendi eklediğimiz GeoJSON katmanları sunucudan gelmez.
    if (!sources.every(([id, src]) => src.type === "geojson" || ready.has(id))) return;
    tries = 0;
    onFailed(false);
  };
  const onOnline = () => {
    if (styleTimer) reloadStyle();
  };

  map.on("error", onError);
  map.on("styledataloading", onLoading);
  map.on("sourcedata", onSource);
  window.addEventListener("online", onOnline);
  return () => {
    window.clearTimeout(styleTimer);
    tileTimers.forEach((t) => window.clearTimeout(t));
    window.removeEventListener("online", onOnline);
  };
}
