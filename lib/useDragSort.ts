"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

/**
 * Listede sürükle-bırak sıralama (fare ve dokunmatik). Tutamaçtan basılı tutup sürükleyince liste canlı olarak
 * yeniden dizilir, bırakınca onCommit yeni sırayla çağrılır. Klavyede tutamaç odaktayken ↑/↓ ile taşınır.
 * Sürüklenen öğeler `data-drag-id` taşımalıdır (itemProps); listede başka satırlar (ev, dönüş) olabilir.
 */
export function useDragSort<T extends { id: string }>(items: T[], onCommit: (ids: string[]) => void) {
  const [preview, setPreview] = useState<string[] | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const listRef = useRef<HTMLElement | null>(null);
  const live = useRef<string[] | null>(null);

  const ids = items.map((x) => x.id);
  const byId = new Map(items.map((x) => [x.id, x]));
  // Sürükleme sırasında liste değişirse (ör. eşzamanlı düzenleme) eksik/yeni öğeleri tolere et.
  const view = preview
    ? [...preview.filter((id) => byId.has(id)), ...ids.filter((id) => !preview.includes(id))].map((id) => byId.get(id)!)
    : items;

  const finish = (commit: boolean) => {
    const next = live.current;
    live.current = null;
    setDragId(null);
    setPreview(null);
    if (commit && next && next.join() !== ids.join()) onCommit(next);
  };

  const onMove = (y: number) => {
    const cur = live.current;
    const list = listRef.current;
    if (!cur || !dragId || !list) return;
    const els = [...list.querySelectorAll<HTMLElement>("[data-drag-id]")].filter((el) => el.dataset.dragId !== dragId);
    let at = 0;
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (y > r.top + r.height / 2) at++;
    }
    const rest = cur.filter((id) => id !== dragId);
    rest.splice(at, 0, dragId);
    if (rest.join() !== cur.join()) {
      live.current = rest;
      setPreview(rest);
    }
  };

  const handleProps = (id: string) => ({
    role: "button" as const,
    tabIndex: 0,
    className: "drag-handle",
    title: "Basılı tutup sürükle",
    "aria-label": "Sürükleyerek sırala (klavyede ↑ ↓)",
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      live.current = ids;
      setPreview(ids);
      setDragId(id);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (dragId === id) onMove(e.clientY);
    },
    onPointerUp: () => dragId === id && finish(true),
    onPointerCancel: () => dragId === id && finish(false),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const d = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
      if (!d) return;
      e.preventDefault();
      const i = ids.indexOf(id);
      const j = i + d;
      if (j < 0 || j >= ids.length) return;
      const next = [...ids];
      [next[i], next[j]] = [next[j], next[i]];
      onCommit(next);
      // Taşınan öğenin tutamacında odak kalsın.
      requestAnimationFrame(() =>
        listRef.current?.querySelector<HTMLElement>(`[data-drag-id="${CSS.escape(id)}"] .drag-handle`)?.focus(),
      );
    },
  });

  const itemProps = (id: string) => ({
    "data-drag-id": id,
    "data-dragging": dragId === id ? "" : undefined,
  });

  const setList = (el: HTMLElement | null) => {
    listRef.current = el;
  };

  return { view, listRef: setList, handleProps, itemProps, dragging: dragId !== null };
}
