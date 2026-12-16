// Derlenen service worker'a sürüm damgası basar: her yayında eski uygulama önbelleği temizlenir.
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const file = "out/sw.js";
if (existsSync(file)) {
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  writeFileSync(file, readFileSync(file, "utf8").replaceAll('"__BUILD__"', JSON.stringify(stamp)));
}
