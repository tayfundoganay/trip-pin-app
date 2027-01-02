"use client";

import * as maplibregl from "maplibre-gl";
import type { Map as MLMap, Marker, MapMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import type { Feature, FeatureCollection } from "geojson";
import { CATEGORY_BY_ID, matchesCategory, poiCategory, type CategoryFilter } from "@/lib/categories";
import { retryMapLoads } from "@/lib/mapRetry";
import { CLUSTER_MAX_ZOOM, clusterPins, type PinCluster } from "@/lib/clusterPins";
import type { Pin, TripPlan } from "@/lib/types";

import { DARK_STYLE_URL, DAY_COLORS, DEFAULT_LAYERS, STYLE_URL, type FocusTarget, type MapLayers, type MapPreview, type MapTap, type RouteLine } from "@/lib/mapConfig";

export { DARK_STYLE_URL, DAY_COLORS, DEFAULT_LAYERS, STYLE_URL };
export type { FocusTarget, MapLayers, MapPreview, PinLayer, RouteLine } from "@/lib/mapConfig";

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

export function localizeLabels(map: MLMap) {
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


interface Props {
  pins: Pin[];
  /** Gezilen ülkelerin ISO kodları; haritada boyanır. */
  visitedCountries: string[];
  /** Yalnızca gitmek istenen ülkeler. */
  wishCountries?: string[];
  /** Karşılaştırılan arkadaşın gezdiği ülkeler (mor). */
  friendCountries?: string[];
  layers?: MapLayers;
  /** Isı haritasında kullanılacak pinler (varsayılan: gösterilen pinler). */
  heatPins?: Pin[];
  /** Açık seyahatin rotası. */
  route?: RouteLine | null;
  /** Pin id → rota sırası (işaretçide numara gösterilir). */
  routeOrder?: Map<string, number>;
  /** Değiştiğinde harita görünen pinlere sığdırılır. */
  fitKey: number;
  /** Haritanın altını kaplayan panelin oranı (telefonda 0–1); odaklanan yer panelin üstünde kalan alana ortalanır. */
  covered?: number;
  plan: TripPlan | null;
  focus: FocusTarget | null;
  selectedPinId: string | null;
  /** Yeri değiştirilen pin: sürüklenebilir ve yeni konumunda gösterilir. */
  moving?: { id: string; lat: number; lng: number } | null;
  onPinDrag?: (lat: number, lng: number) => void;
  /** Arama sonucunun geçici işaretçisi. */
  preview?: MapPreview | null;
  /** Gece teması. */
  dark?: boolean;
  onMapClick: (lat: number, lng: number, at: MapTap) => void;
  onPinClick: (id: string) => void;
}

export default function MapView({
  pins,
  visitedCountries,
  wishCountries = [],
  friendCountries = NO_COUNTRIES,
  layers = DEFAULT_LAYERS,
  heatPins,
  route = null,
  routeOrder,
  fitKey,
  covered = 0,
  plan,
  focus,
  selectedPinId,
  moving = null,
  onPinDrag,
  preview = null,
  dark = false,
  onMapClick,
  onPinClick,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [planRedraw, setPlanRedraw] = useState(0);
  /** Harita sunucusu yanıt vermedi, yeniden deneniyor. */
  const [failed, setFailed] = useState(false);
  // Üst üste binen pinler yakınlığa göre gruplanır; yarım adımlık yuvarlama gereksiz yeniden çizimi önler.
  const [zoomStep, setZoomStep] = useState(3);
  const mapRef = useRef<MLMap | null>(null);
  const pinMarkersRef = useRef<Marker[]>([]);
  const planMarkersRef = useRef<Marker[]>([]);
  const previewMarkerRef = useRef<Marker | null>(null);
  const darkRef = useRef(dark);
  const planRef = useRef(plan);
  planRef.current = plan;
  const clickRef = useRef(onMapClick);
  const pinClickRef = useRef(onPinClick);
  const pinDragRef = useRef(onPinDrag);
  pinDragRef.current = onPinDrag;
  const countriesRef = useRef(visitedCountries);
  countriesRef.current = visitedCountries;
  const wishRef = useRef(wishCountries);
  wishRef.current = wishCountries;
  const friendRef = useRef(friendCountries);
  friendRef.current = friendCountries;
  const layersRef = useRef(layers);
  layersRef.current = layers;
  const heatSource = heatPins ?? pins;
  const heatPinsRef = useRef(heatSource);
  heatPinsRef.current = heatSource;
  const routeRef = useRef(route);
  routeRef.current = route;
  const coveredRef = useRef(covered);
  coveredRef.current = covered;
  /** Panelin altında kalan alan (piksel). */
  const coveredPx = (map: MLMap) => Math.round(map.getContainer().clientHeight * coveredRef.current);
  /** Görünen alana sığdırma payı; telefonda kısa kalan alanda pay küçülür ki sığdırma iptal olmasın. */
  const fitPadding = (map: MLMap, pad: number) => {
    const bottom = coveredPx(map);
    const side = bottom ? Math.min(pad, 44) : pad;
    // Telefonda sağdaki yakınlaştırma düğmeleri pinlerin üstüne binmesin.
    return { top: bottom ? 64 : pad, left: side, right: bottom ? 72 : pad, bottom: bottom + (bottom ? 20 : pad) };
  };
  /** Kullanıcı haritayı elle gezdirdiyse açılıştaki sığdırma onu geri çekmez. */
  const touchedRef = useRef(false);
  clickRef.current = onMapClick;
  pinClickRef.current = onPinClick;

  // Haritayı bir kez oluştur.
  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: dark ? DARK_STYLE_URL : STYLE_URL,
      center: [28.97, 41.01],
      zoom: 3,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), "top-right");
    map.addControl(new maplibregl.GeolocateControl({ trackUserLocation: false }), "top-right");
    map.on("style.load", () => {
      localizeLabels(map);
      addCountryLayer(map, countriesRef.current, wishRef.current, layersRef.current);
      addFriendLayer(map, friendRef.current);
      syncCountryShapes(map, [...countriesRef.current, ...wishRef.current, ...friendRef.current]);
      addHeatLayer(map, heatPinsRef.current, layersRef.current.heatmap);
      drawRoute(map, routeRef.current);
      tintForTheme(map, darkRef.current);
    });
    map.on("click", (e: MapMouseEvent) => clickRef.current(e.lngLat.lat, e.lngLat.lng, tapAt(map, e)));
    map.on("movestart", (e) => {
      if (e.originalEvent) touchedRef.current = true;
    });
    map.on("zoomend", () => setZoomStep(Math.min(CLUSTER_MAX_ZOOM, Math.floor(map.getZoom() * 2) / 2)));
    const stopRetry = retryMapLoads(
      map,
      () => (darkRef.current ? DARK_STYLE_URL : STYLE_URL),
      (f) => {
        setFailed(f);
        // Stil baştan yüklenince plan katmanları silinir: yeniden çiz.
        if (!f && planRef.current) map.once("idle", () => setPlanRedraw((k) => k + 1));
      },
    );
    mapRef.current = map;
    return () => {
      stopRetry();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Pin işaretçileri.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    pinMarkersRef.current.forEach((m) => m.remove());
    const shown = pins.filter(
      (p) => p.id === moving?.id || p.id === selectedPinId || ((layers.pins === "all" || p.status === layers.pins) && matchesCategory(p, layers.categories)),
    );
    // Açık seyahatte durak numaraları görünsün diye gruplama yapılmaz.
    const clusters = clusterPins(shown, routeOrder ? CLUSTER_MAX_ZOOM : zoomStep, moving?.id ?? selectedPinId);
    pinMarkersRef.current = clusters.map((c) => {
      if (c.pins.length > 1) return clusterMarker(map, c, () => fitPadding(map, 80));
      const pin = c.pins[0];
      const el = document.createElement("button");
      el.type = "button";
      el.className = `pin-marker ${pin.status}${pin.id === selectedPinId ? " selected" : ""}`;
      const head = document.createElement("span");
      const n = routeOrder?.get(pin.id);
      const cat = pin.category ? CATEGORY_BY_ID.get(pin.category) : undefined;
      if (n || cat) {
        const i = document.createElement("i");
        i.textContent = n ? String(n) : cat!.emoji;
        if (!n) i.className = "emoji";
        head.appendChild(i);
      }
      el.appendChild(head);
      el.title = cat ? `${pin.name} · ${cat.label}` : pin.name;
      el.setAttribute("aria-label", pin.name);
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        pinClickRef.current(pin.id);
      });
      const isMoving = moving?.id === pin.id;
      if (isMoving) el.classList.add("moving");
      const at = isMoving ? moving : pin;
      const marker = new maplibregl.Marker({ element: el, anchor: "bottom", draggable: isMoving }).setLngLat([at.lng, at.lat]).addTo(map);
      if (isMoving)
        marker.on("dragend", () => {
          const { lat, lng } = marker.getLngLat();
          pinDragRef.current?.(lat, lng);
        });
      return marker;
    });
  }, [pins, moving, selectedPinId, layers.pins, layers.categories, routeOrder, zoomStep]);

  // Arama sonucunun geçici işaretçisi.
  useEffect(() => {
    const map = mapRef.current;
    previewMarkerRef.current?.remove();
    previewMarkerRef.current = null;
    if (!map || !preview) return;
    const el = document.createElement("div");
    el.className = "preview-marker";
    el.title = preview.name;
    previewMarkerRef.current = new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([preview.lng, preview.lat]).addTo(map);
  }, [preview]);

  // Tema değişince altlık haritayı değiştir; kendi katmanlarımız style.load'da yeniden eklenir.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || darkRef.current === dark) return;
    darkRef.current = dark;
    map.setStyle(dark ? DARK_STYLE_URL : STYLE_URL, { diff: false });
    // Yapay zeka planı katmanları stil değişince silinir: yeniden çiz.
    if (planRef.current) map.once("idle", () => setPlanRedraw((k) => k + 1));
  }, [dark]);

  // Ülke boyama ve ısı haritası.
  useEffect(() => {
    const map = mapRef.current;
    if (map?.getLayer(COUNTRY_FILL)) {
      map.setFilter(COUNTRY_FILL, countryFilter(visitedCountries));
      map.setFilter(COUNTRY_LINE, countryFilter(visitedCountries));
      const wish = wishCountries.filter((c) => !visitedCountries.includes(c));
      map.setFilter(WISH_FILL, countryFilter(wish));
      map.setFilter(WISH_LINE, countryFilter(wish));
      const vis = (on: boolean) => (on ? "visible" : "none");
      map.setLayoutProperty(COUNTRY_FILL, "visibility", vis(layers.visitedCountries));
      map.setLayoutProperty(COUNTRY_LINE, "visibility", vis(layers.visitedCountries));
      map.setLayoutProperty(WISH_FILL, "visibility", vis(layers.wishCountries));
      map.setLayoutProperty(WISH_LINE, "visibility", vis(layers.wishCountries));
    }
  }, [visitedCountries, wishCountries, layers.visitedCountries, layers.wishCountries]);

  // Boyanacak ülkelerin ayrıntılı sınırlarını yükle.
  useEffect(() => {
    const map = mapRef.current;
    if (map?.getSource(COUNTRY_SOURCE)) syncCountryShapes(map, [...visitedCountries, ...wishCountries, ...friendCountries]);
  }, [visitedCountries, wishCountries, friendCountries]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getLayer(FRIEND_FILL)) {
      map.setFilter(FRIEND_FILL, countryFilter(friendCountries));
      map.setFilter(FRIEND_LINE, countryFilter(friendCountries));
    }
  }, [friendCountries]);

  useEffect(() => {
    const map = mapRef.current;
    const src = map?.getSource(HEAT_SOURCE) as maplibregl.GeoJSONSource | undefined;
    if (!map || !src) return;
    src.setData(heatData(heatSource));
    map.setLayoutProperty(HEAT_LAYER, "visibility", layers.heatmap ? "visible" : "none");
  }, [heatSource, layers.heatmap]);

  // Açık seyahatin rota çizgisi.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    // Kaynak hazırsa hemen güncelle (karolar yüklenirken isStyleLoaded false dönebilir); değilse harita boşa çıkınca çiz.
    if (map.getSource(ROUTE_SOURCE) || map.isStyleLoaded()) drawRoute(map, route);
    else map.once("idle", () => drawRoute(map, routeRef.current));
  }, [route]);

  // Görünen pinlere sığdır (ör. bir seyahat açıldığında).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !fitKey || pins.length === 0) return;
    const bounds = new maplibregl.LngLatBounds();
    pins.forEach((p) => bounds.extend([p.lng, p.lat]));
    // İlk açılış (fitKey 1): animasyonsuz ve ülke ölçeğinde; tek şehrin içine dalmaz.
    const first = fitKey === 1;
    if (first && touchedRef.current) return;
    map.fitBounds(bounds, { padding: fitPadding(map, 80), maxZoom: first ? 5 : 10, duration: first ? 0 : 800 });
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
      if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: fitPadding(map, 60), maxZoom: 14, duration: 800 });
    };

    if (map.isStyleLoaded()) draw();
    else map.once("load", draw);
  }, [plan, planRedraw]);

  // Odaklanma.
  useEffect(() => {
    if (!focus || !mapRef.current) return;
    if (focus.bbox) {
      const [s, n, w, e] = focus.bbox;
      mapRef.current.fitBounds([[w, s], [e, n]], { padding: fitPadding(mapRef.current, 60), maxZoom: focus.zoom ?? 14, duration: 900 });
      return;
    }
    // Yakınlık verilmediyse (pine dokunma) yaklaştırır ama hiçbir zaman uzaklaştırmaz.
    const zoom = focus.zoom ?? (focus.keepZoom ? mapRef.current.getZoom() : Math.max(10, mapRef.current.getZoom()));
    mapRef.current.flyTo({ center: [focus.lng, focus.lat], zoom, offset: [0, -coveredPx(mapRef.current) / 2], duration: 900 });
  }, [focus]);

  return (
    <>
      <div ref={containerRef} className="map" />
      {failed && (
        <div className="map-retry" role="status">
          Harita yüklenemedi, yeniden deneniyor…
        </div>
      )}
    </>
  );
}

/** Birden çok pinin yerine geçen sayılı işaret; dokununca içindeki pinler ekrana sığacak kadar yaklaşır. */
function clusterMarker(map: MLMap, c: PinCluster, padding: () => maplibregl.PaddingOptions): Marker {
  const visited = c.pins.filter((p) => p.status === "visited").length;
  const el = document.createElement("button");
  el.type = "button";
  el.className = `pin-cluster ${visited === c.pins.length ? "visited" : visited === 0 ? "wishlist" : "mixed"}`;
  el.textContent = String(c.pins.length);
  el.title = c.pins.slice(0, 8).map((p) => p.name).join(", ") + (c.pins.length > 8 ? "…" : "");
  el.setAttribute("aria-label", `${c.pins.length} pin, yaklaşmak için dokun`);
  el.addEventListener("click", (ev) => {
    ev.stopPropagation();
    const bounds = new maplibregl.LngLatBounds();
    c.pins.forEach((p) => bounds.extend([p.lng, p.lat]));
    map.fitBounds(bounds, { padding: padding(), maxZoom: CLUSTER_MAX_ZOOM, duration: 700 });
  });
  return new maplibregl.Marker({ element: el }).setLngLat([c.lng, c.lat]).addTo(map);
}

/** Parmakla dokunmada etiketi tutturabilmek için pay (piksel). */
const TAP_SLOP = 8;

/** Dokunulan noktanın yakınlığı ve orada etiketi görünen yer (restoran, müze…). */
function tapAt(map: MLMap, e: MapMouseEvent): MapTap {
  const zoom = map.getZoom();
  const { x, y } = e.point;
  const hits = map
    .queryRenderedFeatures([
      [x - TAP_SLOP, y - TAP_SLOP],
      [x + TAP_SLOP, y + TAP_SLOP],
    ])
    .filter((f) => f.sourceLayer === "poi" && f.geometry.type === "Point");
  for (const f of hits) {
    const p = f.properties;
    const en = p["name:en"] || p.name_en;
    const name = p["name:tr"] || en || p["name:latin"] || p.name;
    if (!name || f.geometry.type !== "Point") continue;
    const [lng, lat] = f.geometry.coordinates;
    return { zoom, poi: { name, nameEn: en && en !== name ? en : undefined, lat, lng, category: poiCategory(p.class, p.subclass) } };
  }
  return { zoom };
}

const COUNTRY_SOURCE = "visited-countries";
const COUNTRY_FILL = "visited-countries-fill";
const COUNTRY_LINE = "visited-countries-line";
const WISH_FILL = "wish-countries-fill";
const WISH_LINE = "wish-countries-line";
const FRIEND_FILL = "friend-countries-fill";
const FRIEND_LINE = "friend-countries-line";
const NO_COUNTRIES: string[] = [];
const HEAT_SOURCE = "visited-heat";
const HEAT_LAYER = "visited-heat";
const ROUTE_SOURCE = "trip-route";
const ROUTE_LAND = "trip-route-land";
const ROUTE_AIR = "trip-route-air";

/** Gece temasında rota çizgisi lacivert yerine açık renk olsun. */
function tintForTheme(map: MLMap, dark: boolean) {
  const color = dark ? "#e5e7eb" : "#14213d";
  for (const id of [ROUTE_LAND, ROUTE_AIR]) if (map.getLayer(id)) map.setPaintProperty(id, "line-color", color);
}

function heatData(pins: Pin[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: pins
      .filter((p) => p.status === "visited")
      .map((p) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [p.lng, p.lat] } })),
  };
}

// Gezilen yerlerin yoğunluğu: uzaktan bölgeler, yakınlaştıkça şehirler.
function addHeatLayer(map: MLMap, pins: Pin[], visible: boolean) {
  if (map.getSource(HEAT_SOURCE)) return;
  map.addSource(HEAT_SOURCE, { type: "geojson", data: heatData(pins) });
  map.addLayer({
    id: HEAT_LAYER,
    type: "heatmap",
    source: HEAT_SOURCE,
    layout: { visibility: visible ? "visible" : "none" },
    paint: {
      "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 0, 14, 6, 26, 12, 40],
      "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 0, 0.8, 10, 2],
      "heatmap-opacity": 0.75,
      "heatmap-color": [
        "interpolate",
        ["linear"],
        ["heatmap-density"],
        0, "rgba(255,237,160,0)",
        0.2, "#fed976",
        0.45, "#fd8d3c",
        0.7, "#e4572e",
        1, "#9d0208",
      ],
    },
  });
}

function drawRoute(map: MLMap, route: RouteLine | null) {
  const features: Feature[] = [];
  if (route) {
    for (let i = 1; i < route.coords.length; i++) {
      features.push({
        type: "Feature",
        properties: { air: route.flights[i - 1] ? 1 : 0 },
        geometry: { type: "LineString", coordinates: route.paths?.[i - 1] ?? [route.coords[i - 1], route.coords[i]] },
      });
    }
  }
  const data: FeatureCollection = { type: "FeatureCollection", features };
  const src = map.getSource(ROUTE_SOURCE) as maplibregl.GeoJSONSource | undefined;
  if (src) {
    src.setData(data);
    return;
  }
  map.addSource(ROUTE_SOURCE, { type: "geojson", data });
  const base = { type: "line" as const, source: ROUTE_SOURCE, layout: { "line-cap": "round" as const, "line-join": "round" as const } };
  map.addLayer({
    ...base,
    id: ROUTE_LAND,
    filter: ["==", ["get", "air"], 0],
    paint: { "line-color": "#14213d", "line-width": 3.5, "line-opacity": 0.75 },
  });
  map.addLayer({
    ...base,
    id: ROUTE_AIR,
    filter: ["==", ["get", "air"], 1],
    paint: { "line-color": "#14213d", "line-width": 2.5, "line-opacity": 0.6, "line-dasharray": [2, 2] },
  });
}

function countryFilter(codes: string[]): maplibregl.FilterSpecification {
  return ["in", ["get", "c"], ["literal", codes]];
}

// Ülke sınırları: Natural Earth 1:10m (kamu malı), ülke başına bir dosya: public/data/countries/<KOD>.json.
// Yalnızca boyanacak (gezilen, gitmek istenen, arkadaşın gezdiği) ülkeler indirilir; bir kez indirilen önbellekte kalır.
const shapeCache = new Map<string, Promise<Feature | null>>();

function loadCountryShape(code: string) {
  let p = shapeCache.get(code);
  if (!p) {
    p = fetch(`${BASE_PATH}/data/countries/${code}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<Feature>) : null))
      .catch(() => {
        shapeCache.delete(code);
        return null;
      });
    shapeCache.set(code, p);
  }
  return p;
}

let shapeRequest = 0;

async function syncCountryShapes(map: MLMap, codes: string[]) {
  const req = ++shapeRequest;
  const features = (await Promise.all([...new Set(codes)].map(loadCountryShape))).filter((f): f is Feature => !!f);
  if (req !== shapeRequest) return; // daha yeni bir istek var
  const src = map.getSource(COUNTRY_SOURCE) as maplibregl.GeoJSONSource | undefined;
  src?.setData({ type: "FeatureCollection", features });
}

function addCountryLayer(map: MLMap, codes: string[], wish: string[], layers: MapLayers) {
  if (map.getSource(COUNTRY_SOURCE)) return;
  // Başlangıçta boş; gerekli ülkelerin ayrıntılı sınırları syncCountryShapes ile yüklenir.
  map.addSource(COUNTRY_SOURCE, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  // Altlık haritanın su katmanının altına ekle: denizler boyamanın üstünü örter, kıyılar haritanın kendi
  // ayrıntılı kıyı çizgisiyle birebir çakışır. Su katmanı yoksa ilk yazı katmanından önce ekle.
  const layerList = map.getStyle().layers ?? [];
  const beforeId = (layerList.find((l) => l.id === "water") ?? layerList.find((l) => l.type === "symbol"))?.id;
  map.addLayer(
    {
      id: COUNTRY_FILL,
      type: "fill",
      source: COUNTRY_SOURCE,
      filter: countryFilter(codes),
      paint: { "fill-color": "#e4572e", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 2, 0.26, 6, 0.18, 10, 0.08] },
    },
    beforeId,
  );
  map.addLayer(
    {
      id: COUNTRY_LINE,
      type: "line",
      source: COUNTRY_SOURCE,
      filter: countryFilter(codes),
      paint: {
        "line-color": "#c2410c",
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 3, 0.55, 9, 0.25],
        "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.8, 8, 1.6],
      },
    },
    beforeId,
  );
  const wishOnly = wish.filter((c) => !codes.includes(c));
  map.addLayer(
    {
      id: WISH_FILL,
      type: "fill",
      source: COUNTRY_SOURCE,
      filter: countryFilter(wishOnly),
      paint: { "fill-color": "#2e86ab", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 2, 0.2, 6, 0.13, 10, 0.06] },
    },
    beforeId,
  );
  map.addLayer(
    {
      id: WISH_LINE,
      type: "line",
      source: COUNTRY_SOURCE,
      filter: countryFilter(wishOnly),
      paint: {
        "line-color": "#2e86ab",
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 3, 0.6, 9, 0.3],
        "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.8, 8, 1.4],
        "line-dasharray": [2, 2],
      },
    },
    beforeId,
  );
  const vis = (on: boolean) => (on ? "visible" : "none");
  map.setLayoutProperty(COUNTRY_FILL, "visibility", vis(layers.visitedCountries));
  map.setLayoutProperty(COUNTRY_LINE, "visibility", vis(layers.visitedCountries));
  map.setLayoutProperty(WISH_FILL, "visibility", vis(layers.wishCountries));
  map.setLayoutProperty(WISH_LINE, "visibility", vis(layers.wishCountries));
}

// Arkadaşın gezdiği ülkeler: mor tarama, kendi ülkelerinin üstünde yarı saydam.
function addFriendLayer(map: MLMap, codes: string[]) {
  if (map.getLayer(FRIEND_FILL) || !map.getSource(COUNTRY_SOURCE)) return;
  const layerList = map.getStyle().layers ?? [];
  const beforeId = (layerList.find((l) => l.id === "water") ?? layerList.find((l) => l.type === "symbol"))?.id;
  map.addLayer(
    {
      id: FRIEND_FILL,
      type: "fill",
      source: COUNTRY_SOURCE,
      filter: countryFilter(codes),
      paint: { "fill-color": "#7b2cbf", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 2, 0.24, 6, 0.15, 10, 0.06] },
    },
    beforeId,
  );
  map.addLayer(
    {
      id: FRIEND_LINE,
      type: "line",
      source: COUNTRY_SOURCE,
      filter: countryFilter(codes),
      paint: {
        "line-color": "#7b2cbf",
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 3, 0.75, 9, 0.35],
        "line-width": ["interpolate", ["linear"], ["zoom"], 2, 1.2, 8, 2],
      },
    },
    beforeId,
  );
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
