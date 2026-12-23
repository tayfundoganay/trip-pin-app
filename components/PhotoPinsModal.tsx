"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { findDuplicatePin } from "@/lib/duplicatePin";
import { readPhotoMeta } from "@/lib/exif";
import { reverseGeocode, type GeoResult } from "@/lib/geocode";
import { groupPhotos, type LocatedPhoto, type PhotoGroup } from "@/lib/photoPins";
import { MAX_PHOTOS_PER_PIN, uploadPhoto } from "@/lib/photos";
import { newId } from "@/lib/storage";
import type { Pin, PinPhoto } from "@/lib/types";

interface Props {
  /** Aynı yerin yeniden eklenmesini önlemek için. */
  existing: Pin[];
  tripId?: string;
  /** Fotoğrafların yükleneceği klasör; null ise yalnızca pin eklenir. */
  photoOwner: string | null;
  onAdd: (pins: Pin[]) => void;
  onClose: () => void;
}

interface Suggestion extends PhotoGroup {
  id: string;
  preview: string;
  /** undefined: ad aranıyor. */
  place?: GeoResult | null;
  name: string;
  checked: boolean;
  duplicate: boolean;
}

/** Nominatim saniyede en fazla bir istek kabul eder. */
const GEOCODE_GAP_MS = 1100;

/** Fotoğraflardaki konumdan pin önerir; kullanıcı onaylamadan pin eklenmez. */
export default function PhotoPinsModal({ existing, tripId, photoOwner, onAdd, onClose }: Props) {
  const [items, setItems] = useState<Suggestion[]>([]);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const run = useRef(0);
  const previews = useRef<string[]>([]);

  const dropPreviews = () => {
    previews.current.forEach((u) => URL.revokeObjectURL(u));
    previews.current = [];
  };
  useEffect(
    () => () => {
      run.current++;
      dropPreviews();
    },
    [],
  );
  const working = !!busy;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !working && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, working]);

  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    const me = ++run.current;
    dropPreviews();
    setItems([]);
    setInfo("Fotoğraflar okunuyor…");
    const located: LocatedPhoto[] = [];
    for (const file of [...files]) {
      const m = await readPhotoMeta(file);
      if (m.lat != null && m.lng != null) located.push({ file, lat: m.lat, lng: m.lng, takenOn: m.date });
    }
    if (me !== run.current) return;
    const missing = files.length - located.length;
    setInfo(
      !located.length
        ? "Bu fotoğraflarda konum bilgisi yok. Telefonun fotoğrafı paylaşırken konumu çıkarmış olabilir; pini aramadan ekleyebilirsin."
        : missing
          ? `${missing} fotoğrafta konum bilgisi yok, onlar atlandı.`
          : null,
    );
    const list = groupPhotos(located).map((g): Suggestion => {
      const preview = URL.createObjectURL(g.photos[0].file);
      previews.current.push(preview);
      return { ...g, id: newId(), preview, name: "", checked: true, duplicate: false };
    });
    setItems(list);
    for (const [i, s] of list.entries()) {
      if (i) await new Promise((r) => setTimeout(r, GEOCODE_GAP_MS));
      if (me !== run.current) return;
      const place = await reverseGeocode(s.lat, s.lng, 18);
      if (me !== run.current) return;
      const duplicate = !!place && !!findDuplicatePin(place, existing);
      setItems((all) =>
        all.map((x) => (x.id === s.id ? { ...x, place, name: x.name || place?.name || "", duplicate, checked: x.checked && !duplicate } : x)),
      );
    }
  };

  const patch = (id: string, p: Partial<Suggestion>) => setItems((all) => all.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const chosen = items.filter((x) => x.checked);
  const searching = items.some((x) => x.place === undefined);

  const add = async () => {
    const pins: Pin[] = [];
    let failed = 0;
    const total = photoOwner ? chosen.reduce((n, s) => n + Math.min(s.photos.length, MAX_PHOTOS_PER_PIN), 0) : 0;
    let done = 0;
    setBusy("Ekleniyor…");
    for (const s of chosen) {
      const id = newId();
      const photos: PinPhoto[] = [];
      if (photoOwner) {
        for (const p of s.photos.slice(0, MAX_PHOTOS_PER_PIN)) {
          setBusy(`Fotoğraflar yükleniyor: ${++done} / ${total}`);
          try {
            photos.push(await uploadPhoto(p.file, photoOwner, id));
          } catch {
            failed++;
          }
        }
      }
      const name = s.name.trim() || "Yeni yer";
      pins.push({
        id,
        name,
        ...(s.place?.nameEn && s.place.name === name ? { nameEn: s.place.nameEn } : {}),
        lat: s.lat,
        lng: s.lng,
        status: "visited",
        ...(s.place?.category ? { category: s.place.category } : {}),
        country: s.place?.country,
        countryCode: s.place?.countryCode,
        visitedOn: s.takenOn,
        tripId,
        ...(photos.length ? { photos } : {}),
        createdAt: new Date().toISOString(),
      });
    }
    onAdd(pins);
    setBusy(null);
    if (!failed) return onClose();
    dropPreviews();
    setItems([]);
    setInfo(`Pinler eklendi ama ${failed} fotoğraf yüklenemedi; pinin düzenleme alanından yeniden ekleyebilirsin.`);
  };

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal trip-form" role="dialog" aria-modal="true" aria-labelledby="photo-pins-title">
        <div className="modal-head">
          <h2 id="photo-pins-title">Fotoğraflardan pin ekle</h2>
          <button type="button" className="modal-close" aria-label="Kapat" onClick={onClose} disabled={!!busy}>
            ✕
          </button>
        </div>
        <p className="hint">
          Konum ve tarih fotoğrafın içinden bu cihazda okunur. Yer adını bulmak için yalnızca koordinat sorulur
          {photoOwner ? "; fotoğraflar sen onaylayınca pine yüklenir." : ". Fotoğrafların da pine eklenmesi için giriş yapmalısın."}
        </p>
        <label className="photo-pick">
          Fotoğraf seç
          <input type="file" accept="image/jpeg,image/*" multiple disabled={!!busy} onChange={(e) => pick(e.target.files)} />
        </label>
        {info && <p className="notice" role="status">{info}</p>}
        {items.length > 0 && (
          <ul className="photo-pin-list">
            {items.map((s) => (
              <li key={s.id}>
                <input
                  type="checkbox"
                  checked={s.checked}
                  disabled={!!busy}
                  onChange={(e) => patch(s.id, { checked: e.target.checked })}
                  aria-label={`${s.name || "Yer"} eklensin`}
                />
                <img src={s.preview} alt="" />
                <div>
                  <input
                    value={s.name}
                    disabled={!!busy}
                    placeholder={s.place === undefined ? "Yer adı aranıyor…" : "Yer adı bulunamadı, sen yaz"}
                    aria-label="Yer adı"
                    onChange={(e) => patch(s.id, { name: e.target.value })}
                  />
                  <small className="muted">
                    {[
                      s.place?.country,
                      s.takenOn && new Date(`${s.takenOn}T00:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" }),
                      s.photos.length > 1 && `${s.photos.length} fotoğraf`,
                      s.duplicate && "zaten listende",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onClose} disabled={!!busy}>
            Vazgeç
          </button>
          <button type="button" className="primary" onClick={add} disabled={!chosen.length || !!busy || searching}>
            {busy ?? (searching ? "Yer adları aranıyor…" : `${chosen.length || ""} pin ekle`.trim())}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
