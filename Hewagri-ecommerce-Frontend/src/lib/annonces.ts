import axios from "axios";
import { baseUrl } from "@/constants";

/* Annonces de parcelles et de matériel agricole (backend : controller.annonces.ts). */

export type TypeAnnonce = "parcelle" | "materiel";
export type Operation = "vente" | "location";
export type StatutAnnonce = "brouillon" | "en_attente_paiement" | "publiee" | "expiree" | "suspendue" | "conclue";
export type Point = [number, number];
export interface TarifLocation { quantite: number; unite: string; prix: number; libelle?: string }

export interface AnnonceCarte {
  id: number; reference: string; type: TypeAnnonce; operation: Operation; titre: string;
  prix: number; devise: "USD" | "CDF"; negociable: boolean; tarifs_location: TarifLocation[];
  province: string | null; territoire: string | null; adresse: string;
  superficie_ha: number | null; superficie_mesuree: boolean;
  cultures: { id: string; libelle: string; reussie: boolean }[]; culture_autre: string | null;
  categorie_materiel: string | null; libelle_categorie: string | null; images: string[]; date_publication: string | null;
}
export interface AnnonceDetail extends AnnonceCarte {
  description: string | null; phone_contact: string; whatsapp: boolean; id_province: number | null; id_territoire: number | null;
  gps_polygone: Point[]; perimetre_m: number | null; gps_latitude: number | null; gps_longitude: number | null; details: Record<string, any>;
  annonceur?: { nom: string; depuis: string };
}
export interface PaiementVisibilite { id: number; reference: string; mois: number; prix: number; devise: string; statut: "en_attente" | "paye" | "echoue"; createdAt: string; debut: string | null; fin: string | null }
export interface MonAnnonce extends AnnonceDetail {
  statut: StatutAnnonce; libelle_statut: string; motif_suspension: string | null; conclue: boolean; date_expiration: string | null; vues: number;
  deja_payee: boolean; paiement_en_attente: { reference: string } | null; paiements: PaiementVisibilite[];
}
export interface TarifVisibilite { id: number; mois: number; prix: number; devise: string }
type Liste = Record<string, string>;
export interface References {
  types: Liste; operations: Liste; tris: Liste; cultures: Liste; categories_materiel: Liste; etats_materiel: Liste; acces_eau: Liste; acces_route: Liste;
  types_sol: Liste; titres_parcelle: Liste; unites_location: Record<TypeAnnonce, Record<string, [string, string]>>; max_images: number; tarifs_visibilite: TarifVisibilite[];
}
export interface PageAnnonces { rows: AnnonceCarte[]; total: number; page: number; pages: number; compteurs: { toutes: number; vente: number; location: number } }
export interface CompteAnnonceur { id: number; nom: string; phone: string; statut: "en_attente" | "active" | "rejetee" | "inactive"; motif_rejet: string | null }

export class ErreurAnnonce extends Error {
  constructor(message: string, public code: number) { super(message); }
}
const HORS_LIGNE = "Le serveur n'a pas répondu. Vérifiez votre connexion puis réessayez.";

/** Pages publiques : sans jeton, pour qu'une session expirée ne bloque pas la consultation. */
const publique = async <T,>(chemin: string, options?: RequestInit): Promise<T> => {
  let r: Response;
  try { r = await fetch(`${baseUrl}/api/annonces${chemin}`, options); } catch { throw new ErreurAnnonce(HORS_LIGNE, 0); }
  const corps = await r.json().catch(() => null);
  if (!r.ok) throw new ErreurAnnonce(typeof corps?.data === "string" ? corps.data : HORS_LIGNE, r.status);
  return corps.data as T;
};
/** Espace annonceur : le jeton de la session est ajouté par axios (authSlice). */
const privee = async <T,>(method: "GET" | "POST" | "PUT" | "DELETE", chemin: string, data?: any): Promise<T> => {
  try {
    return (await axios({ method, url: `${baseUrl}/api/annonces${chemin}`, data })).data?.data as T;
  } catch (e: any) {
    const d = e?.response?.data?.data;
    throw new ErreurAnnonce(typeof d === "string" && d ? d : HORS_LIGNE, e?.response?.status ?? 0);
  }
};

export const chargerReferences = () => publique<References>("/references");
export const chargerAnnonces = (filtres: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  Object.entries(filtres).forEach(([k, v]) => { if (v !== undefined && v !== "") p.set(k, String(v)); });
  return publique<PageAnnonces>(`/publiques?${p}`);
};
export const chargerAnnonce = (id: string) => publique<AnnonceDetail>(`/publiques/${encodeURIComponent(id)}`);
export const demanderCompteAnnonceur = async (corps: any, connecte: boolean): Promise<string> => {
  if (connecte) {
    try { return await privee<string>("POST", "/demande", corps); } catch (e: any) { if (e.code !== 401) throw e; }
  }
  return publique<string>("/demande", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
};

export const chargerMonCompte = () => privee<{ compte: CompteAnnonceur | null; telephone: string | null }>("GET", "/moncompte");
export const chargerMesAnnonces = async () => (await privee<{ rows: MonAnnonce[] }>("GET", "/mes")).rows;
export const enregistrerAnnonce = (corps: any, id?: number) => (id ? privee<MonAnnonce>("PUT", `/mes/${id}`, corps) : privee<MonAnnonce>("POST", "/mes", corps));
export const supprimerAnnonce = (id: number) => privee<string>("DELETE", `/mes/${id}`);
export const conclureAnnonce = (id: number, conclue: boolean) => privee<MonAnnonce>("PUT", `/mes/${id}/conclue`, { conclue });
export const envoyerPhoto = async (id: number, photo: Blob) => {
  const f = new FormData();
  f.append("image", photo, "photo.jpg");
  return (await privee<{ images: string[] }>("POST", `/mes/${id}/images`, f)).images;
};
export const retirerPhoto = async (id: number, chemin: string) => (await privee<{ images: string[] }>("DELETE", `/mes/${id}/images/${encodeURIComponent(chemin.split("/").pop() || "")}`)).images;
export const payerVisibilite = (id: number, id_tarif: number, telephone: string) => privee<{ reference: string }>("POST", `/mes/${id}/payer`, { id_tarif, telephone });
export const suivrePaiement = (id: number, reference: string) => privee<{ etat: "paye" | "en_attente" | "echoue"; annonce: MonAnnonce }>("GET", `/mes/${id}/paiement/${reference}`);

/* ----------------------------- Formats ----------------------------- */

export const prixFr = (n: number, devise: string) => `${Number(n).toLocaleString("fr-FR", { maximumFractionDigits: devise === "USD" ? 2 : 0 })} ${devise}`;
export const hectares = (ha: number | null) => (ha === null ? "" : `${ha.toLocaleString("fr-FR", { maximumFractionDigits: ha < 1 ? 4 : 2 })} ha`);
export const lieuDe = (a: AnnonceCarte) => [a.adresse, a.territoire, a.province].filter(Boolean).join(", ");
export const OPERATION: Record<Operation, { libelle: string; classe: string }> = {
  vente: { libelle: "À vendre", classe: "bg-amber-500 text-white" },
  location: { libelle: "À louer", classe: "bg-sky-600 text-white" },
};

/** Surface d'un contour [lat, lng] en hectares : même formule que le serveur (helper.parcellesgeo.ts), qui fait foi. */
export const surfaceHa = (pts: Point[]) => {
  if (pts.length < 3) return 0;
  const rad = (d: number) => (d * Math.PI) / 180;
  let t = 0;
  pts.forEach(([la1, ln1], i) => { const [la2, ln2] = pts[(i + 1) % pts.length]; t += rad(ln2 - ln1) * (2 + Math.sin(rad(la1)) + Math.sin(rad(la2))); });
  return Math.abs((t * 6378137 ** 2) / 2) / 10000;
};

/** Réduit une photo avant l'envoi : les photos de téléphone pèsent plusieurs Mo. Illisible ici, elle part telle quelle. */
export const reduirePhoto = async (fichier: File, cote = 1600): Promise<Blob> => {
  const url = URL.createObjectURL(fichier);
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
    const k = Math.min(1, cote / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.82));
    return b || fichier;
  } catch { return fichier; } finally { URL.revokeObjectURL(url); }
};
