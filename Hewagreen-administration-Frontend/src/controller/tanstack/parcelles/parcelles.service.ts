import apiRequest from "@/controller/api/config/config";
import { parcelles } from "@/controller/api/constant/apiLink";
import axios from "axios";

/** Produit récolté sur une parcelle et livré, cumulé par saison (helper.productionparcelles.ts). */
export interface ProductionParcelle {
  id_produit: number; produit: string; unite: string | null; campagne: string | null; annee: number | null;
  qte: number; livraisons: number; estimee: boolean; derniere: string | null;
}

/** Parcelle d'origine d'une livraison (GET /stocks/.../historiques). */
export interface OrigineLivraison { id_parcelle: number; code_parcelle: string | null; qte: number; repartition: "saisie" | "estimee" | string }

/** Parcelle telle que renvoyée par controller.parcelles.ts (serialiser). */
export interface Parcelle {
  id: number;
  code_parcelle: string;
  superficie_ha: number | null;
  superficie_declaree_ha: number | null;
  mode_mesure: "polygone" | "declaratif" | string;
  gps_polygone: [number, number][] | null;
  perimetre_m: number | null;
  gps_nb_points: number | null;
  gps_precision_moy: number | null;
  mesure_fiable: boolean | null;
  gps_latitude: number | null;
  gps_longitude: number | null;
  gps_captured_at: string | null;
  adresse?: string | null;
  culture?: string | null;
  culture_libre?: string | null;
  type_agriculture?: string | null;
  tenure_fonciere?: string | null;
  campagne?: string | null;
  annee?: number | null;
  statut?: string | null;
  rendement_observe?: number | string | null;
  unite_rendement?: string | null;
  observations?: string | null;
  productions?: ProductionParcelle[];
  id_user: number;
  id_cooperative?: number | null;
  createdAt?: string;
  user?: { id: number; nom?: string; postnom?: string; prenom?: string; phone?: string; sexe?: string; avatar?: string } | null;
  cooperative?: { id: number; cooperative?: string; sigle?: string } | null;
  province?: { id: number; province: string } | null;
  territoire?: { id: number; territoire: string } | null;
  village?: { id: number; village: string } | null;
}

export interface ResumeParcelles {
  parcelles: number;
  agriculteurs: number;
  cooperatives: number;
  surface_ha: number;
  mesurees: number;
  surface_mesuree_ha: number;
  peu_fiables: number;
  par_culture: { culture: string; parcelles: number; ha: number }[];
}

export interface ListeParcelles { count: number; resume: ResumeParcelles; rows: Parcelle[] }

export interface FiltresParcelles { id_cooperative?: number; mode_mesure?: string; culture?: string; statut?: string; q?: string }

export const VIDE: ResumeParcelles = { parcelles: 0, agriculteurs: 0, cooperatives: 0, surface_ha: 0, mesurees: 0, surface_mesuree_ha: 0, peu_fiables: 0, par_culture: [] };

function erreur(error: any, fallback: string): never {
  if (axios.isAxiosError(error) && error.response?.data) {
    const d = error.response.data as any;
    throw new Error((typeof d.data === "string" && d.data) || d.message || fallback);
  }
  throw new Error(fallback);
}

export const _parcelles = async (token: string, filtres: FiltresParcelles = {}): Promise<ListeParcelles> => {
  const qs = new URLSearchParams();
  Object.entries(filtres).forEach(([k, v]) => { if (v !== undefined && v !== null && String(v).trim() !== "") qs.append(k, String(v)); });
  try {
    const r = await apiRequest<{ data: ListeParcelles }>({ method: "GET", endpoint: `${parcelles.lister}${qs.toString() ? `?${qs}` : ""}`, token });
    return r?.data?.data ?? { count: 0, resume: VIDE, rows: [] };
  } catch (e) { erreur(e, "Les parcelles n'ont pas pu être chargées."); }
};

export const _parcellesAgriculteur = async (token: string, idUser: number): Promise<ListeParcelles> => {
  try {
    const r = await apiRequest<{ data: ListeParcelles }>({ method: "GET", endpoint: parcelles.parAgriculteur(idUser), token });
    return r?.data?.data ?? { count: 0, resume: VIDE, rows: [] };
  } catch (e) { erreur(e, "Les parcelles de cet agriculteur n'ont pas pu être chargées."); }
};

/* ------------------------------ Libellés ------------------------------ */

const CULTURES: Record<string, string> = { mais: "Maïs", haricot: "Haricot", manioc: "Manioc", patate: "Pomme de terre", riz: "Riz", cafe: "Café", cacao: "Cacao", banane: "Banane", soja: "Soja", autre: "Autre" };
export const libelleCulture = (p: Pick<Parcelle, "culture" | "culture_libre"> | string | null | undefined) => {
  if (!p) return "Non précisée";
  if (typeof p === "string") return CULTURES[p] || p.charAt(0).toUpperCase() + p.slice(1);
  if (p.culture === "autre" && p.culture_libre) return p.culture_libre;
  return p.culture ? CULTURES[p.culture] || p.culture : "Non précisée";
};
export const LIBELLES_STATUT: Record<string, string> = { active: "Active", en_jachere: "En jachère", abandonnee: "Abandonnée", vendue: "Vendue" };
export const LIBELLES_TENURE: Record<string, string> = { proprietaire: "Propriétaire", locataire: "Locataire", metayage: "Métayage", concession: "Concession", domaine_public: "Domaine public", autre: "Autre" };
export const LIBELLES_AGRICULTURE: Record<string, string> = { pluviale: "Pluviale", irrigation: "Irriguée", adaptee_climat: "Adaptée au climat", moderne_serre: "Sous serre" };
export const nomAgriculteur = (p: Parcelle) => [p.user?.nom, p.user?.postnom, p.user?.prenom].filter(Boolean).join(" ") || `Membre n° ${p.id_user}`;
export const formatHa = (ha?: number | null) => {
  if (ha === null || ha === undefined) return "—";
  if (ha > 0 && ha < 0.1) return `${Math.round(ha * 10000).toLocaleString("fr-FR")} m²`;
  return `${ha.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: ha < 10 ? 3 : 2 })} ha`;
};
const qteFr = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
export const libelleProduction = (x: ProductionParcelle) => `${x.estimee ? "≈ " : ""}${qteFr(x.qte)}${x.unite ? ` ${x.unite}` : ""}`;
export const libelleOrigine = (o: OrigineLivraison, unite?: string) => `${o.code_parcelle || "Parcelle supprimée"} : ${o.repartition === "estimee" ? "≈ " : ""}${qteFr(o.qte)}${unite ? ` ${unite}` : ""}`;
export const formatM = (m?: number | null) => (m == null ? "—" : m >= 1000 ? `${(m / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} km` : `${Math.round(m).toLocaleString("fr-FR")} m`);
