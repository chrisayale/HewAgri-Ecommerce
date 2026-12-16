import { baseUrl } from "@/constants";
import axios from "axios";

export interface StatutCommande {
  code: "en_attente_paiement" | "payee" | "en_livraison" | "livree" | "annulee";
  libelle: string;
  etape: number;
}

export interface LigneTransportDoc {
  code: "acheminement" | "remise" | "service";
  libelle: string;
  calcul: string;
  montant_cdf: number;
}

export interface DocumentCommande {
  transaction: string;
  numero_facture: string;
  numero_bon: string;
  date: string;
  devise: string;
  statut: StatutCommande;
  client: { nom: string; telephone: string | null; email: string | null; type: "compte" | "invite" };
  paiement: { code: string; libelle: string; moyen: string; telephone: string | null; montant: number | null; reference_operateur: string | null; date: string | null };
  lignes: {
    numero: number;
    produit: string;
    image: string | null;
    unite: string;
    qte: number;
    poids_kg: number;
    poids_unitaire_kg?: number;
    emballage?: { nom: string; repere: string | null; couleur: string | null; capacite_kg: number | null; dimensions: string | null } | null;
    prix_unitaire: number;
    prix_total: number;
    currency: string;
    cooperative: string;
    origine: string;
    lots: number;
    dates_production: string[];
    saisons: string[];
  }[];
  livraison: {
    statut: string;
    modalite: string;
    modalite_libelle: string;
    service: string | null;
    zone: { ville: string; province?: string | null; nom_entrepot?: string | null; adresse_entrepot?: string | null; telephone?: string | null } | null;
    adresse: string | null;
    poids_kg: number;
    detail_frais: LigneTransportDoc[];
    delai: { min: number; max: number } | null;
    date_remise: string | null;
    date_ouverture: string | null;
  } | null;
  totaux: { sous_total: number; frais_livraison: number; total: number; nombre_articles: number; poids_total_kg: number };
}

export interface AchatResume {
  transaction: string;
  date: string;
  devise: string;
  statut: StatutCommande;
  articles: { produit: string; image: string | null; qte: number; unite: string; prix_total: number; cooperative: string }[];
  livraison: { statut: string; modalite: string; modalite_libelle: string; ville: string | null; service: string | null; adresse: string | null; delai: { min: number; max: number } | null } | null;
  sous_total: number;
  frais_livraison: number;
  total: number;
}

const enTetes = () => {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  return token ? { "x-ecommerce-kgreen-api": `Bearer ${token}` } : {};
};

export async function chargerDocument(transaction: string): Promise<DocumentCommande> {
  const { data } = await axios.get(`${baseUrl}/api/commandes/document/${encodeURIComponent(transaction)}`, { headers: enTetes() });
  return data.data;
}

export async function chargerMesAchats(): Promise<AchatResume[]> {
  const { data } = await axios.get(`${baseUrl}/api/commandes/mesachats`, { headers: enTetes() });
  return data?.data?.rows ?? [];
}

export const montant = (n: number | null | undefined, devise: string) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: devise || "CDF",
    minimumFractionDigits: devise === "USD" ? 2 : 0,
    maximumFractionDigits: devise === "USD" ? 2 : 0,
  }).format(Number(n) || 0);

export const dateLongue = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" }) : "—";

export const dateHeure = (d?: string | null) =>
  d ? new Date(d).toLocaleString("fr-FR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

export const COULEURS_STATUT: Record<string, string> = {
  en_attente_paiement: "bg-amber-50 text-amber-800 ring-amber-200",
  payee: "bg-blue-50 text-blue-700 ring-blue-200",
  en_livraison: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  livree: "bg-green-50 text-green-700 ring-green-200",
  annulee: "bg-red-50 text-red-700 ring-red-200",
};

export const LIBELLE_STATUT_LIVRAISON: Record<string, string> = {
  en_attente: "En préparation",
  remise: "Remis au client",
  ouverture_confirmee: "Réception confirmée",
};
