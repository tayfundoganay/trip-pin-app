"use client";

import { useEffect, useRef } from "react";
import { CATEGORY_BY_ID } from "@/lib/categories";
import type { GeoResult } from "@/lib/geocode";
import type { Pin, PinStatus } from "@/lib/types";
import DuplicateNotice from "./DuplicateNotice";
import PlaceSearch from "./PlaceSearch";

interface Props {
  /** Seçilen ama henüz pinlenmemiş yer. */
  selected: GeoResult | null;
  onSelect: (r: GeoResult | null) => void;
  onPin: (r: GeoResult, status: PinStatus) => void;
  /** Arama kutusuna girilince (mobilde alttaki paneli indirmek için). */
  onActivate?: () => void;
  /** Açık seyahat henüz yapılmadıysa (yaklaşan ya da hayal) yalnızca gidilecek yer eklenir. */
  wishOnly?: boolean;
  /** Seçilen yer listede zaten varsa o pin. */
  duplicate?: Pin;
  onOpenPin: (id: string) => void;
}

/** Haritanın üstündeki arama: yeri bulur, haritayı oraya götürür, tek dokunuşla pin bırakır. */
export default function MapSearch({ selected, onSelect, onPin, onActivate, wishOnly = false, duplicate, onOpenPin }: Props) {
  const cat = selected?.category ? CATEGORY_BY_ID.get(selected.category) : undefined;
  const boxRef = useRef<HTMLDivElement>(null);

  // Klavye: "/" haritada aramaya odaklanır, Esc açık yer kartını kapatır.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
      if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector(".modal-backdrop")) {
        const input = boxRef.current?.querySelector("input");
        if (!input) return;
        e.preventDefault();
        input.focus();
        input.select();
      } else if (e.key === "Escape" && selected && !document.querySelector(".modal-backdrop")) {
        onSelect(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, onSelect]);

  return (
    <div className="map-search" ref={boxRef} onFocusCapture={onActivate}>
      <PlaceSearch placeholder="🔍 Haritada ara: şehir, ülke, yer…" onSelect={onSelect} />
      <kbd className="kbd-hint" title="Aramaya odaklanmak için / tuşuna bas" aria-hidden>
        /
      </kbd>
      {selected && (
        <div className="map-search-card" role="dialog" aria-label={`${selected.name} için pin`}>
          <div className="msc-head">
            <div className="msc-title">
              <strong>
                {cat && <span aria-hidden>{cat.emoji} </span>}
                {selected.name}
              </strong>
              <small className="muted">{selected.displayName}</small>
            </div>
            <button type="button" className="msc-close" onClick={() => onSelect(null)} aria-label="Kapat">
              ✕
            </button>
          </div>
          {duplicate && <DuplicateNotice pin={duplicate} onOpen={onOpenPin} />}
          {wishOnly ? (
            <>
              <div className="msc-actions">
                <button type="button" className="msc-pin wishlist" onClick={() => onPin(selected, "wishlist")}>
                  ⭐ Gidilecek yer olarak ekle
                </button>
              </div>
              <small className="muted msc-hint">Seyahat bitince bu yer kendiliğinden &quot;Gittim&quot; pinlerine eklenir.</small>
            </>
          ) : (
            <div className="msc-actions">
              <button type="button" className="msc-pin visited" onClick={() => onPin(selected, "visited")}>
                📍 Gittim
              </button>
              <button type="button" className="msc-pin wishlist" onClick={() => onPin(selected, "wishlist")}>
                ⭐ Gitmek istiyorum
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
