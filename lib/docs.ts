"use client";

import { newId } from "./storage";
import { supabase } from "./supabase";
import type { TripDoc, TripDocKind } from "./types";

const BUCKET = "trip-docs";
export const MAX_DOC_BYTES = 10 * 1024 * 1024;
export const MAX_DOCS = 20;

export const DOC_KINDS: { id: TripDocKind; label: string; icon: string }[] = [
  { id: "flight", label: "Uçak / ulaşım bileti", icon: "✈️" },
  { id: "stay", label: "Konaklama", icon: "🏨" },
  { id: "ticket", label: "Etkinlik / müze bileti", icon: "🎟️" },
  { id: "visa", label: "Vize / pasaport", icon: "🛂" },
  { id: "insurance", label: "Sigorta", icon: "🛡️" },
  { id: "other", label: "Diğer", icon: "📄" },
];

const EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "application/vnd.apple.pkpass": "pkpass",
};

export const DOC_ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.pkpass," + Object.keys(EXT).join(",");

/** Dosya türü boş gelirse (bazı telefonlar) uzantıdan bul. */
function mimeOf(file: File) {
  if (file.type && EXT[file.type]) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const hit = Object.entries(EXT).find(([, e]) => e === ext || (ext === "jpeg" && e === "jpg"));
  return hit?.[0] ?? null;
}

/** Tahmini belge türü: dosya adına göre. */
export function guessKind(name: string): TripDocKind {
  const n = name.toLocaleLowerCase("tr");
  if (/(boarding|flight|uçuş|ucus|bilet|ticket|pnr|e-?ticket|pkpass|thy|pegasus|ajet)/.test(n)) return /(müze|museum|konser|concert)/.test(n) ? "ticket" : "flight";
  if (/(hotel|otel|booking|airbnb|reservation|rezervasyon|konaklama)/.test(n)) return "stay";
  if (/(visa|vize|passport|pasaport)/.test(n)) return "visa";
  if (/(insurance|sigorta|poliçe|police)/.test(n)) return "insurance";
  return "other";
}

/** Belgeyi Storage'a yükler. ownerId: seyahatin sahibi (ortak seyahatte sahibinin klasörüne yazılır). */
export async function uploadDoc(ownerId: string, tripId: string, file: File, kind: TripDocKind): Promise<TripDoc> {
  if (!supabase) throw new Error("Belgeler için giriş yapmalısın.");
  const type = mimeOf(file);
  if (!type) throw new Error("Bu dosya türü desteklenmiyor. PDF, JPEG, PNG, HEIC ya da Wallet kartı (pkpass) yükleyebilirsin.");
  if (file.size > MAX_DOC_BYTES) throw new Error("Dosya 10 MB'tan büyük olamaz.");
  const id = newId();
  const path = `${ownerId}/${tripId}/${id}.${EXT[type]}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: type, upsert: false });
  if (error) {
    if (/bucket not found/i.test(error.message)) throw new Error("Belge deposu yok: Supabase'de 006_social_travel.sql çalıştırılmalı.");
    throw new Error("Yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.");
  }
  return { id, name: file.name.slice(0, 120), path, size: file.size, type, kind, addedAt: new Date().toISOString() };
}

/**
 * Belgeyi yeni sekmede açar. Açılır pencere engellenmesin diye sekme hemen açılır,
 * 5 dakikalık imzalı adres gelince yönlendirilir.
 */
export async function openDoc(doc: TripDoc, download = false) {
  if (!supabase) return;
  const w = download ? null : window.open("", "_blank");
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(doc.path, 300, download ? { download: doc.name } : undefined);
  if (error || !data) {
    w?.close();
    throw new Error("Belge açılamadı.");
  }
  if (w) w.location.href = data.signedUrl;
  else window.location.href = data.signedUrl;
}

export async function removeDocs(paths: string[]) {
  if (!supabase || !paths.length) return;
  await supabase.storage.from(BUCKET).remove(paths);
}

export function formatSize(n: number) {
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}
