"use client";

import { useEffect, useState } from "react";
import { setNavigationBar } from "./native";
import { useLocalStorage } from "./storage";

/** "auto": cihazın ayarına uyar. */
export type ThemeMode = "auto" | "light" | "dark";

export const THEME_KEY = "tripPin.theme.v1";

/**
 * Sayfa ilk boyanmadan önce temayı uygulayan küçük betik (layout.tsx'te <head> içine konur);
 * böylece karanlık modda açılışta beyaz parlama olmaz.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var m=JSON.parse(localStorage.getItem("${THEME_KEY}")||'"auto"');var d=m==="dark"||(m!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light";}catch(e){}})();`;

function isInitiallyDark() {
  return typeof document !== "undefined" ? document.documentElement.dataset.theme === "dark" : false;
}

function systemDark() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** Seçilen tema ve şu an karanlık olup olmadığı; <html data-theme> günceller. */
export function useTheme() {
  const [mode, setMode, loaded] = useLocalStorage<ThemeMode>(THEME_KEY, "auto");
  const [sysDark, setSysDark] = useState(systemDark);
  // Kayıtlı tercih okunana kadar açılış betiğinin seçtiği temayı koru.
  const [initial] = useState(isInitiallyDark);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setSysDark(mq.matches);
    const on = () => setSysDark(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const dark = loaded ? mode === "dark" || (mode === "auto" && sysDark) : initial;
  useEffect(() => {
    if (!loaded) return;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0b1220" : "#14213d");
  }, [dark, loaded]);

  useEffect(() => {
    setNavigationBar(dark);
    return () => setNavigationBar(true); // çıkışta koyu giriş ekranına dönülür
  }, [dark]);

  /** Açık → koyu → otomatik sırasıyla değiştirir. */
  const cycle = () => setMode((m) => (m === "light" ? "dark" : m === "dark" ? "auto" : "light"));
  return { mode, dark, setMode, cycle };
}

