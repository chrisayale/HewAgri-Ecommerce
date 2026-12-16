"use client";
import SacBande from "@/components/emballage/SacBande";
import { Emballage } from "@/controller/tanstack/emballages/emballages.service";
import { Alert, Input, InputNumber, Segmented, Select } from "antd";
import React from "react";

export interface ValeurConditionnement {
  id_emballage: number | null;
  unite_mesure: string;
  equivalence_kg: number;
}

const kg = (n: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n)} kg`;

/**
 * Conditionnement de vente d'un produit (vente en gros) : par emballage du
 * catalogue (sac bande rouge = 170 kg…) ou à l'unité de mesure. Le prix,
 * le stock et les quantités commandées sont comptés dans cette unité.
 */
const ConditionnementVente = ({ valeur, onChange, emballages, produit, zones = [] }: {
  valeur: ValeurConditionnement;
  onChange: (v: ValeurConditionnement) => void;
  emballages: Emballage[];
  produit?: string;
  /** Zones de livraison : transport payé par sac -> coût par kg pour CE produit. */
  zones?: { id: number; ville: string; tarifs_emballage?: Record<string, number> | null }[];
}) => {
  const parEmballage = valeur.id_emballage !== null;
  const emb = emballages.find((e) => e.id === valeur.id_emballage) || null;
  const unite = emb ? emb.nom.toLowerCase() : valeur.unite_mesure || "unité";

  return (
    <div className="space-y-3 rounded-lg border bg-gray-50/60 p-4">
      <Segmented
        value={parEmballage ? "emballage" : "unite"}
        onChange={(v) => {
          if (v === "emballage") {
            const e = emballages[0];
            if (e) onChange({ id_emballage: e.id, unite_mesure: e.nom, equivalence_kg: e.capacite_kg });
          } else onChange({ id_emballage: null, unite_mesure: "kg", equivalence_kg: 1 });
        }}
        options={[
          { value: "emballage", label: "Vendu par emballage (gros)", disabled: emballages.length === 0 },
          { value: "unite", label: "Vendu à l'unité de mesure" },
        ]}
      />
      {emballages.length === 0 && (
        <div className="text-xs text-gray-500">Aucun emballage dans le catalogue : créez-en dans Paramètres › Configuration › Emballages.</div>
      )}

      {parEmballage ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <div className="mb-1 text-xs font-medium">Emballage</div>
            <Select
              style={{ width: "100%" }}
              value={valeur.id_emballage ?? undefined}
              onChange={(id) => {
                const e = emballages.find((x) => x.id === id);
                if (e) onChange({ id_emballage: e.id, unite_mesure: e.nom, equivalence_kg: e.capacite_kg });
              }}
              options={emballages.map((e) => ({
                value: e.id,
                label: (
                  <span className="inline-flex items-center gap-2">
                    <SacBande couleur={e.couleur} type={e.type} className="h-5 w-5" />
                    {e.nom} <span className="text-gray-400">· {kg(e.capacite_kg)}{e.dimensions ? ` · ${e.dimensions}` : ""}</span>
                  </span>
                ),
              }))}
            />
          </div>
          <div>
            <div className="mb-1 text-xs font-medium">Contenance pour {produit ? produit.toLowerCase() : "ce produit"} (kg par {emb?.type === "sac" ? "sac" : "emballage"})</div>
            <InputNumber
              min={0.01}
              step={0.5}
              style={{ width: "100%" }}
              addonAfter="kg"
              value={valeur.equivalence_kg}
              onChange={(v) => onChange({ ...valeur, equivalence_kg: Number(v) || 0 })}
            />
            {emb && Math.abs(emb.capacite_kg - valeur.equivalence_kg) >= 0.5 && (
              <div className="mt-1 text-[11px] text-gray-500">Capacité de référence du {emb.nom.toLowerCase()} : {kg(emb.capacite_kg)}.</div>
            )}
            <div className="mt-1 text-[11px] text-gray-500">La contenance dépend de la denrée (ex. 170 kg de pommes de terre, 200 kg de haricots dans un sac bande rouge).</div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <div className="mb-1 text-xs font-medium">Unité de vente</div>
            <Input value={valeur.unite_mesure} placeholder="kg, pièce, litre, tonne…" onChange={(e) => onChange({ ...valeur, unite_mesure: e.target.value })} />
          </div>
          <div>
            <div className="mb-1 text-xs font-medium">Équivalence en kg</div>
            <InputNumber min={0.001} style={{ width: "100%" }} addonAfter="kg" value={valeur.equivalence_kg} onChange={(v) => onChange({ ...valeur, equivalence_kg: Number(v) || 0 })} />
          </div>
        </div>
      )}

      <div className="flex items-center gap-3 rounded-md bg-white px-3 py-2 text-sm ring-1 ring-gray-200">
        {emb && <SacBande couleur={emb.couleur} type={emb.type} className="h-8 w-8" />}
        <div>
          <div className="text-[11px] uppercase text-gray-400">Ce que verra le client</div>
          <div>
            Prix fixé <strong>par {unite}</strong> · ex. 2 {unite} = <strong className="text-green-700">{kg(2 * (valeur.equivalence_kg || 0))}</strong>
          </div>
        </div>
      </div>
      {emb && valeur.equivalence_kg > 0 && (
        <div className="rounded-md bg-white px-3 py-2 text-xs ring-1 ring-gray-200">
          <div className="mb-1 text-[11px] uppercase text-gray-400">Transport par ville pour ce produit</div>
          {zones.length === 0 ? <span className="text-gray-400">Aucune zone de livraison.</span> : (
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {zones.map((z) => {
                const p = Number(z.tarifs_emballage?.[String(emb.id)]) || 0;
                return (
                  <span key={z.id}>
                    <strong>{z.ville}</strong>{" "}
                    {p > 0 ? <>{p.toLocaleString("fr-FR")} CDF/sac → <span className="text-green-700">≈ {(p / valeur.equivalence_kg).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} CDF/kg</span></> : <span className="text-amber-600">pas de tarif par sac (au kg)</span>}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}
      <Alert type="info" showIcon className="!text-xs" message="Le stock, les offres des coopératives et les commandes de ce produit sont comptés dans cette unité." />
    </div>
  );
};

export default ConditionnementVente;
