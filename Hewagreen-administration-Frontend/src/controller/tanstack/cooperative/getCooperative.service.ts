import apiRequest from "@/controller/api/config/config";
import { auth, cooperative } from "@/controller/api/constant/apiLink";
import {
  CooperativeCredentials,
  ResponseCooperative,
  ResponseCooperativeCredentials,
} from "@/types";

import axios from "axios";

export const _cooperative = async (
  itemToke: string
): Promise<ResponseCooperative | undefined> => {
  try {
    const response = await apiRequest<ResponseCooperative | undefined>({
      method: "GET",
      endpoint: `${auth?.getCooperative()}`,
      token: itemToke,
    });
    return response?.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new Error(
          error.response.data.message || "Erreur lors de l'authentification"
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

export const _addCooperative = async (
  itemData: CooperativeCredentials,
  itemToke: string
): Promise<ResponseCooperativeCredentials> => {
  console.log(itemData, "cop");
  try {
    
    const response = await apiRequest<ResponseCooperativeCredentials>({
      method: "POST",
      endpoint: `${cooperative?.addCooperative}`,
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

export const _updateCooperative = async (
  itemData: CooperativeCredentials,
  itemId: number,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "PUT",
      endpoint: `${cooperative?.updateCooperative(itemId)}`,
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


// Réservées au super_admin côté backend (superAdminOnly sur ces routes) -
// voir controller.cooperatives.ts valider()/rejeter().
/** Nouveau code PIN du POS, envoyé au numéro de la coopérative. */
export const _codeAccesCooperative = async (id: number, token: string): Promise<string> => {
  try {
    const r = await apiRequest<any>({ method: "PUT", endpoint: cooperative.codeAccesCooperative(id), token });
    return r?.data?.data;
  } catch (error) {
    const d = axios.isAxiosError(error) ? (error.response?.data as any)?.data : null;
    throw new Error(typeof d === "string" ? d : "Le code n'a pas pu être envoyé. Réessayez.");
  }
};

export const _validerCooperative = async (
  itemId: number,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "PUT",
      endpoint: `${cooperative?.validerCooperative(itemId)}`,
      token: itemToke,
    });
    return response?.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new Error(error.response.data.message || "Erreur lors de la validation");
      } else if (error.request) {
        throw new Error("Le serveur n'a pas répondu. Veuillez réessayer plus tard.");
      }
    }
    throw new Error("Une erreur est survenue. Veuillez réessayer.");
  }
};

export const _rejeterCooperative = async (
  itemId: number,
  motif_rejet: string,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "PUT",
      endpoint: `${cooperative?.rejeterCooperative(itemId)}`,
      data: { motif_rejet },
      token: itemToke,
    });
    return response?.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new Error(error.response.data.message || "Erreur lors du rejet");
      } else if (error.request) {
        throw new Error("Le serveur n'a pas répondu. Veuillez réessayer plus tard.");
      }
    }
    throw new Error("Une erreur est survenue. Veuillez réessayer.");
  }
};

export const _desactiverCooperative = async (
  itemId: number,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "PUT",
      endpoint: `${cooperative?.desactiverCooperative(itemId)}`,
      token: itemToke,
    });
    return response?.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new Error(error.response.data.message || "Erreur lors de la désactivation");
      } else if (error.request) {
        throw new Error("Le serveur n'a pas répondu. Veuillez réessayer plus tard.");
      }
    }
    throw new Error("Une erreur est survenue. Veuillez réessayer.");
  }
};

// Accès direct super_admin au POS mobile d'une coopérative active, sans
// mot de passe ni PIN (voir controller.cooperatives.ts posAccess()).
export const _posAccessCooperative = async (
  itemId: number,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "POST",
      endpoint: `${cooperative?.posAccessCooperative(itemId)}`,
      token: itemToke,
    });
    return response?.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new Error(error.response.data.message || "Erreur lors de la génération de l'accès POS");
      } else if (error.request) {
        throw new Error("Le serveur n'a pas répondu. Veuillez réessayer plus tard.");
      }
    }
    throw new Error("Une erreur est survenue. Veuillez réessayer.");
  }
};

export const _deleteCooperative = async (
  itemId: number,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "DELETE",
      endpoint: `${cooperative?.deleteCooperative(itemId)}`,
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

// Mini-dashboard complet (profil, digitalisation, KPIs, activités) - voir
// controller.cooperatives.ts dashboard(), réservé au super_admin côté backend.
export const _cooperativeDashboard = async (
  itemId: number,
  itemToke: string,
  periode?: { date_debut?: string; date_fin?: string }
): Promise<any> => {
  try {
    const qs = new URLSearchParams();
    if (periode?.date_debut) qs.set('date_debut', periode.date_debut);
    if (periode?.date_fin) qs.set('date_fin', periode.date_fin);
    const response = await apiRequest<any>({
      method: "GET",
      endpoint: `${cooperative?.dashboardCooperative(itemId, qs.toString())}`,
      token: itemToke,
    });
    // Réponse de l'API : { status, message, data }.
    return response?.data?.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new Error(error.response.data.message || "Erreur lors du chargement du dashboard");
      } else if (error.request) {
        throw new Error("Le serveur n'a pas répondu. Veuillez réessayer plus tard.");
      }
    }
    throw new Error("Une erreur est survenue. Veuillez réessayer.");
  }
};
