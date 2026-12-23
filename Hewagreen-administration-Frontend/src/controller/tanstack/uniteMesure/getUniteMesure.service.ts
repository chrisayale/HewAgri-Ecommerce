import apiRequest from "@/controller/api/config/config";
import { auth, uniteMesure } from "@/controller/api/constant/apiLink";
import { ResponseAddCategorieCooperative, ResponseUniteMesure, UniteMesureCrendentials } from "@/types";

import axios from "axios";

export const _uniteMesure = async (
  itemToke: string
): Promise<ResponseUniteMesure | undefined> => {
  try {
    const response = await apiRequest<ResponseUniteMesure | undefined>({
      method: "GET",
      endpoint: `${auth?.getUniteMesure()}`,
      token: itemToke,
    });
    return response?.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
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

export const _addUniteMesure = async (
  itemData: UniteMesureCrendentials,
  itemToke: string
): Promise<ResponseAddCategorieCooperative> => {
  try {
    const response = await apiRequest<ResponseAddCategorieCooperative>({
      method: "POST",
      endpoint: `${uniteMesure?.addUniteMesure}`,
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

export const _updateUniteMEsure = async (
  itemData: UniteMesureCrendentials,
  itemId: number,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "PUT",
      endpoint: `${uniteMesure?.updateUniteMesure(itemId)}`,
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

export const _deleteUniteMEsure = async (
  itemId: number,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "DELETE",
      endpoint: `${uniteMesure?.deleteUniteMesure(itemId)}`,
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
/* Page « Unités de mesure » : unités avec leurs utilisations          */
/* ------------------------------------------------------------------ */

export interface UsageUnite {
  produits: number;
  lignes_stock: number;
  quantite_stock: number;
  commandes: number;
  historiques: number;
  fiches_produit: number;
  total: number;
}

export interface UniteAvecUsage {
  id: number;
  unity: string;
  description: string;
  equival_kgs: number;
  usage: UsageUnite;
}

/** Message lisible : le serveur place l'explication dans `data` (chaîne), `message` n'étant que le libellé HTTP. */
const messageServeurUnite = (error: unknown, defaut: string) => {
  if (axios.isAxiosError(error)) {
    const corps: any = error.response?.data;
    if (typeof corps?.data === "string" && corps.data) return corps.data;
    if (error.response?.status === 403) return "Action réservée aux administrateurs de la plateforme.";
    if (!error.response) return "Le serveur n'a pas répondu. Veuillez réessayer plus tard.";
  }
  return defaut;
};

export const _unitesAvecUsage = async (token: string): Promise<UniteAvecUsage[] | undefined> => {
  try {
    const response = await apiRequest<{ data: { count: number; rows: UniteAvecUsage[] } }>({ method: "GET", endpoint: `api/unities/list?stats=1`, token });
    if (response && (response as any).status === 401) return undefined;
    return response?.data?.data?.rows ?? [];
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 401) return undefined;
    throw new Error(messageServeurUnite(error, "Impossible de charger les unités."));
  }
};

export const _enregistrerUnite = async (valeurs: { unity: string; description: string; equival_kgs: number }, id: number | null, token: string) => {
  try {
    const response = await apiRequest<any>({
      method: id ? "PUT" : "POST",
      endpoint: id ? uniteMesure.updateUniteMesure(id) : uniteMesure.addUniteMesure,
      data: valeurs,
      token,
    });
    return response?.data;
  } catch (error) {
    throw new Error(messageServeurUnite(error, "Enregistrement impossible."));
  }
};

export const _supprimerUnite = async (id: number, token: string) => {
  try {
    const response = await apiRequest<any>({ method: "DELETE", endpoint: uniteMesure.deleteUniteMesure(id), token });
    return response?.data;
  } catch (error) {
    throw new Error(messageServeurUnite(error, "Suppression impossible."));
  }
};
