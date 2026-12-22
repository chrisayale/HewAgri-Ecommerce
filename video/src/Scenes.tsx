import React from "react";
import { interpolateColors } from "remotion";
import { C } from "./timeline";
import {
  AMINA, Banque, Bulle, Cacao, Cafe, Camion, CartePVC, Coche, Cooperative, Eclair, Entrepot, ESPERANCE, Femme, Homme,
  IconeCulture, Logo, Mais, NADINE, Nuage, OndesNFC, Piece, Pluie, POLICE, Puce, QR, Sac, Sol, Soleil, Telephone,
  TitreEcran, COULEUR_CULTURE, NOM_CULTURE, ease, fondu, lin, pop,
} from "./Elements";

/**
 * Les cinq scènes. Chaque scène reçoit `t`, son temps local en secondes, et
 * enchaîne des « plans » (phases) qui se fondent les uns dans les autres.
 */
type P = { t: number };
type Culture = "mais" | "cafe" | "cacao";

/** Opacité d'un plan [a, b] avec fondus de 0,4 s. */
const plan = (t: number, a: number, b: number) => fondu(t, a, a + 0.4, b - 0.4, b);
const Plan: React.FC<{ t: number; a: number; b: number; children: React.ReactNode }> = ({ t, a, b, children }) => {
  const o = plan(t, a, b);
  if (o <= 0) return null;
  return <g opacity={o}>{children}</g>;
};

const T: React.FC<{ x: number; y: number; taille?: number; poids?: number; couleur?: string; ancre?: "start" | "middle" | "end"; children: React.ReactNode; opacite?: number; espace?: number }> =
  ({ x, y, taille = 24, poids = 700, couleur = C.encre, ancre = "start", children, opacite = 1, espace = 0 }) => (
    <text x={x} y={y} fontFamily={POLICE} fontSize={taille} fontWeight={poids} fill={couleur} textAnchor={ancre} opacity={opacite} letterSpacing={espace}>{children}</text>
  );

/** Carte blanche avec ombre douce. */
const Carte: React.FC<{ x: number; y: number; w: number; h: number; r?: number; fond?: string; children?: React.ReactNode; opacite?: number }> = ({ x, y, w, h, r = 28, fond = "#fff", children, opacite = 1 }) => (
  <g transform={`translate(${x} ${y})`} opacity={opacite}>
    <rect x="0" y="14" width={w} height={h} rx={r} fill="#1E2A24" opacity="0.08" />
    <rect width={w} height={h} rx={r} fill={fond} />
    {children}
  </g>
);

/** Étiquette de nom au-dessus d'une productrice. */
const Etiquette: React.FC<{ x: number; y: number; nom: string; culture: Culture; t: number; debut: number }> = ({ x, y, nom, culture, t, debut }) => {
  const a = pop(t, debut);
  return (
    <g transform={`translate(${x} ${y}) scale(${a})`} opacity={Math.min(1, a * 1.5)}>
      <rect x="-118" y="-36" width="236" height="72" rx="36" fill="#fff" />
      <rect x="-118" y="-36" width="236" height="72" rx="36" fill="none" stroke={COULEUR_CULTURE[culture]} strokeWidth="4" />
      <circle cx="-80" cy="0" r="25" fill={COULEUR_CULTURE[culture]} opacity="0.18" />
      <IconeCulture culture={culture} x={-80} y={2} s={0.9} />
      <T x={-44} y={-4} taille={25} poids={900}>{nom}</T>
      <T x={-44} y={22} taille={16} poids={700} couleur={C.gris}>{`${NOM_CULTURE[culture]} · RDC`}</T>
    </g>
  );
};

/** Petite flèche animée (flux). */
const Fleche: React.FC<{ x1: number; y1: number; x2: number; y2: number; t: number; debut: number; couleur?: string }> = ({ x1, y1, x2, y2, t, debut, couleur = C.foret }) => {
  const k = ease(t, debut, debut + 0.7);
  const xe = x1 + (x2 - x1) * k, ye = y1 + (y2 - y1) * k;
  const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  if (k <= 0) return null;
  return (
    <g>
      <line x1={x1} y1={y1} x2={xe} y2={ye} stroke={couleur} strokeWidth="7" strokeLinecap="round" strokeDasharray="2 16" />
      <path transform={`translate(${xe} ${ye}) rotate(${ang})`} d="M -6 -14 L 14 0 L -6 14 Z" fill={couleur} />
    </g>
  );
};

/** Pièce qui voyage le long d'un segment, en boucle. */
const PieceEnRoute: React.FC<{ x1: number; y1: number; x2: number; y2: number; t: number; debut: number; fin: number; decalage?: number }> = ({ x1, y1, x2, y2, t, debut, fin, decalage = 0 }) => {
  if (t < debut || t > fin) return null;
  const k = ((t - debut) * 0.9 + decalage) % 1;
  return <Piece x={x1 + (x2 - x1) * k} y={y1 + (y2 - y1) * k - Math.sin(k * Math.PI) * 30} s={0.8} />;
};

/* ================================================================== */
/*  SCÈNE 1 — Une histoire vraie, trois visages, un même défi          */
/* ================================================================== */
export const Scene1: React.FC<P> = ({ t }) => {
  const tempete = ease(t, 6.8, 7.8) * (1 - ease(t, 9.4, 10.2));
  const canicule = ease(t, 9.4, 10.4);
  const ciel = interpolateColors(tempete, [0, 1], [C.ciel, "#8A98A0"]);
  const cielFinal = interpolateColors(canicule, [0, 1], [ciel, "#F6D8A8"]);
  const fane = t > 9.9;
  const humeur = t < 6.9 ? "souriante" : "inquiete";
  const perte = t > 17;
  const flash = t > 8.1 && t < 8.35 ? 0.55 : t > 8.9 && t < 9.05 ? 0.4 : 0;
  const femmes = [
    { ...AMINA, x: 400, culture: "mais" as Culture, nom: "Amina", d: 0.9 },
    { ...ESPERANCE, x: 960, culture: "cafe" as Culture, nom: "Espérance", d: 2.6 },
    { ...NADINE, x: 1520, culture: "cacao" as Culture, nom: "Nadine", d: 4.3 },
  ];
  return (
    <g>
      <rect width="1920" height="1080" fill={cielFinal} />
      <Soleil x={1680} y={210} t={t} couleur={canicule > 0.5 ? "#F08A2E" : C.or} s={1 + canicule * 0.5} />
      {/* Collines */}
      <path d="M 0 700 Q 300 560 640 660 T 1300 640 T 1920 620 L 1920 860 L 0 860 Z" fill={interpolateColors(canicule, [0, 1], [C.feuilleClaire, "#C9B26C"])} opacity="0.75" />
      <path d="M 0 760 Q 480 660 960 740 T 1920 720 L 1920 860 L 0 860 Z" fill={interpolateColors(canicule, [0, 1], [C.feuille, "#B39B5E"])} opacity="0.65" />
      <Sol y={850} sec={canicule} />
      {/* Nuages : blancs puis orage */}
      <Nuage x={260 + t * 12} y={170} s={0.8} opacite={1 - tempete} />
      <Nuage x={1100 - t * 8} y={130} s={0.6} opacite={1 - tempete} />
      {tempete > 0 && <>
        <Nuage x={360} y={lin(t, 6.8, 7.6, -160, 170)} s={1.25} sombre opacite={tempete} />
        <Nuage x={980} y={lin(t, 6.8, 7.6, -180, 140)} s={1.4} sombre opacite={tempete} />
        <Nuage x={1560} y={lin(t, 6.8, 7.6, -160, 180)} s={1.2} sombre opacite={tempete} />
        <Pluie x={0} y={200} w={1920} h={660} t={t} densite={70} opacite={tempete} />
        <Eclair x={1040} y={210} opacite={t > 8.1 && t < 8.45 ? 1 : 0} s={1.2} />
      </>}
      {/* Cultures et productrices */}
      {femmes.map((f, i) => {
        const a = pop(t, f.d - 0.4, 0.7);
        const Culture = f.culture === "mais" ? Mais : f.culture === "cafe" ? Cafe : Cacao;
        return (
          <g key={f.id} opacity={Math.min(1, a * 1.4)}>
            <Culture x={f.x - 175} y={870} t={t} s={0.8} croissance={a} fane={fane} decalage={i} />
            <Culture x={f.x + 175} y={880} t={t} s={0.7} croissance={a} fane={fane} decalage={i + 0.5} />
            <g transform={`translate(0 ${(1 - a) * 60})`}>
              <Femme {...f} t={t} y={905} s={0.86} humeur={humeur} bras={t < f.d + 1.3 ? "vague" : "repos"} />
            </g>
            <Etiquette x={f.x} y={388} nom={f.nom} culture={f.culture} t={t} debut={f.d + 0.2} />
          </g>
        );
      })}
      <rect width="1920" height="1080" fill="#fff" opacity={flash} />
      <TitreEcran t={t} debut={0.4} fin={6.7} texte="Une histoire vraie, en RDC" y={190} />
      <TitreEcran t={t} debut={7.1} fin={12} texte="Un climat imprévisible" y={190} couleur={canicule > 0.3 ? C.cacao : C.blanc} />
      {/* Les questions */}
      {[["Quand planter ?", 400, 12.3], ["Où ?", 960, 13.2], ["Comment ?", 1520, 14.1], ["Quelle semence ?", 960, 15.0]].map(([q, x, d], i) => {
        const a = pop(t, d as number) * (1 - ease(t, 16.8, 17.2));
        if (a <= 0) return null;
        const y = i === 3 ? 250 : 270 + Math.sin(t * 2 + i) * 6;
        return (
          <g key={i} transform={`translate(${x} ${y}) scale(${a})`}>
            <rect x={-((q as string).length * 15 + 40) / 2} y="-42" width={(q as string).length * 15 + 40} height="84" rx="42" fill={C.encre} />
            <path d="M -14 40 L 0 62 L 14 40 Z" fill={C.encre} />
            <T x={0} y={13} taille={34} poids={900} couleur={C.or} ancre="middle">{q}</T>
          </g>
        );
      })}
      {/* −60 % */}
      {perte && (
        <g opacity={ease(t, 17, 17.5)}>
          <rect width="1920" height="1080" fill={C.encre} opacity="0.55" />
          <Carte x={560} y={220} w={800} h={560} r={40}>
            <T x={400} y={86} taille={30} poids={800} couleur={C.gris} ancre="middle">Pertes de rendement</T>
            <T x={400} y={262} taille={170} poids={900} couleur={C.alerte} ancre="middle">{`-${Math.round(lin(t, 17.3, 19, 0, 60))} %`}</T>
            <T x={400} y={312} taille={26} poids={700} couleur={C.gris} ancre="middle">et parfois plus</T>
            <T x={400} y={356} taille={19} poids={800} couleur={C.gris} ancre="middle" espace={1.5}>RENDEMENT RESTANT</T>
            {(["mais", "cafe", "cacao"] as Culture[]).map((c, i) => {
              const h = lin(t, 17.6 + i * 0.25, 19.2 + i * 0.25, 150, 150 * (0.38 - i * 0.03));
              return (
                <g key={c} transform={`translate(${210 + i * 190} 520)`}>
                  <rect x="-40" y={-150} width="80" height="150" rx="10" fill={C.cremeFonce} />
                  <rect x="-40" y={-h} width="80" height={h} rx="10" fill={COULEUR_CULTURE[c]} />
                  <IconeCulture culture={c} x={-62} y={-20} s={0.7} />
                  <T x={0} y={30} taille={20} poids={800} ancre="middle">{NOM_CULTURE[c]}</T>
                </g>
              );
            })}
          </Carte>
        </g>
      )}
    </g>
  );
};

/* ================================================================== */
/*  SCÈNE 2 — HewAgri AI & alertes au quotidien                        */
/* ================================================================== */
const POLYGONES: { culture: Culture; nom: string; pts: [number, number][]; ha: string }[] = [
  { culture: "mais", nom: "Amina", ha: "1,2 ha", pts: [[300, 330], [620, 290], [700, 520], [520, 640], [270, 560]] },
  { culture: "cafe", nom: "Espérance", ha: "0,8 ha", pts: [[820, 300], [1110, 330], [1150, 560], [900, 620], [780, 470]] },
  { culture: "cacao", nom: "Nadine", ha: "1,5 ha", pts: [[1250, 360], [1600, 300], [1660, 600], [1380, 680], [1230, 560]] },
];

const perimetre = (pts: [number, number][]) => pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);

export const Scene2: React.FC<P> = ({ t }) => {
  return (
    <g>
      <rect width="1920" height="1080" fill={C.creme} />
      {/* Plan A : inscription sur le POS de la coopérative */}
      <Plan t={t} a={0} b={5.6}>
        <Sol y={860} couleur={C.cremeFonce} />
        <Cooperative x={300} y={870} s={0.95} />
        <g transform={`translate(${lin(t, 0, 1, 80, 0)} 0)`}>
          <rect x="690" y="250" width="600" height="420" rx="34" fill={C.encre} />
          <rect x="712" y="272" width="556" height="376" rx="20" fill="#F4F7F5" />
          <rect x="712" y="272" width="556" height="62" rx="20" fill={C.foret} />
          <rect x="712" y="310" width="556" height="24" fill={C.foret} />
          <T x={740} y={313} taille={24} poids={900} couleur="#fff">HewAgri POS</T>
          <T x={1240} y={313} taille={18} poids={700} couleur={C.or} ancre="end">Inscription membre</T>
          {[[AMINA, "Amina", "mais", 1.0], [ESPERANCE, "Espérance", "cafe", 2.2], [NADINE, "Nadine", "cacao", 3.4]].map(([f, nom, c, d], i) => {
            const a = pop(t, d as number);
            return (
              <g key={i} transform={`translate(740 ${360 + i * 92})`} opacity={Math.min(1, a * 1.5)}>
                <rect width="500" height="76" rx="16" fill="#fff" stroke="#E3E8E5" strokeWidth="2" />
                <circle cx="40" cy="38" r="24" fill={(f as typeof AMINA).foulard} />
                <T x={40} y={47} taille={24} poids={900} couleur="#fff" ancre="middle">{(nom as string)[0]}</T>
                <T x={80} y={34} taille={22} poids={900}>{nom as string}</T>
                <T x={80} y={60} taille={16} poids={700} couleur={C.gris}>{`${NOM_CULTURE[c as Culture]} · Coop. du Kivu`}</T>
                <g transform="translate(330 38)"><IconeCulture culture={c as Culture} x={0} y={0} s={0.8} /></g>
                <Coche x={460} y={38} r={20 * pop(t, (d as number) + 0.5)} />
              </g>
            );
          })}
        </g>
        {[[AMINA, 1460], [ESPERANCE, 1620], [NADINE, 1780]].map(([f, x], i) => (
          <Femme key={i} {...(f as typeof AMINA)} t={t} x={x as number} y={880} s={0.62} bras={i === 0 ? "vague" : "repos"} />
        ))}
        <TitreEcran t={t} debut={0.3} fin={5.4} texte="Inscription au POS" y={170} />
      </Plan>

      {/* Plan B : champs tracés en polygones GPS */}
      <Plan t={t} a={5.3} b={10.7}>
        <g>
          <rect x="140" y="200" width="1640" height="600" rx="36" fill="#5E8C4E" />
          <g opacity="0.35">
            {Array.from({ length: 16 }).map((_, i) => <path key={i} d={`M ${140 + i * 110} 200 Q ${190 + i * 110} 500 ${130 + i * 110} 800`} stroke="#2F5A2A" strokeWidth="26" fill="none" opacity="0.5" />)}
            <path d="M 140 720 Q 700 640 1100 700 T 1780 660" stroke="#C9B48A" strokeWidth="22" fill="none" />
            <path d="M 760 200 Q 740 500 790 800" stroke="#6FA3C9" strokeWidth="18" fill="none" />
          </g>
          {POLYGONES.map((p, i) => {
            const L = perimetre(p.pts);
            const k = ease(t, 6.0 + i * 0.9, 7.4 + i * 0.9);
            const cx = p.pts.reduce((s, q) => s + q[0], 0) / p.pts.length, cy = p.pts.reduce((s, q) => s + q[1], 0) / p.pts.length;
            const d = "M " + p.pts.map((q) => q.join(" ")).join(" L ") + " Z";
            return (
              <g key={p.culture}>
                <path d={d} fill={COULEUR_CULTURE[p.culture]} opacity={0.32 * ease(t, 7.0 + i * 0.9, 7.6 + i * 0.9)} />
                <path d={d} fill="none" stroke="#fff" strokeWidth="6" strokeDasharray={L} strokeDashoffset={L * (1 - k)} strokeLinejoin="round" />
                {p.pts.map((q, j) => <circle key={j} cx={q[0]} cy={q[1]} r={9 * lin(k, j / p.pts.length, j / p.pts.length + 0.1)} fill="#fff" stroke={COULEUR_CULTURE[p.culture]} strokeWidth="4" />)}
                <g transform={`translate(${cx} ${cy}) scale(${pop(t, 7.3 + i * 0.9)})`}>
                  <rect x="-100" y="-44" width="200" height="88" rx="18" fill="#fff" />
                  <IconeCulture culture={p.culture} x={-66} y={0} s={0.9} />
                  <T x={-38} y={-6} taille={22} poids={900}>{p.nom}</T>
                  <T x={-38} y={22} taille={17} poids={700} couleur={C.gris}>{`${NOM_CULTURE[p.culture]} · ${p.ha}`}</T>
                </g>
              </g>
            );
          })}
          {/* Coordonnées GPS */}
          <g transform="translate(180 236)" opacity={ease(t, 5.8, 6.3)}>
            <rect width="330" height="52" rx="26" fill={C.encre} opacity="0.85" />
            <circle cx="30" cy="26" r="9" fill={C.feuilleClaire} opacity={0.5 + 0.5 * Math.sin(t * 6)} />
            <T x={52} y={34} taille={20} poids={800} couleur="#fff">GPS · 1,6792° S  29,2228° E</T>
          </g>
          <g transform={`translate(1740 236) scale(${pop(t, 8.9)})`}>
            <rect x="-420" width="420" height="64" rx="32" fill="#fff" />
            <Coche x={-386} y={32} r={20} />
            <T x={-356} y={41} taille={23} poids={900} couleur={C.foret}>Abonnement mensuel actif</T>
          </g>
        </g>
        <TitreEcran t={t} debut={5.6} fin={10.5} texte="Chaque champ cartographié" y={150} />
      </Plan>

      {/* Plan C : matin et soir, SMS & WhatsApp, langues locales */}
      <Plan t={t} a={10.4} b={15.8}>
        <Carte x={180} y={250} w={700} h={480}>
          <T x={350} y={70} taille={28} poids={900} ancre="middle">Deux alertes par jour</T>
          <g transform="translate(180 260)">
            <Soleil x={0} y={0} t={t} s={0.75} />
            <T x={0} y={130} taille={34} poids={900} ancre="middle">06:00</T>
            <T x={0} y={168} taille={22} poids={700} couleur={C.gris} ancre="middle">Matin</T>
          </g>
          <g transform="translate(520 260)">
            <circle r="58" fill={C.banque} />
            <circle cx="22" cy="-16" r="50" fill="#fff" />
            {[[-60, -60], [70, 40], [-40, 60]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5" fill={C.or} opacity={0.5 + 0.5 * Math.sin(t * 5 + i)} />)}
            <T x={0} y={130} taille={34} poids={900} ancre="middle">18:00</T>
            <T x={0} y={168} taille={22} poids={700} couleur={C.gris} ancre="middle">Soir</T>
          </g>
          <path d={`M 260 260 L ${260 + 180 * ease(t, 11, 12.2)} 260`} stroke={C.ambre} strokeWidth="6" strokeDasharray="4 14" strokeLinecap="round" />
        </Carte>
        <g transform={`translate(1010 250) scale(${pop(t, 11.2)})`}>
          <Carte x={0} y={0} w={730} h={220}>
            <g transform="translate(70 110)">
              <circle r="44" fill="#25D366" />
              <path d="M -18 20 L -24 34 L -8 28 Q 0 32 8 30 Q 28 24 28 0 Q 28 -28 0 -28 Q -28 -28 -28 0 Q -28 12 -18 20 Z" fill="#fff" />
            </g>
            <g transform="translate(180 110)">
              <circle r="44" fill={C.banque} />
              <rect x="-26" y="-18" width="52" height="36" rx="8" fill="#fff" /><path d="M -26 -14 L 0 6 L 26 -14" stroke={C.banque} strokeWidth="5" fill="none" />
            </g>
            <T x={250} y={98} taille={34} poids={900}>WhatsApp ou SMS</T>
            <T x={250} y={140} taille={22} poids={700} couleur={C.gris}>même sans smartphone</T>
          </Carte>
        </g>
        {["Swahili", "Lingala", "Kikongo", "Tshiluba", "Français"].map((l, i) => (
          <g key={l} transform={`translate(${1060 + (i % 3) * 230} ${560 + Math.floor(i / 3) * 96}) scale(${pop(t, 12.2 + i * 0.3)})`}>
            <Puce x={100} y={0} texte={l} fond={i === 4 ? C.cremeFonce : C.foret} couleur={i === 4 ? C.encre : "#fff"} taille={26} />
          </g>
        ))}
        <TitreEcran t={t} debut={10.7} fin={15.6} texte="Dans leur langue" y={170} />
      </Plan>

      {/* Plan D : alerte de semis pour Amina (maïs) */}
      <Plan t={t} a={15.5} b={21.6}>
        <Sol y={860} />
        <Mais x={160} y={880} t={t} s={0.75} croissance={ease(t, 18, 20)} />
        <Mais x={640} y={880} t={t} s={0.65} croissance={ease(t, 18.4, 20.4)} />
        <Femme {...AMINA} t={t} x={400} y={900} s={0.95} bras="telephone" humeur={t > 18 ? "joyeuse" : "souriante"} />
        <Telephone x={820} y={180} s={1.05} heure="18:00" fond="#ECE5DD">
          <rect width="268" height="64" fill="#075E54" />
          <circle cx="34" cy="32" r="20" fill={C.or} />
          <T x={34} y={39} taille={18} poids={900} couleur={C.foret} ancre="middle">H</T>
          <T x={64} y={30} taille={17} poids={900} couleur="#fff">HewAgri AI</T>
          <T x={64} y={50} taille={13} poids={600} couleur="#CFE9E3">Alerte · Maïs · Amina</T>
          <Bulle x={14} y={96} t={t} debut={16.3} largeur={240} entete="Conseil de semis" lignes={["Demain, semez le", "maïs avec la variété", "adaptée à votre zone."]} sous={["Kesho, pandeni mahindi…", "(Swahili)"]} couleur="#fff" />
          <Bulle x={14} y={330} t={t} debut={17.6} largeur={240} lignes={["🌧 Pluie utile demain", "🌱 Sol prêt à semer"]} couleur="#DCF8C6" />
        </Telephone>
        <g transform={`translate(1290 260) scale(${pop(t, 18.2)})`}>
          <Carte x={0} y={0} w={460} h={420}>
            <T x={30} y={58} taille={24} poids={900}>Recommandation IA</T>
            {[["Date de semis", "Demain, 7 h"], ["Variété", "Adaptée au sol"], ["Zone", "Nord-Kivu"], ["Pluie (72 h)", "38 mm"]].map(([k, v], i) => (
              <g key={k} transform={`translate(30 ${104 + i * 74})`} opacity={ease(t, 18.6 + i * 0.35, 19 + i * 0.35)}>
                <rect width="400" height="60" rx="14" fill={C.creme} />
                <T x={20} y={38} taille={20} poids={700} couleur={C.gris}>{k}</T>
                <T x={380} y={38} taille={21} poids={900} ancre="end">{v}</T>
              </g>
            ))}
          </Carte>
        </g>
        <TitreEcran t={t} debut={15.8} fin={21.3} texte="Semer au bon moment" y={205} x={1520} taille={46} />
      </Plan>

      {/* Plan E : alerte pluie pour Espérance (café) et Nadine (cacao) */}
      <Plan t={t} a={21.3} b={27.7}>
        <rect width="1920" height="1080" fill="#E4EEF2" />
        <Sol y={860} couleur="#9DBF86" />
        <Nuage x={1560} y={330} s={0.9} sombre />
        <Pluie x={1440} y={370} w={260} h={300} t={t} densite={14} opacite={0.7} />
        <Cafe x={110} y={880} t={t} s={0.7} />
        <Cacao x={1820} y={880} t={t} s={0.65} />
        <Femme {...ESPERANCE} t={t} x={300} y={900} s={0.9} bras="telephone" />
        <Femme {...NADINE} t={t} x={1620} y={900} s={0.9} bras="telephone" flip />
        <Carte x={560} y={330} w={800} h={430} r={36}>
          <g transform="translate(40 40)">
            <rect width="96" height="40" rx="20" fill={C.banque} />
            <T x={48} y={27} taille={19} poids={900} couleur="#fff" ancre="middle">SMS</T>
          </g>
          <T x={156} y={68} taille={22} poids={800} couleur={C.gris}>HewAgri AI · 07:12</T>
          <T x={40} y={140} taille={40} poids={900}>Pas de pulvérisation</T>
          <T x={40} y={190} taille={40} poids={900}>aujourd'hui.</T>
          <T x={40} y={250} taille={30} poids={700} couleur={C.banque}>Pluie prévue dans 30 minutes.</T>
          {/* Compte à rebours */}
          <g transform="translate(160 350)">
            <circle r="52" fill="none" stroke={C.cremeFonce} strokeWidth="12" />
            <circle r="52" fill="none" stroke={C.banque} strokeWidth="12" strokeDasharray={327} strokeDashoffset={327 * ease(t, 22.5, 27, 0, 0.35)} transform="rotate(-90)" strokeLinecap="round" />
            <T x={0} y={4} taille={30} poids={900} ancre="middle">{`${Math.round(lin(t, 22.5, 27, 30, 20))}`}</T>
            <T x={0} y={28} taille={15} poids={700} couleur={C.gris} ancre="middle">min</T>
          </g>
          {/* Pulvérisateur barré */}
          <g transform="translate(420 350)" opacity={ease(t, 23.2, 23.7)}>
            <rect x="-28" y="-30" width="56" height="70" rx="14" fill={C.feuille} />
            <path d="M 0 -30 L 0 -48 L 46 -48" stroke={C.encre} strokeWidth="7" fill="none" strokeLinecap="round" />
            <circle r="62" fill="none" stroke={C.alerte} strokeWidth="9" />
            <path d="M -44 -44 L 44 44" stroke={C.alerte} strokeWidth="9" strokeLinecap="round" />
          </g>
          <g transform="translate(560 320)" opacity={ease(t, 23.8, 24.3)}>
            <Puce x={100} y={0} texte="Café" fond="#FBE3E2" couleur={C.cerise} taille={22} />
            <Puce x={100} y={62} texte="Cacao" fond="#F6E5D8" couleur={C.cacao} taille={22} />
          </g>
        </Carte>
        <TitreEcran t={t} debut={21.6} fin={27.4} texte="Protéger chaque traitement" y={150} />
      </Plan>

      {/* Plan F : récoltes abondantes */}
      <Plan t={t} a={27.4} b={30.2}>
        <rect width="1920" height="1080" fill={C.ciel} />
        <Soleil x={1700} y={180} t={t} />
        <Sol y={850} />
        {[0, 1, 2, 3].map((i) => <Mais key={`m${i}`} x={90 + i * 120} y={880} t={t} s={0.8} croissance={ease(t, 27.5 + i * 0.1, 28.4)} decalage={i} />)}
        {[0, 1, 2].map((i) => <Cafe key={`c${i}`} x={780 + i * 180} y={880} t={t} s={0.75} croissance={ease(t, 27.6 + i * 0.1, 28.5)} decalage={i} />)}
        {[0, 1, 2].map((i) => <Cacao key={`k${i}`} x={1440 + i * 190} y={880} t={t} s={0.7} croissance={ease(t, 27.7 + i * 0.1, 28.6)} decalage={i} />)}
        <Femme {...AMINA} t={t} x={330} y={930} s={0.85} humeur="joyeuse" bras="leve" />
        <Femme {...ESPERANCE} t={t} x={960} y={930} s={0.85} humeur="joyeuse" bras="leve" />
        <Femme {...NADINE} t={t} x={1590} y={930} s={0.85} humeur="joyeuse" bras="leve" />
        <g transform={`translate(960 200) scale(${pop(t, 28)})`}>
          <rect x="-300" y="-50" width="600" height="100" rx="50" fill={C.foret} />
          <path d="M -262 14 L -236 -12 L -218 4 L -192 -24" stroke={C.or} strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <T x={36} y={14} taille={40} poids={900} couleur="#fff" ancre="middle">Récoltes abondantes</T>
        </g>
      </Plan>
    </g>
  );
};

/* ================================================================== */
/*  SCÈNE 3 — Fin des intermédiaires, coopérative & carte NFC          */
/* ================================================================== */
const POS: React.FC<{ x: number; y: number; t: number; recu?: number; ecran?: React.ReactNode }> = ({ x, y, t, recu = 0, ecran }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect x="-150" y="-20" width="300" height="200" rx="26" fill={C.encre} />
    <rect x="-130" y="0" width="260" height="140" rx="12" fill="#F4F7F5" />
    <g transform="translate(-130 0)">{ecran}</g>
    <rect x="-110" y="-30" width="220" height="16" rx="8" fill="#0d1411" />
    {recu > 0 && (
      <g transform={`translate(-95 ${-30 - 300 * recu})`}>
        <rect width="190" height={300 * recu + 8} fill="#fff" stroke="#E0E0E0" strokeWidth="2" />
        <g opacity={recu > 0.6 ? 1 : 0}>
          <T x={95} y={34} taille={17} poids={900} ancre="middle">REÇU D'APPORT</T>
          <T x={16} y={66} taille={14} poids={700} couleur={C.gris}>Membre : Amina</T>
          <T x={16} y={88} taille={14} poids={700} couleur={C.gris}>Lot : Maïs · 50 kg</T>
          <T x={16} y={110} taille={14} poids={700} couleur={C.gris}>Entrepôt : Coop. Kivu</T>
          <QR x={50} y={128} taille={90} graine={3} />
          <T x={95} y={252} taille={13} poids={900} couleur={C.foret} ancre="middle">Scanner pour</T>
          <T x={95} y={270} taille={13} poids={900} couleur={C.foret} ancre="middle">réclamer le paiement</T>
        </g>
      </g>
    )}
    <OndesNFC x={150} y={60} t={t} />
  </g>
);

export const Scene3: React.FC<P> = ({ t }) => {
  const cultures: Culture[] = ["mais", "cafe", "cacao"];
  const femmes = [AMINA, ESPERANCE, NADINE];
  // Plan D : trois apports successifs (maïs, café, cacao).
  const apport = Math.min(2, Math.max(0, Math.floor((t - 12) / 1.7)));
  const ta = (t - 12) - apport * 1.7;
  return (
    <g>
      <rect width="1920" height="1080" fill={C.creme} />
      {/* Plan A : l'intermédiaire impose ses prix */}
      <Plan t={t} a={0} b={4.6}>
        <Sol y={860} couleur={C.cremeFonce} />
        <rect x="1196" y="440" width="16" height="420" fill={C.cafe} />
        <rect x="1708" y="440" width="16" height="420" fill={C.cafe} />
        <rect x="1180" y="420" width="560" height="40" rx="8" fill={C.cacao} />
        <path d="M 1150 420 L 1460 330 L 1770 420 Z" fill={C.alerte} opacity="0.85" />
        <Homme id="intermediaire" t={t} x={1460} y={900} s={0.9} peau="#5A3A28" chemise="#8C8C8C" chapeau="#3A3A3A" humeur="ruse" bras="tend" />
        <g transform={`translate(1700 560) rotate(${Math.sin(t * 3) * 6})`}>
          <path d="M 0 -60 L 0 -10" stroke={C.encre} strokeWidth="4" />
          <rect x="-90" y="-10" width="180" height="110" rx="14" fill="#fff" stroke={C.alerte} strokeWidth="5" />
          <T x={0} y={36} taille={22} poids={800} couleur={C.gris} ancre="middle">Prix proposé</T>
          <T x={0} y={80} taille={38} poids={900} couleur={C.alerte} ancre="middle">-40 %</T>
        </g>
        {femmes.map((f, i) => (
          <g key={f.id}>
            <Femme {...f} t={t} x={260 + i * 270} y={900} s={0.82} humeur="inquiete" />
            <Sac culture={cultures[i]} x={350 + i * 270} y={905} s={0.7} />
          </g>
        ))}
        <TitreEcran t={t} debut={0.3} fin={4.4} texte="Des prix imposés" y={190} />
      </Plan>

      {/* Plan B : vendre ensemble */}
      <Plan t={t} a={4.3} b={8.3}>
        <Sol y={860} couleur={C.cremeFonce} />
        <Cooperative x={960} y={870} s={1.05} />
        <g transform="translate(960 380)" opacity={ease(t, 5.8, 6.4)}>
          <rect x="-150" y="-34" width="300" height="68" rx="34" fill={C.or} />
          <T x={0} y={11} taille={28} poids={900} couleur={C.foretFonce} ancre="middle">100 % digitalisée</T>
        </g>
        {femmes.map((f, i) => {
          const xs = [260, 1660, 1440][i], xe = [520, 1400, 1640][i];
          const x = lin(t, 4.6, 6.4, xs, xe);
          return <Femme key={f.id} {...f} t={t} x={i === 0 ? x : i === 1 ? x : lin(t, 4.6, 6.4, 1900, 1660)} y={900} s={0.8} humeur="souriante" bras={t > 6.5 ? "leve" : "repos"} flip={i !== 0} />;
        })}
        <TitreEcran t={t} debut={4.6} fin={8.1} texte="Vendre ensemble" y={190} />
      </Plan>

      {/* Plan C : les cartes PVC/NFC */}
      <Plan t={t} a={8.0} b={12.3}>
        {cultures.map((c, i) => {
          const a = ease(t, 8.3 + i * 0.35, 9.1 + i * 0.35);
          const rot = (i - 1) * 9 * a;
          return (
            <g key={c} transform={`translate(${960 + (i - 1) * 330 * a} ${560 - Math.abs(i - 1) * -30 * a + (1 - a) * 400}) rotate(${rot})`} opacity={a}>
              <CartePVC x={-190} y={-120} nom={["Amina", "Espérance", "Nadine"][i]} culture={c} numero={`HWG-KV-00${41 + i}`} t={t} graine={i + 11} />
            </g>
          );
        })}
        <g transform={`translate(960 860) scale(${pop(t, 9.8)})`}>
          {[["Puce NFC", 0], ["QR code", 1], ["Identité membre", 2]].map(([l, i]) => (
            <g key={l as string} transform={`translate(${((i as number) - 1) * 300} 0)`}>
              <Coche x={-90} y={0} r={18} />
              <T x={-62} y={9} taille={26} poids={800}>{l}</T>
            </g>
          ))}
        </g>
        <TitreEcran t={t} debut={8.3} fin={12.1} texte="Une carte par membre" y={190} />
      </Plan>

      {/* Plan D : apport scanné, pesé et stocké */}
      <Plan t={t} a={12.0} b={17.3}>
        <Sol y={860} couleur={C.cremeFonce} />
        <Entrepot x={1520} y={870} titre="ENTREPÔT COOP." />
        <Femme {...femmes[apport]} t={t} x={260} y={900} s={0.85} bras="carte" />
        <g transform={`translate(${lin(ta, 0, 0.45, 330, 830)} ${lin(ta, 0, 0.45, 640, 470)}) rotate(${lin(ta, 0, 0.45, -12, 0)})`} opacity={fondu(ta, 0, 0.1, 1.0, 1.2)}>
          <rect width="110" height="70" rx="10" fill={C.foret} /><QR x={60} y={14} taille={38} graine={apport + 11} />
        </g>
        <POS x={720} y={440} t={t} ecran={
          <g>
            <rect width="260" height="40" rx="12" fill={C.foret} />
            <T x={130} y={27} taille={17} poids={900} couleur="#fff" ancre="middle">Apport · carte lue ✓</T>
            <T x={18} y={72} taille={18} poids={900}>{["Amina", "Espérance", "Nadine"][apport]}</T>
            <T x={18} y={100} taille={16} poids={700} couleur={C.gris}>{`${NOM_CULTURE[cultures[apport]]} · lot n° ${128 + apport}`}</T>
            <T x={242} y={128} taille={22} poids={900} couleur={C.foret} ancre="end">{`${Math.round(lin(ta, 0.2, 1.0, 0, [50, 30, 40][apport]))} kg`}</T>
          </g>
        } />
        {/* Balance et sac qui part au stock */}
        <g>
          <rect x="960" y="820" width="220" height="40" rx="10" fill="#7F8D86" />
          <rect x="1050" y="760" width="40" height="60" fill="#9AA8A1" />
          <rect x="940" y="740" width="260" height="22" rx="8" fill="#BFC7C3" />
          <Sac culture={cultures[apport]} x={lin(ta, 1.05, 1.6, 1070, 1500)} y={740 - (ta > 1.05 && ta < 1.6 ? Math.sin(((ta - 1.05) / 0.55) * Math.PI) * 60 : 0)} s={0.8} />
        </g>
        <g transform="translate(1520 470)">
          <rect x="-170" y="-40" width="340" height="80" rx="20" fill="#fff" />
          <T x={-150} y={12} taille={24} poids={800} couleur={C.gris}>Stock</T>
          <T x={150} y={14} taille={34} poids={900} couleur={C.foret} ancre="end">{`${(12.4 + lin(t, 12.3, 17, 0, 0.12)).toFixed(2).replace(".", ",")} t`}</T>
        </g>
        <TitreEcran t={t} debut={12.3} fin={17.1} texte="Scanné, pesé, stocké" y={170} />
      </Plan>

      {/* Plan E : reçu QR */}
      <Plan t={t} a={17.0} b={22.2}>
        <g transform="translate(960 690) scale(1.35)"><POS x={0} y={0} t={t} recu={ease(t, 17.5, 19.2)} ecran={
          <g>
            <rect width="260" height="40" rx="12" fill={C.foret} />
            <T x={130} y={27} taille={17} poids={900} couleur="#fff" ancre="middle">Impression du reçu</T>
            <rect x="20" y="70" width={220 * ease(t, 17.3, 19.2)} height="20" rx="10" fill={C.ambre} />
            <T x={130} y={124} taille={17} poids={800} couleur={C.gris} ancre="middle">{t > 19.2 ? "Reçu prêt ✓" : "En cours…"}</T>
          </g>
        } /></g>
        {[["Traçabilité du lot", 470, 19.4], ["Paiement réclamable", 1450, 19.9], ["Zéro papier perdu", 1450, 20.4]].map(([l, x, d], i) => (
          <g key={i} transform={`translate(${x} ${i === 2 ? 600 : 440}) scale(${pop(t, d as number)})`}>
            <Puce x={0} y={0} texte={l as string} fond="#fff" taille={26} icone={<Coche x={0} y={0} r={16} />} />
          </g>
        ))}
        <TitreEcran t={t} debut={17.3} fin={22} texte="Un reçu QR sécurisé" y={170} />
      </Plan>
    </g>
  );
};

/* ================================================================== */
/*  SCÈNE 4 — Marketplace, transport & Mobile Money                    */
/* ================================================================== */
export const Scene4: React.FC<P> = ({ t }) => {
  const produits: { c: Culture; stock: string; prix: string }[] = [
    { c: "mais", stock: "12 t", prix: "0,45 $/kg" },
    { c: "cafe", stock: "4,2 t", prix: "3,80 $/kg" },
    { c: "cacao", stock: "6,5 t", prix: "2,90 $/kg" },
  ];
  const acheteur = { id: "acheteur", peau: "#6B4630", chemise: C.banqueClair };
  return (
    <g>
      <rect width="1920" height="1080" fill={C.creme} />
      {/* Plan A : stocks en ligne */}
      <Plan t={t} a={0} b={4.6}>
        <rect x="330" y="230" width="1260" height="620" rx="30" fill={C.encre} />
        <rect x="354" y="254" width="1212" height="572" rx="16" fill="#F7F9F8" />
        <rect x="270" y="850" width="1380" height="34" rx="17" fill="#2E3B35" />
        <rect x="354" y="254" width="1212" height="70" fill={C.foret} />
        <T x={390} y={300} taille={28} poids={900} couleur="#fff">HewAgri Marketplace</T>
        <g transform="translate(1520 289)"><rect x="-150" y="-20" width="150" height="40" rx="20" fill={C.or} /><T x={-75} y={8} taille={18} poids={900} couleur={C.foretFonce} ancre="middle">● En ligne</T></g>
        {produits.map((p, i) => {
          const a = pop(t, 0.6 + i * 0.4);
          return (
            <g key={p.c} transform={`translate(${400 + i * 390} 360) scale(${a})`} opacity={Math.min(1, a * 1.5)}>
              <rect width="350" height="420" rx="22" fill="#fff" stroke="#E3E8E5" strokeWidth="2" />
              <rect width="350" height="190" rx="22" fill={COULEUR_CULTURE[p.c]} opacity="0.16" />
              <Sac culture={p.c} x={175} y={175} s={0.95} />
              <T x={24} y={238} taille={28} poids={900}>{NOM_CULTURE[p.c]}</T>
              <T x={24} y={272} taille={18} poids={700} couleur={C.gris}>Coopérative du Kivu · RDC</T>
              <T x={24} y={318} taille={20} poids={700} couleur={C.gris}>{`Stock : ${p.stock}`}</T>
              <T x={326} y={318} taille={24} poids={900} couleur={C.foret} ancre="end">{p.prix}</T>
              <rect x="24" y="346" width="302" height="52" rx="14" fill={i === 1 && t > 3.2 ? C.foretFonce : C.foret} />
              <T x={175} y={380} taille={20} poids={900} couleur="#fff" ancre="middle">Commander</T>
            </g>
          );
        })}
        <path transform={`translate(${lin(t, 2.2, 3.1, 1300, 960)} ${lin(t, 2.2, 3.1, 820, 735)})`} d="M 0 0 L 0 40 L 10 30 L 18 48 L 25 45 L 17 27 L 32 27 Z" fill={C.encre} stroke="#fff" strokeWidth="3" />
        <TitreEcran t={t} debut={0.3} fin={4.4} texte="Stocks réunis, en ligne" y={170} />
      </Plan>

      {/* Plan B : paiement Mobile Money */}
      <Plan t={t} a={4.3} b={8.3}>
        <Homme {...acheteur} t={t} x={520} y={920} s={1} bras="telephone" humeur="souriant" />
        <Telephone x={820} y={220} s={1} heure="10:24">
          <rect width="268" height="70" fill={C.ambre} />
          <T x={134} y={44} taille={21} poids={900} couleur="#fff" ancre="middle">Mobile Money</T>
          <T x={134} y={120} taille={17} poids={700} couleur={C.gris} ancre="middle">Commande · Café 500 kg</T>
          <T x={134} y={170} taille={40} poids={900} ancre="middle">1 900 $</T>
          <rect x="34" y="210" width="200" height="56" rx="16" fill={t > 6 ? C.feuille : C.foret} />
          <T x={134} y={246} taille={20} poids={900} couleur="#fff" ancre="middle">{t > 6 ? "Payé ✓" : "Payer"}</T>
          {t > 6 && <Coche x={134} y={360} r={60 * pop(t, 6)} />}
          <T x={134} y={460} taille={16} poids={700} couleur={C.gris} ancre="middle" opacite={ease(t, 6.3, 6.7)}>Fonds sécurisés par HewAgri</T>
        </Telephone>
        {["M-Pesa", "Orange Money", "Airtel Money"].map((l, i) => (
          <g key={l} transform={`translate(1480 ${380 + i * 110}) scale(${pop(t, 5 + i * 0.3)})`}>
            <Puce x={0} y={0} texte={l} fond="#fff" taille={28} />
          </g>
        ))}
        <TitreEcran t={t} debut={4.6} fin={8.1} texte="Paiement Mobile Money" y={150} />
      </Plan>

      {/* Plan C : le transporteur partenaire */}
      <Plan t={t} a={8.0} b={12.4}>
        <rect width="1920" height="1080" fill={C.ciel} />
        <path d="M 0 640 Q 480 560 960 620 T 1920 600 L 1920 900 L 0 900 Z" fill={C.feuilleClaire} opacity="0.6" />
        <rect x="0" y="830" width="1920" height="250" fill="#8C8C8C" />
        <path d="M 0 900 L 1920 900" stroke="#fff" strokeWidth="8" strokeDasharray="60 40" strokeDashoffset={-t * 300} />
        <Cooperative x={260} y={830} s={0.7} />
        <Entrepot x={1640} y={830} s={0.8} />
        <g transform="translate(260 520)"><Puce x={0} y={0} texte="Point de collecte" fond={C.foret} couleur="#fff" taille={22} /></g>
        <Camion x={lin(t, 8.3, 11.8, 420, 1330)} y={880} t={t} s={0.9} roule={t > 8.3 && t < 11.8} />
        <g transform="translate(960 300)" opacity={ease(t, 8.8, 9.3)}>
          <Carte x={-270} y={-60} w={540} h={120} r={24}>
            <T x={30} y={52} taille={22} poids={800} couleur={C.gris}>Trajet Beni → Goma</T>
            <T x={30} y={92} taille={26} poids={900}>{`Suivi : ${Math.round(lin(t, 8.3, 11.8, 0, 100))} %`}</T>
            <rect x="300" y="72" width="210" height="16" rx="8" fill={C.cremeFonce} />
            <rect x="300" y="72" width={210 * lin(t, 8.3, 11.8)} height="16" rx="8" fill={C.foret} />
          </Carte>
        </g>
        <TitreEcran t={t} debut={8.3} fin={12.2} texte="Transporteur partenaire" y={170} />
      </Plan>

      {/* Plan D : contrôle qualité puis flux de paiement */}
      <Plan t={t} a={12.1} b={20.2}>
        <Carte x={120} y={250} w={520} h={560}>
          <T x={40} y={70} taille={28} poids={900}>Contrôle qualité</T>
          <T x={40} y={104} taille={18} poids={700} couleur={C.gris}>Entrepôt HewAgri · Goma</T>
          {[["Poids", "500 kg"], ["Humidité", "11 %"], ["Calibre", "Grade A"], ["Traçabilité", "Lot 128-130"]].map(([k, v], i) => (
            <g key={k} transform={`translate(40 ${150 + i * 90})`} opacity={ease(t, 12.4 + i * 0.35, 12.8 + i * 0.35)}>
              <rect width="440" height="70" rx="16" fill={C.creme} />
              <Coche x={38} y={35} r={18} />
              <T x={72} y={43} taille={22} poids={800}>{k}</T>
              <T x={420} y={43} taille={22} poids={900} couleur={C.foret} ancre="end">{v}</T>
            </g>
          ))}
          <g transform={`translate(260 520) scale(${pop(t, 14)})`}>
            <rect x="-170" y="-30" width="340" height="60" rx="30" fill={C.foret} />
            <T x={0} y={10} taille={24} poids={900} couleur="#fff" ancre="middle">Qualité validée</T>
          </g>
        </Carte>
        {/* Flux de paiement */}
        <g opacity={ease(t, 14.2, 14.7)}>
          {[["Acheteur", 760, 330, C.banqueClair], ["HewAgri", 1080, 330, C.foret], ["Coopérative", 1420, 330, C.ambre]].map(([l, x, y, col]) => (
            <g key={l as string} transform={`translate(${x} ${y})`}>
              <circle r="62" fill={col as string} />
              <T x={0} y={10} taille={22} poids={900} couleur="#fff" ancre="middle">{(l as string).slice(0, 1)}</T>
              <T x={0} y={100} taille={22} poids={800} ancre="middle">{l}</T>
            </g>
          ))}
          <Fleche x1={830} y1={330} x2={1005} y2={330} t={t} debut={14.4} />
          <Fleche x1={1150} y1={330} x2={1345} y2={330} t={t} debut={14.9} />
          {[AMINA, ESPERANCE, NADINE].map((f, i) => (
            <g key={f.id}>
              <Fleche x1={1420} y1={400} x2={1180 + i * 240} y2={600} t={t} debut={17.0 + i * 0.25} couleur={C.ambre} />
              <Femme {...f} t={t} x={1180 + i * 240} y={900} s={0.52} humeur={t > 17.4 ? "joyeuse" : "souriante"} bras={t > 17.6 + i * 0.25 ? "leve" : "repos"} />
              <g transform={`translate(${1180 + i * 240} 920)`}><T x={0} y={0} taille={20} poids={900} ancre="middle">{["Amina", "Espérance", "Nadine"][i]}</T></g>
            </g>
          ))}
          <PieceEnRoute x1={830} y1={300} x2={1005} y2={300} t={t} debut={14.8} fin={20} />
          <PieceEnRoute x1={1150} y1={300} x2={1345} y2={300} t={t} debut={15.2} fin={20} decalage={0.4} />
          <PieceEnRoute x1={1420} y1={400} x2={1420} y2={560} t={t} debut={17.3} fin={20} decalage={0.2} />
          <g transform="translate(1090 200)"><Puce x={0} y={0} texte="Mobile Money" fond={C.or} couleur={C.foretFonce} taille={22} /></g>
        </g>
        <TitreEcran t={t} debut={12.3} fin={20} texte="Chacune est payée" y={150} x={1090} />
      </Plan>

      {/* Plan E : l'acheteur est notifié */}
      <Plan t={t} a={19.9} b={23.2}>
        <Entrepot x={1500} y={880} s={0.9} />
        <Homme {...acheteur} t={t} x={380} y={920} s={1} bras="telephone" humeur="souriant" />
        <Telephone x={700} y={200} s={1} heure="16:05" fond="#ECE5DD">
          <rect width="268" height="64" fill="#075E54" />
          <T x={20} y={40} taille={18} poids={900} couleur="#fff">HewAgri</T>
          <Bulle x={14} y={96} t={t} debut={20.2} largeur={240} entete="Commande prête ✓" lignes={["Café · 500 kg", "Contrôle qualité OK"]} couleur="#fff" />
          <Bulle x={14} y={270} t={t} debut={20.8} largeur={240} lignes={["Retrait : Entrepôt Goma", "ou livraison à domicile"]} couleur="#DCF8C6" />
          <g transform={`translate(134 440) scale(${pop(t, 21.3)})`}>
            <QR x={-45} y={-45} taille={90} graine={21} />
          </g>
        </Telephone>
        <g transform={`translate(1150 380) scale(${pop(t, 21.6)})`}>
          <Puce x={0} y={0} texte="Retrait" fond="#fff" taille={28} icone={<Coche x={0} y={0} r={16} />} />
          <Puce x={0} y={90} texte="Livraison" fond="#fff" taille={28} icone={<Coche x={0} y={0} r={16} />} />
        </g>
        <TitreEcran t={t} debut={20.1} fin={23} texte="Retrait ou livraison" y={150} />
      </Plan>
    </g>
  );
};

/* ================================================================== */
/*  SCÈNE 5 — Passeport de données & crédit scoring                    */
/* ================================================================== */
const MOIS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const TRESO = [4, 6, 5, 8, 11, 9, 12, 15, 13, 17, 19, 22];

const TableauDeBord: React.FC<{ t: number; x: number; y: number }> = ({ t, x, y }) => {
  const w = 1320, h = 700;
  const score = Math.round(lin(t, 9.6, 12.4, 300, 782));
  const kpis: [string, string, string][] = [
    ["Ventes (12 mois)", `${Math.round(lin(t, 5.4, 7, 0, 48))} 600 $`, C.foret],
    ["Dépenses", `${Math.round(lin(t, 5.6, 7.2, 0, 19))} 200 $`, C.cacao],
    ["Cash-flow net", `+${Math.round(lin(t, 5.8, 7.4, 0, 29))} 400 $`, C.banque],
    ["Volumes livrés", `${Math.round(lin(t, 6, 7.6, 0, 76))} t`, C.ambre],
  ];
  const volumes: [Culture, number, string][] = [["mais", 1, "38 t"], ["cafe", 0.42, "16 t"], ["cacao", 0.58, "22 t"]];
  const px = (i: number) => 60 + i * 38, py = (v: number) => 250 - v * 9;
  const ligne = TRESO.map((v, i) => `${i ? "L" : "M"} ${px(i)} ${py(v)}`).join(" ");
  const kL = ease(t, 7.6, 9.6);
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect y="16" width={w} height={h} rx="32" fill="#1E2A24" opacity="0.12" />
      <rect width={w} height={h} rx="32" fill="#fff" />
      <rect width={w} height="84" rx="32" fill={C.banque} />
      <rect y="52" width={w} height="32" fill={C.banque} />
      <T x={36} y={54} taille={28} poids={900} couleur="#fff">Passeport de données</T>
      <T x={w - 36} y={54} taille={19} poids={700} couleur="#CFE0F5" ancre="end">Coop. du Kivu · Amina · Espérance · Nadine</T>
      {kpis.map(([k, v, col], i) => (
        <g key={k} transform={`translate(${36 + i * 316} 112)`} opacity={ease(t, 5.2 + i * 0.2, 5.6 + i * 0.2)}>
          <rect width="300" height="116" rx="20" fill={C.creme} />
          <rect width="8" height="116" rx="4" fill={col} />
          <T x={28} y={42} taille={19} poids={700} couleur={C.gris}>{k}</T>
          <T x={28} y={92} taille={36} poids={900}>{v}</T>
        </g>
      ))}
      <g transform="translate(36 256)" opacity={ease(t, 6.4, 6.8)}>
        <rect width="380" height="410" rx="20" fill={C.creme} />
        <T x={24} y={44} taille={21} poids={900}>Volumes produits</T>
        {volumes.map(([c, v, l], i) => {
          const bw = 332 * v * ease(t, 6.6 + i * 0.25, 7.6 + i * 0.25);
          return (
            <g key={c} transform={`translate(24 ${96 + i * 104})`}>
              <IconeCulture culture={c} x={14} y={10} s={0.75} />
              <T x={40} y={18} taille={19} poids={800}>{NOM_CULTURE[c]}</T>
              <T x={332} y={18} taille={19} poids={900} ancre="end">{l}</T>
              <rect y="36" width="332" height="22" rx="11" fill="#fff" />
              <rect y="36" width={Math.max(0, bw)} height="22" rx="11" fill={COULEUR_CULTURE[c]} />
            </g>
          );
        })}
      </g>
      <g transform="translate(436 256)" opacity={ease(t, 7.3, 7.7)}>
        <rect width="520" height="300" rx="20" fill={C.creme} />
        <T x={24} y={44} taille={21} poids={900}>Trésorerie mensuelle (k$)</T>
        {[0, 1, 2].map((i) => <line key={i} x1="50" x2="490" y1={250 - i * 80} y2={250 - i * 80} stroke="#E4DCC8" strokeWidth="2" />)}
        <path d={`${ligne} L ${px(11)} 250 L ${px(0)} 250 Z`} fill={C.banque} opacity={0.1 * kL} />
        <path d={ligne} fill="none" stroke={C.banque} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="900" strokeDashoffset={900 * (1 - kL)} />
        <circle cx={px(11)} cy={py(22)} r={kL > 0.97 ? 9 : 0} fill={C.banque} stroke="#fff" strokeWidth="3" />
        {MOIS.map((m, i) => <T key={i} x={px(i)} y={282} taille={14} poids={700} couleur={C.gris} ancre="middle">{m}</T>)}
      </g>
      <g transform="translate(436 576)" opacity={ease(t, 8.4, 8.8)}>
        {["Ventes régulières", "Historique 24 mois", "0 impayé"].map((l, i) => (
          <g key={l} transform={`translate(${i * 176} 0)`}>
            <rect width="166" height="90" rx="16" fill="#EAF5EE" />
            <Coche x={26} y={30} r={14} />
            <T x={14} y={74} taille={16} poids={800}>{l}</T>
          </g>
        ))}
      </g>
      <g transform="translate(976 256)" opacity={ease(t, 9.3, 9.7)}>
        <rect width="308" height="410" rx="20" fill={C.creme} />
        <T x={154} y={44} taille={21} poids={900} ancre="middle">Score de crédit</T>
        <ScoreJauge t={t} score={score} />
      </g>
    </g>
  );
};

/** Jauge de score (300 → 850). */
const ScoreJauge: React.FC<{ t: number; score: number }> = ({ t, score }) => {
  const angle = lin(score, 300, 850, -120, 120);
  const r = 104, rad = (d: number) => ((d - 90) * Math.PI) / 180;
  const arc = (a: number, b: number) => `M ${r * Math.cos(rad(a))} ${r * Math.sin(rad(a))} A ${r} ${r} 0 0 1 ${r * Math.cos(rad(b))} ${r * Math.sin(rad(b))}`;
  return (
    <g transform="translate(154 210)">
      {([[-120, -62, C.alerte], [-58, 18, C.ambre], [22, 120, C.feuille]] as [number, number, string][]).map(([a, b, col], i) => (
        <path key={i} d={arc(a, b)} stroke={col} strokeWidth="22" fill="none" strokeLinecap="round" />
      ))}
      <g transform={`rotate(${angle})`}><path d="M -7 0 L 0 -88 L 7 0 Z" fill={C.encre} /></g>
      <circle r="13" fill={C.encre} />
      <T x={0} y={74} taille={50} poids={900} ancre="middle">{score}</T>
      <T x={0} y={100} taille={15} poids={700} couleur={C.gris} ancre="middle">sur 850</T>
      <g opacity={ease(t, 12.2, 12.6)} transform="translate(0 150)">
        <rect x="-96" y="-22" width="192" height="44" rx="22" fill={C.feuille} />
        <T x={0} y={8} taille={20} poids={900} couleur="#fff" ancre="middle">Risque faible</T>
      </g>
    </g>
  );
};

export const Scene5: React.FC<P> = ({ t }) => {
  const conseiller = { id: "conseiller", peau: "#4E3324", chemise: "#2B3E5C", cravate: C.or, lunettes: true };
  const approuve = t > 13.6;
  return (
    <g>
      <rect width="1920" height="1080" fill={C.creme} />
      {/* Plan A : arrivée à la banque */}
      <Plan t={t} a={0} b={4.3}>
        <rect width="1920" height="1080" fill="#E6EEF7" />
        <Sol y={860} couleur="#D8E2EE" />
        <Banque x={1300} y={870} s={1.15} />
        {[AMINA, ESPERANCE, NADINE].map((f, i) => (
          <Femme key={f.id} {...f} t={t} x={lin(t, 0, 3.6, -100 + i * 200, 420 + i * 200)} y={900} s={0.75} bras={i === 1 ? "carte" : "repos"} />
        ))}
        <Homme id="coop" t={t} x={lin(t, 0, 3.6, -300, 220)} y={900} s={0.78} peau="#5E3D2A" chemise={C.foret} humeur="souriant" />
        <TitreEcran t={t} debut={0.3} fin={4.1} texte="Banque partenaire" y={170} />
      </Plan>

      {/* Plan B/C : scan et tableau de bord */}
      <Plan t={t} a={4.0} b={16.4}>
        <rect width="1920" height="1080" fill="#EEF3F9" />
        <Homme {...conseiller} t={t} x={250} y={960} s={0.95} bras="scan" humeur="souriant" />
        <g transform="translate(320 650) rotate(-8)" opacity={1 - ease(t, 5.6, 6)}>
          <CartePVC x={0} y={0} nom="Espérance" culture="cafe" numero="HWG-KV-0042" t={t} graine={12} s={0.6} />
        </g>
        <rect x={200} y={lin(t, 4.4, 5.4, 560, 760)} width="200" height="4" fill={C.alerte} opacity={t > 4.4 && t < 5.6 ? 0.9 : 0} />
        <g opacity={ease(t, 5, 5.6)} transform={`translate(0 ${ease(t, 5, 5.8, 40, 0)})`}>
          <TableauDeBord t={t} x={470} y={170} />
        </g>
        <T x={1130} y={905} taille={15} poids={600} couleur={C.gris} ancre="middle" opacite={ease(t, 6, 6.5)}>Données d'illustration</T>
        {approuve && (
          <g transform={`translate(1130 520) rotate(-8) scale(${lin(t, 13.6, 13.95, 2.2, 1)})`} opacity={ease(t, 13.6, 13.8)}>
            <rect x="-430" y="-80" width="860" height="160" rx="24" fill="#fff" opacity="0.94" />
            <rect x="-430" y="-80" width="860" height="160" rx="24" fill="none" stroke={C.feuille} strokeWidth="12" />
            <T x={0} y={24} taille={68} poids={900} couleur={C.feuille} ancre="middle" espace={2}>CRÉDIT APPROUVÉ</T>
          </g>
        )}
        {approuve && Array.from({ length: 40 }).map((_, i) => {
          const k = t - 13.7;
          const x = 1130 + Math.cos(i * 2.4) * (200 + k * 420) * ((i % 5) / 5 + 0.4);
          const y = 520 + Math.sin(i * 2.4) * (120 + k * 260) + k * k * 260;
          return <rect key={i} x={x} y={y} width="16" height="9" rx="2" fill={[C.or, C.feuille, C.cerise, C.banqueClair, C.ambre][i % 5]} transform={`rotate(${i * 37 + k * 300} ${x} ${y})`} opacity={1 - ease(t, 15.2, 16.2)} />;
        })}
      </Plan>

      {/* Plan D : signature finale */}
      <Plan t={t} a={16.1} b={22}>
        <rect width="1920" height="1080" fill={C.creme} />
        <circle cx="960" cy="470" r={lin(t, 16.1, 17, 0, 900)} fill="#fff" opacity="0.6" />
        <Logo x={960} y={360} largeur={lin(t, 16.2, 17, 300, 520)} opacite={ease(t, 16.2, 16.8)} />
        <g opacity={ease(t, 16.6, 17.1)}>
          <T x={960} y={600} taille={86} poids={900} couleur={C.foret} ancre="middle">HewAgri AI</T>
        </g>
        <text x={960} y={690} fontFamily={POLICE} fontSize={50} fontWeight={800} textAnchor="middle">
          {["Cultiver, ", "vendre, ", "financer."].map((m, i) => (
            <tspan key={m} fill={[C.feuille, C.ambre, C.banque][i]} fillOpacity={ease(t, 17.1 + i * 0.35, 17.5 + i * 0.35)}>{m}</tspan>
          ))}
        </text>
        <g opacity={ease(t, 18.2, 18.8)}>
          {(["mais", "cafe", "cacao"] as Culture[]).map((c, i) => (
            <g key={c} transform={`translate(${840 + i * 120} 790)`}>
              <circle r="40" fill={COULEUR_CULTURE[c]} opacity="0.16" />
              <IconeCulture culture={c} x={0} y={4} s={1.2} />
            </g>
          ))}
        </g>
      </Plan>
    </g>
  );
};
