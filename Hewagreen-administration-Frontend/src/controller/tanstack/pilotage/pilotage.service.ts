import apiRequest from "@/controller/api/config/config";
import { auth } from "@/controller/api/constant/apiLink";
import useAuth from "@/controller/hooks/useAuth";
import { useQuery } from "react-query";

/** Réponse de GET /api/statistiques/stat/pilotage (helper.pilotage.ts côté serveur). */
export interface MoisPilotage {
  mois: string;
  libelle: string;
  ventes_cdf: number;
  commandes: number;
  clients: number;
  cooperatives: number;
  membres: number;
  apports: number;
}
export interface ClassementPilotage { id: number; nom: string; ventes_cdf: number; commandes: number }
export interface TachePilotage { code: string; libelle: string; nombre: number; lien: string }
export interface Pilotage {
  genere_le: string;
  taux: number;
  kpis: {
    ventes_cdf: number; ventes_30j_cdf: number; ventes_30j_variation: number | null;
    commandes_payees: number; commandes_30j: number; commandes_30j_variation: number | null;
    panier_moyen_cdf: number; commandes_total: number; taux_paiement: number | null;
    clients: number; clients_30j: number; clients_acheteurs: number; utilisateurs: number;
    cooperatives_actives: number; cooperatives_total: number; cooperatives_formelles: number;
    membres: number; membres_30j: number; production_kg: number; apports: number;
    produits_catalogue: number; demandes_achat_ouvertes: number; abonnes_newsletter: number;
  };
  mensuel: MoisPilotage[];
  commandes_par_etat: { code: number; libelle: string; nombre: number }[];
  top_produits: ClassementPilotage[];
  top_cooperatives: ClassementPilotage[];
  a_traiter: TachePilotage[];
  credits: { total: number; en_attente: number; en_examen: number; valides: number; rejetes: number; montant_valide_cdf: number; soldes: number; en_defaut: number };
  transporteurs: { actifs: number; en_attente: number };
}

export const lirePilotage = async (token: string): Promise<Pilotage | undefined> => {
  // Réponse serveur { status, message, data } : les chiffres sont dans data.
  const r = await apiRequest<{ data: Pilotage }>({ method: "GET", endpoint: `${auth.getPilotage}`, token });
  return r?.data?.data;
};

/**
 * Données de pilotage partagées par le tableau de bord et les compteurs du
 * menu (même clé de cache : une seule requête). Rafraîchies toutes les 2 min.
 */
export const usePilotage = (actif = true) => {
  const { token } = useAuth();
  return useQuery(["pilotage"], () => lirePilotage(token!), {
    enabled: Boolean(token) && actif,
    staleTime: 60_000,
    refetchInterval: 120_000,
    retry: (n, e: any) => e?.response?.status !== 401 && e?.response?.status !== 403 && n < 2,
  });
};

/** Réponse de GET /api/statistiques/stat/cooperatives : indicateurs par id de coopérative. */
export interface IndicateursCooperative {
  membres: number;
  membres_30j: number;
  ventes_cdf: number;
  ventes_30j_cdf: number;
  commandes_payees: number;
  commandes_a_livrer: number;
  clients: number;
  production_kg: number;
  apports: number;
  stocks: number;
  derniere_vente: string | null;
  derniere_activite: string | null;
}

export const useIndicateursCooperatives = () => {
  const { token } = useAuth();
  return useQuery(["indicateurs-cooperatives"], async () => {
    const r = await apiRequest<{ data: Record<string, IndicateursCooperative> }>({ method: "GET", endpoint: `${auth.getIndicateursCooperatives}`, token: token! });
    return r?.data?.data || {};
  }, {
    enabled: Boolean(token),
    staleTime: 60_000,
    retry: (n, e: any) => e?.response?.status !== 401 && e?.response?.status !== 403 && n < 2,
  });
};
