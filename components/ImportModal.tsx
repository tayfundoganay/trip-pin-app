"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { countryAt } from "@/lib/games/geo";
import { ImportError, MAX_IMPORT, missingById, placesToPins, readImportFile, type ImportFile } from "@/lib/importPins";
import type { Pin, PinStatus, SavedPlan, Trip } from "@/lib/types";

interface Props {
  userId: string | null;
  pins: Pin[];
  trips: Trip[];
  plans: SavedPlan[];
  onAdd: (add: { pins: Pin[]; trips?: Trip[]; plans?: SavedPlan[] }) => void;
  onClose: () => void;
}

/** Yedekten geri yükleme ve başka uygulamalardan pin alma. Dosya cihazda okunur; onaylanmadan bir şey eklenmez. */
export default function ImportModal({ userId, pins, trips, plans, onAdd, onClose }: Props) {
  const [file, setFile] = useState<ImportFile | null>(null);
  const [status, setStatus] = useState<PinStatus>("visited");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pick = async (f?: File) => {
    setFile(null);
    setError(null);
    setResult(null);
    if (!f) return;
    try {
      const parsed = await readImportFile(f, userId);
      if (parsed.kind === "places" && !parsed.places.length) throw new ImportError("Bu dosyada konumu olan bir yer bulunamadı.");
      setFile(parsed);
    } catch (e) {
      setError(e instanceof ImportError ? e.message : "Dosya okunamadı.");
    }
  };

  const fresh =
    file?.kind === "backup" ? { pins: missingById(pins, file.pins), trips: missingById(trips, file.trips), plans: missingById(plans, file.plans) } : null;
  const freshCount = fresh ? fresh.pins.length + fresh.trips.length + fresh.plans.length : 0;
  const undecided = file?.kind === "places" && file.places.some((p) => !p.status);

  const add = async () => {
    if (!file) return;
    setBusy(true);
    if (fresh) {
      onAdd(fresh);
      setResult(`${fresh.pins.length} pin, ${fresh.trips.length} seyahat ve ${fresh.plans.length} plan geri yüklendi.`);
    } else if (file.kind === "places") {
      const r = await placesToPins(file.places, pins, status, countryAt);
      onAdd({ pins: r.pins });
      setResult(`${r.pins.length} pin eklendi${r.duplicates ? `, zaten listende olan ${r.duplicates} yer atlandı` : ""}.`);
    }
    setFile(null);
    setBusy(false);
  };

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal trip-form" role="dialog" aria-modal="true" aria-labelledby="import-title">
        <div className="modal-head">
          <h2 id="import-title">Dosyadan içe aktar</h2>
          <button type="button" className="modal-close" aria-label="Kapat" onClick={onClose}>
            ✕
          </button>
        </div>
        <p className="hint">
          Trip Pin yedeğini (JSON) geri yükle ya da CSV, KML (Google My Maps) veya GPX dosyasındaki yerleri pin olarak ekle. Dosya bu cihazda okunur.
        </p>
        <label className="photo-pick">
          Dosya seç
          <input type="file" accept=".json,.csv,.kml,.gpx,.kmz" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        {error && <p className="error">{error}</p>}
        {result && (
          <p className="notice" role="status">
            ✓ {result}
          </p>
        )}
        {fresh && (
          <p>
            {freshCount
              ? `Eklenecek: ${fresh.pins.length} pin, ${fresh.trips.length} seyahat, ${fresh.plans.length} plan. Şu anki kayıtlarının üzerine yazılmaz.`
              : "Bu yedekteki her şey zaten hesabında var."}
          </p>
        )}
        {file?.kind === "places" && (
          <>
            <p>
              {file.places.length} yer bulundu{file.noCoords ? `, konumu olmayan ${file.noCoords} kayıt atlanacak` : ""}.
              {file.places.length > MAX_IMPORT && ` Bir seferde en fazla ${MAX_IMPORT} yer eklenir.`}
            </p>
            <ul className="import-preview muted">
              {file.places.slice(0, 5).map((p, i) => (
                <li key={i}>{p.name}</li>
              ))}
              {file.places.length > 5 && <li>…</li>}
            </ul>
            {undecided && (
              <div className="filter" role="group" aria-label="Yerlerin durumu">
                <button type="button" className={status === "visited" ? "on" : ""} aria-pressed={status === "visited"} onClick={() => setStatus("visited")}>
                  📍 Gittim
                </button>
                <button type="button" className={status === "wishlist" ? "on" : ""} aria-pressed={status === "wishlist"} onClick={() => setStatus("wishlist")}>
                  ⭐ Gitmek istiyorum
                </button>
              </div>
            )}
          </>
        )}
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onClose}>
            {result ? "Kapat" : "Vazgeç"}
          </button>
          {!result && (
            <button type="button" className="primary" disabled={!file || busy || (!!fresh && !freshCount)} onClick={add}>
              {busy ? "Ekleniyor…" : fresh ? "Geri yükle" : "Pinleri ekle"}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
