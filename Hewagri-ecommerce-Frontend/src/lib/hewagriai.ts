import axios from "axios";
import { baseUrl } from "@/constants";

/* HewAgri AI : diagnostic des plantes et des volailles (backend : controller.hewagriai.ts). */

export type Domaine = "auto" | "plante" | "volaille";
export type EtatSante = "sain" | "surveillance" | "malade" | "critique";
export type Urgence = "faible" | "modere" | "eleve" | "urgence_veterinaire";
export type Genre = "experts" | "traitements";
export interface Service { disponible: boolean; max_video_mo: number; analyses_par_jour: number }

export interface Rapport {
  categorie: "plante" | "volaille" | "inconnu"; espece: string; etat: EtatSante; diagnostic: string; nom_scientifique: string; confiance: number;
  urgence: Urgence; contagion: "aucun" | "faible" | "modere" | "eleve"; resume: string; symptomes: string[];
  observations_video: { instant: string; observation: string }[]; autres_hypotheses: { nom: string; probabilite: number; signe_distinctif: string }[];
  actions_immediates: string[]; soins: string[]; prevention: string[];
  traitements: { id_catalogue: number | null; nom: string; matiere_active: string; raison: string; mode_emploi: string; precautions: string }[];
  mesures: { severite: number; propagation: number; nettete: number; retablissement: number }; avertissement: string;
}
export interface Analyse {
  id: number; media: "photo" | "video"; image: string | null; domaine: Domaine; espece_indiquee: string | null; notes: string | null;
  statut: "en_cours" | "termine" | "echoue"; erreur: string | null; diagnostic: string | null; etat: EtatSante | null; urgence: Urgence | null; categorie: string | null; createdAt: string;
}
export interface Question { id: number; question: string; reponse: string }
export interface AnalyseDetail extends Analyse { rapport: Rapport | null; questions: Question[] }

export interface Expert {
  id: number; type: "agronome" | "veterinaire" | "pharmacie"; libelle_type: string; nom: string; organisation: string | null; phone: string; email: string | null; adresse: string;
  gps_latitude: number | null; gps_longitude: number | null; specialites: string | null; horaires: string | null;
}
export interface Traitement {
  id: number; nom: string; categorie: "plante" | "volaille" | "mixte"; libelle_categorie: string; matiere_active: string; cibles: string; mode_emploi: string; precautions: string | null;
  conditionnement: string | null; fabricant: string | null; homologation: string | null; conservation: string | null; id_expert: number | null; en_stock: boolean;
}
export interface Suivi { statut: "en_attente" | "validee" | "rejetee"; motif_rejet: string | null }
export interface Fiches { experts: Expert[]; traitements: Traitement[] }
export interface MesFiches { experts: (Expert & Suivi)[]; traitements: (Traitement & Suivi)[] }

export class ErreurIA extends Error {
  constructor(message: string, public code: number) { super(message); }
}
const HORS_LIGNE = "Le serveur n'a pas répondu. Vérifiez votre connexion puis réessayez.";

/** Sans jeton, pour qu'une session expirée ne bloque pas la consultation. */
const publique = async <T,>(chemin: string): Promise<T> => {
  let r: Response;
  try { r = await fetch(`${baseUrl}/api/hewagriai${chemin}`); } catch { throw new ErreurIA(HORS_LIGNE, 0); }
  const corps = await r.json().catch(() => null);
  if (!r.ok) throw new ErreurIA(typeof corps?.data === "string" ? corps.data : HORS_LIGNE, r.status);
  return corps.data as T;
};
/** Le jeton de la session est ajouté par axios (authSlice). */
const privee = async <T,>(method: "GET" | "POST" | "PUT" | "DELETE", chemin: string, data?: any, onUploadProgress?: (e: any) => void): Promise<T> => {
  try {
    return (await axios({ method, url: `${baseUrl}/api/hewagriai${chemin}`, data, onUploadProgress })).data?.data as T;
  } catch (e: any) {
    const d = e?.response?.data?.data;
    throw new ErreurIA(typeof d === "string" && d ? d : HORS_LIGNE, e?.response?.status ?? 0);
  }
};

export const chargerService = () => publique<Service>("/etat");
export const chargerFiches = () => publique<Fiches>("/fiches");
export const chargerAnalyses = async () => (await privee<{ rows: Analyse[] }>("GET", "/analyses")).rows;
export const chargerAnalyse = (id: number) => privee<AnalyseDetail>("GET", `/analyses/${id}`);
export const supprimerAnalyse = (id: number) => privee<string>("DELETE", `/analyses/${id}`);
export const poserQuestion = (id: number, question: string) => privee<Question>("POST", `/analyses/${id}/questions`, { question });
export const chargerMesFiches = () => privee<MesFiches>("GET", "/mesfiches");
export const proposerFiche = (genre: Genre, corps: any, id?: number) => privee<any>(id ? "PUT" : "POST", `/mesfiches/${genre}${id ? `/${id}` : ""}`, corps);
export const lancerAnalyse = (d: { media: Blob; nom: string; apercu: Blob | null; domaine: Domaine; espece: string; notes: string }, onProgres: (pct: number) => void) => {
  const f = new FormData();
  f.append("domaine", d.domaine); f.append("espece", d.espece); f.append("notes", d.notes);
  f.append("media", d.media, d.nom);
  if (d.apercu) f.append("apercu", d.apercu, "apercu.jpg");
  return privee<Analyse>("POST", "/analyses", f, (e) => { if (e.total) onProgres(Math.round((e.loaded / e.total) * 100)); });
};

/** Image d'une vidéo, pour l'historique : la vidéo elle-même n'est pas conservée. */
export const apercuVideo = (url: string): Promise<Blob | null> => new Promise((ok) => {
  const v = document.createElement("video");
  const finir = (b: Blob | null) => { clearTimeout(limite); v.removeAttribute("src"); v.load(); ok(b); };
  const limite = setTimeout(() => finir(null), 6000);
  v.muted = true; v.playsInline = true; v.preload = "auto";
  v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 0) / 2 || 0); };
  v.onseeked = () => {
    try {
      const k = Math.min(1, 1000 / Math.max(v.videoWidth, v.videoHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
      c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((b) => finir(b), "image/jpeg", 0.8);
    } catch { finir(null); }
  };
  v.onerror = () => finir(null);
  v.src = url;
});

/** Distance à vol d'oiseau, en km. */
export const distanceKm = (a: { lat: number; lng: number }, lat: number, lng: number) => {
  const r = Math.PI / 180, x = Math.sin(((lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(lat * r) * Math.sin(((lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};
export const position = (): Promise<{ lat: number; lng: number }> => new Promise((ok, ko) => {
  if (!navigator.geolocation) return ko(new Error("Ce téléphone ne donne pas sa position."));
  navigator.geolocation.getCurrentPosition(
    (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }),
    (e) => ko(new Error(e.code === 1 ? "Autorisez la position dans votre navigateur, puis réessayez." : "Votre position n'a pas été trouvée. Réessayez à l'extérieur.")),
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
  );
});

export const ESPECES: Record<"plante" | "volaille", string[]> = {
  volaille: ["Poulet de chair", "Poulet hybride", "Poule pondeuse", "Poulet africain"],
  plante: ["Tomate", "Haricot", "Pomme de terre", "Banane", "Café", "Cacao", "Macadamia", "Soja", "Sorgho", "Maïs", "Manioc", "Poivron", "Piment", "Palmier à huile", "Patate douce", "Mangue", "Ananas", "Avocat", "Prune", "Chou"],
};

/** Signes à reconnaître (guide de terrain de HewAgri-Detect). */
export const GUIDE = [
  { nom: "Mildiou (tomate, pomme de terre)", signes: "Taches brunes d'aspect huileux, bord vert pâle, duvet blanchâtre sous la feuille par temps humide.", photo: "Photographiez le dessus et le dessous de la feuille, à la lumière du jour." },
  { nom: "Oïdium et rouilles", signes: "Poudre blanche ou petits amas brun-rouille le long des nervures.", photo: "Approchez-vous à 15 ou 20 cm, avec une mise au point nette." },
  { nom: "Carences (azote, magnésium, fer)", signes: "Vieilles feuilles toutes jaunes, ou jeunes feuilles jaunes entre les nervures.", photo: "Montrez la plante entière, pour voir si le haut ou le bas est touché." },
  { nom: "Coccidiose des volailles", signes: "Poule en boule, plumes ébouriffées, crête pâle, fientes liquides ou avec du sang.", photo: "Filmez la posture 8 à 12 secondes, puis photographiez les fientes." },
  { nom: "Coryza, bronchite infectieuse", signes: "Nez ou yeux qui coulent, tête gonflée ou secouée, respiration bec ouvert.", photo: "Faites une courte vidéo avec le son, pour entendre la respiration." },
  { nom: "Gale des pattes, poux rouges", signes: "Écailles des pattes soulevées avec des croûtes blanches, ou crête très pâle.", photo: "Photographiez les pattes de près, sans contre-jour." },
];
