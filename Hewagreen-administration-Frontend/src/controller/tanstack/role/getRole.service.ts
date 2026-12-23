import apiRequest from "@/controller/api/config/config";
import { auth, role } from "@/controller/api/constant/apiLink";
import { ResponseAddRole, ResponseRole, RoleCredentials, RoleCredentialsUpdated } from "@/types";
import axios from "axios";

export const _roles = async (
  itemToke: string
): Promise<ResponseRole | undefined> => {
  try {
    const response = await apiRequest<ResponseRole | undefined>({
      method: "GET",
      endpoint: `${auth?.getRole()}`,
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

export const _addRole = async (
  itemData: RoleCredentials,
  itemToke: string
): Promise<ResponseAddRole> => {
  console.log(itemData);
  try {
    const response = await apiRequest<ResponseAddRole>({
      method: "POST",
      endpoint: `${role?.addRole}`,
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

export const _updateRole = async (
  itemData: RoleCredentialsUpdated,
  itemId: number,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "PUT",
      endpoint: `${role?.updateRole(itemId)}`,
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

export const _deleteRole = async (
  itemId: number,
  itemToke: string
): Promise<any> => {
  try {
    const response = await apiRequest<any>({
      method: "DELETE",
      endpoint: `${role?.deleteRole(itemId)}`,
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
/* Page « Rôles » : rôles avec leurs titulaires réels                  */
/* ------------------------------------------------------------------ */

export interface RoleAvecStats {
  id: number;
  role: string;
  description: string;
  createdAt?: string;
  systeme: boolean;
  stats: { titulaires: number; nouveaux_30j: number; derniere_attribution: string | null; multi_roles: number };
  apercu: { id: number; nom: string; avatar: string | null }[];
}
export interface RolesAvecStats {
  rows: RoleAvecStats[];
  count: number;
  comptes: { total: number; avec_role: number; sans_role: number; multi_roles: number };
}

/** Le serveur place l'explication dans `data` (chaîne) ; `message` n'est que le libellé HTTP. */
const messageServeurRole = (error: unknown, defaut: string) => {
  if (axios.isAxiosError(error)) {
    const corps: any = error.response?.data;
    if (typeof corps?.data === "string" && corps.data) return corps.data;
    if (error.response?.status === 403) return "Action réservée au super-administrateur.";
    if (!error.response) return "Le serveur n'a pas répondu. Veuillez réessayer plus tard.";
  }
  return defaut;
};

export const _rolesAvecStats = async (token: string): Promise<RolesAvecStats | undefined> => {
  try {
    const response = await apiRequest<{ data: RolesAvecStats }>({ method: "GET", endpoint: `api/roles/list?stats=1`, token });
    if (response && (response as any).status === 401) return undefined;
    return response?.data?.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 401) return undefined;
    throw new Error(messageServeurRole(error, "Impossible de charger les rôles."));
  }
};

export const _enregistrerRole = async (valeurs: { role: string; description: string }, id: number | null, token: string) => {
  try {
    const response = await apiRequest<any>({ method: id ? "PUT" : "POST", endpoint: id ? role.updateRole(id) : role.addRole, data: valeurs, token });
    return response?.data;
  } catch (error) {
    throw new Error(messageServeurRole(error, "Enregistrement impossible."));
  }
};

export const _supprimerRole = async (id: number, token: string) => {
  try {
    const response = await apiRequest<any>({ method: "DELETE", endpoint: role.deleteRole(id), token });
    return response?.data;
  } catch (error) {
    throw new Error(messageServeurRole(error, "Suppression impossible."));
  }
};
