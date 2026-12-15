"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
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

export default function TripPinApp() {
  const [pins, setPins] = useLocalStorage<Pin[]>("tripPin.pins.v1", []);
  const [savedPlans, setSavedPlans] = useLocalStorage<SavedPlan[]>("tripPin.plans.v1", []);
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
          <span className="logo">📍</span> Trip Pin
        </div>
        <nav className="tabs">
          <button type="button" className={tab === "pins" ? "on" : ""} onClick={() => { setTab("pins"); setSheetOpen(true); }}>
            Pinlerim
          </button>
          <button type="button" className={tab === "plan" ? "on" : ""} onClick={() => { setTab("plan"); setSheetOpen(true); }}>
            Rota planla
          </button>
        </nav>
      </header>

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
