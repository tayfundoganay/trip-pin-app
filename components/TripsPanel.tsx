"use client";

import { useEffect, useMemo, useState } from "react";
import { formatMoney, sumByCurrency, totalIn, tripBudget, tripExpenses, type Rates } from "@/lib/money";
import { formatKm, orderTripPins, tripRoute } from "@/lib/route";
import { countryName } from "@/lib/stats";
import type { ReadyTrip } from "@/lib/readyTrips";
import { countdownText, daysUntil, todayStr, tripStatus } from "@/lib/tripStatus";
import type { HomePlace, Pin, Trip, TripPlan } from "@/lib/types";
import ReadyTrips, { type ReadyPersonalization } from "./ReadyTrips";
import TripBudget from "./trip/TripBudget";
import TripChecklist from "./trip/TripChecklist";
import TripCrew from "./trip/TripCrew";
import { useTripPeople } from "@/lib/sharing";
import { stayLabel, tripStays } from "@/lib/stays";
import { sortTrips, type SortBy } from "@/lib/sorting";
import SortSelect from "./SortSelect";
import { useLocalStorage } from "@/lib/storage";
import { openTasksOf } from "@/lib/tasks";
import TripDocs from "./trip/TripDocs";
import TripReminders from "./trip/TripReminders";
import TripWeather from "./trip/TripWeather";
import TripRoute from "./trip/TripRoute";
import TripShare from "./trip/TripShare";
import TripTimeline from "./trip/TripTimeline";
import TripTips from "./trip/TripTips";
import TripPolls from "./trip/TripPolls";

type Section = "info" | "crew" | "polls" | "journal" | "route" | "tips" | "weather" | "budget" | "list" | "docs" | "reminders" | "share";

const SECTIONS: { id: Section; label: string }[] = [
  { id: "info", label: "Bilgi" },
  { id: "crew", label: "Ekip" },
  { id: "polls", label: "Anket" },
  { id: "journal", label: "Günlük" },
  { id: "route", label: "Rota" },
  { id: "tips", label: "İpuçları" },
  { id: "weather", label: "Hava" },
  { id: "budget", label: "Bütçe" },
  { id: "list", label: "Liste" },
  { id: "docs", label: "Belgeler" },
  { id: "reminders", label: "Hatırlat" },
  { id: "share", label: "Paylaş" },
];

export type TripView = "done" | "upcoming" | "dream" | "ready";

/** Seyahatin hangi sekmede listeleneceği. */
export function viewOf(t: Trip, today = todayStr()): TripView {
  const s = tripStatus(t, today);
  return s === "dream" ? "dream" : s === "done" ? "done" : "upcoming";
}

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
  /** Pinin seyahat içindeki tarihini değiştirmek için. */
  onUpdatePin: (pinId: string, patch: Partial<Pin>) => void;
  /** Profildeki ana şehir: rotalar aksi belirtilmedikçe buradan başlar ve burada biter. */
  home?: HomePlace | null;
  /** Hayal seyahatini gerçekleşmiş seyahate çevirir. */
  onComplete: (id: string) => void;
  /** Hayal seyahatini tarih vererek planlanan seyahate taşır. */
  onPlan: (id: string, startDate: string, endDate?: string) => void;
  /** Seyahate bağlı "gitmek istiyorum" yerlerini "gittim" yapar. */
  onMarkVisited: (id: string) => void;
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
  onUpdatePin,
  home = null,
  onComplete,
  onPlan,
  onMarkVisited,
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
  const [planStart, setPlanStart] = useState("");
  const [planEnd, setPlanEnd] = useState("");
  const [planning, setPlanning] = useState(false);
  useEffect(() => {
    setSection("info");
    setPlanning(false);
  }, [openTripId]);
  // Açık seyahatin ekibi: sahibi ve ortakları (görev dağılımı ve Ekip bölümü için).
  const [crewKey, setCrewKey] = useState(0);
  const openTrip = allTrips.find((t) => t.id === openTripId) ?? null;
  const openOwner = openTrip
    ? sharedWithMe.has(openTrip.id)
      ? { id: sharedOwners?.get(openTrip.id) ?? "owner", name: sharedWithMe.get(openTrip.id)! }
      : owner
    : null;
  const people = useTripPeople(openTrip, openOwner, crewKey);
  const dream = view === "dream";
  const upcoming = view === "upcoming";
  /** Henüz gidilmemiş (hayal ya da planlanan) seyahat görünümü. */
  const future = dream || upcoming;
  const today = todayStr();
  const trips = useMemo(() => allTrips.filter((t) => viewOf(t, today) === view), [allTrips, view, today]);

  const [sortBy, setSortBy] = useLocalStorage<SortBy>("tripPin.tripSort.v1", "date");
  const byDate = useMemo(() => sortTrips(trips, "date", future), [trips, future]);
  const sorted = useMemo(() => (sortBy === "date" ? byDate : sortTrips(trips, sortBy, future)), [byDate, trips, sortBy, future]);

  const pinsByTrip = useMemo(() => {
    const m = new Map<string, Pin[]>();
    for (const p of pins) if (p.tripId) m.set(p.tripId, [...(m.get(p.tripId) ?? []), p]);
    return m;
  }, [pins]);

  const totals = useMemo(() => {
    const own = trips.filter((t) => !sharedWithMe.has(t.id));
    const money = future
      ? own.map(tripBudget).filter((b): b is { amount: number; currency: string } => !!b)
      : own.flatMap(tripExpenses);
    const byCur = sumByCurrency(money);
    const total = totalIn(byCur, displayCurrency, rates?.rates);
    const dayCount = own.reduce((s, t) => s + (days(t) ?? 0), 0);
    const placeCount = own.reduce((s, t) => s + (pinsByTrip.get(t.id)?.length ?? 0), 0);
    return { count: own.length, byCur, total, dayCount, placeCount };
  }, [trips, pinsByTrip, future, displayCurrency, rates, sharedWithMe]);

  // Yaklaşan sekmesindeki en yakın seyahat: yoldaysan "Yolda", değilse kalan gün.
  const nearest = useMemo(() => {
    const t = byDate[0];
    if (!upcoming || !t) return { value: "–", label: "en yakın seyahat" };
    if (tripStatus(t, today) === "ongoing") return { value: "Yolda", label: "şu an seyahattesin" };
    const n = daysUntil((t.startDate ?? t.endDate)!, today);
    return { value: `${n} gün`, label: "en yakın seyahate" };
  }, [byDate, upcoming, today]);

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
        <button type="button" role="tab" aria-selected={upcoming} className={upcoming ? "on" : ""} onClick={() => onView("upcoming")}>
          🗓️ Yaklaşan
        </button>
        <button type="button" role="tab" aria-selected={dream} className={dream ? "on" : ""} onClick={() => onView("dream")}>
          ✨ Hayallerim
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
          <span>{dream ? "hayal seyahati" : upcoming ? "planlanan seyahat" : "seyahat"}</span>
        </div>
        <div>
          {upcoming ? (
            <>
              <strong>{nearest.value}</strong>
              <span>{nearest.label}</span>
            </>
          ) : (
            <>
              <strong>{dream ? totals.placeCount : totals.dayCount}</strong>
              <span>{dream ? "gidilecek yer" : "gün yolda"}</span>
            </>
          )}
        </div>
        <div>
          <strong className="money">
            {totals.byCur.size === 0
              ? "–"
              : totals.total != null
                ? formatMoney(totals.total, displayCurrency)
                : [...totals.byCur].map(([c, a]) => formatMoney(a, c)).join(" + ")}
          </strong>
          <span>{future ? "bütçe" : "harcama"}</span>
        </div>
      </div>

      <button type="button" className="primary" onClick={onCreate}>
        {dream ? "+ Yeni hayal seyahati ekle" : upcoming ? "+ Yeni seyahat planla" : "+ Yeni seyahat ekle"}
      </button>

      {sorted.length === 0 ? (
        <p className="empty">
          {dream
            ? "Henüz hayal seyahatin yok. Gitmek istediğin bir yolculuğu ekle, gezmek istediğin yerleri bağla; tarihi belli olunca tek tıkla planla."
            : upcoming
              ? "Yaklaşan seyahatin yok. Tarihi belli bir yolculuk planla ya da bir hayal seyahatine tarih vererek buraya taşı. Tarihi geçince seyahat kendiliğinden Gittiklerim'e geçer."
              : "Henüz seyahat yok. Bir seyahat ekle, tarihlerini ve notlarını yaz, gezdiğin yerleri ona bağla."}
        </p>
      ) : (
        <>
        {sorted.length > 1 && (
          <SortSelect
            value={sortBy}
            onChange={setSortBy}
            hint={future ? "En yakın tarih üstte, tarihsizler sonda" : "En yeni üstte, tarihsizler sonda"}
          />
        )}
        <ul className="trip-list">
          {sorted.map((t) => {
            const tripPins = pinsByTrip.get(t.id) ?? [];
            const countries = [...new Set(tripPins.map((p) => countryName(p)).filter(Boolean))];
            const open = t.id === openTripId;
            const sharedBy = sharedWithMe.get(t.id);
            const ordered = open ? orderTripPins(t, pins) : [];
            const stays = open ? tripStays(t, ordered) : null;
            const km = tripPins.length ? tripRoute(t, orderTripPins(t, pins), home).km : 0;
            const spent = tripExpenses(t);
            const spentTotal = spent.length ? totalIn(sumByCurrency(spent), displayCurrency, rates?.rates) : null;
            // Ortak seyahatte yalnızca aynı seyahatin pinleri bağlanabilir; kendi pinlerin başkasının seyahatine taşınmaz.
            const unlinked = sharedBy ? [] : pins.filter((p) => p.tripId !== t.id && !sharedWithMe.has(p.tripId ?? ""));
            const status = tripStatus(t, today);
            const countdown = countdownText(t, today);
            const wishLeft = status === "done" ? tripPins.filter((p) => p.status === "wishlist").length : 0;
            return (
              <li key={t.id} className={`${open ? "selected" : ""}${dream ? " dream" : ""}${status === "upcoming" ? " upcoming" : ""}${status === "ongoing" ? " ongoing" : ""}`}>
                <button type="button" className="trip-row" onClick={() => onOpen(open ? null : t.id)}>
                  <span className="trip-title">{t.title || "Adsız seyahat"}</span>
                  <small className="muted">
                    {dream && !t.startDate && !t.endDate ? "Tarih belli değil" : formatRange(t)}
                    {days(t) ? ` · ${days(t)} gün` : ""}
                    {` · ${tripPins.length} yer`}
                    {km >= 1 ? ` · ${formatKm(km)}` : ""}
                    {spentTotal ? ` · ${formatMoney(spentTotal, displayCurrency)}` : ""}
                  </small>
                  {countdown && <small className={`trip-countdown ${status}`}>{countdown}</small>}
                  {countries.length > 0 && <small className="trip-countries">{countries.join(", ")}</small>}
                  {sharedBy && <small className="shared-badge">👥 {sharedBy} seninle paylaştı</small>}
                </button>
                {open && (
                  <div className="pin-edit">
                    <div className="trip-sections" role="tablist" aria-label="Seyahat bölümleri">
                      {SECTIONS.filter((x) => (x.id !== "share" && x.id !== "crew" && x.id !== "polls") || owner).map((x) => (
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
                        {(status === "upcoming" || status === "ongoing") && <TripPrep trip={t} placeCount={tripPins.length} meId={owner?.id} />}
                        {wishLeft > 0 && (
                          <button type="button" className="primary complete" onClick={() => onMarkVisited(t.id)}>
                            ✓ Bağlı {wishLeft} yeri &quot;Gittim&quot; olarak işaretle
                          </button>
                        )}
                        {dream && !sharedBy && !planning && (
                          <button
                            type="button"
                            className="primary"
                            onClick={() => {
                              setPlanStart(t.startDate && t.startDate > today ? t.startDate : "");
                              setPlanEnd(t.endDate && t.endDate > today ? t.endDate : "");
                              setPlanning(true);
                            }}
                          >
                            📅 Planla, tarih ver
                          </button>
                        )}
                        {dream && !sharedBy && planning && (
                          <div className="plan-move">
                            <div className="row2">
                              <label>
                                Başlangıç
                                <input type="date" value={planStart} min={today} onChange={(e) => setPlanStart(e.target.value)} />
                              </label>
                              <label>
                                Bitiş
                                <input type="date" value={planEnd} min={planStart || today} onChange={(e) => setPlanEnd(e.target.value)} />
                              </label>
                            </div>
                            <div className="row-actions">
                              <button
                                type="button"
                                className="primary"
                                disabled={!planStart}
                                onClick={() => {
                                  onPlan(t.id, planStart, planEnd && planEnd >= planStart ? planEnd : undefined);
                                  setPlanning(false);
                                }}
                              >
                                Yaklaşan seyahatlere taşı
                              </button>
                              <button type="button" className="small" onClick={() => setPlanning(false)}>
                                Vazgeç
                              </button>
                            </div>
                          </div>
                        )}
                        {dream && !sharedBy && !planning && (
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
                            {future ? "Planlanan başlangıç" : "Başlangıç"}
                            <input
                              type="date"
                              value={t.startDate ?? ""}
                              onChange={(e) => onUpdate(t.id, { startDate: e.target.value || undefined })}
                            />
                          </label>
                          <label>
                            {future ? "Planlanan bitiş" : "Bitiş"}
                            <input
                              type="date"
                              value={t.endDate ?? ""}
                              min={t.startDate}
                              onChange={(e) => onUpdate(t.id, { endDate: e.target.value || undefined })}
                            />
                          </label>
                        </div>
                        <label>
                          {future && status !== "ongoing" ? "Planlar ve notlar" : "Seyahat günlüğü"}
                          <textarea
                            rows={5}
                            value={t.notes ?? ""}
                            placeholder={future && status !== "ongoing" ? "Neler görmek, yemek, yapmak istiyorsun…" : "Neler yaptın, neler yedin, kimlerle tanıştın…"}
                            onChange={(e) => onUpdate(t.id, { notes: e.target.value })}
                          />
                        </label>

                        <div className="trip-pins">
                          <span className="label">
                            {future ? "Gidilecek yerler" : "Gidilen yerler"} ({tripPins.length})
                          </span>
                          {tripPins.length === 0 && (
                            <small className="muted">
                              {unlinked.length > 0 ? "Aşağıdan bir pin seç ya da bu" : "Bu"} seyahat açıkken haritada bir yere dokunup çıkan karttan yeni yer ekle.
                            </small>
                          )}
                          {ordered.length > 1 && (t.startDate || t.endDate) && (
                            <small className="muted">Her yere hangi gün vardığını seç; bir sonraki yere geçene kadar orada kalmış sayılırsın.</small>
                          )}
                          <ul className="trip-pin-days">
                            {ordered.map((p) => (
                              <li key={p.id}>
                                <span className={`dot ${p.status}`} />
                                <span className="trip-pin-name">
                                  <button type="button" className="link" onClick={() => onSelectPin(p.id)}>
                                    {p.name}
                                  </button>
                                  {p.country && <small className="muted"> · {p.country}</small>}
                                  {p.photos?.length ? <small className="muted"> · 📷 {p.photos.length}</small> : null}
                                  {stays?.get(p.id) && <small className="stay-label">{stayLabel(stays.get(p.id)!)}</small>}
                                </span>
                                <span className="pin-actions">
                                {(() => {
                                  // Varış günü yoksa fotoğrafın çekim tarihinden öner (seyahat aralığındaysa).
                                  if (p.visitedOn) return null;
                                  const d = (p.photos ?? [])
                                    .map((x) => x.takenOn)
                                    .filter((x): x is string => !!x && (!t.startDate || x >= t.startDate) && (!t.endDate || x <= t.endDate))
                                    .sort()[0];
                                  if (!d) return null;
                                  return (
                                    <button
                                      type="button"
                                      className="small photo-date"
                                      title="Fotoğrafın çekim tarihi"
                                      onClick={() => {
                                        onUpdatePin(p.id, { visitedOn: d });
                                        if (t.pinOrder?.length) onUpdate(t.id, { pinOrder: undefined });
                                      }}
                                    >
                                      📷 {new Date(`${d}T00:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short" })}
                                    </button>
                                  );
                                })()}
                                <input
                                  type="date"
                                  className="pin-day"
                                  aria-label={`${p.name} varış günü`}
                                  title="Varış günü"
                                  value={p.visitedOn ?? ""}
                                  min={t.startDate}
                                  max={t.endDate}
                                  onChange={(e) => {
                                    onUpdatePin(p.id, { visitedOn: e.target.value || undefined });
                                    // Rota elle sıralandıysa tarih sırasına dön.
                                    if (t.pinOrder?.length) onUpdate(t.id, { pinOrder: undefined });
                                  }}
                                />
                                {!sharedBy && (
                                  <button type="button" className="small" onClick={() => onLinkPin(p.id, undefined)} title="Seyahatten çıkar">
                                    Çıkar
                                  </button>
                                )}
                                </span>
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
                      <TripRoute trip={t} pins={ordered} home={home} onUpdate={(patch) => onUpdate(t.id, patch)} onSelectPin={onSelectPin} />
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
                    {section === "list" && (
                      <TripChecklist
                        trip={t}
                        onUpdate={(patch) => onUpdate(t.id, patch)}
                        people={people}
                        me={owner}
                        docOwnerId={owner ? (sharedBy ? (sharedOwners?.get(t.id) ?? null) : owner.id) : null}
                      />
                    )}
                    {section === "crew" && owner && (
                      <TripCrew
                        trip={t}
                        people={people}
                        meId={owner.id}
                        isOwner={!sharedBy}
                        ownerId={sharedBy ? (sharedOwners?.get(t.id) ?? "") : owner.id}
                        onChanged={() => setCrewKey(Date.now())}
                        onOpenShare={() => setSection("share")}
                      />
                    )}
                    {section === "polls" && owner && (sharedBy ? sharedOwners?.get(t.id) : owner.id) && (
                      <TripPolls
                        trip={t}
                        onUpdate={(patch) => onUpdate(t.id, patch)}
                        me={owner}
                        ownerId={(sharedBy ? sharedOwners?.get(t.id) : owner.id)!}
                        people={people}
                      />
                    )}
                    {section === "tips" && <TripTips pins={ordered} />}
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
        </>
      )}
        </>
      )}
    </div>
  );
}

/** Yaklaşan seyahat için hazırlık özeti: bavul, yapılacaklar, belgeler, bütçe, sıradaki hatırlatma. */
function TripPrep({ trip, placeCount, meId }: { trip: Trip; placeCount: number; meId?: string }) {
  const myTasks = openTasksOf(trip, meId);
  const pack = (trip.checklist ?? []).filter((c) => c.list === "pack");
  const todo = (trip.checklist ?? []).filter((c) => c.list === "todo");
  const budget = tripBudget(trip);
  const now = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  const nowStr = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}T${p(now.getHours())}:${p(now.getMinutes())}`;
  const next = (trip.reminders ?? [])
    .filter((r) => !r.done && r.at >= nowStr)
    .sort((a, b) => a.at.localeCompare(b.at))[0];
  const count = (xs: { done: boolean }[]) => (xs.length ? `${xs.filter((x) => x.done).length}/${xs.length}` : "–");
  const fmtAt = (at: string) =>
    new Date(at).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="trip-prep">
      <strong>{countdownText(trip) ?? "Hazırlık"}</strong>
      <ul>
        <li>
          <span>🧳 Bavul</span>
          <b>{count(pack)}</b>
        </li>
        <li>
          <span>✅ Yapılacaklar</span>
          <b>{count(todo)}</b>
        </li>
        <li>
          <span>📄 Belgeler</span>
          <b>{trip.documents?.length ?? 0}</b>
        </li>
        <li>
          <span>📍 Gidilecek yer</span>
          <b>{placeCount}</b>
        </li>
        <li>
          <span>💰 Bütçe</span>
          <b>{budget ? formatMoney(budget.amount, budget.currency) : "–"}</b>
        </li>
      </ul>
      {myTasks.length > 0 && (
        <small className="muted">
          👤 Sana {myTasks.length} görev düştü: {myTasks.slice(0, 2).map((x) => x.text).join(", ")}
          {myTasks.length > 2 ? "…" : ""}
        </small>
      )}
      {next && (
        <small className="muted">
          ⏰ Sıradaki hatırlatma: {fmtAt(next.at)} · {next.text}
        </small>
      )}
    </div>
  );
}
