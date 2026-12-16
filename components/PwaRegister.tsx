"use client";

import { useEffect } from "react";
import { registerPwa } from "@/lib/pwa";

/** Service worker kaydı ve yükleme istemi (bkz. lib/pwa.ts). */
export default function PwaRegister() {
  useEffect(() => registerPwa(), []);
  return null;
}
