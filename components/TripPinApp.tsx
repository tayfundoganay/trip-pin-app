"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useCloudList } from "@/lib/cloudList";
import { reverseGeocode, type GeoResult } from "@/lib/geocode";
import { newId, useLocalStorage } from "@/lib/storage";
import { COUNTRIES } from "@/lib/countries";
import type { ReadyTrip } from "@/lib/readyTrips";
import { READY_TRIPS } from "@/lib/readyTrips";
import { visitedCountryCodes } from "@/lib/stats";
import type { Pin, PinStatus, SavedPlan, Trip, TripPlan } from "@/lib/types";
import type { FocusTarget } from "./MapView";
import PinsPanel from "./PinsPanel";
import PlanPanel from "./PlanPanel";
import { useDuelInvite } from "./games/Duel";
import GamesPanel from "./games/GamesPanel";
import StatsPanel from "./StatsPanel";
import TripsPanel, { type TripView } from "./TripsPanel";

const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="map map-loading">Harita yükleniyor…</div>,
});

type Tab = "pins" | "trips" | "stats" | "plan" | "games";

const TABS: { id: Tab; label: string; short: string }[] = [
  { id: "pins", label: "Pinlerim", short: "Pinler" },
  { id: "trips", label: "Seyahatlerim", short: "Seyahat" },
  { id: "stats", label: "İstatistik", short: "İstatistik" },
  { id: "plan", label: "Rota planla", short: "Rota" },
  { id: "games", label: "Oyunlar", short: "Oyun" },
];

export interface AppUser {
  id: string;
  email: string;
  /** Oyunlarda görünen ad. */
  displayName?: string;
}

interface Props {
  /** Giriş yapmış kullanıcı; null ise veriler yalnızca bu tarayıcıda tutulur. */
  user: AppUser | null;
  onSignOut?: () => void;
}

export default function TripPinApp({ user, onSignOut }: Props) {
  const [localPins, setLocalPins] = useLocalStorage<Pin[]>("tripPin.pins.v1", []);
  const [localPlans, setLocalPlans] = useLocalStorage<SavedPlan[]>("tripPin.plans.v1", []);
  const cloudPins = useCloudList<Pin>("pins", user?.id ?? null);
  const cloudPlans = useCloudList<SavedPlan>("plans", user?.id ?? null);
  const [localTrips, setLocalTrips] = useLocalStorage<Trip[]>("tripPin.trips.v1", []);
  const cloudTrips = useCloudList<Trip>("trips", user?.id ?? null);
  const trips = user ? cloudTrips.items : localTrips;
  const setTrips = user ? cloudTrips.setItems : setLocalTrips;
  const pins = user ? cloudPins.items : localPins;
  const setPins = user ? cloudPins.setItems : setLocalPins;
  const savedPlans = user ? cloudPlans.items : localPlans;
  const setSavedPlans = user ? cloudPlans.setItems : setLocalPlans;
  const cloudError = cloudPins.error ?? cloudPlans.error ?? cloudTrips.error;
  const [importHidden, setImportHidden] = useState(false);
  const canImport =
    !!user &&
    cloudPins.loaded &&
    cloudPlans.loaded &&
    cloudTrips.loaded &&
    !importHidden &&
    (localPins.length > 0 || localPlans.length > 0 || localTrips.length > 0);

  // Giriş öncesinde bu tarayıcıda oluşturulan pin ve planları hesaba taşır.
  const importLocal = () => {
    cloudPins.setItems((ps) => [...ps, ...localPins.filter((l) => !ps.some((p) => p.id === l.id))]);
    cloudPlans.setItems((ps) => [...localPlans.filter((l) => !ps.some((p) => p.id === l.id)), ...ps]);
    cloudTrips.setItems((ts) => [...ts, ...localTrips.filter((l) => !ts.some((t) => t.id === l.id))]);
    setLocalPins([]);
    setLocalPlans([]);
    setLocalTrips([]);
  };
  const discardLocal = () => {
    if (!window.confirm("Bu cihazdaki eski pin, plan ve seyahatler silinsin mi? Hesabındaki veriler etkilenmez.")) return;
    setLocalPins([]);
    setLocalPlans([]);
    setLocalTrips([]);
  };
  const [tab, setTab] = useState<Tab>("pins");
  // Düello davet bağlantısı (?duel=KOD) ile açıldıysa Oyunlar sekmesine geç.
  const [inviteCode, clearInvite] = useDuelInvite();
  useEffect(() => {
    if (inviteCode) setTab("games");
  }, [inviteCode]);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [activePlan, setActivePlan] = useState<TripPlan | null>(null);
  const [focus, setFocus] = useState<FocusTarget | null>(null);
  const [sheetOpen, setSheetOpen] = useState(true);
  /** Seçili seyahat: haritada ve pin listesinde yalnızca onun pinleri gösterilir. */
  const [tripFilter, setTripFilterState] = useState<string | null>(null);
  const [fitKey, setFitKey] = useState(0);
  const [tripView, setTripView] = useState<TripView>("done");
  const [readyPreviewId, setReadyPreviewId] = useState<string | null>(null);
  const readyPreview = READY_TRIPS.find((r) => r.id === readyPreviewId)?.plan ?? null;
  const activeTrip = trips.find((t) => t.id === tripFilter) ?? null;
  const tripId = activeTrip?.id;

  const setTripFilter = (id: string | null) => {
    setTripFilterState(id);
    const t = trips.find((x) => x.id === id);
    if (t) setTripView(t.kind === "dream" ? "dream" : "done");
    if (id && pins.some((p) => p.tripId === id)) setFitKey(Date.now());
  };

  const visiblePins = useMemo(() => (tripId ? pins.filter((p) => p.tripId === tripId) : pins), [pins, tripId]);
  const visitedCountries = useMemo(() => [...visitedCountryCodes(pins)], [pins]);

  const createTrip = () => {
    const dream = tripView === "dream";
    const trip: Trip = {
      id: newId(),
      title: dream ? "Hayalimdeki seyahat" : "Yeni seyahat",
      currency: "TRY",
      ...(dream ? { kind: "dream" as const } : {}),
      createdAt: new Date().toISOString(),
    };
    setTrips((ts) => [...ts, trip]);
    setTripFilterState(trip.id);
  };
  const updateTrip = (id: string, patch: Partial<Trip>) =>
    setTrips((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const deleteTrip = (id: string) => {
    setTrips((ts) => ts.filter((t) => t.id !== id));
    setPins((ps) => ps.map((p) => (p.tripId === id ? { ...p, tripId: undefined } : p)));
    if (tripFilter === id) setTripFilterState(null);
  };
  const completeTrip = (id: string) => {
    setTrips((ts) => ts.map((t) => (t.id === id ? { ...t, kind: undefined } : t)));
    setPins((ps) => ps.map((p) => (p.tripId === id ? { ...p, status: "visited" } : p)));
    setTripView("done");
  };
  // Hazır rotayı hayal seyahati olarak ekler; durakları "gitmek istiyorum" pinleri olarak bağlar.
  const addReadyTrip = (rt: ReadyTrip) => {
    const id = newId();
    const now = new Date().toISOString();
    setTrips((ts) => [
      ...ts,
      { id, title: rt.plan.title, kind: "dream", templateId: rt.id, notes: rt.plan.summary, currency: "TRY", createdAt: now },
    ]);
    const country = COUNTRIES[rt.countryCode]?.[0];
    setPins((ps) => [
      ...ps,
      ...rt.plan.days.flatMap((d) =>
        d.stops.map((s) => ({
          id: newId(),
          name: s.name,
          lat: s.lat,
          lng: s.lng,
          status: "wishlist" as const,
          country,
          countryCode: rt.countryCode,
          note: `${d.day}. gün (${s.time_of_day}): ${s.description}`,
          tripId: id,
          createdAt: now,
        })),
      ),
    ]);
    setReadyPreviewId(null);
    setTripView("dream");
    setTripFilterState(id);
    setFitKey(Date.now());
  };
  const linkPin = (pinId: string, tid: string | undefined) =>
    setPins((ps) => ps.map((p) => (p.id === pinId ? { ...p, tripId: tid } : p)));

  const flyTo = (lat: number, lng: number, zoom?: number) => setFocus({ lat, lng, zoom, key: Date.now() });

  const addPin = useCallback(
    (r: GeoResult, status: PinStatus) => {
      const pin: Pin = {
        id: newId(),
        name: r.name,
        nameEn: r.nameEn,
        lat: r.lat,
        lng: r.lng,
        status,
        country: r.country,
        countryCode: r.countryCode,
        tripId,
        createdAt: new Date().toISOString(),
      };
      setPins((ps) => [...ps, pin]);
      setSelectedPinId(pin.id);
      setTab("pins");
      flyTo(r.lat, r.lng);
    },
    [setPins, tripId],
  );

  const handleMapClick = useCallback(
    async (lat: number, lng: number) => {
      if (tab !== "pins" && !(tab === "trips" && tripId)) return;
      const id = newId();
      const pin: Pin = {
        id,
        name: "Yeni yer",
        lat,
        lng,
        status: activeTrip?.kind === "dream" ? "wishlist" : "visited",
        tripId,
        createdAt: new Date().toISOString(),
      };
      setPins((ps) => [...ps, pin]);
      setSelectedPinId(id);
      if (tab === "pins") setSheetOpen(true);
      const info = await reverseGeocode(lat, lng);
      if (info) {
        setPins((ps) =>
          ps.map((p) =>
            p.id === id && p.name === "Yeni yer"
              ? { ...p, name: info.name, nameEn: info.nameEn, country: info.country, countryCode: info.countryCode }
              : p,
          ),
        );
      }
    },
    [tab, setPins, tripId, activeTrip?.kind],
  );

  const updatePin = (id: string, patch: Partial<Pin>) =>
    setPins((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const deletePin = (id: string) => {
    setPins((ps) => ps.filter((p) => p.id !== id));
    setSelectedPinId(null);
  };

  const selectPin = (id: string | null) => {
    setSelectedPinId(id);
    const p = pins.find((x) => x.id === id);
    if (p) flyTo(p.lat, p.lng);
  };

  const addStopAsPin = async (name: string, lat: number, lng: number) => {
    const info = await reverseGeocode(lat, lng);
    setPins((ps) => [
      ...ps,
      {
        id: newId(),
        name,
        lat,
        lng,
        status: "wishlist",
        country: info?.country,
        countryCode: info?.countryCode,
        createdAt: new Date().toISOString(),
      },
    ]);
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo">📍</span> <span className="brand-text">Trip Pin</span>
        </div>
        <nav className="tabs">
          {TABS.map((t) => (
            <button key={t.id} type="button" className={tab === t.id ? "on" : ""} onClick={() => { setTab(t.id); setSheetOpen(true); }}>
              <span className="tab-long">{t.label}</span>
              <span className="tab-short">{t.short}</span>
            </button>
          ))}
        </nav>
        {user && (
          <div className="account">
            <span className="account-email" title={user.email}>{user.email}</span>
            <button type="button" onClick={onSignOut}>Çıkış</button>
          </div>
        )}
      </header>

      {cloudError && (
        <div className="banner error-banner" role="alert">
          <span>{cloudError}</span>
          <button type="button" onClick={() => { cloudPins.clearError(); cloudPlans.clearError(); cloudTrips.clearError(); }}>Kapat</button>
        </div>
      )}
      {canImport && (
        <div className="banner">
          <span>
            Bu cihazda giriş yapmadan eklediğin {localPins.length} pin, {localPlans.length} plan ve {localTrips.length} seyahat var.
            Hesabına aktarmak ister misin?
          </span>
          <button type="button" className="primary" onClick={importLocal}>Aktar</button>
          <button type="button" onClick={() => setImportHidden(true)}>Sonra</button>
          <button type="button" className="danger" onClick={discardLocal}>Sil</button>
        </div>
      )}

      <main className="layout">
        <aside className={`sidebar${sheetOpen ? " open" : ""}${tab === "games" ? " tall" : ""}`}>
          <button type="button" className="sheet-handle" onClick={() => setSheetOpen((o) => !o)} aria-label="Paneli aç/kapat">
            <span />
          </button>
          {tab === "pins" && (
            <PinsPanel
              pins={pins}
              trips={trips}
              tripFilter={tripId ?? null}
              onTripFilter={setTripFilter}
              selectedId={selectedPinId}
              onAdd={addPin}
              onSelect={selectPin}
              onUpdate={updatePin}
              onDelete={deletePin}
            />
          )}
          {tab === "trips" && (
            <TripsPanel
              view={tripView}
              onView={(v) => {
                setTripView(v);
                setTripFilterState(null);
                setReadyPreviewId(null);
              }}
              readyPreviewId={readyPreviewId}
              onReadyPreview={setReadyPreviewId}
              onAddReady={addReadyTrip}
              trips={trips}
              pins={pins}
              openTripId={tripId ?? null}
              onOpen={setTripFilter}
              onCreate={createTrip}
              onUpdate={updateTrip}
              onDelete={deleteTrip}
              onLinkPin={linkPin}
              onComplete={completeTrip}
              onSelectPin={(id) => {
                setTab("pins");
                selectPin(id);
              }}
            />
          )}
          {tab === "stats" && <StatsPanel pins={pins} trips={trips.filter((t) => t.kind !== "dream")} userId={user?.id ?? null} />}
          {tab === "games" && <GamesPanel visitedCountries={visitedCountries} user={user} inviteCode={inviteCode} onInviteHandled={clearInvite} />}
          {tab === "plan" && (
            <PlanPanel
              pins={pins}
              activePlan={activePlan}
              savedPlans={savedPlans}
              onShowPlan={setActivePlan}
              onSavePlan={(p) => setSavedPlans((s) => [p, ...s])}
              onDeletePlan={(id) => setSavedPlans((s) => s.filter((p) => p.id !== id))}
              onAddStopAsPin={addStopAsPin}
            />
          )}
        </aside>
        <section className="map-wrap">
          <MapView
            pins={tab === "plan" || tab === "stats" || tab === "games" ? pins : tab === "trips" && tripView === "ready" ? [] : visiblePins}
            visitedCountries={visitedCountries}
            fitKey={fitKey}
            plan={tab === "plan" ? activePlan : tab === "trips" && tripView === "ready" ? readyPreview : null}
            focus={focus}
            selectedPinId={selectedPinId}
            onMapClick={handleMapClick}
            onPinClick={(id) => {
              setTab("pins");
              setSheetOpen(true);
              selectPin(id);
            }}
          />
        </section>
      </main>
    </div>
  );
}
