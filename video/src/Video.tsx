import React from "react";
import { AbsoluteFill, Audio, interpolate, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, DUREE_S, FPS, SCENES, VOIX_OFF, VOIX_OFF_FICHIER } from "./timeline";
import { POLICE, ease, fondu } from "./Elements";
import { Scene1, Scene2, Scene3, Scene4, Scene5 } from "./Scenes";

const COMPOSANTS = [Scene1, Scene2, Scene3, Scene4, Scene5];
/** Recouvrement entre deux scènes (fondu enchaîné), en secondes. */
const FONDU = 0.5;

/** Une scène, dans son propre repère de temps, avec fondu d'entrée et de sortie. */
const BlocScene: React.FC<{ index: number }> = ({ index }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const s = SCENES[index];
  const duree = s.fin - s.debut;
  const Composant = COMPOSANTS[index];
  const o = index === 0 ? fondu(t, -1, 0, duree - FONDU, duree + FONDU) : fondu(t, 0, FONDU, duree, duree + FONDU);
  const zoom = interpolate(t, [0, duree], [1.0, 1.025]);
  return (
    <AbsoluteFill style={{ opacity: Math.min(1, o) }}>
      <svg viewBox="0 0 1920 1080" width="100%" height="100%" style={{ transform: `scale(${zoom})` }}>
        <Composant t={t} />
      </svg>
    </AbsoluteFill>
  );
};

/** Barre des chapitres (5 étapes) en haut de l'écran. */
const Chapitres: React.FC<{ t: number }> = ({ t }) => {
  const visible = fondu(t, 0.5, 1.2, SCENES[4].fin - 5, SCENES[4].fin - 4.4);
  return (
    <div style={{ position: "absolute", top: 26, left: 120, right: 120, display: "flex", gap: 14, opacity: visible, fontFamily: POLICE }}>
      {SCENES.map((s, i) => {
        const k = Math.min(1, Math.max(0, (t - s.debut) / (s.fin - s.debut)));
        const actif = t >= s.debut && t < s.fin;
        return (
          <div key={s.id} style={{ flex: s.fin - s.debut }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: actif ? C.foret : "#8F9893", marginBottom: 7, letterSpacing: 0.4, whiteSpace: "nowrap" }}>
              <span style={{ display: "inline-block", width: 24, height: 24, borderRadius: 12, background: actif ? C.foret : k >= 1 ? C.feuilleClaire : "#D9D2C2", color: "#fff", textAlign: "center", lineHeight: "24px", fontSize: 14, marginRight: 8 }}>{i + 1}</span>
              {s.chapitre}
            </div>
            <div style={{ height: 6, borderRadius: 3, background: "rgba(30,42,36,0.12)", overflow: "hidden" }}>
              <div style={{ width: `${k * 100}%`, height: "100%", background: actif ? C.ambre : C.feuille }} />
            </div>
          </div>
        );
      })}
    </div>
  );
};

/** Sous-titres synchronisés sur la voix off. */
const SousTitres: React.FC<{ t: number }> = ({ t }) => {
  const r = VOIX_OFF.find((v) => t >= v.debut - 0.15 && t <= v.fin + 0.15);
  if (!r) return null;
  const o = fondu(t, r.debut - 0.15, r.debut + 0.1, r.fin - 0.05, r.fin + 0.15);
  const dy = ease(t, r.debut - 0.15, r.debut + 0.2, 10, 0);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 44, display: "flex", justifyContent: "center", opacity: o, transform: `translateY(${dy}px)` }}>
      <div style={{ maxWidth: 1760, background: "rgba(20,30,25,0.82)", color: "#fff", fontFamily: POLICE, fontWeight: 700, fontSize: 38, lineHeight: 1.3, padding: "14px 34px", borderRadius: 18, textAlign: "center" }}>
        {r.texte}
      </div>
    </div>
  );
};

/** Filigrane discret. */
const Filigrane: React.FC<{ t: number }> = ({ t }) => (
  <div style={{ position: "absolute", right: 40, bottom: 150, fontFamily: POLICE, fontWeight: 900, fontSize: 22, color: C.foret, opacity: 0.35 * fondu(t, 1, 2, DUREE_S - 5.5, DUREE_S - 5) }}>
    HewAgri <span style={{ color: C.ambre }}>AI</span>
  </div>
);

export const HewAgriAI: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  return (
    <AbsoluteFill style={{ background: C.creme }}>
      {SCENES.map((s, i) => {
        const debut = Math.round(s.debut * FPS);
        const duree = Math.round((s.fin - s.debut + (i < SCENES.length - 1 ? FONDU : 0)) * FPS);
        return (
          <Sequence key={s.id} from={debut} durationInFrames={duree} layout="none">
            <BlocScene index={i} />
          </Sequence>
        );
      })}
      <Chapitres t={t} />
      <Filigrane t={t} />
      <SousTitres t={t} />
      {/* Musique : baissée sous la voix off si un enregistrement est fourni. */}
      <Audio src={staticFile("musique.m4a")} volume={(f) => interpolate(f, [0, 20, DUREE_S * FPS - 60, DUREE_S * FPS], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) * (VOIX_OFF_FICHIER ? 0.28 : 0.9)} />
      {VOIX_OFF_FICHIER && <Audio src={staticFile(VOIX_OFF_FICHIER)} volume={1} />}
    </AbsoluteFill>
  );
};
