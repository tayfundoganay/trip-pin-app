"use client";

import { useRef } from "react";

export const SIDEBAR_DEFAULT = 390;
const MIN = 300;

function clamp(w: number) {
  const max = Math.max(MIN, Math.min(820, window.innerWidth - 360));
  return Math.round(Math.min(max, Math.max(MIN, w)));
}

interface Props {
  width: number;
  onChange: (w: number) => void;
}

/** Sol panelin sağ kenarı: sürükleyerek genişlik ayarlanır, çift tıklayınca varsayılana döner. Yalnızca masaüstünde görünür. */
export default function SidebarResizer({ width, onChange }: Props) {
  const start = useRef<{ x: number; w: number } | null>(null);

  return (
    <div
      className="sidebar-resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label="Panel genişliği"
      aria-valuenow={width}
      aria-valuemin={MIN}
      tabIndex={0}
      title="Sürükleyerek genişlet · çift tıkla: varsayılan"
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, w: width };
        document.body.classList.add("resizing");
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        onChange(clamp(start.current.w + e.clientX - start.current.x));
      }}
      onPointerUp={() => {
        start.current = null;
        document.body.classList.remove("resizing");
      }}
      onPointerCancel={() => {
        start.current = null;
        document.body.classList.remove("resizing");
      }}
      onDoubleClick={() => onChange(SIDEBAR_DEFAULT)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") onChange(clamp(width - 20));
        else if (e.key === "ArrowRight") onChange(clamp(width + 20));
        else return;
        e.preventDefault();
      }}
    >
      <span />
    </div>
  );
}
