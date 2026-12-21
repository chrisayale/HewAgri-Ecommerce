import axios from "axios";
import { baseUrl } from "@/constants";

/** Article publié du blog (voir backend controller.blog.ts). */
export interface ArticleBlog {
  id: number;
  titre: string;
  slug: string;
  categorie: string;
  categorie_libelle: string;
  resume: string;
  contenu?: string;
  image?: string | null;
  auteur?: string | null;
  publie_le: string;
  temps_lecture?: number;
  suggestions?: ArticleBlog[];
}

export interface PageArticles {
  categories: Record<string, string>;
  rows: ArticleBlog[];
  count: number;
  page: number;
  pages: number;
}

const message = (e: any, defaut: string) => {
  const d = e?.response?.data;
  return (typeof d?.data === "string" && d.data) || defaut;
};

export const chargerArticles = async (p: { categorie?: string; q?: string; page?: number }): Promise<PageArticles> => {
  try {
    const r = await axios.get(`${baseUrl}/api/blog`, { params: { ...p, taille: 9 } });
    return r.data?.data;
  } catch (e) {
    throw new Error(message(e, "Impossible de charger les articles. Vérifiez votre connexion puis réessayez."));
  }
};

/** null si l'article n'existe pas ou n'est plus publié. */
export const chargerArticle = async (slug: string): Promise<ArticleBlog | null> => {
  try {
    const r = await axios.get(`${baseUrl}/api/blog/article/${encodeURIComponent(slug)}`);
    return r.data?.data ?? null;
  } catch (e: any) {
    if (e?.response?.status === 404) return null;
    throw new Error(message(e, "Impossible de charger l'article. Vérifiez votre connexion puis réessayez."));
  }
};

export const dateArticle = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "";
