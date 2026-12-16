import apiRequest from "@/controller/api/config/config";
import { zonesLivraison } from "@/controller/api/constant/apiLink";
import axios from "axios";

export interface ZoneLivraison {
  id: number;
  ville: string;
  province?: string | null;
  est_entrepot: boolean;
  nom_entrepot?: string | null;
  adresse_entrepot?: string | null;
  telephone?: string | null;
  prix_kg: number;
  /** { [id_emballage]: prix CDF par sac } */
  tarifs_emballage?: Record<string, number> | null;
  forfait_entrepot: number | null;
  forfait_proximite: number | null;
  forfait_domicile: number | null;
  delai_min_jours: number;
  delai_max_jours: number;
  actif: boolean;
  ordre: number;
  modalites: string[];
  services: string[];
  alertes: string[];
}

export type ZoneSaisie = Omit<ZoneLivraison, "id" | "modalites" | "services" | "alertes">;

function erreur(error: any, fallback: string): never {
  if (axios.isAxiosError(error) && error.response?.data) {
    const d = error.response.data as any;
    throw new Error((typeof d.data === "string" && d.data) || d.message || fallback);
  }
  throw new Error(fallback);
}

export const _zonesLivraison = async (token: string): Promise<{ rows: ZoneLivraison[]; villes_sans_zone: string[] }> => {
  try {
    const r = await apiRequest<any>({ method: "GET", endpoint: zonesLivraison.lister, token });
    return r?.data?.data ?? { rows: [], villes_sans_zone: [] };
  } catch (e) {
    erreur(e, "Erreur lors du chargement des zones de livraison.");
  }
};

export const _enregistrerZone = async (zone: ZoneSaisie, token: string, id?: number) => {
  try {
    const r = await apiRequest<any>({ method: id ? "PUT" : "POST", endpoint: id ? zonesLivraison.modifier(id) : zonesLivraison.ajouter, data: zone, token });
    return r?.data;
  } catch (e) {
    erreur(e, "Erreur lors de l'enregistrement de la zone.");
  }
};

export const _supprimerZone = async (id: number, token: string) => {
  try {
    const r = await apiRequest<any>({ method: "DELETE", endpoint: zonesLivraison.supprimer(id), token });
    return r?.data;
  } catch (e) {
    erreur(e, "Erreur lors de la suppression de la zone.");
  }
};
