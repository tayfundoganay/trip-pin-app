"use client";

import * as maplibregl from "maplibre-gl";
import type { Map as MLMap, Marker, MapMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import type { Pin, TripPlan } from "@/lib/types";

// OpenFreeMap: ücretsiz, API anahtarı gerektirmeyen OSM tabanlı vektör harita.
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
if (typeof window !== "undefined") {
  maplibregl.setWorkerUrl(new URL(`${BASE_PATH}/maplibre-gl-worker.mjs`, window.location.href).href);
}

// Harita etiketleri: yerel dil yerine Türkçe ad, altında (farklıysa) küçük İngilizce ad.
// Türkçe ad yoksa İngilizce, o da yoksa Latin harfli/yerel ad kullanılır.
const NAME_TR = ["coalesce", ["get", "name:tr"], ["get", "name:en"], ["get", "name_en"], ["get", "name:latin"], ["get", "name"]];
const NAME_EN = ["coalesce", ["get", "name:en"], ["get", "name_en"]];
// Bölge, şehir, ülke, su ve havalimanı etiketlerinde iki dil birlikte gösterilir.
const BILINGUAL_SOURCE_LAYERS = new Set(["place", "water_name", "aerodrome_label"]);

function localizeLabels(map: MLMap) {
  for (const layer of map.getStyle().layers ?? []) {
    if (layer.type !== "symbol") continue;
    const field = map.getLayoutProperty(layer.id, "text-field");
    if (!field || !JSON.stringify(field).includes('"name')) continue; // yol numarası kalkanlarını atla
    const bilingual = "source-layer" in layer && BILINGUAL_SOURCE_LAYERS.has(layer["source-layer"] ?? "");
    const value = bilingual
      ? [
          "case",
          ["all", ["to-boolean", NAME_EN], ["!=", NAME_EN, NAME_TR]],
          ["format", NAME_TR, {}, "\n", {}, NAME_EN, { "font-scale": 0.8 }],
          NAME_TR,
        ]
      : NAME_TR;
    map.setLayoutProperty(layer.id, "text-field", value as maplibregl.ExpressionSpecification);
  }
}

export const DAY_COLORS = ["#e4572e", "#2e86ab", "#7b2cbf", "#2a9d8f", "#f4a261", "#d62828", "#3a86ff"];

export interface FocusTarget {
  lat: number;
  lng: number;
  zoom?: number;
  key: number;
}

interface Props {
  pins: Pin[];
  /** Gezilen ülkelerin ISO kodları; haritada boyanır. */
  visitedCountries: string[];
  /** Değiştiğinde harita görünen pinlere sığdırılır. */
  fitKey: number;
  plan: TripPlan | null;
  focus: FocusTarget | null;
  selectedPinId: string | null;
  onMapClick: (lat: number, lng: number) => void;
  onPinClick: (id: string) => void;
}

export default function MapView({ pins, visitedCountries, fitKey, plan, focus, selectedPinId, onMapClick, onPinClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const pinMarkersRef = useRef<Marker[]>([]);
  const planMarkersRef = useRef<Marker[]>([]);
  const clickRef = useRef(onMapClick);
  const pinClickRef = useRef(onPinClick);
  const countriesRef = useRef(visitedCountries);
  countriesRef.current = visitedCountries;
  clickRef.current = onMapClick;
  pinClickRef.current = onPinClick;

  // Haritayı bir kez oluştur.
  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URL,
      center: [28.97, 41.01],
      zoom: 3,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), "top-right");
    map.addControl(new maplibregl.GeolocateControl({ trackUserLocation: false }), "top-right");
    map.on("style.load", () => {
      localizeLabels(map);
      addCountryLayer(map, countriesRef.current);
    });
    map.on("click", (e: MapMouseEvent) => clickRef.current(e.lngLat.lat, e.lngLat.lng));
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Pin işaretçileri.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    pinMarkersRef.current.forEach((m) => m.remove());
    pinMarkersRef.current = pins.map((pin) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = `pin-marker ${pin.status}${pin.id === selectedPinId ? " selected" : ""}`;
      el.appendChild(document.createElement("span"));
      el.title = pin.name;
      el.setAttribute("aria-label", pin.name);
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        pinClickRef.current(pin.id);
      });
      return new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([pin.lng, pin.lat]).addTo(map);
    });
  }, [pins, selectedPinId]);

  // Gezilen ülkelerin boyanması.
  useEffect(() => {
    const map = mapRef.current;
    if (map?.getLayer(COUNTRY_FILL)) {
      map.setFilter(COUNTRY_FILL, countryFilter(visitedCountries));
      map.setFilter(COUNTRY_LINE, countryFilter(visitedCountries));
    }
  }, [visitedCountries]);

  // Görünen pinlere sığdır (ör. bir seyahat açıldığında).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !fitKey || pins.length === 0) return;
    const bounds = new maplibregl.LngLatBounds();
    pins.forEach((p) => bounds.extend([p.lng, p.lat]));
    map.fitBounds(bounds, { padding: 80, maxZoom: 10, duration: 800 });
  }, [fitKey]);

  // Yapay zeka planının rotası.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const draw = () => {
      planMarkersRef.current.forEach((m) => m.remove());
      planMarkersRef.current = [];
      for (const id of [...Array(DAY_COLORS.length * 3).keys()].map((i) => `plan-day-${i}`)) {
        if (map.getLayer(id)) map.removeLayer(id);
        if (map.getSource(id)) map.removeSource(id);
      }
      if (!plan) return;

      const bounds = new maplibregl.LngLatBounds();
      plan.days.forEach((day, di) => {
        const color = DAY_COLORS[di % DAY_COLORS.length];
        const coords = day.stops.map((s) => [s.lng, s.lat] as [number, number]);
        const id = `plan-day-${di}`;
        if (coords.length > 1) {
          map.addSource(id, {
            type: "geojson",
            data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } },
          });
          map.addLayer({
            id,
            type: "line",
            source: id,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": color, "line-width": 4, "line-opacity": 0.8, "line-dasharray": [1, 1.5] },
          });
        }
        day.stops.forEach((stop, si) => {
          bounds.extend([stop.lng, stop.lat]);
          const el = document.createElement("div");
          el.className = "plan-marker";
          el.style.background = color;
          el.textContent = `${day.day}.${si + 1}`;
          const popup = new maplibregl.Popup({ offset: 14, closeButton: false }).setHTML(
            `<strong>${escapeHtml(stop.name)}</strong><br/><small>${day.day}. gün · ${stop.time_of_day}</small><p>${escapeHtml(stop.description)}</p>`,
          );
          planMarkersRef.current.push(
            new maplibregl.Marker({ element: el }).setLngLat([stop.lng, stop.lat]).setPopup(popup).addTo(map),
          );
        });
      });
      if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 60, maxZoom: 14, duration: 800 });
    };

    if (map.isStyleLoaded()) draw();
    else map.once("load", draw);
  }, [plan]);

  // Odaklanma.
  useEffect(() => {
    if (!focus || !mapRef.current) return;
    mapRef.current.flyTo({ center: [focus.lng, focus.lat], zoom: focus.zoom ?? 10, duration: 900 });
  }, [focus]);

  return <div ref={containerRef} className="map" />;
}

const COUNTRY_SOURCE = "visited-countries";
const COUNTRY_FILL = "visited-countries-fill";
const COUNTRY_LINE = "visited-countries-line";

function countryFilter(codes: string[]): maplibregl.FilterSpecification {
  return ["in", ["get", "c"], ["literal", codes]];
}

// Ülke sınırları: Natural Earth (kamu malı), public/data/countries.geojson.
function addCountryLayer(map: MLMap, codes: string[]) {
  if (map.getSource(COUNTRY_SOURCE)) return;
  map.addSource(COUNTRY_SOURCE, {
    type: "geojson",
    data: new URL(`${BASE_PATH}/data/countries.geojson`, window.location.href).href,
  });
  // Etiketlerin altına, ilk yazı katmanından önce ekle.
  const firstSymbol = map.getStyle().layers?.find((l) => l.type === "symbol")?.id;
  map.addLayer(
    {
      id: COUNTRY_FILL,
      type: "fill",
      source: COUNTRY_SOURCE,
      filter: countryFilter(codes),
      paint: { "fill-color": "#e4572e", "fill-opacity": 0.18 },
    },
    firstSymbol,
  );
  map.addLayer(
    {
      id: COUNTRY_LINE,
      type: "line",
      source: COUNTRY_SOURCE,
      filter: countryFilter(codes),
      paint: { "line-color": "#e4572e", "line-opacity": 0.5, "line-width": 1 },
    },
    firstSymbol,
  );
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
