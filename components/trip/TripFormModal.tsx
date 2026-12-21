"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Trip } from "@/lib/types";

export type TripFields = Pick<Trip, "title" | "startDate" | "endDate" | "notes">;

interface Props {
  /** "create": yeni seyahat, "edit": var olan seyahatin bilgileri. */
  mode: "create" | "edit";
  initial: TripFields;
  /** Hayal ya da planlanan seyahat: alan adları "Planlanan …" olur. */
  future: boolean;
  /** Notlar "Seyahat günlüğü" mü yoksa "Planlar ve notlar" mı. */
  journal: boolean;
  /** Pencerenin başlığı, ör. "Yeni hayal seyahati". */
  heading: string;
  onSave: (fields: TripFields) => void;
  onClose: () => void;
}

/** Seyahatin başlık, tarih ve notlarını ekrandaki açılır pencerede ekler ya da düzenler. */
export default function TripFormModal({ mode, initial, future, journal, heading, onSave, onClose }: Props) {
  const [title, setTitle] = useState(initial.title);
  const [start, setStart] = useState(initial.startDate ?? "");
  const [end, setEnd] = useState(initial.endDate ?? "");
  const [notes, setNotes] = useState(initial.notes ?? "");
  const titleRef = useRef<HTMLInputElement>(null);
  const endBeforeStart = !!start && !!end && end < start;

  useEffect(() => {
    // Mobilde klavye pencerenin üstünü kapatmasın diye yalnızca masaüstünde başlığa odaklan.
    if (window.matchMedia("(min-width: 761px)").matches) titleRef.current?.select();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    // Pencere açıkken arkadaki sayfa kaymasın.
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const save = () => {
    if (endBeforeStart) return;
    onSave({
      title: title.trim() || initial.title || "Adsız seyahat",
      startDate: start || undefined,
      endDate: end || undefined,
      notes: notes.trim() ? notes : undefined,
    });
  };

  // Kenar çubuğu/alt sayfa kendi katmanını oluşturduğundan pencere body'ye taşınır; böylece üst çubuğu da örter.
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="modal trip-form"
        role="dialog"
        aria-modal="true"
        aria-labelledby="trip-form-title"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="modal-head">
          <h2 id="trip-form-title">{heading}</h2>
          <button type="button" className="modal-close" aria-label="Kapat" onClick={onClose}>
            ✕
          </button>
        </div>
        <label>
          Başlık
          <input ref={titleRef} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="ör. Roma ve Floransa" />
        </label>
        <div className="row2">
          <label>
            {future ? "Planlanan başlangıç" : "Başlangıç"}
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label>
            {future ? "Planlanan bitiş" : "Bitiş"}
            <input type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>
        {endBeforeStart && <p className="error">Bitiş tarihi başlangıçtan önce olamaz.</p>}
        <label>
          {journal ? "Seyahat günlüğü" : "Planlar ve notlar"}
          <textarea
            rows={5}
            value={notes}
            placeholder={journal ? "Neler yaptın, neler yedin, kimlerle tanıştın…" : "Neler görmek, yemek, yapmak istiyorsun…"}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className="primary" disabled={endBeforeStart}>
            {mode === "create" ? "Seyahati ekle" : "Kaydet"}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
