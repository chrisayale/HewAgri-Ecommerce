import { baseUrl } from "@/constants";

/* Banques et partenaires choisis par l'administration (backend : controller.vitrine.ts). */

export interface Partenaire {
  cle: string; genre: "banque" | "partenaire"; type: string; nom: string; logo: string; presentation: string | null;
  site_web: string | null; phone: string | null; email: string | null; adresse: string | null;
}

/** Sans jeton : une session expirée ne bloque pas la consultation. */
export const chargerPartenaires = async (): Promise<Partenaire[]> => {
  const r = await fetch(`${baseUrl}/api/partenaires/en-ligne`);
  if (!r.ok) throw new Error(String(r.status));
  const corps = await r.json();
  return Array.isArray(corps?.data) ? corps.data : [];
};
