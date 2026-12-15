"use client";

import { useMemo, useState } from "react";
import { countryName } from "@/lib/stats";
import type { ReadyTrip } from "@/lib/readyTrips";
import type { Pin, Trip } from "@/lib/types";
import ReadyTrips from "./ReadyTrips";

const CURRENCIES = ["TRY", "EUR", "USD", "GBP"];

export type TripView = "done" | "dream" | "ready";

interface Props {
  view: TripView;
  onView: (v: TripView) => void;
  /** Tüm seyahatler; görünüme göre süzülür. */
  trips: Trip[];
  pins: Pin[];
  openTripId: string | null;
  onOpen: (id: string | null) => void;
  onCreate: () => void;
  onUpdate: (id: string, patch: Partial<Trip>) => void;
  onDelete: (id: string) => void;
  onLinkPin: (pinId: string, tripId: string | undefined) => void;
  /** Hayal seyahatini gerçekleşmiş seyahate çevirir. */
  onComplete: (id: string) => void;
  /** Haritada önizlenen hazır rota. */
  readyPreviewId: string | null;
  onReadyPreview: (id: string | null) => void;
  onAddReady: (rt: ReadyTrip) => void;
  onSelectPin: (id: string) => void;
}

export function formatRange(t: Trip) {
  const f = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" });
  if (t.startDate && t.endDate && t.startDate !== t.endDate) return `${f(t.startDate)} – ${f(t.endDate)}`;
  if (t.startDate || t.endDate) return f((t.startDate ?? t.endDate)!);
  return "Tarih yok";
}

function days(t: Trip) {
  if (!t.startDate || !t.endDate) return null;
  const n = Math.round((Date.parse(t.endDate) - Date.parse(t.startDate)) / 86_400_000) + 1;
  return n > 0 ? n : null;
}

function formatMoney(amount: number, currency = "TRY") {
  try {
    return amount.toLocaleString("tr-TR", { style: "currency", currency, maximumFractionDigits: 0 });
  } catch {
    return `${amount} ${currency}`;
  }
}

export default function TripsPanel({ view, onView, trips: allTrips, pins, openTripId, onOpen, onCreate, onUpdate, onDelete, onLinkPin, onComplete, onSelectPin, readyPreviewId, onReadyPreview, onAddReady }: Props) {
  const [linkPick, setLinkPick] = useState("");
  const dream = view === "dream";
  const trips = useMemo(() => allTrips.filter((t) => (t.kind === "dream") === dream), [allTrips, dream]);

  const sorted = useMemo(
    () =>
      [...trips].sort((a, b) =>
        dream
          ? (a.startDate ?? "9999").localeCompare(b.startDate ?? "9999") || a.createdAt.localeCompare(b.createdAt)
          : (b.startDate ?? b.createdAt).localeCompare(a.startDate ?? a.createdAt),
      ),
    [trips, dream],
  );

  const pinsByTrip = useMemo(() => {
    const m = new Map<string, Pin[]>();
    for (const p of pins) if (p.tripId) m.set(p.tripId, [...(m.get(p.tripId) ?? []), p]);
    return m;
  }, [pins]);

  const totals = useMemo(() => {
    const byCur = new Map<string, number>();
    for (const t of trips) if (t.expense) byCur.set(t.currency ?? "TRY", (byCur.get(t.currency ?? "TRY") ?? 0) + t.expense);
    const dayCount = trips.reduce((s, t) => s + (days(t) ?? 0), 0);
    const placeCount = trips.reduce((s, t) => s + (pinsByTrip.get(t.id)?.length ?? 0), 0);
    return { byCur, dayCount, placeCount };
  }, [trips, pinsByTrip]);

  const addedReady = useMemo(
    () => new Map(allTrips.filter((t) => t.templateId).map((t) => [t.templateId!, t.id])),
    [allTrips],
  );

  const remove = (t: Trip) => {
    const n = pinsByTrip.get(t.id)?.length ?? 0;
    const msg = n
      ? `"${t.title}" silinsin mi? Bağlı ${n} pin silinmez, yalnızca seyahatten ayrılır.`
      : `"${t.title}" silinsin mi?`;
    if (window.confirm(msg)) onDelete(t.id);
  };

  return (
    <div className="panel">
      <div className="segmented trip-view" role="tablist" aria-label="Seyahat türü">
        <button type="button" role="tab" aria-selected={view === "done"} className={view === "done" ? "on" : ""} onClick={() => onView("done")}>
          Gittiklerim
        </button>
        <button type="button" role="tab" aria-selected={dream} className={dream ? "on" : ""} onClick={() => onView("dream")}>
          ✨ Hayalimdekiler
        </button>
        <button type="button" role="tab" aria-selected={view === "ready"} className={view === "ready" ? "on" : ""} onClick={() => onView("ready")}>
          🧭 Hazır rotalar
        </button>
      </div>

      {view === "ready" ? (
        <ReadyTrips
          added={addedReady}
          previewId={readyPreviewId}
          onPreview={onReadyPreview}
          onAdd={onAddReady}
          onOpenTrip={(id) => {
            onView("dream");
            onOpen(id);
          }}
        />
      ) : (
        <>

      <div className="stats">
        <div>
          <strong>{trips.length}</strong>
          <span>{dream ? "hayal seyahati" : "seyahat"}</span>
        </div>
        <div>
          <strong>{dream ? totals.placeCount : totals.dayCount}</strong>
          <span>{dream ? "gidilecek yer" : "gün yolda"}</span>
        </div>
        <div>
          <strong className="money">
            {totals.byCur.size === 0
              ? "–"
              : [...totals.byCur].map(([c, a]) => formatMoney(a, c)).join(" + ")}
          </strong>
          <span>{dream ? "bütçe" : "harcama"}</span>
        </div>
      </div>

      <button type="button" className="primary" onClick={onCreate}>
        {dream ? "+ Yeni hayal seyahati ekle" : "+ Yeni seyahat ekle"}
      </button>

      {sorted.length === 0 ? (
        <p className="empty">
          {dream
            ? "Henüz hayal seyahatin yok. Gitmek istediğin bir yolculuğu ekle, gezmek istediğin yerleri bağla; gidince tek tıkla gerçek seyahate çevir."
            : "Henüz seyahat yok. Bir seyahat ekle, tarihlerini ve notlarını yaz, gezdiğin yerleri ona bağla."}
        </p>
      ) : (
        <ul className="trip-list">
          {sorted.map((t) => {
            const tripPins = pinsByTrip.get(t.id) ?? [];
            const countries = [...new Set(tripPins.map((p) => countryName(p)).filter(Boolean))];
            const open = t.id === openTripId;
            const unlinked = pins.filter((p) => p.tripId !== t.id);
            return (
              <li key={t.id} className={`${open ? "selected" : ""}${dream ? " dream" : ""}`}>
                <button type="button" className="trip-row" onClick={() => onOpen(open ? null : t.id)}>
                  <span className="trip-title">{t.title || "Adsız seyahat"}</span>
                  <small className="muted">
                    {dream && !t.startDate && !t.endDate ? "Tarih belli değil" : formatRange(t)}
                    {days(t) ? ` · ${days(t)} gün` : ""}
                    {` · ${tripPins.length} yer`}
                    {t.expense ? ` · ${formatMoney(t.expense, t.currency)}` : ""}
                  </small>
                  {countries.length > 0 && <small className="trip-countries">{countries.join(", ")}</small>}
                </button>
                {open && (
                  <div className="pin-edit">
                    <p className="notice">Haritada yalnızca bu seyahatin yerleri gösteriliyor.</p>
                    {dream && (
                      <button
                        type="button"
                        className="primary complete"
                        onClick={() => {
                          const ok = window.confirm(
                            `"${t.title}" gerçekleşmiş seyahatlerine taşınsın mı? Bağlı ${tripPins.length} yer "Gittim" olarak işaretlenir.`,
                          );
                          if (ok) onComplete(t.id);
                        }}
                      >
                        ✓ Bu seyahate gittim
                      </button>
                    )}
                    <label>
                      Başlık
                      <input value={t.title} onChange={(e) => onUpdate(t.id, { title: e.target.value })} />
                    </label>
                    <div className="row2">
                      <label>
                        {dream ? "Planlanan başlangıç" : "Başlangıç"}
                        <input
                          type="date"
                          value={t.startDate ?? ""}
                          onChange={(e) => onUpdate(t.id, { startDate: e.target.value || undefined })}
                        />
                      </label>
                      <label>
                        {dream ? "Planlanan bitiş" : "Bitiş"}
                        <input
                          type="date"
                          value={t.endDate ?? ""}
                          min={t.startDate}
                          onChange={(e) => onUpdate(t.id, { endDate: e.target.value || undefined })}
                        />
                      </label>
                    </div>
                    <div className="row2">
                      <label>
                        {dream ? "Bütçe" : "Harcama"}
                        <input
                          type="number"
                          min={0}
                          inputMode="decimal"
                          value={t.expense ?? ""}
                          placeholder="0"
                          onChange={(e) => onUpdate(t.id, { expense: e.target.value === "" ? undefined : Number(e.target.value) })}
                        />
                      </label>
                      <label>
                        Para birimi
                        <select value={t.currency ?? "TRY"} onChange={(e) => onUpdate(t.id, { currency: e.target.value })}>
                          {CURRENCIES.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label>
                      {dream ? "Planlar ve notlar" : "Seyahat günlüğü"}
                      <textarea
                        rows={5}
                        value={t.notes ?? ""}
                        placeholder={dream ? "Neler görmek, yemek, yapmak istiyorsun…" : "Neler yaptın, neler yedin, kimlerle tanıştın…"}
                        onChange={(e) => onUpdate(t.id, { notes: e.target.value })}
                      />
                    </label>

                    <div className="trip-pins">
                      <span className="label">
                        {dream ? "Gidilecek yerler" : "Gidilen yerler"} ({tripPins.length})
                      </span>
                      {tripPins.length === 0 && (
                        <small className="muted">
                          Aşağıdan bir pin seç ya da bu seyahat açıkken haritaya tıklayarak yeni yer ekle.
                        </small>
                      )}
                      <ul>
                        {tripPins.map((p) => (
                          <li key={p.id}>
                            <span className={`dot ${p.status}`} />
                            <button type="button" className="link" onClick={() => onSelectPin(p.id)}>
                              {p.name}
                            </button>
                            {p.country && <small className="muted">{p.country}</small>}
                            <button type="button" className="small" onClick={() => onLinkPin(p.id, undefined)} title="Seyahatten çıkar">
                              Çıkar
                            </button>
                          </li>
                        ))}
                      </ul>
                      {unlinked.length > 0 && (
                        <div className="link-pin">
                          <select value={linkPick} onChange={(e) => setLinkPick(e.target.value)}>
                            <option value="">Mevcut bir pini bağla…</option>
                            {unlinked.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                                {p.country ? ` (${p.country})` : ""}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="small"
                            disabled={!linkPick}
                            onClick={() => {
                              onLinkPin(linkPick, t.id);
                              setLinkPick("");
                            }}
                          >
                            Bağla
                          </button>
                        </div>
                      )}
                    </div>

                    <button type="button" className="danger" onClick={() => remove(t)}>
                      Seyahati sil
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
        </>
      )}
    </div>
  );
}
