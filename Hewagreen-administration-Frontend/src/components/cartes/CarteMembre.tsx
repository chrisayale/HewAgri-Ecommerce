"use client";

import React, { forwardRef, useEffect, useRef, useState } from "react";
import QRCode from "react-qr-code";

/**
 * Carte de membre (fond /carte.png, 1004 × 650 px) remplie avec les données
 * réelles. Dessinée à sa taille native (export PNG net) ; l'aperçu est la
 * même carte réduite à la largeur disponible.
 */
export interface DonneesCarte {
  qr: string;
  numero: string;
  nom: string;
  province?: string | null;
  territoire?: string | null;
  village?: string | null;
  cooperative?: string | null;
  categorie?: string | null;
  validite?: string | null;
}

export const LARGEUR_CARTE = 1004;
export const HAUTEUR_CARTE = 650;
const VERT = "#0f6b3a";
const OR = "#B07A2A";

const valeur = (v?: string | null) => (v && String(v).trim() ? String(v).toUpperCase() : "—");

// html2canvas dessine le texte ~7 px plus bas que le navigateur : la version
// destinée à l'export compense pour rester alignée sur les libellés du fond.
export const CarteNative = forwardRef<HTMLDivElement, { d: DonneesCarte; pourExport?: boolean }>(function CarteNative({ d, pourExport }, ref) {
  const dy = pourExport ? -10 : -3;
  const ligne = (top: number, texte: string, taille = 22) => (
    <p style={{ position: "absolute", left: 128, top: top + dy, margin: 0, width: 470, color: VERT, fontWeight: 800, fontSize: taille, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontFamily: "Arial, Helvetica, sans-serif" }}>{texte}</p>
  );
  return (
    <div ref={ref} style={{ position: "relative", width: LARGEUR_CARTE, height: HAUTEUR_CARTE, backgroundImage: "url('/carte.png')", backgroundSize: "100% 100%", borderRadius: 28, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 57, top: 196, width: 168, height: 168, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>
        {d.qr ? <QRCode value={d.qr} size={150} fgColor="#0b3d24" /> : null}
      </div>
      <p style={{ position: "absolute", left: 262, top: 200, margin: 0, color: VERT, fontWeight: 900, fontSize: 40, letterSpacing: 2, fontFamily: "Arial, Helvetica, sans-serif" }}>{d.numero}</p>
      {d.categorie && <p style={{ position: "absolute", left: 264, top: 256, margin: 0, color: VERT, fontWeight: 700, fontSize: 20, fontFamily: "Arial, Helvetica, sans-serif" }}>{d.categorie}</p>}
      {d.validite && <p style={{ position: "absolute", left: 264, top: d.categorie ? 288 : 258, margin: 0, color: OR, fontWeight: 800, fontSize: 24, fontFamily: "Arial, Helvetica, sans-serif" }}>{d.validite}</p>}
      {ligne(414, valeur(d.nom), 23)}
      {ligne(447, valeur(d.province))}
      {ligne(479, valeur(d.territoire))}
      <p style={{ position: "absolute", left: 128, top: 512 + dy, margin: 0, width: 150, color: VERT, fontWeight: 800, fontSize: 20, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontFamily: "Arial, Helvetica, sans-serif" }}>{valeur(d.village)}</p>
      <p style={{ position: "absolute", left: 360, top: 512 + dy, margin: 0, width: 300, color: VERT, fontWeight: 800, fontSize: 20, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontFamily: "Arial, Helvetica, sans-serif" }}>{valeur(d.cooperative)}</p>
    </div>
  );
});

/** Aperçu : la carte native réduite à la largeur du conteneur. */
export function ApercuCarte({ d }: { d: DonneesCarte }) {
  const boite = useRef<HTMLDivElement | null>(null);
  const [echelle, setEchelle] = useState(0.5);
  useEffect(() => {
    const el = boite.current; if (!el) return;
    const maj = () => setEchelle(el.clientWidth / LARGEUR_CARTE);
    maj();
    const ro = new ResizeObserver(maj); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={boite} className="relative w-full overflow-hidden rounded-[14px] shadow-[0_18px_40px_-18px_rgba(15,107,58,0.55)]" style={{ height: HAUTEUR_CARTE * echelle }}>
      <div style={{ transform: `scale(${echelle})`, transformOrigin: "top left", width: LARGEUR_CARTE }}>
        <CarteNative d={d} />
      </div>
    </div>
  );
}
