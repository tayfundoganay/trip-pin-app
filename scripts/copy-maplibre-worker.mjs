// MapLibre web worker dosyasını public/ altına kopyalar.
// MapLibre worker adresini çalışma anında hesapladığı için paketleyici bu dosyayı kendisi çıkarmıyor.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public", { recursive: true });
copyFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "public/maplibre-gl-worker.mjs");
