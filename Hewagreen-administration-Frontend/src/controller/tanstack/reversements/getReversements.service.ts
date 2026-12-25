import apiRequest from "@/controller/api/config/config";
import { reversements } from "@/controller/api/constant/apiLink";
import axios from "axios";

export const _recapitulatifReversements = async (
  idcooperative: number,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "GET",
      endpoint: `${reversements.recapitulatif(idcooperative)}`,
      token: itemToke,
    });
    return response?.data?.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response) {
      throw new Error(error.response.data.message || "Erreur lors du chargement du récapitulatif.");
    }
    throw new Error("Une erreur est survenue. Veuillez réessayer.");
  }
};

export const _reversementManuel = async (
  formData: FormData,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "POST",
      endpoint: `${reversements.manuel}`,
      data: formData,
      token: itemToke,
    });
    return response?.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response) {
      throw new Error(error.response.data.message || "Erreur lors de l'enregistrement du reversement manuel.");
    }
    throw new Error("Une erreur est survenue. Veuillez réessayer.");
  }
};

export const _reversementAutomatique = async (
  itemData: { id_cooperative: number; montant: number; currency: string },
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "POST",
      endpoint: `${reversements.automatique}`,
      data: itemData,
      token: itemToke,
    });
    return response?.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response) {
      throw new Error(error.response.data.message || "Erreur lors du paiement automatique à la coopérative.");
    }
    throw new Error("Une erreur est survenue. Veuillez réessayer.");
  }
};
