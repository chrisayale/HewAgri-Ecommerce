"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useReactToPrint } from "react-to-print";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import * as XLSX from "xlsx";
import Link from "next/link";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { useToast } from "@/context";
import {
  fetchMonCompteBanque,
  fetchBankDashboard,
  fetchBankCredits,
  validateBankCredit,
  resetBankActionStatus,
} from "@/lib/redux/slices/bankSlice";
import ScanCarteDecision from "@/components/Banque/ScanCarteDecision";

const LIBELLE_STATUT: Record<number, string> = {
  0: "En attente",
  1: "Validée",
  2: "En examen",
  3: "Rejetée",
};

const COULEUR_STATUT: Record<number, string> = {
  0: "bg-amber-100 text-amber-700",
  1: "bg-green-100 text-green-700",
  2: "bg-blue-100 text-blue-700",
  3: "bg-red-100 text-red-700",
};

type Champ = "cooperative" | "membre" | "statut" | "montant" | "date";
type Direction = "asc" | "desc";

function nomCredit(c: any): { cooperative: string; membre: string } {
  return {
    cooperative: c.__tbl_ecom_cooperative?.cooperative || "",
    membre: c.__tbl_ecom_user ? `${c.__tbl_ecom_user?.nom || ""} ${c.__tbl_ecom_user?.postnom || ""}`.trim() : "",
  };
}

const Page = () => {
  const dispatch = useAppDispatch();
  const notify = useToast();
  const { isAuthenticated } = useAppSelector((state) => state.auth);
  const { moncompte, dashboard, credits, loading, actionStatus } = useAppSelector(
    (state) => state.bank
  );

  // Filtres/tri interactifs - appliqués CÔTÉ CLIENT sur la liste complète
  // visible par la banque (voir controller.credits.ts listPourBanque()),
  // jamais de nouvel appel réseau par filtre - instantané.
  const [recherche, setRecherche] = useState("");
  const [filtreCooperative, setFiltreCooperative] = useState("");
  const [filtreMembre, setFiltreMembre] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");
  const [triChamp, setTriChamp] = useState<Champ>("date");
  const [triDirection, setTriDirection] = useState<Direction>("desc");

  const zoneImprimable = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({ content: () => zoneImprimable.current });

  useEffect(() => {
    if (!isAuthenticated) return;
    dispatch(fetchMonCompteBanque());
    dispatch(fetchBankDashboard());
    // Liste complète (pas de filtre serveur) - le filtrage/tri se fait ici.
    dispatch(fetchBankCredits(undefined));
  }, [isAuthenticated, dispatch]);

  useEffect(() => {
    if (actionStatus === "succeeded") {
      notify("Crédit mis à jour avec succès", "success");
      dispatch(fetchBankCredits(undefined));
      dispatch(fetchBankDashboard());
      dispatch(resetBankActionStatus());
    } else if (actionStatus === "failed") {
      notify("Erreur lors du traitement du crédit", "error");
      dispatch(resetBankActionStatus());
    }
  }, [actionStatus, dispatch, notify]);

  const cooperatives = useMemo(() => {
    const noms = new Set<string>();
    credits.forEach((c: any) => {
      const n = nomCredit(c).cooperative;
      if (n) noms.add(n);
    });
    return Array.from(noms).sort();
  }, [credits]);

  const membres = useMemo(() => {
    const noms = new Set<string>();
    credits.forEach((c: any) => {
      const n = nomCredit(c).membre;
      if (n) noms.add(n);
    });
    return Array.from(noms).sort();
  }, [credits]);

  const creditsAffiches = useMemo(() => {
    const texte = recherche.trim().toLowerCase();
    let liste = credits.filter((c: any) => {
      const { cooperative, membre } = nomCredit(c);
      if (filtreCooperative && cooperative !== filtreCooperative) return false;
      if (filtreMembre && membre !== filtreMembre) return false;
      if (filtreStatut !== "" && String(c.status) !== filtreStatut) return false;
      if (texte) {
        const champ = `${cooperative} ${membre} ${c.motif || ""} ${c.montant || ""} ${c.currency || ""}`.toLowerCase();
        if (!champ.includes(texte)) return false;
      }
      return true;
    });

    const direction = triDirection === "asc" ? 1 : -1;
    liste = [...liste].sort((a: any, b: any) => {
      if (triChamp === "cooperative") return direction * nomCredit(a).cooperative.localeCompare(nomCredit(b).cooperative);
      if (triChamp === "membre") return direction * nomCredit(a).membre.localeCompare(nomCredit(b).membre);
      if (triChamp === "statut") return direction * ((a.status ?? 0) - (b.status ?? 0));
      if (triChamp === "montant") return direction * ((a.montant ?? 0) - (b.montant ?? 0));
      // date
      return direction * (new Date(a.createdat || a.created_at || 0).getTime() - new Date(b.createdat || b.created_at || 0).getTime());
    });
    return liste;
  }, [credits, recherche, filtreCooperative, filtreMembre, filtreStatut, triChamp, triDirection]);

  const totaux = useMemo(() => {
    const parDevise: Record<string, number> = { CDF: 0, USD: 0 };
    creditsAffiches.forEach((c: any) => {
      parDevise[c.currency === "USD" ? "USD" : "CDF"] += parseFloat(c.montant) || 0;
    });
    return { count: creditsAffiches.length, parDevise };
  }, [creditsAffiches]);

  // Export PDF/Excel - toujours sur les données FILTRÉES/TRIÉES affichées
  // (creditsAffiches), jamais la liste brute non filtrée.
  const colonnesExport = ["Coopérative", "Membre", "Montant", "Devise", "Motif", "Période (mois)", "Date", "Statut"];
  const lignesExport = () =>
    creditsAffiches.map((c: any) => {
      const { cooperative, membre } = nomCredit(c);
      return [
        cooperative || "—",
        membre || "—",
        c.montant,
        c.currency,
        c.motif,
        c.periode_remboursement,
        c.createdat || c.created_at ? new Date(c.createdat || c.created_at).toLocaleDateString("fr-FR") : "—",
        LIBELLE_STATUT[c.status] ?? "—",
      ];
    });

  const exporterPDF = () => {
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(14);
    doc.text(`Demandes de crédit - ${moncompte?.bank || ""}`, 14, 15);
    doc.setFontSize(10);
    doc.text(
      `Généré le ${new Date().toLocaleString("fr-FR")} - ${totaux.count} demande(s) - Total CDF : ${totaux.parDevise.CDF.toLocaleString()} - Total USD : ${totaux.parDevise.USD.toLocaleString()}`,
      14,
      21
    );
    autoTable(doc, { head: [colonnesExport], body: lignesExport(), startY: 26, styles: { fontSize: 8 } });
    doc.save(`credits-${moncompte?.bank || "banque"}-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const exporterExcel = () => {
    const feuille = XLSX.utils.aoa_to_sheet([
      colonnesExport,
      ...lignesExport(),
      [],
      ["Total", "", totaux.parDevise.CDF, "CDF"],
      ["Total", "", totaux.parDevise.USD, "USD"],
    ]);
    const classeur = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(classeur, feuille, "Crédits");
    XLSX.writeFile(classeur, `credits-${moncompte?.bank || "banque"}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const basculerTri = (champ: Champ) => {
    if (triChamp === champ) {
      setTriDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setTriChamp(champ);
      setTriDirection("asc");
    }
  };

  const flecheTri = (champ: Champ) => (triChamp === champ ? (triDirection === "asc" ? " ▲" : " ▼") : "");

  if (!isAuthenticated) {
    return (
      <main className="section-container p-5 md:px-10 lg:px-20">
        <p className="text-dark">
          Veuillez vous{" "}
          <Link href="/login" className="text-primary-green font-semibold">
            connecter
          </Link>{" "}
          pour accéder à l&apos;espace banque partenaire.
        </p>
      </main>
    );
  }

  return (
    <main className="section-container p-5 md:p-10 lg:px-20 space-y-8">
      <div className="print:hidden">
        <h1 className="text-2xl font-bold">Espace banque partenaire</h1>
        <p className="text-black/60 mt-1">
          {moncompte?.bank || "Chargement..."}
          {moncompte?.phone ? ` · ${moncompte.phone}` : ""}
        </p>
      </div>

      <div className="print:hidden">
        <ScanCarteDecision />
      </div>

      {/* Alertes demandes en attente */}
      {dashboard?.par_statut?.en_attente > 0 && (
        <div className="print:hidden bg-amber-50 border border-amber-300 text-amber-800 rounded-lg p-4">
          <strong>{dashboard.par_statut.en_attente}</strong> demande(s) de
          crédit en attente de traitement.
        </div>
      )}

      {/* Dashboard / statistiques */}
      <div className="print:hidden grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="border border-black/10 rounded-lg p-4">
          <p className="text-black/50 text-[13px]">Total demandes</p>
          <p className="text-2xl font-bold">{dashboard?.total ?? "—"}</p>
        </div>
        <div className="border border-black/10 rounded-lg p-4">
          <p className="text-black/50 text-[13px]">En attente</p>
          <p className="text-2xl font-bold text-amber-600">
            {dashboard?.par_statut?.en_attente ?? "—"}
          </p>
        </div>
        <div className="border border-black/10 rounded-lg p-4">
          <p className="text-black/50 text-[13px]">Validées</p>
          <p className="text-2xl font-bold text-green-600">
            {dashboard?.par_statut?.validees ?? "—"}
          </p>
        </div>
        <div className="border border-black/10 rounded-lg p-4">
          <p className="text-black/50 text-[13px]">Rejetées</p>
          <p className="text-2xl font-bold text-red-600">
            {dashboard?.par_statut?.rejetees ?? "—"}
          </p>
        </div>
        <div className="border border-black/10 rounded-lg p-4 col-span-2">
          <p className="text-black/50 text-[13px]">Montant validé (CDF)</p>
          <p className="text-xl font-bold notranslate">
            {dashboard?.montants_valides?.CDF?.toLocaleString() ?? 0} CDF
          </p>
        </div>
        <div className="border border-black/10 rounded-lg p-4 col-span-2">
          <p className="text-black/50 text-[13px]">Montant validé (USD)</p>
          <p className="text-xl font-bold notranslate">
            {dashboard?.montants_valides?.USD?.toLocaleString() ?? 0} USD
          </p>
        </div>
      </div>

      {/* Gestion des crédits - filtrage/tri/recherche + impression/export */}
      <div>
        <div className="print:hidden flex flex-wrap items-center gap-3 mb-4">
          <h2 className="font-semibold text-lg mr-auto">Demandes de crédit</h2>
          <button
            onClick={handlePrint}
            className="border border-black/10 text-[13px] font-semibold px-3 py-1.5 rounded-md hover:bg-black/5"
          >
            🖨 Imprimer
          </button>
          <button
            onClick={exporterPDF}
            className="border border-black/10 text-[13px] font-semibold px-3 py-1.5 rounded-md hover:bg-black/5"
          >
            Exporter PDF
          </button>
          <button
            onClick={exporterExcel}
            className="border border-black/10 text-[13px] font-semibold px-3 py-1.5 rounded-md hover:bg-black/5"
          >
            Exporter Excel
          </button>
        </div>

        <div className="print:hidden flex flex-wrap gap-3 mb-4">
          <input
            type="text"
            placeholder="Rechercher (coopérative, membre, motif...)"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            className="border border-black/10 rounded-md px-3 py-1.5 text-[13px] flex-1 min-w-[200px]"
          />
          <select
            value={filtreCooperative}
            onChange={(e) => setFiltreCooperative(e.target.value)}
            className="border border-black/10 rounded-md px-3 py-1.5 text-[13px]"
          >
            <option value="">Toutes les coopératives</option>
            {cooperatives.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
          <select
            value={filtreMembre}
            onChange={(e) => setFiltreMembre(e.target.value)}
            className="border border-black/10 rounded-md px-3 py-1.5 text-[13px]"
          >
            <option value="">Tous les membres</option>
            {membres.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
          <select
            value={filtreStatut}
            onChange={(e) => setFiltreStatut(e.target.value)}
            className="border border-black/10 rounded-md px-3 py-1.5 text-[13px]"
          >
            <option value="">Tous les statuts</option>
            <option value={0}>En attente</option>
            <option value={1}>Validée</option>
            <option value={2}>En examen</option>
            <option value={3}>Rejetée</option>
          </select>
        </div>

        {loading ? (
          <p>Chargement...</p>
        ) : (
          <div ref={zoneImprimable} className="print-zone">
            <div className="hidden print:block mb-4">
              <h1 className="text-xl font-bold">Demandes de crédit - {moncompte?.bank}</h1>
              <p className="text-[12px]">
                Généré le {new Date().toLocaleString("fr-FR")} · {totaux.count} demande(s) ·
                {" "}Total CDF : {totaux.parDevise.CDF.toLocaleString()} · Total USD : {totaux.parDevise.USD.toLocaleString()}
              </p>
            </div>

            {creditsAffiches.length === 0 ? (
              <p className="text-black/60">Aucune demande de crédit ne correspond à ces critères.</p>
            ) : (
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="border-b border-black/10 text-left">
                    <th className="py-2 pr-3 cursor-pointer select-none" onClick={() => basculerTri("cooperative")}>
                      Coopérative{flecheTri("cooperative")}
                    </th>
                    <th className="py-2 pr-3 cursor-pointer select-none" onClick={() => basculerTri("membre")}>
                      Membre{flecheTri("membre")}
                    </th>
                    <th className="py-2 pr-3 cursor-pointer select-none" onClick={() => basculerTri("montant")}>
                      Montant{flecheTri("montant")}
                    </th>
                    <th className="py-2 pr-3">Motif</th>
                    <th className="py-2 pr-3">Période</th>
                    <th className="py-2 pr-3 cursor-pointer select-none" onClick={() => basculerTri("date")}>
                      Date{flecheTri("date")}
                    </th>
                    <th className="py-2 pr-3 cursor-pointer select-none" onClick={() => basculerTri("statut")}>
                      Statut{flecheTri("statut")}
                    </th>
                    <th className="py-2 pr-3 print:hidden">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {creditsAffiches.map((c: any) => {
                    const { cooperative, membre } = nomCredit(c);
                    return (
                      <tr key={c.id} className="border-b border-black/5">
                        <td className="py-2 pr-3">{cooperative || "—"}</td>
                        <td className="py-2 pr-3">{membre || "—"}</td>
                        <td className="py-2 pr-3 notranslate">{c.montant} {c.currency}</td>
                        <td className="py-2 pr-3">{c.motif}</td>
                        <td className="py-2 pr-3">{c.periode_remboursement} mois{c.campagne ? ` · ${c.campagne}` : ""} {c.annee || ""}</td>
                        <td className="py-2 pr-3">
                          {c.createdat || c.created_at ? new Date(c.createdat || c.created_at).toLocaleDateString("fr-FR") : "—"}
                        </td>
                        <td className="py-2 pr-3">
                          <span className={`text-[11px] px-2 py-0.5 rounded-full ${COULEUR_STATUT[c.status] || "bg-gray-100"}`}>
                            {LIBELLE_STATUT[c.status] ?? "—"}
                          </span>
                        </td>
                        <td className="py-2 pr-3 print:hidden">
                          {c.status === 0 && (
                            <div className="flex gap-2">
                              <button
                                onClick={() => dispatch(validateBankCredit({ id_credit: c.id, state: 1 }))}
                                className="bg-green-600 text-white text-[12px] font-semibold px-2 py-1 rounded-md hover:bg-green-700"
                              >
                                Valider
                              </button>
                              <button
                                onClick={() => dispatch(validateBankCredit({ id_credit: c.id, state: 3 }))}
                                className="bg-red-600 text-white text-[12px] font-semibold px-2 py-1 rounded-md hover:bg-red-700"
                              >
                                Rejeter
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="font-semibold border-t-2 border-black/20">
                    <td className="py-2 pr-3" colSpan={2}>Total ({totaux.count})</td>
                    <td className="py-2 pr-3 notranslate">
                      {totaux.parDevise.CDF.toLocaleString()} CDF · {totaux.parDevise.USD.toLocaleString()} USD
                    </td>
                    <td colSpan={5} />
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
        )}
      </div>
    </main>
  );
};

export default Page;
