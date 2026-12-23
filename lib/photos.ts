"use client";

import { useEffect, useState } from "react";
import { newId } from "./storage";
import { supabase } from "./supabase";
import { readPhotoDate } from "./exif";
import type { PinPhoto } from "./types";

/** Fotoğraflar özel bir Storage kovasında; yalnızca sahibi, ortak düzenleyenler ve paylaşım bağlantısı görür. */
export const PHOTO_BUCKET = "trip-photos";
/** Bir pine eklenebilecek en fazla fotoğraf. */
export const MAX_PHOTOS_PER_PIN = 8;

// Ücretsiz planda depolama 1 GB: büyük fotoğraf ~250 KB, önizleme ~25 KB olacak şekilde küçültülür.
const FULL_SIDE = 1600;
const FULL_QUALITY = 0.78;
const THUMB_SIDE = 360;
const THUMB_QUALITY = 0.7;

async function loadBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function resize(src: ImageBitmap | HTMLImageElement, maxSide: number, quality: number) {
  const sw = "naturalWidth" in src ? src.naturalWidth : src.width;
  const sh = "naturalHeight" in src ? src.naturalHeight : src.height;
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, w, h);
  return new Promise<{ blob: Blob; w: number; h: number }>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve({ blob: b, w, h }) : reject(new Error("encode"))), "image/jpeg", quality),
  );
}

/**
 * Fotoğrafı küçültüp yükler. ownerId: pinin sahibi (birlikte düzenlenen seyahatte seyahat sahibi).
 * EXIF bilgileri (konum dahil) yeniden kodlamada atılır.
 */
export async function uploadPhoto(file: File, ownerId: string, pinId: string): Promise<PinPhoto> {
  if (!supabase) throw new Error("no-supabase");
  // Çekim tarihi yeniden kodlamada kaybolmadan önce okunur (konum gibi diğer EXIF bilgileri saklanmaz).
  const takenOn = await readPhotoDate(file);
  const bmp = await loadBitmap(file);
  const full = await resize(bmp, FULL_SIDE, FULL_QUALITY);
  const thumb = await resize(bmp, THUMB_SIDE, THUMB_QUALITY);
  if ("close" in bmp) bmp.close();
  const id = newId();
  const path = `${ownerId}/${pinId}/${id}.jpg`;
  const thumbPath = `${ownerId}/${pinId}/${id}_t.jpg`;
  const store = supabase.storage.from(PHOTO_BUCKET);
  const opts = { contentType: "image/jpeg", cacheControl: "31536000", upsert: false };
  const a = await store.upload(path, full.blob, opts);
  if (a.error) throw a.error;
  const b = await store.upload(thumbPath, thumb.blob, opts);
  if (b.error) {
    await store.remove([path]);
    throw b.error;
  }
  return { id, path, thumb: thumbPath, w: full.w, h: full.h, ...(takenOn ? { takenOn } : {}) };
}

export async function removePhotos(photos: PinPhoto[]) {
  if (!supabase || photos.length === 0) return;
  await supabase.storage.from(PHOTO_BUCKET).remove(photos.flatMap((p) => [p.path, p.thumb]));
}

// İmzalı adresler bir saat geçerli; sayfa açıkken tekrar istenmemesi için önbelleğe alınır.
const urlCache = new Map<string, { url: string; until: number }>();
const SIGN_SECONDS = 3600;

/** Verilen Storage yolları için imzalı adresler (hook dışında, ör. tuvale çizim için). Alınamayanlar sonuçta yer almaz. */
export async function signedPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  if (!supabase || !paths.length) return out;
  const now = Date.now();
  const missing: string[] = [];
  for (const p of paths) {
    const c = urlCache.get(p);
    if (c && c.until > now) out[p] = c.url;
    else missing.push(p);
  }
  if (!missing.length) return out;
  const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(missing, SIGN_SECONDS);
  const until = Date.now() + (SIGN_SECONDS - 120) * 1000;
  for (const d of data ?? []) {
    if (d.signedUrl && d.path) {
      urlCache.set(d.path, { url: d.signedUrl, until });
      out[d.path] = d.signedUrl;
    }
  }
  return out;
}

/** Verilen Storage yolları için görüntülenebilir (imzalı) adresler. */
export function usePhotoUrls(paths: string[]) {
  const key = paths.join("|");
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!supabase || !key) {
      setUrls({});
      return;
    }
    const list = key.split("|");
    const now = Date.now();
    const known: Record<string, string> = {};
    const missing: string[] = [];
    for (const p of list) {
      const c = urlCache.get(p);
      if (c && c.until > now) known[p] = c.url;
      else missing.push(p);
    }
    setUrls(known);
    if (!missing.length) return;
    let cancelled = false;
    supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls(missing, SIGN_SECONDS)
      .then(({ data }) => {
        if (cancelled || !data) return;
        const until = Date.now() + (SIGN_SECONDS - 120) * 1000;
        const add: Record<string, string> = {};
        for (const d of data) {
          if (d.signedUrl && d.path) {
            urlCache.set(d.path, { url: d.signedUrl, until });
            add[d.path] = d.signedUrl;
          }
        }
        setUrls((u) => ({ ...u, ...add }));
      });
    return () => {
      cancelled = true;
    };
  }, [key]);
  return urls;
}
