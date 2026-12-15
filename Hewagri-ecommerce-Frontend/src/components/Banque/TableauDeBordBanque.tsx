"use client";

import { Carte, EnTeteCarte, Kpi, Alerte, STATUTS, ORDRE_STATUTS, montant, nombre, Vide } from "./ui";

const CLE_STATUT: Record<number, string> = { 0: "en_attente", 2: "en_examen", 1: "validee", 3: "rejetee" };

/**
 * Tableau de bord de la banque : données de GET /credits/banque/dashboard
 * (helper.espacebanque.ts syntheseBanque).
 */
export default function TableauDeBordBanque({ dashboard, onFiltrer }: { dashboard: any; onFiltrer: (f: { status?: string; id_cooperative?: string }) => void }) {
  if (!dashboard) return null;
  const parStatut = dashboard.montants_par_statut || {};
  const total = dashboard.total || 0;
  const aTraiterCDF = dashboard.montants_a_traiter?.CDF || 0;
  const aTraiterUSD = dashboard.montants_a_traiter?.USD || 0;
  const r = dashboard.remboursement || {};
  const coops: any[] = dashboard.par_cooperative || [];

  return (
    <div className="space-y-4">
      {dashboard.a_traiter > 0 ? (
        <Alerte ton="ambre" titre={`${dashboard.a_traiter} dossier(s) attendent votre décision`}>
          {montant(aTraiterCDF)}{aTraiterUSD ? ` + ${montant(aTraiterUSD, "USD")}` : ""} demandés.
          {dashboard.dscr?.a_risque_a_traiter ? ` Dont ${dashboard.dscr.a_risque_a_traiter} avec un DSCR tendu (< 1,1).` : ""}{" "}
          <button className="font-semibold underline underline-offset-2" onClick={() => onFiltrer({ status: "0" })}>Voir les dossiers en attente</button>
        </Alerte>
      ) : null}
      {r.en_retard > 0 ? (
        <Alerte ton="rouge" titre={`${r.en_retard} crédit(s) validé(s) ont dépassé leur échéance`}>Le remboursement est toujours déclaré « en cours » après la date d’échéance.</Alerte>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Dossiers reçus" valeur={nombre(total)} detail={`${nombre(dashboard.nouveaux_ce_mois)} ce mois-ci`} />
        <Kpi label="À traiter" ton="ambre" valeur={nombre(dashboard.a_traiter)} detail={`${nombre(parStatut.en_attente?.nombre)} en attente · ${nombre(parStatut.en_examen?.nombre)} en examen`} />
        <Kpi label="Montant validé" ton="vert" valeur={montant(dashboard.montants_valides?.CDF)} detail={dashboard.montants_valides?.USD ? `+ ${montant(dashboard.montants_valides.USD, "USD")}` : `${nombre(parStatut.validee?.nombre)} crédit(s) validé(s)`} />
        <Kpi label="Taux d’acceptation" ton="bleu" valeur={dashboard.taux_acceptation_pct == null ? "—" : `${nombre(dashboard.taux_acceptation_pct, 1)} %`}
          detail={dashboard.dscr?.moyen != null ? `DSCR moyen ${nombre(dashboard.dscr.moyen, 2)} (${dashboard.dscr.dossiers_avec_dscr} dossiers)` : "Aucun DSCR calculé"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Carte className="lg:col-span-2">
          <EnTeteCarte titre="Répartition par statut" sousTitre="Nombre de dossiers et montants demandés" />
          <div className="space-y-3 px-5 py-4">
            {total ? (
              <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100">
                {ORDRE_STATUTS.map((s) => {
                  const n = parStatut[CLE_STATUT[s]]?.nombre || 0;
                  return n ? <div key={s} className={`${STATUTS[s].point} border-r-2 border-white last:border-r-0`} style={{ width: `${(n / total) * 100}%` }} title={`${STATUTS[s].label} : ${n}`} /> : null;
                })}
              </div>
            ) : null}
            <ul className="divide-y divide-slate-100">
              {ORDRE_STATUTS.map((s) => {
                const d = parStatut[CLE_STATUT[s]] || {};
                return (
                  <li key={s}>
                    <button onClick={() => onFiltrer({ status: String(s) })} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-slate-50">
                      <span className={`h-2.5 w-2.5 rounded-full ${STATUTS[s].point}`} />
                      <span className="flex-1 text-[13px] text-slate-700">{STATUTS[s].label}</span>
                      <span className="text-right text-[12.5px] tabular-nums text-slate-500 notranslate">{montant(d.CDF)}{d.USD ? ` · ${montant(d.USD, "USD")}` : ""}</span>
                      <span className="w-8 text-right text-[13px] font-semibold tabular-nums text-slate-900">{d.nombre || 0}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center">
              {[["En cours", r.en_cours, "text-slate-900"], ["Soldés", r.solde, "text-emerald-700"], ["En défaut", r.defaut, "text-rose-700"]].map(([l, v, c]) => (
                <div key={l as string}><p className={`text-[16px] font-bold tabular-nums ${c}`}>{nombre(v)}</p><p className="text-[11.5px] text-slate-500">{l}</p></div>
              ))}
            </div>
          </div>
        </Carte>

        <Carte className="lg:col-span-3">
          <EnTeteCarte titre="Par coopérative" sousTitre="Dossiers adressés à votre banque, classés par urgence" />
          {coops.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead className="text-left text-[12px] text-slate-500">
                  <tr className="border-b border-slate-100">
                    <th className="px-5 py-2 font-medium">Coopérative</th>
                    <th className="px-3 py-2 text-right font-medium">Dossiers</th>
                    <th className="px-3 py-2 text-right font-medium">À traiter</th>
                    <th className="px-5 py-2 text-right font-medium">Validé</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {coops.slice(0, 8).map((c) => (
                    <tr key={c.id} className="cursor-pointer hover:bg-slate-50" onClick={() => onFiltrer({ id_cooperative: String(c.id) })}>
                      <td className="max-w-[220px] truncate px-5 py-2.5 font-medium text-slate-800">{c.nom}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{c.total}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{c.a_traiter ? <span className="font-semibold text-amber-700">{c.a_traiter}</span> : <span className="text-slate-400">0</span>}</td>
                      <td className="px-5 py-2.5 text-right tabular-nums text-slate-700 notranslate">{c.CDF ? montant(c.CDF) : ""}{c.CDF && c.USD ? " · " : ""}{c.USD ? montant(c.USD, "USD") : ""}{!c.CDF && !c.USD ? "—" : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {coops.length > 8 ? <p className="px-5 py-2 text-[12px] text-slate-500">+ {coops.length - 8} autre(s) coopérative(s) : utilisez le filtre de la liste.</p> : null}
            </div>
          ) : <Vide titre="Aucune coopérative" texte="Aucune demande de crédit ne vous a encore été adressée." />}
        </Carte>
      </div>
    </div>
  );
}
