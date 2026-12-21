"use client";

import { baseUrl } from "@/constants";
import axios from "axios";
import { useEffect, useRef, useState } from "react";

/** Réponse de POST /api/marketplace/command/devis (Services.devisCommande). */
export interface LigneDevis {
  id_produit: number;
  produit: string;
  image?: string;
  cooperative: string;
  unite: string;
  qte: number;
  qte_disponible: number;
  qte_min: number;
  prix_unitaire_cdf: number;
  prix_affiche_cdf: number | null;
  prix_modifie: boolean;
  total_cdf: number;
  total: number;
  /** Lieu de collecte de la coopérative et trajet qui achemine le produit. */
  origine?: string | null;
  delai_libelle?: string;
  mode_transport?: ModeTrajet;
  transporteur?: string | null;
}

export type ModeTrajet = "transporteur" | "kivugreen" | "sur_place";

export interface OptionTransporteur {
  id_transporteur: number;
  transporteur: string;
  phone: string | null;
  prix_cdf: number;
  prix: number;
  calcul: string;
  delai_jours: number;
  delai_libelle: string;
}

/** Un trajet par lieu de collecte : Beni → Goma, Butembo → Goma… */
export interface TrajetDevis {
  cle: string;
  origine: string | null;
  destination: string;
  cooperatives: string[];
  produits: string[];
  ids_lignes: number[];
  poids_kg: number;
  mode: ModeTrajet;
  motif: string | null;
  options: OptionTransporteur[];
  choisi: OptionTransporteur | null;
  montant_cdf: number;
  montant: number;
  delai_libelle: string;
}

export interface RejetDevis {
  id_produit: number | string;
  produit: string | null;
  cooperative?: string;
  unite?: string;
  qte: number;
  qte_disponible?: number;
  qte_min?: number;
  motif: string;
}

export interface LigneTransport {
  code: "acheminement" | "remise" | "service";
  libelle: string;
  calcul: string;
  montant_cdf: number;
  montant: number;
}

export interface ZoneResume {
  id: number;
  ville: string;
  province?: string | null;
  est_entrepot?: boolean;
  nom_entrepot?: string | null;
  adresse_entrepot?: string | null;
  telephone?: string | null;
}

export interface AlerteDevis {
  niveau: "erreur" | "attention";
  code: string;
  message: string;
}

export interface Devis {
  devise: "CDF" | "USD";
  taux_change: number;
  lignes: (LigneDevis & { poids_kg: number })[];
  rejets: RejetDevis[];
  livraison: {
    methode: { id: number; type: string; description: string; lieux: string[] } | null;
    zone: ZoneResume | null;
    modalite: "entrepot" | "proximite" | "domicile";
    poids_kg: number;
    detail: LigneTransport[];
    delai: { min: number; max: number } | null;
    trajets?: TrajetDevis[];
    services?: { id: number; type: string }[];
    disponible: boolean;
    motif_indisponible: string | null;
    frais_cdf: number;
    frais: number;
    adresse_requise: boolean;
  };
  sous_total_cdf: number;
  sous_total: number;
  total_cdf: number;
  total: number;
  alertes: AlerteDevis[];
  peut_payer: boolean;
}

export interface RequeteDevis {
  items: { id_produit: string | number; qte: number; prix_affiche?: number }[];
  type_livraison?: number;
  /** Services facultatifs cochés (chargement, déchargement…). */
  services?: number[];
  /** { [clé du lieu de départ]: id du transporteur choisi } */
  choix_transporteurs?: Record<string, number>;
  id_zone?: number;
  mode_livraison: string;
  currency_payement: string;
  shipped_to?: string;
  payament_phone?: string;
}

/**
 * Devis serveur recalculé (avec un court délai) à chaque changement du
 * panier, de la livraison, de la devise ou du numéro : ce qui est affiché
 * est exactement ce que le backend débitera.
 */
export function useDevisCommande(requete: RequeteDevis | null, delaiMs = 350) {
  const [devis, setDevis] = useState<Devis | null>(null);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const cle = requete ? JSON.stringify(requete) : "";
  const dernier = useRef(0);

  const charger = async (corps: RequeteDevis) => {
    const id = ++dernier.current;
    setChargement(true);
    try {
      const { data } = await axios.post(`${baseUrl}/api/marketplace/command/devis`, corps, {
        headers: { "Content-Type": "application/json" },
      });
      if (id === dernier.current) {
        setDevis(data?.data ?? null);
        setErreur(null);
      }
    } catch (e: any) {
      if (id === dernier.current) {
        const d = e?.response?.data;
        setErreur(
          typeof d?.data === "string" ? d.data
            : e?.response ? "Le calcul du devis a échoué." : "Serveur injoignable : impossible de vérifier le panier."
        );
      }
    } finally {
      if (id === dernier.current) setChargement(false);
    }
  };

  useEffect(() => {
    if (!requete || requete.items.length === 0) {
      dernier.current++;
      setDevis(null);
      setChargement(false);
      return;
    }
    const t = setTimeout(() => charger(requete), delaiMs);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);

  return { devis, chargement, erreur, recharger: () => requete && charger(requete) };
}

/** Montant déjà exprimé dans la devise du devis (aucune conversion). */
export function formatDevise(montant: number, devise: string) {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: devise,
    minimumFractionDigits: devise === "USD" ? 2 : 0,
    maximumFractionDigits: devise === "USD" ? 3 : 0,
  }).format(Number(montant) || 0);
}

/** Montant CDF converti dans la devise du devis, au taux du serveur. */
export function cdfVersDevise(montantCdf: number, devis: Pick<Devis, "devise" | "taux_change">) {
  return devis.devise === "USD" ? montantCdf / (devis.taux_change || 1) : montantCdf;
}
