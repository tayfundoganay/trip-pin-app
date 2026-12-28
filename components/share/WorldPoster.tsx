"use client";

import type { Position } from "geojson";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { COUNTRIES, type Continent } from "@/lib/countries";
import { loadCountries } from "@/lib/countryBounds";
import { download, shareFiles } from "@/lib/shareFile";
import type { Pin } from "@/lib/types";
import { jpegPdf, POSTER_SIZES, posterData, posterDots, WORLD_RATIO, worldProjection, type PosterData, type PosterSize } from "@/lib/worldPoster";

interface Props {
  pins: Pin[];
  onClose: () => void;
}

type Shapes = Map<string, Position[][][]>;

// Çizim birimi: 0,1 mm (A3 yatay). A4 aynı orandadır, yalnızca ölçek değişir.
const W = 4200;
const H = 2970;
const MARGIN = 150;
const MAP_Y = 480;
const PREVIEW_W = 1640;
const DEFAULT_TITLE = "Gezdiğim Dünya";
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
const COLORS: Record<Continent, string> = {
  EU: "#4cc9f0",
  AS: "#ff6b6b",
  AF: "#4fd17f",
  NA: "#b794f6",
  SA: "#ff8fd0",
  OC: "#d4f24a",
  AN: "#ffffff",
};

function drawPoster(ctx: CanvasRenderingContext2D, width: number, data: PosterData, shapes: Shapes, title: string) {
  ctx.setTransform(width / W, 0, 0, width / W, 0, 0);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#14213d";
  ctx.fillRect(0, 0, W, H + 2);
  ctx.strokeStyle = "#d9b866";
  ctx.lineWidth = 6;
  ctx.strokeRect(70, 70, W - 140, H - 140);

  // Başlık ve sayılar
  ctx.fillStyle = "#fff";
  let size = 190;
  const setTitleFont = () => (ctx.font = `800 ${size}px ${FONT}`);
  setTitleFont();
  while (ctx.measureText(title).width > 2150 && size > 60) {
    size -= 5;
    setTitleFont();
  }
  ctx.fillText(title, MARGIN, 300);
  ctx.font = `500 62px ${FONT}`;
  ctx.fillStyle = "#e8cf8f";
  ctx.fillText(`Dünyanın %${data.percent} kadarını gördüm`, MARGIN + 6, 400);
  const stats: [number, string][] = [
    [data.countries, "ülke"],
    [data.continents, "kıta"],
    [data.cities, "şehir"],
  ];
  ctx.textAlign = "center";
  stats.forEach(([v, l], i) => {
    const x = W - MARGIN - 200 - (stats.length - 1 - i) * 440;
    ctx.fillStyle = "#fff";
    ctx.font = `800 170px ${FONT}`;
    ctx.fillText(v.toLocaleString("tr-TR"), x, 290);
    ctx.fillStyle = "#e8cf8f";
    ctx.font = `500 62px ${FONT}`;
    ctx.fillText(l, x, 390);
  });
  ctx.textAlign = "left";

  // Okyanus: izdüşümün dış çizgisi
  const mapW = W - MARGIN * 2;
  const mapH = mapW / WORLD_RATIO;
  const project = worldProjection(MARGIN, MAP_Y, mapW);
  const line = (points: [number, number][]) => points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  const lats = Array.from({ length: 91 }, (_, i) => 90 - i * 2);
  ctx.beginPath();
  line([...lats.map((l) => project(180, l)), ...lats.reverse().map((l) => project(-180, l))]);
  ctx.closePath();
  ctx.fillStyle = "#1f3a63";
  ctx.fill();
  ctx.save();
  ctx.clip();

  const trace = (polys: Position[][][]) => {
    for (const poly of polys) {
      for (const ring of poly) {
        line(ring.map(([x, y]) => project(x, y)));
        ctx.closePath();
      }
    }
  };

  // Altın kaplama: gezilmeyen ülkeler
  ctx.beginPath();
  for (const [code, polys] of shapes) if (!data.visited.has(code)) trace(polys);
  const gold = ctx.createLinearGradient(MARGIN, MAP_Y, MARGIN + mapW, MAP_Y + mapH);
  ["#a9822f", "#d9b866", "#b8913f", "#e0c274", "#a9822f"].forEach((c, i) => gold.addColorStop(i / 4, c));
  ctx.fillStyle = gold;
  ctx.fill("evenodd");
  ctx.lineJoin = "round";
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#6f5315";
  ctx.stroke();

  // Kazınmış ülkeler
  for (const code of data.visited) {
    const polys = shapes.get(code);
    if (!polys) continue;
    ctx.beginPath();
    trace(polys);
    ctx.fillStyle = COLORS[COUNTRIES[code][1]];
    ctx.fill("evenodd");
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#14213d";
    ctx.stroke();
  }
  ctx.restore();
  for (const { code, at } of posterDots(data, shapes, project, 260)) {
    ctx.beginPath();
    ctx.arc(at[0], at[1], 13, 0, Math.PI * 2);
    ctx.fillStyle = COLORS[COUNTRIES[code][1]];
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#14213d";
    ctx.stroke();
  }

  // Kıta açıklaması
  const top = MAP_Y + mapH + 110;
  const col = mapW / data.legend.length;
  data.legend.forEach((c, i) => {
    const x = MARGIN + i * col;
    ctx.fillStyle = COLORS[c.code];
    ctx.beginPath();
    ctx.roundRect(x, top - 48, 60, 60, 14);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = `700 54px ${FONT}`;
    ctx.fillText(c.name, x + 82, top);
    ctx.fillStyle = "#e8cf8f";
    ctx.font = `500 48px ${FONT}`;
    ctx.fillText(`${c.visited} / ${c.total} ülke`, x + 82, top + 66);
  });
  ctx.fillStyle = "rgba(255,255,255,.6)";
  ctx.font = `500 36px ${FONT}`;
  ctx.fillText("📍 Trip Pin", MARGIN, H - 105);
  ctx.textAlign = "right";
  ctx.fillText("Sınırlar: Natural Earth", W - MARGIN, H - 105);
}

/** Posteri baskı çözünürlüğünde çizip görsel dosyasına çevirir. */
async function renderPoster(size: PosterSize, type: string, draw: (ctx: CanvasRenderingContext2D, width: number) => void) {
  const c = document.createElement("canvas");
  [c.width, c.height] = POSTER_SIZES[size].px;
  try {
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("canvas");
    draw(ctx, c.width);
    return await new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), type, 0.93));
  } finally {
    // Büyük tuvalin belleği hemen bırakılsın (iOS'ta toplam tuval belleği sınırlı).
    c.width = c.height = 0;
  }
}

/** Kazı-kazan dünya posteri: gezilen ülkeler renkli, diğerleri altın kaplı; A4/A3 PDF ya da PNG. */
export default function WorldPoster({ pins, onClose }: Props) {
  const data = useMemo(() => posterData(pins), [pins]);
  const [shapes, setShapes] = useState<Shapes | null>(null);
  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [size, setSize] = useState<PosterSize>("A4");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const text = title.trim() || DEFAULT_TITLE;

  useEffect(() => {
    let live = true;
    loadCountries()
      .then((m) => live && setShapes(m))
      .catch(() => live && setError("Ülke sınırları yüklenemedi. İnternetini kontrol edip yeniden aç."));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx && shapes) drawPoster(ctx, PREVIEW_W, data, shapes, text);
  }, [data, shapes, text]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const run = async (kind: "pdf" | "png" | "share") => {
    if (!shapes) return;
    setBusy(true);
    setError(null);
    try {
      const draw = (ctx: CanvasRenderingContext2D, width: number) => drawPoster(ctx, width, data, shapes, text);
      const name = `trip-pin-dunya-posteri-${size.toLowerCase()}`;
      const { px, pt } = POSTER_SIZES[size];
      if (kind === "pdf") {
        const jpeg = await renderPoster(size, "image/jpeg", draw);
        download(jpegPdf(new Uint8Array(await jpeg.arrayBuffer()), px, pt), `${name}.pdf`);
      } else {
        const png = await renderPoster(size, "image/png", draw);
        if (kind === "png") download(png, `${name}.png`);
        else await shareFiles([new File([png], `${name}.png`, { type: "image/png" })], text);
      }
    } catch {
      setError("Poster hazırlanamadı. A4 boyutunu dene ya da sayfayı yenile.");
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="anim-backdrop" role="dialog" aria-modal="true" aria-label="Kazı-kazan dünya posteri" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="anim-modal poster-modal">
        <div className="anim-head">
          <strong>🪙 Kazı-kazan dünya posteri</strong>
          <button type="button" className="small" onClick={onClose} aria-label="Kapat">
            ✕
          </button>
        </div>
        <canvas
          ref={canvasRef}
          className="poster-canvas"
          width={PREVIEW_W}
          height={Math.round((PREVIEW_W * H) / W)}
          role="img"
          aria-label={`Dünya posteri: ${data.countries} ülke, ${data.continents} kıta, ${data.cities} şehir`}
        />
        {!shapes && !error && <p className="muted">Poster hazırlanıyor…</p>}
        {data.visited.size === 0 && <p className="hint">Henüz “Gittim” pinin yok. Gezdiğin yerleri ekledikçe ülkeler renklenir.</p>}
        <div className="poster-options">
          <label>
            Başlık
            <input value={title} maxLength={40} placeholder={DEFAULT_TITLE} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="poster-size">
            Kâğıt boyutu
            <select value={size} onChange={(e) => setSize(e.target.value as PosterSize)}>
              <option value="A4">A4</option>
              <option value="A3">A3</option>
            </select>
          </label>
        </div>
        <div className="share-actions story-actions">
          <button type="button" className="small primary-small" onClick={() => run("pdf")} disabled={!shapes || busy}>
            PDF indir
          </button>
          <button type="button" className="small" onClick={() => run("png")} disabled={!shapes || busy}>
            PNG indir
          </button>
          <button type="button" className="small" onClick={() => run("share")} disabled={!shapes || busy}>
            Paylaş
          </button>
        </div>
        {busy && <p className="muted" role="status">Baskı dosyası hazırlanıyor…</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </div>,
    document.body,
  );
}
