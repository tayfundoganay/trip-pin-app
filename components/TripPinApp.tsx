"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import { useCloudList } from "@/lib/cloudList";
import { reverseGeocode, type GeoResult } from "@/lib/geocode";
import { newId, useLocalStorage } from "@/lib/storage";
import type { Pin, PinStatus, SavedPlan, TripPlan } from "@/lib/types";
import type { FocusTarget } from "./MapView";
import PinsPanel from "./PinsPanel";
import PlanPanel from "./PlanPanel";

const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="map map-loading">Harita yükleniyor…</div>,
});

type Tab = "pins" | "plan";

export interface AppUser {
  id: string;
  email: string;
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
  const pins = user ? cloudPins.items : localPins;
  const setPins = user ? cloudPins.setItems : setLocalPins;
  const savedPlans = user ? cloudPlans.items : localPlans;
  const setSavedPlans = user ? cloudPlans.setItems : setLocalPlans;
  const cloudError = cloudPins.error ?? cloudPlans.error;
  const [importHidden, setImportHidden] = useState(false);
  const canImport =
    !!user && cloudPins.loaded && cloudPlans.loaded && !importHidden && (localPins.length > 0 || localPlans.length > 0);

  // Giriş öncesinde bu tarayıcıda oluşturulan pin ve planları hesaba taşır.
  const importLocal = () => {
    cloudPins.setItems((ps) => [...ps, ...localPins.filter((l) => !ps.some((p) => p.id === l.id))]);
    cloudPlans.setItems((ps) => [...localPlans.filter((l) => !ps.some((p) => p.id === l.id)), ...ps]);
    setLocalPins([]);
    setLocalPlans([]);
  };
  const discardLocal = () => {
    if (!window.confirm("Bu cihazdaki eski pin ve planlar silinsin mi? Hesabındaki veriler etkilenmez.")) return;
    setLocalPins([]);
    setLocalPlans([]);
  };
  const [tab, setTab] = useState<Tab>("pins");
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [activePlan, setActivePlan] = useState<TripPlan | null>(null);
  const [focus, setFocus] = useState<FocusTarget | null>(null);
  const [sheetOpen, setSheetOpen] = useState(true);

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
        createdAt: new Date().toISOString(),
      };
      setPins((ps) => [...ps, pin]);
      setSelectedPinId(pin.id);
      setTab("pins");
      flyTo(r.lat, r.lng);
    },
    [setPins],
  );

  const handleMapClick = useCallback(
    async (lat: number, lng: number) => {
      if (tab !== "pins") return;
      const id = newId();
      const pin: Pin = {
        id,
        name: "Yeni yer",
        lat,
        lng,
        status: "visited",
        createdAt: new Date().toISOString(),
      };
      setPins((ps) => [...ps, pin]);
      setSelectedPinId(id);
      setSheetOpen(true);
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
    [tab, setPins],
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
          <button type="button" className={tab === "pins" ? "on" : ""} onClick={() => { setTab("pins"); setSheetOpen(true); }}>
            Pinlerim
          </button>
          <button type="button" className={tab === "plan" ? "on" : ""} onClick={() => { setTab("plan"); setSheetOpen(true); }}>
            Rota planla
          </button>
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
          <button type="button" onClick={() => { cloudPins.clearError(); cloudPlans.clearError(); }}>Kapat</button>
        </div>
      )}
      {canImport && (
        <div className="banner">
          <span>
            Bu cihazda giriş yapmadan eklediğin {localPins.length} pin ve {localPlans.length} plan var. Hesabına aktarmak ister misin?
          </span>
          <button type="button" className="primary" onClick={importLocal}>Aktar</button>
          <button type="button" onClick={() => setImportHidden(true)}>Sonra</button>
          <button type="button" className="danger" onClick={discardLocal}>Sil</button>
        </div>
      )}

      <main className="layout">
        <aside className={`sidebar${sheetOpen ? " open" : ""}`}>
          <button type="button" className="sheet-handle" onClick={() => setSheetOpen((o) => !o)} aria-label="Paneli aç/kapat">
            <span />
          </button>
          {tab === "pins" ? (
            <PinsPanel
              pins={pins}
              selectedId={selectedPinId}
              onAdd={addPin}
              onSelect={selectPin}
              onUpdate={updatePin}
              onDelete={deletePin}
            />
          ) : (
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
            pins={pins}
            plan={tab === "plan" ? activePlan : null}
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
