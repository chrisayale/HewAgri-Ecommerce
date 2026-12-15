import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import * as XLSX from "xlsx";
import { STATUTS, REMBOURSEMENT, dateCredit, demandeur, nomCoop, reference, lireJSON, niveauDscr, NIVEAUX_DSCR, dateFr, motifLisible } from "./ui";

// Exports de l'espace banque : toujours sur les données AFFICHÉES (liste
// filtrée/triée, ou dossier ouvert), jamais sur des données non visibles.

const n = (v: any) => Number(v || 0);
// jsPDF ne gère pas l'espace fine insécable de toLocaleString("fr-FR").
const fmt = (v: any, dec = 0) => n(v).toLocaleString("fr-FR", { maximumFractionDigits: dec }).replace(/ | /g, " ");
const horodatage = () => new Date().toLocaleString("fr-FR").replace(/ | /g, " ");
const nomFichier = (base: string, banque?: string) => `${base}-${String(banque || "banque").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${new Date().toISOString().slice(0, 10)}`;

export const COLONNES_LISTE = ["Référence", "Date", "Type", "Demandeur", "Coopérative", "Montant", "Devise", "Durée (mois)", "Campagne", "DSCR", "Statut", "Remboursement"];
export const lignesListe = (rows: any[]) => rows.map((c) => [
  reference(c),
  dateFr(dateCredit(c)),
  c.type_credit === "cooperative" ? "Coopérative" : "Membre",
  demandeur(c),
  nomCoop(c) || "—",
  n(c.montant),
  c.currency === "USD" ? "USD" : "CDF",
  c.periode_remboursement ?? "",
  [c.campagne, c.annee].filter(Boolean).join(" ") || "—",
  c.dscr_snapshot == null ? "—" : Number(c.dscr_snapshot),
  STATUTS[c.status]?.label || "—",
  c.status === 1 ? REMBOURSEMENT[c.statut_remboursement] || "—" : "—",
]);

const totaux = (rows: any[]) => rows.reduce((t, c) => { t[c.currency === "USD" ? "USD" : "CDF"] += n(c.montant); return t; }, { CDF: 0, USD: 0 } as Record<string, number>);

export function exporterListeExcel({ rows, banque, filtres, dashboard }: { rows: any[]; banque?: string; filtres: string; dashboard?: any }) {
  const t = totaux(rows);
  const wb = XLSX.utils.book_new();
  const feuille = XLSX.utils.aoa_to_sheet([
    [`Demandes de crédit - ${banque || ""}`],
    [`Généré le ${horodatage()} - ${rows.length} dossier(s) - Filtres : ${filtres || "aucun"}`],
    [],
    COLONNES_LISTE,
    ...lignesListe(rows),
    [],
    ["Total CDF", "", "", "", "", t.CDF, "CDF"],
    ["Total USD", "", "", "", "", t.USD, "USD"],
  ]);
  feuille["!cols"] = [12, 12, 12, 28, 28, 14, 8, 12, 14, 8, 12, 14].map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(wb, feuille, "Dossiers");

  const cashflows = rows.map((c) => ({ c, cf: lireJSON(c.cashflow_snapshot) })).filter((x) => x.cf?.par_saison?.length);
  if (cashflows.length) {
    const lignes: any[][] = [["Référence", "Demandeur", "Saison", "Encaissements (CDF)", "Décaissements (CDF)", "Cash flow net (CDF)", "Marge (%)", "DSCR"]];
    for (const { c, cf } of cashflows) {
      for (const s of cf.par_saison) {
        lignes.push([reference(c), demandeur(c), s.saison, n(s.encaissements_cdf), n(s.total_decaissements_cdf ?? Object.values(s.decaissements_detail_cdf || {}).reduce((a: number, b: any) => a + n(b), 0)), n(s.cash_flow_net_cdf), n(s.marge_saisonniere_pct), c.dscr_snapshot ?? ""]);
      }
    }
    const f = XLSX.utils.aoa_to_sheet(lignes);
    f["!cols"] = [12, 28, 16, 18, 18, 18, 10, 8].map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, f, "Cash flow bancable");
  }
  if (dashboard?.par_cooperative?.length) {
    const f = XLSX.utils.aoa_to_sheet([["Coopérative", "Dossiers", "À traiter", "Validés", "Validé CDF", "Validé USD"], ...dashboard.par_cooperative.map((c: any) => [c.nom, c.total, c.a_traiter, c.validees, c.CDF, c.USD])]);
    f["!cols"] = [32, 10, 10, 10, 14, 12].map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, f, "Par coopérative");
  }
  XLSX.writeFile(wb, `${nomFichier("credits", banque)}.xlsx`);
}

function entete(doc: jsPDF, titre: string, sousTitre: string) {
  doc.setFillColor(4, 131, 67);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 18, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.text(titre, 14, 11.5);
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(9);
  doc.text(sousTitre, 14, 25);
}

function piedDePage(doc: jsPDF) {
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(`KivuGreen · Espace banque partenaire · page ${i}/${pages}`, 14, doc.internal.pageSize.getHeight() - 6);
  }
}

export function exporterListePDF({ rows, banque, filtres }: { rows: any[]; banque?: string; filtres: string }) {
  const doc = new jsPDF({ orientation: "landscape" });
  const t = totaux(rows);
  entete(doc, `Demandes de crédit - ${banque || ""}`, `Généré le ${horodatage()} · ${rows.length} dossier(s) · Total ${fmt(t.CDF)} CDF${t.USD ? ` + ${fmt(t.USD, 2)} USD` : ""} · Filtres : ${filtres || "aucun"}`);
  autoTable(doc, {
    head: [COLONNES_LISTE],
    body: lignesListe(rows).map((l) => l.map((v, i) => (i === 5 ? fmt(v, 2) : String(v)))),
    startY: 30,
    styles: { fontSize: 7.5, cellPadding: 1.6 },
    headStyles: { fillColor: [241, 245, 249], textColor: [51, 65, 85] },
    columnStyles: { 5: { halign: "right" }, 9: { halign: "right" } },
  });
  piedDePage(doc);
  doc.save(`${nomFichier("credits", banque)}.pdf`);
}

/** Fiche PDF d'un dossier ouvert (détail complet + cash flow + décision). */
export function exporterDossierPDF({ detail, banque }: { detail: any; banque?: string }) {
  const c = detail.credit || {};
  const d = detail.demandeur || {};
  const doc = new jsPDF();
  entete(doc, `Dossier de crédit ${reference(c)}`, `${banque || ""} · généré le ${horodatage()}`);
  autoTable(doc, {
    startY: 30,
    theme: "plain",
    styles: { fontSize: 9, cellPadding: 1.4 },
    columnStyles: { 0: { cellWidth: 48, textColor: [100, 116, 139] } },
    body: [
      ["Demandeur", `${d.nom || "—"} (${d.type === "cooperative" ? "coopérative" : "membre"})`],
      ["Coopérative", c.__tbl_ecom_cooperative?.cooperative || "—"],
      ["Contact", [d.phone, d.email].filter(Boolean).join(" · ") || "—"],
      ["Montant demandé", `${fmt(c.montant, 2)} ${c.currency === "USD" ? "USD" : "CDF"}`],
      ["Durée", `${c.periode_remboursement ?? "—"} mois`],
      ["Campagne", [c.campagne, c.annee].filter(Boolean).join(" ") || "—"],
      ["Motif", motifLisible(c) || "—"],
      ["Garanties", c.a_garantie ? (c.garanties || []).map((g: any) => g.libelle || g.code).join(", ") || "Oui" : "Aucune"],
      ["Date de la demande", dateFr(dateCredit(c))],
      ["Statut", `${STATUTS[c.status]?.label || "—"}${c.date_validation ? ` le ${dateFr(c.date_validation)}` : ""}`],
      ["DSCR", detail.dscr ? `${fmt(detail.dscr.valeur, 2)} (${NIVEAUX_DSCR[niveauDscr(detail.dscr.valeur) || ""]?.label || ""})` : "Non calculé"],
    ],
  });
  const cf = detail.cashflow_bancable;
  let y = (doc as any).lastAutoTable.finalY + 6;
  if (cf?.par_saison?.length) {
    doc.setFontSize(11); doc.text("Cash flow bancable (CDF)", 14, y);
    const postes: string[] = Array.from(new Set(cf.par_saison.flatMap((s: any) => Object.keys(s.decaissements_detail_cdf || {}))));
    autoTable(doc, {
      startY: y + 2,
      head: [["Saison", "Encaissements", ...postes, "Net", "Marge"]],
      body: cf.par_saison.map((s: any) => [s.saison, fmt(s.encaissements_cdf), ...postes.map((p) => fmt(s.decaissements_detail_cdf?.[p])), fmt(s.cash_flow_net_cdf), `${fmt(s.marge_saisonniere_pct, 1)} %`]),
      styles: { fontSize: 7.5 }, headStyles: { fillColor: [241, 245, 249], textColor: [51, 65, 85] },
    });
    y = (doc as any).lastAutoTable.finalY + 4;
    doc.setFontSize(9);
    doc.text(`Cash flow net cumulé : ${fmt(cf.cash_flow_net_cumule_cdf)} CDF · moyen par saison : ${fmt(cf.cash_flow_net_moyen_par_saison_cdf)} CDF`, 14, y + 2);
    y += 8;
  }
  const histo = detail.historique?.credits || [];
  if (histo.length) {
    doc.setFontSize(11); doc.text("Historique de crédit du demandeur", 14, y + 2);
    autoTable(doc, {
      startY: y + 4,
      head: [["Référence", "Date", "Montant", "Statut", "Remboursement", "Retard max"]],
      body: histo.map((h: any) => [reference(h), dateFr(h.date), `${fmt(h.montant, 2)} ${h.currency || "CDF"}`, STATUTS[h.status]?.label || "—", REMBOURSEMENT[h.statut_remboursement] || "—", h.retard_max_jours ? `${h.retard_max_jours} j` : "—"]),
      styles: { fontSize: 8 }, headStyles: { fillColor: [241, 245, 249], textColor: [51, 65, 85] },
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  }
  if (y > 250) { doc.addPage(); y = 20; }
  doc.setDrawColor(203, 213, 225);
  doc.rect(14, y, 182, 26);
  doc.setFontSize(9);
  doc.text("Décision de la banque :  [ ] Validée   [ ] En examen   [ ] Rejetée", 18, y + 7);
  doc.text("Date : ____________________      Signature et cachet : ____________________", 18, y + 18);
  piedDePage(doc);
  doc.save(`${nomFichier(`dossier-${reference(c)}`, banque)}.pdf`);
}
