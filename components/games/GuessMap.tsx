"use client";

import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MLMap, Marker, StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { decodePoint, encodePoint, type Prompt } from "@/lib/games/engine";
import { countriesUrl } from "@/lib/games/geo";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
if (typeof window !== "undefined") {
  maplibregl.setWorkerUrl(new URL(`${BASE_PATH}/maplibre-gl-worker.mjs`, window.location.href).href);
}

/** Etiketsiz dünya haritası: yalnızca ülke sınırları (ipucu vermesin diye şehir/ülke adı yok). */
function style(): StyleSpecification {
  return {
    version: 8,
    sources: {
      countries: { type: "geojson", data: new URL(countriesUrl(), window.location.href).href, attribution: "Natural Earth" },
      link: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    },
    layers: [
      { id: "sea", type: "background", paint: { "background-color": "#cfe5f1" } },
      { id: "land", type: "fill", source: "countries", paint: { "fill-color": "#f6f2e9" } },
      { id: "target", type: "fill", source: "countries", filter: ["==", ["get", "c"], ""], paint: { "fill-color": "#f7c9b8" } },
      { id: "borders", type: "line", source: "countries", paint: { "line-color": "#b4ab9a", "line-width": 0.7 } },
      {
        id: "link",
        type: "line",
        source: "link",
        paint: { "line-color": ["get", "color"], "line-width": 2, "line-dasharray": [2, 1.5] },
      },
    ],
  };
}

const WORLD: [[number, number], [number, number]] = [[-168, -55], [190, 75]];

function dot(cls: string, title: string) {
  const el = document.createElement("div");
  el.className = `guess-dot ${cls}`;
  el.title = title;
  return el;
}

interface Props {
  prompt: Extract<Prompt, { kind: "map" }>;
  /** Gönderilmiş cevap ("enlem,boylam" ya da süre doldu). */
  picked: string | null;
  reveal: boolean;
  opponentPick?: string | null;
  opponentName?: string;
  /** Henüz gönderilmemiş tahmin değişince (süre dolarsa bu gönderilir). */
  onDraft: (choice: string | null) => void;
  onPick: (choice: string) => void;
}

export default function GuessMap({ prompt, picked, reveal, opponentPick, opponentName, onDraft, onPick }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<[number, number] | null>(null);
  const lockedRef = useRef(false);
  lockedRef.current = !!picked;

  useEffect(() => {
    if (!el.current) return;
    const m = new maplibregl.Map({
      container: el.current,
      style: style(),
      bounds: WORLD,
      fitBoundsOptions: { padding: 8 },
      renderWorldCopies: false,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: { compact: true },
      maxZoom: 9,
    });
    m.touchZoomRotate.disableRotation();
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    m.on("load", () => setReady(true));
    m.on("click", (e) => {
      if (lockedRef.current) return;
      setDraft([e.lngLat.lat, ((e.lngLat.lng + 540) % 360) - 180]);
    });
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  // Yeni soru: tahmini temizle, ülkeyi (kolayda) vurgula, dünyayı göster.
  useEffect(() => {
    setDraft(null);
    const m = map.current;
    if (!m || !ready) return;
    m.setFilter("target", ["==", ["get", "c"], prompt.highlight ? prompt.code : ""]);
    m.fitBounds(WORLD, { padding: 8, duration: 400 });
  }, [prompt, ready]);

  useEffect(() => {
    onDraft(draft ? encodePoint(draft[0], draft[1]) : null);
  }, [draft, onDraft]);

  // İşaretler ve çizgiler.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    for (const mk of markers.current) mk.remove();
    markers.current = [];
    const add = (p: [number, number], cls: string, title: string) =>
      markers.current.push(new maplibregl.Marker({ element: dot(cls, title) }).setLngLat([p[1], p[0]]).addTo(m));

    const mine = picked ? decodePoint(picked) : draft;
    const theirs = reveal && opponentPick ? decodePoint(opponentPick) : null;
    const target: [number, number] = [prompt.lat, prompt.lng];
    if (mine) add(mine, "mine", "Senin tahminin");
    if (theirs) add(theirs, "theirs", `${opponentName ?? "Rakip"} tahmini`);
    if (reveal) add(target, "target", prompt.place);

    const features = reveal
      ? ([mine && [mine, "#1d4ed8"], theirs && [theirs, "#f97316"]].filter(Boolean) as [[number, number], string][]).map(
          ([p, color]) => ({
            type: "Feature" as const,
            properties: { color },
            geometry: { type: "LineString" as const, coordinates: [[p[1], p[0]], [target[1], target[0]]] },
          }),
        )
      : [];
    (m.getSource("link") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features });

    if (reveal) {
      const pts = [target, mine, theirs].filter(Boolean) as [number, number][];
      const lngs = pts.map((p) => p[1]);
      const lats = pts.map((p) => p[0]);
      m.fitBounds(
        [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
        { padding: 50, maxZoom: 5, duration: 600 },
      );
    }
  }, [ready, picked, draft, reveal, opponentPick, opponentName, prompt]);

  return (
    <div className="guess-map-wrap">
      <div ref={el} className="guess-map" />
      {!picked && (
        <button
          type="button"
          className="primary guess-submit"
          disabled={!draft}
          onClick={() => draft && onPick(encodePoint(draft[0], draft[1]))}
        >
          {draft ? "Tahmini gönder" : "Haritaya dokunarak işaretle"}
        </button>
      )}
    </div>
  );
}
