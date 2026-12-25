import apiRequest from "@/controller/api/config/config";
import { messagerie } from "@/controller/api/constant/apiLink";
import axios from "axios";

/** Canal d'envoi : WhatsApp (SMS en secours si WhatsApp échoue), SMS seul, ou les deux. */
export type Canal = "whatsapp" | "sms" | "les_deux";

export interface StatutWhatsApp {
  etat: "demarrage" | "deconnecte" | "en_attente_qr" | "connexion" | "connecte" | "indisponible";
  numero?: string;
  nom?: string;
  qr_image?: string;
  qr_expire_dans?: number;
  erreur?: string;
}

export interface ReglageMessagerie {
  canal_otp: Canal;
  canal_notifications: Canal;
  whatsapp: StatutWhatsApp;
}

function erreur(error: any, fallback: string): never {
  if (axios.isAxiosError(error) && error.response?.data) {
    const d = error.response.data as any;
    throw new Error(d?.data?.message || d?.data?.erreur || (typeof d.data === "string" && d.data) || fallback);
  }
  throw new Error(fallback);
}

export const _reglageMessagerie = async (token: string): Promise<ReglageMessagerie> => {
  try {
    const r = await apiRequest<any>({ method: "GET", endpoint: messagerie.reglage, token });
    return r?.data?.data;
  } catch (e) {
    erreur(e, "Erreur lors du chargement du réglage.");
  }
};

export const _enregistrerCanaux = async (canaux: { canal_otp: Canal; canal_notifications: Canal }, token: string) => {
  try {
    const r = await apiRequest<any>({ method: "PUT", endpoint: messagerie.reglage, data: canaux, token });
    return r?.data?.data;
  } catch (e) {
    erreur(e, "Erreur lors de l'enregistrement.");
  }
};

const actionWhatsApp = (endpoint: string, fallback: string) => async (token: string): Promise<StatutWhatsApp> => {
  try {
    const r = await apiRequest<any>({ method: "POST", endpoint, token });
    return r?.data?.data;
  } catch (e) {
    erreur(e, fallback);
  }
};

export const _connecterWhatsApp = actionWhatsApp(messagerie.connecter, "Service WhatsApp indisponible.");
export const _deconnecterWhatsApp = actionWhatsApp(messagerie.deconnecter, "Déconnexion impossible.");

export const _testerWhatsApp = async (telephone: string, token: string): Promise<string> => {
  try {
    const r = await apiRequest<any>({ method: "POST", endpoint: messagerie.tester, data: { telephone }, token });
    return r?.data?.data?.message || "Message envoyé.";
  } catch (e) {
    erreur(e, "Envoi du message de test impossible.");
  }
};

export interface AssistantWhatsApp {
  actif: boolean;
  ia: boolean;
  personnes_semaine: number;
  aujourdhui: { messages: number; photos: number; questions: number };
  attente: { id: number; telephone: string; nom: string | null; demande: string | null; attend_humain_depuis: string }[];
}

export const _assistant = async (token: string): Promise<AssistantWhatsApp> => {
  try {
    const r = await apiRequest<any>({ method: "GET", endpoint: messagerie.assistant, token });
    return r?.data?.data;
  } catch (e) {
    erreur(e, "L'assistant ne peut pas être chargé.");
  }
};

const modifierAssistant = async (endpoint: string, data: any, token: string): Promise<string> => {
  try {
    const r = await apiRequest<any>({ method: "PUT", endpoint, data, token });
    return r?.data?.data;
  } catch (e) {
    erreur(e, "Le réglage n'a pas été enregistré.");
  }
};
export const _reglerAssistant = (actif: boolean, token: string) => modifierAssistant(messagerie.assistant, { actif }, token);
export const _traiterDemande = (id: number, token: string) => modifierAssistant(messagerie.traiterDemande(id), {}, token);
