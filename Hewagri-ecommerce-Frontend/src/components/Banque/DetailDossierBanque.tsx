"use client";

import { useEffect, useRef, useState } from "react";
import { useReactToPrint } from "react-to-print";
import { XMarkIcon, PrinterIcon, DocumentTextIcon, CheckCircleIcon, MagnifyingGlassCircleIcon, XCircleIcon } from "@heroicons/react/24/outline";
import { Badge, Bouton, Alerte, TableauCashFlow, STATUTS, REMBOURSEMENT, montant, dateFr, dateCredit, reference, nombre, motifLisible } from "./ui";
import { exporterDossierPDF } from "./exports";
import { Ligne, Bloc, SyntheseDecision, ProfilMembre, ProfilCooperative, Adhesions, Production, StockVentes, Encaissements, Remboursement, DscrIndicatif, ScoreDetaille, Formalisation, AnalyseSaisons, Parcelles, Garanties, Risques, Echeancier } from "./AnalyseDossier";
import { PiecesJointes } from "./PiecesJointes";

const SECTIONS_MEMBRE = [["synthese", "Synthèse"], ["demandeur", "Demandeur"], ["demande", "Demande"], ["production", "Production"], ["saisons", "Saisons"], ["cashflow", "Cash flow"], ["historique", "Historique"], ["risques", "Risques"], ["score", "Score"], ["pieces", "Pièces jointes"]];
const SECTIONS_COOP = [["synthese", "Synthèse"], ["demandeur", "Coopérative"], ["formalisation", "Formalisation"], ["demande", "Demande"], ["production", "Production"], ["saisons", "Saisons"], ["activite", "Stock et ventes"], ["cashflow", "Cash flow"], ["historique", "Historique"], ["risques", "Risques"], ["score", "Score"], ["pieces", "Pièces jointes"]];

/**
 * Détail complet d'un dossier (GET /credits/banque/credit/:id) et décision
 * bancaire (PUT /credits/banque/credit/:id/decision).
 */
export default function DetailDossierBanque({ detail, statut, erreur, banque, enCours, messageAction, onFermer, onDecider }: {
  detail: any; statut: string; erreur: string | null; banque?: string; enCours: boolean; messageAction: string | null;
  onFermer: () => void; onDecider: (state: 1 | 2 | 3, motif?: string) => void;
}) {
  const zone = useRef<HTMLDivElement>(null);
  const imprimer = useReactToPrint({ content: () => zone.current, documentTitle: `Dossier ${reference(detail?.credit)}` });
  const [choix, setChoix] = useState<1 | 2 | 3 | null>(null);
  const [motif, setMotif] = useState("");

  useEffect(() => { setChoix(null); setMotif(""); }, [detail?.credit?.id, detail?.credit?.status]);
  useEffect(() => {
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", echap);
    return () => window.removeEventListener("keydown", echap);
  }, [onFermer]);

  const c = detail?.credit || {};
  const d = detail?.demandeur || {};
  const histo: any[] = detail?.historique?.credits || [];
  const defauts = histo.filter((h) => h.statut_remboursement === "defaut").length;
  const estCoop = d.type === "cooperative" || c.type_credit === "cooperative";
  const LIB_DECISION: Record<number, string> = { 1: "Valider ce crédit", 2: "Mettre en examen", 3: "Rejeter la demande" };

  return (
    <div className="fixed inset-0 z-50 flex justify-end print:static" role="dialog" aria-modal="true" aria-label="Détail du dossier">
      <button aria-label="Fermer" onClick={onFermer} className="absolute inset-0 bg-slate-900/40 print:hidden" />
      <div className="relative flex h-full w-full max-w-3xl flex-col bg-slate-50 shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-200 bg-white px-5 py-4">
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium text-slate-500">Dossier de crédit</p>
            <h2 className="truncate text-[17px] font-bold text-slate-900">{detail ? `${reference(c)} · ${d.nom || ""}` : "Chargement…"}</h2>
          </div>
          {detail ? (
            <>
              <Bouton onClick={imprimer}><PrinterIcon className="h-4 w-4" /><span className="hidden sm:inline">Imprimer</span></Bouton>
              <Bouton onClick={() => exporterDossierPDF({ detail, banque })}><DocumentTextIcon className="h-4 w-4" /><span className="hidden sm:inline">PDF</span></Bouton>
            </>
          ) : null}
          <button onClick={onFermer} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Fermer le détail"><XMarkIcon className="h-5 w-5" /></button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {statut === "loading" && !detail ? (
            <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-white" />)}</div>
          ) : erreur ? (
            <div className="p-5"><Alerte ton="rouge" titre="Dossier indisponible">{erreur}</Alerte></div>
          ) : detail ? (
            <div ref={zone} className="space-y-4 p-5 print:p-8">
              <div className="hidden print:block">
                <h1 className="text-xl font-bold">Dossier {reference(c)} - {banque}</h1>
                <p className="text-[11px]">Imprimé le {new Date().toLocaleString("fr-FR")}</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[12.5px] text-slate-500">Montant demandé</p>
                    <p className="text-[28px] font-bold leading-tight tabular-nums text-slate-900 notranslate">{montant(c.montant, c.currency)}</p>
                    <p className="mt-1 text-[13px] text-slate-600">sur {c.periode_remboursement} mois{c.campagne ? ` · campagne ${c.campagne} ${c.annee || ""}` : ""} · demandé le {dateFr(dateCredit(c))}</p>
                    <p className="mt-0.5 text-[12px] text-slate-500">{estCoop ? "Crédit coopérative" : "Crédit membre"}{c.currency === "USD" && detail.montant_cdf ? ` · ≈ ${montant(detail.montant_cdf)} au taux de ${nombre(detail.taux_change)} CDF/USD` : ""}</p>
                  </div>
                  <Badge status={c.status} />
                </div>
                {c.status === 1 ? (
                  <p className="mt-3 text-[12.5px] text-emerald-700">Validé le {dateFr(c.date_validation)} · échéance {dateFr(c.date_echeance)} · remboursement {REMBOURSEMENT[c.statut_remboursement] || "—"}{c.__tbl_ecom_bank?.bank ? ` · par ${c.__tbl_ecom_bank.bank}` : ""}</p>
                ) : null}
              </div>

              {defauts > 0 ? <Alerte ton="rouge" titre="Antécédent de défaut">{defauts} crédit(s) antérieur(s) de ce demandeur sont déclarés en défaut.</Alerte> : null}
              {detail.dscr?.niveau === "tendu" ? <Alerte ton="ambre" titre="DSCR tendu">Le cash flow de la saison couvre mal les échéances de ce crédit (DSCR {nombre(detail.dscr.valeur, 2)}).</Alerte> : null}

              <nav className="flex flex-wrap gap-1.5 print:hidden" aria-label="Sections du dossier">
                {(estCoop ? SECTIONS_COOP : SECTIONS_MEMBRE).map(([id, l]) => (
                  <a key={id} href={`#${id}`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }); }}
                    className="rounded-full bg-white px-3 py-1 text-[12px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200 hover:text-primary-green hover:ring-primary-green">{l}</a>
                ))}
              </nav>

              <SyntheseDecision detail={detail} />

              {estCoop ? <ProfilCooperative d={d} /> : <ProfilMembre d={d} coopDossier={c.__tbl_ecom_cooperative?.cooperative} />}
              {estCoop ? <Formalisation f={detail.formalisation} /> : <Adhesions adhesions={d.adhesions} />}
              {!estCoop ? <Parcelles parcelles={detail.parcelles} /> : null}

              <Bloc id="demande" titre="Objet, garanties et échéancier">
                <dl>
                  <Ligne label="Objet du crédit">{motifLisible(c)}</Ligne>
                  {c.motif_autre ? <Ligne label="Précision">{c.motif_autre}</Ligne> : null}
                  <Ligne label="Durée">{`${c.periode_remboursement} mois${c.campagne ? ` · campagne ${c.campagne} ${c.annee || ""}` : ""}`}</Ligne>
                  <Ligne label="Banques ciblées">{Array.isArray(c.banques_cibles) && c.banques_cibles.length ? `${c.banques_cibles.length} banque(s) choisie(s)` : "Toutes les banques partenaires"}</Ligne>
                </dl>
                <div className="mt-3 space-y-4">
                  <Garanties g={detail.garanties} montantCdf={detail.montant_cdf} />
                  <Echeancier e={detail.echeancier} debut={detail.echeancier_debut} />
                </div>
              </Bloc>

              <Production p={detail.production} cooperative={estCoop} />
              <AnalyseSaisons t={detail.saisons} mois={detail.production?.par_mois} cooperative={estCoop} />
              {estCoop ? <StockVentes stock={detail.stock} ventes={detail.ventes} /> : null}
              {estCoop ? <Encaissements e={detail.encaissements} /> : null}

              <Bloc id="cashflow" titre="Cash flow bancable et DSCR" sousTitre={detail.cashflow_source === "calcul_du_jour" ? "Calculé aujourd’hui sur les montants réellement enregistrés." : detail.cashflow_source === "demande" ? "Figé au moment de la demande." : undefined}>
                <TableauCashFlow cashflow={detail.cashflow_bancable} dscr={detail.dscr} />
                <DscrIndicatif dscr={detail.dscr_indicatif} />
                {!estCoop && detail.depenses ? (
                  <p className="mt-2 text-[12px] text-slate-500">Dépenses de production déclarées : {detail.depenses.nombre ? `${detail.depenses.nombre} ligne(s), ${montant(detail.depenses.total_cdf)}` : "aucune"}.</p>
                ) : null}
              </Bloc>

              <Bloc id="historique" titre={`Historique de crédit (${histo.length})`}>
                <div className="mb-3 space-y-3">
                  <Remboursement r={detail.remboursement} titre={estCoop ? "Crédits de la coopérative" : "Comportement de remboursement"} />
                  {estCoop ? <Remboursement r={detail.remboursement_membres} titre="Crédits des membres de la coopérative" /> : null}
                </div>
                {histo.length ? (
                  <>
                    <ul className="divide-y divide-slate-100">
                      {histo.map((h) => (
                        <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-[12.5px]">
                          <span className="font-semibold text-slate-800">{reference(h)}</span>
                          <span className="text-slate-500">{dateFr(h.date)}</span>
                          <span className="font-medium tabular-nums notranslate">{montant(h.montant, h.currency)}</span>
                          {h.motif ? <span className="min-w-0 truncate text-slate-500">{motifLisible(h)}</span> : null}
                          <span className="ml-auto flex items-center gap-2">
                            {h.statut_remboursement ? <span className="text-slate-500">{REMBOURSEMENT[h.statut_remboursement]}{h.retard_max_jours ? ` · ${h.retard_max_jours} j de retard` : ""}</span> : null}
                            <Badge status={h.status} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : <p className="text-[12.5px] text-slate-500">Aucune autre demande de crédit : première demande de ce demandeur.</p>}
              </Bloc>

              <Risques risques={detail.risques} />
              <ScoreDetaille s={detail.synthese} confiance={detail.confiance} />
              <PiecesJointes idCredit={c.id} pieces={detail.pieces_jointes || []} />
            </div>
          ) : null}
        </div>

        {detail && detail.decision_possible ? (
          <div className="border-t border-slate-200 bg-white px-5 py-4 print:hidden">
            {messageAction ? <div className="mb-3"><Alerte ton="rouge">{messageAction}</Alerte></div> : null}
            {choix ? (
              <div className="space-y-3">
                <p className="text-[13px] font-semibold text-slate-800">{LIB_DECISION[choix]} pour {montant(c.montant, c.currency)} ?</p>
                {choix === 3 ? (
                  <textarea value={motif} onChange={(e) => setMotif(e.target.value)} rows={2} placeholder="Motif du rejet (obligatoire, transmis au demandeur par SMS)"
                    className="w-full rounded-lg border-0 px-3 py-2 text-[13px] ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-rose-500" />
                ) : choix === 1 ? <p className="text-[12.5px] text-slate-500">Le suivi du remboursement démarre aujourd’hui ; échéance dans {c.periode_remboursement} mois. Le demandeur est prévenu par SMS.</p> : null}
                <div className="flex justify-end gap-2">
                  <Bouton variante="fantome" onClick={() => setChoix(null)} disabled={enCours}>Annuler</Bouton>
                  <Bouton variante={choix === 3 ? "danger" : "primaire"} disabled={enCours || (choix === 3 && motif.trim().length < 3)} onClick={() => onDecider(choix, choix === 3 ? motif.trim() : undefined)}>
                    {enCours ? "Enregistrement…" : "Confirmer"}
                  </Bouton>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <p className="mr-auto text-[12.5px] text-slate-500">Statut actuel : {STATUTS[c.status]?.label}</p>
                {c.status !== 2 ? <Bouton onClick={() => setChoix(2)}><MagnifyingGlassCircleIcon className="h-4 w-4" />Mettre en examen</Bouton> : null}
                <Bouton variante="danger" onClick={() => setChoix(3)}><XCircleIcon className="h-4 w-4" />Rejeter</Bouton>
                <Bouton variante="primaire" onClick={() => setChoix(1)}><CheckCircleIcon className="h-4 w-4" />Valider</Bouton>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
