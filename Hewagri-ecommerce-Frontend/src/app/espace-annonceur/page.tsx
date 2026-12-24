"use client";

import EspaceAnnonceur from "@/components/Annonces/EspaceAnnonceur";

/**
 * Espace annonceur : demande de compte, connexion par numéro + code PIN,
 * annonces de parcelles et de matériel, paiement mobile de la visibilité
 * (voir backend controller.annonces.ts).
 */
export default function Page() {
  return <EspaceAnnonceur />;
}
