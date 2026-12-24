import apiRequest from "@/controller/api/config/config";
import axios from "axios";

/* HewAgri AI (API /hewagriai/admin, backend controller.hewagriai.ts). */

export type Genre = "experts" | "traitements";
export type StatutFiche = "en_attente" | "validee" | "rejetee";
interface Suivie { id: number; nom: string; statut: StatutFiche; motif_rejet: string | null; propose: boolean; createdAt: string }
export interface Expert extends Suivie {
  type: string; libelle_type: string; organisation: string | null; phone: string; email: string | null; adresse: string;
  gps_latitude: number | null; gps_longitude: number | null; specialites: string | null; horaires: string | null;
}
export interface Traitement extends Suivie {
  categorie: string; libelle_categorie: string; matiere_active: string; cibles: string; mode_emploi: string; precautions: string | null; conditionnement: string | null;
  fabricant: string | null; homologation: string | null; conservation: string | null; id_expert: number | null; en_stock: boolean;
}
export interface Fiches { experts: Expert[]; traitements: Traitement[] }
export interface SuiviIA {
  disponible: boolean; modele: string; limites: { analyses_compte: number; analyses_total: number; questions_compte: number; questions_total: number };
  termines: number; echoues: number; aujourdhui: number; questions: number; jetons_entree: number; jetons_sortie: number;
  maladies: { categorie: string; diagnostic: string; nombre: number }[];
  recentes: { id: number; media: string; categorie: string | null; diagnostic: string | null; etat: string | null; statut: "en_cours" | "termine" | "echoue"; erreur: string | null; duree_ms: number | null; createdAt: string }[];
}

export interface CleIA { source: "administration" | "serveur" | null; fin: string | null; illisible: boolean; modifiee_le: string | null }

const messageServeur = (error: unknown, defaut: string) => {
  if (axios.isAxiosError(error)) {
    const corps: any = error.response?.data;
    if (typeof corps?.data === "string" && corps.data) return corps.data;
    if (!error.response) return "Le serveur n'a pas répondu. Veuillez réessayer plus tard.";
  }
  return defaut;
};

const lire = async <T,>(endpoint: string, token: string, defaut: string): Promise<T> => {
  try {
    return (await apiRequest<{ data: T }>({ method: "GET", endpoint, token })).data.data;
  } catch (error) {
    throw new Error(messageServeur(error, defaut));
  }
};
const ecrire = async (method: "POST" | "PUT" | "DELETE", endpoint: string, data: any, token: string): Promise<any> => {
  try {
    return (await apiRequest<any>({ method, endpoint, data, token }))?.data?.data;
  } catch (error) {
    throw new Error(messageServeur(error, "L'action n'a pas abouti."));
  }
};

const base = "api/hewagriai/admin";
export const _fiches = (token: string) => lire<Fiches>(`${base}/fiches`, token, "Impossible de charger les fiches.");
export const _suivi = (token: string) => lire<SuiviIA>(`${base}/suivi`, token, "Impossible de charger le suivi.");
export const _enregistrerFiche = (genre: Genre, corps: any, token: string, id?: number) => ecrire(id ? "PUT" : "POST", `${base}/${genre}${id ? `/${id}` : ""}`, corps, token);
export const _modererFiche = (genre: Genre, id: number, valider: boolean, motif: string, token: string) => ecrire("PUT", `${base}/${genre}/${id}/moderation`, { valider, motif }, token);
export const _cle = (token: string) => lire<CleIA>(`${base}/cle`, token, "Impossible de charger le réglage.");
export const _enregistrerCle = (cle_api: string, token: string) => ecrire("PUT", `${base}/cle`, { cle_api }, token);
export const _retirerCle = (token: string) => ecrire("DELETE", `${base}/cle`, undefined, token);
