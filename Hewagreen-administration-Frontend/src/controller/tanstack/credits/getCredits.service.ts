import apiRequest from "@/controller/api/config/config";
import { auth, credits } from "@/controller/api/constant/apiLink";
import {CrediAgricole, ResponseCredits } from "@/types";

import axios from "axios";

export const _credits = async (
  itemToke: string
): Promise<ResponseCredits | undefined> => {
  try {
    const response = await apiRequest<ResponseCredits | undefined>({
      method: "GET",
      endpoint: `${auth?.getCredits()}`,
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

export const _deleteCredit = async (
  itemId: number,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "DELETE",
      endpoint: `${credits?.deleteCredit(itemId)}`,
      token: itemToke,
    });
    if (response && response.status === 401) {
      return undefined;
    }
    return response?.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response?.status === 401) {
        return undefined;
      }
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

export const _validateCredit = async (
  itemData: CrediAgricole,
  itemId: number,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "PUT",
      endpoint: `${credits?.validateCredit(itemId)}`,
      token: itemToke,
      data: itemData,
    });
    if (response && response.status === 401) {
      return undefined;
    }
    return response?.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response?.status === 401) {
        return undefined;
      }
      if (error.response) {
        throw new Error(
          error.response.data.message || "Erreur lors de la validation"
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