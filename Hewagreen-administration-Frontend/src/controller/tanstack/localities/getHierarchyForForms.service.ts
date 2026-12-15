import apiRequest from "@/controller/api/config/config";
import { auth } from "@/controller/api/constant/apiLink";
import axios from "axios";

export interface ProvinceHierarchy {
  id: number;
  code: string;
  province: string;
  latitude: number | null;
  longitude: number | null;
}

export interface TerritoireHierarchy {
  id: number;
  territoire: string;
  latitude: number | null;
  longitude: number | null;
}

export interface ChefferieHierarchy {
  id: number;
  chefferie_secteur: string;
  type: string;
  latitude: number | null;
  longitude: number | null;
}

export interface GroupementHierarchy {
  id: number;
  groupement: string;
  latitude: number | null;
  longitude: number | null;
}

export interface VillageHierarchy {
  id: number;
  village: string;
  type_localite: string;
  zone_de_sante: string | null;
  aire_de_sante: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface HierarchyResponse {
  pays?: Array<{ id: number; code: string; nom: string }>;
  provinces?: ProvinceHierarchy[];
  territoires?: TerritoireHierarchy[];
  chefferies?: ChefferieHierarchy[];
  groupements?: GroupementHierarchy[];
  villages?: VillageHierarchy[];
  villagesDirect?: VillageHierarchy[];
}

export const _getHierarchyProvinces = async (token: string): Promise<ProvinceHierarchy[]> => {
  try {
    const response = await apiRequest<{ data: HierarchyResponse }>({
      method: "GET",
      endpoint: `${auth?.getLocalitiesHierarchy?.() || "api/localities/hierarchy"}?idpays=1`,
      token,
    });
    return response?.data?.data?.provinces || [];
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new Error(
          error.response.data.message || "Erreur lors de la récupération des provinces"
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

export const _getHierarchyTerritoires = async (token: string, idprovince: number): Promise<TerritoireHierarchy[]> => {
  try {
    const response = await apiRequest<{ data: HierarchyResponse }>({
      method: "GET",
      endpoint: `${auth?.getLocalitiesHierarchy?.() || "api/localities/hierarchy"}?idprovince=${idprovince}`,
      token,
    });
    return response?.data?.data?.territoires || [];
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new Error(
          error.response.data.message || "Erreur lors de la récupération des territoires"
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

export const _getHierarchyChefferies = async (token: string, idterritoire: number): Promise<ChefferieHierarchy[]> => {
  try {
    const response = await apiRequest<{ data: HierarchyResponse }>({
      method: "GET",
      endpoint: `${auth?.getLocalitiesHierarchy?.() || "api/localities/hierarchy"}?idterritoire=${idterritoire}`,
      token,
    });
    return response?.data?.data?.chefferies || [];
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new Error(
          error.response.data.message || "Erreur lors de la récupération des chefferies/secteurs"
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

export const _getHierarchyGroupements = async (token: string, idchefferie: number): Promise<GroupementHierarchy[]> => {
  try {
    const response = await apiRequest<{ data: HierarchyResponse }>({
      method: "GET",
      endpoint: `${auth?.getLocalitiesHierarchy?.() || "api/localities/hierarchy"}?idchefferie=${idchefferie}`,
      token,
    });
    return response?.data?.data?.groupements || [];
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new Error(
          error.response.data.message || "Erreur lors de la récupération des groupements"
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

export const _getHierarchyVillages = async (token: string, params?: { idgroupement?: number; idterritoire?: number; idprovince?: number }): Promise<VillageHierarchy[]> => {
  try {
    const queryParams = new URLSearchParams();
    if (params?.idgroupement) queryParams.append('idgroupement', String(params.idgroupement));
    if (params?.idterritoire) queryParams.append('idterritoire', String(params.idterritoire));
    if (params?.idprovince) queryParams.append('idprovince', String(params.idprovince));

    const queryString = queryParams.toString();
    const endpoint = `${auth?.getLocalitiesHierarchy?.() || "api/localities/hierarchy"}${queryString ? `?${queryString}` : ''}`;

    const response = await apiRequest<{ data: HierarchyResponse }>({
      method: "GET",
      endpoint,
      token,
    });
    return response?.data?.data?.villages || response?.data?.data?.villagesDirect || [];
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new Error(
          error.response.data.message || "Erreur lors de la récupération des villages"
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