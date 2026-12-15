"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MAX_PHOTOS_PER_PIN, removePhotos, uploadPhoto, usePhotoUrls } from "@/lib/photos";
import type { PinPhoto } from "@/lib/types";

interface Props {
  photos: PinPhoto[];
  /** Yükleme yapılabiliyorsa: fotoğrafların klasör sahibi ve pin id'si. */
  upload?: { ownerId: string; pinId: string };
  onChange?: (photos: PinPhoto[]) => void;
  /** Küçük görünüm (zaman çizelgesinde). */
  compact?: boolean;
}

/** Pin fotoğrafları: küçük resimler, büyük görünüm, ekleme ve silme. */
export default function PinPhotos({ photos, upload, onChange, compact = false }: Props) {
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [viewIdx, setViewIdx] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const latest = useRef(photos);
  latest.current = photos;
  const viewing = viewIdx != null ? photos[viewIdx] : null;
  const urls = usePhotoUrls([...photos.map((p) => p.thumb), ...(viewing ? [viewing.path] : [])]);

  const add = async (files: FileList | null) => {
    if (!files || !upload || !onChange) return;
    setError(null);
    const room = MAX_PHOTOS_PER_PIN - latest.current.length;
    const list = [...files].filter((f) => f.type.startsWith("image/")).slice(0, Math.max(0, room));
    if (files.length > room) setError(`Bir yere en fazla ${MAX_PHOTOS_PER_PIN} fotoğraf eklenebilir.`);
    setBusy((b) => b + list.length);
    for (const f of list) {
      try {
        const ph = await uploadPhoto(f, upload.ownerId, upload.pinId);
        latest.current = [...latest.current, ph];
        onChange(latest.current);
      } catch {
        setError("Fotoğraf yüklenemedi. Bağlantını kontrol et ya da başka bir fotoğraf dene.");
      } finally {
        setBusy((b) => b - 1);
      }
    }
    if (inputRef.current) inputRef.current.value = "";
  };

  const remove = async (ph: PinPhoto) => {
    if (!onChange || !window.confirm("Bu fotoğraf silinsin mi?")) return;
    setViewIdx(null);
    onChange(latest.current.filter((p) => p.id !== ph.id));
    await removePhotos([ph]).catch(() => {});
  };

  if (!photos.length && !upload) return null;

  return (
    <div className={`pin-photos${compact ? " compact" : ""}`}>
      <div className="photo-grid">
        {photos.map((ph, i) => (
          <button key={ph.id} type="button" className="photo-thumb" onClick={() => setViewIdx(i)} aria-label="Fotoğrafı büyüt">
            {urls[ph.thumb] ? <img src={urls[ph.thumb]} alt="" loading="lazy" /> : <span className="photo-ph" />}
          </button>
        ))}
        {Array.from({ length: busy }, (_, i) => (
          <span key={`b${i}`} className="photo-thumb loading" aria-label="Yükleniyor" />
        ))}
        {upload && photos.length + busy < MAX_PHOTOS_PER_PIN && (
          <label className="photo-add" title="Fotoğraf ekle">
            <input ref={inputRef} type="file" accept="image/*" multiple onChange={(e) => add(e.target.files)} />
            <span>📷</span>
            <small>Ekle</small>
          </label>
        )}
      </div>
      {error && <small className="error">{error}</small>}
      {viewing &&
        createPortal(
        <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setViewIdx(null)}>
          <div className="lightbox-body" onClick={(e) => e.stopPropagation()}>
            {urls[viewing.path] ? (
              <img src={urls[viewing.path]} alt="" />
            ) : (
              <div className="photo-skeleton" style={{ aspectRatio: `${viewing.w} / ${viewing.h}` }} />
            )}
            <div className="lightbox-bar">
              <button type="button" disabled={viewIdx === 0} onClick={() => setViewIdx((i) => (i ?? 0) - 1)} aria-label="Önceki">
                ‹
              </button>
              <span>
                {viewIdx! + 1} / {photos.length}
              </span>
              <button
                type="button"
                disabled={viewIdx === photos.length - 1}
                onClick={() => setViewIdx((i) => (i ?? 0) + 1)}
                aria-label="Sonraki"
              >
                ›
              </button>
              {onChange && upload && (
                <button type="button" className="danger" onClick={() => remove(viewing)}>
                  Sil
                </button>
              )}
              <button type="button" onClick={() => setViewIdx(null)}>
                Kapat
              </button>
            </div>
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
}
