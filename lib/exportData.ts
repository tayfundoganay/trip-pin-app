"use client";

import { CATEGORY_BY_ID } from "./categories";
import type { UserProfile } from "./profile";
import { PRIORITY_LABELS } from "./sorting";
import { supabase } from "./supabase";
import type { Pin, SavedPlan, Trip } from "./types";

export interface ExportInput {
  email?: string;
  displayName?: string;
  profile: UserProfile;
  pins: Pin[];
  trips: Trip[];
  plans: SavedPlan[];
}

function download(name: string, body: string, type: string) {
  const blob = new Blob([body], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const today = () => new Date().toISOString().slice(0, 10);

async function triedDishes(): Promise<string[]> {
  if (supabase) {
    const { data } = await supabase.auth.getUser();
    const v = data.user?.user_metadata?.tried_dishes;
    if (Array.isArray(v)) return v as string[];
  }
  try {
    return JSON.parse(localStorage.getItem("tripPin.triedDishes.v1") ?? "[]") as string[];
  } catch {
    return [];
  }
}

/** Tüm verileri tek bir JSON dosyası olarak indirir (yedek ya da başka yere taşımak için). */
export async function downloadAllJson(input: ExportInput) {
  const data = {
    app: "Trip Pin",
    format: 1,
    exportedAt: new Date().toISOString(),
    account: { email: input.email, displayName: input.displayName },
    profile: input.profile,
    pins: input.pins,
    trips: input.trips,
    plans: input.plans,
    triedDishes: await triedDishes(),
    note: "Fotoğrafların kendisi bu dosyada yok; pinlerdeki photos alanı yalnızca depolama yollarını içerir.",
  };
  download(`trip-pin-verilerim-${today()}.json`, JSON.stringify(data, null, 2), "application/json");
}

function csvCell(v: unknown) {
  const s = v == null ? "" : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Pinleri Excel/Google E-Tablolar'da açılabilen CSV olarak indirir. */
export function downloadPinsCsv(pins: Pin[], trips: Trip[]) {
  const tripName = new Map(trips.map((t) => [t.id, t.title]));
  const head = ["Ad", "İngilizce ad", "Durum", "Tür", "Ülke", "Ülke kodu", "Enlem", "Boylam", "Tarih", "Seyahat", "Puan", "Tekrar giderim", "Öncelik", "Not", "Fotoğraf sayısı", "Eklenme"];
  const rows = pins.map((p) => [
    p.name,
    p.nameEn,
    p.status === "visited" ? "Gittim" : "Gitmek istiyorum",
    p.category ? CATEGORY_BY_ID.get(p.category)?.label : "",
    p.country,
    p.countryCode,
    p.lat.toFixed(6),
    p.lng.toFixed(6),
    p.visitedOn,
    p.tripId ? tripName.get(p.tripId) : "",
    p.status === "visited" ? p.rating : "",
    p.status === "visited" && p.again ? "Evet" : "",
    p.status === "wishlist" && p.priority ? PRIORITY_LABELS[p.priority] : "",
    p.note,
    p.photos?.length ?? 0,
    p.createdAt,
  ]);
  // Başındaki BOM, Excel'in Türkçe karakterleri doğru açması için.
  const body = "﻿" + [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
  download(`trip-pin-pinlerim-${today()}.csv`, body, "text/csv;charset=utf-8");
}
