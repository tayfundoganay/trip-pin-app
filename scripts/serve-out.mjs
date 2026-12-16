// Uçtan uca testler için out/ klasörünü sunan küçük statik sunucu (bağımlılıksız).
// NEXT_PUBLIC_BASE_PATH ayarlıysa (ör. /trip-pin-app) site o alt yolda sunulur, GitHub Pages'teki gibi.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const port = Number(process.argv[2] ?? 4173);
const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");
const root = join(process.cwd(), "out");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
};

async function file(path) {
  try {
    const s = await stat(path);
    if (s.isDirectory()) return file(join(path, "index.html"));
    return path;
  } catch {
    return null;
  }
}

createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
  if (base) {
    if (p === "/" || p === "") {
      res.writeHead(302, { location: `${base}/` }).end();
      return;
    }
    if (!p.startsWith(base)) {
      res.writeHead(404).end();
      return;
    }
    p = p.slice(base.length) || "/";
  }
  const found = await file(join(root, normalize(p).replace(/^(\.\.[/\\])+/, "")));
  if (!found) {
    const nf = await file(join(root, "404.html"));
    res.writeHead(404, { "content-type": TYPES[".html"] }).end(nf ? await readFile(nf) : "Bulunamadı");
    return;
  }
  res.writeHead(200, { "content-type": TYPES[extname(found)] ?? "application/octet-stream" }).end(await readFile(found));
}).listen(port, "127.0.0.1", () => console.log(`out/ http://127.0.0.1:${port}${base}/`));
