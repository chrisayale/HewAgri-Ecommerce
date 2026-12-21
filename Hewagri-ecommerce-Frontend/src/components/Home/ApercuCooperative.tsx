"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import axios from "axios";
import {
  ArrowRightIcon,
  BuildingStorefrontIcon,
  CheckBadgeIcon,
  ClockIcon,
  MapPinIcon,
  SparklesIcon,
  Squares2X2Icon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import { baseUrl } from "@/constants";
import { resolveImageUrl } from "@/utils/resolveImageUrl";

/**
 * Aperçu d'une coopérative (survol dans le filtre de la boutique) : profil,
 * hectares, digitalisation, formalisation, membres, localisation, ancienneté,
 * cultures et type d'agriculture majoritaire de ses membres. Données du profil
 * public (GET /api/cooperatives/cooperative/:id), mises en cache par coopérative.
 */

export interface Apercu {
  id: number;
  nom: string;
  sigle: string | null;
  logo: string | null;
  formelle: boolean;
  forme_juridique: string | null;
  lieu: string | null;
  depuis: Date | null;
  /** true : date de création de la coopérative ; false : date d'inscription sur HewAgri. */
  date_creation_connue: boolean;
  membres: number;
  membres_declares: number | null;
  hectares: number | null;
  cultures: { culture: string; membres: number }[];
  type_majoritaire: { type: string; part: number } | null;
  digitalisation: number | null;
  formalisation: number | null;
}

const cache = new Map<number, Promise<Apercu>>();

const lieuDe = (d: any): string | null => {
  const l = d.localisation || {};
  const province = l.province || d.__tbl_ecom_province?.province || d.exploitation?.zones?.province?.[0]?.nom || null;
  const territoire = l.territoire || d.__tbl_ecom_territoire?.territoire || d.exploitation?.zones?.territoire?.[0]?.nom || null;
  const ville = l.ville || d.centre?.ville || d.centre_collecte_ville || null;
  // L'adresse complète ce qui manque (souvent « Ville, Province » saisi à l'inscription).
  const adresse = String(d.adresse || "").split(",").map((x) => x.trim()).filter(Boolean);
  const parties = [ville, territoire, province, ...(province ? [] : adresse)].filter(Boolean) as string[];
  const uniques = parties.filter((p, i) => parties.findIndex((q) => q.toLowerCase() === p.toLowerCase()) === i);
  return uniques.length ? uniques.slice(0, 3).join(", ") : null;
};

export const versApercu = (d: any): Apercu => {
  const ex = d.exploitation || {};
  const types: any[] = ex.types_agriculture || [];
  const totalTypes = types.reduce((s, t) => s + (Number(t.membres) || 0), 0);
  const cultures = (ex.cultures || []).length
    ? ex.cultures
    : (Array.isArray(d.cultures_cultivees) ? d.cultures_cultivees : [])
        .map((c: any) => ({ culture: typeof c === "string" ? c : c?.culture || c?.nom, membres: 0 }))
        .filter((c: any) => c.culture);
  const date = d.date_creation || d.inscrite_le || d.createdAt;
  const num = (v: any) => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));
  return {
    id: d.id,
    nom: String(d.cooperative || "Coopérative").trim(),
    sigle: d.sigle || null,
    logo: d.logo || null,
    formelle: Number(d.isformel) === 1 || d.isformel === true,
    forme_juridique: d.forme_juridique || null,
    lieu: lieuDe(d),
    depuis: date && !isNaN(new Date(date).getTime()) ? new Date(date) : null,
    date_creation_connue: !!d.date_creation && !isNaN(new Date(d.date_creation).getTime()),
    membres: Number(ex.membres_total ?? d.membres_digitalises ?? 0) || 0,
    membres_declares: num(d.nombre_membres_declares),
    hectares: num(ex.surface?.hectares_total),
    cultures,
    type_majoritaire: types[0] ? { type: types[0].type, part: totalTypes ? Math.round((types[0].membres / totalTypes) * 100) : 0 } : null,
    digitalisation: num(d.digitalisation?.score_total ?? d.taux_digitalisation_membres),
    formalisation: num(d.formalisation?.score_total),
  };
};

export const chargerApercu = (id: number): Promise<Apercu> => {
  if (!cache.has(id)) {
    const p = axios.get(`${baseUrl}/api/cooperatives/cooperative/${id}`).then(({ data }) => versApercu(data.data));
    p.catch(() => cache.delete(id)); // nouvel essai au prochain survol
    cache.set(id, p);
  }
  return cache.get(id)!;
};

const nombre = (n: number, dec = 0) => n.toLocaleString("fr-FR", { maximumFractionDigits: dec });

/** « 11 ans », « 8 mois », « Moins d'un mois ». */
const anciennete = (d: Date) => {
  const now = new Date();
  const mois = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
  if (mois >= 12) { const a = Math.floor(mois / 12); return `${a} an${a > 1 ? "s" : ""}`; }
  return mois >= 1 ? `${mois} mois` : "Moins d'un mois";
};

const niveau = (s: number) =>
  s >= 75 ? { mot: "Avancé", barre: "bg-emerald-500", texte: "text-emerald-700" }
    : s >= 50 ? { mot: "Bon", barre: "bg-lime-500", texte: "text-lime-700" }
    : s >= 25 ? { mot: "En progrès", barre: "bg-amber-500", texte: "text-amber-700" }
    : { mot: "Débutant", barre: "bg-rose-400", texte: "text-rose-600" };

const Jauge = ({ label, score, aide }: { label: string; score: number | null; aide: string }) => {
  const s = Math.max(0, Math.min(100, Math.round(score ?? 0)));
  const n = niveau(s);
  return (
    <div title={aide}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[12.5px] font-semibold text-slate-700">{label}</span>
        <span className={`text-[12px] font-bold ${score === null ? "text-slate-400" : n.texte}`}>{score === null ? "Non évalué" : `${s} % · ${n.mot}`}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${n.barre} transition-[width] duration-700`} style={{ width: `${score === null ? 0 : s}%` }} />
      </div>
    </div>
  );
};

const Chiffre = ({ Icone, valeur, label }: { Icone: any; valeur: string; label: string }) => (
  <div className="rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-100">
    <div className="flex items-center gap-1.5 text-slate-500"><Icone className="h-3.5 w-3.5" /><span className="text-[11.5px] font-medium">{label}</span></div>
    <p className="mt-0.5 truncate text-[16px] font-bold text-slate-900">{valeur}</p>
  </div>
);

/** Logo de la coopérative, sinon ses initiales. */
export const Initiales = ({ nom, logo, taille = "h-9 w-9" }: { nom: string; logo?: string | null; taille?: string }) => {
  const [erreur, setErreur] = useState(false);
  const ini = nom
    .replace(/^(coop[ée]rative|association|groupement|r[ée]seau|union|f[ée]d[ée]ration|collectif|grande alliance)\s+((des?|du|de la)\s+)?/i, "")
    .split(/\s+/).filter((m) => m && !/^(de|du|des|la|le|l'|d')$/i.test(m)).slice(0, 2).map((m) => m[0]).join("").toUpperCase() || "C";
  return (
    <span className={`${taille} flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-emerald-50 to-emerald-100 text-[12px] font-bold text-primary-green ring-1 ring-emerald-200/70`}>
      {logo && !erreur ? <img src={resolveImageUrl(logo)} alt="" className="h-full w-full object-cover" onError={() => setErreur(true)} /> : ini}
    </span>
  );
};

/** Contenu de l'aperçu (charge les données au premier affichage). */
export default function ApercuCooperative({ id, nom, logo, selectionnee, onFiltrer, onNaviguer }: { id: number; nom: string; logo?: string | null; selectionnee: boolean; onFiltrer: () => void; onNaviguer?: () => void }) {
  const [a, setA] = useState<Apercu | null>(null);
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    let actif = true;
    setA(null);
    setErreur(false);
    chargerApercu(id).then((x) => actif && setA(x)).catch(() => actif && setErreur(true));
    return () => { actif = false; };
  }, [id]);

  return (
    <div className="w-full">
      <div className="flex items-start gap-3 border-b border-slate-100 p-4">
        <Initiales nom={a?.nom || nom} logo={a?.logo ?? logo} taille="h-12 w-12" />
        <div className="min-w-0 flex-1">
          <p className="notranslate line-clamp-2 text-[15px] font-bold capitalize leading-snug text-slate-900">{(a?.nom || nom).toLowerCase()}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {a?.sigle && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-600">{a.sigle}</span>}
            {a && (a.formelle
              ? <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-700"><CheckBadgeIcon className="h-3.5 w-3.5" />{a.forme_juridique ? a.forme_juridique.toUpperCase() : "Formelle"}</span>
              : <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-700">Informelle</span>)}
          </div>
          {a?.lieu && <p className="mt-1.5 flex items-start gap-1 text-[12.5px] leading-snug text-slate-500"><MapPinIcon className="mt-px h-3.5 w-3.5 shrink-0" />{a.lieu}</p>}
        </div>
      </div>

      {!a && !erreur && (
        <div className="space-y-3 p-4" aria-label="Chargement">
          <div className="grid grid-cols-2 gap-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-[58px] animate-pulse rounded-xl bg-slate-100" />)}</div>
          <div className="h-3 w-3/4 animate-pulse rounded bg-slate-100" />
          <div className="h-2 animate-pulse rounded bg-slate-100" />
          <div className="h-2 animate-pulse rounded bg-slate-100" />
        </div>
      )}
      {erreur && <p className="p-4 text-[13px] text-slate-500">Profil momentanément indisponible.</p>}

      {a && (
        <div className="space-y-4 p-4">
          <div className="grid grid-cols-2 gap-2">
            <Chiffre Icone={UserGroupIcon} label="Membres" valeur={a.membres ? nombre(a.membres) : a.membres_declares ? `${nombre(a.membres_declares)} décl.` : "—"} />
            <Chiffre Icone={Squares2X2Icon} label="Superficie" valeur={a.hectares ? `${nombre(a.hectares, 1)} ha` : "—"} />
            <Chiffre Icone={SparklesIcon} label="Cultures" valeur={a.cultures.length ? nombre(a.cultures.length) : "—"} />
            {/* Sans date de création, on n'invente pas d'ancienneté : on affiche la date d'arrivée sur HewAgri. */}
            {a.date_creation_connue || !a.depuis
              ? <Chiffre Icone={ClockIcon} label="Ancienneté" valeur={a.depuis ? anciennete(a.depuis) : "—"} />
              : <Chiffre Icone={ClockIcon} label="Sur HewAgri depuis" valeur={a.depuis.toLocaleDateString("fr-FR", { month: "short", year: "numeric" })} />}
          </div>

          <div className="space-y-3">
            <Jauge label="Digitalisation" score={a.digitalisation} aide="Membres enrôlés sur HewAgri, profil complété et activité (approvisionnements, ventes)." />
            <Jauge label="Formalisation" score={a.formalisation} aide="Statut juridique, documents légaux, import-export et compte bancaire ou mobile money professionnel." />
          </div>

          {(a.type_majoritaire || a.cultures.length > 0) && (
            <div className="space-y-2.5">
              {a.type_majoritaire && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50/70 px-3 py-2 ring-1 ring-emerald-100">
                  <span className="text-[12px] font-medium text-emerald-800">Agriculture majoritaire</span>
                  <span className="text-right text-[12.5px] font-bold text-emerald-900">{a.type_majoritaire.type}{a.type_majoritaire.part ? ` · ${a.type_majoritaire.part} %` : ""}</span>
                </div>
              )}
              {a.cultures.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {a.cultures.slice(0, 5).map((c) => <span key={c.culture} className="rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-slate-700 ring-1 ring-slate-200">{c.culture}</span>)}
                  {a.cultures.length > 5 && <span className="rounded-full px-2 py-1 text-[12px] font-semibold text-slate-500">+{a.cultures.length - 5}</span>}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="flex gap-2 border-t border-slate-100 p-3">
        <button type="button" onClick={onFiltrer}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-[13px] font-bold transition ${selectionnee ? "bg-slate-100 text-slate-700 hover:bg-slate-200" : "bg-primary-green text-white hover:bg-emerald-700"}`}>
          <BuildingStorefrontIcon className="h-4 w-4" /> {selectionnee ? "Retirer" : "Ses produits"}
        </button>
        <Link href={`/cooperatives/${id}`} onClick={onNaviguer} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-[13px] font-bold text-primary-green ring-1 ring-emerald-200 transition hover:bg-emerald-50">
          Profil complet <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
