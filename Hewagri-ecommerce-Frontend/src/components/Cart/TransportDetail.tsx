"use client";

import { BoltIcon, BuildingStorefrontIcon, ClockIcon, TruckIcon } from "@heroicons/react/24/solid";
import React from "react";
import { Devis, formatDevise } from "./useDevisCommande";

const ICONES = { acheminement: TruckIcon, remise: BuildingStorefrontIcon, service: BoltIcon };

/** Délai estimé lisible : "1 à 2 jours", "Sous 24 h"… */
export function libelleDelai(d?: { min: number; max: number } | null) {
  if (!d) return null;
  if (d.max <= 1) return d.min === 0 ? "Le jour même" : "Sous 24 h";
  if (d.min === d.max) return `${d.min} jours`;
  return `${d.min} à ${d.max} jours`;
}

/** Détail ligne à ligne du coût de transport (devis serveur). */
const TransportDetail = ({ devis, compact = false }: { devis: Devis; compact?: boolean }) => {
  const { livraison, devise } = devis;
  if (!livraison.disponible || livraison.detail.length === 0) return null;
  const delai = libelleDelai(livraison.delai);
  return (
    <div className={`rounded-lg border border-primary-green/15 bg-white ${compact ? "p-2.5" : "p-3"} space-y-2`}>
      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-primary-green">
        <span className="flex items-center gap-1.5">
          <TruckIcon className="h-3.5 w-3.5" /> Transport vers {livraison.zone?.ville ?? "—"}
        </span>
        <span className="text-black/50 normal-case tracking-normal font-medium">{livraison.poids_kg} kg</span>
      </div>
      <ul className="space-y-1.5">
        {livraison.detail.map((l, i) => {
          const Icone = ICONES[l.code];
          return (
            <li key={`${l.code}-${i}`} className="flex items-start justify-between gap-2 text-[12px]">
              <span className="flex items-start gap-1.5 min-w-0">
                <Icone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-black/35" />
                <span className="min-w-0">
                  <span className="block truncate text-black/80">{l.libelle}</span>
                  <span className="block text-[10px] text-black/45 notranslate">{l.calcul}</span>
                </span>
              </span>
              <span className={`shrink-0 notranslate ${l.montant > 0 ? "text-black/80" : "text-secondary-green font-semibold"}`}>
                {l.montant > 0 ? formatDevise(l.montant, devise) : "Offert"}
              </span>
            </li>
          );
        })}
      </ul>
      {delai && (
        <div className="flex items-center gap-1.5 border-t border-dashed border-gray-200 pt-2 text-[11px] text-black/60">
          <ClockIcon className="h-3.5 w-3.5 text-black/35" /> Délai estimé : <strong className="text-black/80">{delai}</strong>
        </div>
      )}
    </div>
  );
};

export default TransportDetail;
