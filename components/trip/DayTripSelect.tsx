"use client";

import type { Pin } from "@/lib/types";

interface Props {
  pin: Pin;
  /** Seçili üs (günübirlikse). */
  baseId?: string;
  /** Üs olabilecek duraklar: bu seyahatte, günübirlik olmayan diğer duraklar. */
  candidates: Pin[];
  onChange: (baseId: string | null) => void;
}

/** Durak kalınan yer mi, yoksa bir üsten gidilip dönülen günübirlik gezi mi? */
export default function DayTripSelect({ pin, baseId, candidates, onChange }: Props) {
  const options = candidates.filter((c) => c.id !== pin.id);
  if (!options.length && !baseId) return null;
  return (
    <span className="daytrip-row">
    <select
      className={`daytrip-pick${baseId ? " on" : ""}`}
      value={baseId ?? ""}
      aria-label={`${pin.name}: kalınan yer mi, günübirlik mi`}
      title="Günübirlik gezi gece saymaz; rota üsten gidip üsse döner"
      onChange={(e) => onChange(e.target.value || null)}
    >
      <option value="">🛏 Kalınan yer</option>
      {options.map((c) => (
        <option key={c.id} value={c.id}>
          ↔ Günübirlik, üs: {c.name}
        </option>
      ))}
    </select>
    </span>
  );
}
