"use client";

import { SORT_LABELS, type SortBy } from "@/lib/sorting";

/** Listelerin üstündeki küçük sıralama seçimi. */
export default function SortSelect({ value, onChange, hint }: { value: SortBy; onChange: (v: SortBy) => void; hint?: string }) {
  return (
    <div className="sort-row">
      <label>
        <span className="muted">Sırala</span>
        <select value={value} onChange={(e) => onChange(e.target.value as SortBy)} aria-label="Sıralama">
          {(Object.keys(SORT_LABELS) as SortBy[]).map((k) => (
            <option key={k} value={k}>
              {SORT_LABELS[k]}
            </option>
          ))}
        </select>
      </label>
      {value === "date" && hint && <small className="muted">{hint}</small>}
    </div>
  );
}
