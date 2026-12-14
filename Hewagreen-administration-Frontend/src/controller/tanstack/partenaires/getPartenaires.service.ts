import apiRequest from "@/controller/api/config/config";
import { partenaires } from "@/controller/api/constant/apiLink";
import axios from "axios";

export interface RowPartenaire {
  id: number;
  nom: string;
  type?: string;
  email?: string;
  phone?: string;
  description?: string;
  id_responsable?: number | null;
  statut: "en_attente" | "active" | "rejetee" | "inactive";
  motif_rejet?: string | null;
  createdAt: string;
  __tbl_ecom_user?: { id: number; nom: string; postnom: string; phone: string; email: string };
}

function erreur(error: any, fallback: string): never {
  if (axios.isAxiosError(error) && error.response?.data) {
    throw new Error((error.response.data as any).message || fallback);
  }
  throw new Error(fallback);
}

export const _partenaires = async (itemToke: string, statut?: string): Promise<{ data: { count: number; rows: RowPartenaire[] } } | undefined> => {
  try {
    const response = await apiRequest<any>({ method: "GET", endpoint: partenaires.listPartenaires(statut), token: itemToke });
    return response?.data;
  } catch (error) {
    erreur(error, "Erreur lors du chargement des partenaires.");
  }
};

export const _addPartenaire = async (data: { nom: string; type?: string; email?: string; phone?: string; description?: string }, itemToke: string) => {
  try {
    const response = await apiRequest<any>({ method: "POST", endpoint: partenaires.addPartenaire, data, token: itemToke });
    return response?.data;
  } catch (error) {
    erreur(error, "Erreur lors de l'ajout du partenaire.");
  }
};

export const _deletePartenaire = async (id: number, itemToke: string) => {
  try {
    const response = await apiRequest<any>({ method: "DELETE", endpoint: partenaires.deletePartenaire(id), token: itemToke });
    return response?.data;
  } catch (error) {
    erreur(error, "Erreur lors de la suppression.");
  }
};

export const _rejeterPartenaire = async (id: number, motif_rejet: string, itemToke: string) => {
  try {
    const response = await apiRequest<any>({ method: "PUT", endpoint: partenaires.rejeterPartenaire(id), data: { motif_rejet }, token: itemToke });
    return response?.data;
  } catch (error) {
    erreur(error, "Erreur lors du rejet.");
  }
};

export const _toggleStatutPartenaire = async (id: number, itemToke: string) => {
  try {
    const response = await apiRequest<any>({ method: "PUT", endpoint: partenaires.statutPartenaire(id), token: itemToke });
    return response?.data;
  } catch (error) {
    erreur(error, "Erreur lors du changement de statut.");
  }
};

export const _validerPartenaire = async (id: number, itemToke: string) => {
  try {
    const response = await apiRequest<any>({ method: "PUT", endpoint: partenaires.validerPartenaire(id), data: {}, token: itemToke });
    return response?.data;
  } catch (error) {
    erreur(error, "Erreur lors de la validation.");
  }
};
