import apiRequest from "@/controller/api/config/config";
import { emballages } from "@/controller/api/constant/apiLink";
import axios from "axios";

export interface Emballage {
  id: number;
  nom: string;
  type: string;
  type_libelle?: string;
  repere?: string | null;
  couleur?: string | null;
  longueur_cm?: number | null;
  largeur_cm?: number | null;
  hauteur_cm?: number | null;
  dimensions?: string | null;
  capacite_kg: number;
  materiau?: string | null;
  description?: string | null;
  image?: string | null;
  actif: boolean;
  ordre: number;
  nb_produits?: number;
  /** Contenance réelle par produit (Produits.equivalence_kg). */
  produits?: { id: number; produit: string; kg: number }[];
}

export interface CatalogueEmballages {
  types: Record<string, string>;
  rows: Emballage[];
}

function erreur(error: any, fallback: string): never {
  if (axios.isAxiosError(error) && error.response?.data) {
    const d = error.response.data as any;
    throw new Error((typeof d.data === "string" && d.data) || d.message || fallback);
  }
  throw new Error(fallback);
}

export const _emballagesAdmin = async (token: string): Promise<CatalogueEmballages> => {
  try {
    const r = await apiRequest<any>({ method: "GET", endpoint: emballages.lister, token });
    return r?.data?.data ?? { types: {}, rows: [] };
  } catch (e) {
    erreur(e, "Erreur lors du chargement des emballages.");
  }
};

/** Emballages actifs (formulaire produit). */
export const _emballagesActifs = async (token: string): Promise<CatalogueEmballages> => {
  try {
    const r = await apiRequest<any>({ method: "GET", endpoint: emballages.public, token });
    return r?.data?.data ?? { types: {}, rows: [] };
  } catch (e) {
    erreur(e, "Erreur lors du chargement des emballages.");
  }
};

/** multipart : l'image de l'emballage est facultative. */
export const _enregistrerEmballage = async (data: FormData, token: string, id?: number) => {
  try {
    const r = await apiRequest<any>({ method: id ? "PUT" : "POST", endpoint: id ? emballages.modifier(id) : emballages.ajouter, data, token });
    return r?.data;
  } catch (e) {
    erreur(e, "Erreur lors de l'enregistrement de l'emballage.");
  }
};

export const _supprimerEmballage = async (id: number, token: string) => {
  try {
    const r = await apiRequest<any>({ method: "DELETE", endpoint: emballages.supprimer(id), token });
    return r?.data;
  } catch (e) {
    erreur(e, "Erreur lors de la suppression de l'emballage.");
  }
};
