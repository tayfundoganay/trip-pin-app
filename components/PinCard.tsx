"use client";

import { useEffect } from "react";
import { CATEGORY_BY_ID } from "@/lib/categories";
import { googlePlaceDirectionsUrl } from "@/lib/googleMaps";
import { usePhotoUrls } from "@/lib/photos";
import { PinScoreBadge } from "./PinScore";
import type { Pin } from "@/lib/types";

interface Props {
  pin: Pin;
  /** Bağlı olduğu seyahatin adı. */
  tripTitle?: string;
  /** Müze, restoran gibi yerlerde bulunduğu şehir. */
  city?: string;
  onEdit: () => void;
  /** Verilirse gidilecek yer karttan "Gittim" yapılabilir. */
  onVisited?: () => void;
  /** Verilirse pin bir arkadaşa önerilebilir (giriş yapılmışsa). */
  onSuggest?: () => void;
  onClose: () => void;
}

const MAX_THUMBS = 4;

/** Haritada dokunulan pinin kartı: fotoğraflar, not ve yol tarifi. Düzenleme listedeki formda yapılır. */
export default function PinCard({ pin, tripTitle, city, onEdit, onVisited, onSuggest, onClose }: Props) {
  const photos = (pin.photos ?? []).slice(0, MAX_THUMBS);
  const urls = usePhotoUrls(photos.map((p) => p.thumb));
  const cat = pin.category ? CATEGORY_BY_ID.get(pin.category) : undefined;
  const more = (pin.photos?.length ?? 0) - photos.length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector(".modal-backdrop, .lightbox") && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const date =
    pin.status === "visited" && pin.visitedOn
      ? new Date(`${pin.visitedOn}T00:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })
      : null;
  const place = [city && city !== pin.name ? city : null, pin.country].filter(Boolean).join(", ");

  return (
    <div className="pin-card" role="dialog" aria-label={pin.name}>
      <div className="msc-head">
        <div className="msc-title">
          <strong>
            {cat && <span title={cat.label}>{cat.emoji} </span>}
            {pin.name}
          </strong>
          {place && <small className="muted">{place}</small>}
        </div>
        <button type="button" className="msc-close" onClick={onClose} aria-label="Kapat">
          ✕
        </button>
      </div>
      <div className="pin-card-meta">
        <span className={`pin-card-status ${pin.status}`}>{pin.status === "visited" ? "Gittim" : "Gitmek istiyorum"}</span>
        <PinScoreBadge pin={pin} />
        {date && <span>{date}</span>}
        {tripTitle && <span>🧳 {tripTitle}</span>}
      </div>
      {photos.length > 0 && (
        <button type="button" className="pin-card-photos" onClick={onEdit} aria-label="Fotoğrafları aç">
          {photos.map((p) => (urls[p.thumb] ? <img key={p.id} src={urls[p.thumb]} alt="" /> : <span key={p.id} className="photo-ph" />))}
          {more > 0 && <small>+{more}</small>}
        </button>
      )}
      {pin.note?.trim() && <p className="pin-card-note">{pin.note}</p>}
      <div className="pin-card-actions">
        {onVisited && (
          <button type="button" className="small" onClick={onVisited}>
            ✓ Gittim
          </button>
        )}
        <a className="small" href={googlePlaceDirectionsUrl(pin)} target="_blank" rel="noreferrer">
          Yol tarifi ↗
        </a>
        {onSuggest && (
          <button type="button" className="small" onClick={onSuggest}>
            👋 Öner
          </button>
        )}
        <button type="button" className="small" onClick={onEdit}>
          ✏️ Düzenle
        </button>
      </div>
    </div>
  );
}
