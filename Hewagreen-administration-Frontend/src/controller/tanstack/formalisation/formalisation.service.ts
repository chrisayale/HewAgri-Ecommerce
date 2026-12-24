import apiRequest from "@/controller/api/config/config";
import axios from "axios";

/* Formalisation des coopératives (API /formalisation, controller.formalisation.ts). */

export type StatutDocument = "en_attente" | "valide" | "rejete";
export type StatutDemande = "soumise" | "en_cours" | "complement_demande" | "completee" | "rejetee" | "annulee";

export interface CoopResume {
  id: number; cooperative: string; sigle?: string | null; logo?: string | null; isformel?: number | null;
  forme_juridique?: string | null; phone?: string | null; email?: string | null; province?: string | null; territoire?: string | null;
}
export interface DocumentCoop {
  id: string; categorie: string; libelle: string; type?: string; fichier: string; date_ajout?: string; numero?: string | null;
  statut: StatutDocument; motif_rejet?: string | null; date_verification?: string | null; verifie_par?: number | null; verifie_par_nom?: string | null;
  source?: "cooperative" | "guichet"; demande_reference?: string | null;
}
export interface LigneDocument { document: DocumentCoop; cooperative: CoopResume }
export interface DocumentsAVerifier { rows: LigneDocument[]; compteurs: Record<StatutDocument, number>; cooperatives_concernees: number }

export interface EtapeHistorique { date: string; statut: StatutDemande; action: string; nom?: string | null; message?: string | null }
export interface Demande {
  id: number; reference: string; statut: StatutDemande; libelle_statut: string; documents_demandes: string[];
  forme_juridique_visee?: string | null; libelle_forme_visee?: string | null; message?: string | null; motif?: string | null;
  historique: EtapeHistorique[]; createdAt: string; date_prise_en_charge?: string | null; date_cloture?: string | null;
  agent?: { id: number; nom: string; service: string } | null;
  avancement: { pieces: { categorie: string; libelle: string; delivre: boolean; document?: { fichier: string; numero?: string | null } | null }[]; delivres: number; total: number; pourcentage: number };
  cooperative: CoopResume | null;
}
export interface ListeDemandes { rows: Demande[]; compteurs: Record<StatutDemande, number>; total: number }
export interface AgentGuichet {
  id: number; TblEcomUserId: number; service: string; fonction?: string | null; statut: "actif" | "suspendu"; createdAt: string;
  nom: string; phone?: string | null; email?: string | null; demandes_traitees: number; demandes_terminees: number;
}

const messageServeur = (error: unknown, defaut: string) => {
  if (axios.isAxiosError(error)) {
    const corps: any = error.response?.data;
    if (typeof corps?.data === "string" && corps.data) return corps.data;
    if (error.response?.status === 403) return "Action non autorisée pour votre compte.";
    if (!error.response) return "Le serveur n'a pas répondu. Veuillez réessayer plus tard.";
  }
  return defaut;
};

const lire = async <T,>(endpoint: string, token: string, defaut: string): Promise<T | undefined> => {
  try {
    const r = await apiRequest<{ data: T }>({ method: "GET", endpoint, token });
    if (r && (r as any).status === 401) return undefined;
    return r?.data?.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 401) return undefined;
    throw new Error(messageServeur(error, defaut));
  }
};

const ecrire = async (method: "POST" | "PUT", endpoint: string, data: any, token: string, defaut: string) => {
  try {
    const r = await apiRequest<any>({ method, endpoint, data, token });
    return r?.data?.data;
  } catch (error) {
    throw new Error(messageServeur(error, defaut));
  }
};

export const _documentsAVerifier = (statut: string, token: string) =>
  lire<DocumentsAVerifier>(`api/formalisation/documents?statut=${encodeURIComponent(statut)}`, token, "Impossible de charger les documents.");

export const _verifierDocument = (idcooperative: number, iddocument: string, decision: "valide" | "rejete", motif: string | undefined, token: string) =>
  ecrire("PUT", `api/formalisation/documents/${idcooperative}/${encodeURIComponent(iddocument)}`, { decision, motif }, token, "Vérification impossible.");

export const _demandesFormalisation = (statut: string, token: string) =>
  lire<ListeDemandes>(`api/formalisation/demandes?statut=${encodeURIComponent(statut)}`, token, "Impossible de charger les demandes.");

export const _agentsGuichet = (token: string) =>
  lire<{ rows: AgentGuichet[] }>(`api/formalisation/agents`, token, "Impossible de charger les comptes.");

export const _creerAgentGuichet = (valeurs: Record<string, string>, token: string) =>
  ecrire("POST", `api/formalisation/agents`, valeurs, token, "Création du compte impossible.");

export const _statutAgentGuichet = (id: number, statut: "actif" | "suspendu", token: string) =>
  ecrire("PUT", `api/formalisation/agents/${id}/statut`, { statut }, token, "Modification impossible.");
