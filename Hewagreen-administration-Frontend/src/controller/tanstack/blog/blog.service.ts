import apiRequest from "@/controller/api/config/config";
import { blog } from "@/controller/api/constant/apiLink";
import axios from "axios";

export interface ArticleBlog {
  id: number;
  titre: string;
  slug: string;
  categorie: string;
  categorie_libelle?: string;
  resume: string;
  contenu: string;
  image?: string | null;
  auteur?: string | null;
  statut: "brouillon" | "publie";
  publie_le?: string | null;
  temps_lecture?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ArticlesBlogAdmin {
  categories: Record<string, string>;
  rows: ArticleBlog[];
}

function erreur(error: any, fallback: string): never {
  if (axios.isAxiosError(error) && error.response?.data) {
    const d = error.response.data as any;
    throw new Error((typeof d.data === "string" && d.data) || d.message || fallback);
  }
  throw new Error(fallback);
}

export const _articlesAdmin = async (token: string): Promise<ArticlesBlogAdmin> => {
  try {
    const r = await apiRequest<any>({ method: "GET", endpoint: blog.lister, token });
    return r?.data?.data ?? { categories: {}, rows: [] };
  } catch (e) {
    erreur(e, "Erreur lors du chargement des articles.");
  }
};

/** multipart : l'image de couverture est facultative. */
export const _enregistrerArticle = async (data: FormData, token: string, id?: number) => {
  try {
    const r = await apiRequest<any>({ method: id ? "PUT" : "POST", endpoint: id ? blog.modifier(id) : blog.ajouter, data, token });
    return r?.data;
  } catch (e) {
    erreur(e, "Erreur lors de l'enregistrement de l'article.");
  }
};

export const _supprimerArticle = async (id: number, token: string) => {
  try {
    const r = await apiRequest<any>({ method: "DELETE", endpoint: blog.supprimer(id), token });
    return r?.data;
  } catch (e) {
    erreur(e, "Erreur lors de la suppression de l'article.");
  }
};
