import { LigneTransportDoc, montant } from "@/lib/commandes";
import React from "react";

/** Détail du transport figé à la commande (montants en CDF). */
const TransportLignes = ({ lignes }: { lignes: LigneTransportDoc[] }) => (
  <ul className="space-y-1 rounded-lg bg-gray-50 p-2.5 text-[11px]">
    {lignes.map((l, i) => (
      <li key={`${l.code}-${i}`} className="flex justify-between gap-2">
        <span className="min-w-0 text-black/65">
          {l.libelle} <span className="text-black/40">· {l.calcul}</span>
        </span>
        <span className="shrink-0 notranslate">{l.montant_cdf > 0 ? montant(l.montant_cdf, "CDF") : "Offert"}</span>
      </li>
    ))}
  </ul>
);

export default TransportLignes;
