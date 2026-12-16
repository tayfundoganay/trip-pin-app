"use client";

import { useEffect, useMemo, useState } from "react";
import { formatMoney, sumByCurrency, totalIn, tripBudget, tripExpenses, type Rates } from "@/lib/money";
import { formatKm, orderTripPins, routeSummary } from "@/lib/route";
import { countryName } from "@/lib/stats";
import type { ReadyTrip } from "@/lib/readyTrips";
import type { Pin, Trip, TripPlan } from "@/lib/types";
import ReadyTrips, { type ReadyPersonalization } from "./ReadyTrips";
import TripBudget from "./trip/TripBudget";
import TripChecklist from "./trip/TripChecklist";
import TripDocs from "./trip/TripDocs";
import TripReminders from "./trip/TripReminders";
import TripWeather from "./trip/TripWeather";
import TripRoute from "./trip/TripRoute";
import TripShare from "./trip/TripShare";
import TripTimeline from "./trip/TripTimeline";

type Section = "info" | "journal" | "route" | "weather" | "budget" | "list" | "docs" | "reminders" | "share";

const SECTIONS: { id: Section; label: string }[] = [
  { id: "info", label: "Bilgi" },
  { id: "journal", label: "Günlük" },
  { id: "route", label: "Rota" },
  { id: "weather", label: "Hava" },
  { id: "budget", label: "Bütçe" },
  { id: "list", label: "Liste" },
  { id: "docs", label: "Belgeler" },
  { id: "reminders", label: "Hatırlat" },
  { id: "share", label: "Paylaş" },
];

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
  onAddReady: (rt: ReadyTrip, plan: TripPlan) => void;
  /** Hazır rotaların profile göre puanı ve uyarlanmış hâlleri. */
  readyPersonal?: ReadyPersonalization;
  onSelectPin: (id: string) => void;
  /** Başkasının benimle paylaştığı seyahatler: trip id → sahibinin adı. */
  sharedWithMe: Map<string, string>;
  /** Ortak seyahatlerin sahipleri: trip id → kullanıcı id. */
  sharedOwners?: Map<string, string>;
  onLeave: (tripId: string) => void;
  /** Paylaşım için: giriş yapan kullanıcı (yoksa paylaşım kapalı). */
  owner: { id: string; name: string } | null;
  rates: { rates: Rates; date: string } | null;
  displayCurrency: string;
  onDisplayCurrency: (c: string) => void;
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

export default function TripsPanel({
  view,
  onView,
  trips: allTrips,
  pins,
  openTripId,
  onOpen,
  onCreate,
  onUpdate,
  onDelete,
  onLinkPin,
  onComplete,
  onSelectPin,
  readyPreviewId,
  onReadyPreview,
  onAddReady,
  readyPersonal,
  sharedWithMe,
  sharedOwners,
  onLeave,
  owner,
  rates,
  displayCurrency,
  onDisplayCurrency,
}: Props) {
  const [linkPick, setLinkPick] = useState("");
  const [section, setSection] = useState<Section>("info");
  useEffect(() => setSection("info"), [openTripId]);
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
    const own = trips.filter((t) => !sharedWithMe.has(t.id));
    const money = dream
      ? own.map(tripBudget).filter((b): b is { amount: number; currency: string } => !!b)
      : own.flatMap(tripExpenses);
    const byCur = sumByCurrency(money);
    const total = totalIn(byCur, displayCurrency, rates?.rates);
    const dayCount = own.reduce((s, t) => s + (days(t) ?? 0), 0);
    const placeCount = own.reduce((s, t) => s + (pinsByTrip.get(t.id)?.length ?? 0), 0);
    return { count: own.length, byCur, total, dayCount, placeCount };
  }, [trips, pinsByTrip, dream, displayCurrency, rates, sharedWithMe]);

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
          personal={readyPersonal}
          onOpenTrip={(id) => {
            onView("dream");
            onOpen(id);
          }}
        />
      ) : (
        <>

      <div className="stats">
        <div>
          <strong>{totals.count}</strong>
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
              : totals.total != null
                ? formatMoney(totals.total, displayCurrency)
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
            const sharedBy = sharedWithMe.get(t.id);
            const ordered = open ? orderTripPins(t, pins) : [];
            const km = tripPins.length > 1 ? routeSummary(orderTripPins(t, pins), t.travelMode).km : 0;
            const spent = tripExpenses(t);
            const spentTotal = spent.length ? totalIn(sumByCurrency(spent), displayCurrency, rates?.rates) : null;
            // Ortak seyahatte yalnızca aynı seyahatin pinleri bağlanabilir; kendi pinlerin başkasının seyahatine taşınmaz.
            const unlinked = sharedBy ? [] : pins.filter((p) => p.tripId !== t.id && !sharedWithMe.has(p.tripId ?? ""));
            return (
              <li key={t.id} className={`${open ? "selected" : ""}${dream ? " dream" : ""}`}>
                <button type="button" className="trip-row" onClick={() => onOpen(open ? null : t.id)}>
                  <span className="trip-title">{t.title || "Adsız seyahat"}</span>
                  <small className="muted">
                    {dream && !t.startDate && !t.endDate ? "Tarih belli değil" : formatRange(t)}
                    {days(t) ? ` · ${days(t)} gün` : ""}
                    {` · ${tripPins.length} yer`}
                    {km >= 1 ? ` · ${formatKm(km)}` : ""}
                    {spentTotal ? ` · ${formatMoney(spentTotal, displayCurrency)}` : ""}
                  </small>
                  {countries.length > 0 && <small className="trip-countries">{countries.join(", ")}</small>}
                  {sharedBy && <small className="shared-badge">👥 {sharedBy} seninle paylaştı</small>}
                </button>
                {open && (
                  <div className="pin-edit">
                    <div className="trip-sections" role="tablist" aria-label="Seyahat bölümleri">
                      {SECTIONS.filter((x) => x.id !== "share" || owner).map((x) => (
                        <button
                          key={x.id}
                          type="button"
                          role="tab"
                          aria-selected={section === x.id}
                          className={section === x.id ? "on" : ""}
                          onClick={() => setSection(x.id)}
                        >
                          {x.label}
                        </button>
                      ))}
                    </div>

                    {section === "info" && (
                      <>
                        <p className="notice">Haritada yalnızca bu seyahatin yerleri gösteriliyor.</p>
                        {dream && !sharedBy && (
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
                              {unlinked.length > 0 ? "Aşağıdan bir pin seç ya da bu" : "Bu"} seyahat açıkken haritaya tıklayarak yeni yer ekle.
                            </small>
                          )}
                          <ul>
                            {tripPins.map((p) => (
                              <li key={p.id}>
                                <span className={`dot ${p.status}`} />
                                <button type="button" className="link" onClick={() => onSelectPin(p.id)}>
                                  {p.name}
                                </button>
                                {p.photos?.length ? <small className="muted">📷 {p.photos.length}</small> : null}
                                {p.country && <small className="muted">{p.country}</small>}
                                {!sharedBy && (
                                  <button type="button" className="small" onClick={() => onLinkPin(p.id, undefined)} title="Seyahatten çıkar">
                                    Çıkar
                                  </button>
                                )}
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

                        {sharedBy ? (
                          <button
                            type="button"
                            className="danger"
                            onClick={() => window.confirm(`"${t.title}" seyahatinden ayrılmak istiyor musun?`) && onLeave(t.id)}
                          >
                            Seyahatten ayrıl
                          </button>
                        ) : (
                          <button type="button" className="danger" onClick={() => remove(t)}>
                            Seyahati sil
                          </button>
                        )}
                      </>
                    )}
                    {section === "journal" && <TripTimeline trip={t} pins={ordered} onSelectPin={onSelectPin} />}
                    {section === "route" && (
                      <TripRoute trip={t} pins={ordered} onUpdate={(patch) => onUpdate(t.id, patch)} onSelectPin={onSelectPin} />
                    )}
                    {section === "weather" && <TripWeather trip={t} pins={ordered} onUpdate={(patch) => onUpdate(t.id, patch)} />}
                    {section === "docs" && (
                      <TripDocs
                        trip={t}
                        ownerId={owner ? (sharedBy ? (sharedOwners?.get(t.id) ?? null) : owner.id) : null}
                        onUpdate={(patch) => onUpdate(t.id, patch)}
                      />
                    )}
                    {section === "reminders" && <TripReminders trip={t} onUpdate={(patch) => onUpdate(t.id, patch)} />}
                    {section === "budget" && (
                      <TripBudget
                        trip={t}
                        me={owner}
                        owner={owner ? (sharedBy ? { id: sharedOwners?.get(t.id) ?? "owner", name: sharedBy } : owner) : null}
                        onUpdate={(patch) => onUpdate(t.id, patch)}
                        rates={rates}
                        displayCurrency={displayCurrency}
                        onDisplayCurrency={onDisplayCurrency}
                      />
                    )}
                    {section === "list" && <TripChecklist trip={t} onUpdate={(patch) => onUpdate(t.id, patch)} />}
                    {section === "share" &&
                      owner &&
                      (sharedBy ? (
                        <p className="notice">
                          Bu seyahat {sharedBy} tarafından seninle paylaşıldı. Yer, not, fotoğraf, bütçe ve listeyi birlikte düzenleyebilirsiniz;
                          paylaşım ayarlarını seyahatin sahibi yönetir.
                        </p>
                      ) : (
                        <TripShare trip={t} ownerId={owner.id} ownerName={owner.name} />
                      ))}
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
