# Vidéo explicative HewAgri AI

Motion design 2D programmatique (Remotion · React · TypeScript).
**117 s**, plafonnée à 120 s · 1920 × 1080 · 30 i/s · MP4 (H.264 + AAC) ou WebM.
L'histoire d'Amina (maïs), Espérance (café) et Nadine (cacao), en RDC.

- Script voix off et storyboard minuté : [`script.md`](script.md)
- Ce projet est autonome : il ne touche ni au backend, ni aux frontends, ni à la production.

## Prérequis

| Outil | Version testée | Rôle |
|---|---|---|
| Node.js | 24 (≥ 18) | Remotion |
| Python | 3.x, sans dépendance | génération de la musique |
| FFmpeg / ffprobe | dans le PATH | conversion audio et vérification de la durée |
| Navigateur Chromium | Edge (Windows) ou téléchargé par Remotion | rendu des images |

Sous Windows, `remotion.config.ts` utilise **Microsoft Edge** s'il est installé : rien à télécharger.
Ailleurs, Remotion télécharge « Chrome Headless Shell » (~230 Mo) au premier rendu.
Pour imposer un autre navigateur, définir `REMOTION_NAVIGATEUR=/chemin/vers/chrome` avant le rendu.

Prévoir environ **300 Mo d'espace disque libre** pendant le rendu (bundle temporaire + MP4 ≈ 30 Mo).

## Installation

```bash
cd video
npm install
```

## Commandes

| Commande | Effet |
|---|---|
| `npm run studio` | aperçu interactif dans le navigateur (lecture, timeline, image par image) |
| `npm run musique` | régénère la musique originale → `public/musique.m4a` |
| `npm run render` | rendu MP4 1080p 30 i/s → `out/hewagri-ai.mp4` |
| `npm run render:webm` | rendu WebM (VP8) → `out/hewagri-ai.webm` |
| `npm run verifier` | vérifie la durée (≤ 120 s), la résolution, la cadence et la présence de l'audio |
| `npm run build` | musique + rendu MP4 + vérification, d'une traite |
| `npm run typecheck` | contrôle TypeScript |

Rendu testé :

```bash
cd video
npm run render     # ≈ 15 à 25 min sur un portable (3 510 images)
npm run verifier   # out/hewagri-ai.mp4 : 117.00 s · 1920×1080 · 30/1 i/s · audio : oui — OK : durée ≤ 120 s
```

## Garde-fous de durée (≤ 120 s)

La durée est vérifiée trois fois :
1. **À la configuration** : `src/Root.tsx` lève une erreur si une scène, une réplique ou `DUREE_S` dépasse `DUREE_MAX_S = 120`. Aucun rendu n'est alors possible. La composition est en plus bornée à `120 × 30` images.
2. **Au rendu** : `durationInFrames = 117 × 30 = 3 510` images.
3. **Après le rendu** : `npm run verifier` lit le fichier avec `ffprobe` et sort en erreur (code 1) au-delà de 120 s.

## Structure

```
video/
├── script.md               script voix off + storyboard minuté
├── remotion.config.ts      format JPEG, navigateur, cache désactivé
├── public/
│   ├── logo.png            logo HewAgri (fond transparent)
│   └── musique.m4a         musique originale (générée)
├── scripts/
│   ├── musique.py          synthèse de la musique (kalimba, djembé, shaker, marimba)
│   └── verifier-duree.mjs  contrôle ffprobe de la vidéo rendue
└── src/
    ├── index.ts            point d'entrée Remotion
    ├── Root.tsx            composition « HewAgriAI » + garde-fou 120 s
    ├── timeline.ts         source unique : scènes, voix off / sous-titres, palette
    ├── Video.tsx           assemblage : scènes, fondus, barre de chapitres, sous-titres, audio
    ├── Scenes.tsx          les 5 scènes et leurs plans
    └── Elements.tsx        illustrations vectorielles : personnages, cultures, POS, cartes, véhicules…
```

## Personnaliser

- **Textes et minutage** : `src/timeline.ts`. Une réplique = un sous-titre `{ debut, fin, texte }`. Viser 2,3 à 2,6 mots/s.
- **Chiffres affichés** (surfaces, stocks, prix, score) : `src/Scenes.tsx`. Ce sont des valeurs d'illustration, signalées comme telles sur le tableau de bord.
- **Voix off enregistrée** :
  1. enregistrer le texte de `script.md` en respectant les timecodes ;
  2. déposer le fichier dans `public/` (par ex. `public/voix-off.m4a`) ;
  3. dans `src/timeline.ts`, mettre `VOIX_OFF_FICHIER = "voix-off.m4a"` ;
  4. relancer `npm run render`. La musique passe alors automatiquement sous la voix (28 %).
- **Musique** : `scripts/musique.py` (tempo, grilles d'accords, sections calées sur les scènes). La musique est une composition originale générée par code : aucun extrait tiers, pas de problème de droits.
