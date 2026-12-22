/**
 * Source unique du minutage : scènes, voix off et sous-titres.
 * Toutes les valeurs sont en secondes. Le rendu refuse toute durée > 120 s
 * (voir Root.tsx) ; la cible est 117 s.
 */
export const FPS = 30;
export const LARGEUR = 1920;
export const HAUTEUR = 1080;
export const DUREE_S = 117;
export const DUREE_MAX_S = 120;

/**
 * Voix off enregistrée (facultative) : déposer le fichier dans public/ puis
 * indiquer son nom ici, par ex. "voix-off.m4a". null = musique seule.
 */
export const VOIX_OFF_FICHIER: string | null = null;

export type Scene = { id: string; debut: number; fin: number; chapitre: string };

export const SCENES: Scene[] = [
  { id: "defi", debut: 0, fin: 21, chapitre: "Le défi climatique" },
  { id: "alertes", debut: 21, fin: 51, chapitre: "HewAgri AI au quotidien" },
  { id: "cooperative", debut: 51, fin: 73, chapitre: "Coopérative & carte NFC" },
  { id: "marketplace", debut: 73, fin: 96, chapitre: "Marketplace & Mobile Money" },
  { id: "credit", debut: 96, fin: 117, chapitre: "Passeport de données & crédit" },
];

/** Une réplique de la voix off = un sous-titre. */
export type Replique = { debut: number; fin: number; texte: string };

export const VOIX_OFF: Replique[] = [
  // Scène 1 — Le défi climatique
  { debut: 0.8, fin: 6.6, texte: "Amina cultive le maïs, Espérance le café, Nadine le cacao. Ici, en RDC." },
  { debut: 6.9, fin: 12.0, texte: "Mais le climat a changé : les pluies arrivent trop tôt… ou trop tard." },
  { debut: 12.3, fin: 17.0, texte: "Quand planter ? Où ? Comment ? Quelle semence pour leur sol ?" },
  { debut: 17.3, fin: 20.7, texte: "Résultat : plus de 60 % de pertes." },
  // Scène 2 — HewAgri AI & alertes
  { debut: 21.4, fin: 26.4, texte: "Toutes les trois s'inscrivent sur le POS HewAgri de leur coopérative." },
  { debut: 26.7, fin: 31.4, texte: "Chaque champ est tracé au GPS, et l'abonnement mensuel est activé." },
  { debut: 31.7, fin: 36.6, texte: "Matin et soir, une alerte arrive par SMS ou WhatsApp, dans leur langue." },
  { debut: 36.9, fin: 42.4, texte: "Pour Amina : « Demain, semez le maïs avec la variété adaptée à votre zone. »" },
  { debut: 42.7, fin: 48.2, texte: "Pour Espérance et Nadine : « Pas de pulvérisation aujourd'hui, pluie prévue dans 30 minutes. »" },
  { debut: 48.5, fin: 50.7, texte: "Et les récoltes reviennent, abondantes." },
  // Scène 3 — Coopérative & carte NFC
  { debut: 51.3, fin: 55.4, texte: "Mais au marché, les intermédiaires imposent des prix trop bas." },
  { debut: 55.6, fin: 59.0, texte: "Alors elles vendent ensemble, via leur coopérative digitalisée." },
  { debut: 59.2, fin: 62.7, texte: "Chacune reçoit sa carte NFC, avec un QR code." },
  { debut: 62.9, fin: 67.9, texte: "À chaque apport, la carte est scannée et le lot stocké en entrepôt." },
  { debut: 68.1, fin: 72.4, texte: "Le POS imprime un reçu QR pour réclamer le paiement." },
  // Scène 4 — Marketplace, transport & Mobile Money
  { debut: 73.4, fin: 77.4, texte: "Les stocks réunis sont mis en ligne sur la marketplace." },
  { debut: 77.6, fin: 81.0, texte: "Les acheteurs commandent et paient par Mobile Money." },
  { debut: 81.2, fin: 85.2, texte: "Un transporteur partenaire récupère les sacs au point de collecte." },
  { debut: 85.4, fin: 90.0, texte: "Après le contrôle qualité à l'entrepôt HewAgri, la coopérative est payée…" },
  { debut: 90.2, fin: 93.0, texte: "… et elle paie Amina, Espérance et Nadine." },
  { debut: 93.2, fin: 95.8, texte: "L'acheteur est prévenu : retrait ou livraison." },
  // Scène 5 — Passeport de données & crédit
  { debut: 96.4, fin: 100.2, texte: "Avec leur coopérative, elles se rendent ensuite à la banque." },
  { debut: 100.5, fin: 105.6, texte: "Le conseiller scanne leur carte : ventes, dépenses, volumes, trésorerie, tout est là." },
  { debut: 105.9, fin: 109.4, texte: "Leur historique devient un score de crédit fiable." },
  { debut: 109.7, fin: 111.4, texte: "Crédit approuvé !" },
  { debut: 112.4, fin: 116.4, texte: "HewAgri AI. Cultiver, vendre, financer." },
];

/** Palette (fond crème, vert forêt, ambre récolte, brun café/cacao, bleu banque). */
export const C = {
  creme: "#FBF5E9",
  cremeFonce: "#F2E7D0",
  foret: "#1F6B45",
  foretFonce: "#134A2F",
  feuille: "#3E9B5F",
  feuilleClaire: "#7CC48A",
  ambre: "#E8A33D",
  or: "#F2C14E",
  cafe: "#6B3E26",
  cacao: "#9A4E24",
  cerise: "#C8322F",
  banque: "#1E4E8C",
  banqueClair: "#4F86C6",
  encre: "#1E2A24",
  gris: "#6B7470",
  blanc: "#FFFFFF",
  alerte: "#D9534F",
  ciel: "#CFE8F2",
} as const;
