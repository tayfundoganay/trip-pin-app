"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { formatMoney, sumByCurrency, totalIn, tripBudget, tripExpenses, type Rates } from "@/lib/money";
import { formatKm, orderTripPins, tripRoute } from "@/lib/route";
import { countryName } from "@/lib/stats";
import type { GeoResult } from "@/lib/geocode";
import type { ReadyTrip } from "@/lib/readyTrips";
import { countdownText, daysUntil, todayStr, tripStatus } from "@/lib/tripStatus";
import { formatRange, tripDays, viewOf, type TripView } from "@/lib/tripView";
import type { HomePlace, Pin, Trip, TripPlan } from "@/lib/types";
import ReadyTrips, { type ReadyPersonalization } from "./ReadyTrips";
import { useTripPeople } from "@/lib/sharing";
import { sortTrips, type SortBy } from "@/lib/sorting";
import Flag from "./Flag";
import SortSelect from "./SortSelect";
import { useLocalStorage } from "@/lib/storage";
import { newTripFor } from "@/lib/tripActions";
import TripDetail, { PLAN_ONLY, type Section } from "./trip/TripDetail";
import TripInfo from "./trip/TripInfo";
import TripFormModal, { type TripFields } from "./trip/TripFormModal";

interface Props {
  view: TripView;
  onView: (v: TripView) => void;
  /** Tüm seyahatler; görünüme göre süzülür. */
  trips: Trip[];
  pins: Pin[];
  openTripId: string | null;
  onOpen: (id: string | null) => void;
  /** Açılır penceredeki formdan yeni seyahat oluşturur. */
  onCreate: (fields: TripFields) => void;
  onUpdate: (id: string, patch: Partial<Trip>) => void;
  onDelete: (id: string) => void;
  onLinkPin: (pinId: string, tripId: string | undefined) => void;
  /** Aramadan seçilen yeri seyahate yeni durak olarak ekler. */
  onAddPlace: (r: GeoResult, tripId: string) => void;
  /** Pinin seyahat içindeki tarihini değiştirmek için. */
  onUpdatePin: (pinId: string, patch: Partial<Pin>) => void;
  /** Profildeki ana şehir: rotalar aksi belirtilmedikçe buradan başlar ve burada biter. */
  home?: HomePlace | null;
  /** Profilde seçilen diller (yerel ipuçlarında "orada anlaşabilir misin?" için). */
  spokenLanguages?: string[];
  homeCountry?: string;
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
  onAddPlace,
  onUpdatePin,
  home = null,
  spokenLanguages,
  homeCountry,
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
  /** Açık form: yeni seyahat ya da düzenlenen seyahatin id'si. */
  const [form, setForm] = useState<{ mode: "create"; draft: Trip } | { mode: "edit"; id: string } | null>(null);
  const closeForm = useCallback(() => setForm(null), []);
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
  // Seyahat Gittiklerim'e geçtiyse planlama bölümü açık kalmasın.
  useEffect(() => {
    if (!future && PLAN_ONLY.has(section)) setSection("info");
  }, [future, section]);
  const today = todayStr();
  const trips = useMemo(() => allTrips.filter((t) => viewOf(t, today) === view), [allTrips, view, today]);

  const [sortBy, setSortBy] = useLocalStorage<SortBy>("tripPin.tripSort.v1", "date");
  const byDate = useMemo(() => sortTrips(trips, "date", future), [trips, future]);
  const sorted = useMemo(() => (sortBy === "date" ? byDate : sortTrips(trips, sortBy, future)), [byDate, trips, sortBy, future]);

  const tripTitle = useMemo(() => new Map(allTrips.map((t) => [t.id, t.title || "Adsız seyahat"])), [allTrips]);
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
    const dayCount = own.reduce((s, t) => s + (tripDays(t) ?? 0), 0);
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

      <button type="button" className="primary" onClick={() => setForm({ mode: "create", draft: newTripFor(view) })}>
        {dream ? "+ Yeni hayal seyahati ekle" : upcoming ? "+ Yeni seyahat planla" : "+ Yeni seyahat ekle"}
      </button>

      {sorted.length === 0 ? (
        <p className="empty">
          {dream
            ? "Henüz hayal seyahatin yok. Gitmek istediğin bir yolculuğu ekle, gezmek istediğin yerleri bağla; tarihi belli olunca tek tıkla planla."
            : upcoming
              ? "Yaklaşan seyahatin yok. Tarihi belli bir yolculuk planla ya da bir hayal seyahatine tarih vererek buraya taşı. Tarihi geçince seyahat kendiliğinden Gittiklerim'e, gidilecek yerleri de \"Gittim\" pinlerine geçer."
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
            // Ülke adı → kodu (bayrak için); aynı ülke bir kez.
            const countries = new Map(tripPins.map((p) => [countryName(p), p.countryCode] as const).filter(([n]) => !!n));
            const open = t.id === openTripId;
            const sharedBy = sharedWithMe.get(t.id);
            const ordered = open ? orderTripPins(t, pins) : [];
            const km = tripPins.length ? tripRoute(t, orderTripPins(t, pins), home).km : 0;
            const spent = tripExpenses(t);
            const spentTotal = spent.length ? totalIn(sumByCurrency(spent), displayCurrency, rates?.rates) : null;
            // Ortak seyahatte yalnızca aynı seyahatin pinleri bağlanabilir; kendi pinlerin başkasının seyahatine taşınmaz.
            const unlinked = sharedBy ? [] : pins.filter((p) => p.tripId !== t.id && !sharedWithMe.has(p.tripId ?? ""));
            const status = tripStatus(t, today);
            const countdown = countdownText(t, today);
            return (
              <li key={t.id} className={`${open ? "selected" : ""}${dream ? " dream" : ""}${status === "upcoming" ? " upcoming" : ""}${status === "ongoing" ? " ongoing" : ""}`}>
                <button type="button" className="trip-row" onClick={() => onOpen(open ? null : t.id)}>
                  <span className="trip-head">
                    <span className="trip-title">{t.title || "Adsız seyahat"}</span>
                    {countdown && <small className={`trip-countdown ${status}`}>{countdown}</small>}
                  </span>
                  <small className="muted">
                    {dream && !t.startDate && !t.endDate ? "Tarih belli değil" : formatRange(t)}
                    {tripDays(t) ? ` · ${tripDays(t)} gün` : ""}
                    {` · ${tripPins.length} yer`}
                    {km >= 1 ? ` · ${formatKm(km)}` : ""}
                    {spentTotal ? ` · ${formatMoney(spentTotal, displayCurrency)}` : ""}
                  </small>
                  {countries.size > 0 && (
                    <small className="trip-countries">
                      {[...countries].map(([name, code]) => (
                        <span key={name}>
                          {code && <Flag code={code} />} {name}
                        </span>
                      ))}
                    </small>
                  )}
                  {sharedBy && <small className="shared-badge">👥 {sharedBy} seninle paylaştı</small>}
                </button>
                {open && (
                  <TripDetail
                    trip={t}
                    ordered={ordered}
                    future={future}
                    section={section}
                    onSection={setSection}
                    sharedBy={sharedBy}
                    sharedOwners={sharedOwners}
                    owner={owner}
                    people={people}
                    onCrewChanged={() => setCrewKey(Date.now())}
                    home={home}
                    spokenLanguages={spokenLanguages}
                    homeCountry={homeCountry}
                    rates={rates}
                    displayCurrency={displayCurrency}
                    onDisplayCurrency={onDisplayCurrency}
                    onUpdate={(patch) => onUpdate(t.id, patch)}
                    onSelectPin={onSelectPin}
                    info={
                      <TripInfo
                        trip={t}
                        tripPins={tripPins}
                        ordered={ordered}
                        unlinked={unlinked}
                        tripTitle={tripTitle}
                        status={status}
                        today={today}
                        dream={dream}
                        future={future}
                        sharedBy={sharedBy}
                        meId={owner?.id}
                        planning={planning}
                        onPlanning={setPlanning}
                        planStart={planStart}
                        onPlanStart={setPlanStart}
                        planEnd={planEnd}
                        onPlanEnd={setPlanEnd}
                        linkPick={linkPick}
                        onLinkPick={setLinkPick}
                        onUpdate={(patch) => onUpdate(t.id, patch)}
                        onUpdatePin={onUpdatePin}
                        onSelectPin={onSelectPin}
                        onLinkPin={onLinkPin}
                        onAddPlace={(r) => onAddPlace(r, t.id)}
                        onMarkVisited={() => onMarkVisited(t.id)}
                        onPlan={(start, end) => onPlan(t.id, start, end)}
                        onComplete={() => onComplete(t.id)}
                        onLeave={() => onLeave(t.id)}
                        onDelete={() => remove(t)}
                        onEdit={() => setForm({ mode: "edit", id: t.id })}
                      />
                    }
                  />
                )}
              </li>
            );
          })}
        </ul>
        </>
      )}
        </>
      )}

      {form && (() => {
        const editing = form.mode === "edit" ? allTrips.find((t) => t.id === form.id) : undefined;
        // Yeni seyahat bulunduğun sekmenin varsayılanlarıyla başlar (ör. Yaklaşan'da bir hafta sonrası).
        const base = editing ?? (form.mode === "create" ? form.draft : null);
        if (!base) return null;
        const baseView = viewOf(base, today);
        const isFuture = baseView === "dream" || baseView === "upcoming";
        return (
          <TripFormModal
            key={editing?.id ?? "new"}
            mode={form.mode}
            heading={
              editing
                ? "Seyahati düzenle"
                : dream
                  ? "Yeni hayal seyahati"
                  : upcoming
                    ? "Yeni seyahat planla"
                    : "Yeni seyahat ekle"
            }
            initial={{ title: base.title, startDate: base.startDate, endDate: base.endDate, notes: base.notes }}
            future={isFuture}
            journal={!isFuture || tripStatus(base, today) === "ongoing"}
            onClose={closeForm}
            onSave={(fields) => {
              if (editing) onUpdate(editing.id, fields);
              else onCreate(fields);
              setForm(null);
            }}
          />
        );
      })()}
    </div>
  );
}
