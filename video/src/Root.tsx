import React from "react";
import { Composition } from "remotion";
import { HewAgriAI } from "./Video";
import { DUREE_MAX_S, DUREE_S, FPS, HAUTEUR, LARGEUR, SCENES, VOIX_OFF } from "./timeline";

/* Garde-fou : la vidéo ne peut jamais dépasser 120 s. */
const fin = Math.max(DUREE_S, ...SCENES.map((s) => s.fin), ...VOIX_OFF.map((r) => r.fin));
if (fin > DUREE_MAX_S) {
  throw new Error(`Durée ${fin} s > ${DUREE_MAX_S} s : rendu refusé. Raccourcir timeline.ts.`);
}
const DUREE_IMAGES = Math.min(Math.round(DUREE_S * FPS), DUREE_MAX_S * FPS);

export const RemotionRoot: React.FC = () => (
  <Composition id="HewAgriAI" component={HewAgriAI} durationInFrames={DUREE_IMAGES} fps={FPS} width={LARGEUR} height={HAUTEUR} />
);
