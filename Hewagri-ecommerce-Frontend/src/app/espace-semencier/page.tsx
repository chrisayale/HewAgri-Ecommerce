"use client";

import EspaceSemencier from "@/components/Semences/EspaceSemencier";

/**
 * Espace semencier : demande de compte, connexion par numéro + code PIN,
 * offres (prix, lot, stock) et commandes reçues (backend : controller.intrants.ts).
 */
export default function Page() {
  return <EspaceSemencier />;
}
