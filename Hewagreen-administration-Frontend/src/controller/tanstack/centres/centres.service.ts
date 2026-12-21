import apiRequest from "@/controller/api/config/config";
import { centresReseau } from "@/controller/api/constant/apiLink";
import axios from "axios";

export type TypeCentre = "collecte" | "recuperation" | "dechargement";
export type UniteDelai = "heure" | "jour" | "semaine" | "mois";

export interface Centre {
  id: number;
  nom: string;
  type: TypeCentre;
  ville: string;
  province?: string | null;
  adresse: string;
  telephone?: string | null;
  actif: boolean;
  /** Coopératives qui ont choisi ce centre (POS). */
  cooperatives: string[];
}

export interface OffreTransporteur {
  transporteur: string;
  statut: string;
  prix: number;
  unite: "kg" | "sac";
  devise: "USD" | "CDF";
  /** false : le transporteur a mis ce trajet en pause (pas de véhicule…), non proposé au panier. */
  actif?: boolean;
}

export interface TrajetReseau {
  id: number;
  id_centre_depart: number;
  id_zone_arrivee: number;
  id_centre_arrivee: number | null;
  depart: string;
  arrivee: string;
  lieu_arrivee: string;
  adresse_arrivee: string | null;
  adresse_depart: string;
  delai: number;
  delai_unite: UniteDelai;
  delai_libelle: string;
  actif: boolean;
  /** Prix fixés par les transporteurs sur ce trajet. */
  offres: OffreTransporteur[];
}

export interface Reseau {
  types: Record<TypeCentre, string>;
  centres: Centre[];
  trajets: TrajetReseau[];
}

export type CentreSaisi = Omit<Centre, "id" | "cooperatives">;
export type TrajetSaisi = Pick<TrajetReseau, "id_centre_depart" | "id_zone_arrivee" | "id_centre_arrivee" | "delai" | "delai_unite" | "actif">;

function erreur(error: any, fallback: string): never {
  if (axios.isAxiosError(error) && error.response?.data) {
    const d = error.response.data as any;
    throw new Error((typeof d.data === "string" && d.data) || d.message || fallback);
  }
  throw new Error(fallback);
}

export const _reseau = async (token: string): Promise<Reseau> => {
  try {
    const r = await apiRequest<any>({ method: "GET", endpoint: centresReseau.lister, token });
    return r?.data?.data ?? { types: {}, centres: [], trajets: [] };
  } catch (e) {
    erreur(e, "Erreur lors du chargement des centres et trajets.");
  }
};

export const _enregistrerCentre = async (centre: CentreSaisi, token: string, id?: number) => {
  try {
    const r = await apiRequest<any>({ method: id ? "PUT" : "POST", endpoint: centresReseau.centre(id), data: centre, token });
    return r?.data;
  } catch (e) {
    erreur(e, "Erreur lors de l'enregistrement du centre.");
  }
};

export const _supprimerCentre = async (id: number, token: string) => {
  try {
    const r = await apiRequest<any>({ method: "DELETE", endpoint: centresReseau.centre(id), token });
    return r?.data;
  } catch (e) {
    erreur(e, "Erreur lors de la suppression du centre.");
  }
};

export const _enregistrerTrajet = async (trajet: TrajetSaisi, token: string, id?: number) => {
  try {
    const r = await apiRequest<any>({ method: id ? "PUT" : "POST", endpoint: centresReseau.trajet(id), data: trajet, token });
    return r?.data;
  } catch (e) {
    erreur(e, "Erreur lors de l'enregistrement du trajet.");
  }
};

export const _supprimerTrajet = async (id: number, token: string) => {
  try {
    const r = await apiRequest<any>({ method: "DELETE", endpoint: centresReseau.trajet(id), token });
    return r?.data;
  } catch (e) {
    erreur(e, "Erreur lors de la suppression du trajet.");
  }
};
