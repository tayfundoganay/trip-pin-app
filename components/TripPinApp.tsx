"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useCloudList } from "@/lib/cloudList";
import { reverseGeocode, type GeoResult } from "@/lib/geocode";
import { newId, useLocalStorage } from "@/lib/storage";
import { COUNTRIES } from "@/lib/countries";
import type { ReadyTrip } from "@/lib/readyTrips";
import { READY_TRIPS } from "@/lib/readyTrips";
import { useRates } from "@/lib/money";
import { removePhotos } from "@/lib/photos";
import { legMode, orderTripPins, routeSummary } from "@/lib/route";
import { acceptInvite, cleanupTripSharing, useSharedTrips, useUrlParam } from "@/lib/sharing";
import { visitedCountryCodes } from "@/lib/stats";
import type { Pin, PinStatus, SavedPlan, Trip, TripPlan } from "@/lib/types";
import LayerControl from "./LayerControl";
import SidebarResizer, { SIDEBAR_DEFAULT } from "./SidebarResizer";
import { DEFAULT_LAYERS, type FocusTarget, type MapLayers, type RouteLine } from "./MapView";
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
  // Başkalarının benimle birlikte düzenlemek için paylaştığı seyahatler.
  const shared = useSharedTrips(user?.id ?? null);
  const sharedTripIds = useMemo(() => new Set(shared.ownerOf.keys()), [shared.ownerOf]);
  const allTrips = useMemo(() => [...trips, ...shared.trips], [trips, shared.trips]);
  const allPins = useMemo(() => [...pins, ...shared.pins], [pins, shared.pins]);
  const sharedNames = shared.ownerNames;
  const cloudError = cloudPins.error ?? cloudPlans.error ?? cloudTrips.error ?? shared.error;
  const [layers, setLayers] = useLocalStorage<MapLayers>("tripPin.mapLayers.v1", DEFAULT_LAYERS);
  const [sidebarWidth, setSidebarWidth] = useLocalStorage<number>("tripPin.sidebarWidth.v1", SIDEBAR_DEFAULT);
  const [displayCurrency, setDisplayCurrency] = useLocalStorage<string>("tripPin.displayCurrency.v1", "TRY");
  const rates = useRates();
  const [notice, setNotice] = useState<string | null>(null);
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
  const activeTrip = allTrips.find((t) => t.id === tripFilter) ?? null;
  const tripId = activeTrip?.id;
  const isSharedTrip = (id?: string) => !!id && sharedTripIds.has(id);
  /** Pin bir ortak seyahate aitse onun listesine, değilse kendi listeme yaz. */
  const setPinsOf = (tid?: string) => (isSharedTrip(tid) ? shared.setPins : setPins);

  const setTripFilter = (id: string | null) => {
    setTripFilterState(id);
    const t = allTrips.find((x) => x.id === id);
    if (t) setTripView(t.kind === "dream" ? "dream" : "done");
    if (id && allPins.some((p) => p.tripId === id)) setFitKey(Date.now());
  };

  const visiblePins = useMemo(() => (tripId ? allPins.filter((p) => p.tripId === tripId) : pins), [allPins, pins, tripId]);
  const visitedCountries = useMemo(() => [...visitedCountryCodes(pins)], [pins]);
  const wishCountries = useMemo(
    () => [...new Set(pins.filter((p) => p.status === "wishlist" && p.countryCode).map((p) => p.countryCode!))],
    [pins],
  );

  // Açık seyahatin rota çizgisi ve durak numaraları.
  const { route, routeOrder } = useMemo(() => {
    if (!activeTrip || (tab !== "trips" && tab !== "pins") || (tab === "trips" && tripView === "ready"))
      return { route: null, routeOrder: undefined };
    const ordered = orderTripPins(activeTrip, allPins);
    if (ordered.length < 2) return { route: null, routeOrder: undefined };
    const sum = routeSummary(ordered, activeTrip.travelMode);
    const line: RouteLine = {
      coords: ordered.map((p) => [p.lng, p.lat]),
      flights: sum.legs.map((l) => legMode(l.km, activeTrip.travelMode) === "flight"),
    };
    return { route: line, routeOrder: new Map(ordered.map((p, i) => [p.id, i + 1])) };
  }, [activeTrip, allPins, tab, tripView]);

  // Birlikte düzenleme daveti (?join=...): giriş yapınca seyahate katıl.
  const [joinToken, clearJoin] = useUrlParam("join");
  const reloadShared = shared.reload;
  useEffect(() => {
    if (!joinToken || !user) return;
    clearJoin();
    acceptInvite(joinToken)
      .then((r) => {
        if (!r) {
          setNotice("Bu davet bağlantısı artık geçerli değil. Seyahatin sahibinden yeni bir bağlantı iste.");
          return;
        }
        setTab("trips");
        if (r.own) {
          setNotice("Bu senin kendi seyahatinin davet bağlantısı.");
          setTripFilterState(r.trip_id);
          return;
        }
        reloadShared();
        setTripFilterState(r.trip_id);
        setNotice("Seyahate katıldın. Artık birlikte düzenleyebilirsiniz.");
      })
      .catch(() => setNotice("Davete katılınamadı. Biraz sonra tekrar dene."));
  }, [joinToken, user, clearJoin, reloadShared]);
  // Katılınan ortak seyahat yüklenince doğru görünüme geç.
  useEffect(() => {
    const t = shared.trips.find((x) => x.id === tripFilter);
    if (t) setTripView(t.kind === "dream" ? "dream" : "done");
  }, [shared.trips, tripFilter]);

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
    (isSharedTrip(id) ? shared.setTrips : setTrips)((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const deleteTrip = (id: string) => {
    if (isSharedTrip(id)) return;
    setTrips((ts) => ts.filter((t) => t.id !== id));
    setPins((ps) => ps.map((p) => (p.tripId === id ? { ...p, tripId: undefined } : p)));
    if (tripFilter === id) setTripFilterState(null);
    if (user) cleanupTripSharing(id, user.id).catch(() => {});
  };
  const leaveTrip = async (id: string) => {
    await shared.leave(id).catch(() => setNotice("Seyahatten ayrılınamadı, tekrar dene."));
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
      setPinsOf(tripId)((ps) => [...ps, pin]);
      setSelectedPinId(pin.id);
      setTab("pins");
      flyTo(r.lat, r.lng);
    },
    [setPins, shared.setPins, sharedTripIds, tripId],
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
      const set = setPinsOf(tripId);
      set((ps) => [...ps, pin]);
      setSelectedPinId(id);
      if (tab === "pins") setSheetOpen(true);
      const info = await reverseGeocode(lat, lng);
      if (info) {
        set((ps) =>
          ps.map((p) =>
            p.id === id && p.name === "Yeni yer"
              ? { ...p, name: info.name, nameEn: info.nameEn, country: info.country, countryCode: info.countryCode }
              : p,
          ),
        );
      }
    },
    [tab, setPins, shared.setPins, sharedTripIds, tripId, activeTrip?.kind],
  );

  const pinSetterFor = (id: string) => (shared.pins.some((p) => p.id === id) ? shared.setPins : setPins);
  const updatePin = (id: string, patch: Partial<Pin>) =>
    pinSetterFor(id)((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const deletePin = (id: string) => {
    const pin = allPins.find((p) => p.id === id);
    pinSetterFor(id)((ps) => ps.filter((p) => p.id !== id));
    setSelectedPinId(null);
    if (pin?.photos?.length) removePhotos(pin.photos).catch(() => {});
  };

  const selectPin = (id: string | null) => {
    setSelectedPinId(id);
    const p = allPins.find((x) => x.id === id);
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
          <button type="button" onClick={() => { cloudPins.clearError(); cloudPlans.clearError(); cloudTrips.clearError(); shared.clearError(); }}>Kapat</button>
        </div>
      )}
      {notice && (
        <div className="banner" role="status">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)}>Tamam</button>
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
        <aside
          className={`sidebar${sheetOpen ? " open" : ""}${tab === "games" ? " tall" : ""}`}
          style={{ "--sidebar-w": `${sidebarWidth}px` } as React.CSSProperties}
        >
          <button type="button" className="sheet-handle" onClick={() => setSheetOpen((o) => !o)} aria-label="Paneli aç/kapat">
            <span />
          </button>
          {tab === "pins" && (
            <PinsPanel
              pins={isSharedTrip(tripId) ? shared.pins : pins}
              trips={allTrips}
              sharedTripIds={sharedTripIds}
              photoOwner={(p) => (user ? (shared.ownerOf.get(p.tripId ?? "") ?? user.id) : null)}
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
              trips={allTrips}
              pins={allPins}
              sharedWithMe={sharedNames}
              onLeave={leaveTrip}
              owner={user ? { id: user.id, name: user.displayName || user.email.split("@")[0] } : null}
              rates={rates}
              displayCurrency={displayCurrency}
              onDisplayCurrency={setDisplayCurrency}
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
        <SidebarResizer width={sidebarWidth} onChange={setSidebarWidth} />
        <section className="map-wrap">
          <LayerControl layers={layers} onChange={setLayers} />
          <MapView
            pins={tab === "plan" || tab === "stats" || tab === "games" ? pins : tab === "trips" && tripView === "ready" ? [] : visiblePins}
            heatPins={pins}
            layers={layers}
            wishCountries={wishCountries}
            route={route}
            routeOrder={routeOrder}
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
