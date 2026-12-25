/**
 * Espace auquel appartient la session connectée. Une seule session est
 * partagée par tout le site : sans ce contrôle, un compte banque ou une
 * coopérative connectée par PIN s'affichait comme « agriculteur ».
 *
 * - banque : connexion de l'espace banque (l'utilisateur porte id_bank, rôle 6) ;
 * - cooperative : connexion PIN de la coopérative (uuid « coop-pin-… ») ;
 * - transporteur : rôle 8 seul ;
 * - annonceur : rôle 10 seul ;
 * - semencier : rôle 11 seul ;
 * - agriculteur : les autres comptes (membres, rôle 5 ; un responsable de
 *   coopérative peut aussi être membre d'une coopérative).
 */
export type EspaceCompte = "agriculteur" | "banque" | "cooperative" | "transporteur" | "annonceur" | "semencier";

export function espaceDuCompte(user: any): EspaceCompte {
  if (!user) return "agriculteur";
  const roles: number[] = Array.isArray(user.__tbl_ecom_roles) ? user.__tbl_ecom_roles.map((r: any) => Number(r?.id ?? r)) : [];
  if (user.id_bank != null || (roles.includes(6) && !roles.includes(5))) return "banque";
  if (String(user.uuid || "").startsWith("coop-pin-")) return "cooperative";
  if (roles.length && roles.every((r) => r === 8)) return "transporteur";
  if (roles.length && roles.every((r) => r === 10)) return "annonceur";
  if (roles.length && roles.every((r) => r === 11)) return "semencier";
  return "agriculteur";
}

export const ESPACES: Record<EspaceCompte, { libelle: string; lien: string }> = {
  agriculteur: { libelle: "l’espace agriculteur", lien: "/espace-agriculteur" },
  banque: { libelle: "l’espace banque", lien: "/espace-banque" },
  cooperative: { libelle: "l’espace coopérative", lien: "/cooperative" },
  transporteur: { libelle: "l’espace transporteur", lien: "/espace-transporteur" },
  annonceur: { libelle: "l’espace annonceur", lien: "/espace-annonceur" },
  semencier: { libelle: "l’espace semencier", lien: "/espace-semencier" },
};
