import apiRequest from "@/controller/api/config/config";
import { transporteurs } from "@/controller/api/constant/apiLink";
import axios from "axios";

export interface RowTransporteur {
  id: number;
  nom: string;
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
    // Le serveur met l'explication lisible dans `data` (message = libellé HTTP générique).
    const d = error.response.data as any;
    throw new Error((typeof d.data === "string" && d.data) || d.message || fallback);
  }
  throw new Error(fallback);
}

export const _transporteurs = async (itemToke: string, statut?: string): Promise<{ data: { count: number; rows: RowTransporteur[] } } | undefined> => {
  try {
    const response = await apiRequest<any>({ method: "GET", endpoint: transporteurs.listTransporteurs(statut), token: itemToke });
    return response?.data;
  } catch (error) {
    erreur(error, "Erreur lors du chargement des transporteurs.");
  }
};

export const _deleteTransporteur = async (id: number, itemToke: string) => {
  try {
    const response = await apiRequest<any>({ method: "DELETE", endpoint: transporteurs.deleteTransporteur(id), token: itemToke });
    return response?.data;
  } catch (error) {
    erreur(error, "Erreur lors de la suppression.");
  }
};

export const _rejeterTransporteur = async (id: number, motif_rejet: string, itemToke: string) => {
  try {
    const response = await apiRequest<any>({ method: "PUT", endpoint: transporteurs.rejeterTransporteur(id), data: { motif_rejet }, token: itemToke });
    return response?.data;
  } catch (error) {
    erreur(error, "Erreur lors du rejet.");
  }
};

export const _toggleStatutTransporteur = async (id: number, itemToke: string) => {
  try {
    const response = await apiRequest<any>({ method: "PUT", endpoint: transporteurs.statutTransporteur(id), token: itemToke });
    return response?.data;
  } catch (error) {
    erreur(error, "Erreur lors du changement de statut.");
  }
};

export const _creerCompteTransporteur = async (id: number, itemToke: string) => {
  try {
    const response = await apiRequest<any>({ method: "PUT", endpoint: transporteurs.creerCompteTransporteur(id), data: {}, token: itemToke });
    return response?.data;
  } catch (error) {
    erreur(error, "Erreur lors de la création du compte.");
  }
};
