import apiRequest from "@/controller/api/config/config";
import { auth, categorieCooperative } from "@/controller/api/constant/apiLink";
import {CatergorieCooperativeCredentials, ResponseAddCategorieCooperative, ResponseCatergorieCooperative } from "@/types";

import axios from "axios";

export const _categorieCooperative = async (
  itemToke: string
): Promise<ResponseCatergorieCooperative | undefined> => {
  try {
    const response = await apiRequest<ResponseCatergorieCooperative | undefined>({
      method: "GET",
      endpoint: `${auth?.getCategCooperative()}`,
      token: itemToke,
    });
    // Handle 401 returned as controlled response (not thrown)
    if (response && response.status === 401) {
      return undefined;
    }
    return response?.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response?.status === 401) {
        return undefined; // Auth handled by interceptor
      }
      if (error.response) {
        throw new Error(
          error.response.data.message || "Erreur des chargements"
        );
      } else if (error.request) {
        throw new Error(
          "Le serveur n'a pas répondu. Veuillez réessayer plus tard."
        );
      }
    }
    throw new Error("Une erreur est survenue. Veuillez réessayer.");
  }
};

export const _addCategorieCooperative = async (
  itemData: CatergorieCooperativeCredentials,
  itemToke: string
): Promise<ResponseAddCategorieCooperative> => {
  console.log(itemData);
  try {
    const response = await apiRequest<ResponseAddCategorieCooperative>({
      method: "POST",
      endpoint: `${categorieCooperative?.addCategorieCooperative}`,
      data: itemData,
      token: itemToke,
    });
    return response?.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new Error(
          error.response.data.message || "Erreur lors de l'enregistrement"
        );
      } else if (error.request) {
        throw new Error(
          "Le serveur n'a pas répondu. Veuillez réessayer plus tard."
        );
      }
    }
    throw new Error("Une erreur est survenue. Veuillez réessayer.");
  }
};

export const _updateCategorieCooperative = async (
  itemData: CatergorieCooperativeCredentials,
  itemId: number,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "PUT",
      endpoint: `${categorieCooperative?.updateCoop(itemId)}`,
      data: itemData,
      token: itemToke,
    });
    return response?.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new Error(
          error.response.data.message || "Erreur lors de la modification"
        );
      } else if (error.request) {
        throw new Error(
          "Le serveur n'a pas répondu. Veuillez réessayer plus tard."
        );
      }
    }
    throw new Error("Une erreur est survenue. Veuillez réessayer.");
  }
};


export const _deleteCategCooperative = async (
  itemId: number,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "DELETE",
      endpoint: `${categorieCooperative?.deleteCategCoop(itemId)}`,
      token: itemToke,
    });
    return response?.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new Error(
          error.response.data.message || "Erreur lors de l'enregistrement"
        );
      } else if (error.request) {
        throw new Error(
          "Le serveur n'a pas répondu. Veuillez réessayer plus tard."
        );
      }
    }
    throw new Error("Une erreur est survenue. Veuillez réessayer.");
  }
};
/* ------------------------------------------------------------------ */
/* Page « Catégories de coopératives » : chiffres par catégorie        */
/* ------------------------------------------------------------------ */

export type StatutCooperative = "active" | "en_attente" | "inactive" | "rejetee";

export interface StatsCategorie {
  cooperatives: number;
  actives: number;
  en_attente: number;
  inactives: number;
  rejetees: number;
  membres_declares: number;
  membres_digitalises: number;
  a_reclasser: number;
}

export interface CooperativeDeCategorie {
  id: number;
  cooperative: string;
  sigle?: string | null;
  statut: StatutCooperative;
  membres_declares: number | null;
  membres_digitalises: number;
  hors_tranche: boolean;
  categorie_suggeree: { id: number; category: string } | null;
}

export interface CategorieAvecStats {
  id: number;
  category: string;
  description: string;
  tranche: { min: number; max: number | null } | null;
  stats: StatsCategorie;
  cooperatives: CooperativeDeCategorie[];
}

export interface CategoriesAvecStats {
  count: number;
  rows: CategorieAvecStats[];
  sans_categorie: { stats: StatsCategorie; cooperatives: CooperativeDeCategorie[] };
  total_cooperatives: number;
}

/** Message lisible : le serveur place l'explication dans `data` (chaîne), `message` n'étant que le libellé HTTP. */
const messageServeur = (error: unknown, defaut: string) => {
  if (axios.isAxiosError(error)) {
    const corps: any = error.response?.data;
    if (typeof corps?.data === "string" && corps.data) return corps.data;
    if (error.response?.status === 403) return "Action réservée aux administrateurs de la plateforme.";
    if (!error.response) return "Le serveur n'a pas répondu. Veuillez réessayer plus tard.";
  }
  return defaut;
};

export const _categoriesAvecStats = async (token: string): Promise<CategoriesAvecStats | undefined> => {
  try {
    const response = await apiRequest<{ data: CategoriesAvecStats; status: number }>({
      method: "GET",
      endpoint: `api/coopeccategs/list?stats=1`,
      token,
    });
    if (response && (response as any).status === 401) return undefined;
    return response?.data?.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 401) return undefined;
    throw new Error(messageServeur(error, "Impossible de charger les catégories."));
  }
};

export const _enregistrerCategorie = async (
  valeurs: { category: string; description: string },
  id: number | null,
  token: string
) => {
  try {
    const response = await apiRequest<any>({
      method: id ? "PUT" : "POST",
      endpoint: id ? categorieCooperative.updateCoop(id) : categorieCooperative.addCategorieCooperative,
      data: valeurs,
      token,
    });
    return response?.data;
  } catch (error) {
    throw new Error(messageServeur(error, "Enregistrement impossible."));
  }
};

export const _supprimerCategorie = async (id: number, token: string) => {
  try {
    const response = await apiRequest<any>({ method: "DELETE", endpoint: categorieCooperative.deleteCategCoop(id), token });
    return response?.data;
  } catch (error) {
    throw new Error(messageServeur(error, "Suppression impossible."));
  }
};
