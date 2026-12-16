"use client";

import { useEffect, useState } from "react";
import { countryNameTr, flagUrl, type Prompt } from "@/lib/games/engine";
import { countryShape, type ShapePath } from "@/lib/games/geo";
import { wikiImage, type WikiImage } from "@/lib/games/wikiImages";

/** Wikipedia fotoğrafı; yüklenemezse emoji ve ad gösterilir. */
function WikiPhoto({ prompt, reveal }: { prompt: Extract<Prompt, { kind: "image" }>; reveal: boolean }) {
  const [img, setImg] = useState<WikiImage | null | undefined>(undefined);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setImg(undefined);
    setBroken(false);
    wikiImage(prompt.wiki).then((x) => {
      if (!cancelled) setImg(x);
    });
    return () => {
      cancelled = true;
    };
  }, [prompt.wiki]);

  const failed = img === null || broken;
  // Fotoğraf yoksa gizli ad (simge yapı) baştan gösterilir; yoksa soru cevaplanamaz.
  const showName = prompt.caption ?? (reveal || failed ? prompt.hidden : undefined);
  return (
    <figure className="photo-frame">
      {img === undefined && <div className="photo-skeleton" aria-label="Görsel yükleniyor" />}
      {img && !broken && (
        // Fotoğraf kırpılmadan sığdırılır; boş kalan kenarları aynı fotoğrafın bulanık kopyası doldurur.
        <div key={img.src} className="photo-box">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="photo-backdrop" src={img.src} alt="" aria-hidden="true" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="photo-main" src={img.src} alt={showName ?? "Bu yer neresi?"} onError={() => setBroken(true)} />
        </div>
      )}
      {failed && <div className="photo-fallback">{prompt.emoji ?? "🖼️"}</div>}
      {showName && <figcaption>{showName}</figcaption>}
      {reveal && img && !broken && (
        <a className="photo-credit" href={img.page} target="_blank" rel="noreferrer">
          Görsel: Wikipedia / Wikimedia Commons
        </a>
      )}
    </figure>
  );
}

function Silhouette({ code }: { code: string }) {
  const [shape, setShape] = useState<ShapePath | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    setShape(undefined);
    countryShape(code).then((s) => {
      if (!cancelled) setShape(s);
    });
    return () => {
      cancelled = true;
    };
  }, [code]);
  return (
    <div className="shape-frame">
      {shape === undefined && <div className="photo-skeleton" />}
      {shape === null && <p className="muted">Silüet yüklenemedi.</p>}
      {shape && (
        <svg viewBox={`-4 -4 ${shape.width + 8} ${shape.height + 8}`} role="img" aria-label="Ülke silüeti">
          <path d={shape.d} fillRule="evenodd" />
        </svg>
      )}
    </div>
  );
}

/** Sorunun görsel kısmı (haritada bul hariç). */
export default function PromptView({ prompt, reveal }: { prompt: Prompt; reveal: boolean }) {
  switch (prompt.kind) {
    case "flag":
      return (
        <div className="flag-frame">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={prompt.code} src={flagUrl(prompt.code)} alt="Hangi ülkenin bayrağı?" />
        </div>
      );
    case "country":
      return (
        <div className="country-prompt">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={flagUrl(prompt.code)} alt="" />
          <strong>{countryNameTr(prompt.code)}</strong>
        </div>
      );
    case "image":
      return <WikiPhoto prompt={prompt} reveal={reveal} />;
    case "text":
      return (
        <div className="text-prompt">
          {prompt.emoji && <span className="text-prompt-emoji">{prompt.emoji}</span>}
          <strong>{prompt.text}</strong>
        </div>
      );
    case "shape":
      return <Silhouette code={prompt.code} />;
    default:
      return null;
  }
}
