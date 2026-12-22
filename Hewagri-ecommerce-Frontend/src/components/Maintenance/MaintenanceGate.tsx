"use client";

import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { baseUrl } from "@/constants";
import MaintenancePage, { EtatMaintenance } from "./MaintenancePage";

const CLE_CACHE = "hewagri-maintenance";
/** Vérification toutes les 60 s en temps normal, 30 s pendant la maintenance. */
const INTERVALLE_NORMAL = 60000;
const INTERVALLE_MAINTENANCE = 30000;

/**
 * Affiche la page de maintenance à la place du site quand la maintenance est
 * activée dans l'administration (Plateforme > Maintenance du site).
 *
 * - L'état vient de GET /api/configurations/maintenance (public, sans cache).
 * - Le dernier état connu est gardé pour la session : un visiteur déjà
 *   informé ne voit pas le site réapparaître une fraction de seconde.
 * - Le site revient tout seul dès que la maintenance est désactivée.
 * - Si l'API ne répond pas, le site reste affiché (jamais bloqué par erreur).
 * - `?apercu=maintenance` montre la page sans l'activer (bouton « Aperçu »
 *   de l'administration).
 */
export default function MaintenanceGate({ children }: { children: React.ReactNode }) {
  const [etat, setEtat] = useState<EtatMaintenance | null>(null);
  const [apercu, setApercu] = useState(false);

  const charger = useCallback(async () => {
    try {
      const r = await axios.get(`${baseUrl}/api/configurations/maintenance`, {
        timeout: 8000,
        params: { _: Date.now() },
      });
      const d = r.data?.data as EtatMaintenance | undefined;
      if (!d || typeof d.active !== "boolean") return;
      setEtat(d);
      try {
        sessionStorage.setItem(CLE_CACHE, JSON.stringify(d));
      } catch {}
    } catch {
      // API injoignable : on garde l'état connu, le site reste utilisable.
    }
  }, []);

  useEffect(() => {
    try {
      const cache = sessionStorage.getItem(CLE_CACHE);
      if (cache) setEtat(JSON.parse(cache));
    } catch {}
    setApercu(new URLSearchParams(window.location.search).get("apercu") === "maintenance");
    charger();
    const surRetour = () => {
      if (document.visibilityState === "visible") charger();
    };
    document.addEventListener("visibilitychange", surRetour);
    return () => document.removeEventListener("visibilitychange", surRetour);
  }, [charger]);

  const enMaintenance = Boolean(etat?.active);
  useEffect(() => {
    const id = setInterval(charger, enMaintenance ? INTERVALLE_MAINTENANCE : INTERVALLE_NORMAL);
    return () => clearInterval(id);
  }, [charger, enMaintenance]);

  if (etat && (etat.active || apercu)) {
    return <MaintenancePage etat={etat} apercu={apercu && !etat.active} onReessayer={charger} />;
  }
  return <>{children}</>;
}
