"use client";

import { useMemo, useRef } from "react";
import { useReactToPrint } from "react-to-print";
import { ArrowDownTrayIcon, PrinterIcon, DocumentTextIcon, MagnifyingGlassIcon, XMarkIcon, ChevronUpDownIcon } from "@heroicons/react/24/outline";
import type { FiltresBanque } from "@/lib/redux/slices/bankSlice";
import { Carte, Badge, PastilleDscr, Bouton, Vide, STATUTS, ORDRE_STATUTS, montant, dateFr, dateCredit, demandeur, nomCoop, reference } from "./ui";
import { exporterListeExcel, exporterListePDF } from "./exports";

const TRIS: [string, string][] = [["date", "Date"], ["montant", "Montant"], ["statut", "Statut"], ["cooperative", "Coopérative"], ["membre", "Membre"], ["dscr", "DSCR"]];
const champ = "w-full min-w-0 rounded-lg border-0 bg-white py-2 pl-3 pr-8 text-[13px] text-slate-800 ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-primary-green";

/**
 * Dossiers de crédit adressés à la banque : filtres coopérative / membre /
 * statut / type / devise / recherche, tri, impression et exports sur la
 * liste affichée (filtrée et triée côté serveur).
 */
export default function ListeDossiersBanque({ rows, totalVisibles, options, filtres, setFiltres, comptes, loading, banque, dashboard, onOuvrir }: {
  rows: any[]; totalVisibles: number; options: { cooperatives: any[]; membres: any[] }; filtres: FiltresBanque; setFiltres: (f: FiltresBanque) => void;
  comptes: Record<string, number>; loading: boolean; banque?: string; dashboard?: any; onOuvrir: (id: number) => void;
}) {
  const zone = useRef<HTMLDivElement>(null);
  const imprimer = useReactToPrint({ content: () => zone.current, documentTitle: `Demandes de crédit - ${banque || ""}` });
  const maj = (p: Partial<FiltresBanque>) => setFiltres({ ...filtres, ...p });

  const membres = useMemo(() => (filtres.id_cooperative ? options.membres.filter((m) => String(m.id_cooperative) === filtres.id_cooperative) : options.membres), [options.membres, filtres.id_cooperative]);
  const totaux = useMemo(() => rows.reduce((t, c) => { t[c.currency === "USD" ? "USD" : "CDF"] += Number(c.montant) || 0; return t; }, { CDF: 0, USD: 0 } as Record<string, number>), [rows]);

  const libelleFiltres = [
    filtres.status !== undefined && filtres.status !== "" ? `statut ${STATUTS[Number(filtres.status)]?.label}` : "",
    filtres.id_cooperative ? `coopérative ${options.cooperatives.find((c) => String(c.id) === filtres.id_cooperative)?.nom || ""}` : "",
    filtres.id_membre ? `membre ${options.membres.find((m) => String(m.id) === filtres.id_membre)?.nom || ""}` : "",
    filtres.type_credit ? `type ${filtres.type_credit === "cooperative" ? "coopérative" : "membre"}` : "",
    filtres.devise ? `devise ${filtres.devise}` : "",
    filtres.q ? `recherche « ${filtres.q} »` : "",
  ].filter(Boolean).join(", ");
  const actifs = !!libelleFiltres;

  return (
    <Carte>
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
        <div className="min-w-0 sm:flex-1">
          <h2 className="text-[15px] font-semibold text-slate-900">Demandes de crédit</h2>
          <p className="text-[12.5px] text-slate-500">{rows.length} affiché(s) sur {totalVisibles} dossier(s) adressé(s) à votre banque</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Bouton onClick={imprimer} disabled={!rows.length}><PrinterIcon className="h-4 w-4" />Imprimer</Bouton>
          <Bouton onClick={() => exporterListePDF({ rows, banque, filtres: libelleFiltres })} disabled={!rows.length}><DocumentTextIcon className="h-4 w-4" />PDF</Bouton>
          <Bouton onClick={() => exporterListeExcel({ rows, banque, filtres: libelleFiltres, dashboard })} disabled={!rows.length}><ArrowDownTrayIcon className="h-4 w-4" />Excel</Bouton>
        </div>
      </div>

      {/* Statuts */}
      <div className="flex gap-1 overflow-x-auto border-b border-slate-100 px-3 print:hidden">
        {[["", "Tous", comptes.tous], ...ORDRE_STATUTS.map((s) => [String(s), STATUTS[s].label, comptes[s]])].map(([v, l, nb]) => {
          const actif = (filtres.status ?? "") === v;
          return (
            <button key={String(v)} onClick={() => maj({ status: String(v) })}
              className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-[13px] font-medium transition ${actif ? "border-primary-green text-primary-green" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
              {l}<span className={`rounded-full px-1.5 text-[11px] tabular-nums ${actif ? "bg-emerald-50 text-primary-green" : "bg-slate-100 text-slate-500"}`}>{nb ?? 0}</span>
            </button>
          );
        })}
      </div>

      {/* Filtres */}
      <div className="grid gap-2 px-5 py-3 sm:grid-cols-2 lg:grid-cols-6 print:hidden">
        <label className="relative lg:col-span-2">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={filtres.q || ""} onChange={(e) => maj({ q: e.target.value })} placeholder="Référence, demandeur, motif, campagne…"
            className="w-full rounded-lg border-0 py-2 pl-9 pr-3 text-[13px] ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-primary-green" />
        </label>
        <select aria-label="Coopérative" className={champ} value={filtres.id_cooperative || ""} onChange={(e) => maj({ id_cooperative: e.target.value, id_membre: "" })}>
          <option value="">Toutes les coopératives</option>
          {options.cooperatives.map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.nb})</option>)}
        </select>
        <select aria-label="Membre" className={champ} value={filtres.id_membre || ""} onChange={(e) => maj({ id_membre: e.target.value })}>
          <option value="">Tous les membres</option>
          {membres.map((m) => <option key={m.id} value={m.id}>{m.nom} ({m.nb})</option>)}
        </select>
        <select aria-label="Type" className={champ} value={filtres.type_credit || ""} onChange={(e) => maj({ type_credit: e.target.value })}>
          <option value="">Tous les types</option>
          <option value="member">Crédit membre</option>
          <option value="cooperative">Crédit coopérative</option>
        </select>
        <div className="flex min-w-0 gap-2">
          <select aria-label="Tri" className={`${champ} flex-1`} value={filtres.tri || "date"} onChange={(e) => maj({ tri: e.target.value })}>
            {TRIS.map(([v, l]) => <option key={v} value={v}>Trier : {l}</option>)}
          </select>
          <button title={filtres.ordre === "asc" ? "Croissant" : "Décroissant"} onClick={() => maj({ ordre: filtres.ordre === "asc" ? "desc" : "asc" })}
            className="rounded-lg px-2 text-slate-600 ring-1 ring-inset ring-slate-300 hover:bg-slate-50">
            <ChevronUpDownIcon className={`h-4 w-4 ${filtres.ordre === "asc" ? "rotate-180" : ""}`} />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-6">
          {["", "CDF", "USD"].map((d) => (
            <button key={d} onClick={() => maj({ devise: d })} className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-medium ring-1 ring-inset ${(filtres.devise || "") === d ? "bg-slate-900 text-white ring-slate-900" : "text-slate-600 ring-slate-300 hover:bg-slate-50"}`}>{d || "Toutes devises"}</button>
          ))}
          {actifs ? (
            <button onClick={() => setFiltres({ tri: filtres.tri, ordre: filtres.ordre })} className="ml-auto inline-flex items-center gap-1 whitespace-nowrap text-[12.5px] font-medium text-slate-500 hover:text-slate-800">
              <XMarkIcon className="h-4 w-4" />Effacer les filtres
            </button>
          ) : null}
        </div>
      </div>

      <div ref={zone} className="print:p-6">
        <div className="hidden print:block">
          <h1 className="text-lg font-bold">Demandes de crédit - {banque}</h1>
          <p className="mb-3 text-[11px]">Imprimé le {new Date().toLocaleString("fr-FR")} · {rows.length} dossier(s) · Filtres : {libelleFiltres || "aucun"}</p>
        </div>
        {loading && !rows.length ? (
          <div className="space-y-2 px-5 py-6">{[0, 1, 2, 3].map((i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-100" />)}</div>
        ) : !rows.length ? (
          <Vide titre="Aucun dossier ne correspond" texte={actifs ? "Modifiez ou effacez les filtres pour voir d’autres dossiers." : "Aucune demande de crédit ne vous a encore été adressée."} />
        ) : (
          <>
            {/* Tableau (écran large et impression) */}
            <div className="hidden overflow-x-auto md:block print:block">
              <table className="w-full text-[13px]">
                <thead className="bg-slate-50 text-left text-[12px] text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Dossier</th>
                    <th className="px-3 py-2.5 font-medium">Demandeur</th>
                    <th className="px-3 py-2.5 font-medium">Coopérative</th>
                    <th className="px-3 py-2.5 text-right font-medium">Montant</th>
                    <th className="px-3 py-2.5 font-medium">Durée</th>
                    <th className="px-3 py-2.5 font-medium">DSCR</th>
                    <th className="px-5 py-2.5 font-medium">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((c) => (
                    <tr key={c.id} onClick={() => onOuvrir(c.id)} className="cursor-pointer transition hover:bg-emerald-50/40">
                      <td className="px-5 py-3">
                        <p className="font-semibold text-slate-900">{reference(c)}</p>
                        <p className="text-[11.5px] text-slate-500">{dateFr(dateCredit(c))}</p>
                      </td>
                      <td className="max-w-[200px] px-3 py-3">
                        <p className="truncate font-medium text-slate-800">{demandeur(c)}</p>
                        <p className="text-[11.5px] text-slate-500">{c.type_credit === "cooperative" ? "Crédit coopérative" : "Crédit membre"}</p>
                      </td>
                      <td className="max-w-[180px] truncate px-3 py-3 text-slate-600">{nomCoop(c) || "—"}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-slate-900 notranslate">{montant(c.montant, c.currency)}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-600">{c.periode_remboursement} mois{c.campagne ? <span className="block text-[11.5px] text-slate-400">{c.campagne} {c.annee || ""}</span> : null}</td>
                      <td className="px-3 py-3"><PastilleDscr valeur={c.dscr_snapshot} /></td>
                      <td className="px-5 py-3"><Badge status={c.status} /></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 text-[13px] font-semibold">
                    <td className="px-5 py-3" colSpan={3}>Total des {rows.length} dossier(s) affichés</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums notranslate">{montant(totaux.CDF)}{totaux.USD ? <span className="block">{montant(totaux.USD, "USD")}</span> : null}</td>
                    <td colSpan={3} />
                  </tr>
                </tfoot>
              </table>
            </div>
            {/* Cartes (mobile) */}
            <ul className="divide-y divide-slate-100 md:hidden print:hidden">
              {rows.map((c) => (
                <li key={c.id}>
                  <button onClick={() => onOuvrir(c.id)} className="w-full px-5 py-3 text-left active:bg-slate-50">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">{demandeur(c)}</p>
                        <p className="truncate text-[12px] text-slate-500">{reference(c)} · {nomCoop(c) || "—"}</p>
                      </div>
                      <Badge status={c.status} />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[12.5px]">
                      <span className="font-semibold tabular-nums text-slate-900 notranslate">{montant(c.montant, c.currency)}</span>
                      <span className="text-slate-500">{c.periode_remboursement} mois · {dateFr(dateCredit(c))}</span>
                    </div>
                    {c.dscr_snapshot != null ? <div className="mt-1.5"><PastilleDscr valeur={c.dscr_snapshot} /></div> : null}
                  </button>
                </li>
              ))}
              <li className="px-5 py-3 text-[12.5px] font-semibold text-slate-700 notranslate">Total : {montant(totaux.CDF)}{totaux.USD ? ` + ${montant(totaux.USD, "USD")}` : ""}</li>
            </ul>
          </>
        )}
      </div>
    </Carte>
  );
}
