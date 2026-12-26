import axios from "axios";
import apiRequest from "@/controller/api/config/config";

/* Gestion de la météo (backend : controller.meteo.ts, partie administration). */

export type Niveau = "info" | "attention" | "danger";
export type CleSeuil = "pluie_attention" | "pluie_danger" | "vent" | "chaleur" | "froid" | "traitement_vent" | "traitement_temp";
export type Seuils = Record<CleSeuil, number>;
export interface MessageMeteo { id: number; titre: string; message: string; niveau: Niveau; provinces: string[]; debut: string; fin: string; statut: "en_ligne" | "programme" | "termine" | "arrete" }
export interface EtatMeteo {
  actif: boolean; seuils: Seuils; seuils_origine: Seuils; bornes: Record<CleSeuil, [number, number, string]>; modifie_le: string | null; provinces: string[];
  sante: { derniere_lecture: number | null; dernier_echec: number | null; motif: string | null; lieux_en_memoire: number }; messages: MessageMeteo[];
}
export interface Lieu { id: string; nom: string; detail: string }
export interface EssaiMeteo {
  lieu: Lieu; publiee_le: string | null; libelles: Record<string, string>; maintenant: { temp: number; hr: number; vent: number; pluie: number; ciel: string } | null;
  jours: { date: string; max: number; min: number; pluie: number; vent: number; ciel: string }[]; alertes: { cle: string; niveau: string; dates: string[]; titre: string; conseil: string }[];
  conseils: { cle: string; titre: string; resume: string }[]; messages: { id: number; titre: string; message: string; niveau: Niveau }[];
}

const appeler = async <T,>(method: "GET" | "POST" | "PUT", endpoint: string, token: string, data?: any): Promise<T> => {
  try {
    return (await apiRequest<any>({ method, endpoint: `api/meteo/${endpoint}`, data, token }))?.data?.data;
  } catch (error) {
    const corps: any = axios.isAxiosError(error) ? error.response?.data : null;
    throw new Error(typeof corps?.data === "string" && corps.data ? corps.data : axios.isAxiosError(error) && !error.response ? "Le serveur n'a pas répondu. Réessayez." : "L'action n'a pas abouti.");
  }
};
export const _etatMeteo = (token: string) => appeler<EtatMeteo>("GET", "admin/etat", token);
export const _lieux = async (q: string, token: string) => (await appeler<{ rows: Lieu[] }>("GET", `lieux?q=${encodeURIComponent(q)}`, token)).rows;
export const _essaiMeteo = (lieu: string, token: string) => appeler<EssaiMeteo>("GET", `admin/essai?lieu=${encodeURIComponent(lieu)}`, token);
export const _ouvrirMeteo = (actif: boolean, token: string) => appeler<string>("PUT", "admin/ouverture", token, { actif });
export const _seuilsMeteo = (s: Seuils, token: string) => appeler<string>("PUT", "admin/seuils", token, s);
export const _messageMeteo = (corps: any, token: string, id?: number) => appeler<string>(id ? "PUT" : "POST", `admin/messages${id ? `/${id}` : ""}`, token, corps);
export const _arreterMessage = (id: number, token: string) => appeler<string>("PUT", `admin/messages/${id}/arret`, token, {});
