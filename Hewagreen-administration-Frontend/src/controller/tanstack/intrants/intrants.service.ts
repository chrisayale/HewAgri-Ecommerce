import apiRequest from "@/controller/api/config/config";
import axios from "axios";

/* Semences et produits phytosanitaires (API /intrants, backend controller.intrants.ts). */

export type Famille = "semence" | "phyto";
export type Devise = "USD" | "CDF";
type Liste = Record<string, string>;
export interface SectionFiche { titre: string; lignes: { label: string; valeur: string }[] }
export interface Categorie { id: number; famille: Famille; nom: string; slug: string; description: string | null; ordre: number; actif: boolean; produits: number }
export interface Produit {
  id: number; famille: Famille; id_categorie: number; categorie: string | null; nom: string; code: string | null; slug: string; type_variete: string | null; resume: string | null;
  images: string[]; matiere_active: string | null; classe_toxicite: string | null; en_vente: boolean; blocage: string | null; offres: number;
  aires: { provinces: string[]; tout_le_pays: boolean; altitudes: string[] };
}
export interface ProduitDetail extends Produit { fiche: SectionFiche[]; source: string | null; numero_homologation: string | null; homologation_expire_le: string | null }
export interface Semencier {
  id: number; nom: string; libelle_structure: string; contact_nom: string | null; phone: string; email: string | null; province: string | null; adresse: string | null; presentation: string | null; numero_agrement: string | null;
  vend_semences: boolean; vend_phyto: boolean; taux_commission: number; statut: "en_attente" | "active" | "rejetee" | "inactive"; motif_rejet: string | null; createdAt: string; offres: number;
}
export interface Offre {
  id: number; conditionnement: string; prix: number; devise: Devise; stock: number; libelle_classe: string | null; numero_certificat: string | null; numero_lot: string; date_expiration: string | null;
  en_ligne: boolean; suspendue: boolean; motif_suspension: string | null; disponible: boolean; produit: Produit; semencier: { id: number; nom: string; statut: string };
}
export type StatutCommande = "a_payer" | "payee" | "prete" | "expediee" | "livree" | "annulee";
export interface Commande {
  id: number; reference: string; statut: StatutCommande; libelle_statut: string; acheteur_nom: string; acheteur_phone: string; remise: "retrait" | "livraison"; adresse: string | null; total: number; devise: Devise;
  taux_commission: number; commission: number; net: number; stock_insuffisant: boolean; motif_annulation: string | null; createdAt: string; date_paiement: string | null; verse_le: string | null; versement_reference: string | null; a_rembourser: number;
  lignes: { id: number; nom: string; conditionnement: string; numero_lot: string | null; qte: number; total: number }[]; semencier: { nom: string; phone: string } | null;
}
export interface References { familles: Record<Famille, string>; classes_toxicite: Liste; modeles_fiche: Record<Famille, [string, string[]][]>; lignes_phyto_obligatoires: string[]; max_images: number; provinces_culture: Liste; altitudes: Liste }

const messageServeur = (error: unknown, defaut: string) => {
  if (axios.isAxiosError(error)) {
    const corps: any = error.response?.data;
    if (typeof corps?.data === "string" && corps.data) return corps.data;
    if (!error.response) return "Le serveur n'a pas répondu. Veuillez réessayer plus tard.";
  }
  return defaut;
};
const appel = async <T,>(method: "GET" | "POST" | "PUT" | "DELETE", chemin: string, token: string, data?: any): Promise<T> => {
  try { return (await apiRequest<any>({ method, endpoint: `api/intrants/${chemin}`, data, token }))?.data?.data as T; }
  catch (error) { throw new Error(messageServeur(error, method === "GET" ? "Les données ne peuvent pas être chargées." : "L'action n'a pas abouti.")); }
};

export const _references = (t: string) => appel<References>("GET", "references", t);
export const _categories = (t: string) => appel<Categorie[]>("GET", "admin/categories", t);
export const _enregistrerCategorie = (c: any, t: string) => appel<Categorie>(c.id ? "PUT" : "POST", `admin/categories${c.id ? `/${c.id}` : ""}`, t, c);
export const _supprimerCategorie = (id: number, t: string) => appel<string>("DELETE", `admin/categories/${id}`, t);
export const _produits = (t: string) => appel<Produit[]>("GET", "admin/produits", t);
export const _produit = (id: number, t: string) => appel<ProduitDetail>("GET", `admin/produits/${id}`, t);
export const _enregistrerProduit = (p: any, t: string) => appel<ProduitDetail>(p.id ? "PUT" : "POST", `admin/produits${p.id ? `/${p.id}` : ""}`, t, p);
export const _basculerVente = (ids: number[], en_vente: boolean, t: string) => appel<string>("PUT", "admin/produits/vente", t, { ids, en_vente });
export const _supprimerProduit = (id: number, t: string) => appel<string>("DELETE", `admin/produits/${id}`, t);
export const _ajouterImage = (id: number, f: File, t: string) => { const d = new FormData(); d.append("image", f); return appel<{ images: string[] }>("POST", `admin/produits/${id}/images`, t, d); };
export const _retirerImage = (id: number, chemin: string, t: string) => appel<{ images: string[] }>("DELETE", `admin/produits/${id}/images/${encodeURIComponent(chemin.split("/").pop() || "")}`, t);
export const _semenciers = (t: string) => appel<Semencier[]>("GET", "admin/semenciers", t);
export const _validerSemencier = (id: number, t: string) => appel<string>("PUT", `admin/semenciers/${id}/valider`, t, {});
export const _rejeterSemencier = (id: number, motif: string, t: string) => appel<string>("PUT", `admin/semenciers/${id}/rejeter`, t, { motif });
export const _reglerSemencier = (id: number, r: Partial<Pick<Semencier, "vend_semences" | "vend_phyto" | "taux_commission">> & { actif?: boolean }, t: string) => appel<string>("PUT", `admin/semenciers/${id}`, t, r);
export const _offres = (t: string) => appel<Offre[]>("GET", "admin/offres", t);
export const _modererOffre = (id: number, suspendre: boolean, motif: string, t: string) => appel<string>("PUT", `admin/offres/${id}/moderation`, t, { suspendre, motif });
export const _commandes = (t: string) => appel<Commande[]>("GET", "admin/commandes", t);
export const _annulerCommande = (id: number, motif: string, t: string) => appel<string>("PUT", `admin/commandes/${id}/annuler`, t, { motif });
export const _noterVersement = (id: number, reference: string, t: string) => appel<string>("PUT", `admin/commandes/${id}/versement`, t, { reference });
