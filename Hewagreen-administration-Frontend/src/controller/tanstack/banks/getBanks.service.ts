

import apiRequest from "@/controller/api/config/config";
import { auth, banks } from "@/controller/api/constant/apiLink";
import { BankCredentials, ResponseAddBank, ResponseAddRole, ResponseBanques} from "@/types";
import axios from "axios";

export const _banks = async (
  itemToke: string
): Promise<ResponseBanques | undefined> => {
  try {
    const response = await apiRequest<ResponseBanques | undefined>({
      method: "GET",
      endpoint: `${auth?.getbanks()}`,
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

export const _deleteBank = async (
  itemId: number,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "DELETE",
      endpoint: `${banks?.deleteBank(itemId)}`,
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

export const _rejeterBank = async (
  itemId: number,
  motif_rejet: string,
  itemToke: string
): Promise<any> => {
  const response = await apiRequest<any>({
    method: "PUT",
    endpoint: `${banks?.rejeterBank(itemId)}`,
    data: { motif_rejet },
    token: itemToke,
  });
  return response?.data;
};

export const _toggleStatutBank = async (
  itemId: number,
  itemToke: string
): Promise<any> => {
  const response = await apiRequest<any>({
    method: "PUT",
    endpoint: `${banks?.statutBank(itemId)}`,
    token: itemToke,
  });
  return response?.data;
};

export const _creerCompteBank = async (
  itemId: number,
  itemToke: string
): Promise<any> => {
  const response = await apiRequest<any>({
    method: "PUT",
    endpoint: `${banks?.creerCompteBank(itemId)}`,
    data: {},
    token: itemToke,
  });
  return response?.data;
};

export const _addBank  = async (
  itemData: BankCredentials,
  itemToke: string
): Promise<ResponseAddBank> => {
  try {
    const response = await apiRequest<ResponseAddBank>({
      method: "POST",
      endpoint: `${banks?.addBank}`,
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