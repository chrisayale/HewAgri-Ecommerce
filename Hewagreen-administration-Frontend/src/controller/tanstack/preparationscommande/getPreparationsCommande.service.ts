import apiRequest from "@/controller/api/config/config";
import { preparationscommande } from "@/controller/api/constant/apiLink";
import axios from "axios";

export interface RowPreparationCommande {
  id: number;
  transaction: string;
  id_cooperative: number;
  etape: string;
  date_fin_preparation_proposee?: string | null;
  statut_validation_preparation?: string | null;
}

function erreur(error: any, fallback: string): never {
  if (axios.isAxiosError(error) && error.response?.data) {
    throw new Error((error.response.data as any).message || fallback);
  }
  throw new Error(fallback);
}

export const _preparationsEnAttente = async (itemToke: string): Promise<{ data: { count: number; rows: RowPreparationCommande[] } } | undefined> => {
  try {
    const response = await apiRequest<any>({ method: "GET", endpoint: preparationscommande.listAdmin, token: itemToke });
    return response?.data;
  } catch (error) {
    erreur(error, "Erreur lors du chargement des créneaux de préparation.");
  }
};

export const _validerPreparation = async (id: number, itemToke: string) => {
  try {
    const response = await apiRequest<any>({ method: "PUT", endpoint: preparationscommande.valider(id), token: itemToke });
    return response?.data;
  } catch (error) {
    erreur(error, "Erreur lors de la validation.");
  }
};

export const _refuserPreparation = async (id: number, motif_refus_preparation: string, itemToke: string) => {
  try {
    const response = await apiRequest<any>({ method: "PUT", endpoint: preparationscommande.refuser(id), data: { motif_refus_preparation }, token: itemToke });
    return response?.data;
  } catch (error) {
    erreur(error, "Erreur lors du refus.");
  }
};
