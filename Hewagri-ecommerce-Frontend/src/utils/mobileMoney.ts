/**
 * Validation d'un numéro mobile money RDC, même règle que le backend
 * (helper.checkout.ts analyserTelephoneMobileMoney) : 0XXXXXXXXX,
 * 243XXXXXXXXX ou +243XXXXXXXXX, préfixe opérateur reconnu.
 */
export type OperateurMobileMoney = "vodacom" | "airtel" | "orange" | "africell";

export const OPERATEURS: Record<OperateurMobileMoney, { nom: string; service: string; couleur: string }> = {
  vodacom: { nom: "Vodacom", service: "M-Pesa", couleur: "bg-red-600" },
  airtel: { nom: "Airtel", service: "Airtel Money", couleur: "bg-red-500" },
  orange: { nom: "Orange", service: "Orange Money", couleur: "bg-orange-500" },
  africell: { nom: "Africell", service: "Afrimoney", couleur: "bg-purple-600" },
};

const PREFIXES: Record<string, OperateurMobileMoney> = {
  "81": "vodacom", "82": "vodacom", "83": "vodacom",
  "97": "airtel", "98": "airtel", "99": "airtel",
  "80": "orange", "84": "orange", "85": "orange", "89": "orange",
  "90": "africell", "91": "africell",
};

export interface ResultatTelephone {
  valide: boolean;
  normalise?: string;
  operateur?: OperateurMobileMoney;
  motif?: string;
}

export function analyserTelephone(brut: string | null | undefined): ResultatTelephone {
  const chiffres = String(brut ?? "").replace(/[\s\-().]/g, "").replace(/^\+/, "");
  if (!chiffres) return { valide: false, motif: "Numéro de téléphone manquant." };
  if (!/^\d+$/.test(chiffres)) return { valide: false, motif: "Le numéro ne doit contenir que des chiffres." };
  let local: string;
  if (chiffres.startsWith("243") && chiffres.length === 12) local = chiffres.slice(3);
  else if (chiffres.startsWith("0") && chiffres.length === 10) local = chiffres.slice(1);
  else if (chiffres.length === 9) local = chiffres;
  else return { valide: false, motif: "Format attendu : 0XXXXXXXXX ou +243XXXXXXXXX." };
  const operateur = PREFIXES[local.slice(0, 2)];
  if (!operateur) return { valide: false, motif: `Préfixe 0${local.slice(0, 2)} non reconnu (Vodacom, Airtel, Orange, Africell).` };
  return { valide: true, normalise: `0${local}`, operateur };
}
