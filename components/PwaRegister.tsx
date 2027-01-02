"use client";

import { useEffect } from "react";
import { setupNative } from "@/lib/native";
import { registerPwa } from "@/lib/pwa";

/** Web'de service worker ve yükleme istemi (lib/pwa.ts), telefon uygulamasında yerel bağlantılar (lib/native.ts). */
export default function PwaRegister() {
  useEffect(() => {
    registerPwa();
    return setupNative();
  }, []);
  return null;
}
