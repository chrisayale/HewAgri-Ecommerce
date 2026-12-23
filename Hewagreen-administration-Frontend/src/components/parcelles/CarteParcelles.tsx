"use client";

import "leaflet/dist/leaflet.css";
import React, { useEffect, useMemo } from "react";
import { CircleMarker, LayersControl, MapContainer, Polygon, Popup, TileLayer, Tooltip, useMap } from "react-leaflet";
import type { LatLngBoundsExpression, LatLngExpression } from "leaflet";
import { formatHa, formatM, libelleCulture, nomAgriculteur, Parcelle } from "@/controller/tanstack/parcelles/parcelles.service";

/**
 * Carte des parcelles (Leaflet, chargée sans rendu serveur : voir CarteParcellesDynamique).
 * - parcelle mesurée au GPS : son contour réel ;
 * - parcelle déclarée : un point (centre déclaré), en pointillés ;
 * - sélection : contour ambre épais. Clic = onChoisir(id).
 */

export const COULEURS = {
  mesuree: "#047857", // emerald-700
  peuFiable: "#d97706", // amber-600
  declaree: "#64748b", // slate-500
  selection: "#f59e0b", // amber-500
};

const CENTRE_RDC: LatLngExpression = [-2.2, 28.9];

function Cadrage({ parcelles, cle }: { parcelles: Parcelle[]; cle: string }) {
  const map = useMap();
  useEffect(() => {
    const pts: [number, number][] = [];
    parcelles.forEach((p) => {
      if (p.gps_polygone?.length) p.gps_polygone.forEach(([la, ln]) => pts.push([la, ln]));
      else if (p.gps_latitude != null && p.gps_longitude != null) pts.push([p.gps_latitude, p.gps_longitude]);
    });
    // La carte peut être ouverte dans un panneau animé : recalculer sa taille.
    const t = setTimeout(() => {
      map.invalidateSize();
      if (pts.length === 1) map.setView(pts[0], 17);
      else if (pts.length) map.fitBounds(pts as LatLngBoundsExpression, { padding: [36, 36], maxZoom: 18 });
    }, 120);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, map]);
  return null;
}

function Infos({ p }: { p: Parcelle }) {
  return (
    <div className="min-w-[200px] text-[12.5px] leading-snug">
      <p className="text-[13.5px] font-bold text-slate-900">{p.code_parcelle}</p>
      <p className="text-slate-600">{nomAgriculteur(p)}</p>
      <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5">
        <span className="text-slate-500">Surface</span><span className="text-right font-semibold">{formatHa(p.superficie_ha)}</span>
        {p.mode_mesure === "polygone" && <><span className="text-slate-500">Périmètre</span><span className="text-right">{formatM(p.perimetre_m)}</span></>}
        <span className="text-slate-500">Culture</span><span className="text-right">{libelleCulture(p)}</span>
        <span className="text-slate-500">Mesure</span>
        <span className="text-right">{p.mode_mesure === "polygone" ? (p.mesure_fiable === false ? "GPS (peu précise)" : "GPS (contour)") : "Déclarée"}</span>
      </div>
    </div>
  );
}

export interface CarteParcellesProps {
  parcelles: Parcelle[];
  selection?: number[];
  onChoisir?: (id: number) => void;
  /** Recadrer sur ces parcelles (par défaut : toutes celles affichées). */
  cadrerSur?: Parcelle[];
  hauteur?: number | string;
  satellite?: boolean;
}

export default function CarteParcelles({ parcelles, selection = [], onChoisir, cadrerSur, hauteur = 520, satellite = true }: CarteParcellesProps) {
  const choisies = useMemo(() => new Set(selection), [selection]);
  const cadre = cadrerSur && cadrerSur.length ? cadrerSur : parcelles;
  const cle = cadre.map((p) => p.id).join(",");
  // Les parcelles choisies sont dessinées en dernier (au-dessus).
  const ordonnees = useMemo(() => [...parcelles].sort((a, b) => Number(choisies.has(a.id)) - Number(choisies.has(b.id))), [parcelles, choisies]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200/80" style={{ height: hauteur }}>
      <MapContainer center={CENTRE_RDC} zoom={6} scrollWheelZoom className="h-full w-full" style={{ background: "#e5efe9" }}>
        <LayersControl position="topright" collapsed={false}>
          <LayersControl.BaseLayer checked={satellite} name="Satellite">
            <TileLayer
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              attribution="Imagerie &copy; Esri, Maxar, Earthstar Geographics"
              maxZoom={19}
            />
          </LayersControl.BaseLayer>
          <LayersControl.BaseLayer checked={!satellite} name="Plan">
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; contributeurs OpenStreetMap" maxZoom={19} />
          </LayersControl.BaseLayer>
        </LayersControl>

        {ordonnees.map((p) => {
          const choisie = choisies.has(p.id);
          const couleur = p.mode_mesure !== "polygone" ? COULEURS.declaree : p.mesure_fiable === false ? COULEURS.peuFiable : COULEURS.mesuree;
          const evenements = { click: () => onChoisir?.(p.id) };
          if (p.gps_polygone && p.gps_polygone.length >= 3) {
            return (
              <Polygon
                key={`${p.id}-${choisie}`}
                positions={p.gps_polygone.map(([la, ln]) => [la, ln] as [number, number])}
                pathOptions={{ color: choisie ? COULEURS.selection : couleur, weight: choisie ? 4 : 2, fillColor: couleur, fillOpacity: choisie ? 0.4 : 0.25 }}
                eventHandlers={evenements}
              >
                <Tooltip sticky>{p.code_parcelle} · {formatHa(p.superficie_ha)}</Tooltip>
                <Popup><Infos p={p} /></Popup>
              </Polygon>
            );
          }
          if (p.gps_latitude == null || p.gps_longitude == null) return null;
          return (
            <CircleMarker
              key={`${p.id}-${choisie}`}
              center={[p.gps_latitude, p.gps_longitude]}
              radius={choisie ? 9 : 7}
              pathOptions={{ color: choisie ? COULEURS.selection : "#ffffff", weight: 2, fillColor: couleur, fillOpacity: 0.9, dashArray: "3 3" }}
              eventHandlers={evenements}
            >
              <Tooltip>{p.code_parcelle} · {formatHa(p.superficie_ha)} (déclarée)</Tooltip>
              <Popup><Infos p={p} /></Popup>
            </CircleMarker>
          );
        })}
        <Cadrage parcelles={cadre} cle={cle} />
      </MapContainer>

      {/* Légende */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-[400] rounded-xl bg-white/95 px-3 py-2 text-[11.5px] text-slate-700 shadow-sm ring-1 ring-slate-200">
        <p className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-3.5 rounded-sm border-2" style={{ borderColor: COULEURS.mesuree, background: "rgba(4,120,87,.25)" }} />Contour mesuré au GPS</p>
        <p className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-3.5 rounded-sm border-2" style={{ borderColor: COULEURS.peuFiable, background: "rgba(217,119,6,.25)" }} />Mesure peu précise (&gt; 15 m)</p>
        <p className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full border border-dashed border-slate-400" style={{ background: COULEURS.declaree }} />Point seul, surface déclarée</p>
      </div>
    </div>
  );
}
