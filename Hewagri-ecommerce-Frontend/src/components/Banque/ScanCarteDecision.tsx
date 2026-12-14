"use client";

import { useEffect, useRef, useState } from "react";
import { QrCodeIcon } from "@heroicons/react/24/solid";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { scanCarteBanque, resetScan } from "@/lib/redux/slices/bankSlice";

const LIBELLE_NIVEAU: Record<string, string> = {
  solide: "Solide",
  modere: "Modéré",
  tendu: "Tendu",
};
const COULEUR_NIVEAU: Record<string, string> = {
  solide: "text-green-700",
  modere: "text-amber-600",
  tendu: "text-red-600",
};

/**
 * Analyse Financière, Dépenses de la Saison & Cash Flow BANCABLE - voir
 * helper.cashflowbancable.ts (backend). DISTINCT du Cash Flow "Agricole &
 * Coopératif" général (helper.cashflowengine.ts) : décaissements détaillés
 * par poste/nature, aucun double comptage encaissements/rétributions.
 */
function CashFlowPanel({ cashflow, dscr }: { cashflow: any; dscr?: any }) {
  if (!cashflow) return null;
  const postes: string[] = Array.from(
    new Set((cashflow.par_saison || []).flatMap((s: any) => Object.keys(s.decaissements_detail_cdf || {})))
  );
  return (
    <div className="border border-black/10 rounded-md p-3 mt-2 space-y-2">
      <p className="font-semibold">Analyse financière, dépenses de la saison &amp; Cash Flow</p>
      <table className="w-full text-[11px]">
        <thead>
          <tr className="text-left text-black/50">
            <th className="pr-2">Saison</th>
            <th className="pr-2">Encaissements</th>
            {postes.map((p) => <th key={p} className="pr-2">{p}</th>)}
            <th className="pr-2">Net</th>
            <th>Marge</th>
          </tr>
        </thead>
        <tbody>
          {(cashflow.par_saison || []).map((s: any) => (
            <tr key={s.saison}>
              <td className="pr-2">{s.saison}</td>
              <td className="pr-2 notranslate">{s.encaissements_cdf} CDF</td>
              {postes.map((p) => <td key={p} className="pr-2 notranslate">{s.decaissements_detail_cdf?.[p] ?? 0} CDF</td>)}
              <td className={`pr-2 notranslate ${s.cash_flow_net_cdf < 0 ? "text-red-600" : ""}`}>{s.cash_flow_net_cdf} CDF</td>
              <td className="notranslate">{s.marge_saisonniere_pct}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="notranslate">
        Cash Flow Net cumulé : <span className="font-semibold">{cashflow.cash_flow_net_cumule_cdf} CDF</span> (~{cashflow.cash_flow_net_cumule_usd} USD)
      </p>
      <p className="notranslate">
        Cash Flow Net moyen par saison : {cashflow.cash_flow_net_moyen_par_saison_cdf} CDF (~{cashflow.cash_flow_net_moyen_par_saison_usd} USD)
      </p>
      {dscr && (
        <p>
          DSCR : <span className="font-semibold notranslate">{dscr.dscr}</span> ·{" "}
          <span className={`font-semibold ${COULEUR_NIVEAU[dscr.niveau] || ""}`}>{LIBELLE_NIVEAU[dscr.niveau] || dscr.niveau}</span>
        </p>
      )}
    </div>
  );
}

/**
 * Scan QR (ou saisie manuelle de secours) d'une carte coopérative ou
 * agriculteur - fiche d'aide à la décision de crédit, voir
 * controller.banks.ts scanQr(). Même lib de scan que CardPinLogin.tsx
 * (html5-qrcode).
 */
export default function ScanCarteDecision() {
  const dispatch = useAppDispatch();
  const { scanStatus, scanResultat, scanError } = useAppSelector((state) => state.bank);
  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const scannerRef = useRef<any>(null);

  useEffect(() => {
    if (!scanning) return;
    let actif = true;
    import("html5-qrcode").then(({ Html5Qrcode }) => {
      if (!actif) return;
      const scanner = new Html5Qrcode("banque-qr-reader");
      scannerRef.current = scanner;
      scanner
        .start(
          { facingMode: "environment" },
          { fps: 10, qrbox: 220 },
          (decodedText: string) => {
            setCode(decodedText.trim());
            setScanning(false);
          },
          () => {}
        )
        .catch(() => setScanning(false));
    });
    return () => {
      actif = false;
      scannerRef.current?.stop().then(() => scannerRef.current?.clear()).catch(() => {});
    };
  }, [scanning]);

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    dispatch(scanCarteBanque(code.trim()));
  };

  const resultat = scanResultat;
  const estAgriculteur = resultat?.type === "agriculteur";
  const estCooperative = resultat && !estAgriculteur;

  return (
    <div className="border border-black/10 rounded-lg p-4 space-y-4">
      <h2 className="font-semibold text-lg">Scanner une carte (coopérative / agriculteur)</h2>

      <form onSubmit={handleScanSubmit} className="flex gap-2">
        <input
          type="text"
          placeholder="Saisir le code de la carte (ou scanner)"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="flex-1 border border-black/10 rounded-md px-3 py-1.5 text-[14px]"
        />
        <button
          type="button"
          onClick={() => setScanning((s) => !s)}
          className="flex items-center gap-1 rounded-md bg-secondary-green px-3 py-1.5 text-white text-[13px] font-semibold hover:bg-primary-green"
        >
          <QrCodeIcon className="w-5 h-5" />
          {scanning ? "Arrêter" : "Scanner"}
        </button>
        <button
          type="submit"
          className="rounded-md bg-primary-green px-3 py-1.5 text-white text-[13px] font-semibold hover:bg-secondary-green"
        >
          Rechercher
        </button>
      </form>

      {scanning && <div id="banque-qr-reader" className="w-full max-w-xs rounded-md overflow-hidden" />}

      {scanStatus === "loading" && <p className="text-black/60">Recherche en cours...</p>}
      {scanStatus === "failed" && <p className="text-red-600">{scanError}</p>}

      {resultat && (
        <div className="border-t border-black/10 pt-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">
              Fiche de décision - {estAgriculteur ? "Agriculteur" : "Coopérative"}
            </h3>
            <button onClick={() => { setCode(""); dispatch(resetScan()); }} className="text-[13px] text-black/50 underline">
              Nouvelle recherche
            </button>
          </div>

          {estCooperative && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[14px]">
              <div>
                <p className="font-semibold">{resultat.profil?.cooperative} {resultat.profil?.sigle ? `(${resultat.profil.sigle})` : ""}</p>
                <p className="text-black/60">
                  {resultat.profil?.isformel ? "Formelle" : "Informelle"}
                  {resultat.profil?.forme_juridique ? ` · ${resultat.profil.forme_juridique}` : ""}
                </p>
                <p className="text-black/60">
                  RIB : {resultat.profil?.comptes_bancaires?.length ? "Oui" : "Non"} · Mobile Money business : {resultat.profil?.compte_mobile_money_business ? "Oui" : "Non"}
                </p>
                <p className="text-black/60">
                  Digitalisation : {resultat.profil?.taux_digitalisation_membres ?? 0}% · Formalisation : {resultat.profil?.formalisation?.score_total ?? 0}%
                </p>
              </div>
              <div>
                <p>Membres : {resultat.membres?.membres_actifs ?? 0} (Femmes : {resultat.membres?.pourcentage_femmes ?? 0}%)</p>
                <p>Approvisionnements : {resultat.kpis?.approvisionnements?.count ?? 0}</p>
                <p>Ventes : {resultat.kpis?.ventes?.count ?? 0} · Commission coopérative : {resultat.kpis?.ventes?.commission_cooperative ?? 0}</p>
                <p>Adhésions à jour : {resultat.kpis?.adhesions?.membres_a_jour ?? 0}/{resultat.kpis?.adhesions?.total_membres ?? 0}</p>
                <p>Crédits coopérative : {resultat.kpis?.credits?.cooperative?.count ?? 0} · Crédits membres : {resultat.kpis?.credits?.membre?.count ?? 0}</p>
                {resultat.dossier_credit && (
                  <p className="mt-2 font-semibold">Dossier de crédit : score {resultat.dossier_credit.score}/100, classe {resultat.dossier_credit.classe}</p>
                )}
              </div>
              <div className="md:col-span-2">
                <CashFlowPanel cashflow={resultat.cashflow_bancable} />
              </div>
            </div>
          )}

          {estAgriculteur && (
            <div className="space-y-4 text-[14px]">
              <div>
                <p className="font-semibold">
                  {resultat.profil?.nom} {resultat.profil?.postnom} {resultat.profil?.prenom}
                </p>
                <p className="text-black/60">{resultat.profil?.phone} {resultat.profil?.email ? `· ${resultat.profil.email}` : ""}</p>
              </div>

              <div>
                <p className="font-semibold mb-1">Historique crédits ({resultat.credits_bruts?.length ?? 0})</p>
                {(resultat.credits_bruts || []).map((c: any) => (
                  <p key={c.id} className="text-black/70 notranslate">
                    {c.montant} {c.currency} - {LIBELLE_STATUT_CREDIT[c.status] ?? "—"}
                    {c.statut_remboursement ? ` (${c.statut_remboursement})` : ""}
                  </p>
                ))}
              </div>

              {resultat.credit_en_attente && (
                <p className="text-black/60 notranslate">
                  Demande en attente : {resultat.credit_en_attente.montant} {resultat.credit_en_attente.currency}
                </p>
              )}
              <CashFlowPanel cashflow={resultat.cashflow_bancable} dscr={resultat.dscr_bancable} />

              <div>
                <p className="font-semibold mb-2">
                  Coopératives dont il est membre ({resultat.cooperatives?.length ?? 0})
                </p>
                <div className="space-y-3">
                  {(resultat.cooperatives || []).map((c: any, idx: number) => (
                    <div key={idx} className="border border-black/10 rounded-md p-3">
                      <p className="font-semibold">
                        {c.cooperative?.cooperative || `Coopérative #${c.cooperative?.id}`} {c.cooperative?.sigle ? `(${c.cooperative.sigle})` : ""}
                        {c.est_principale && <span className="ml-2 text-[11px] bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Principale</span>}
                      </p>
                      <p className="text-black/60">
                        Statut membre : {c.statut_membre} · Cotisation à jour : {c.cotisation_a_jour ? "Oui" : "Non"}
                      </p>
                      <p className="text-black/60">
                        Saisons livrées : {c.saisons?.length ?? 0} · Cash flow net : {c.cashflow?.total_revenus_net ?? 0} CDF (dépenses : {c.cashflow?.total_depenses ?? 0})
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const LIBELLE_STATUT_CREDIT: Record<number, string> = {
  0: "En attente",
  1: "Validée",
  2: "En examen",
  3: "Rejetée",
};
