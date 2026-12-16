"use client";

import { useState } from "react";
import { DOC_ACCEPT, DOC_KINDS, formatSize, guessKind, MAX_DOCS, openDoc, removeDocs, uploadDoc } from "@/lib/docs";
import type { Trip, TripDoc } from "@/lib/types";

interface Props {
  trip: Trip;
  /** Seyahatin sahibi (belge onun klasörüne yazılır); null: giriş yapılmamış. */
  ownerId: string | null;
  onUpdate: (patch: Partial<Trip>) => void;
}

const kindOf = (d: TripDoc) => DOC_KINDS.find((k) => k.id === d.kind) ?? DOC_KINDS[DOC_KINDS.length - 1];

/** Bilet, rezervasyon, vize gibi belgeler (Supabase Storage, yalnızca sahip ve ortaklar erişir). */
export default function TripDocs({ trip, ownerId, onUpdate }: Props) {
  const docs = trip.documents ?? [];
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!ownerId)
    return <p className="notice">Belgeler hesabında saklanır; eklemek için giriş yapmalısın.</p>;

  const save = (list: TripDoc[]) => onUpdate({ documents: list });

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    const room = MAX_DOCS - docs.length;
    const picked = [...files].slice(0, Math.max(0, room));
    if (!picked.length) {
      setError(`Bir seyahate en fazla ${MAX_DOCS} belge eklenebilir.`);
      return;
    }
    let list = docs;
    for (const [i, f] of picked.entries()) {
      setBusy(`Yükleniyor ${i + 1}/${picked.length}…`);
      try {
        const d = await uploadDoc(ownerId, trip.id, f, guessKind(f.name));
        list = [...list, d];
        save(list);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Yüklenemedi.");
        break;
      }
    }
    setBusy(null);
  };

  const open = async (d: TripDoc, download = false) => {
    setError(null);
    try {
      await openDoc(d, download);
    } catch {
      setError(navigator.onLine ? "Belge açılamadı. Tekrar dene." : "Çevrimdışısın: belgeler internet varken açılabilir. Önemli belgeleri telefonuna da indir.");
    }
  };

  const remove = (d: TripDoc) => {
    if (!window.confirm(`"${d.name}" silinsin mi?`)) return;
    save(docs.filter((x) => x.id !== d.id));
    removeDocs([d.path]).catch(() => {});
  };

  const patch = (id: string, p: Partial<TripDoc>) => save(docs.map((d) => (d.id === id ? { ...d, ...p } : d)));

  const sorted = [...docs].sort(
    (a, b) => DOC_KINDS.findIndex((k) => k.id === a.kind) - DOC_KINDS.findIndex((k) => k.id === b.kind) || a.addedAt.localeCompare(b.addedAt),
  );

  return (
    <div className="docs">
      <small className="muted">
        Uçak bileti, otel rezervasyonu, vize gibi belgeleri ekle (PDF, fotoğraf ya da Wallet kartı, en fazla 10 MB). Yalnızca sen ve seyahatin
        ortakları görebilir; salt okunur bağlantıda paylaşılmaz.
      </small>
      <label className={`doc-add${busy ? " busy" : ""}`}>
        <input type="file" accept={DOC_ACCEPT} multiple disabled={!!busy} onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
        <span>📎</span>
        <strong>{busy ?? "Belge ekle"}</strong>
      </label>
      {error && <p className="error">{error}</p>}
      {sorted.length > 0 && (
        <ul className="doc-list">
          {sorted.map((d) => {
            const k = kindOf(d);
            return (
              <li key={d.id}>
                <button type="button" className="doc-open" onClick={() => open(d)} title="Aç">
                  <span className="doc-icon">{k.icon}</span>
                  <span className="doc-name">
                    {d.name}
                    <small className="muted">
                      {d.type === "application/pdf" ? "PDF" : d.type.split("/")[1]?.toUpperCase()} · {formatSize(d.size)}
                    </small>
                  </span>
                </button>
                <div className="doc-meta">
                  <select value={d.kind} onChange={(e) => patch(d.id, { kind: e.target.value as TripDoc["kind"] })} aria-label="Belge türü">
                    {DOC_KINDS.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.icon} {x.label}
                      </option>
                    ))}
                  </select>
                  <input
                    value={d.note ?? ""}
                    maxLength={80}
                    placeholder="Not (PNR, koltuk…)"
                    onChange={(e) => patch(d.id, { note: e.target.value || undefined })}
                    aria-label="Not"
                  />
                  <button type="button" className="small" onClick={() => open(d, true)} title="İndir">
                    ⬇
                  </button>
                  <button type="button" className="small" onClick={() => remove(d)} aria-label="Sil">
                    ✕
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
