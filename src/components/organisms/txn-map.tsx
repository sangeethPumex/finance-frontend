"use client";

// Leaflet touches `window`, so this file must only load in the browser: import it through next/dynamic with ssr: false (see transaction-detail.tsx).
// It is left out of the organisms barrel for the same reason.
import { useEffect } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "react-leaflet-cluster/dist/assets/MarkerCluster.css";
import "react-leaflet-cluster/dist/assets/MarkerCluster.Default.css";
import iconUrl from "leaflet/dist/images/marker-icon.png";
import iconRetinaUrl from "leaflet/dist/images/marker-icon-2x.png";
import shadowUrl from "leaflet/dist/images/marker-shadow.png";
import { Circle, CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import type { Txn } from "@/lib/api";
import type { Place } from "@/lib/places";
import { shortDateTime } from "@/lib/dates";
import { inr } from "@/lib/money";
import { signed } from "@/lib/txn";

// Leaflet finds its marker images by guessing their URL, which a bundler breaks. Name the files the bundler emitted instead.
const PIN = L.icon({ iconUrl: iconUrl.src, iconRetinaUrl: iconRetinaUrl.src, shadowUrl: shadowUrl.src, iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34], shadowSize: [41, 41] });

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

/** A map made while hidden or still laying out has no size, and draws grey tiles. Re-measure on mount and whenever its box changes (a drawer opening, a window resize). */
function KeepSized() {
  const map = useMap();
  useEffect(() => {
    const fix = () => map.invalidateSize();
    const t = setTimeout(fix, 0);
    const watch = new ResizeObserver(fix);
    watch.observe(map.getContainer());
    return () => { clearTimeout(t); watch.disconnect(); };
  }, [map]);
  return null;
}

/** Zooms to show every point. */
function FitAll({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [32, 32], maxZoom: 15 });
  }, [map, points]);
  return null;
}

// `isolate` keeps Leaflet's high z-indexes inside the map, so they cannot paint over a sticky header or dialog bar.
const BOX = "isolate z-0 h-full w-full overflow-hidden rounded-md border border-line";

/** One place: a marker, and a circle for how far off the phone says it may be. */
export function TxnMap({ lat, lng, accuracyM }: { lat: number; lng: number; accuracyM?: number }) {
  const hasCircle = accuracyM != null && accuracyM > 0;
  return (
    <MapContainer center={[lat, lng]} zoom={hasCircle && accuracyM > 1000 ? 13 : 16} scrollWheelZoom={false} className={BOX}>
      <TileLayer url={TILES} attribution={ATTRIBUTION} maxZoom={19} />
      {hasCircle && <Circle center={[lat, lng]} radius={accuracyM} pathOptions={{ color: "#3b6fd4", weight: 1, fillOpacity: 0.12 }} />}
      <Marker position={[lat, lng]} icon={PIN} />
      <KeepSized />
    </MapContainer>
  );
}

/** Where the money goes: a translucent red disc per place, sized by what was spent there. Overlapping discs deepen, which reads as heat. */
export function SpendMap({ places, popup }: { places: Place[]; popup: (p: Place) => React.ReactNode }) {
  const points = places.map((p) => [p.lat, p.lng] as [number, number]), max = Math.max(...places.map((p) => p.paise), 1);
  return (
    <MapContainer center={points[0]} zoom={12} className={BOX}>
      <TileLayer url={TILES} attribution={ATTRIBUTION} maxZoom={19} />
      {places.map((p) => (
        <CircleMarker key={`${p.lat},${p.lng}`} center={[p.lat, p.lng]} radius={8 + 30 * Math.sqrt(p.paise / max)} pathOptions={{ stroke: false, fillColor: "#c62828", fillOpacity: 0.3 }}>
          <Popup>{popup(p)}</Popup>
        </CircleMarker>
      ))}
      <FitAll points={points} />
      <KeepSized />
    </MapContainer>
  );
}

export type Located = Txn & { lat: number; lng: number };

/** Every located payment on one map, grouped into clusters when they crowd. A marker opens a popup with the payee, amount and day. */
export function TxnClusterMap({ txns, nameOf, onOpen }: { txns: Located[]; nameOf: (t: Txn) => string; onOpen: (t: Txn) => void }) {
  const points = txns.map((t) => [t.lat, t.lng] as [number, number]);
  return (
    <MapContainer center={points[0]} zoom={12} className={BOX}>
      <TileLayer url={TILES} attribution={ATTRIBUTION} maxZoom={19} />
      <MarkerClusterGroup chunkedLoading>
        {txns.map((t) => (
          <Marker key={t.id} position={[t.lat, t.lng]} icon={PIN}>
            <Popup>
              <div className="min-w-36 space-y-1 text-[13px]">
                <p className="font-semibold text-ink">{nameOf(t)}</p>
                <p className="num">{inr(signed(t))}</p>
                <p className="text-muted">{shortDateTime(t.received_at ?? t.occurred_at)}</p>
                <button type="button" onClick={() => onOpen(t)} className="font-medium text-info hover:underline">View details</button>
              </div>
            </Popup>
          </Marker>
        ))}
      </MarkerClusterGroup>
      <FitAll points={points} />
      <KeepSized />
    </MapContainer>
  );
}
