import axios from "axios";
import { baseUrl } from "@/constants";

/* Météo agricole (backend : controller.meteo.ts). */

export type Ciel = "orage" | "forte_pluie" | "pluie" | "averses" | "brouillard" | "couvert" | "eclaircies" | "soleil";
export type Avis = "favorable" | "prudence" | "defavorable";
export interface Lieu { id: string; nom: string; detail: string }
export interface Heure { heure: number; date: string; temp: number; hr: number; vent: number; pluie: number; ciel: Ciel }
export interface Jour { date: string; max: number; min: number; pluie: number; vent: number; hr_jour: number | null; ciel: Ciel; complet: boolean; et0: number | null }
export interface Conseil { cle: string; titre: string; avis: Avis; resume: string; detail: string; creneaux?: { date: string; de: number; a: number }[] }
export interface AlerteMeteo { cle: string; niveau: "attention" | "danger"; dates: string[]; titre: string; conseil: string }
export interface Saison { code: "A" | "B" | "C"; nom: string; periode: string; validee: boolean }
export interface VarieteConseillee { nom: string; slug: string; code: string | null; image: string | null; en_vente: boolean; offres: number; a_partir_de: { prix: number; devise: string; conditionnement: string } | null; cycle: string | null; rendement: string | null; secheresse: string | null; raisons: ("province" | "altitude")[] }
/** La prévision lue pour une culture (backend : helper.meteoculture.ts). */
export interface ConseilsCulture {
  culture: { cle: string; nom: string; article: string; validee: boolean }; saison: Saison; periode: { etat: "ouverte" | "bientot" | "fermee"; dit: string; dans: number } | null;
  conseils: Conseil[]; guide: { titre: string; points: string[] }[]; source: string | null;
  /** `au_catalogue` : null si le catalogue n'a pas répondu. */
  semences: { conseil: string | null; au_catalogue: number | null; rows: VarieteConseillee[]; total: number };
}
export interface Previsions {
  /** Absents tant que le serveur n'est pas à jour. */
  saison?: Saison; culture?: string | null; cultures?: { cle: string; nom: string; validee: boolean }[];
  lieu: Lieu & { province: string | null; altitude: number | null }; publiee_le: string | null; libelles: Record<Ciel, string>;
  maintenant: Heure | null; heures: Heure[]; jours: Jour[]; alertes: AlerteMeteo[]; conseils: Conseil[];
  /** Messages de l'équipe HewAgri (administration). */
  messages?: { id: number; titre: string; message: string; niveau: "info" | "attention" | "danger" }[];
}

/** Lieux proposés à l'ouverture, avant toute recherche. */
export const VILLES_PROPOSEES: [string, string][] = [["ville-goma", "Goma"], ["ville-bukavu", "Bukavu"], ["ville-butembo", "Butembo"], ["ville-bunia", "Bunia"], ["ville-kisangani", "Kisangani"], ["ville-lubumbashi", "Lubumbashi"], ["ville-kananga", "Kananga"], ["ville-kikwit", "Kikwit"], ["ville-kinshasa", "Kinshasa"]];

const HORS_LIGNE = "Le serveur n'a pas répondu. Vérifiez votre connexion puis réessayez.";
const publique = async <T,>(chemin: string, signal?: AbortSignal): Promise<T> => {
  let r: Response;
  try { r = await fetch(`${baseUrl}/api/meteo${chemin}`, { signal }); } catch (e: any) { throw e?.name === "AbortError" ? e : new Error(HORS_LIGNE); }
  const corps = await r.json().catch(() => null);
  if (!r.ok) throw new Error(typeof corps?.data === "string" ? corps.data : HORS_LIGNE);
  return corps.data as T;
};
/** Le jeton de la session est ajouté par axios (authSlice) : seules les parcelles en ont besoin. */
const privee = async <T,>(chemin: string): Promise<T> => {
  try { return (await axios.get(`${baseUrl}/api/meteo${chemin}`)).data?.data as T; } catch (e: any) {
    const d = e?.response?.data?.data;
    throw new Error(e?.response?.status === 401 ? "Votre session a expiré. Reconnectez-vous pour voir vos parcelles." : typeof d === "string" && d ? d : HORS_LIGNE);
  }
};

export const chercherLieux = async (q: string, signal?: AbortSignal) => (await publique<{ rows: Lieu[] }>(`/lieux?q=${encodeURIComponent(q)}`, signal)).rows;
export const chargerPrevisions = (lieu: string) => (lieu.startsWith("parcelle-") ? privee<Previsions> : publique<Previsions>)(`/previsions?lieu=${encodeURIComponent(lieu)}`);
export const chargerCulture = (lieu: string, culture: string) => (lieu.startsWith("parcelle-") ? privee<ConseilsCulture> : publique<ConseilsCulture>)(`/culture?lieu=${encodeURIComponent(lieu)}&culture=${encodeURIComponent(culture)}`);
export const chargerMesParcelles = async () => (await privee<{ rows: Lieu[] }>("/mesparcelles")).rows;

/** Position arrondie à environ 1 km : cela suffit pour la météo. */
export const maPosition = () => new Promise<string>((ok, ko) => {
  if (!navigator.geolocation) return ko(new Error("Cet appareil ne donne pas sa position. Cherchez votre village."));
  navigator.geolocation.getCurrentPosition((p) => ok(`gps-${p.coords.latitude.toFixed(2)},${p.coords.longitude.toFixed(2)}`),
    (e) => ko(new Error(e.code === 1 ? "La localisation est refusée. Autorisez-la dans le navigateur, ou cherchez votre village." : "Position introuvable. Cherchez votre village.")), { timeout: 20000, maximumAge: 600000 });
});

const enDate = (d: string) => new Date(`${d}T12:00:00Z`);
const ecrire = (d: string, o: Intl.DateTimeFormatOptions) => { const t = enDate(d).toLocaleDateString("fr-FR", { ...o, timeZone: "UTC" }); return t.charAt(0).toUpperCase() + t.slice(1); };
/** « Aujourd'hui », « Demain », puis le jour. `aujourdhui` est la date du lieu, pas celle du téléphone. */
export const nomJour = (d: string, aujourdhui: string) => {
  const n = Math.round((enDate(d).getTime() - enDate(aujourdhui).getTime()) / 86400000);
  return n === 0 ? "Aujourd'hui" : n === 1 ? "Demain" : ecrire(d, { weekday: "long", day: "numeric" }).replace(/ 1$/, " 1er");
};
export const mm = (v: number) => `${v.toLocaleString("fr-FR", { maximumFractionDigits: v >= 10 ? 0 : 1 })} mm`;
