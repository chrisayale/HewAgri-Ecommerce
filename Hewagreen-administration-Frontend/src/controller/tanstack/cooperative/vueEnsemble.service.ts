import axios from "axios";
import apiRequest from "@/controller/api/config/config";

/* Chiffres détaillés d'une coopérative (backend : helper.vueensemble.ts). */

export type Montants = Record<string, number>;
export interface Part { nombre: number; montant_cdf: number; pct: number | null }
export interface LigneCredit { nombre: number; montants: Montants }
export interface GroupeCredit { total: number; etats: Record<"en_attente" | "en_examen" | "valides" | "rejetes", LigneCredit>; en_cours: LigneCredit; soldes: number; defauts: number }
export interface ProduitVue { id_produit: number; produit: string; livre: Montants; valeur_cdf: number; livraisons: number; producteurs: number; derniere: string | null; stock: Montants; stock_faible: boolean; en_ligne: boolean }
export interface VueEnsembleDonnees {
  taux_change: number | null;
  ventes: {
    repartition: { total: { nombre: number; montant_cdf: number }; mobile_money: Part; cash: Part; detail: { en_ligne: Part; comptoir_mobile_money: Part; comptoir_cash: Part } };
    etats_commandes: Record<"non_payees" | "annulees" | "en_livraison" | "payees" | "livrees", number>; total_commandes: number;
    partage: { ventes: number; renseignees: number; commission_cooperative: Montants; net_producteurs: Montants };
  };
  approvisionnements: { livraisons: number; valeur_cdf: number; quantites: Montants; producteurs: number };
  produits: ProduitVue[];
  credits: { cooperative: GroupeCredit; membres: GroupeCredit };
  mensuel: { mois: string; ventes_cdf: number; approvisionnements_cdf: number }[];
}

export const _vueEnsemble = async (id: number, token: string, periode: [string, string] | null): Promise<VueEnsembleDonnees> => {
  const q = periode ? `?date_debut=${encodeURIComponent(periode[0])}&date_fin=${encodeURIComponent(periode[1])}` : "";
  try {
    const d = (await apiRequest<any>({ method: "GET", endpoint: `api/cooperatives/cooperative/${id}/vue-ensemble${q}`, token }))?.data?.data;
    if (!d?.ventes) throw new Error("Le détail de cette coopérative ne peut pas être chargé.");
    return d;
  } catch (e: any) {
    if (!axios.isAxiosError(e)) throw e;
    const m = (e.response?.data as any)?.data;
    throw new Error(typeof m === "string" ? m : "Le serveur n'a pas répondu. Vérifiez votre connexion puis réessayez.");
  }
};
