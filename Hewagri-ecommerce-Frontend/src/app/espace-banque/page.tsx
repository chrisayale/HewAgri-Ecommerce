"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowPathIcon, BuildingLibraryIcon } from "@heroicons/react/24/outline";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { useToast } from "@/context";
import {
  fetchMonCompteBanque, fetchBankDashboard, fetchBankCredits, fetchBankCreditDetail, decideBankCredit,
  resetBankActionStatus, fermerDetail, type FiltresBanque,
} from "@/lib/redux/slices/bankSlice";
import ScanCarteDecision from "@/components/Banque/ScanCarteDecision";
import TableauDeBordBanque from "@/components/Banque/TableauDeBordBanque";
import ListeDossiersBanque from "@/components/Banque/ListeDossiersBanque";
import DetailDossierBanque from "@/components/Banque/DetailDossierBanque";
import { ConnexionBanque, AccesBanqueIndisponible } from "@/components/Banque/ConnexionBanque";
import { Bouton } from "@/components/Banque/ui";

const ONGLETS = [["dossiers", "Dossiers de crédit"], ["scan", "Scanner une carte"]] as const;

/**
 * Espace banque partenaire : connexion, tableau de bord, dossiers de crédit
 * (filtres, tri, détail, décision, exports) et scan de cartes. Données :
 * /banks/bank/moncompte, /credits/banque/{dashboard,list,credit/:id}.
 */
const Page = () => {
  const dispatch = useAppDispatch();
  const notify = useToast();
  const { isAuthenticated } = useAppSelector((s) => s.auth);
  const b = useAppSelector((s) => s.bank);
  const [filtres, setFiltres] = useState<FiltresBanque>({ tri: "date", ordre: "desc" });
  const [recherche, setRecherche] = useState("");
  const [ouvert, setOuvert] = useState<number | null>(null);
  const [onglet, setOnglet] = useState<(typeof ONGLETS)[number][0]>("dossiers");

  const actif = !!b.moncompte?.acces_actif;

  useEffect(() => { if (isAuthenticated) dispatch(fetchMonCompteBanque()); }, [isAuthenticated, dispatch]);
  useEffect(() => { if (actif) dispatch(fetchBankDashboard()); }, [actif, dispatch]);

  // Recherche texte : envoyée au serveur après une courte pause de frappe.
  useEffect(() => {
    const t = globalThis.setTimeout(() => setRecherche(filtres.q || ""), 300);
    return () => globalThis.clearTimeout(t);
  }, [filtres.q]);
  const filtresServeur = useMemo(() => ({ ...filtres, q: recherche }), [filtres, recherche]);
  useEffect(() => { if (actif) dispatch(fetchBankCredits(filtresServeur)); }, [actif, filtresServeur, dispatch]);

  const rafraichir = useCallback(() => {
    dispatch(fetchBankDashboard());
    dispatch(fetchBankCredits(filtresServeur));
    if (ouvert) dispatch(fetchBankCreditDetail(ouvert));
  }, [dispatch, filtresServeur, ouvert]);

  useEffect(() => {
    if (b.actionStatus === "succeeded") {
      notify("Décision enregistrée et transmise au demandeur", "success");
      dispatch(resetBankActionStatus());
      rafraichir();
    }
  }, [b.actionStatus, dispatch, notify, rafraichir]);

  const ouvrir = (id: number) => { setOuvert(id); dispatch(resetBankActionStatus()); dispatch(fetchBankCreditDetail(id)); };
  const fermer = useCallback(() => { setOuvert(null); dispatch(fermerDetail()); dispatch(resetBankActionStatus()); }, [dispatch]);
  const filtrerDepuisTableau = (f: FiltresBanque) => {
    setFiltres({ tri: filtres.tri, ordre: filtres.ordre, ...f });
    setOnglet("dossiers");
    globalThis.document?.getElementById("dossiers")?.scrollIntoView({ behavior: "smooth" });
  };

  const comptes = useMemo(() => {
    const p = b.dashboard?.par_statut || {};
    return { tous: b.dashboard?.total ?? 0, 0: p.en_attente ?? 0, 1: p.validees ?? 0, 2: p.en_examen ?? 0, 3: p.rejetees ?? 0 } as Record<string, number>;
  }, [b.dashboard]);

  if (!isAuthenticated) {
    return <main className="section-container bg-slate-50 p-5 md:p-10 lg:px-20"><ConnexionBanque /></main>;
  }
  if (b.moncompteStatus === "idle" || (b.moncompteStatus === "loading" && !b.moncompte)) {
    return <main className="section-container p-10"><div className="mx-auto h-40 max-w-5xl animate-pulse rounded-3xl bg-slate-100" /></main>;
  }
  if (!actif) {
    return <main className="section-container bg-slate-50 p-5 md:p-10"><AccesBanqueIndisponible moncompte={b.moncompte} erreur={b.moncompteErreur} /></main>;
  }

  return (
    <main className="section-container min-h-screen bg-slate-50 p-4 md:p-8 lg:px-16">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-green text-white"><BuildingLibraryIcon className="h-6 w-6" /></div>
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] font-medium text-slate-500">Espace banque partenaire</p>
            <h1 className="truncate text-[22px] font-bold text-slate-900">{b.moncompte?.bank}</h1>
            <p className="text-[12.5px] text-slate-500">{[b.moncompte?.reference, b.moncompte?.phone, b.moncompte?.email].filter(Boolean).join(" · ")}</p>
          </div>
          <Bouton onClick={rafraichir}><ArrowPathIcon className={`h-4 w-4 ${b.loading ? "animate-spin" : ""}`} />Actualiser</Bouton>
        </header>

        <TableauDeBordBanque dashboard={b.dashboard} onFiltrer={filtrerDepuisTableau} />

        <div id="dossiers" className="flex gap-1 rounded-xl bg-slate-200/60 p-1 sm:w-fit">
          {ONGLETS.map(([id, l]) => (
            <button key={id} onClick={() => setOnglet(id)} className={`flex-1 rounded-lg px-4 py-2 text-[13px] font-semibold transition sm:flex-none ${onglet === id ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>{l}</button>
          ))}
        </div>

        {onglet === "dossiers" ? (
          <ListeDossiersBanque rows={b.credits} totalVisibles={b.totalVisibles} options={b.options} filtres={filtres} setFiltres={setFiltres}
            comptes={comptes} loading={b.loading} banque={b.moncompte?.bank} dashboard={b.dashboard} onOuvrir={ouvrir} />
        ) : (
          <ScanCarteDecision />
        )}
      </div>

      {ouvert ? (
        <DetailDossierBanque detail={b.detail} statut={b.detailStatus} erreur={b.detailErreur} banque={b.moncompte?.bank}
          enCours={b.actionStatus === "loading"} messageAction={b.actionStatus === "failed" ? b.actionMessage : null}
          onFermer={fermer} onDecider={(state, motif) => dispatch(decideBankCredit({ id_credit: ouvert, state, motif }))} />
      ) : null}
    </main>
  );
};

export default Page;
