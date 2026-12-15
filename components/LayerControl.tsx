"use client";

import { useState } from "react";
import type { MapLayers, PinLayer } from "./MapView";

interface Props {
  layers: MapLayers;
  onChange: (l: MapLayers) => void;
}

const PIN_OPTIONS: { id: PinLayer; label: string }[] = [
  { id: "all", label: "Tümü" },
  { id: "visited", label: "Gittiklerim" },
  { id: "wishlist", label: "Gitmek istediklerim" },
  { id: "none", label: "Gizle" },
];

/** Haritanın sol üstündeki katman seçici. */
export default function LayerControl({ layers, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const set = (patch: Partial<MapLayers>) => onChange({ ...layers, ...patch });
  return (
    <div className={`layer-control${open ? " open" : ""}`}>
      <button type="button" className="layer-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        🗺️ <span>Katmanlar</span>
      </button>
      {open && (
        <div className="layer-panel">
          <label className="layer-row">
            <input type="checkbox" checked={layers.visitedCountries} onChange={(e) => set({ visitedCountries: e.target.checked })} />
            <span className="swatch visited" /> Gezdiğim ülkeler
          </label>
          <label className="layer-row">
            <input type="checkbox" checked={layers.wishCountries} onChange={(e) => set({ wishCountries: e.target.checked })} />
            <span className="swatch wishlist" /> Gitmek istediğim ülkeler
          </label>
          <label className="layer-row">
            <input type="checkbox" checked={layers.heatmap} onChange={(e) => set({ heatmap: e.target.checked })} />
            <span className="swatch heat" /> Isı haritası
          </label>
          <div className="layer-pins">
            <span className="muted">Pinler</span>
            <div className="layer-chips">
              {PIN_OPTIONS.map((o) => (
                <button key={o.id} type="button" className={`chip${layers.pins === o.id ? " on" : ""}`} onClick={() => set({ pins: o.id })}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
