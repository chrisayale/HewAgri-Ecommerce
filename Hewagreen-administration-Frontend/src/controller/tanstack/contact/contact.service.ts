import apiRequest from "@/controller/api/config/config";
import { abonnesNewsletter, diffusions, messagesContact } from "@/controller/api/constant/apiLink";
import axios from "axios";

export interface MessageContact {
  id: number;
  nom: string;
  email: string;
  telephone?: string | null;
  sujet: string;
  sujet_libelle?: string;
  message: string;
  statut: "nouveau" | "traite";
  email_envoye: boolean;
  createdAt: string;
}

export interface BoiteMessages {
  sujets: Record<string, string>;
  notification_active: boolean;
  rows: MessageContact[];
}

function erreur(error: any, fallback: string): never {
  if (axios.isAxiosError(error) && error.response?.data) {
    const d = error.response.data as any;
    throw new Error((typeof d.data === "string" && d.data) || d.message || fallback);
  }
  throw new Error(fallback);
}

export const _messagesContact = async (token: string): Promise<BoiteMessages> => {
  try {
    const r = await apiRequest<any>({ method: "GET", endpoint: messagesContact.lister, token });
    return r?.data?.data ?? { sujets: {}, notification_active: false, rows: [] };
  } catch (e) {
    erreur(e, "Erreur lors du chargement des messages.");
  }
};

export const _statutMessage = async (id: number, statut: "nouveau" | "traite", token: string) => {
  try {
    const r = await apiRequest<any>({ method: "PUT", endpoint: messagesContact.statut(id), data: { statut }, token });
    return r?.data;
  } catch (e) {
    erreur(e, "Erreur lors de la mise à jour du message.");
  }
};

export const _supprimerMessage = async (id: number, token: string) => {
  try {
    const r = await apiRequest<any>({ method: "DELETE", endpoint: messagesContact.supprimer(id), token });
    return r?.data;
  } catch (e) {
    erreur(e, "Erreur lors de la suppression du message.");
  }
};

export interface AbonneNewsletter {
  id: number;
  email: string;
  description?: string | null;
  createdAt: string;
}

export const _abonnesNewsletter = async (token: string): Promise<AbonneNewsletter[]> => {
  try {
    const r = await apiRequest<any>({ method: "GET", endpoint: abonnesNewsletter.lister, token });
    return r?.data?.data?.rows ?? [];
  } catch (e) {
    erreur(e, "Erreur lors du chargement des abonnés.");
  }
};

export const _supprimerAbonne = async (id: number, token: string) => {
  try {
    const r = await apiRequest<any>({ method: "DELETE", endpoint: abonnesNewsletter.supprimer(id), token });
    return r?.data;
  } catch (e) {
    erreur(e, "Erreur lors de la suppression de l'abonné.");
  }
};

/* ---------------- Messages groupés WhatsApp / SMS ---------------- */
export type Canal = "whatsapp" | "sms" | "les_deux";
export interface Contact { id: number; nom: string; phone: string | null; detail?: string | null; statut?: string; ids_cooperatives?: number[] }
export interface Annuaire {
  libelles: Record<string, string>;
  whatsapp: { etat: string; numero?: string };
  categories: Record<string, Contact[]>;
}
export interface Envoi {
  reference: string; debut: string | null; fin?: string; apercu: string;
  destinataires: number; reussis: number; par_whatsapp: number; par_sms: number;
  total?: number; traites?: number; en_cours: boolean;
}
export interface Tentative { id: number; telephone: string; canal: string; statut_envoi: "succes" | "echec"; code_erreur?: string | null; createdAt: string; contenu: string }

export const _annuaire = async (token: string): Promise<Annuaire> => {
  try {
    const r = await apiRequest<any>({ method: "GET", endpoint: diffusions.destinataires, token });
    return r?.data?.data;
  } catch (e) {
    erreur(e, "Erreur lors du chargement des destinataires.");
  }
};

export const _envoyerDiffusion = async (data: { message: string; canal: Canal; destinataires: { nom?: string; phone: string; categorie?: string }[] }, token: string): Promise<{ reference: string; total: number; invalides: number; doublons: number }> => {
  try {
    const r = await apiRequest<any>({ method: "POST", endpoint: diffusions.envoyer, data, token });
    return r?.data?.data;
  } catch (e) {
    erreur(e, "L'envoi n'a pas pu être lancé.");
  }
};

export const _historiqueDiffusions = async (token: string): Promise<Envoi[]> => {
  try {
    const r = await apiRequest<any>({ method: "GET", endpoint: diffusions.historique, token });
    return r?.data?.data ?? [];
  } catch (e) {
    erreur(e, "Erreur lors du chargement de l'historique.");
  }
};

export const _detailDiffusion = async (reference: string, token: string): Promise<Tentative[]> => {
  try {
    const r = await apiRequest<any>({ method: "GET", endpoint: diffusions.detail(reference), token });
    return r?.data?.data ?? [];
  } catch (e) {
    erreur(e, "Erreur lors du chargement du détail.");
  }
};
