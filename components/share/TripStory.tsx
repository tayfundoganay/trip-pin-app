"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { COUNTRIES } from "@/lib/countries";
import { loadCountries } from "@/lib/countryBounds";
import { signedPhotoUrls } from "@/lib/photos";
import { formatKm } from "@/lib/route";
import { recordingMime } from "@/lib/routeAnimation";
import { fileSlug, fitProjection, storyData, wrapText, type StoryData } from "@/lib/tripStory";
import type { Pin } from "@/lib/types";

interface Props {
  title: string;
  dateText: string;
  days: number | null;
  km: number;
  /** Rota sırasındaki duraklar (orderTripPins). */
  pins: Pin[];
}

type Img = HTMLImageElement | null;

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const W = 1080;
const H = 1920;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
const ACCENT = "#e4572e";
const NAVY = "#14213d";
const SLIDE_NAMES = ["Kapak", "Harita", "Fotoğraflar", "Özet"];
// Videoda her kare bu kadar saniye ekranda kalır; geçişler yumuşak.
const SLIDE_SEC = 3.2;
const FADE_SEC = 0.6;

function loadImg(src: string, cors = false) {
  return new Promise<Img>((resolve) => {
    const img = new Image();
    if (cors) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function canvas() {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  return [c, c.getContext("2d")!] as const;
}

function gradientBg(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, NAVY);
  g.addColorStop(0.55, "#23395d");
  g.addColorStop(1, "#2e86ab");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = "#fff";
  for (const [x, y, r] of [[930, 220, 300], [120, 1700, 260], [1000, 1350, 140]]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Görseli kutuyu dolduracak şekilde (kırparak) çizer. */
function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / s;
  const sh = h / s;
  ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
}

function brand(ctx: CanvasRenderingContext2D, color = "#fff") {
  ctx.fillStyle = color;
  ctx.font = `700 40px ${FONT}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillText("📍 Trip Pin", 80, 130);
}

function footer(ctx: CanvasRenderingContext2D, color = "rgba(255,255,255,.75)") {
  ctx.fillStyle = color;
  ctx.font = `500 32px ${FONT}`;
  ctx.fillText("Gezdiğin yerleri Trip Pin'de işaretle", 80, H - 90);
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, maxW: number, min = 36) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  while (ctx.measureText(text).width > maxW && size > min) {
    size -= 4;
    ctx.font = `${weight} ${size}px ${FONT}`;
  }
}

async function drawFlags(ctx: CanvasRenderingContext2D, codes: string[], x: number, y: number, max: number) {
  const list = codes.slice(0, max);
  const imgs = await Promise.all(list.map((cc) => loadImg(`${BASE_PATH}/flags/${cc.toLowerCase()}.svg`)));
  const fw = 96;
  const fh = 72;
  imgs.forEach((img, i) => {
    const fx = x + i * (fw + 16);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(fx, y, fw, fh, 10);
    ctx.clip();
    if (img) ctx.drawImage(img, fx, y, fw, fh);
    else {
      ctx.fillStyle = "rgba(255,255,255,.2)";
      ctx.fillRect(fx, y, fw, fh);
    }
    ctx.restore();
  });
}

async function coverSlide(s: StoryData, photo: Img) {
  const [c, ctx] = canvas();
  if (photo) {
    drawCover(ctx, photo, 0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "rgba(20,33,61,.55)");
    g.addColorStop(0.35, "rgba(20,33,61,.05)");
    g.addColorStop(0.55, "rgba(20,33,61,.25)");
    g.addColorStop(1, "rgba(20,33,61,.92)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else {
    gradientBg(ctx);
  }
  brand(ctx);

  ctx.fillStyle = "#fff";
  ctx.font = `800 120px ${FONT}`;
  const lines = wrapText(s.title, W - 160, (t) => ctx.measureText(t).width, 3);
  let y = H - 520 - (lines.length - 1) * 130;
  for (const l of lines) {
    ctx.fillText(l, 76, y);
    y += 130;
  }
  ctx.font = `500 48px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,.9)";
  if (s.dateText) ctx.fillText(s.dateText, 80, y);
  const bits = [s.days ? `${s.days} gün` : "", `${s.places} yer`, s.countries.length ? `${s.countries.length} ülke` : ""].filter(Boolean);
  ctx.font = `600 44px ${FONT}`;
  ctx.fillText(bits.join(" · "), 80, y + 70);
  if (s.countries.length) await drawFlags(ctx, s.countries, 80, y + 120, 8);
  return c;
}

type Polys = number[][][][];

async function mapSlide(s: StoryData) {
  const [c, ctx] = canvas();
  ctx.fillStyle = "#cfe3f1";
  ctx.fillRect(0, 0, W, H);
  const box = { x: 70, y: 360, w: W - 140, h: H - 360 - 330 };
  const { project, bounds } = fitProjection(s.stops, box, 0.18);
  const [south, north, west, east] = bounds;

  let countries: Map<string, Polys> | null = null;
  try {
    countries = (await loadCountries()) as unknown as Map<string, Polys>;
  } catch {
    // Sınırlar yüklenemezse yalnızca deniz zemini ve rota çizilir.
  }
  if (countries) {
    const mine = new Set(s.countries);
    ctx.lineJoin = "round";
    for (const [code, polys] of countries) {
      for (const poly of polys) {
        const ring = poly[0];
        let s0 = 90, n0 = -90, w0 = 180, e0 = -180;
        for (const [x, y] of ring) {
          if (y < s0) s0 = y;
          if (y > n0) n0 = y;
          if (x < w0) w0 = x;
          if (x > e0) e0 = x;
        }
        if (n0 < south || s0 > north || e0 < west || w0 > east) continue;
        ctx.beginPath();
        for (const r of poly) {
          r.forEach(([lng, lat], i) => {
            const [x, y] = project(lng, lat);
            if (i) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
          });
          ctx.closePath();
        }
        ctx.fillStyle = mine.has(code) ? "#ffe0d3" : "#f7f4ec";
        ctx.fill("evenodd");
        ctx.strokeStyle = "#b9b4a6";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  const pts = s.stops.map((p) => project(p.lng, p.lat));
  if (pts.length > 1) {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [color, width] of [["#fff", 16], [ACCENT, 8]] as const) {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }

  // Aynı yerdeki duraklar (yeniden uğrama) tek işaret; etiketler üst üste binmez.
  const seen = new Map<string, number>();
  pts.forEach(([x, y], i) => {
    const k = `${Math.round(x)}:${Math.round(y)}`;
    if (!seen.has(k)) seen.set(k, i);
  });
  const taken: [number, number, number, number][] = [];
  const free = (r: [number, number, number, number]) =>
    r[0] > 20 && r[0] + r[2] < W - 20 && !taken.some((t) => r[0] < t[0] + t[2] && r[0] + r[2] > t[0] && r[1] < t[1] + t[3] && r[1] + r[3] > t[1]);
  for (const i of seen.values()) {
    const [x, y] = pts[i];
    taken.push([x - 26, y - 26, 52, 52]);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const i of seen.values()) {
    const [x, y] = pts[i];
    ctx.beginPath();
    ctx.arc(x, y, 24, 0, Math.PI * 2);
    ctx.fillStyle = ACCENT;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#fff";
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = `700 ${i + 1 >= 10 ? 22 : 26}px ${FONT}`;
    ctx.fillText(String(i + 1), x, y + 1);
  }
  ctx.font = `700 34px ${FONT}`;
  for (const i of seen.values()) {
    const [x, y] = pts[i];
    let name = s.stops[i].name;
    while (ctx.measureText(name).width > 360 && name.length > 4) name = name.slice(0, -2);
    if (name !== s.stops[i].name) name = `${name.trimEnd()}…`;
    const tw = ctx.measureText(name).width + 16;
    const rect: [number, number, number, number] = [x - tw / 2, y + 32, tw, 44];
    const above: [number, number, number, number] = [x - tw / 2, y - 76, tw, 44];
    const r = free(rect) ? rect : free(above) ? above : null;
    if (!r) continue;
    taken.push(r);
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#fff";
    ctx.strokeText(name, x, r[1] + 22);
    ctx.fillStyle = NAVY;
    ctx.fillText(name, x, r[1] + 22);
  }
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  // Üst ve alt şeritler
  let g = ctx.createLinearGradient(0, 0, 0, 380);
  g.addColorStop(0, "rgba(20,33,61,.95)");
  g.addColorStop(1, "rgba(20,33,61,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 380);
  brand(ctx);
  ctx.fillStyle = "#fff";
  fitFont(ctx, s.title, 800, 72, W - 160);
  ctx.fillText(s.title, 80, 230);
  g = ctx.createLinearGradient(0, H - 380, 0, H);
  g.addColorStop(0, "rgba(20,33,61,0)");
  g.addColorStop(1, "rgba(20,33,61,.95)");
  ctx.fillStyle = g;
  ctx.fillRect(0, H - 380, W, 380);
  ctx.fillStyle = "#fff";
  ctx.font = `700 56px ${FONT}`;
  const info = [`🗺️ ${s.places} yer`, s.km >= 1 ? formatKm(s.km) : ""].filter(Boolean).join(" · ");
  ctx.fillText(info, 80, H - 190);
  ctx.font = `400 24px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,.6)";
  ctx.fillText("Sınırlar: Natural Earth", 80, H - 40);
  footer(ctx);
  return c;
}

function photosSlide(s: StoryData, imgs: Img[]) {
  const items = s.photos.map((p, i) => ({ place: p.place, img: imgs[i] })).filter((x): x is { place: string; img: HTMLImageElement } => !!x.img);
  if (!items.length) return null;
  const [c, ctx] = canvas();
  gradientBg(ctx);
  brand(ctx);
  ctx.fillStyle = "#fff";
  ctx.font = `800 72px ${FONT}`;
  ctx.fillText("📷 Anılar", 80, 250);

  const top = 310;
  const bottom = H - 170;
  const gap = 20;
  const cols = items.length === 1 ? 1 : 2;
  const rows = Math.ceil(items.length / cols);
  const cw = (W - 120 - gap * (cols - 1)) / cols;
  const ch = (bottom - top - gap * (rows - 1)) / rows;
  items.forEach(({ img, place }, i) => {
    const row = Math.floor(i / cols);
    const lastAlone = cols === 2 && i === items.length - 1 && items.length % 2 === 1;
    const w = lastAlone ? W - 120 : cw;
    const x = 60 + (lastAlone ? 0 : (i % cols) * (cw + gap));
    const y = top + row * (ch + gap);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, ch, 24);
    ctx.clip();
    drawCover(ctx, img, x, y, w, ch);
    const g = ctx.createLinearGradient(0, y + ch - 120, 0, y + ch);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,.65)");
    ctx.fillStyle = g;
    ctx.fillRect(x, y + ch - 120, w, 120);
    ctx.fillStyle = "#fff";
    ctx.font = `700 32px ${FONT}`;
    let name = place;
    while (ctx.measureText(name).width > w - 48 && name.length > 4) name = name.slice(0, -2);
    if (name !== place) name = `${name.trimEnd()}…`;
    ctx.fillText(name, x + 24, y + ch - 28);
    ctx.restore();
  });
  footer(ctx);
  return c;
}

async function statsSlide(s: StoryData) {
  const [c, ctx] = canvas();
  gradientBg(ctx);
  brand(ctx);
  ctx.fillStyle = "#fff";
  fitFont(ctx, s.title, 800, 84, W - 160);
  ctx.fillText(s.title, 80, 260);
  ctx.font = `500 44px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,.85)";
  ctx.fillText(s.dateText ? `${s.dateText} · seyahat özeti` : "Seyahat özeti", 80, 335);

  const stats: [string, string][] = [];
  if (s.days) stats.push([String(s.days), "gün"]);
  stats.push([String(s.places), "yer"]);
  if (s.countries.length) stats.push([String(s.countries.length), "ülke"]);
  if (s.km >= 1) stats.push([Math.round(s.km).toLocaleString("tr-TR"), "km yol"]);
  if (s.photoCount) stats.push([String(s.photoCount), "fotoğraf"]);
  const cw = (W - 160 - 24) / 2;
  const ch = 230;
  stats.forEach(([v, l], i) => {
    const x = 80 + (i % 2) * (cw + 24);
    const y = 420 + Math.floor(i / 2) * (ch + 24);
    ctx.fillStyle = "rgba(255,255,255,.12)";
    ctx.beginPath();
    ctx.roundRect(x, y, cw, ch, 32);
    ctx.fill();
    ctx.fillStyle = "#fff";
    fitFont(ctx, v, 800, 110, cw - 60, 48);
    ctx.fillText(v, x + 34, y + 135);
    ctx.font = `500 40px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,.8)";
    ctx.fillText(l, x + 36, y + 196);
  });

  let y = 420 + Math.ceil(stats.length / 2) * (ch + 24) + 60;
  const names: string[] = [];
  for (const p of s.stops) if (names[names.length - 1] !== p.name) names.push(p.name);
  if (names.length) {
    ctx.fillStyle = "#fff";
    ctx.font = `700 44px ${FONT}`;
    ctx.fillText("Rota", 80, y);
    y += 70;
    ctx.font = `500 40px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,.9)";
    const maxLines = Math.max(1, Math.floor((H - 200 - y) / 58));
    for (const l of wrapText(names.join(" → "), W - 160, (t) => ctx.measureText(t).width, maxLines)) {
      ctx.fillText(l, 80, y);
      y += 58;
    }
  }
  if (s.countries.length && y < H - 420) {
    y += 50;
    ctx.fillStyle = "#fff";
    ctx.font = `700 44px ${FONT}`;
    ctx.fillText("Ülkeler", 80, y);
    await drawFlags(ctx, s.countries, 80, y + 40, 8);
    ctx.font = `500 36px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,.85)";
    const names = s.countries.map((cc) => COUNTRIES[cc][0]).join(", ");
    let ly = y + 172;
    for (const l of wrapText(names, W - 160, (t) => ctx.measureText(t).width, 3)) {
      ctx.fillText(l, 80, ly);
      ly += 50;
    }
  }
  footer(ctx);
  return c;
}

/** Hikâye karelerini (1080×1920) çizer. */
async function renderStory(s: StoryData): Promise<{ canvases: HTMLCanvasElement[]; names: string[] }> {
  const urls = await signedPhotoUrls(s.photos.map((p) => p.photo.path)).catch(() => ({}) as Record<string, string>);
  const imgs = await Promise.all(s.photos.map((p) => (urls[p.photo.path] ? loadImg(urls[p.photo.path], true) : Promise.resolve(null))));
  const cover = await coverSlide(s, imgs.find(Boolean) ?? null);
  const map = await mapSlide(s);
  const photos = photosSlide(s, imgs);
  const stats = await statsSlide(s);
  const list: [HTMLCanvasElement | null, string][] = [
    [cover, SLIDE_NAMES[0]],
    [map, SLIDE_NAMES[1]],
    [photos, SLIDE_NAMES[2]],
    [stats, SLIDE_NAMES[3]],
  ];
  const kept = list.filter((x): x is [HTMLCanvasElement, string] => !!x[0]);
  return { canvases: kept.map((x) => x[0]), names: kept.map((x) => x[1]) };
}

function toBlob(c: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/png"));
}

function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Dosyaları paylaşım menüsüyle paylaşır; desteklenmiyorsa ya da iptal edilirse indirir. */
async function shareFiles(files: File[], title: string) {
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

interface Slides {
  canvases: HTMLCanvasElement[];
  names: string[];
  files: File[];
  urls: string[];
}

/** Seyahat hikâyesi: kapak, harita, fotoğraflar ve özetten oluşan 9:16 kareler; PNG ya da video olarak paylaşılır. */
export default function TripStory({ title, dateText, days, km, pins }: Props) {
  // Üst bileşen her çizimde yeni dizi verir; kareler yalnızca hikâyeye giren bilgiler değişince yeniden hazırlanır.
  const sig = JSON.stringify([
    title,
    dateText,
    days,
    Math.round(km),
    pins.map((p) => [p.id, p.name, p.lat, p.lng, p.countryCode, (p.photos ?? []).map((x) => x.path)]),
  ]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => storyData({ title, dateText, days, km }, pins), [sig]);
  const [open, setOpen] = useState(false);
  const [slides, setSlides] = useState<Slides | null>(null);
  const [busy, setBusy] = useState<"draw" | "video" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [video, setVideo] = useState<{ url: string; file: File } | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const slug = fileSlug(data.title);

  // Seyahat değişince eski kareler geçersiz.
  useEffect(() => {
    setSlides(null);
    setVideo(null);
  }, [sig]);
  useEffect(() => () => slides?.urls.forEach((u) => URL.revokeObjectURL(u)), [slides]);
  useEffect(() => () => {
    if (video) URL.revokeObjectURL(video.url);
  }, [video]);
  useEffect(() => () => stopRef.current?.(), []);

  const make = async () => {
    setOpen(true);
    if (slides) return;
    setBusy("draw");
    setError(null);
    try {
      const { canvases, names } = await renderStory(data);
      const blobs = await Promise.all(canvases.map(toBlob));
      const files = blobs.map((b, i) => new File([b], `${slug}-hikaye-${i + 1}.png`, { type: "image/png" }));
      setSlides({ canvases, names, files, urls: blobs.map((b) => URL.createObjectURL(b)) });
      setIndex(0);
    } catch {
      setError("Hikâye hazırlanamadı. Sayfayı yenileyip tekrar dene.");
    } finally {
      setBusy(null);
    }
  };

  const close = () => {
    stopRef.current?.();
    setOpen(false);
  };

  const onScroll = () => {
    const el = stripRef.current;
    if (!el) return;
    setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };
  const go = (i: number) => {
    const el = stripRef.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  const makeVideo = () => {
    if (!slides) return;
    const mime = recordingMime();
    if (!mime) {
      setError("Bu tarayıcı video kaydını desteklemiyor. Kareleri PNG olarak paylaşabilirsin.");
      return;
    }
    const [out, ctx] = canvas();
    const chunks: Blob[] = [];
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(out.captureStream(30), { mimeType: mime, videoBitsPerSecond: 6_000_000 });
    } catch {
      setError("Bu tarayıcı video kaydı başlatamadı. Kareleri PNG olarak paylaşabilirsin.");
      return;
    }
    const list = slides.canvases;
    const total = list.length * SLIDE_SEC;
    const frame = (t: number) => {
      const i = Math.min(list.length - 1, Math.floor(t / SLIDE_SEC));
      const local = t - i * SLIDE_SEC;
      const draw = (c: HTMLCanvasElement, lt: number, alpha: number) => {
        // Hafif yakınlaşma (Ken Burns)
        const z = 1 + 0.04 * Math.min(1, lt / SLIDE_SEC);
        ctx.globalAlpha = alpha;
        ctx.drawImage(c, (W - W * z) / 2, (H - H * z) / 2, W * z, H * z);
      };
      ctx.globalAlpha = 1;
      ctx.fillStyle = NAVY;
      ctx.fillRect(0, 0, W, H);
      draw(list[i], local, 1);
      if (i < list.length - 1 && local > SLIDE_SEC - FADE_SEC) draw(list[i + 1], 0, (local - (SLIDE_SEC - FADE_SEC)) / FADE_SEC);
      ctx.globalAlpha = 1;
    };
    frame(0);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stopRef.current = null;
      setBusy(null);
      if (!chunks.length) return;
      const type = mime.split(";")[0];
      const blob = new Blob(chunks, { type });
      const file = new File([blob], `${slug}-hikaye.${type === "video/mp4" ? "mp4" : "webm"}`, { type });
      setVideo({ url: URL.createObjectURL(blob), file });
    };
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      frame(Math.min(t, total - 0.001));
      if (t < total) raf = requestAnimationFrame(tick);
      else if (rec.state === "recording") rec.stop();
    };
    stopRef.current = () => {
      cancelAnimationFrame(raf);
      chunks.length = 0;
      if (rec.state === "recording") rec.stop();
    };
    setVideo(null);
    setError(null);
    setBusy("video");
    rec.start(500);
    raf = requestAnimationFrame(tick);
  };

  if (!data.stops.length) return null;

  return (
    <section className="share-box story-box">
      <strong>📖 Seyahat hikâyesi</strong>
      <small className="muted">
        Kapak, rota haritası{data.photoCount ? ", fotoğraflar" : ""} ve özetten oluşan dikey (9:16) kareler. Instagram ya da WhatsApp
        durumunda paylaşmak için PNG ya da video olarak indir.
      </small>
      <button type="button" className="small primary-small" onClick={make}>
        Hikâyeyi oluştur
      </button>
      {open &&
        createPortal(
          <div className="anim-backdrop" role="dialog" aria-modal="true" aria-label="Seyahat hikâyesi" onClick={(e) => e.target === e.currentTarget && close()}>
            <div className="anim-modal story-modal">
              <div className="anim-head">
                <strong>📖 {data.title}</strong>
                <button type="button" className="small" onClick={close} aria-label="Kapat">
                  ✕
                </button>
              </div>
              {busy === "draw" && <p className="muted story-wait">Hikâye hazırlanıyor…</p>}
              {slides && (
                <>
                  <div className="story-strip" ref={stripRef} onScroll={onScroll}>
                    {slides.urls.map((u, i) => (
                      <img key={u} src={u} alt={`${slides.names[i]} karesi`} />
                    ))}
                  </div>
                  <div className="story-dots" role="tablist" aria-label="Kareler">
                    {slides.names.map((n, i) => (
                      <button
                        key={n}
                        type="button"
                        role="tab"
                        aria-selected={i === index}
                        aria-label={n}
                        className={i === index ? "on" : ""}
                        onClick={() => go(i)}
                      />
                    ))}
                  </div>
                  <div className="share-actions story-actions">
                    <button type="button" className="small" onClick={() => shareFiles([slides.files[index]], data.title)} disabled={!!busy}>
                      Bu kareyi paylaş
                    </button>
                    <button type="button" className="small primary-small" onClick={() => shareFiles(slides.files, data.title)} disabled={!!busy}>
                      Tümünü paylaş / indir
                    </button>
                    <button type="button" className="small" onClick={makeVideo} disabled={!!busy}>
                      {busy === "video" ? "🎬 Video hazırlanıyor…" : "🎬 Video yap"}
                    </button>
                  </div>
                  {video && (
                    <div className="anim-result">
                      <video className="anim-video" src={video.url} controls playsInline />
                      <div className="share-actions">
                        <button type="button" className="small primary-small" onClick={() => shareFiles([video.file], data.title)}>
                          Videoyu paylaş
                        </button>
                        <button type="button" className="small" onClick={() => download(video.file, video.file.name)}>
                          İndir
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
              {error && <p className="error">{error}</p>}
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
