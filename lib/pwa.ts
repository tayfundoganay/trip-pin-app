"use client";

import { useEffect, useState } from "react";
import { isNative } from "./native";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferredPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Service worker'ı kaydeder (yalnızca yayındaki derlemede) ve "Ana ekrana ekle" istemini yakalar. */
export function registerPwa() {
  // Telefon uygulamasında dosyalar zaten paketin içinde: service worker ve "ana ekrana ekle" gerekmez.
  if (typeof window === "undefined" || isNative()) return;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    notify();
  });
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker
    .register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/` })
    .then(() => navigator.serviceWorker.ready)
    .then((reg) => {
      // Service worker devreye girmeden önce yüklenen dosyaları da önbelleğe aldır.
      const urls = performance
        .getEntriesByType("resource")
        .map((e) => e.name)
        .filter((u) => u.startsWith(location.origin + BASE_PATH) || u.startsWith("https://tiles.openfreemap.org/"));
      reg.active?.postMessage({ type: "cache-urls", urls: [...new Set(urls)] });
    })
    .catch(() => {});
}

export const isStandalone = () =>
  typeof window !== "undefined" &&
  (isNative() || window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);

export const isIos = () => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);

/** Tarayıcı yükleme istemi sunuyorsa `install` fonksiyonu döner. */
export function useInstallPrompt() {
  const [, force] = useState(0);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    setInstalled(isStandalone());
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  const install = deferredPrompt
    ? async () => {
        const p = deferredPrompt!;
        await p.prompt();
        const { outcome } = await p.userChoice;
        if (outcome === "accepted") deferredPrompt = null;
        notify();
      }
    : null;
  return { install, installed };
}

/** Tarayıcının çevrimiçi olup olmadığı. */
export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(navigator.onLine);
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
    };
  }, []);
  return online;
}
