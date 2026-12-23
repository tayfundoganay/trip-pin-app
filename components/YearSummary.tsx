"use client";

import { useEffect, useMemo, useState } from "react";
import { COUNTRIES } from "@/lib/countries";
import type { Pin, Trip } from "@/lib/types";
import { summaryYears, yearSummary, type YearSummary as Summary } from "@/lib/yearSummary";

interface Props {
  pins: Pin[];
  /** Gerçekleşmiş seyahatler. */
  trips: Trip[];
}

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const W = 1080;
const H = 1350;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

function loadImg(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Paylaşılabilir yıl kartı (1080×1350 PNG). */
async function drawCard(s: Summary): Promise<HTMLCanvasElement> {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#14213d");
  g.addColorStop(0.55, "#23395d");
  g.addColorStop(1, "#2e86ab");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Arka planda hafif daireler
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = "#fff";
  for (const [x, y, r] of [[930, 160, 260], [120, 1220, 220], [1000, 1050, 120]]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = "#fff";
  ctx.font = `700 40px ${FONT}`;
  ctx.fillText("📍 Trip Pin", 80, 120);
  ctx.font = `800 190px ${FONT}`;
  ctx.fillText(String(s.year), 72, 330);
  ctx.font = `500 52px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,.85)";
  ctx.fillText("seyahat yılım", 84, 405);

  const stats: [string, string][] = [
    [String(s.countries.length), "ülke"],
    [String(s.cities), "şehir"],
    [s.km.toLocaleString("tr-TR"), "km yol"],
    [String(s.trips), "seyahat"],
    [String(s.days), "gün yolda"],
    [String(s.continents), "kıta"],
  ];
  const cw = (W - 160 - 40) / 3;
  const ch = 190;
  stats.forEach(([v, l], i) => {
    const x = 80 + (i % 3) * (cw + 20);
    const y = 470 + Math.floor(i / 3) * (ch + 20);
    ctx.fillStyle = "rgba(255,255,255,.12)";
    roundRect(ctx, x, y, cw, ch, 28);
    ctx.fill();
    ctx.fillStyle = "#fff";
    let size = 84;
    ctx.font = `800 ${size}px ${FONT}`;
    while (ctx.measureText(v).width > cw - 40 && size > 40) {
      size -= 4;
      ctx.font = `800 ${size}px ${FONT}`;
    }
    ctx.fillText(v, x + 28, y + 105);
    ctx.font = `500 34px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,.8)";
    ctx.fillText(l, x + 30, y + 155);
  });

  // Bayraklar
  const flags = s.countries.slice(0, 14);
  let fy = 930;
  if (flags.length) {
    const imgs = await Promise.all(flags.map((cc) => loadImg(`${BASE_PATH}/flags/${cc.toLowerCase()}.svg`)));
    const fw = 104;
    const fh = 78;
    const gap = 18;
    const perRow = 7;
    imgs.forEach((img, i) => {
      const x = 80 + (i % perRow) * (fw + gap);
      const y = fy + Math.floor(i / perRow) * (fh + gap);
      ctx.save();
      roundRect(ctx, x, y, fw, fh, 10);
      ctx.clip();
      if (img) ctx.drawImage(img, x, y, fw, fh);
      else {
        ctx.fillStyle = "rgba(255,255,255,.2)";
        ctx.fillRect(x, y, fw, fh);
      }
      ctx.restore();
    });
    fy += Math.ceil(flags.length / perRow) * (fh + gap) + 30;
  }

  ctx.fillStyle = "#fff";
  ctx.font = `600 36px ${FONT}`;
  const lines: string[] = [];
  if (s.newCountries.length) lines.push(`🆕 ${s.newCountries.length} yeni ülke: ${s.newCountries.map((c) => COUNTRIES[c][0]).join(", ")}`);
  if (s.topCountry) lines.push(`⭐ En çok gezilen: ${COUNTRIES[s.topCountry][0]}${s.topCountryDays ? ` (${s.topCountryDays} gün)` : ""}`);
  if (s.photos) lines.push(`📷 ${s.photos} fotoğraf`);
  for (const line of lines) {
    if (fy > H - 130) break;
    let t = line;
    if (ctx.measureText(t).width > W - 160) {
      while (ctx.measureText(`${t}…`).width > W - 160 && t.length > 10) t = t.slice(0, -1);
      t = `${t.trimEnd()}…`;
    }
    ctx.fillText(t, 80, fy + 36);
    fy += 60;
  }

  ctx.font = `500 30px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,.7)";
  ctx.fillText("Gezdiğin yerleri Trip Pin'de işaretle", 80, H - 70);
  return c;
}

/** İstatistik sekmesinde yıllık özet ve paylaşılabilir kart. */
export default function YearSummary({ pins, trips }: Props) {
  const years = useMemo(() => summaryYears(pins, trips), [pins, trips]);
  const [year, setYear] = useState<number | null>(null);
  const y = year && years.includes(year) ? year : years[0];
  const s = useMemo(() => (y ? yearSummary(y, pins, trips) : null), [y, pins, trips]);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setPreview(null), [s]);

  if (!s) {
    return (
      <section className="extras year-summary">
        <div className="extras-head">
          <strong>📅 Yıllık özet</strong>
        </div>
        <p className="hint">“Gittim” pinlerine ya da seyahatlerine tarih ekledikçe her yılın özeti burada çıkar.</p>
      </section>
    );
  }

  const makeBlob = async () => {
    const c = await drawCard(s);
    return new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
  };
  const showCard = async () => {
    setBusy(true);
    try {
      const c = await drawCard(s);
      setPreview(c.toDataURL("image/png"));
    } finally {
      setBusy(false);
    }
  };
  const share = async () => {
    setBusy(true);
    try {
      const blob = await makeBlob();
      if (!blob) return;
      const file = new File([blob], `trip-pin-${s.year}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: `${s.year} seyahat yılım` });
          return;
        } catch {
          // iptal edildi: indir
        }
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="extras year-summary">
      <div className="extras-head">
        <strong>📅 Yıllık özet</strong>
        {years.length > 1 && (
          <select value={y} onChange={(e) => setYear(Number(e.target.value))} aria-label="Yıl">
            {years.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        )}
      </div>
      <p className="year-line">
        <strong>{s.year}</strong> yılında <strong>{s.countries.length}</strong> ülke, <strong>{s.cities}</strong> şehir
        {s.km > 0 && (
          <>
            , <strong>{s.km.toLocaleString("tr-TR")}</strong> km
          </>
        )}
        {s.trips > 0 && (
          <>
            {" "}· <strong>{s.trips}</strong> seyahat, <strong>{s.days}</strong> gün yolda
          </>
        )}
      </p>
      {s.newCountries.length > 0 && (
        <small className="muted">🆕 İlk kez: {s.newCountries.map((c) => COUNTRIES[c][0]).join(", ")}</small>
      )}
      <div className="year-actions">
        <button type="button" className="small" onClick={showCard} disabled={busy}>
          Kartı gör
        </button>
        <button type="button" className="small primary-small" onClick={share} disabled={busy}>
          Paylaş / indir
        </button>
      </div>
      {preview && <img className="year-card" src={preview} alt={`${s.year} seyahat özeti kartı`} />}
    </section>
  );
}
