"use client";

import { useMemo, useState } from "react";
import { countryName } from "@/lib/stats";
import type { Pin, Trip } from "@/lib/types";

const CURRENCIES = ["TRY", "EUR", "USD", "GBP"];

interface Props {
  trips: Trip[];
  pins: Pin[];
  openTripId: string | null;
  onOpen: (id: string | null) => void;
  onCreate: () => void;
  onUpdate: (id: string, patch: Partial<Trip>) => void;
  onDelete: (id: string) => void;
  onLinkPin: (pinId: string, tripId: string | undefined) => void;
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

export default function TripsPanel({ trips, pins, openTripId, onOpen, onCreate, onUpdate, onDelete, onLinkPin, onSelectPin }: Props) {
  const [linkPick, setLinkPick] = useState("");

  const sorted = useMemo(
    () =>
      [...trips].sort((a, b) => (b.startDate ?? b.createdAt).localeCompare(a.startDate ?? a.createdAt)),
    [trips],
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
    return { byCur, dayCount };
  }, [trips]);

  const remove = (t: Trip) => {
    const n = pinsByTrip.get(t.id)?.length ?? 0;
    const msg = n
      ? `"${t.title}" silinsin mi? Bağlı ${n} pin silinmez, yalnızca seyahatten ayrılır.`
      : `"${t.title}" silinsin mi?`;
    if (window.confirm(msg)) onDelete(t.id);
  };

  return (
    <div className="panel">
      <div className="stats">
        <div>
          <strong>{trips.length}</strong>
          <span>seyahat</span>
        </div>
        <div>
          <strong>{totals.dayCount}</strong>
          <span>gün yolda</span>
        </div>
        <div>
          <strong className="money">
            {totals.byCur.size === 0
              ? "–"
              : [...totals.byCur].map(([c, a]) => formatMoney(a, c)).join(" + ")}
          </strong>
          <span>harcama</span>
        </div>
      </div>

      <button type="button" className="primary" onClick={onCreate}>
        + Yeni seyahat ekle
      </button>

      {sorted.length === 0 ? (
        <p className="empty">
          Henüz seyahat yok. Bir seyahat ekle, tarihlerini ve notlarını yaz, gezdiğin yerleri ona bağla.
        </p>
      ) : (
        <ul className="trip-list">
          {sorted.map((t) => {
            const tripPins = pinsByTrip.get(t.id) ?? [];
            const countries = [...new Set(tripPins.map((p) => countryName(p)).filter(Boolean))];
            const open = t.id === openTripId;
            const unlinked = pins.filter((p) => p.tripId !== t.id);
            return (
              <li key={t.id} className={open ? "selected" : ""}>
                <button type="button" className="trip-row" onClick={() => onOpen(open ? null : t.id)}>
                  <span className="trip-title">{t.title || "Adsız seyahat"}</span>
                  <small className="muted">
                    {formatRange(t)}
                    {days(t) ? ` · ${days(t)} gün` : ""}
                    {` · ${tripPins.length} yer`}
                    {t.expense ? ` · ${formatMoney(t.expense, t.currency)}` : ""}
                  </small>
                  {countries.length > 0 && <small className="trip-countries">{countries.join(", ")}</small>}
                </button>
                {open && (
                  <div className="pin-edit">
                    <p className="notice">Haritada yalnızca bu seyahatin yerleri gösteriliyor.</p>
                    <label>
                      Başlık
                      <input value={t.title} onChange={(e) => onUpdate(t.id, { title: e.target.value })} />
                    </label>
                    <div className="row2">
                      <label>
                        Başlangıç
                        <input
                          type="date"
                          value={t.startDate ?? ""}
                          onChange={(e) => onUpdate(t.id, { startDate: e.target.value || undefined })}
                        />
                      </label>
                      <label>
                        Bitiş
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
                        Harcama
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
                      Seyahat günlüğü
                      <textarea
                        rows={5}
                        value={t.notes ?? ""}
                        placeholder="Neler yaptın, neler yedin, kimlerle tanıştın…"
                        onChange={(e) => onUpdate(t.id, { notes: e.target.value })}
                      />
                    </label>

                    <div className="trip-pins">
                      <span className="label">Gidilen yerler ({tripPins.length})</span>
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
    </div>
  );
}
