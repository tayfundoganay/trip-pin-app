"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";

const MOBILE = "(max-width: 760px)";

function isTextField(el: Element | null): el is HTMLElement {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) {
    // Tarih/saat alanları klavye değil seçici açar: panel boyutu değişmesin (seçici kapanmasın).
    return !["checkbox", "radio", "button", "submit", "range", "color", "file", "date", "datetime-local", "time", "month", "week"].includes(el.type);
  }
  return (el as HTMLElement).isContentEditable === true;
}

/**
 * Mobilde alttan açılan panelde bir yazı alanına girilince (klavye açılır) panel tam yüksekliğe çıkar
 * ve alan, klavyenin üstünde kalan görünür bölgeye kaydırılır. Dönen değer: şu an yazılıyor mu.
 */
export function useSheetKeyboard(ref: RefObject<HTMLElement | null>) {
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const sheet = ref.current;
    if (!sheet) return;
    const mq = window.matchMedia(MOBILE);
    const vv = window.visualViewport;
    let timer = 0;

    // Klavyenin kapladığı yükseklik (iOS'ta sayfa küçülmez, klavye üstüne biner).
    const updateInset = () => {
      const kb = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      document.documentElement.style.setProperty("--kb-inset", `${Math.round(kb)}px`);
    };

    const reveal = (el: HTMLElement) => {
      const box = sheet.getBoundingClientRect();
      const visibleBottom = vv ? vv.height + vv.offsetTop : window.innerHeight;
      const top = box.top + 36; // tutamak payı
      const bottom = Math.min(box.bottom, visibleBottom) - 12;
      const r = el.getBoundingClientRect();
      if (r.top >= top && r.bottom <= bottom) return;
      const room = Math.max(0, bottom - top - r.height);
      sheet.scrollBy({ top: r.top - top - room / 3, behavior: "smooth" });
    };

    const onFocusIn = (e: FocusEvent) => {
      if (!mq.matches || !isTextField(e.target as Element)) return;
      const el = e.target as HTMLElement;
      setTyping(true);
      window.clearTimeout(timer);
      // Klavye ve panel geçişi bitince kaydır.
      timer = window.setTimeout(() => {
        updateInset();
        reveal(el);
      }, 320);
    };
    const onFocusOut = () => {
      window.clearTimeout(timer);
      // Bir alandan diğerine geçerken panel inip kalkmasın.
      timer = window.setTimeout(() => {
        if (!isTextField(document.activeElement) || !sheet.contains(document.activeElement)) {
          setTyping(false);
          document.documentElement.style.setProperty("--kb-inset", "0px");
        }
      }, 120);
    };
    const onViewport = () => {
      if (!sheet.contains(document.activeElement) || !isTextField(document.activeElement)) return;
      updateInset();
      reveal(document.activeElement as HTMLElement);
    };

    sheet.addEventListener("focusin", onFocusIn);
    sheet.addEventListener("focusout", onFocusOut);
    vv?.addEventListener("resize", onViewport);
    return () => {
      window.clearTimeout(timer);
      sheet.removeEventListener("focusin", onFocusIn);
      sheet.removeEventListener("focusout", onFocusOut);
      vv?.removeEventListener("resize", onViewport);
    };
  }, [ref]);

  return typing;
}

/** Mobilde mi (alttan panel düzeni)? Olay anında okunur. */
export function isMobileLayout() {
  return typeof window !== "undefined" && window.matchMedia(MOBILE).matches;
}

const subscribeMobile = (cb: () => void) => {
  const mq = window.matchMedia(MOBILE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/** Mobil düzen açık mı? Ekran boyutu değişince güncellenir. */
export function useMobileLayout() {
  return useSyncExternalStore(subscribeMobile, isMobileLayout, () => false);
}

export type SheetState = "closed" | "open" | "full";

/**
 * Alttaki panelin tutamağı parmakla sürüklenir: aşağı çekince panel iner (harita genişler),
 * yukarı çekince açılır, daha da yukarı çekince tam ekran olur. Bırakınca en yakın duruma oturur;
 * hızlı bir fiske de yönüne göre bir sonraki duruma geçirir. Dokunup bırakmak (sürüklemeden) aç/kapa yapar.
 */
export function useSheetDrag(
  sheetRef: RefObject<HTMLElement | null>,
  onChange: (s: SheetState) => void,
  openRatio: number,
) {
  const drag = useRef<{ startY: number; startH: number; lastY: number; lastT: number; v: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  const heights = () => {
    const sheet = sheetRef.current!;
    const H = sheet.parentElement?.clientHeight ?? window.innerHeight;
    return { closed: CLOSED_PX, open: Math.round(H * openRatio), full: H };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const sheet = sheetRef.current;
    if (!sheet || !window.matchMedia(MOBILE).matches || (e.pointerType === "mouse" && e.button !== 0)) return;
    drag.current = { startY: e.clientY, startH: sheet.getBoundingClientRect().height, lastY: e.clientY, lastT: e.timeStamp, v: 0, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    const sheet = sheetRef.current;
    if (!d || !sheet) return;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.abs(dy) < 6) return;
    if (!d.moved) {
      d.moved = true;
      sheet.classList.add("dragging");
    }
    const dt = Math.max(1, e.timeStamp - d.lastT);
    d.v = 0.7 * ((e.clientY - d.lastY) / dt) + 0.3 * d.v; // px/ms, + aşağı
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    const h = heights();
    sheet.style.height = `${Math.min(h.full, Math.max(h.closed, d.startH - dy))}px`;
  };

  const finish = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    const sheet = sheetRef.current;
    drag.current = null;
    if (!d || !sheet) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!d.moved) return; // dokunup bırakma: onClick aç/kapa yapar
    suppressClick.current = true;
    const cur = sheet.getBoundingClientRect().height;
    const h = heights();
    const order: SheetState[] = ["closed", "open", "full"];
    let next: SheetState;
    if (Math.abs(d.v) > 0.45) {
      // Fiske: yönüne göre bir sonraki durak
      const pos = order.reduce((best, s) => (Math.abs(h[s] - d.startH) < Math.abs(h[best] - d.startH) ? s : best), "open" as SheetState);
      const i = order.indexOf(pos) + (d.v > 0 ? -1 : 1);
      next = order[Math.max(0, Math.min(order.length - 1, i))];
      // Uzun bir çekişte birden fazla durak geçildiyse en yakın olanı kullan
      if (d.v > 0 && cur < h[next]) next = cur < (h.closed + h.open) / 2 ? "closed" : next;
      if (d.v < 0 && cur > h[next]) next = cur > (h.open + h.full) / 2 ? "full" : next;
    } else {
      next = order.reduce((best, s) => (Math.abs(h[s] - cur) < Math.abs(h[best] - cur) ? s : best), "open" as SheetState);
    }
    // Sürüklenen yükseklikten hedefe yumuşak geçiş: satır içi yüksekliği bir kare sonra kaldır.
    sheet.classList.remove("dragging");
    requestAnimationFrame(() => {
      sheet.style.height = "";
    });
    onChange(next);
  };

  const onClickCapture = (e: React.MouseEvent) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      e.preventDefault();
      e.stopPropagation();
    }
  };

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: finish,
    onPointerCancel: finish,
    onClickCapture,
  };
}

/** Kapalı panelde görünen şerit (tutamak) yüksekliği; CSS'teki değerle aynı. */
const CLOSED_PX = 44;
