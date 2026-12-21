import axios from "axios";
import { baseUrl } from "@/constants";

/** Listes du formulaire (GET /api/demandesachat/references). */
export interface References {
  produits: { id: number; produit: string; image: string | null; unite: string | null }[];
  zones: { id: number; ville: string; province: string | null; est_entrepot: boolean; nom_entrepot: string | null }[];
  unites: Record<string, string>;
  conditions_livraison: Record<string, string>;
  conditions_paiement: Record<string, string>;
  modes_paiement: Record<string, string>;
  devises: string[];
  validite_max_jours: number;
}

export const api = (chemin: string) => `${baseUrl}/api/demandesachat${chemin}`;

/** Message lisible d'une erreur axios (Responder : { status, message, data }). */
export const messageErreur = (e: any, defaut: string) => {
  const d = e?.response?.data;
  if (typeof d?.data === "string" && d.data) return d.data;
  if (!e?.response) return "Connexion impossible. Vérifiez votre connexion internet.";
  return d?.message && d.message !== "Not Acceptable" ? d.message : defaut;
};

export const nombre = (n: number | string, dec = 2) => Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: dec });
export const argent = (n: number | string, devise: string) => `${nombre(n)} ${devise}`;

const PLURIELS: Record<string, string> = { tonne: "tonnes", sac: "sacs", caisse: "caisses", "pièce": "pièces", litre: "litres", "régime": "régimes" };
export const quantite = (q: number | string, libelleUnite: string) => `${nombre(q)} ${Number(q) > 1 ? PLURIELS[libelleUnite] || libelleUnite : libelleUnite}`;

export const dateLongue = (d: string | Date) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** « Encore 3 jours », « Dernières 5 h », « Expirée ». */
export const tempsRestant = (limite: string | Date) => {
  const ms = new Date(limite).getTime() - Date.now();
  if (ms <= 0) return "Expirée";
  const h = Math.floor(ms / 3600000);
  if (h < 24) return `Plus que ${Math.max(1, h)} h`;
  const j = Math.ceil(ms / 86400000);
  return `Encore ${j} jour${j > 1 ? "s" : ""}`;
};

/** AAAA-MM-JJ dans N jours (heure de l'Est de la RDC). */
export const jourDans = (n: number) => new Date(Date.now() + n * 86400000 + 2 * 3600000).toISOString().slice(0, 10);

export const STATUTS: Record<string, { label: string; classe: string }> = {
  ouverte: { label: "Ouverte aux offres", classe: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  attribuee: { label: "Offre retenue", classe: "bg-blue-50 text-blue-700 ring-blue-200" },
  expiree: { label: "Date limite passée", classe: "bg-amber-50 text-amber-800 ring-amber-200" },
  annulee: { label: "Annulée", classe: "bg-slate-100 text-slate-600 ring-slate-200" },
};

export const chargerReferences = async (): Promise<References> => (await axios.get(api("/references"))).data.data;
