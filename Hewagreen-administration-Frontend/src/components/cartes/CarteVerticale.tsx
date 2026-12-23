"use client";

import React, { forwardRef, useEffect, useRef, useState } from "react";
import QRCode from "react-qr-code";

/**
 * Carte Mkulima, format PVC VERTICAL (CR80, 54 × 85,6 mm), recto et verso.
 * `impression` : coins droits (le PVC est découpé arrondi par l'imprimante).
 * Dessinée à sa taille d'impression (300 dpi : 638 × 1012 px) en styles en
 * ligne uniquement, pour que l'export PNG/PDF (html2canvas) soit identique à
 * l'aperçu. Toutes les valeurs viennent des données réelles du membre.
 */
export interface DonneesCarteVerticale {
  qr: string;
  numero: string;
  nom: string;
  photo?: string | null;
  sexe?: string | null;
  province?: string | null;
  territoire?: string | null;
  village?: string | null;
  cooperative?: string | null;
  sigle?: string | null;
  categorie?: string | null;
  membreDepuis?: string | null;
  /** Émission et expiration de la carte (validité 1 an), au format JJ/MM/AAAA. */
  emission?: string | null;
  expiration?: string | null;
}

export const LARGEUR_V = 638;
export const HAUTEUR_V = 1012;

const VERT_NUIT = "#0A3A22";
const VERT = "#0E6B3B";
const VERT_VIF = "#16904F";
const OR = "#E3A532";
const OR_FONCE = "#B7791F";
const ENCRE = "#0B2E1C";
const POLICE = "Arial, Helvetica, sans-serif";

const txt = (v?: string | null) => (v && String(v).trim() ? String(v).trim() : "—");
const initiales = (nom: string) => nom.split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0]).join("").toUpperCase() || "?";
const tailleNom = (nom: string) => (nom.length <= 14 ? 44 : nom.length <= 20 ? 38 : nom.length <= 28 ? 32 : 27);

/* Décor commun : arcs concentriques et feuilles stylisées (formes CSS, rendues à l'identique à l'export). */
const Arcs = ({ x, y, couleur }: { x: number; y: number; couleur: string }) => (
  <>
    {[180, 270, 360, 450].map((r) => (
      <div key={r} style={{ position: "absolute", left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: "50%", border: `2px solid ${couleur}` }} />
    ))}
  </>
);
const Feuille = ({ x, y, l, rot, couleur }: { x: number; y: number; l: number; rot: number; couleur: string }) => (
  <div style={{ position: "absolute", left: x, top: y, width: l, height: l * 0.5, background: couleur, borderRadius: "0 100% 0 100%", transform: `rotate(${rot}deg)` }} />
);

const Logo = ({ src, hauteur }: { src: string; hauteur: number }) => (
  <div style={{ background: "#fff", borderRadius: 16, padding: "8px 14px", display: "inline-flex", alignItems: "center", boxShadow: "0 6px 16px rgba(0,0,0,0.18)" }}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={src} alt="HewAgri" style={{ height: hauteur, width: "auto", display: "block" }} />
  </div>
);

const Marque = ({ taille = 46 }: { taille?: number }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: POLICE, lineHeight: 1 }}>
    <span style={{ color: "#fff", fontSize: taille, fontWeight: 900, letterSpacing: 3 }}>MKULIMA</span>
    <span style={{ background: OR, color: VERT_NUIT, fontSize: taille * 0.62, fontWeight: 900, letterSpacing: 2, padding: `${taille * 0.14}px ${taille * 0.28}px`, borderRadius: 10 }}>CARD</span>
  </div>
);

/* ------------------------------------------------------------------ */
/*  RECTO                                                              */
/* ------------------------------------------------------------------ */

export const RectoVertical = forwardRef<HTMLDivElement, { d: DonneesCarteVerticale; logo?: string; impression?: boolean }>(function RectoVertical({ d, logo = "/logo3.png", impression }, ref) {
  const femme = /^f/i.test(d.sexe || "");
  return (
    <div ref={ref} style={{ position: "relative", width: LARGEUR_V, height: HAUTEUR_V, overflow: "hidden", borderRadius: impression ? 0 : 36, background: "#FFFFFF", fontFamily: POLICE }}>
      {/* En-tête */}
      <div style={{ position: "absolute", left: 0, top: 0, width: LARGEUR_V, height: 372, background: `linear-gradient(155deg, ${VERT_NUIT} 0%, ${VERT} 52%, ${VERT_VIF} 100%)`, overflow: "hidden" }}>
        <Arcs x={600} y={40} couleur="rgba(255,255,255,0.07)" />
        <Feuille x={-40} y={300} l={190} rot={-28} couleur="rgba(255,255,255,0.06)" />
        <Feuille x={470} y={250} l={150} rot={-140} couleur="rgba(227,165,50,0.14)" />
        <div style={{ position: "absolute", left: 0, top: 362, width: LARGEUR_V, height: 10, background: `linear-gradient(90deg, ${OR_FONCE}, ${OR}, ${OR_FONCE})` }} />
      </div>
      <div style={{ position: "absolute", left: 38, top: 36 }}><Logo src={logo} hauteur={58} /></div>
      <div style={{ position: "absolute", right: 38, top: 44, textAlign: "right", color: "rgba(255,255,255,0.85)", fontSize: 15, fontWeight: 700, letterSpacing: 1.6, lineHeight: 1.35 }}>
        RÉPUBLIQUE<br />DÉMOCRATIQUE<br />DU CONGO
      </div>
      <div style={{ position: "absolute", left: 38, top: 150 }}><Marque taille={50} /></div>
      <p style={{ position: "absolute", left: 40, top: 218, margin: 0, color: "rgba(255,255,255,0.78)", fontSize: 19, fontWeight: 600, letterSpacing: 0.5, lineHeight: 1.2 }}>Carte de membre agriculteur</p>

      {/* Photo */}
      <div style={{ position: "absolute", left: (LARGEUR_V - 262) / 2, top: 262, width: 262, height: 312, borderRadius: 34, padding: 5, background: `linear-gradient(160deg, ${OR}, ${OR_FONCE})`, boxShadow: "0 18px 34px -14px rgba(10,58,34,0.55)" }}>
        <div style={{ width: "100%", height: "100%", borderRadius: 30, border: "7px solid #fff", overflow: "hidden", background: femme ? "#FDEBD8" : "#DDF0E4", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {d.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={d.photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          ) : (
            <span style={{ fontSize: 92, fontWeight: 900, color: femme ? "#B45309" : VERT, lineHeight: 1 }}>{initiales(d.nom)}</span>
          )}
        </div>
      </div>

      {/* Identité */}
      <div style={{ position: "absolute", left: 40, right: 40, top: 596, textAlign: "center" }}>
        <p style={{ margin: 0, color: ENCRE, fontSize: tailleNom(d.nom), fontWeight: 900, letterSpacing: 1, lineHeight: 1.12, textTransform: "uppercase", maxHeight: tailleNom(d.nom) * 1.12 * 2, overflow: "hidden" }}>{txt(d.nom)}</p>
        <div style={{ marginTop: 12, display: "inline-flex", alignItems: "center", gap: 8, background: "#E7F4EC", color: VERT, borderRadius: 999, padding: "7px 18px", fontSize: 17, fontWeight: 800, letterSpacing: 1.2, lineHeight: 1.2 }}>
          <span style={{ width: 9, height: 9, borderRadius: "50%", background: VERT_VIF, display: "inline-block" }} />
          {`MEMBRE${d.sigle ? ` · ${String(d.sigle).toUpperCase()}` : ""}`}
        </div>
      </div>

      {/* Informations */}
      <div style={{ position: "absolute", left: 38, right: 38, top: 718, borderRadius: 22, background: "#F3F8F5", border: "1.5px solid #DCEBE2", padding: "14px 22px" }}>
        <div style={{ padding: "2px 0 9px", lineHeight: 1.25 }}>
          <span style={{ color: "#5E8A72", fontSize: 14.5, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase" }}>Coopérative</span>
          <p style={{ margin: "3px 0 0", color: ENCRE, fontSize: (d.cooperative || "").length > 34 ? 18 : 20, fontWeight: 800, lineHeight: 1.22, maxHeight: 50, overflow: "hidden" }}>{txt(d.cooperative)}</p>
        </div>
        {[
          { l: "Province · Territoire", v: [d.province, d.territoire].filter(Boolean).join(" · ") },
          { l: "Village", v: d.village },
        ].map((x, i) => (
          <div key={x.l} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, padding: "7px 0", borderTop: "1.5px dashed #D2E4D9" }}>
            <span style={{ color: "#5E8A72", fontSize: 14.5, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", whiteSpace: "nowrap", lineHeight: 1.25 }}>{x.l}</span>
            <span style={{ color: ENCRE, fontSize: 19, fontWeight: 800, textAlign: "right", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", lineHeight: 1.25 }}>{txt(x.v)}</span>
          </div>
        ))}
      </div>

      {/* Pied */}
      <div style={{ position: "absolute", left: 0, bottom: 0, width: LARGEUR_V, height: 88, background: VERT_NUIT, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 38px", boxSizing: "border-box" }}>
        <div style={{ lineHeight: 1.2 }}>
          <p style={{ margin: 0, color: OR, fontSize: 13, fontWeight: 800, letterSpacing: 2 }}>N° DE MEMBRE</p>
          <p style={{ margin: "3px 0 0", color: "#fff", fontSize: 25, fontWeight: 800, letterSpacing: 3, fontFamily: "'Courier New', monospace" }}>{d.numero}</p>
        </div>
        <div style={{ textAlign: "right", lineHeight: 1.2 }}>
          <p style={{ margin: 0, color: OR, fontSize: 13, fontWeight: 800, letterSpacing: 2 }}>EXPIRE LE</p>
          <p style={{ margin: "3px 0 0", color: "#fff", fontSize: 25, fontWeight: 900, letterSpacing: 1 }}>{txt(d.expiration)}</p>
        </div>
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------ */
/*  VERSO                                                              */
/* ------------------------------------------------------------------ */

const Coin = ({ pos }: { pos: "hg" | "hd" | "bg" | "bd" }) => {
  const s: React.CSSProperties = { position: "absolute", width: 46, height: 46, borderColor: VERT_VIF, borderStyle: "solid", borderWidth: 0 };
  if (pos[0] === "h") { s.top = -3; s.borderTopWidth = 7; } else { s.bottom = -3; s.borderBottomWidth = 7; }
  if (pos[1] === "g") { s.left = -3; s.borderLeftWidth = 7; } else { s.right = -3; s.borderRightWidth = 7; }
  s.borderRadius = pos === "hg" ? "18px 0 0 0" : pos === "hd" ? "0 18px 0 0" : pos === "bg" ? "0 0 0 18px" : "0 0 18px 0";
  return <div style={s} />;
};

export const VersoVertical = forwardRef<HTMLDivElement, { d: DonneesCarteVerticale; logo?: string; impression?: boolean }>(function VersoVertical({ d, logo = "/logo3.png", impression }, ref) {
  return (
    <div ref={ref} style={{ position: "relative", width: LARGEUR_V, height: HAUTEUR_V, overflow: "hidden", borderRadius: impression ? 0 : 36, background: "linear-gradient(180deg, #F4FAF6 0%, #FFFFFF 55%, #F1F7F3 100%)", fontFamily: POLICE }}>
      <Arcs x={40} y={1000} couleur="rgba(14,107,59,0.06)" />
      <Feuille x={470} y={560} l={210} rot={-130} couleur="rgba(14,107,59,0.05)" />

      {/* Bandeau */}
      <div style={{ position: "absolute", left: 0, top: 0, width: LARGEUR_V, height: 132, background: `linear-gradient(155deg, ${VERT_NUIT}, ${VERT})`, overflow: "hidden" }}>
        <Arcs x={620} y={-40} couleur="rgba(255,255,255,0.07)" />
        <div style={{ position: "absolute", left: 0, bottom: 0, width: LARGEUR_V, height: 8, background: `linear-gradient(90deg, ${OR_FONCE}, ${OR}, ${OR_FONCE})` }} />
      </div>
      <div style={{ position: "absolute", left: 38, top: 40 }}><Marque taille={36} /></div>
      <div style={{ position: "absolute", right: 38, top: 30 }}><Logo src={logo} hauteur={48} /></div>

      {/* QR */}
      <div style={{ position: "absolute", left: (LARGEUR_V - 392) / 2, top: 178, width: 392, height: 392 }}>
        <div style={{ position: "absolute", inset: 0, background: "#fff", borderRadius: 26, boxShadow: "0 18px 36px -18px rgba(10,58,34,0.45)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {d.qr ? <QRCode value={d.qr} size={318} fgColor={VERT_NUIT} bgColor="#FFFFFF" level="M" /> : null}
        </div>
        <Coin pos="hg" /><Coin pos="hd" /><Coin pos="bg" /><Coin pos="bd" />
      </div>
      <p style={{ position: "absolute", left: 0, right: 0, top: 596, margin: 0, textAlign: "center", color: VERT, fontSize: 18, fontWeight: 800, letterSpacing: 1.5, lineHeight: 1.2 }}>SCANNEZ POUR VÉRIFIER LE MEMBRE</p>
      <p style={{ position: "absolute", left: 0, right: 0, top: 628, margin: 0, textAlign: "center", color: ENCRE, fontSize: 30, fontWeight: 800, letterSpacing: 4, fontFamily: "'Courier New', monospace", lineHeight: 1.2 }}>{d.numero}</p>

      {/* Détails */}
      <div style={{ position: "absolute", left: 38, right: 38, top: 690, display: "flex", gap: 12 }}>
        {[
          { l: "Émise le", v: d.emission, fort: false },
          { l: "Expire le", v: d.expiration, fort: true },
        ].map((x) => (
          <div key={x.l} style={{ flex: 1, borderRadius: 18, background: x.fort ? VERT_NUIT : "#fff", border: `1.5px solid ${x.fort ? VERT_NUIT : "#DCEBE2"}`, padding: "12px 16px", lineHeight: 1.25 }}>
            <p style={{ margin: 0, color: x.fort ? OR : "#5E8A72", fontSize: 13.5, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase" }}>{x.l}</p>
            <p style={{ margin: "4px 0 0", color: x.fort ? "#fff" : ENCRE, fontSize: 22, fontWeight: 900, whiteSpace: "nowrap" }}>{txt(x.v)}</p>
          </div>
        ))}
      </div>

      {/* Mentions */}
      <div style={{ position: "absolute", left: 40, right: 40, top: 796, color: "#4A6B59", fontSize: 15.5, lineHeight: 1.45, textAlign: "center" }}>
        Carte valable un an. Elle est personnelle et ne peut être cédée{d.membreDepuis ? ` (membre depuis le ${d.membreDepuis})` : ""}. En cas de perte, prévenez votre coopérative.
      </div>
      <div style={{ position: "absolute", left: 110, right: 110, top: 888, borderTop: "2px solid #B9D3C3", paddingTop: 6, textAlign: "center", color: "#6E8F7D", fontSize: 13.5, fontWeight: 700, letterSpacing: 1, lineHeight: 1.2 }}>SIGNATURE DU TITULAIRE</div>

      {/* Pied */}
      <div style={{ position: "absolute", left: 0, bottom: 0, width: LARGEUR_V, height: 64, background: VERT_NUIT, display: "flex", alignItems: "center", justifyContent: "center", gap: 14, color: "rgba(255,255,255,0.88)", fontSize: 15, fontWeight: 700, letterSpacing: 1.5, lineHeight: 1.2 }}>
        <span>HEWAGRI · SMART AGRICULTURE</span>
        <span style={{ width: 6, height: 6, borderRadius: "50%", background: OR, display: "inline-block" }} />
        <span>RD CONGO</span>
      </div>
    </div>
  );
});

/** Aperçu : la face native réduite à la largeur du conteneur. */
export function ApercuVertical({ children }: { children: React.ReactNode }) {
  const boite = useRef<HTMLDivElement | null>(null);
  const [echelle, setEchelle] = useState(0.4);
  useEffect(() => {
    const el = boite.current; if (!el) return;
    const maj = () => setEchelle(el.clientWidth / LARGEUR_V);
    maj();
    const ro = new ResizeObserver(maj); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={boite} className="relative w-full overflow-hidden rounded-[18px] shadow-[0_22px_44px_-20px_rgba(10,58,34,0.6)]" style={{ height: HAUTEUR_V * echelle }}>
      <div style={{ transform: `scale(${echelle})`, transformOrigin: "top left", width: LARGEUR_V }}>{children}</div>
    </div>
  );
}
