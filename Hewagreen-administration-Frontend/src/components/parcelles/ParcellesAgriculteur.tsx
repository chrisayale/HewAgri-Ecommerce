"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "react-query";
import { ArrowUpRight, Footprints, LandPlot, Map as MapIcon, Sprout } from "lucide-react";
import useAuth from "@/controller/hooks/useAuth";
import { _parcellesAgriculteur, formatHa, libelleCulture } from "@/controller/tanstack/parcelles/parcelles.service";
import { BadgeMesure, CarteParcellesDynamique, DetailParcelle } from "./VueParcelles";

/**
 * Section « Parcelles » de la fiche agriculteur : liste des parcelles du membre
 * (GET /parcelles/byuser/:id), carte de toutes ses parcelles, détail de celle choisie.
 */
export default function ParcellesAgriculteur({ idUser, surfaceDeclaree }: { idUser: number; surfaceDeclaree?: number }) {
  const { token } = useAuth();
  const { data, isLoading, error } = useQuery(["parcelles", "agriculteur", idUser], () => _parcellesAgriculteur(token!, idUser), {
    enabled: Boolean(token && idUser),
    retry: (n, e: any) => e?.response?.status !== 401 && n < 2,
  });
  const [choisie, setChoisie] = useState<number | null>(null);
  const [carte, setCarte] = useState(true);
  const rows = data?.rows ?? [];
  const r = data?.resume;
  const p = rows.find((x) => x.id === choisie);
  const localisables = rows.some((x) => (x.gps_polygone?.length ?? 0) >= 3 || x.gps_latitude != null);

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="flex items-center gap-2 text-[14px] font-bold text-slate-900"><LandPlot size={16} className="text-emerald-700" />Parcelles</h3>
        {rows.length > 0 && (
          <Link href={`/parcelles?agriculteur=${idUser}`} className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-emerald-700 hover:underline">
            Ouvrir dans « Parcelles »<ArrowUpRight size={13} />
          </Link>
        )}
      </div>

      {isLoading ? (
        <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
      ) : error ? (
        <p className="rounded-xl bg-rose-50 p-3 text-[13px] text-rose-700">{(error as Error).message}</p>
      ) : !rows.length ? (
        <p className="rounded-xl bg-slate-50 p-3 text-[13px] text-slate-500">
          Aucune parcelle enregistrée. Avec le POS, l&apos;agent peut mesurer chaque parcelle en faisant le tour de ses limites : la surface réelle est calculée automatiquement.
        </p>
      ) : (
        <>
          <div className="mb-3 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-slate-50 px-3 py-2"><p className="text-[11px] text-slate-500">Parcelles</p><p className="text-[16px] font-extrabold text-slate-900">{r?.parcelles ?? rows.length}</p></div>
            <div className="rounded-xl bg-slate-50 px-3 py-2"><p className="text-[11px] text-slate-500">Surface totale</p><p className="text-[16px] font-extrabold text-slate-900">{formatHa(r?.surface_ha ?? 0)}</p></div>
            <div className="rounded-xl bg-emerald-50/70 px-3 py-2"><p className="flex items-center gap-1 text-[11px] text-slate-500"><Footprints size={11} className="text-emerald-700" />Mesurée GPS</p><p className="text-[16px] font-extrabold text-emerald-800">{formatHa(r?.surface_mesuree_ha ?? 0)}</p></div>
          </div>
          {surfaceDeclaree && r?.surface_mesuree_ha ? (
            <p className="mb-3 text-[11.5px] text-slate-500">Superficie déclarée dans le profil : {formatHa(surfaceDeclaree)}.</p>
          ) : null}

          <ul className="mb-3 divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200/80">
            {rows.map((x) => (
              <li key={x.id}>
                <button onClick={() => setChoisie(choisie === x.id ? null : x.id)} className={`flex w-full items-center gap-3 px-3 py-2 text-left transition-colors ${choisie === x.id ? "bg-emerald-50/70" : "hover:bg-slate-50"}`}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-bold text-slate-900">{x.code_parcelle}</p>
                    <p className="flex items-center gap-1 truncate text-[11.5px] text-slate-500"><Sprout size={11} className="text-emerald-700" />{libelleCulture(x)}{x.village?.village ? ` · ${x.village.village}` : ""}</p>
                    {!!x.productions?.length && <p className="truncate text-[11.5px] font-medium text-emerald-800">Livré : {Array.from(new Set(x.productions.map((y) => y.produit))).join(", ")}</p>}
                  </div>
                  <BadgeMesure p={x} compact />
                  <span className="w-20 shrink-0 text-right text-[13px] font-bold text-slate-900">{formatHa(x.superficie_ha)}</span>
                </button>
              </li>
            ))}
          </ul>

          {localisables && (
            <>
              <button onClick={() => setCarte((c) => !c)} className="mb-2 inline-flex items-center gap-1.5 text-[12px] font-semibold text-slate-600 hover:text-slate-900">
                <MapIcon size={13} />{carte ? "Masquer la carte" : "Voir sur la carte"}
              </button>
              {carte && <CarteParcellesDynamique parcelles={rows} selection={choisie ? [choisie] : []} cadrerSur={p ? [p] : undefined} onChoisir={(id) => setChoisie(id)} hauteur={300} />}
            </>
          )}
          {p && <div className="mt-3"><DetailParcelle p={p} avecAgriculteur={false} onFermer={() => setChoisie(null)} /></div>}
        </>
      )}
    </section>
  );
}
