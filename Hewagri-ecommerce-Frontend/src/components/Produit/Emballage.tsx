"use client";

import { baseUrl } from "@/constants";
import axios from "axios";
import React, { useEffect, useState } from "react";

/** Emballage de vente en gros (catalogue admin), voir backend model.emballages.ts. */
export interface EmballageInfo {
  id: number;
  nom: string;
  type: string;
  type_libelle?: string;
  repere?: string | null;
  couleur?: string | null;
  longueur_cm?: number | null;
  largeur_cm?: number | null;
  hauteur_cm?: number | null;
  dimensions?: string | null;
  capacite_kg?: number | null;
  materiau?: string | null;
  description?: string | null;
  image?: string | null;
}

export interface Conditionnement {
  par_emballage: boolean;
  unite: string;
  poids_kg: number;
  emballage: EmballageInfo | null;
}

const nombre = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n).replace(/[  ]/g, " ");

export const kgTexte = (kg: number) => (kg >= 1000 ? `${nombre(kg / 1000)} t` : `${nombre(kg)} kg`);

/** « 2 sacs bande rouge », « 1 sac bande rouge », « 25 kg » */
export function quantiteTexte(qte: number, unite: string) {
  const u = (unite || "").trim();
  if (qte <= 1 || !u || /^(kg|g|t|l|ml)$/i.test(u)) return `${nombre(qte)} ${u.toLowerCase() === u ? u : u.charAt(0).toLowerCase() + u.slice(1)}`.trim();
  const [premier, ...reste] = u.split(" ");
  const p = /[sxz]$/i.test(premier) ? premier : `${premier}s`;
  return `${nombre(qte)} ${[p.charAt(0).toLowerCase() + p.slice(1), ...reste].join(" ")}`;
}

/** Sac stylisé avec sa bande de couleur (repère du marché). */
export const SacBande = ({ couleur, className = "h-6 w-6", type = "sac" }: { couleur?: string | null; className?: string; type?: string }) => {
  const c = couleur || "#64748b";
  if (type !== "sac") {
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden>
        <rect x="6" y="14" width="36" height="26" rx="3" fill="#e7dcc4" stroke="#a8946b" strokeWidth="1.5" />
        <rect x="6" y="22" width="36" height="6" fill={c} />
        <path d="M6 14l6-6h24l6 6" fill="#f1e8d4" stroke="#a8946b" strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path d="M14 7c2 2 18 2 20 0l1.5 4C40 15 42 23 41 33c-.7 6-5 9-17 9S7.7 39 7 33C6 23 8 15 12.5 11z" fill="#efe6d2" stroke="#b5a37e" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M14 7c2 2 18 2 20 0" fill="none" stroke="#8c7a55" strokeWidth="2" strokeLinecap="round" />
      <path d="M7.6 21.5c10.5 2.5 22.3 2.5 32.8 0l.3 6c-10.8 2.6-22.6 2.6-33.4 0z" fill={c} />
      <path d="M12 16c0 8 1 18 3 23M36 16c0 8-1 18-3 23" stroke="#d8cbaa" strokeWidth="1" fill="none" />
    </svg>
  );
};

/** Pastille compacte : icône du sac + nom + poids. */
export const BadgeEmballage = ({ nom, couleur, kg, type, className = "" }: { nom: string; couleur?: string | null; kg?: number | null; type?: string; className?: string }) => (
  <span className={`inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-black/10 ${className}`}>
    <SacBande couleur={couleur} type={type} className="h-4 w-4" />
    {nom}
    {kg ? <span className="font-normal text-slate-500">· {kgTexte(kg)}</span> : null}
  </span>
);

/** Fiche « Conditionnement » de la fiche technique produit. */
export const FicheEmballage = ({ cond, produit }: { cond: Conditionnement; produit: string }) => {
  const e = cond.emballage;
  if (!e) {
    return (
      <div className="rounded-2xl bg-gray-50 p-4 text-[13px]">
        <div className="font-semibold">Vendu au {cond.unite}</div>
        <div className="text-black/55">1 {cond.unite} = {kgTexte(cond.poids_kg)}</div>
      </div>
    );
  }
  const ecart = e.capacite_kg && Math.abs(e.capacite_kg - cond.poids_kg) >= 0.5;
  const lignes: [string, React.ReactNode][] = [
    ["Type", e.type_libelle || e.type],
    ["Repère", e.repere ? <span className="inline-flex items-center gap-1.5"><span className="h-3 w-6 rounded-sm" style={{ background: e.couleur || "#64748b" }} />{e.repere}</span> : null],
    ["Dimensions", e.dimensions],
    [`Contenance pour ${produit.toLowerCase()}`, <strong key="p" className="text-primary-green">{kgTexte(cond.poids_kg)} par {e.type === "sac" ? "sac" : "emballage"}</strong>],
    ["Capacité de référence", e.capacite_kg ? kgTexte(e.capacite_kg) : null],
    ["Matériau", e.materiau],
  ];
  return (
    <div className="grid grid-cols-1 gap-5 rounded-2xl border border-black/10 bg-gradient-to-br from-amber-50/60 to-white p-5 sm:grid-cols-[150px_1fr]">
      <div className="flex flex-col items-center justify-center gap-2">
        <SacBande couleur={e.couleur} type={e.type} className="h-28 w-28 drop-shadow" />
        <span className="rounded-full px-3 py-0.5 text-[11px] font-bold text-white" style={{ background: e.couleur || "#64748b" }}>{e.nom}</span>
      </div>
      <div className="space-y-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-black/45">Conditionnement de vente</div>
          <div className="text-[16px] font-bold">Vendu par {e.nom.toLowerCase()} de {kgTexte(cond.poids_kg)}</div>
          {e.description && <p className="text-[12px] text-black/55">{e.description}</p>}
        </div>
        <dl className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
          {lignes.filter(([, v]) => v).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-dashed border-gray-200 py-2 text-[13px]">
              <dt className="text-black/55">{k}</dt>
              <dd className="text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="text-[11px] text-black/45">
          La contenance d&apos;un {e.nom.toLowerCase()} dépend de la denrée : ici {kgTexte(cond.poids_kg)} de {produit.toLowerCase()}
          {ecart ? ` (référence de l'emballage : ${kgTexte(e.capacite_kg!)})` : ""}. Le prix et le transport sont fixés par {e.type === "sac" ? "sac" : "emballage"}.
        </p>
      </div>
    </div>
  );
};

let cache: Promise<Map<number, EmballageInfo>> | null = null;

/** Catalogue public des emballages, chargé une fois par session de page. */
export function useEmballages() {
  const [m, setM] = useState<Map<number, EmballageInfo>>(new Map());
  useEffect(() => {
    if (!cache) {
      cache = axios
        .get(`${baseUrl}/api/emballages`)
        .then((r) => new Map<number, EmballageInfo>((r.data?.data?.rows ?? []).map((e: EmballageInfo) => [Number(e.id), e])))
        .catch(() => { cache = null; return new Map(); });
    }
    let vivant = true;
    cache.then((x) => vivant && setM(x));
    return () => { vivant = false; };
  }, []);
  return m;
}
