"use client";

import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MLMap } from "maplibre-gl";
import type { Feature, FeatureCollection } from "geojson";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DARK_STYLE_URL, localizeLabels, STYLE_URL } from "../MapView";
import { formatKm, MODE_ICONS } from "@/lib/route";
import { buildAnimPlan, pointOnLeg, recordingMime, stateAt, type AnimPlan, type Vehicle } from "@/lib/routeAnimation";
import type { Pin, Trip } from "@/lib/types";

interface Props {
  trip: Trip;
  /** Rota sırasındaki duraklar (en az iki). */
  pins: Pin[];
  /** Başlıkta görünen tarih aralığı. */
  dateText?: string;
  onClose: () => void;
}

type Phase = "loading" | "idle" | "playing" | "recording" | "done";

const ACCENT = "#e4572e";
const ATTRIBUTION = "© OpenFreeMap © OpenStreetMap";
const EMOJI_FONT = "'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";
const SRC = { full: "anim-full", done: "anim-done", stops: "anim-stops", veh: "anim-veh" };

/** Emojiyi haritaya simge olarak ekle. mirror: yatay çevir (araçlar sola bakar, sağa giderken çevrilir). */
function addEmoji(map: MLMap, id: string, emoji: string, mirror = false) {
  const size = 96;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `68px ${EMOJI_FONT}`;
  if (mirror) {
    ctx.translate(size, 0);
    ctx.scale(-1, 1);
  }
  ctx.fillText(emoji, size / 2, size / 2 + 4);
  const img = ctx.getImageData(0, 0, size, size);
  if (map.hasImage(id)) map.removeImage(id);
  map.addImage(id, { width: size, height: size, data: new Uint8Array(img.data.buffer) }, { pixelRatio: 2 });
}

const lineFeature = (coords: [number, number][]): Feature => ({
  type: "Feature",
  properties: {},
  geometry: { type: "LineString", coordinates: coords },
});

const fc = (features: Feature[]): FeatureCollection => ({ type: "FeatureCollection", features });

/** Haritadaki etiketler için stilin kendi yazı tipi (glyph'ler yalnızca bu yazı tipleri için var). */
function styleFont(map: MLMap): string[] {
  for (const l of map.getStyle().layers ?? []) {
    if (l.type !== "symbol") continue;
    const f = (l.layout as Record<string, unknown> | undefined)?.["text-font"];
    if (Array.isArray(f) && f.every((x) => typeof x === "string")) return f as string[];
  }
  return ["Noto Sans Regular"];
}

function setupLayers(map: MLMap, plan: AnimPlan) {
  for (const m of ["car", "bus", "train", "transit", "walk"] as Vehicle[]) {
    addEmoji(map, `veh-${m}-l`, MODE_ICONS[m]);
    addEmoji(map, `veh-${m}-r`, MODE_ICONS[m], true);
  }
  addEmoji(map, "veh-flight", MODE_ICONS.flight);
  const font = styleFont(map);

  map.addSource(SRC.full, { type: "geojson", data: fc(plan.legs.map((l) => lineFeature(l.coords))) });
  map.addSource(SRC.done, { type: "geojson", data: fc([]) });
  map.addSource(SRC.stops, { type: "geojson", data: fc([]) });
  map.addSource(SRC.veh, { type: "geojson", data: fc([]) });

  map.addLayer({
    id: "anim-full",
    type: "line",
    source: SRC.full,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": "#14213d", "line-width": 2, "line-opacity": 0.35, "line-dasharray": [1.5, 2] },
  });
  map.addLayer({
    id: "anim-done-casing",
    type: "line",
    source: SRC.done,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": "#ffffff", "line-width": 7, "line-opacity": 0.85 },
  });
  map.addLayer({
    id: "anim-done",
    type: "line",
    source: SRC.done,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": ACCENT, "line-width": 4 },
  });
  map.addLayer({
    id: "anim-stops",
    type: "circle",
    source: SRC.stops,
    paint: {
      "circle-radius": 10,
      "circle-color": ["case", ["==", ["get", "reached"], 1], ACCENT, "#ffffff"],
      "circle-stroke-color": ACCENT,
      "circle-stroke-width": 2.5,
    },
  });
  map.addLayer({
    id: "anim-stop-no",
    type: "symbol",
    source: SRC.stops,
    layout: { "text-field": ["get", "no"], "text-font": font, "text-size": 11, "text-allow-overlap": true, "text-ignore-placement": true },
    paint: { "text-color": ["case", ["==", ["get", "reached"], 1], "#ffffff", ACCENT] },
  });
  map.addLayer({
    id: "anim-stop-name",
    type: "symbol",
    source: SRC.stops,
    filter: ["==", ["get", "reached"], 1],
    layout: {
      "text-field": ["get", "name"],
      "text-font": font,
      "text-size": 13,
      "text-offset": [0, 1.2],
      "text-anchor": "top",
      "text-max-width": 9,
    },
    paint: { "text-color": "#14213d", "text-halo-color": "#ffffff", "text-halo-width": 2 },
  });
  map.addLayer({
    id: "anim-veh-bg",
    type: "circle",
    source: SRC.veh,
    paint: { "circle-radius": 17, "circle-color": "#ffffff", "circle-opacity": 0.92, "circle-stroke-color": ACCENT, "circle-stroke-width": 2 },
  });
  map.addLayer({
    id: "anim-veh",
    type: "symbol",
    source: SRC.veh,
    layout: {
      "icon-image": ["get", "icon"],
      "icon-rotate": ["get", "rot"],
      "icon-rotation-alignment": "map",
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "icon-size": 0.62,
    },
  });
}

interface Hud {
  idx: number;
  name: string;
  km: number;
  mode: Vehicle | null;
}

/** Animasyonun t anını haritaya çiz, HUD bilgisini döndür. */
function drawFrame(map: MLMap, plan: AnimPlan, pins: Pin[], t: number): Hud {
  const s = stateAt(plan, t);
  const done: [number, number][][] = [];
  let km = 0;
  for (let i = 0; i < Math.min(s.leg, plan.legs.length); i++) {
    done.push(plan.legs[i].coords);
    km += plan.legs[i].km;
  }
  let veh: { pos: [number, number]; icon: string; rot: number } | null = null;
  let mode: Vehicle | null = null;
  if (s.leg < plan.legs.length) {
    const leg = plan.legs[s.leg];
    const p = pointOnLeg(leg, s.f);
    if (s.f > 0) {
      done.push(p.line);
      km += leg.km * s.f;
    }
    mode = leg.mode;
    const icon = leg.mode === "flight" ? "veh-flight" : `veh-${leg.mode}-${p.bearing > 0 && p.bearing < 180 ? "r" : "l"}`;
    veh = { pos: p.pos, icon, rot: leg.mode === "flight" ? p.bearing - 45 : 0 };
  }
  (map.getSource(SRC.done) as GeoJSONSource | undefined)?.setData(fc(done.map(lineFeature)));
  (map.getSource(SRC.veh) as GeoJSONSource | undefined)?.setData(
    fc(veh ? [{ type: "Feature", properties: { icon: veh.icon, rot: veh.rot }, geometry: { type: "Point", coordinates: veh.pos } }] : []),
  );
  (map.getSource(SRC.stops) as GeoJSONSource | undefined)?.setData(
    fc(
      plan.stops.map((c, i) => ({
        type: "Feature",
        properties: { no: String(i + 1), name: pins[i]?.name ?? "", reached: i <= s.reached ? 1 : 0 },
        geometry: { type: "Point", coordinates: c },
      })),
    ),
  );
  return { idx: s.reached, name: pins[s.reached]?.name ?? "", km, mode };
}

function hudText(h: Hud, count: number) {
  return `${h.idx + 1}/${count} · ${h.name}`;
}

/** Kayıt tuvaline harita görüntüsü ve yazıları. */
function drawComposite(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, title: string, dateText: string, h: Hud, count: number) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.drawImage(src, 0, 0, W, H);
  const u = W / 100;
  // Üst bant
  let g = ctx.createLinearGradient(0, 0, 0, H * 0.16);
  g.addColorStop(0, "rgba(20,33,61,.88)");
  g.addColorStop(1, "rgba(20,33,61,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H * 0.16);
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.font = `700 ${5.2 * u}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  ctx.fillText(title, 4 * u, 3.5 * u, W - 8 * u);
  if (dateText) {
    ctx.font = `500 ${3.2 * u}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
    ctx.globalAlpha = 0.85;
    ctx.fillText(dateText, 4 * u, 10 * u, W - 8 * u);
    ctx.globalAlpha = 1;
  }
  // Alt bant
  g = ctx.createLinearGradient(0, H * 0.82, 0, H);
  g.addColorStop(0, "rgba(20,33,61,0)");
  g.addColorStop(1, "rgba(20,33,61,.9)");
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.82, W, H * 0.18);
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 ${4.4 * u}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  ctx.fillText(hudText(h, count), 4 * u, H - 9 * u, W * 0.58);
  ctx.font = `500 ${3.4 * u}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  ctx.fillText(`${h.mode ? `${MODE_ICONS[h.mode]} ` : "🏁 "}${formatKm(h.km)}`, 4 * u, H - 4 * u);
  ctx.textAlign = "right";
  ctx.globalAlpha = 0.8;
  ctx.font = `600 ${3 * u}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  ctx.fillText("📍 Trip Pin", W - 4 * u, H - 4 * u);
  ctx.font = `400 ${2.2 * u}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  ctx.fillText(ATTRIBUTION, W - 4 * u, H - 9 * u);
  ctx.globalAlpha = 1;
}

function fileSlug(s: string) {
  const map: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", İ: "i" };
  return (
    s
      .toLocaleLowerCase("tr")
      .replace(/[çğıöşüİ]/g, (c) => map[c] ?? c)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "seyahat"
  );
}

/** Seyahatin rotası haritada uçak/araba simgesiyle oynatılır; istenirse video olarak kaydedilip paylaşılır. */
export default function RouteAnimation({ trip, pins, dateText = "", onClose }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const rafRef = useRef(0);
  const recRef = useRef<MediaRecorder | null>(null);
  const plan = useMemo(() => buildAnimPlan(pins, trip.travelMode, trip.legModes), [pins, trip.travelMode, trip.legModes]);
  const [phase, setPhase] = useState<Phase>("loading");
  const [video, setVideo] = useState<{ url: string; file: File } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mime = useMemo(recordingMime, []);
  const title = trip.title || "Seyahatim";

  const showHud = (h: Hud) => {
    if (hudRef.current) hudRef.current.textContent = `${hudText(h, pins.length)} · ${h.mode ? MODE_ICONS[h.mode] : "🏁"} ${formatKm(h.km)}`;
  };

  // Haritayı kur.
  useEffect(() => {
    if (!boxRef.current) return;
    const dark = document.documentElement.dataset.theme === "dark";
    const all = plan.legs.flatMap((l) => l.coords);
    const bounds = all.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(all[0], all[0]));
    const h = boxRef.current.clientHeight;
    const map = new maplibregl.Map({
      container: boxRef.current,
      style: dark ? DARK_STYLE_URL : STYLE_URL,
      bounds,
      fitBoundsOptions: { padding: { top: Math.round(h * 0.17), bottom: Math.round(h * 0.2), left: 40, right: 40 }, maxZoom: 13 },
      interactive: false,
      // Kaynak gösterimi haritanın altına ve videoya yazıyla eklenir (kontrol kutusu yazıların üstüne biniyor).
      attributionControl: false,
      // Video net olsun diye en az 2x çizilir.
      pixelRatio: Math.min(3, Math.max(2, window.devicePixelRatio || 1)),
      // Kayıt için harita görüntüsü her an okunabilsin.
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });
    mapRef.current = map;
    map.on("load", () => {
      localizeLabels(map);
      setupLayers(map, plan);
      showHud(drawFrame(map, plan, pins, 0));
      map.once("idle", () => setPhase("idle"));
    });
    map.on("error", () => setError((e) => e ?? "Harita yüklenemedi. İnternet bağlantını kontrol et."));
    return () => {
      cancelAnimationFrame(rafRef.current);
      if (recRef.current?.state === "recording") recRef.current.stop();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);

  useEffect(() => () => {
    if (video) URL.revokeObjectURL(video.url);
  }, [video]);

  // Esc ile kapat.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const run = (record: boolean) => {
    const map = mapRef.current;
    if (!map) return;
    cancelAnimationFrame(rafRef.current);
    setError(null);
    let ctx: CanvasRenderingContext2D | null = null;
    if (record && mime) {
      const src = map.getCanvas();
      const out = document.createElement("canvas");
      // Çoğu kodlayıcı çift sayı ister.
      out.width = src.width - (src.width % 2);
      out.height = src.height - (src.height % 2);
      ctx = out.getContext("2d");
      if (!ctx) return;
      const first = drawFrame(map, plan, pins, 0);
      drawComposite(ctx, src, title, dateText, first, pins.length);
      const chunks: Blob[] = [];
      let rec: MediaRecorder;
      try {
        rec = new MediaRecorder(out.captureStream(30), { mimeType: mime, videoBitsPerSecond: 6_000_000 });
      } catch {
        setError("Bu tarayıcı video kaydı başlatamadı. Ekran kaydı alarak paylaşabilirsin.");
        return;
      }
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        const type = mime.split(";")[0];
        const blob = new Blob(chunks, { type });
        const file = new File([blob], `${fileSlug(title)}-rota.${type === "video/mp4" ? "mp4" : "webm"}`, { type });
        setVideo({ url: URL.createObjectURL(blob), file });
        setPhase("done");
      };
      rec.start(500);
      recRef.current = rec;
      setVideo(null);
    }
    setPhase(record ? "recording" : "playing");
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      const h = drawFrame(map, plan, pins, Math.min(t, plan.total));
      showHud(h);
      if (ctx) drawComposite(ctx, map.getCanvas(), title, dateText, h, pins.length);
      if (t < plan.total) {
        rafRef.current = requestAnimationFrame(tick);
      } else if (recRef.current?.state === "recording") {
        recRef.current.stop();
        recRef.current = null;
      } else {
        setPhase("idle");
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const share = async () => {
    if (!video) return;
    if (navigator.canShare?.({ files: [video.file] })) {
      try {
        await navigator.share({ files: [video.file], title: `${title} rotası` });
        return;
      } catch {
        // iptal edildi ya da paylaşılamadı: indir
      }
    }
    download();
  };
  const download = () => {
    if (!video) return;
    const a = document.createElement("a");
    a.href = video.url;
    a.download = video.file.name;
    a.click();
  };

  const busy = phase === "loading" || phase === "playing" || phase === "recording";

  return createPortal(
    <div className="anim-backdrop" role="dialog" aria-modal="true" aria-label="Rota animasyonu" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="anim-modal">
        <div className="anim-head">
          <strong>🎬 Rota animasyonu</strong>
          <button type="button" className="small" onClick={onClose} aria-label="Kapat">
            ✕
          </button>
        </div>
        <div className="anim-stage">
          <div ref={boxRef} className="anim-map" />
          <div className="anim-top">
            <strong>{title}</strong>
            {dateText && <small>{dateText}</small>}
          </div>
          <div className="anim-hud">
            <span ref={hudRef} />
            <small>{ATTRIBUTION}</small>
          </div>
          {phase === "loading" && !error && <div className="anim-loading">Harita yükleniyor…</div>}
          {phase === "recording" && <div className="anim-rec">● Kaydediliyor</div>}
        </div>
        <div className="row-actions anim-actions">
          <button type="button" className="primary" disabled={busy} onClick={() => run(false)}>
            ▶ {phase === "idle" && !video ? "Oynat" : "Tekrar oynat"}
          </button>
          {mime && (
            <button type="button" className="small primary-small" disabled={busy} onClick={() => run(true)}>
              ⏺ Video olarak kaydet
            </button>
          )}
        </div>
        {video && phase === "done" && (
          <div className="anim-result">
            <video src={video.url} controls playsInline muted className="anim-video" />
            <div className="row-actions">
              <button type="button" className="primary" onClick={share}>
                Paylaş
              </button>
              <button type="button" className="small" onClick={download}>
                İndir ({video.file.name.endsWith(".mp4") ? "MP4" : "WebM"}, {(video.file.size / 1_048_576).toFixed(1)} MB)
              </button>
            </div>
          </div>
        )}
        {error && <p className="error">{error}</p>}
        <p className="hint">
          {mime
            ? `Video ${Math.round(plan.total)} saniye sürer ve cihazında, tarayıcıda oluşturulur, hiçbir yere yüklenmez. Kayıt sırasında bu sekmeyi açık tut.`
            : "Bu tarayıcı video kaydını desteklemiyor. Animasyonu oynatıp telefonunun ekran kaydıyla paylaşabilirsin."}
          {video?.file.type === "video/webm" ? " WebM dosyasını WhatsApp ve Instagram açmayabilir; Safari ya da güncel Chrome MP4 kaydeder." : ""}
        </p>
      </div>
    </div>,
    document.body,
  );
}
