"use client";

import { useSyncExternalStore } from "react";

/**
 * Délai de livraison de chaque produit du panier, calculé par le devis
 * serveur (trajet depuis le lieu de collecte de sa coopérative) dans
 * CartSumary et affiché à côté du produit dans ShoppingCardList.
 */
export interface DelaiProduit {
  delai: string;
  transporteur: string | null;
  origine: string | null;
}

let delais: Record<string, DelaiProduit> = {};
const abonnes = new Set<() => void>();

export function publierDelaisPanier(nouveaux: Record<string, DelaiProduit>) {
  if (JSON.stringify(nouveaux) === JSON.stringify(delais)) return;
  delais = nouveaux;
  abonnes.forEach((f) => f());
}

export function useDelaisPanier(): Record<string, DelaiProduit> {
  return useSyncExternalStore(
    (f) => { abonnes.add(f); return () => abonnes.delete(f); },
    () => delais,
    () => delais,
  );
}
