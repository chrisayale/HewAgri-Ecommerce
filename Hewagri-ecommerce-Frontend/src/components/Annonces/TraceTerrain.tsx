"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUturnLeftIcon, MapPinIcon, PlayIcon, StopIcon, TrashIcon } from "@heroicons/react/24/outline";
import CarteTerrain from "./CarteTerrainDynamique";
import { champ } from "./champs";
import { hectares, Point, surfaceHa } from "@/lib/annonces";
import { Alerte, Bouton } from "@/components/Banque/ui";

const PAS_M = 5; // distance minimale entre deux points pendant la marche
const PRECISION_MAX_M = 30;
const distance = (a: Point, b: Point) => {
  const k = Math.PI / 180, x = (b[1] - a[1]) * k * Math.cos(((a[0] + b[0]) / 2) * k), y = (b[0] - a[0]) * k;
  return Math.sqrt(x * x + y * y) * 6371000;
};
const messageGps = (e: GeolocationPositionError) => e.code === 1 ? "La localisation est refusée : autorisez-la dans les réglages du navigateur, ou placez les points sur la carte." : "Position introuvable : allez à découvert et réessayez, ou placez les points sur la carte.";

/**
 * Contour GPS d'une parcelle : en marchant le long des limites, en ajoutant
 * sa position à chaque coin, en touchant la carte ou en saisissant des
 * coordonnées. La surface affichée est indicative : le serveur la recalcule.
 */
export default function TraceTerrain({ points, onChange }: { points: Point[]; onChange: (p: Point[]) => void }) {
  const [position, setPosition] = useState<Point | null>(null);
  const [marche, setMarche] = useState(false);
  const [recherche, setRecherche] = useState(false);
  const [info, setInfo] = useState("");
  const [erreur, setErreur] = useState("");
  const [saisie, setSaisie] = useState("");
  const suivi = useRef<number | null>(null);
  const courant = useRef(points);
  courant.current = points;
  const ajouter = (p: Point) => { setErreur(""); const l = [...courant.current, p]; courant.current = l; onChange(l); };
  const arreter = () => { if (suivi.current !== null) navigator.geolocation.clearWatch(suivi.current); suivi.current = null; setMarche(false); };
  useEffect(() => () => { if (suivi.current !== null) navigator.geolocation.clearWatch(suivi.current); }, []);

  const lire = (p: GeolocationPosition): Point => [Number(p.coords.latitude.toFixed(7)), Number(p.coords.longitude.toFixed(7))];
  const options = { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 };
  const maPosition = () => {
    if (!navigator.geolocation) return setErreur("Cet appareil ne donne pas sa position : placez les points sur la carte.");
    setRecherche(true); setErreur("");
    navigator.geolocation.getCurrentPosition((p) => { const q = lire(p); setRecherche(false); setPosition(q); setInfo(`Précision : ${Math.round(p.coords.accuracy)} m`); ajouter(q); }, (e) => { setRecherche(false); setErreur(messageGps(e)); }, options);
  };
  const marcher = () => {
    if (!navigator.geolocation) return setErreur("Cet appareil ne donne pas sa position : placez les points sur la carte.");
    setErreur(""); setMarche(true); setInfo("Recherche du signal GPS…");
    suivi.current = navigator.geolocation.watchPosition((p) => {
      const q = lire(p); setPosition(q);
      if (p.coords.accuracy > PRECISION_MAX_M) return setInfo(`Signal faible (${Math.round(p.coords.accuracy)} m) : attendez à découvert.`);
      setInfo(`Relevé en cours, précision ${Math.round(p.coords.accuracy)} m. Longez les limites puis terminez.`);
      const dernier = courant.current[courant.current.length - 1];
      if (!dernier || distance(dernier, q) >= PAS_M) ajouter(q);
    }, (e) => { arreter(); setErreur(messageGps(e)); }, options);
  };
  const ajouterSaisie = () => {
    const m = saisie.trim().match(/^(-?\d+(?:[.,]\d+)?)\s*[;,\s]\s*(-?\d+(?:[.,]\d+)?)$/);
    const la = m && Number(m[1].replace(",", ".")), ln = m && Number(m[2].replace(",", "."));
    if (!m || Math.abs(la as number) > 90 || Math.abs(ln as number) > 180) return setErreur("Écrivez la latitude puis la longitude, par exemple : -1.6585 29.2205");
    ajouter([la as number, ln as number]); setSaisie("");
  };

  const ha = surfaceHa(points);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {marche ? <Bouton variante="danger" onClick={() => { arreter(); setInfo(""); }}><StopIcon className="h-4 w-4" />Terminer le tour</Bouton>
          : <Bouton variante="primaire" onClick={marcher}><PlayIcon className="h-4 w-4" />Faire le tour en marchant</Bouton>}
        <Bouton onClick={maPosition} disabled={recherche || marche}><MapPinIcon className="h-4 w-4" />{recherche ? "Localisation…" : "Ajouter ma position"}</Bouton>
        <Bouton onClick={() => onChange(points.slice(0, -1))} disabled={!points.length || marche}><ArrowUturnLeftIcon className="h-4 w-4" />Annuler le dernier point</Bouton>
        <Bouton onClick={() => { onChange([]); setPosition(null); setInfo(""); }} disabled={!points.length || marche}><TrashIcon className="h-4 w-4" />Effacer</Bouton>
      </div>
      <CarteTerrain points={points} position={position} onAjouter={ajouter} onDeplacer={(i, p) => onChange(points.map((x, j) => (j === i ? p : x)))} />
      <div className="flex flex-wrap items-center justify-between gap-2 text-[14px] text-slate-600">
        <p aria-live="polite"><span className="font-semibold text-slate-900">{points.length} point{points.length > 1 ? "s" : ""}</span>{points.length >= 3 ? <> · surface <span className="font-semibold text-slate-900">{hectares(ha)}</span></> : points.length ? " · il en faut au moins 3" : " · touchez la carte pour vous rapprocher, puis chaque coin de la parcelle"}</p>
        {info ? <p>{info}</p> : null}
      </div>
      {erreur ? <Alerte ton="rouge">{erreur}</Alerte> : null}
      <details className="text-[14px]">
        <summary className="cursor-pointer font-semibold text-slate-600 hover:text-primary-green">Saisir des coordonnées</summary>
        <div className="mt-2 flex gap-2">
          <input className={champ} inputMode="text" placeholder="-1.6585 29.2205" aria-label="Latitude et longitude" value={saisie} onChange={(e) => setSaisie(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); ajouterSaisie(); } }} />
          <Bouton onClick={ajouterSaisie}>Ajouter</Bouton>
        </div>
      </details>
    </div>
  );
}
