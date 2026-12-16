"use client";

import { useState } from "react";
import { PIN_CATEGORIES, type CategoryFilter } from "@/lib/categories";
import type { MapLayers, PinLayer } from "@/lib/mapConfig";

interface Props {
  layers: MapLayers;
  onChange: (l: MapLayers) => void;
  /** Menü açılınca (mobilde alttaki paneli indirmek için). */
  onOpen?: () => void;
}

const PIN_OPTIONS: { id: PinLayer; label: string }[] = [
  { id: "all", label: "Tümü" },
  { id: "visited", label: "Gittiklerim" },
  { id: "wishlist", label: "Gitmek istediklerim" },
  { id: "none", label: "Gizle" },
];

/** Haritanın sol üstündeki katman seçici. */
export default function LayerControl({ layers, onChange, onOpen }: Props) {
  const [open, setOpen] = useState(false);
  const set = (patch: Partial<MapLayers>) => onChange({ ...layers, ...patch });
  const cats: CategoryFilter = layers.categories ?? [];
  const toggleCat = (c: CategoryFilter[number]) =>
    set({ categories: cats.includes(c) ? cats.filter((x) => x !== c) : [...cats, c] });
  return (
    <div className={`layer-control${open ? " open" : ""}`}>
      <button
        type="button"
        className="layer-toggle"
        onClick={() => {
          if (!open) onOpen?.();
          setOpen(!open);
        }}
        aria-expanded={open}
      >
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
          <div className="layer-pins">
            <span className="muted">Pin türleri</span>
            <div className="layer-chips">
              <button type="button" className={`chip${cats.length === 0 ? " on" : ""}`} onClick={() => set({ categories: [] })}>
                Hepsi
              </button>
              {PIN_CATEGORIES.map((c) => (
                <button key={c.id} type="button" className={`chip${cats.includes(c.id) ? " on" : ""}`} onClick={() => toggleCat(c.id)} title={c.label}>
                  {c.emoji} {c.label}
                </button>
              ))}
              <button type="button" className={`chip${cats.includes("none") ? " on" : ""}`} onClick={() => toggleCat("none")}>
                Kategorisiz
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
