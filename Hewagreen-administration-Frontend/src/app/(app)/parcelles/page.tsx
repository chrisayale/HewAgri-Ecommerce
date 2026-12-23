"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useQuery } from "react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Input, Select, Spin } from "antd";
import {
  AlertTriangle, Building2, CheckSquare, Download, Footprints, LandPlot, Layers, MapPinned, Search, Square, Sprout, Users, X,
} from "lucide-react";
import useAuth from "@/controller/hooks/useAuth";
import { _parcelles, formatHa, libelleCulture, LIBELLES_STATUT, nomAgriculteur, Parcelle } from "@/controller/tanstack/parcelles/parcelles.service";
import { BadgeMesure, CarteParcellesDynamique, DetailParcelle, resumerLocal } from "@/components/parcelles/VueParcelles";

/**
 * Parcelles des agriculteurs : contours relevés au GPS par les agents (POS),
 * surface calculée par le serveur. Toutes les parcelles sont chargées une fois
 * (GET /parcelles/list, limitée à la coopérative pour une équipe de coop),
 * puis filtrées ici sans nouvel appel.
 */

type Mode = "" | "polygone" | "declaratif";
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

const Kpi = ({ Icone, label, valeur, aide, alerte }: { Icone: any; label: string; valeur: string; aide?: string; alerte?: boolean }) => (
  <div className={`rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
    <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone size={14} className={alerte ? "text-amber-600" : "text-emerald-700"} />{label}</p>
    <p className="mt-1 text-[22px] font-extrabold leading-tight text-slate-900">{valeur}</p>
    {aide && <p className="text-[11.5px] text-slate-500">{aide}</p>}
  </div>
);

function exporterCsv(rows: Parcelle[]) {
  const entete = ["Code", "Agriculteur", "Téléphone", "Coopérative", "Culture", "Surface (ha)", "Mode de mesure", "Périmètre (m)", "Précision GPS (m)", "Points", "Latitude centre", "Longitude centre", "Province", "Territoire", "Village", "Statut"];
  const cel = (v: any) => { const s = v === null || v === undefined ? "" : String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lignes = rows.map((p) => [p.code_parcelle, nomAgriculteur(p), p.user?.phone, p.cooperative?.sigle || p.cooperative?.cooperative, libelleCulture(p),
    p.superficie_ha?.toString().replace(".", ","), p.mode_mesure === "polygone" ? "GPS (contour)" : "Déclarée", p.perimetre_m, p.gps_precision_moy, p.gps_nb_points,
    p.gps_latitude, p.gps_longitude, p.province?.province, p.territoire?.territoire, p.village?.village, p.statut ? LIBELLES_STATUT[p.statut] || p.statut : ""].map(cel).join(";"));
  const blob = new Blob(["\ufeff" + [entete.join(";"), ...lignes].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `parcelles-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function PageParcelles() {
  const { token } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const idAgriculteur = Number(params.get("agriculteur")) || null;

  const { data, isLoading, error } = useQuery(["parcelles", "toutes"], () => _parcelles(token!), {
    enabled: Boolean(token),
    retry: (n, e: any) => e?.response?.status !== 401 && n < 2,
  });
  const toutes = useMemo(() => data?.rows ?? [], [data]);

  const [q, setQ] = useState("");
  const [coop, setCoop] = useState<number | undefined>();
  const [culture, setCulture] = useState<string | undefined>();
  const [statut, setStatut] = useState<string | undefined>();
  const [mode, setMode] = useState<Mode>("");
  const [cochees, setCochees] = useState<number[]>([]);
  const [focus, setFocus] = useState<number | null>(null);
  const [afficher, setAfficher] = useState<"filtrees" | "selection">("filtrees");

  const optionsCoop = useMemo(() => {
    const m = new Map<number, string>();
    toutes.forEach((p) => p.cooperative && m.set(p.cooperative.id, p.cooperative.sigle || p.cooperative.cooperative || `Coopérative ${p.cooperative.id}`));
    return Array.from(m).map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [toutes]);
  const optionsCulture = useMemo(() => Array.from(new Set(toutes.map((p) => libelleCulture(p)))).sort().map((c) => ({ value: c, label: c })), [toutes]);

  const filtrees = useMemo(() => {
    const t = q.trim().toLowerCase();
    return toutes.filter((p) =>
      (!idAgriculteur || p.id_user === idAgriculteur) &&
      (!coop || p.id_cooperative === coop) &&
      (!culture || libelleCulture(p) === culture) &&
      (!statut || p.statut === statut) &&
      (!mode || p.mode_mesure === mode) &&
      (!t || [p.code_parcelle, nomAgriculteur(p), p.user?.phone, p.adresse, p.village?.village, p.territoire?.territoire].some((x) => x && String(x).toLowerCase().includes(t))));
  }, [toutes, q, coop, culture, statut, mode, idAgriculteur]);

  const resume = useMemo(() => resumerLocal(filtrees), [filtrees]);
  const parId = useMemo(() => new Map(toutes.map((p) => [p.id, p])), [toutes]);
  const selection = cochees.map((id) => parId.get(id)).filter(Boolean) as Parcelle[];
  const surCarte = afficher === "selection" && selection.length ? selection : filtrees;
  const parcelleFocus = focus ? parId.get(focus) : undefined;
  const localisables = surCarte.filter((p) => (p.gps_polygone?.length ?? 0) >= 3 || (p.gps_latitude != null && p.gps_longitude != null)).length;
  const toutesCochees = filtrees.length > 0 && filtrees.every((p) => cochees.includes(p.id));
  const maxCulture = Math.max(1, ...resume.par_culture.map((c) => c.ha));

  const basculer = (id: number) => setCochees((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const choisir = (id: number) => setFocus((f) => (f === id ? null : id));
  const filtresActifs = Boolean(q || coop || culture || statut || mode || idAgriculteur);
  const reinitialiser = () => { setQ(""); setCoop(undefined); setCulture(undefined); setStatut(undefined); setMode(""); if (idAgriculteur) router.replace("/parcelles"); };

  if (isLoading) return <div className="flex h-[60vh] items-center justify-center"><Spin /></div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Parcelles</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">
            Les parcelles des agriculteurs. Avec le POS, l&apos;agent fait le tour de chaque parcelle et le contour GPS donne sa surface réelle en hectares. Une parcelle encore « déclarée » n&apos;a pas été mesurée.
          </p>
        </div>
        <button onClick={() => exporterCsv(filtrees)} disabled={!filtrees.length} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-40">
          <Download className="h-4 w-4" />Exporter CSV
        </button>
      </div>

      {error ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-[13px] text-rose-700">{(error as Error).message}</p> : null}

      {/* Chiffres clés (sur les parcelles filtrées) */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Kpi Icone={LandPlot} label="Parcelles" valeur={resume.parcelles.toLocaleString("fr-FR")} aide={resume.cooperatives ? `${resume.cooperatives} coopérative${resume.cooperatives > 1 ? "s" : ""}` : undefined} />
        <Kpi Icone={Users} label="Agriculteurs" valeur={resume.agriculteurs.toLocaleString("fr-FR")} aide={resume.agriculteurs ? `${(resume.parcelles / resume.agriculteurs).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} parcelle(s) chacun` : undefined} />
        <Kpi Icone={Layers} label="Surface totale" valeur={formatHa(resume.surface_ha)} aide={resume.parcelles ? `moyenne ${formatHa(resume.surface_ha / resume.parcelles)}` : undefined} />
        <Kpi Icone={Footprints} label="Mesurées au GPS" valeur={`${pct(resume.mesurees, resume.parcelles)} %`} aide={`${resume.mesurees} parcelle(s) · ${formatHa(resume.surface_mesuree_ha)}`} />
        <Kpi Icone={AlertTriangle} label="Mesures peu précises" valeur={String(resume.peu_fiables)} aide="précision moyenne > 15 m" alerte={resume.peu_fiables > 0} />
      </div>

      {/* Filtres */}
      <div className="flex flex-wrap items-center gap-2">
        <Input allowClear prefix={<Search size={14} className="text-slate-400" />} placeholder="Code, agriculteur, téléphone, village…" value={q} onChange={(e) => setQ(e.target.value)} className="w-full sm:w-72" />
        {optionsCoop.length > 1 && <Select allowClear placeholder="Coopérative" value={coop} onChange={setCoop} options={optionsCoop} className="w-48" showSearch optionFilterProp="label" />}
        <Select allowClear placeholder="Culture" value={culture} onChange={setCulture} options={optionsCulture} className="w-40" />
        <Select allowClear placeholder="Statut" value={statut} onChange={setStatut} options={Object.entries(LIBELLES_STATUT).map(([value, label]) => ({ value, label }))} className="w-36" />
        <div className="flex gap-1.5">
          {([["", "Toutes"], ["polygone", "Mesurées GPS"], ["declaratif", "Déclarées"]] as [Mode, string][]).map(([v, l]) => (
            <button key={l} onClick={() => setMode(v)} className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ring-1 ${mode === v ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>{l}</button>
          ))}
        </div>
        {idAgriculteur && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[12.5px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
            Agriculteur : {filtrees[0] ? nomAgriculteur(filtrees[0]) : `n° ${idAgriculteur}`}
          </span>
        )}
        {filtresActifs && <button onClick={reinitialiser} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-slate-500 hover:text-slate-800"><X size={13} />Réinitialiser</button>}
      </div>

      {!toutes.length ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <MapPinned className="mx-auto mb-3 text-emerald-700" size={34} />
          <p className="text-[15px] font-bold text-slate-900">Aucune parcelle enregistrée pour l&apos;instant</p>
          <p className="mx-auto mt-1 max-w-xl text-[13px] text-slate-500">
            Les parcelles sont ajoutées depuis le POS mobile à l&apos;inscription d&apos;un agriculteur : l&apos;agent appuie sur « Mesurer la parcelle au GPS » puis fait le tour de ses limites. La parcelle s&apos;affiche ensuite ici avec son contour et sa surface en hectares.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[400px_minmax(0,1fr)]">
          {/* Liste */}
          <div className="flex min-h-0 flex-col rounded-2xl border border-slate-200/80 bg-white">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
              <button onClick={() => setCochees(toutesCochees ? cochees.filter((id) => !filtrees.some((p) => p.id === id)) : Array.from(new Set([...cochees, ...filtrees.map((p) => p.id)])))} className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-600 hover:text-slate-900">
                {toutesCochees ? <CheckSquare size={15} className="text-emerald-700" /> : <Square size={15} />}{filtrees.length} parcelle{filtrees.length > 1 ? "s" : ""}
              </button>
              {cochees.length > 0 && <button onClick={() => { setCochees([]); setAfficher("filtrees"); }} className="text-[12px] text-slate-500 hover:text-slate-800">Décocher ({cochees.length})</button>}
            </div>
            <ul className="max-h-[600px] min-h-[200px] divide-y divide-slate-100 overflow-y-auto">
              {filtrees.map((p) => {
                const coche = cochees.includes(p.id);
                return (
                  <li key={p.id} className={`flex cursor-pointer items-start gap-3 px-4 py-2.5 transition-colors ${focus === p.id ? "bg-emerald-50/70" : "hover:bg-slate-50"}`} onClick={() => choisir(p.id)}>
                    <button aria-label={coche ? "Retirer de la sélection" : "Ajouter à la sélection"} onClick={(e) => { e.stopPropagation(); basculer(p.id); }} className="mt-0.5 shrink-0">
                      {coche ? <CheckSquare size={16} className="text-emerald-700" /> : <Square size={16} className="text-slate-400" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-[13px] font-bold text-slate-900">{p.code_parcelle}</p>
                        <p className="shrink-0 text-[13px] font-bold text-slate-900">{formatHa(p.superficie_ha)}</p>
                      </div>
                      <p className="truncate text-[12px] text-slate-500">{nomAgriculteur(p)}{p.cooperative ? ` · ${p.cooperative.sigle || p.cooperative.cooperative}` : ""}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <BadgeMesure p={p} compact />
                        <span className="inline-flex items-center gap-1 text-[11.5px] text-slate-500"><Sprout size={11} className="text-emerald-700" />{libelleCulture(p)}</span>
                        {p.village?.village && <span className="truncate text-[11.5px] text-slate-400">· {p.village.village}</span>}
                      </div>
                    </div>
                  </li>
                );
              })}
              {!filtrees.length && <li className="px-4 py-10 text-center text-[13px] text-slate-500">Aucune parcelle ne correspond aux filtres.</li>}
            </ul>
          </div>

          {/* Carte + détail */}
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                <button onClick={() => setAfficher("filtrees")} className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ring-1 ${afficher === "filtrees" || !selection.length ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
                  {filtresActifs ? "Parcelles filtrées" : "Toutes les parcelles"} ({filtrees.length})
                </button>
                <button disabled={!selection.length} onClick={() => setAfficher("selection")} className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ring-1 disabled:opacity-40 ${afficher === "selection" && selection.length ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
                  Sélection ({selection.length})
                </button>
              </div>
              <p className="text-[12px] text-slate-500">
                {localisables < surCarte.length ? `${surCarte.length - localisables} parcelle(s) sans position GPS · ` : ""}Cochez des parcelles pour n&apos;afficher qu&apos;elles
              </p>
            </div>
            <CarteParcellesDynamique
              parcelles={surCarte}
              selection={[...cochees, ...(focus ? [focus] : [])]}
              cadrerSur={parcelleFocus ? [parcelleFocus] : undefined}
              onChoisir={choisir}
              hauteur={560}
            />
            {parcelleFocus && <DetailParcelle p={parcelleFocus} onFermer={() => setFocus(null)} />}

            {resume.par_culture.length > 0 && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
                <h3 className="mb-3 flex items-center gap-2 text-[14px] font-bold text-slate-900"><Sprout size={16} className="text-emerald-700" />Surface par culture</h3>
                <ul className="space-y-2.5">
                  {resume.par_culture.slice(0, 8).map((c) => (
                    <li key={c.culture}>
                      <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
                        <span className="truncate font-medium text-slate-800">{c.culture}</span>
                        <span className="shrink-0 font-semibold text-slate-900">{formatHa(c.ha)} <span className="font-normal text-slate-400">· {c.parcelles} parcelle{c.parcelles > 1 ? "s" : ""}</span></span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${(c.ha / maxCulture) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
                {optionsCoop.length > 1 && !coop && <p className="mt-3 flex items-center gap-1 text-[11.5px] text-slate-400"><Building2 size={11} />Toutes coopératives confondues.</p>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="flex h-[60vh] items-center justify-center"><Spin /></div>}>
      <PageParcelles />
    </Suspense>
  );
}
