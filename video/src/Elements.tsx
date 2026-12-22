import React from "react";
import { Easing, interpolate, staticFile, Img } from "remotion";
import { loadFont } from "@remotion/google-fonts/Nunito";
import { C } from "./timeline";

/**
 * Bibliothèque d'illustrations vectorielles 2D (SVG) : personnages, cultures,
 * interfaces, bâtiments et décor. Toutes les animations sont des fonctions
 * pures du temps `t` (secondes locales à la scène) : rendu image par image
 * déterministe.
 */
export const { fontFamily: POLICE } = loadFont("normal", { weights: ["400", "600", "700", "800", "900"], subsets: ["latin", "latin-ext"] });

/* ------------------------------------------------------------------ */
/*  Outils d'animation                                                 */
/* ------------------------------------------------------------------ */
const bornes = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
/** 0 → 1 entre a et b, avec une courbe douce. */
export const ease = (t: number, a: number, b: number, de = 0, vers = 1) =>
  interpolate(t, [a, b], [de, vers], { ...bornes, easing: Easing.bezier(0.22, 1, 0.36, 1) });
/** Apparition avec léger rebond (0 → 1). */
export const pop = (t: number, debut: number, duree = 0.55) =>
  interpolate(t, [debut, debut + duree], [0, 1], { ...bornes, easing: Easing.out(Easing.back(1.7)) });
/** Fondu entrant puis sortant. */
export const fondu = (t: number, a: number, b: number, c = 1e9, d = 1e9 + 1) =>
  Math.min(interpolate(t, [a, b], [0, 1], bornes), interpolate(t, [c, d], [1, 0], bornes));
export const lin = (t: number, a: number, b: number, de = 0, vers = 1) => interpolate(t, [a, b], [de, vers], bornes);
/** Clignement des yeux (facteur d'ouverture). */
const cligne = (t: number, decalage: number) => ((t + decalage) % 3.7 < 0.13 ? 0.12 : 1);

type Pos = { x: number; y: number; s?: number };
const tr = ({ x, y, s = 1 }: Pos, rot = 0) => `translate(${x} ${y}) rotate(${rot}) scale(${s})`;

/* ------------------------------------------------------------------ */
/*  Personnages                                                        */
/* ------------------------------------------------------------------ */
export type Humeur = "souriante" | "inquiete" | "joyeuse";
export type PoseBras = "repos" | "vague" | "telephone" | "leve" | "carte";

export type FemmeProps = Pos & {
  id: string; t: number; peau: string; foulard: string; foulard2: string; robe: string; motif: string;
  humeur?: Humeur; bras?: PoseBras; boucles?: boolean; decalage?: number; flip?: boolean;
};

/** Productrice (buste + robe en wax, foulard noué). Origine : pieds, hauteur ≈ 540. */
export const Femme: React.FC<FemmeProps> = ({ id, t, peau, foulard, foulard2, robe, motif, humeur = "souriante", bras = "repos", boucles, decalage = 0, flip, ...p }) => {
  const respire = Math.sin((t + decalage) * 2.2) * 3;
  const o = cligne(t, decalage);
  const vague = bras === "vague" ? Math.sin((t + decalage) * 9) * 18 : 0;
  const bouche =
    humeur === "inquiete" ? "M -15 -383 Q 0 -392 15 -383" : humeur === "joyeuse" ? "M -21 -392 Q 0 -366 21 -392 Z" : "M -19 -390 Q 0 -374 19 -390";
  const sourcils = humeur === "inquiete" ? ["M -36 -446 L -12 -440", "M 36 -446 L 12 -440"] : ["M -34 -444 Q -23 -451 -11 -445", "M 34 -444 Q 23 -451 11 -445"];
  const brasDroit = (() => {
    switch (bras) {
      case "vague": return { d: "M 92 -318 Q 150 -360 150 -440", main: [150, -452], rot: vague };
      case "leve": return { d: "M 92 -318 Q 160 -380 140 -470", main: [138, -482], rot: Math.sin((t + decalage) * 6) * 6 };
      case "telephone": return { d: "M 92 -318 Q 120 -230 52 -262", main: [48, -268], rot: 0 };
      case "carte": return { d: "M 92 -318 Q 150 -250 120 -230", main: [122, -232], rot: 0 };
      default: return { d: "M 92 -318 Q 118 -230 112 -150", main: [112, -146], rot: 0 };
    }
  })();
  return (
    <g transform={`${tr(p)} ${flip ? "scale(-1 1)" : ""}`}>
      <defs>
        <pattern id={`wax-${id}`} width="46" height="46" patternUnits="userSpaceOnUse">
          <rect width="46" height="46" fill={robe} />
          <circle cx="12" cy="12" r="8" fill={motif} opacity="0.9" />
          <circle cx="12" cy="12" r="3.5" fill={robe} />
          <circle cx="35" cy="35" r="8" fill={motif} opacity="0.9" />
          <circle cx="35" cy="35" r="3.5" fill={robe} />
          <path d="M 0 23 Q 11 15 23 23 T 46 23" stroke={motif} strokeWidth="3" fill="none" opacity="0.55" />
        </pattern>
      </defs>
      <ellipse cx="0" cy="4" rx="120" ry="16" fill="#000" opacity="0.10" />
      <g transform={`translate(0 ${respire})`}>
        {/* Bras gauche (au repos) */}
        <path d="M -92 -318 Q -122 -230 -112 -150" stroke={`url(#wax-${id})`} strokeWidth="38" strokeLinecap="round" fill="none" />
        <circle cx="-112" cy="-146" r="19" fill={peau} />
        {/* Robe */}
        <path d="M -96 -334 Q -128 -190 -138 0 L 138 0 Q 128 -190 96 -334 Q 0 -356 -96 -334 Z" fill={`url(#wax-${id})`} />
        <path d="M -96 -334 Q 0 -356 96 -334 L 88 -300 Q 0 -318 -88 -300 Z" fill={foulard2} opacity="0.9" />
        {/* Cou et tête */}
        <rect x="-19" y="-372" width="38" height="44" rx="12" fill={peau} />
        <ellipse cx="0" cy="-420" rx="58" ry="66" fill={peau} />
        <ellipse cx="-57" cy="-416" rx="9" ry="13" fill={peau} />
        <ellipse cx="57" cy="-416" rx="9" ry="13" fill={peau} />
        {boucles && <><circle cx="-58" cy="-394" r="8" fill={C.or} /><circle cx="58" cy="-394" r="8" fill={C.or} /></>}
        {/* Foulard */}
        <path d="M -66 -430 Q -78 -530 0 -540 Q 78 -530 66 -430 Q 34 -474 0 -472 Q -34 -474 -66 -430 Z" fill={foulard} />
        <path d="M -60 -470 Q 0 -500 60 -470" stroke={foulard2} strokeWidth="9" fill="none" strokeLinecap="round" />
        <path d="M -52 -500 Q 0 -526 52 -500" stroke={foulard2} strokeWidth="6" fill="none" strokeLinecap="round" opacity="0.8" />
        <ellipse cx="34" cy="-536" rx="30" ry="20" fill={foulard} transform="rotate(-18 34 -536)" />
        <ellipse cx="62" cy="-548" rx="20" ry="13" fill={foulard2} transform="rotate(-35 62 -548)" />
        {/* Visage */}
        <ellipse cx="-22" cy="-418" rx="6.5" ry={8.5 * o} fill={C.encre} />
        <ellipse cx="22" cy="-418" rx="6.5" ry={8.5 * o} fill={C.encre} />
        <circle cx="-20" cy="-421" r="2" fill="#fff" opacity={o > 0.5 ? 0.9 : 0} />
        <circle cx="24" cy="-421" r="2" fill="#fff" opacity={o > 0.5 ? 0.9 : 0} />
        <path d={sourcils[0]} stroke={C.encre} strokeWidth="4.5" strokeLinecap="round" fill="none" />
        <path d={sourcils[1]} stroke={C.encre} strokeWidth="4.5" strokeLinecap="round" fill="none" />
        <path d="M -4 -410 Q 0 -398 5 -404" stroke="#000" strokeOpacity="0.25" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="-36" cy="-396" r="9" fill="#E06B5B" opacity="0.22" />
        <circle cx="36" cy="-396" r="9" fill="#E06B5B" opacity="0.22" />
        <path d={bouche} stroke="#7A2E2A" strokeWidth="4.5" strokeLinecap="round" fill={humeur === "joyeuse" ? "#7A2E2A" : "none"} />
        {/* Bras droit (pose) */}
        <g transform={`rotate(${brasDroit.rot} 92 -318)`}>
          <path d={brasDroit.d} stroke={`url(#wax-${id})`} strokeWidth="38" strokeLinecap="round" fill="none" />
          <circle cx={brasDroit.main[0]} cy={brasDroit.main[1]} r="19" fill={peau} />
          {bras === "telephone" && (
            <g transform="translate(30 -330) rotate(-8)">
              <rect width="44" height="80" rx="9" fill={C.encre} />
              <rect x="4" y="7" width="36" height="62" rx="5" fill={C.feuilleClaire} opacity={0.6 + 0.4 * Math.abs(Math.sin(t * 3))} />
            </g>
          )}
        </g>
      </g>
    </g>
  );
};

/** Les trois productrices (couleurs fixes : chacune garde son identité). */
export const AMINA = { id: "amina", peau: "#8A5A3C", foulard: C.or, foulard2: C.foret, robe: C.foret, motif: C.or, decalage: 0 };
export const ESPERANCE = { id: "esperance", peau: "#6E4530", foulard: C.cerise, foulard2: C.ambre, robe: C.cafe, motif: C.ambre, decalage: 1.1 };
export const NADINE = { id: "nadine", peau: "#9A6646", foulard: "#6A3FA0", foulard2: C.or, robe: C.cacao, motif: "#F3D9A4", decalage: 2.3, boucles: true };

export type HommeProps = Pos & {
  id: string; t: number; peau: string; chemise: string; chapeau?: string; cravate?: string; lunettes?: boolean;
  humeur?: "neutre" | "souriant" | "ruse"; bras?: "repos" | "tend" | "scan" | "telephone"; decalage?: number; flip?: boolean;
};

/** Personnage masculin (intermédiaire, conseiller bancaire, acheteur, chauffeur). */
export const Homme: React.FC<HommeProps> = ({ id, t, peau, chemise, chapeau, cravate, lunettes, humeur = "neutre", bras = "repos", decalage = 0, flip, ...p }) => {
  const respire = Math.sin((t + decalage) * 2) * 2.5;
  const o = cligne(t, decalage + 0.7);
  const bouche = humeur === "souriant" ? "M -18 -388 Q 0 -374 18 -388" : humeur === "ruse" ? "M -18 -386 Q 4 -378 20 -392" : "M -14 -384 L 14 -384";
  const bd = bras === "tend" ? { d: "M 96 -318 Q 160 -300 190 -330", m: [194, -332] } : bras === "scan" ? { d: "M 96 -318 Q 150 -250 170 -300", m: [172, -304] }
    : bras === "telephone" ? { d: "M 96 -318 Q 124 -232 56 -262", m: [52, -268] } : { d: "M 96 -318 Q 122 -230 116 -150", m: [116, -146] };
  return (
    <g transform={`${tr(p)} ${flip ? "scale(-1 1)" : ""}`}>
      <ellipse cx="0" cy="4" rx="118" ry="15" fill="#000" opacity="0.10" />
      <g transform={`translate(0 ${respire})`}>
        <path d="M -96 -318 Q -126 -230 -116 -150" stroke={chemise} strokeWidth="38" strokeLinecap="round" fill="none" />
        <circle cx="-116" cy="-146" r="19" fill={peau} />
        <path d="M -100 -334 Q -120 -170 -112 0 L 112 0 Q 120 -170 100 -334 Q 0 -352 -100 -334 Z" fill={chemise} />
        <path d="M -22 -338 L 0 -300 L 22 -338" fill="#fff" opacity="0.9" />
        {cravate && <path d="M -8 -314 L 8 -314 L 14 -230 L 0 -212 L -14 -230 Z" fill={cravate} />}
        <rect x="-19" y="-372" width="38" height="44" rx="12" fill={peau} />
        <ellipse cx="0" cy="-420" rx="56" ry="64" fill={peau} />
        <path d="M -56 -432 Q -54 -492 0 -494 Q 54 -492 56 -432 Q 30 -462 0 -460 Q -30 -462 -56 -432 Z" fill="#231915" />
        {chapeau && (
          <g>
            <ellipse cx="0" cy="-468" rx="98" ry="18" fill={chapeau} />
            <path d="M -56 -470 Q -54 -540 0 -544 Q 54 -540 56 -470 Z" fill={chapeau} />
            <rect x="-56" y="-484" width="112" height="12" fill="#2b2b2b" opacity="0.55" />
          </g>
        )}
        <ellipse cx="-21" cy="-418" rx="6" ry={8 * o} fill={C.encre} />
        <ellipse cx="21" cy="-418" rx="6" ry={8 * o} fill={C.encre} />
        {lunettes && (
          <g stroke={C.encre} strokeWidth="4" fill="none">
            <circle cx="-21" cy="-418" r="15" /><circle cx="21" cy="-418" r="15" /><path d="M -6 -418 L 6 -418" />
          </g>
        )}
        <path d={humeur === "ruse" ? "M -34 -446 L -10 -438 M 34 -450 L 10 -444" : "M -32 -444 Q -21 -450 -10 -445 M 32 -444 Q 21 -450 10 -445"} stroke={C.encre} strokeWidth="4.5" strokeLinecap="round" fill="none" />
        <path d={bouche} stroke="#5E2A22" strokeWidth="4.5" strokeLinecap="round" fill="none" />
        <path d={bd.d} stroke={chemise} strokeWidth="38" strokeLinecap="round" fill="none" />
        <circle cx={bd.m[0]} cy={bd.m[1]} r="19" fill={peau} />
        {bras === "scan" && (
          <g transform="translate(150 -372) rotate(18)">
            <rect width="46" height="86" rx="10" fill={C.encre} />
            <rect x="6" y="8" width="34" height="40" rx="4" fill={C.banqueClair} />
            <rect x="12" y="58" width="22" height="18" rx="4" fill="#3a4a44" />
          </g>
        )}
        {bras === "telephone" && (
          <g transform="translate(32 -330) rotate(-8)"><rect width="44" height="80" rx="9" fill={C.encre} /><rect x="4" y="7" width="36" height="62" rx="5" fill={C.ambre} opacity="0.85" /></g>
        )}
      </g>
      <title>{id}</title>
    </g>
  );
};

/* ------------------------------------------------------------------ */
/*  Cultures                                                           */
/* ------------------------------------------------------------------ */
type CultureProps = Pos & { t: number; croissance?: number; fane?: boolean; decalage?: number };

const vert = (fane?: boolean) => (fane ? "#9C8A55" : C.feuille);
const vertFonce = (fane?: boolean) => (fane ? "#7D6B3E" : C.foret);

/** Plant de maïs avec épis. Origine : pied, hauteur ≈ 420. */
export const Mais: React.FC<CultureProps> = ({ t, croissance = 1, fane, decalage = 0, ...p }) => {
  const vent = Math.sin((t + decalage) * 1.7) * (fane ? 1 : 3);
  return (
    <g transform={tr(p)}>
      <g transform={`rotate(${vent + (fane ? 8 : 0)}) scale(1 ${Math.max(0.02, croissance)})`}>
        <path d="M 0 0 Q -6 -200 4 -420" stroke={vertFonce(fane)} strokeWidth="14" fill="none" strokeLinecap="round" />
        {[[-90, -110, -1], [-180, -150, 1], [-260, -210, -1], [-330, -260, 1]].map(([y, , dir], i) => (
          <path key={i} d={`M 0 ${y} Q ${dir * 70} ${y - 60} ${dir * (fane ? 70 : 120)} ${y + (fane ? 40 : -10)}`} stroke={vert(fane)} strokeWidth="16" fill="none" strokeLinecap="round" />
        ))}
        <path d="M 2 -420 L -14 -470 M 2 -420 L 4 -478 M 2 -420 L 20 -466" stroke={fane ? "#B39B5E" : "#C9A94B"} strokeWidth="5" strokeLinecap="round" />
        {!fane && croissance > 0.7 && (
          <g opacity={lin(croissance, 0.7, 1)}>
            <g transform="translate(14 -250) rotate(24)"><EpiForme /></g>
            <g transform="translate(-10 -175) rotate(-28) scale(0.85)"><EpiForme /></g>
          </g>
        )}
      </g>
    </g>
  );
};
const EpiForme = () => (
  <g>
    <ellipse cx="0" cy="-40" rx="20" ry="46" fill={C.or} />
    {Array.from({ length: 6 }).map((_, r) => (
      <g key={r}>{[-9, 0, 9].map((x) => <circle key={x} cx={x} cy={-72 + r * 12} r="4.2" fill="#E3A92F" />)}</g>
    ))}
    <path d="M -22 0 Q -30 -50 -6 -92 Q -14 -40 -2 0 Z" fill={C.feuille} />
    <path d="M 22 0 Q 30 -50 6 -92 Q 14 -40 2 0 Z" fill={C.feuilleClaire} />
  </g>
);

/** Caféier chargé de cerises. Origine : pied, hauteur ≈ 330. */
export const Cafe: React.FC<CultureProps> = ({ t, croissance = 1, fane, decalage = 0, ...p }) => {
  const vent = Math.sin((t + decalage) * 1.5) * 2;
  const feuilles = [[-80, -150], [80, -160], [-50, -240], [55, -250], [0, -300], [-110, -220], [110, -230], [0, -190]];
  return (
    <g transform={tr(p)}>
      <g transform={`rotate(${vent}) scale(${Math.max(0.02, croissance)})`}>
        <path d="M 0 0 L 0 -290 M 0 -120 L -90 -190 M 0 -150 L 90 -210 M 0 -230 L -60 -270 M 0 -240 L 60 -280" stroke={fane ? "#7A5B3C" : "#5B3A26"} strokeWidth="10" strokeLinecap="round" />
        {feuilles.map(([x, y], i) => (
          <ellipse key={i} cx={x} cy={y} rx="46" ry="22" fill={i % 2 ? vert(fane) : vertFonce(fane)} transform={`rotate(${i % 2 ? 25 : -25} ${x} ${y})`} />
        ))}
        {!fane && croissance > 0.6 && [[-60, -170], [50, -185], [-30, -255], [30, -265], [-95, -205], [95, -215], [10, -150]].map(([x, y], i) => (
          <g key={i} opacity={lin(croissance, 0.6 + i * 0.04, 0.9 + i * 0.01)}>
            <circle cx={x - 9} cy={y} r="10" fill={C.cerise} /><circle cx={x + 9} cy={y + 2} r="10" fill="#A8241F" /><circle cx={x} cy={y + 13} r="10" fill={C.cerise} />
            <circle cx={x - 12} cy={y - 3} r="3" fill="#fff" opacity="0.5" />
          </g>
        ))}
      </g>
    </g>
  );
};

/** Cacaoyer avec cabosses sur le tronc. Origine : pied, hauteur ≈ 440. */
export const Cacao: React.FC<CultureProps> = ({ t, croissance = 1, fane, decalage = 0, ...p }) => {
  const vent = Math.sin((t + decalage) * 1.3) * 1.5;
  return (
    <g transform={tr(p)}>
      <g transform={`rotate(${vent}) scale(${Math.max(0.02, croissance)})`}>
        <path d="M -16 0 Q -10 -180 -4 -300 L 6 -300 Q 12 -180 18 0 Z" fill={fane ? "#7A5B3C" : "#6A4128"} />
        <path d="M 0 -280 L -80 -360 M 2 -280 L 90 -350" stroke="#6A4128" strokeWidth="12" strokeLinecap="round" />
        <ellipse cx="0" cy="-380" rx="150" ry="80" fill={vertFonce(fane)} />
        <ellipse cx="-70" cy="-350" rx="90" ry="55" fill={vert(fane)} />
        <ellipse cx="80" cy="-345" rx="85" ry="52" fill={vert(fane)} />
        {!fane && croissance > 0.6 && [[-26, -150, -10, C.ambre], [24, -200, 12, C.or], [-24, -240, -8, "#D9772B"], [28, -110, 8, "#B8532A"]].map(([x, y, r, col], i) => (
          <g key={i} transform={`translate(${x} ${y}) rotate(${r})`} opacity={lin(croissance, 0.6 + i * 0.05, 0.85 + i * 0.03)}>
            <CabosseForme couleur={col as string} />
          </g>
        ))}
      </g>
    </g>
  );
};
const CabosseForme = ({ couleur }: { couleur: string }) => (
  <g>
    <path d="M 0 -42 C 26 -40 30 30 0 46 C -30 30 -26 -40 0 -42 Z" fill={couleur} />
    {[-12, 0, 12].map((x) => <path key={x} d={`M ${x} -36 Q ${x * 1.5} 4 ${x} 40`} stroke="#000" strokeOpacity="0.18" strokeWidth="3" fill="none" />)}
    <path d="M -4 -42 L 0 -54 L 4 -42" stroke="#5B3A26" strokeWidth="4" fill="none" />
  </g>
);

/** Petites icônes de culture (≈ 40 px) pour étiquettes et tableaux. */
export const IconeCulture: React.FC<Pos & { culture: "mais" | "cafe" | "cacao" }> = ({ culture, ...p }) => (
  <g transform={tr(p)}>
    {culture === "mais" && <g transform="scale(0.42) translate(0 46)"><EpiForme /></g>}
    {culture === "cafe" && <g><circle cx="-7" cy="-2" r="9" fill={C.cerise} /><circle cx="8" cy="0" r="9" fill="#A8241F" /><circle cx="0" cy="11" r="9" fill={C.cerise} /><path d="M 0 -10 Q 8 -22 20 -20" stroke={C.foret} strokeWidth="4" fill="none" /></g>}
    {culture === "cacao" && <g transform="scale(0.45)"><CabosseForme couleur={C.ambre} /></g>}
  </g>
);

export const COULEUR_CULTURE = { mais: C.or, cafe: C.cerise, cacao: C.cacao } as const;
export const NOM_CULTURE = { mais: "Maïs", cafe: "Café", cacao: "Cacao" } as const;

/** Sac de jute étiqueté. Origine : base. */
export const Sac: React.FC<Pos & { culture: "mais" | "cafe" | "cacao"; texte?: string }> = ({ culture, texte, ...p }) => (
  <g transform={tr(p)}>
    <ellipse cx="0" cy="2" rx="70" ry="10" fill="#000" opacity="0.12" />
    <path d="M -62 0 Q -78 -70 -50 -140 L 50 -140 Q 78 -70 62 0 Z" fill="#C9A56E" />
    <path d="M -50 -140 Q 0 -160 50 -140 L 40 -168 Q 0 -150 -40 -168 Z" fill="#B48E56" />
    <path d="M -30 -150 Q 0 -140 30 -150" stroke="#7A5B33" strokeWidth="5" fill="none" />
    <rect x="-40" y="-100" width="80" height="58" rx="8" fill="#fff" />
    <rect x="-40" y="-100" width="80" height="14" rx="6" fill={COULEUR_CULTURE[culture]} />
    <IconeCulture culture={culture} x={-18} y={-62} s={0.8} />
    <text x="10" y="-56" fontFamily={POLICE} fontSize="15" fontWeight="800" fill={C.encre} textAnchor="middle">{texte ?? NOM_CULTURE[culture]}</text>
  </g>
);

/* ------------------------------------------------------------------ */
/*  Décor & météo                                                      */
/* ------------------------------------------------------------------ */
export const Soleil: React.FC<Pos & { t: number; couleur?: string }> = ({ t, couleur = C.or, ...p }) => (
  <g transform={tr(p)}>
    <g transform={`rotate(${t * 12})`}>
      {Array.from({ length: 12 }).map((_, i) => <rect key={i} x="-6" y="-112" width="12" height="34" rx="6" fill={couleur} opacity="0.75" transform={`rotate(${i * 30})`} />)}
    </g>
    <circle r="66" fill={couleur} />
    <circle r="66" fill="#fff" opacity="0.15" />
  </g>
);

export const Nuage: React.FC<Pos & { sombre?: boolean; opacite?: number }> = ({ sombre, opacite = 1, ...p }) => (
  <g transform={tr(p)} opacity={opacite}>
    <g fill={sombre ? "#5E6B73" : "#FFFFFF"}>
      <ellipse cx="0" cy="0" rx="110" ry="46" /><circle cx="-46" cy="-26" r="48" /><circle cx="30" cy="-42" r="58" /><circle cx="84" cy="-10" r="40" />
    </g>
    {sombre && <ellipse cx="0" cy="14" rx="104" ry="24" fill="#47535A" />}
  </g>
);

export const Pluie: React.FC<{ x: number; y: number; w: number; h: number; t: number; densite?: number; opacite?: number }> = ({ x, y, w, h, t, densite = 28, opacite = 1 }) => (
  <g opacity={opacite}>
    {Array.from({ length: densite }).map((_, i) => {
      const px = x + ((i * 97) % w);
      const py = y + ((t * 900 + i * 73) % h);
      return <path key={i} d={`M ${px} ${py} l -8 26`} stroke="#5AA4D6" strokeWidth="5" strokeLinecap="round" opacity="0.8" />;
    })}
  </g>
);

export const Eclair: React.FC<Pos & { opacite?: number }> = ({ opacite = 1, ...p }) => (
  <path transform={tr(p)} opacity={opacite} d="M 0 0 L -30 70 L 0 70 L -22 140 L 40 46 L 8 46 L 30 0 Z" fill={C.or} stroke="#C58A1E" strokeWidth="3" />
);

/** Sol cultivé (sillons) sur toute la largeur. */
export const Sol: React.FC<{ y: number; couleur?: string; sec?: number }> = ({ y, couleur = "#B98A5A", sec = 0 }) => (
  <g>
    <rect x="0" y={y} width="1920" height={1080 - y} fill={couleur} />
    {Array.from({ length: 7 }).map((_, i) => <path key={i} d={`M 0 ${y + 24 + i * 28} Q 960 ${y + 10 + i * 28} 1920 ${y + 24 + i * 28}`} stroke="#000" strokeOpacity="0.07" strokeWidth="6" fill="none" />)}
    {sec > 0 && Array.from({ length: 14 }).map((_, i) => (
      <path key={i} d={`M ${80 + i * 135} ${y + 40 + (i % 3) * 50} l 22 18 l -12 22 l 26 14`} stroke="#6E4E2E" strokeWidth="4" fill="none" opacity={sec} />
    ))}
  </g>
);

/* ------------------------------------------------------------------ */
/*  Interfaces                                                          */
/* ------------------------------------------------------------------ */
/** Téléphone : 300 × 600, l'écran (268 × 520) commence en (16, 50). */
export const Telephone: React.FC<Pos & { children?: React.ReactNode; fond?: string; heure?: string }> = ({ children, fond = "#F4F7F5", heure = "06:00", ...p }) => (
  <g transform={tr(p)}>
    <rect x="6" y="10" width="300" height="600" rx="44" fill="#000" opacity="0.15" />
    <rect width="300" height="600" rx="44" fill={C.encre} />
    <rect x="16" y="18" width="268" height="564" rx="32" fill={fond} />
    <rect x="110" y="26" width="80" height="16" rx="8" fill={C.encre} />
    <text x="40" y="40" fontFamily={POLICE} fontSize="15" fontWeight="800" fill={C.encre}>{heure}</text>
    <g transform="translate(16 50)">{children}</g>
  </g>
);

/** Bulle de message (SMS / WhatsApp) qui apparaît à `debut`. */
export const Bulle: React.FC<Pos & { t: number; debut: number; lignes: string[]; sous?: string[]; couleur?: string; largeur?: number; entete?: string }> = ({ t, debut, lignes, sous = [], couleur = "#DCF8C6", largeur = 240, entete, ...p }) => {
  const a = pop(t, debut, 0.45);
  const h = 22 + (entete ? 26 : 0) + lignes.length * 26 + (sous.length ? 12 + sous.length * 21 : 0);
  return (
    <g transform={`${tr(p)} scale(${a})`} opacity={Math.min(1, a * 1.4)}>
      <rect width={largeur} height={h} rx="16" fill={couleur} />
      <path d={`M 0 ${h - 18} L -12 ${h} L 16 ${h - 6} Z`} fill={couleur} />
      {entete && <text x="14" y="26" fontFamily={POLICE} fontSize="14" fontWeight="900" fill={C.foret}>{entete}</text>}
      {lignes.map((l, i) => <text key={i} x="14" y={(entete ? 52 : 28) + i * 26} fontFamily={POLICE} fontSize="18" fontWeight="700" fill={C.encre}>{l}</text>)}
      {sous.map((l, i) => <text key={i} x="14" y={(entete ? 52 : 28) + lignes.length * 26 + 8 + i * 21} fontFamily={POLICE} fontSize="14.5" fontStyle="italic" fill={C.gris}>{l}</text>)}
    </g>
  );
};

/** Pseudo QR code déterministe (motifs de repérage + modules). */
export const QR: React.FC<Pos & { taille: number; graine?: number; couleur?: string }> = ({ taille, graine = 7, couleur = C.encre, ...p }) => {
  const n = 21, m = taille / n;
  const modules: React.ReactNode[] = [];
  let r = graine * 9301 + 49297;
  const repere = (cx: number, cy: number) => cx < 8 && cy < 8 || cx > n - 9 && cy < 8 || cx < 8 && cy > n - 9;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    r = (r * 9301 + 49297) % 233280;
    if (!repere(x, y) && r / 233280 > 0.52) modules.push(<rect key={`${x}-${y}`} x={x * m} y={y * m} width={m + 0.3} height={m + 0.3} fill={couleur} />);
  }
  const Rep = ({ x, y }: { x: number; y: number }) => (
    <g transform={`translate(${x * m} ${y * m})`}>
      <rect width={7 * m} height={7 * m} fill={couleur} /><rect x={m} y={m} width={5 * m} height={5 * m} fill="#fff" /><rect x={2 * m} y={2 * m} width={3 * m} height={3 * m} fill={couleur} />
    </g>
  );
  return (
    <g transform={tr(p)}>
      <rect x={-m} y={-m} width={taille + 2 * m} height={taille + 2 * m} fill="#fff" />
      {modules}<Rep x={0} y={0} /><Rep x={n - 7} y={0} /><Rep x={0} y={n - 7} />
    </g>
  );
};

/** Ondes NFC. */
export const OndesNFC: React.FC<Pos & { t: number; couleur?: string }> = ({ t, couleur = C.foret, ...p }) => (
  <g transform={tr(p)} fill="none" stroke={couleur} strokeWidth="6" strokeLinecap="round">
    {[0, 1, 2].map((i) => {
      const k = ((t * 1.6 + i / 3) % 1);
      return <path key={i} d={`M ${12 + i * 14} -${18 + i * 12} Q ${26 + i * 20} 0 ${12 + i * 14} ${18 + i * 12}`} opacity={1 - k} />;
    })}
  </g>
);

/** Carte membre PVC/NFC avec QR (380 × 240). */
export const CartePVC: React.FC<Pos & { nom: string; culture: "mais" | "cafe" | "cacao"; numero: string; t: number; graine: number }> = ({ nom, culture, numero, t, graine, ...p }) => (
  <g transform={tr(p)}>
    <rect x="8" y="12" width="380" height="240" rx="22" fill="#000" opacity="0.15" />
    <rect width="380" height="240" rx="22" fill={C.foret} />
    <path d="M 0 170 Q 190 120 380 160 L 380 218 Q 380 240 358 240 L 22 240 Q 0 240 0 218 Z" fill={C.foretFonce} />
    <path d="M 250 0 L 358 0 Q 380 0 380 22 L 380 110 Q 300 90 250 0 Z" fill={C.feuille} opacity="0.25" />
    <text x="24" y="42" fontFamily={POLICE} fontSize="22" fontWeight="900" fill="#fff">HewAgri</text>
    <text x="24" y="62" fontFamily={POLICE} fontSize="12.5" fontWeight="700" fill={C.or} letterSpacing="1.5">CARTE MEMBRE COOPÉRATIVE</text>
    <circle cx="62" cy="120" r="36" fill={COULEUR_CULTURE[culture]} />
    <text x="62" y="132" fontFamily={POLICE} fontSize="32" fontWeight="900" fill="#fff" textAnchor="middle">{nom[0]}</text>
    <text x="112" y="112" fontFamily={POLICE} fontSize="24" fontWeight="900" fill="#fff">{nom}</text>
    <g transform="translate(112 124)"><rect width="96" height="26" rx="13" fill="#fff" opacity="0.18" /><IconeCulture culture={culture} x={16} y={13} s={0.55} /><text x="32" y="18" fontFamily={POLICE} fontSize="14" fontWeight="800" fill="#fff">{NOM_CULTURE[culture]}</text></g>
    <text x="24" y="212" fontFamily={POLICE} fontSize="15" fontWeight="700" fill="#E5F2EA" letterSpacing="2">{numero}</text>
    <QR x={268} y={92} taille={88} graine={graine} />
    <OndesNFC x={262} y={44} t={t} couleur="#fff" s={0.6} />
    <rect x="300" y="196" width="56" height="30" rx="6" fill={C.or} />
    <path d="M 300 211 L 356 211 M 328 196 L 328 226" stroke="#C59A2E" strokeWidth="2" />
  </g>
);

/** Étiquette arrondie (puce). */
export const Puce: React.FC<Pos & { texte: string; fond?: string; couleur?: string; taille?: number; icone?: React.ReactNode }> = ({ texte, fond = "#fff", couleur = C.encre, taille = 22, icone, ...p }) => {
  const w = texte.length * taille * 0.56 + (icone ? 46 : 28);
  return (
    <g transform={tr(p)}>
      <rect x={-w / 2} y={-taille * 1.05} width={w} height={taille * 2.1} rx={taille * 1.05} fill={fond} />
      {icone && <g transform={`translate(${-w / 2 + 24} 0)`}>{icone}</g>}
      <text x={icone ? 12 : 0} y={taille * 0.36} fontFamily={POLICE} fontSize={taille} fontWeight="800" fill={couleur} textAnchor="middle">{texte}</text>
    </g>
  );
};

export const Coche: React.FC<Pos & { couleur?: string; r?: number }> = ({ couleur = C.feuille, r = 20, ...p }) => (
  <g transform={tr(p)}>
    <circle r={r} fill={couleur} />
    <path d={`M ${-r * 0.45} 0 L ${-r * 0.1} ${r * 0.35} L ${r * 0.5} ${-r * 0.35}`} stroke="#fff" strokeWidth={r * 0.22} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

export const Piece: React.FC<Pos> = (p) => (
  <g transform={tr(p)}>
    <circle r="22" fill={C.or} stroke="#C58A1E" strokeWidth="4" />
    <text y="8" fontFamily={POLICE} fontSize="22" fontWeight="900" fill="#9A6A12" textAnchor="middle">$</text>
  </g>
);

/* ------------------------------------------------------------------ */
/*  Bâtiments & véhicules                                              */
/* ------------------------------------------------------------------ */
export const Cooperative: React.FC<Pos> = (p) => (
  <g transform={tr(p)}>
    <rect x="-210" y="-250" width="420" height="250" fill="#F3E3C3" />
    <path d="M -240 -250 L 0 -380 L 240 -250 Z" fill={C.cacao} />
    <rect x="-170" y="-215" width="340" height="56" rx="10" fill={C.foret} />
    <text x="0" y="-178" fontFamily={POLICE} fontSize="30" fontWeight="900" fill="#fff" textAnchor="middle">COOPÉRATIVE</text>
    <rect x="-50" y="-130" width="100" height="130" rx="8" fill={C.cafe} />
    <rect x="-170" y="-130" width="80" height="70" rx="6" fill={C.ciel} stroke="#fff" strokeWidth="6" />
    <rect x="90" y="-130" width="80" height="70" rx="6" fill={C.ciel} stroke="#fff" strokeWidth="6" />
  </g>
);

export const Entrepot: React.FC<Pos & { titre?: string }> = ({ titre = "ENTREPÔT HEWAGRI", ...p }) => (
  <g transform={tr(p)}>
    <path d="M -260 0 L -260 -220 Q 0 -330 260 -220 L 260 0 Z" fill="#DCE4E0" />
    <path d="M -260 -220 Q 0 -330 260 -220" stroke={C.foret} strokeWidth="18" fill="none" />
    <rect x="-200" y="-200" width="400" height="44" rx="8" fill={C.foret} />
    <text x="0" y="-170" fontFamily={POLICE} fontSize="24" fontWeight="900" fill="#fff" textAnchor="middle">{titre}</text>
    <rect x="-110" y="-130" width="220" height="130" fill="#9AA8A1" />
    {[0, 1, 2, 3, 4].map((i) => <rect key={i} x="-110" y={-130 + i * 26} width="220" height="4" fill="#7F8D86" />)}
  </g>
);

export const Banque: React.FC<Pos> = (p) => (
  <g transform={tr(p)}>
    <rect x="-280" y="-60" width="560" height="60" fill="#D8E2EE" />
    <rect x="-250" y="-300" width="500" height="240" fill="#EEF3F9" />
    <path d="M -290 -300 L 0 -420 L 290 -300 Z" fill={C.banque} />
    <text x="0" y="-322" fontFamily={POLICE} fontSize="30" fontWeight="900" fill="#fff" textAnchor="middle">BANQUE</text>
    {[-190, -95, 0, 95, 190].map((x) => <rect key={x} x={x - 18} y="-290" width="36" height="230" fill="#D8E2EE" />)}
    <rect x="-46" y="-170" width="92" height="110" rx="6" fill={C.banque} />
  </g>
);

export const Camion: React.FC<Pos & { t: number; roule?: boolean; charge?: boolean }> = ({ t, roule = true, charge = true, ...p }) => {
  const rot = roule ? t * 540 : 0;
  const cahot = roule ? Math.sin(t * 22) * 2 : 0;
  const Roue = ({ x }: { x: number }) => (
    <g transform={`translate(${x} 0) rotate(${rot})`}>
      <circle r="34" fill="#222" /><circle r="15" fill="#BFC7C3" /><rect x="-3" y="-30" width="6" height="60" fill="#555" />
    </g>
  );
  return (
    <g transform={tr(p)}>
      <ellipse cx="0" cy="34" rx="250" ry="14" fill="#000" opacity="0.12" />
      <g transform={`translate(0 ${cahot})`}>
        <rect x="-240" y="-170" width="300" height="150" rx="10" fill={C.foret} />
        <text x="-90" y="-85" fontFamily={POLICE} fontSize="30" fontWeight="900" fill="#fff" textAnchor="middle">HewAgri</text>
        <text x="-90" y="-55" fontFamily={POLICE} fontSize="16" fontWeight="700" fill={C.or} textAnchor="middle">Transporteur partenaire</text>
        {charge && <g transform="translate(-160 -170) scale(0.55)"><Sac culture="mais" x={0} y={0} /><Sac culture="cafe" x={130} y={0} /><Sac culture="cacao" x={260} y={0} /></g>}
        <path d="M 70 -120 L 170 -120 L 220 -60 L 220 -20 L 70 -20 Z" fill={C.ambre} />
        <path d="M 92 -108 L 160 -108 L 196 -64 L 92 -64 Z" fill={C.ciel} />
        <rect x="200" y="-44" width="24" height="12" rx="4" fill={C.or} />
      </g>
      <Roue x={-170} /><Roue x={-60} /><Roue x={150} />
    </g>
  );
};

/** Logo HewAgri (image transparente fournie dans public/). */
export const Logo: React.FC<{ x: number; y: number; largeur: number; opacite?: number }> = ({ x, y, largeur, opacite = 1 }) => (
  <foreignObject x={x - largeur / 2} y={y - largeur * 0.28} width={largeur} height={largeur * 0.56} opacity={opacite}>
    <Img src={staticFile("logo.png")} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
  </foreignObject>
);

/** Grand titre à l'écran (3 à 5 mots), soulignement animé. */
export const TitreEcran: React.FC<{ t: number; debut: number; fin: number; texte: string; y?: number; x?: number; couleur?: string; taille?: number; ancre?: "middle" | "start" }> = ({ t, debut, fin, texte, y = 120, x = 960, couleur = C.encre, taille = 64, ancre = "middle" }) => {
  const o = fondu(t, debut, debut + 0.4, fin - 0.35, fin);
  const dy = ease(t, debut, debut + 0.5, 24, 0);
  const w = texte.length * taille * 0.55;
  const x0 = ancre === "middle" ? x - w / 2 : x;
  return (
    <g opacity={o} transform={`translate(0 ${dy})`}>
      <text x={x} y={y} fontFamily={POLICE} fontSize={taille} fontWeight="900" fill={couleur} textAnchor={ancre}>{texte}</text>
      <rect x={x0} y={y + 16} width={w * ease(t, debut + 0.2, debut + 0.8)} height="8" rx="4" fill={C.ambre} />
    </g>
  );
};
