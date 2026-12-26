"use client";

import { useEffect, useRef, useState } from "react";
import { useReactToPrint } from "react-to-print";
import { QrCodeIcon, XMarkIcon, PrinterIcon, ArrowPathIcon } from "@heroicons/react/24/outline";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { scanCarteBanque, resetScan } from "@/lib/redux/slices/bankSlice";
import { Carte, EnTeteCarte, Bouton, Alerte, AlerteDefaut, Badge, TableauCashFlow, montant, nombre, dateFr, REMBOURSEMENT } from "./ui";

const Stat = ({ label, valeur }: { label: string; valeur: React.ReactNode }) => (
  <div className="rounded-xl bg-slate-50 px-3 py-2">
    <p className="text-[11.5px] text-slate-500">{label}</p>
    <p className="text-[14px] font-semibold tabular-nums text-slate-900 notranslate">{valeur}</p>
  </div>
);

/**
 * Scan QR (ou saisie) d'une carte coopérative ou agriculteur - fiche d'aide
 * à la décision (GET /banks/bank/scan/:code, controller.banks.ts scanQr).
 * Formats acceptés : n° d'enregistrement, n° de carte, QR carte membre POS,
 * « coop:ID ». Agriculteur : seules SES coopératives sont présentées.
 */
export default function ScanCarteDecision() {
  const dispatch = useAppDispatch();
  const { scanStatus, scanResultat: r, scanError } = useAppSelector((state) => state.bank);
  const [code, setCode] = useState("");
  const [camera, setCamera] = useState(false);
  const [erreurCamera, setErreurCamera] = useState<string | null>(null);
  const scannerRef = useRef<any>(null);
  const zone = useRef<HTMLDivElement>(null);
  const imprimer = useReactToPrint({ content: () => zone.current, documentTitle: "Fiche carte" });

  useEffect(() => {
    if (!camera) return;
    let actif = true;
    setErreurCamera(null);
    import("html5-qrcode").then(({ Html5Qrcode }) => {
      if (!actif) return;
      const scanner = new Html5Qrcode("banque-qr-reader");
      scannerRef.current = scanner;
      scanner
        .start({ facingMode: "environment" }, { fps: 10, qrbox: 220 }, (texte: string) => {
          const v = texte.trim();
          setCode(v);
          setCamera(false);
          dispatch(scanCarteBanque(v));
        }, () => {})
        .catch(() => { setCamera(false); setErreurCamera("Caméra indisponible : saisissez le code imprimé sous le QR."); });
    });
    return () => {
      actif = false;
      scannerRef.current?.stop().then(() => scannerRef.current?.clear()).catch(() => {});
    };
  }, [camera, dispatch]);

  const verifier = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim()) dispatch(scanCarteBanque(code.trim()));
  };
  const effacer = () => { setCode(""); dispatch(resetScan()); };

  const agriculteur = r?.type === "agriculteur";
  const credits: any[] = agriculteur ? r?.credits_bruts || [] : [];

  return (
    <Carte>
      <EnTeteCarte icone={<QrCodeIcon className="h-5 w-5" />} titre="Scanner une carte" sousTitre="Carte coopérative ou carte agriculteur : fiche d’aide à la décision"
        droite={r ? <div className="flex gap-2"><Bouton onClick={imprimer}><PrinterIcon className="h-4 w-4" />Imprimer la fiche</Bouton><Bouton variante="fantome" onClick={effacer}><XMarkIcon className="h-4 w-4" />Effacer</Bouton></div> : null} />
      <div className="space-y-4 px-5 py-4">
        <form onSubmit={verifier} className="flex flex-col gap-2 sm:flex-row">
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="N° d’enregistrement, n° de carte ou contenu du QR"
            className="flex-1 rounded-lg border-0 px-3 py-2 text-[13.5px] ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-primary-green" />
          <div className="flex gap-2">
            <Bouton onClick={() => setCamera((v) => !v)}><QrCodeIcon className="h-4 w-4" />{camera ? "Arrêter" : "Caméra"}</Bouton>
            <Bouton type="submit" variante="primaire" disabled={!code.trim() || scanStatus === "loading"}>
              {scanStatus === "loading" ? <ArrowPathIcon className="h-4 w-4 animate-spin" /> : null}Vérifier
            </Bouton>
          </div>
        </form>
        {camera ? <div id="banque-qr-reader" className="mx-auto w-full max-w-xs overflow-hidden rounded-xl bg-slate-900" /> : null}
        {erreurCamera ? <Alerte ton="ambre">{erreurCamera}</Alerte> : null}
        {scanStatus === "failed" ? <Alerte ton="rouge" titre="Carte non reconnue">{scanError}</Alerte> : null}

        {r ? (
          <div ref={zone} className="space-y-4 print:p-6">
            {!agriculteur ? (
              <>
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-medium text-slate-500">Coopérative</p>
                    <p className="text-[17px] font-bold text-slate-900">{r.profil?.cooperative} {r.profil?.sigle ? <span className="font-medium text-slate-500">({r.profil.sigle})</span> : null}</p>
                    <p className="text-[12.5px] text-slate-500">{r.profil?.isformel ? "Formelle" : "Informelle"}{r.profil?.forme_juridique ? ` · ${r.profil.forme_juridique}` : ""} · n° {r.profil?.num_enregistrement || "—"}</p>
                  </div>
                  {r.dossier_credit ? <div className="rounded-xl bg-emerald-50 px-3 py-2 text-right"><p className="text-[11.5px] text-emerald-700">Score dossier</p><p className="text-[18px] font-bold text-emerald-800">{r.dossier_credit.score}/100 · {r.dossier_credit.classe}</p></div> : null}
                </div>
                <AlerteDefaut defaut={r.cashflow_bancable?.defaut} />
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  <Stat label="Membres actifs" valeur={`${nombre(r.membres?.membres_actifs)} (${nombre(r.membres?.pourcentage_femmes)} % femmes)`} />
                  <Stat label="Adhésions à jour" valeur={`${nombre(r.kpis?.adhesions?.membres_a_jour)} / ${nombre(r.kpis?.adhesions?.total_membres)}`} />
                  <Stat label="Ventes payées" valeur={`${nombre(r.kpis?.ventes?.count)} · ${montant(r.kpis?.ventes?.valorisation)}`} />
                  <Stat label="Approvisionnements" valeur={nombre(r.kpis?.approvisionnements?.count)} />
                  <Stat label="Digitalisation" valeur={`${nombre(r.profil?.taux_digitalisation_membres)} %`} />
                  <Stat label="Formalisation" valeur={`${nombre(r.profil?.formalisation?.score_total)} %`} />
                  <Stat label="Compte bancaire / MoMo" valeur={`${r.profil?.comptes_bancaires?.length ? "Oui" : "Non"} / ${r.profil?.compte_mobile_money_business ? "Oui" : "Non"}`} />
                  <Stat label="Crédits coop. / membres" valeur={`${nombre(r.kpis?.credits?.cooperative?.count)} / ${nombre(r.kpis?.credits?.membre?.count)}`} />
                </div>
                <div>
                  <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-slate-500">Cash flow bancable</p>
                  <TableauCashFlow cashflow={r.cashflow_bancable} />
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-medium text-slate-500">Agriculteur</p>
                    <p className="text-[17px] font-bold text-slate-900">{[r.profil?.nom, r.profil?.postnom, r.profil?.prenom].filter(Boolean).join(" ")}</p>
                    <p className="text-[12.5px] text-slate-500">{r.profil?.phone}{r.profil?.email ? ` · ${r.profil.email}` : ""}</p>
                  </div>
                  {r.credit_en_attente ? <div className="rounded-xl bg-amber-50 px-3 py-2 text-right"><p className="text-[11.5px] text-amber-700">Demande en attente</p><p className="text-[16px] font-bold text-amber-800 notranslate">{montant(r.credit_en_attente.montant, r.credit_en_attente.currency)}</p><p className="text-[11.5px] text-amber-700">sur {r.credit_en_attente.periode_remboursement} mois</p></div> : null}
                </div>
                <AlerteDefaut defaut={r.cashflow_bancable?.defaut} />
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  <Stat label="Coopératives" valeur={nombre(r.cooperatives?.length)} />
                  <Stat label="Crédits antérieurs" valeur={nombre(credits.length)} />
                  <Stat label="En défaut" valeur={nombre(credits.filter((c) => c.statut_remboursement === "defaut").length)} />
                  <Stat label="Rétributions reçues" valeur={montant(r.total_retributions_recues_cdf)} />
                </div>
                <div>
                  <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-slate-500">Cash flow bancable (toutes ses coopératives)</p>
                  <TableauCashFlow cashflow={r.cashflow_bancable} dscr={r.dscr_bancable} />
                </div>
                <div>
                  <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-slate-500">Coopératives dont il est membre</p>
                  <div className="grid gap-2 md:grid-cols-2">
                    {(r.cooperatives || []).map((c: any, i: number) => (
                      <div key={i} className="rounded-xl border border-slate-200 p-3 text-[12.5px]">
                        <p className="font-semibold text-slate-900">{c.cooperative?.cooperative || `Coopérative #${c.cooperative?.id}`}{c.est_principale ? <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-700">Principale</span> : null}</p>
                        <p className="mt-1 text-slate-500">Membre {c.statut_membre || "—"} depuis {dateFr(c.date_adhesion)} · cotisation {c.cotisation_a_jour ? "à jour" : "non à jour"}</p>
                        <p className="text-slate-500">{c.saisons?.length ?? 0} saison(s) livrée(s) · revenu net {montant(c.cashflow?.total_revenus_net)} · dépenses {montant(c.cashflow?.total_depenses)}</p>
                      </div>
                    ))}
                  </div>
                </div>
                {credits.length ? (
                  <div>
                    <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-slate-500">Historique de crédit</p>
                    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {credits.map((c) => (
                        <li key={c.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-[12.5px]">
                          <span className="font-medium tabular-nums notranslate">{montant(c.montant, c.currency)}</span>
                          <span className="min-w-0 flex-1 truncate text-slate-500">{c.motif || "—"}</span>
                          {c.statut_remboursement ? <span className="text-slate-500">{REMBOURSEMENT[c.statut_remboursement]}</span> : null}
                          <Badge status={c.status} />
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : null}
      </div>
    </Carte>
  );
}
