"use client";

import React from "react";
import dynamic from "next/dynamic";
import { CalendarDays, Crosshair, Footprints, LandPlot, MapPin, Ruler, Sprout, UserRound } from "lucide-react";
import {
  formatHa, formatM, libelleCulture, libelleProduction, LIBELLES_AGRICULTURE, LIBELLES_STATUT, LIBELLES_TENURE, nomAgriculteur, Parcelle, ResumeParcelles,
} from "@/controller/tanstack/parcelles/parcelles.service";
import type { CarteParcellesProps } from "./CarteParcelles";

/** Pièces communes à la page « Parcelles » et à la fiche agriculteur. */

/** Leaflet manipule window : la carte n'est rendue que dans le navigateur. */
export const CarteParcellesDynamique = dynamic<CarteParcellesProps>(() => import("./CarteParcelles"), {
  ssr: false,
  loading: () => <div className="flex h-full min-h-[240px] items-center justify-center rounded-2xl border border-slate-200/80 bg-slate-50 text-[13px] text-slate-400">Chargement de la carte…</div>,
});

/** Même calcul que resumer() côté serveur, sur une liste déjà filtrée. */
export function resumerLocal(rows: Parcelle[]): ResumeParcelles {
  const ha = (r: Parcelle) => Number(r.superficie_ha) || 0;
  const mesurees = rows.filter((r) => r.mode_mesure === "polygone");
  const cultures = new Map<string, { culture: string; parcelles: number; ha: number }>();
  rows.forEach((r) => {
    const c = libelleCulture(r);
    const e = cultures.get(c) || { culture: c, parcelles: 0, ha: 0 };
    e.parcelles++; e.ha += ha(r); cultures.set(c, e);
  });
  return {
    parcelles: rows.length,
    agriculteurs: new Set(rows.map((r) => r.id_user)).size,
    cooperatives: new Set(rows.map((r) => r.id_cooperative).filter(Boolean)).size,
    surface_ha: rows.reduce((s, r) => s + ha(r), 0),
    mesurees: mesurees.length,
    surface_mesuree_ha: mesurees.reduce((s, r) => s + ha(r), 0),
    peu_fiables: mesurees.filter((r) => r.mesure_fiable === false).length,
    par_culture: Array.from(cultures.values()).sort((a, b) => b.ha - a.ha),
  };
}

export const BadgeMesure = ({ p, compact }: { p: Parcelle; compact?: boolean }) => {
  if (p.mode_mesure === "polygone") {
    const fiable = p.mesure_fiable !== false;
    return (
      <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ${fiable ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-amber-50 text-amber-800 ring-amber-200"}`}>
        <Footprints size={11} />{compact ? "GPS" : fiable ? "Mesurée GPS" : "GPS peu précis"}
      </span>
    );
  }
  return <span className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">{compact ? "Déclarée" : "Surface déclarée"}</span>;
};

const Info = ({ label, valeur }: { label: string; valeur: React.ReactNode }) => (
  <div className="flex items-start justify-between gap-3 py-1.5 text-[12.5px]">
    <dt className="shrink-0 text-slate-500">{label}</dt>
    <dd className="min-w-0 text-right font-medium text-slate-800">{valeur ?? <span className="font-normal text-slate-400">—</span>}</dd>
  </div>
);

const dateFr = (d?: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : null);

/** Détail complet d'une parcelle. */
export function DetailParcelle({ p, avecAgriculteur = true, onFermer }: { p: Parcelle; avecAgriculteur?: boolean; onFermer?: () => void }) {
  const lieu = [p.village?.village, p.territoire?.territoire, p.province?.province].filter(Boolean).join(", ");
  const ecart = p.mode_mesure === "polygone" && p.superficie_declaree_ha && p.superficie_ha
    ? ((p.superficie_ha - p.superficie_declaree_ha) / p.superficie_declaree_ha) * 100 : null;
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-[15px] font-bold text-slate-900"><LandPlot size={16} className="text-emerald-700" />{p.code_parcelle}<BadgeMesure p={p} /></p>
          {avecAgriculteur && <p className="mt-0.5 flex items-center gap-1 text-[12.5px] text-slate-500"><UserRound size={12} />{nomAgriculteur(p)}{p.user?.phone ? ` · ${p.user.phone}` : ""}{p.cooperative ? ` · ${p.cooperative.sigle || p.cooperative.cooperative}` : ""}</p>}
        </div>
        {onFermer && <button onClick={onFermer} className="rounded-lg px-2 py-1 text-[12px] text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50">Fermer</button>}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { I: LandPlot, l: p.mode_mesure === "polygone" ? "Surface mesurée" : "Surface déclarée", v: formatHa(p.superficie_ha) },
          { I: Ruler, l: "Périmètre", v: p.mode_mesure === "polygone" ? formatM(p.perimetre_m) : "—" },
          { I: Crosshair, l: "Précision GPS", v: p.gps_precision_moy != null ? `± ${Math.round(p.gps_precision_moy)} m` : "—", alerte: p.mesure_fiable === false },
          { I: MapPin, l: "Points relevés", v: p.gps_nb_points ? String(p.gps_nb_points) : "—" },
        ].map((t) => (
          <div key={t.l} className={`rounded-xl border px-3 py-2 ${t.alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-slate-50/60"}`}>
            <p className="flex items-center gap-1 text-[11px] text-slate-500"><t.I size={11} className={t.alerte ? "text-amber-600" : "text-emerald-700"} />{t.l}</p>
            <p className="mt-0.5 text-[15px] font-bold text-slate-900">{t.v}</p>
          </div>
        ))}
      </div>

      {ecart !== null && Math.abs(ecart) >= 1 && (
        <p className={`mt-2 rounded-lg px-3 py-2 text-[12px] ${Math.abs(ecart) > 20 ? "bg-amber-50 text-amber-800" : "bg-slate-50 text-slate-600"}`}>
          Déclarée avant mesure : {formatHa(p.superficie_declaree_ha)} · la mesure GPS est {ecart > 0 ? "supérieure" : "inférieure"} de {Math.abs(ecart).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} %.
        </p>
      )}
      {p.mode_mesure !== "polygone" && (
        <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-[12px] text-slate-600">Surface indiquée par l&apos;agriculteur, non vérifiée. Pour une surface réelle, l&apos;agent refait le tour de la parcelle avec le POS (« Mesurer la parcelle au GPS »).</p>
      )}

      {p.productions && (
        <div className="mt-3 rounded-xl border border-slate-200/80 p-3">
          <p className="flex items-center gap-1 text-[12.5px] font-bold text-slate-900"><Sprout size={13} className="text-emerald-700" />Productions livrées</p>
          {!p.productions.length ? (
            <p className="mt-1 text-[12px] text-slate-500">Aucune livraison n&apos;est encore rattachée à cette parcelle.</p>
          ) : (
            <ul className="mt-1 divide-y divide-slate-100">
              {p.productions.map((x) => (
                <li key={`${x.id_produit}-${x.unite}-${x.campagne}-${x.annee}`} className="flex items-baseline justify-between gap-3 py-1.5 text-[12.5px]">
                  <span className="min-w-0 text-slate-700"><b className="font-semibold text-slate-900">{x.produit}</b>{x.campagne ? ` · saison ${x.campagne} ${x.annee ?? ""}` : ""} · {x.livraisons} livraison{x.livraisons > 1 ? "s" : ""}</span>
                  <span className="shrink-0 font-bold text-slate-900">{libelleProduction(x)}</span>
                </li>
              ))}
            </ul>
          )}
          {p.productions.some((x) => x.estimee) && <p className="mt-1 text-[11px] text-slate-500">≈ : quantité estimée selon la surface des parcelles.</p>}
        </div>
      )}

      <dl className="mt-3 divide-y divide-slate-100">
        <Info label="Culture" valeur={<span className="inline-flex items-center gap-1"><Sprout size={12} className="text-emerald-700" />{libelleCulture(p)}</span>} />
        <Info label="Type d'agriculture" valeur={p.type_agriculture ? LIBELLES_AGRICULTURE[p.type_agriculture] || p.type_agriculture : null} />
        <Info label="Tenure foncière" valeur={p.tenure_fonciere ? LIBELLES_TENURE[p.tenure_fonciere] || p.tenure_fonciere : null} />
        <Info label="Rendement observé" valeur={p.rendement_observe ? `${Number(p.rendement_observe).toLocaleString("fr-FR")} ${p.unite_rendement || ""}` : null} />
        <Info label="Campagne" valeur={[p.campagne, p.annee].filter(Boolean).join(" · ") || null} />
        <Info label="Statut" valeur={p.statut ? LIBELLES_STATUT[p.statut] || p.statut : null} />
        <Info label="Localisation" valeur={lieu || p.adresse || null} />
        <Info label="Centre GPS" valeur={p.gps_latitude != null && p.gps_longitude != null ? (
          <a className="text-emerald-700 underline-offset-2 hover:underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${p.gps_latitude}&mlon=${p.gps_longitude}#map=18/${p.gps_latitude}/${p.gps_longitude}`}>
            {p.gps_latitude.toFixed(6)}, {p.gps_longitude.toFixed(6)}
          </a>
        ) : null} />
        <Info label="Relevé le" valeur={<span className="inline-flex items-center gap-1"><CalendarDays size={12} />{dateFr(p.gps_captured_at || p.createdAt) || "—"}</span>} />
        {p.observations && <Info label="Observations" valeur={p.observations} />}
      </dl>
    </div>
  );
}
