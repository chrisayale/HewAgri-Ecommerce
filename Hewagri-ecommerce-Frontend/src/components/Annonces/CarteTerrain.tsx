"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import L from "leaflet";
import type { Point } from "@/lib/annonces";

/**
 * Carte satellite d'une parcelle (Leaflet, sans rendu serveur : voir
 * CarteTerrainDynamique). Avec `onAjouter`, un clic place un point du
 * contour et les points se déplacent à la main (`onDeplacer`).
 */
const ZOOM_TRACE = 15; // en deçà, un point posé au doigt serait faux de plusieurs dizaines de mètres
const CENTRE: Point = [-1.5, 29.1]; // Nord-Kivu

export interface CarteTerrainProps {
  points: Point[];
  position?: Point | null;
  onAjouter?: (p: Point) => void;
  onDeplacer?: (i: number, p: Point) => void;
  hauteur?: number;
}

export default function CarteTerrain({ points, position, onAjouter, onDeplacer, hauteur = 360 }: CarteTerrainProps) {
  const boite = useRef<HTMLDivElement>(null);
  const carte = useRef<L.Map | null>(null);
  const calque = useRef<L.LayerGroup | null>(null);
  const cadre = useRef(false);
  const actions = useRef({ onAjouter, onDeplacer });
  actions.current = { onAjouter, onDeplacer };

  useEffect(() => {
    if (!boite.current) return;
    const m = L.map(boite.current, { center: CENTRE, zoom: 8, scrollWheelZoom: false });
    const satellite = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { attribution: "Imagerie &copy; Esri, Maxar, Earthstar Geographics", maxZoom: 19 });
    const plan = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "&copy; contributeurs OpenStreetMap", maxZoom: 19 });
    satellite.addTo(m);
    L.control.layers({ Satellite: satellite, Plan: plan }).addTo(m);
    m.on("click", (e) => {
      if (!actions.current.onAjouter) return;
      if (m.getZoom() < ZOOM_TRACE) { m.setView(e.latlng, Math.min(m.getZoom() + 4, 17)); return; }
      cadre.current = true; // la vue choisie à la main ne bouge plus
      actions.current.onAjouter([Number(e.latlng.lat.toFixed(7)), Number(e.latlng.lng.toFixed(7))]);
    });
    carte.current = m;
    calque.current = L.layerGroup().addTo(m);
    const t = setTimeout(() => m.invalidateSize(), 150);
    return () => { clearTimeout(t); m.remove(); carte.current = null; cadre.current = false; };
  }, []);

  useEffect(() => {
    const m = carte.current, g = calque.current;
    if (!m || !g) return;
    g.clearLayers();
    const editable = Boolean(actions.current.onAjouter);
    if (points.length > 2) L.polygon(points, { color: "#f59e0b", weight: 3, fillColor: "#047857", fillOpacity: 0.3 }).addTo(g);
    else if (points.length === 2) L.polyline(points, { color: "#f59e0b", weight: 3 }).addTo(g);
    if (editable) {
      points.forEach((p, i) => {
        const icon = L.divIcon({ className: "", iconSize: [24, 24], iconAnchor: [12, 12], html: `<span style="display:flex;width:24px;height:24px;align-items:center;justify-content:center;border-radius:99px;background:#fff;border:2px solid #047857;color:#047857;font:700 11px sans-serif">${i + 1}</span>` });
        L.marker(p, { icon, draggable: true }).on("dragend", (e) => { const q = e.target.getLatLng(); actions.current.onDeplacer?.(i, [Number(q.lat.toFixed(7)), Number(q.lng.toFixed(7))]); }).addTo(g);
      });
    }
    if (position) L.circleMarker(position, { radius: 8, color: "#fff", weight: 3, fillColor: "#0284c7", fillOpacity: 1 }).addTo(g);
    // Cadrage au premier affichage, puis sans gêner la saisie : seulement si un point sort de la vue.
    const tous = position ? [...points, position] : points;
    if (tous.length) {
      const b = L.latLngBounds(tous);
      if (!cadre.current || !editable || !m.getBounds().contains(b)) m.fitBounds(b, { padding: [40, 40], maxZoom: 17, animate: false });
      cadre.current = true;
    }
  }, [points, position]);

  return <div ref={boite} style={{ height: hauteur }} className={`relative z-0 w-full overflow-hidden rounded-2xl ring-1 ring-slate-200 ${onAjouter ? "[&_.leaflet-interactive]:cursor-crosshair [&.leaflet-container]:cursor-crosshair" : ""}`} aria-label="Carte de la parcelle" />;
}
