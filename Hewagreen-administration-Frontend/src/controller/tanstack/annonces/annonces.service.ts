import apiRequest from "@/controller/api/config/config";
import axios from "axios";

/* Espace annonceur (API /annonces/admin, backend controller.annonces.ts). */

export type StatutAnnonceur = "en_attente" | "active" | "rejetee" | "inactive";
export type StatutAnnonce = "brouillon" | "en_attente_paiement" | "publiee" | "expiree" | "suspendue" | "conclue";
export type Devise = "USD" | "CDF";

export interface Annonceur {
  id: number; nom: string; phone: string; email: string | null; adresse: string | null; activite: string | null;
  statut: StatutAnnonceur; motif_rejet: string | null; a_un_compte: boolean; createdAt: string; date_traitement: string | null; annonces: number;
}
export interface PaiementAnnonce { id: number; reference: string; mois: number; prix: number; devise: Devise; statut: "en_attente" | "paye" | "echoue"; createdAt: string; debut: string | null; fin: string | null }
export interface Annonce {
  id: number; reference: string; type: "parcelle" | "materiel"; operation: "vente" | "location"; titre: string; description: string | null;
  prix: number; devise: Devise; negociable: boolean; tarifs_location: { libelle: string; prix: number }[];
  province: string | null; territoire: string | null; adresse: string; phone_contact: string; superficie_ha: number | null; superficie_mesuree: boolean;
  cultures: { id: string; libelle: string; reussie: boolean }[]; culture_autre: string | null; libelle_categorie: string | null; images: string[];
  gps_latitude: number | null; gps_longitude: number | null;
  statut: StatutAnnonce; libelle_statut: string; motif_suspension: string | null; date_publication: string | null; date_expiration: string | null; vues: number; createdAt: string;
  paiements: PaiementAnnonce[]; annonceur: { id: number; nom: string; phone: string; statut: StatutAnnonceur } | null;
}
export interface TarifVisibilite { id: number; mois: number; prix: number; devise: Devise; actif: boolean }

const messageServeur = (error: unknown, defaut: string) => {
  if (axios.isAxiosError(error)) {
    const corps: any = error.response?.data;
    if (typeof corps?.data === "string" && corps.data) return corps.data;
    if (!error.response) return "Le serveur n'a pas répondu. Veuillez réessayer plus tard.";
  }
  return defaut;
};

const lire = async <T,>(endpoint: string, token: string, defaut: string): Promise<T[]> => {
  try {
    const r = await apiRequest<{ data: { rows: T[] } }>({ method: "GET", endpoint, token });
    return r?.data?.data?.rows ?? [];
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

const base = "api/annonces/admin";
export const _annonceurs = (token: string) => lire<Annonceur>(`${base}/annonceurs`, token, "Impossible de charger les annonceurs.");
export const _validerAnnonceur = (id: number, token: string) => ecrire("PUT", `${base}/annonceurs/${id}/valider`, {}, token);
export const _rejeterAnnonceur = (id: number, motif: string, token: string) => ecrire("PUT", `${base}/annonceurs/${id}/rejeter`, { motif }, token);
export const _basculerAnnonceur = (id: number, token: string) => ecrire("PUT", `${base}/annonceurs/${id}/statut`, {}, token);

export const _annonces = (token: string) => lire<Annonce>(`${base}/annonces`, token, "Impossible de charger les annonces.");
export const _modererAnnonce = (id: number, suspendre: boolean, motif: string, token: string) => ecrire("PUT", `${base}/annonces/${id}/moderation`, { suspendre, motif }, token);

export const _tarifs = (token: string) => lire<TarifVisibilite>(`${base}/tarifs`, token, "Impossible de charger les tarifs.");
export const _enregistrerTarif = (t: Omit<TarifVisibilite, "id"> & { id?: number }, token: string) =>
  ecrire(t.id ? "PUT" : "POST", t.id ? `${base}/tarifs/${t.id}` : `${base}/tarifs`, t, token);
export const _supprimerTarif = (id: number, token: string) => ecrire("DELETE", `${base}/tarifs/${id}`, undefined, token);
