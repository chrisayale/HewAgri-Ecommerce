import apiRequest from "@/controller/api/config/config";
import { maintenance } from "@/controller/api/constant/apiLink";
import axios from "axios";

/** État du mode maintenance du site public (GET /api/configurations/maintenance). */
export interface EtatMaintenance {
  active: boolean;
  titre: string;
  message: string;
  fin: string | null;
  depuis: string | null;
}

export interface ReglageMaintenance {
  active: boolean;
  titre: string;
  message: string;
  fin: string | null;
}

/** Clé react-query partagée par la page Maintenance et le bandeau de l'en-tête. */
export const QUERY_KEY_MAINTENANCE = "etat-maintenance";

/** Adresse du site public, pour l'aperçu. */
export const SITE_PUBLIC = "https://kivugreen.cd";

function erreur(error: any, fallback: string): never {
  if (axios.isAxiosError(error) && error.response?.data) {
    const d = error.response.data as any;
    throw new Error(d?.data?.message || (typeof d.data === "string" && d.data) || fallback);
  }
  throw new Error(fallback);
}

export const _etatMaintenance = async (token?: string): Promise<EtatMaintenance> => {
  try {
    const r = await apiRequest<any>({ method: "GET", endpoint: maintenance.etat, token });
    return r?.data?.data;
  } catch (e) {
    erreur(e, "Impossible de lire l'état de la maintenance.");
  }
};

export const _enregistrerMaintenance = async (reglage: ReglageMaintenance, token: string): Promise<EtatMaintenance> => {
  try {
    const r = await apiRequest<any>({ method: "PUT", endpoint: maintenance.reglage, data: reglage, token });
    return r?.data?.data;
  } catch (e) {
    erreur(e, "Erreur lors de l'enregistrement de la maintenance.");
  }
};
