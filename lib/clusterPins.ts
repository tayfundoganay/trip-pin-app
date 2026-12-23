import type { Pin } from "./types";

/** Haritada üst üste binen pinler; tek pin de bir gruptur. */
export interface PinCluster {
  pins: Pin[];
  lat: number;
  lng: number;
}

/** Bu yakınlıktan sonra gruplama yapılmaz: pinler tek tek görünür. */
export const CLUSTER_MAX_ZOOM = 15;
/** Birbirine bu kadar yakın (piksel) pinler birleşir; işaretçi 30 piksel genişliğinde. */
const RADIUS = 34;

/** Web Mercator: verilen yakınlıkta dünya pikseli. */
function project(p: { lat: number; lng: number }, zoom: number) {
  const size = 512 * 2 ** zoom;
  const s = Math.sin((Math.max(-85, Math.min(85, p.lat)) * Math.PI) / 180);
  return { x: ((p.lng + 180) / 360) * size, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size };
}

/** Pinleri ekrandaki yakınlıklarına göre gruplar. `alone` içindeki pin (seçili olan) hiçbir gruba girmez. */
export function clusterPins(pins: Pin[], zoom: number, alone?: string | null): PinCluster[] {
  const single = (p: Pin): PinCluster => ({ pins: [p], lat: p.lat, lng: p.lng });
  if (zoom >= CLUSTER_MAX_ZOOM) return pins.map(single);
  const groups: { x: number; y: number; c: PinCluster }[] = [];
  const out: PinCluster[] = [];
  for (const p of pins) {
    if (p.id === alone) {
      out.push(single(p));
      continue;
    }
    const { x, y } = project(p, zoom);
    const near = groups.find((g) => Math.hypot(g.x - x, g.y - y) <= RADIUS);
    if (near) near.c.pins.push(p);
    else {
      const c = single(p);
      groups.push({ x, y, c });
      out.push(c);
    }
  }
  for (const c of out) {
    c.lat = c.pins.reduce((s, p) => s + p.lat, 0) / c.pins.length;
    c.lng = c.pins.reduce((s, p) => s + p.lng, 0) / c.pins.length;
  }
  return out;
}
