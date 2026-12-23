"use client";

import { SORT_LABELS, type SortBy } from "@/lib/sorting";

/** Listelerin üstündeki küçük sıralama seçimi. */
export default function SortSelect({
  value,
  onChange,
  hint,
  options = ["date", "added", "name"],
}: {
  value: SortBy;
  onChange: (v: SortBy) => void;
  hint?: string;
  options?: SortBy[];
}) {
  return (
    <div className="sort-row">
      <label>
        <span className="muted">Sırala</span>
        <select value={value} onChange={(e) => onChange(e.target.value as SortBy)} aria-label="Sıralama">
          {options.map((k) => (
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
