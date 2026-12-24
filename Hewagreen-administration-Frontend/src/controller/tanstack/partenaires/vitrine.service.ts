import apiRequest from "@/controller/api/config/config";
import axios from "axios";

/* Partenaires affichés sur l'e-commerce (API /partenaires/vitrine, backend controller.vitrine.ts). */

export interface FicheVitrine {
  cle: string; genre: "banque" | "partenaire"; id: number; nom: string; type: string; statut: "en_attente" | "active" | "rejetee" | "inactive"; description: string | null;
  en_ligne: boolean; visible: boolean; blocage: string | null; logo: string | null; nom_affiche: string | null; presentation: string | null;
  site_web: string | null; phone_public: string | null; email_public: string | null; adresse: string | null; position: number | null;
}

const appeler = async <T,>(method: "GET" | "PUT", chemin: string, token: string, data?: any): Promise<T> => {
  try {
    return (await apiRequest<{ data: T }>({ method, endpoint: `api/partenaires/vitrine${chemin}`, data, token })).data.data;
  } catch (error) {
    const corps: any = axios.isAxiosError(error) ? error.response?.data : null;
    throw new Error(typeof corps?.data === "string" && corps.data ? corps.data : "Le serveur n'a pas répondu. Réessayez dans un instant.");
  }
};

export const _vitrine = (token: string) => appeler<FicheVitrine[]>("GET", "", token);
export const _enregistrerVitrine = (f: FicheVitrine, corps: FormData, token: string) => appeler<FicheVitrine>("PUT", `/${f.genre}/${f.id}`, token, corps);
export const _changerVisibilite = (f: FicheVitrine, en_ligne: boolean, token: string) => appeler<FicheVitrine>("PUT", `/${f.genre}/${f.id}/visibilite`, token, { en_ligne });
