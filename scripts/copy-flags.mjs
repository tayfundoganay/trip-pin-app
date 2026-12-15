// Bayrak bilmece için bayrak SVG'lerini (flag-icons, MIT) public/flags altına kopyalar.
// Böylece bayraklar sitenin kendisinden yüklenir; çalışma anında başka bir sunucuya istek atılmaz.
import { cpSync, mkdirSync } from "node:fs";

mkdirSync("public/flags", { recursive: true });
cpSync("node_modules/flag-icons/flags/4x3", "public/flags", { recursive: true });
