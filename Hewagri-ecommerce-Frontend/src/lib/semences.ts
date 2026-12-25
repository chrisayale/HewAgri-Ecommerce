import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { baseUrl } from "@/constants";

/* Semences et produits phytosanitaires (backend : controller.intrants.ts). */

export type Famille = "semence" | "phyto";
export type Devise = "USD" | "CDF";
type Liste = Record<string, string>;
export interface SectionFiche { titre: string; lignes: { label: string; valeur: string }[] }
export interface Categorie { id: number; famille: Famille; nom: string; slug: string; description: string | null }
export interface References { familles: Record<Famille, string>; structures: Liste; classes_semence: Liste; classes_toxicite: Liste; unites: Record<string, [string, string]>; provinces_culture: Liste; altitudes: Liste; categories: Categorie[] }
export interface Produit {
  id: number; famille: Famille; id_categorie: number; categorie: string | null; nom: string; code: string | null; slug: string; type_variete: string | null; resume: string | null;
  images: string[]; matiere_active: string | null; classe_toxicite: string | null; en_vente: boolean;
  aires: { provinces: string[]; tout_le_pays: boolean; altitudes: string[] };
}
export interface ProduitCarte extends Produit { offres: number; vendeurs: number; a_partir_de: { prix: number; devise: Devise; conditionnement: string } | null }
export interface Vendeur { id: number; nom: string; libelle_structure: string; province: string | null; territoire: string | null; adresse: string | null; presentation: string | null; phone?: string }
export interface Offre {
  id: number; id_intrant: number; contenance: number; unite: string; conditionnement: string; prix: number; devise: Devise; stock: number; classe_semence: string | null; libelle_classe: string | null;
  taux_germination: number | null; numero_certificat: string | null; numero_lot: string; date_production: string | null; date_expiration: string | null;
}
export interface OffrePublique extends Offre { semencier: Vendeur }
export interface OffrePanier extends OffrePublique { produit: Produit }
export interface MonOffre extends Offre { produit: Produit; en_ligne: boolean; suspendue: boolean; motif_suspension: string | null; disponible: boolean }
export interface ProduitDetail extends Produit { fiche: SectionFiche[]; source: string | null; numero_homologation: string | null; homologation_expire_le: string | null; offres: OffrePublique[] }
export interface PageCatalogue { rows: ProduitCarte[]; total: number; toutes: number; page: number; pages: number; compteurs: Record<number, number> }
export type StatutCommande = "a_payer" | "payee" | "prete" | "expediee" | "livree" | "annulee";
export interface Commande {
  id: number; reference: string; statut: StatutCommande; libelle_statut: string; acheteur_nom: string; acheteur_phone: string; remise: "retrait" | "livraison"; adresse: string | null; total: number; devise: Devise;
  motif_annulation: string | null; createdAt: string; date_paiement: string | null; paiement: "en_attente" | "paye" | "echoue" | null; semencier: Vendeur | null;
  lignes: { id: number; nom: string; famille: Famille; conditionnement: string; numero_lot: string | null; qte: number; prix_unitaire: number; total: number }[];
}
export interface CommandeRecue extends Commande { taux_commission: number; commission: number; net: number; stock_insuffisant: boolean; verse_le: string | null; versement_reference: string | null; suites: StatutCommande[] }
export interface CompteSemencier { id: number; nom: string; phone: string; statut: "en_attente" | "active" | "rejetee" | "inactive"; motif_rejet: string | null; vend_semences: boolean; vend_phyto: boolean; taux_commission: number }

export class ErreurSemences extends Error {
  constructor(message: string, public code: number) { super(message); }
}
const HORS_LIGNE = "Le serveur n'a pas répondu. Vérifiez votre connexion puis réessayez.";

/** Pages publiques : sans jeton, pour qu'une session expirée ne bloque ni la consultation ni l'achat. */
const publique = async <T,>(chemin: string, corps?: any): Promise<T> => {
  let r: Response;
  try { r = await fetch(`${baseUrl}/api/intrants${chemin}`, corps ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) } : undefined); } catch { throw new ErreurSemences(HORS_LIGNE, 0); }
  const x = await r.json().catch(() => null);
  if (!r.ok) throw new ErreurSemences(typeof x?.data === "string" ? x.data : HORS_LIGNE, r.status);
  return x.data as T;
};
/** Espace semencier : le jeton de la session est ajouté par axios (authSlice). */
const privee = async <T,>(method: "GET" | "POST" | "PUT" | "DELETE", chemin: string, data?: any): Promise<T> => {
  try { return (await axios({ method, url: `${baseUrl}/api/intrants${chemin}`, data })).data?.data as T; }
  catch (e: any) {
    const d = e?.response?.data?.data;
    throw new ErreurSemences(typeof d === "string" && d ? d : HORS_LIGNE, e?.response?.status ?? 0);
  }
};
/** Avec le compte s'il y en a un ; une session expirée n'empêche pas l'envoi. */
const envoyer = async <T,>(chemin: string, corps: any, connecte: boolean): Promise<T> => {
  if (connecte) { try { return await privee<T>("POST", chemin, corps); } catch (e: any) { if (e.code !== 401) throw e; } }
  return publique<T>(chemin, corps);
};

export const chargerReferences = () => publique<References>("/references");
export const chargerCatalogue = (filtres: Record<string, string>) => publique<PageCatalogue>(`/publics?${new URLSearchParams(Object.entries(filtres).filter(([, v]) => v))}`);
export const chargerProduit = (slug: string) => publique<ProduitDetail>(`/publics/${encodeURIComponent(slug)}`);
export const verifierPanier = (ids: number[]) => publique<OffrePanier[]>(`/panier?offres=${ids.join(",")}`);
export const commander = (corps: any, connecte: boolean) => envoyer<{ reference: string }>("/commandes", corps, connecte);
export const suivreCommande = (reference: string) => publique<Commande>(`/commandes/${encodeURIComponent(reference)}`);
export const payerCommande = (reference: string, telephone: string) => publique(`/commandes/${encodeURIComponent(reference)}/payer`, { telephone });
export const demanderCompte = (corps: any, connecte: boolean) => envoyer<string>("/demande", corps, connecte);

export const chargerMonCompte = () => privee<{ compte: CompteSemencier | null; telephone: string | null }>("GET", "/moncompte");
export const chargerMonCatalogue = () => privee<Produit[]>("GET", "/mes/catalogue");
export const chargerMesOffres = () => privee<MonOffre[]>("GET", "/mes/offres");
export const enregistrerOffre = (corps: any, id?: number) => privee<Offre>(id ? "PUT" : "POST", id ? `/mes/offres/${id}` : "/mes/offres", corps);
export const supprimerOffre = (id: number) => privee<string>("DELETE", `/mes/offres/${id}`);
export const chargerMesCommandes = () => privee<CommandeRecue[]>("GET", "/mes/commandes");
export const avancerCommande = (id: number, statut: StatutCommande) => privee<CommandeRecue>("PUT", `/mes/commandes/${id}/statut`, { statut });

export const lieuVendeur = (v: Vendeur) => [v.adresse, v.territoire, v.province].filter(Boolean).join(", ");

/* ---------------------------- Panier (navigateur) ---------------------------- */

const CLE = "hewagri-panier-semences", SIGNAL = "panier-semences";
export interface LignePanier { id_offre: number; qte: number }
const lire = (): LignePanier[] => {
  try { const x = JSON.parse(localStorage.getItem(CLE) || "[]"); return Array.isArray(x) ? x.filter((l) => l?.id_offre > 0 && l?.qte > 0) : []; } catch { return []; }
};
/** Séparé du panier des récoltes : ici on commande chez un semencier, pas dans une coopérative. */
export function usePanierSemences() {
  const [lignes, setLignes] = useState<LignePanier[]>([]);
  useEffect(() => {
    const maj = () => setLignes(lire());
    maj();
    window.addEventListener(SIGNAL, maj); window.addEventListener("storage", maj);
    return () => { window.removeEventListener(SIGNAL, maj); window.removeEventListener("storage", maj); };
  }, []);
  const ecrire = useCallback((l: LignePanier[]) => { try { localStorage.setItem(CLE, JSON.stringify(l)); } catch { /* stockage refusé */ } window.dispatchEvent(new Event(SIGNAL)); }, []);
  /** Fixe la quantité d'une offre ; 0 la retire. */
  const fixer = useCallback((id_offre: number, qte: number) => { const l = lire().filter((x) => x.id_offre !== id_offre); ecrire(qte > 0 ? [...l, { id_offre, qte }] : l); }, [ecrire]);
  const retirer = useCallback((ids: number[]) => ecrire(lire().filter((x) => !ids.includes(x.id_offre))), [ecrire]);
  return { lignes, fixer, retirer };
}
