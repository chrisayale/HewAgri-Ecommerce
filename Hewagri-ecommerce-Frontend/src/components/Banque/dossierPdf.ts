import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import axios from "axios";
import { baseUrl } from "@/constants";
import { STATUTS, REMBOURSEMENT, reference, dateFr, dateCredit, motifLisible } from "./ui";

// Dossier de crédit PDF (A4, 4 pages environ) : identité et score, demande,
// calendrier des saisons, indicateurs, performance par saison, formalisation,
// historique, garanties, risques, détail du score, pièces jointes et
// signatures. Uniquement les données réelles du dossier (GET /credits/banque/credit/:id).

type RGB = [number, number, number];
const VERT: RGB = [19, 41, 29];
const VERT_MOYEN: RGB = [33, 110, 72];
const ORANGE: RGB = [217, 119, 6];
const OR: RGB = [233, 196, 106];
const GRIS: RGB = [100, 116, 139];
const ENCRE: RGB = [30, 41, 59];
const FOND_VERT: RGB = [232, 243, 236];
const FOND_ORANGE: RGB = [254, 243, 226];
const LIGNE: RGB = [226, 232, 240];
const ROUGE: RGB = [185, 28, 28];

const L = 210, M = 14, LARG = L - 2 * M, BAS = 272;

/** Texte compatible avec les polices standard de jsPDF (WinAnsi). */
const t = (v: any) => String(v ?? "")
  .replace(/[  ]/g, " ").replace(/≈/g, "env.").replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/→/g, "->").replace(/[✓✔]/g, "OK");
const n = (v: any) => Number(v || 0);
const fmt = (v: any, dec = 0) => t(n(v).toLocaleString("fr-FR", { maximumFractionDigits: dec }));
const fmtM = (v: any) => (Math.abs(n(v)) >= 1e6 ? `${fmt(n(v) / 1e6, 1)} M` : fmt(v));
const usd = (cdf: any, taux: any) => (n(taux) > 0 ? `env. ${fmt(n(cdf) / n(taux))} USD` : "");
const masquerTel = (p: any) => { const s = String(p || "").replace(/\s/g, ""); return s.length > 6 ? `${s.slice(0, 3)} ••• ${s.slice(-3)}` : s || "—"; };
const MOIS = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août", "Sep", "Oct", "Nov", "Déc"];
const MOIS_LONGS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const saisonDuMois = (m: number) => (m >= 1 && m <= 5 ? "B" : m >= 6 && m <= 7 ? "C" : "A");
const COULEUR_SAISON: Record<string, RGB> = { A: VERT_MOYEN, B: ORANGE, C: [44, 120, 135] };
const COULEUR_CLASSE: Record<string, RGB> = { E: [185, 28, 28], D: [221, 107, 32], C: [234, 179, 8], B: [132, 176, 64], A: [33, 110, 72] };
const RECO: Record<string, string> = {
  favorable: "dossier éligible : financement envisageable sous réserve de la vérification des données sur place.",
  a_examiner: "dossier recevable, à examiner : compléter les données manquantes avant la décision.",
  defavorable: "dossier non recommandé en l’état : capacité ou historique insuffisants.",
};

async function imageEnDataUrl(idCredit: number, code: string): Promise<string | null> {
  try {
    const r = await axios.get(`${baseUrl}/api/credits/banque/credit/${idCredit}/piece/${code}`, { responseType: "blob" });
    return await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.onerror = () => ok(null); fr.readAsDataURL(r.data); });
  } catch { return null; }
}

export async function exporterDossierPDF({ detail, banque }: { detail: any; banque?: string }) {
  const c = detail.credit || {};
  const d = detail.demandeur || {};
  const s = detail.synthese || {};
  const p = detail.production || {};
  const estCoop = d.type === "cooperative" || c.type_credit === "cooperative";
  const taux = detail.taux_change;
  const ref = reference(c);
  const emis = new Date().toLocaleDateString("fr-FR");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = 0;

  // ---------- Primitives ----------
  const police = (taille: number, style: "normal" | "bold" = "normal", couleur: RGB = ENCRE, famille = "helvetica") => { doc.setFont(famille, style); doc.setFontSize(taille); doc.setTextColor(...couleur); };
  const enTete = () => {
    doc.setFillColor(...VERT); doc.rect(0, 0, L, 17, "F");
    doc.setFillColor(...ORANGE); doc.rect(0, 17, L, 1.1, "F");
    police(16, "bold", [255, 255, 255], "times"); doc.text("HewAgri", M, 11.2);
    const lx = M + doc.getTextWidth("HewAgri") + 1.5;
    police(9.5, "bold", OR); doc.text(t("· Kivugreen"), lx, 11);
    police(8, "bold", OR); doc.text(t(`DOSSIER DE CRÉDIT · ${estCoop ? "COOPÉRATIVE" : "MEMBRE"}`), L - M, 8.5, { align: "right" });
    police(7.5, "normal", [220, 230, 224]); doc.text(t(`Réf. ${ref} · Émis le ${emis}`), L - M, 13, { align: "right" });
  };
  const nouvellePage = () => { doc.addPage(); enTete(); y = 27; };
  const besoin = (h: number) => { if (y + h > BAS) nouvellePage(); };
  const titreSection = (titre: string) => {
    y += 1.5;
    besoin(14);
    police(9.5, "bold", VERT); doc.setCharSpace(0.4); doc.text(t(titre.toUpperCase()), M, y); doc.setCharSpace(0);
    doc.setDrawColor(...LIGNE); doc.setLineWidth(0.25); doc.line(M, y + 2.2, L - M, y + 2.2);
    doc.setDrawColor(...ORANGE); doc.setLineWidth(0.8); doc.line(M, y + 2.2, M + 11, y + 2.2);
    y += 7;
  };
  const paragraphe = (texte: string, taille = 8.8, couleur: RGB = ENCRE, largeur = LARG, x = M) => {
    police(taille, "normal", couleur);
    const lignes = doc.splitTextToSize(t(texte), largeur);
    besoin(lignes.length * taille * 0.42 + 2);
    doc.text(lignes, x, y);
    y += lignes.length * taille * 0.42 + 1.5;
  };
  const tableau = (head: string[] | null, body: any[][], opts: any = {}) => {
    autoTable(doc, {
      startY: y, margin: { left: M, right: M, top: 26, bottom: 30 },
      head: head ? [head.map(t)] : undefined, body: body.map((r) => r.map((x) => (typeof x === "string" ? t(x) : x))),
      theme: "plain",
      styles: { font: "helvetica", fontSize: 8.3, cellPadding: { top: 1.7, bottom: 1.7, left: 2.2, right: 2.2 }, textColor: ENCRE, lineColor: LIGNE, lineWidth: { bottom: 0.2 } },
      headStyles: { fillColor: VERT, textColor: [255, 255, 255], fontStyle: "bold", lineWidth: 0 },
      alternateRowStyles: { fillColor: [244, 247, 245] },
      columnStyles: { 0: { fontStyle: "bold" } },
      // En-tête seulement sur les pages ouvertes par le tableau lui-même.
      willDrawPage: (h: any) => { if (h.pageNumber > 1) enTete(); },
      ...opts,
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  };
  const tuile = (x: number, w: number, h: number, label: string, valeur: string, sous: string, accent = false) => {
    const sousLignes = doc.splitTextToSize(t(sous), w - 6).slice(0, 2);
    doc.setLineWidth(accent ? 0.5 : 0.25);
    doc.setDrawColor(...(accent ? ORANGE : LIGNE));
    doc.setFillColor(...(accent ? FOND_ORANGE : ([255, 255, 255] as RGB)));
    doc.roundedRect(x, y, w, h, 2, 2, "FD");
    police(6.3, "bold", GRIS); doc.setCharSpace(0.3); doc.text(t(label.toUpperCase()), x + 3, y + 5); doc.setCharSpace(0);
    police(valeur.length > 14 ? 12 : 14.5, "bold", accent ? ORANGE : VERT); doc.text(t(valeur), x + 3, y + 12.5);
    police(6.8, "normal", GRIS); doc.text(sousLignes, x + 3, y + 16.5);
  };

  // ---------- Page 1 : identité et score ----------
  enTete();
  y = 33;
  police(23, "bold", VERT, "times");
  const nom = doc.splitTextToSize(t(d.nom || "—"), 135);
  doc.text(nom, M, y);
  y += (nom.length - 1) * 9;
  const badge = estCoop
    ? (d.formelle ? (detail.formalisation?.indice >= 75 ? "FORMELLE · VÉRIFIÉE" : "FORMELLE") : "INFORMELLE")
    : (d.kyc?.verifie ? "IDENTITÉ VÉRIFIÉE" : "IDENTITÉ NON VÉRIFIÉE");
  const badgeOk = estCoop ? !!d.formelle : !!d.kyc?.verifie;
  police(7, "bold", [255, 255, 255]);
  const bw = doc.getTextWidth(t(badge)) + 9;
  doc.setFillColor(...(badgeOk ? VERT_MOYEN : ORANGE)); doc.roundedRect(L - M - bw, 26, bw, 6.5, 3.2, 3.2, "F");
  doc.text(t(badge), L - M - bw / 2, 30.3, { align: "center" });
  y += 5;
  const coopDossier = c.__tbl_ecom_cooperative?.cooperative;
  police(8.8, "normal", GRIS);
  doc.text(t(estCoop ? `Coopérative agricole${d.localisation ? ` · ${d.localisation}` : ""}` : `Membre de la coopérative ${coopDossier || (d.adhesions?.[0]?.cooperative ?? "—")}`), M, y);
  y += 4.3;
  doc.text(t(`${!estCoop && d.localisation ? `${d.localisation} · ` : d.adresse ? `${d.adresse} · ` : ""}République démocratique du Congo`), M, y);
  y += 6;

  // Tableau d'identité (gauche) et carte du score (droite)
  const yBloc = y;
  let xInfos = M, largeurInfos = 112;
  if (!estCoop) {
    const photo = (detail.pieces_jointes || []).find((x: any) => x.categorie === "photo_kyc" && x.format === "image");
    const data = photo ? await imageEnDataUrl(c.id, photo.code) : null;
    doc.setDrawColor(...VERT_MOYEN); doc.setLineWidth(0.5); doc.setFillColor(...FOND_VERT);
    doc.roundedRect(M, yBloc, 32, 42, 2, 2, "FD");
    if (data) { try { doc.addImage(data, M + 0.8, yBloc + 0.8, 30.4, 40.4); } catch { /* format non pris en charge */ } }
    else {
      // Silhouette, coupée au bord du cadre.
      doc.setFillColor(160, 192, 172); doc.circle(M + 16, yBloc + 15, 6.5, "F");
      doc.ellipse(M + 16, yBloc + 42, 11, 13, "F");
      doc.setFillColor(255, 255, 255); doc.rect(M - 1, yBloc + 42.2, 34, 14, "F");
      doc.setDrawColor(...VERT_MOYEN); doc.setLineWidth(0.5); doc.roundedRect(M, yBloc, 32, 42, 2, 2, "S");
    }
    police(6.3, "bold", GRIS); doc.text(t("PHOTO D’IDENTITÉ"), M + 16, yBloc + 46, { align: "center" });
    police(5.8, "normal", GRIS); doc.text(t(data ? "photo KYC du dossier" : "non fournie"), M + 16, yBloc + 49, { align: "center" });
    xInfos = M + 36; largeurInfos = 78;
  }
  const f = detail.formalisation || {};
  const m = d.membres || {};
  const cultures = (p.par_produit || []).slice(0, 4).map((x: any) => x.produit).join(", ");
  const infos: [string, string][] = estCoop ? [
    ["N° D’ENREGISTREMENT", d.num_enregistrement || "—"],
    ["STATUT", `${d.formelle ? "Formelle" : "Informelle"} · ${f.forme_juridique_libelle || "forme juridique non précisée"}`],
    ["CRÉATION", d.date_creation ? `${dateFr(d.date_creation)}${d.anciennete_mois != null ? ` · ${d.anciennete_mois >= 12 ? `${Math.floor(d.anciennete_mois / 12)} an(s)` : `${d.anciennete_mois} mois`} d’activité` : ""}` : "—"],
    ["MEMBRES", `${fmt(m.actifs)} actifs sur ${fmt(m.total)} · ${fmt(m.femmes)} femmes${m.total ? ` (${fmt((n(m.femmes) / n(m.total)) * 100)} %)` : ""}`],
    ["CULTURES", cultures || "—"],
    ["FORMALISATION", `Indice ${fmt(f.indice)}/100 · ${f.palier || "—"} · ${fmt(f.nb_documents)} pièce(s) jointe(s)`],
    ["RESPONSABLE", d.responsable ? `${d.responsable.nom}` : "—"],
    ["CONTACT", [masquerTel(d.phone), d.email].filter(Boolean).join(" · ")],
  ] : [
    ["NOM COMPLET", d.nom || "—"],
    ["SEXE · ÂGE", [d.sexe === "F" ? "Féminin" : d.sexe === "M" ? "Masculin" : d.sexe, d.age ? `${d.age} ans` : null].filter(Boolean).join(" · ") || "—"],
    ["ÉTAT CIVIL", [d.etat_civil, d.taille_menage ? `${d.taille_menage} personne(s) au ménage` : null].filter(Boolean).join(" · ") || "—"],
    ["PIÈCE D’IDENTITÉ", d.kyc?.piece ? String(d.kyc.piece).replace(/(\d+)(\d{4})$/, (_x: string, a: string, b: string) => "•".repeat(Math.min(4, a.length)) + b) : "—"],
    ["TÉLÉPHONE", `${masquerTel(d.phone)}${d.mobile_money ? " · mobile money" : ""}`],
    ["MEMBRE DEPUIS", (() => { const a = (d.adhesions || [])[0]; return a ? `${dateFr(a.date_adhesion)} · cotisation ${a.cotisation_a_jour ? "à jour" : "en retard"}` : "—"; })()],
    ["EXPLOITATION", [d.hectares_cultives ? `${fmt(d.hectares_cultives, 2)} ha déclarés` : null, detail.parcelles?.liste?.length ? `${detail.parcelles.liste.length} parcelle(s)` : "aucune parcelle enregistrée"].filter(Boolean).join(" · ")],
  ];
  let yi = yBloc + 1;
  for (const [k, v] of infos) {
    police(6.2, "bold", GRIS); doc.text(t(k), xInfos, yi + 2.6);
    police(8.3, "normal", ENCRE);
    const lignes = doc.splitTextToSize(t(v), largeurInfos - 29).slice(0, 2);
    doc.text(lignes, xInfos + 29, yi + 2.8);
    yi += 3.4 + lignes.length * 3.5;
    doc.setDrawColor(...LIGNE); doc.setLineWidth(0.2); doc.line(xInfos, yi, xInfos + largeurInfos, yi); yi += 1.2;
  }
  // Carte du score
  const xs = 130, ws = L - M - xs, hs = 48;
  doc.setFillColor(...VERT); doc.roundedRect(xs, yBloc, ws, hs, 3, 3, "F");
  police(6.5, "bold", OR); doc.setCharSpace(0.4); doc.text(t("SCORE DE CRÉDIT INDICATIF"), xs + 5, yBloc + 7); doc.setCharSpace(0);
  police(30, "bold", [255, 255, 255]); doc.text(String(s.score ?? "—"), xs + 5, yBloc + 21);
  const sw = doc.getTextWidth(String(s.score ?? "—"));
  police(10, "normal", [190, 205, 196]); doc.text("/ 100", xs + 7 + sw, yBloc + 21);
  doc.setFillColor(...ORANGE); doc.roundedRect(xs + ws - 21, yBloc + 11, 16, 10, 2, 2, "F");
  police(15, "bold", [255, 255, 255]); doc.text(String(s.classe || "—"), xs + ws - 13, yBloc + 18.3, { align: "center" });
  const classes = ["E", "D", "C", "B", "A"], wc = (ws - 10) / 5;
  classes.forEach((k, i) => {
    doc.setFillColor(...COULEUR_CLASSE[k]); doc.rect(xs + 5 + i * wc, yBloc + 27, wc, 2.6, "F");
    police(5.5, "normal", [190, 205, 196]); doc.text(k, xs + 5 + i * wc + wc / 2, yBloc + 33, { align: "center" });
    if (k === s.classe) { doc.setFillColor(255, 255, 255); const cx = xs + 5 + i * wc + wc / 2; doc.triangle(cx - 1.4, yBloc + 24.2, cx + 1.4, yBloc + 24.2, cx, yBloc + 26.4, "F"); }
  });
  const conf = n(detail.confiance?.pct);
  police(6.8, "normal", [220, 230, 224]); doc.text(t("Confiance (complétude des données)"), xs + 5, yBloc + 39);
  police(7, "bold", [255, 255, 255]); doc.text(`${conf} %`, xs + ws - 5, yBloc + 39, { align: "right" });
  doc.setFillColor(58, 84, 68); doc.roundedRect(xs + 5, yBloc + 41.5, ws - 10, 1.6, 0.8, 0.8, "F");
  if (conf > 0) { doc.setFillColor(...ORANGE); doc.roundedRect(xs + 5, yBloc + 41.5, ((ws - 10) * conf) / 100, 1.6, 0.8, 0.8, "F"); }
  y = Math.max(yi, yBloc + hs, estCoop ? 0 : yBloc + 50) + 4;
  if (!estCoop && d.kyc?.verifie) paragraphe(`Photo et pièce d’identité vérifiées${d.kyc?.date_verification ? ` le ${dateFr(d.kyc.date_verification)}` : ""}.`, 7, GRIS);

  // Demande de crédit
  titreSection("Demande de crédit");
  const ech: any[] = detail.echeancier || [];
  const montantCdf = n(detail.montant_cdf);
  const enUsd = c.currency === "USD";
  const wt = (LARG - 9) / 4;
  const periodeTxt = ech.length ? `${MOIS_LONGS[new Date(ech[0].date).getMonth()]} ${new Date(ech[0].date).getFullYear()} – ${MOIS_LONGS[new Date(ech[ech.length - 1].date).getMonth()]} ${new Date(ech[ech.length - 1].date).getFullYear()}` : "";
  tuile(M, wt, 20, "Montant demandé", `${fmt(c.montant, enUsd ? 2 : 0)} ${enUsd ? "USD" : "CDF"}`, enUsd ? `env. ${fmt(montantCdf)} CDF (taux ${fmt(taux)})` : usd(montantCdf, taux), true);
  tuile(M + (wt + 3), wt, 20, "Durée", `${c.periode_remboursement ?? "—"} mois`, periodeTxt || (c.campagne ? `campagne ${c.campagne} ${c.annee || ""}` : ""));
  tuile(M + 2 * (wt + 3), wt, 20, "Échéances", ech.length ? `${ech.length} × ${fmt(ech[0].montant)}` : "—", `CDF par mois${n(taux) && ech.length ? ` (env. ${fmt(n(ech[0].montant) / n(taux))} USD)` : ""}`);
  tuile(M + 3 * (wt + 3), wt, 20, "Capital à rembourser", fmt(montantCdf), "CDF, hors intérêts : taux fixé par la banque");
  y += 24;
  const garTxt = (detail.garanties?.liste || []).map((g: any) => `${g.libelle}${g.valeur_cdf ? ` (${fmt(g.valeur_cdf)} CDF)` : ""}`).join(", ");
  police(8.8, "bold", ENCRE);
  const objet = doc.splitTextToSize(t(`Objet : ${motifLisible(c) || "—"}${c.motif_autre ? ` (${c.motif_autre})` : ""}. Garanties proposées : ${garTxt || "aucune"}. Source de remboursement indicative : ventes des récoltes livrées à la coopérative.`), LARG);
  police(8.8, "normal", ENCRE); doc.text(objet, M, y); y += objet.length * 3.8 + 3;

  // Calendrier : 12 mois à partir du décaissement
  titreSection("Calendrier : saisons, décaissement et échéances");
  const debut = new Date(detail.echeancier_debut || Date.now());
  const mw = LARG / 12;
  const moisCal = Array.from({ length: 12 }, (_, i) => { const dt = new Date(debut.getFullYear(), debut.getMonth() + i, 1); return { m: dt.getMonth(), a: dt.getFullYear() }; });
  besoin(36);
  police(6.8, "bold", GRIS);
  moisCal.forEach((x, i) => doc.text(t(MOIS[x.m]), M + i * mw + mw / 2, y, { align: "center" }));
  const yb = y + 2.5;
  doc.setDrawColor(...LIGNE); doc.setLineWidth(0.15);
  for (let i = 0; i <= 12; i++) doc.line(M + i * mw, yb - 1, M + i * mw, yb + 15);
  let i0 = 0;
  while (i0 < 12) {
    const code = saisonDuMois(moisCal[i0].m);
    let i1 = i0; while (i1 + 1 < 12 && saisonDuMois(moisCal[i1 + 1].m) === code) i1++;
    const largeur = (i1 - i0 + 1) * mw;
    doc.setFillColor(...COULEUR_SAISON[code]); doc.roundedRect(M + i0 * mw + 0.4, yb, largeur - 0.8, 6, 1.2, 1.2, "F");
    const anneeS = code === "A" && moisCal[i0].m === 0 ? moisCal[i0].a - 1 : moisCal[i0].a;
    const lib = largeur > 60 ? (code === "B" ? `Saison B ${anneeS} (févr. – juin)` : code === "C" ? `Saison C ${anneeS} (juil. – août)` : `Saison A ${anneeS}/${String(anneeS + 1).slice(2)} (sept. – janv.)`) : largeur > 22 ? `Saison ${code}` : code;
    police(6.5, "bold", [255, 255, 255]); doc.text(t(lib), M + i0 * mw + largeur / 2, yb + 4.1, { align: "center" });
    i0 = i1 + 1;
  }
  // Trésorerie tendue : mois sans livraison dans l'historique
  const parMois: any[] = p.par_mois || [];
  if (parMois.some((x) => x.valeur_cdf)) {
    let j0 = 0;
    while (j0 < 12) {
      const vide = (k: number) => !parMois[moisCal[k].m]?.valeur_cdf;
      if (!vide(j0)) { j0++; continue; }
      let j1 = j0; while (j1 + 1 < 12 && vide(j1 + 1)) j1++;
      doc.setFillColor(253, 232, 232); doc.rect(M + j0 * mw + 0.4, yb + 7.5, (j1 - j0 + 1) * mw - 0.8, 4.2, "F");
      police(5.8, "normal", ROUGE); doc.text(t((j1 - j0 + 1) * mw > 24 ? "Trésorerie tendue" : "Tendue"), M + (j0 + (j1 - j0 + 1) / 2) * mw, yb + 10.4, { align: "center" });
      j0 = j1 + 1;
    }
  }
  const xDate = (dt: Date) => { const idx = (dt.getFullYear() - moisCal[0].a) * 12 + dt.getMonth() - moisCal[0].m; const jours = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate(); return idx < 0 || idx > 11 ? null : M + (idx + (dt.getDate() - 0.5) / jours) * mw; };
  const marqueur = (dt: Date, label: string | null, bas: number) => {
    const x = xDate(dt); if (x == null) return;
    doc.setDrawColor(...ORANGE); doc.setLineWidth(0.3); doc.setLineDashPattern([0.8, 0.8], 0); doc.line(x, yb + 6, x, yb + 15); doc.setLineDashPattern([], 0);
    doc.setFillColor(...ORANGE); doc.triangle(x - 1.5, yb + 17.4, x + 1.5, yb + 17.4, x, yb + 15, "F");
    if (!label) return;
    police(6.2, "bold", ENCRE); doc.text(t(label), x, yb + 20.5 + bas, { align: "center" });
    police(5.8, "normal", GRIS); doc.text(`${String(dt.getDate()).padStart(2, "0")}/${String(dt.getMonth() + 1).padStart(2, "0")}`, x, yb + 23.3 + bas, { align: "center" });
  };
  marqueur(debut, "Décaissement", 0);
  const visibles = ech.filter((e) => xDate(new Date(e.date)) != null);
  // Au-delà de 6 échéances visibles, étiquettes une sur trois (plus la dernière) pour rester lisible.
  visibles.forEach((e, k) => marqueur(new Date(e.date), visibles.length <= 6 || k % 3 === 0 || k === visibles.length - 1 ? `Éch. ${e.numero}` : null, 0));
  y = yb + 26;
  if (ech.length > visibles.length) paragraphe(`${visibles.length} échéance(s) mensuelle(s) sur cette période, ${ech.length - visibles.length} au-delà (dernière le ${dateFr(ech[ech.length - 1].date)}).`, 7, GRIS);

  // Indicateurs clés
  titreSection("Indicateurs clés");
  besoin(26);
  const r = detail.remboursement || {};
  const dscr = s.dscr_retenu;
  tuile(M, wt, 20, `Valeur livrée · ${p.saisons_actives || 0} saison(s)`, p.valeur_indicative_cdf != null ? fmtM(p.valeur_indicative_cdf) : "—", `CDF${p.valeur_reelle_cdf ? "" : " · estimée au prix de vente coop."}`);
  tuile(M + (wt + 3), wt, 20, estCoop ? "Ventes encaissées" : "Livraisons", estCoop ? fmtM(detail.ventes?.montant_encaisse_cdf) : `${fmt(p.nombre)}`, estCoop ? `CDF · ${fmt(detail.ventes?.encaissees)} commande(s)` : `${fmt(p.quantite_totale)} kg livrés`);
  tuile(M + 2 * (wt + 3), wt, 20, "Remboursement", r.taux_remboursement_pct != null ? `${fmt(r.taux_remboursement_pct, 1)} %` : r.accordes ? `${fmt(r.en_cours)} en cours` : "Premier crédit", `${fmt(r.soldes)} soldé(s) · ${fmt(r.defauts)} défaut(s)${r.retard_max_jours ? ` · retard max ${r.retard_max_jours} j` : ""}`);
  tuile(M + 3 * (wt + 3), wt, 20, "Capacité de remboursement", dscr != null ? `${fmt(dscr, 2)} ×` : "—", dscr != null ? `${s.dscr_source === "indicatif" ? "indicative · " : ""}seuil indicatif >= 1,25` : "non calculable : revenus non valorisés");
  y += 24;

  // Lecture rapide
  const puces = [
    ...(s.points_forts || []).slice(0, 3),
    (s.points_attention || []).length ? `Points de vigilance : ${(s.points_attention || []).slice(0, 3).map((x: string) => x.replace(/\.$/, "").replace(/^./, (l: string) => l.toLowerCase())).join(" ; ")}.` : null,
  ].filter(Boolean) as string[];
  police(8.4, "normal", ENCRE);
  const blocs = puces.map((x) => doc.splitTextToSize(t(`• ${x}`), LARG - 12));
  const reco = doc.splitTextToSize(t(`Recommandation indicative : ${RECO[s.recommandation] || "—"}`), LARG - 12);
  const hLect = 10 + blocs.reduce((h, b) => h + b.length * 3.7, 0) + reco.length * 3.7 + 3;
  besoin(hLect + 2);
  doc.setFillColor(...FOND_VERT); doc.rect(M, y, LARG, hLect, "F"); doc.setFillColor(...VERT_MOYEN); doc.rect(M, y, 1.2, hLect, "F");
  police(9, "bold", VERT_MOYEN); doc.text(t("Lecture rapide pour le comité de crédit"), M + 6, y + 6);
  let yl = y + 11;
  police(8.4, "normal", ENCRE);
  for (const b of blocs) { doc.text(b, M + 6, yl); yl += b.length * 3.7; }
  police(8.4, "bold", ENCRE); doc.text(reco, M + 6, yl + 1);
  y += hLect + 6;

  // ---------- Page 2 : formalisation, performance ----------
  nouvellePage();
  if (estCoop) {
    titreSection("Formalisation de la coopérative");
    tableau(null, [
      ["Statut juridique", `${d.formelle ? "Formelle (enregistrée)" : "Informelle"} · ${f.forme_juridique_libelle || "forme juridique non précisée"}`],
      ["N° d’enregistrement", d.num_enregistrement || "—"],
      ["Date de création", d.date_creation ? dateFr(d.date_creation) : "non renseignée"],
      ["Indice de formalisation", `${fmt(f.indice)} / 100 · ${f.palier || "—"} (statut ${fmt(f.composantes?.statut)}/30 · pièces ${fmt(f.composantes?.documents)}/40 · import-export ${fmt(f.composantes?.import_export)}/15 · compte ${fmt(f.composantes?.compte)}/15)`],
      ["Compte bancaire · mobile money business", `${f.compte_bancaire ? "compte bancaire déclaré" : "aucun compte bancaire"} · ${f.mobile_money_business ? "mobile money business : oui" : "mobile money business : non"}`],
      ["Pièces jointes déposées", `${fmt(f.nb_documents)} (liste en dernière page)`],
    ], { columnStyles: { 0: { cellWidth: 58, fontStyle: "bold", textColor: GRIS } }, alternateRowStyles: {} });
    if (f.documents_obligatoires?.length) {
      tableau(["Pièce obligatoire (selon la forme juridique)", "Statut"], f.documents_obligatoires.map((o: any) => [o.libelle, o.satisfait ? `Fournie${o.piece ? ` (pièce ${o.piece})` : ""}` : "Manquante"]), {
        didParseCell: (h: any) => { if (h.section === "body" && h.column.index === 1) { h.cell.styles.textColor = String(h.cell.raw).startsWith("Fournie") ? VERT_MOYEN : ROUGE; h.cell.styles.fontStyle = "bold"; } },
      });
    } else paragraphe("Forme juridique non précisée : la liste des pièces obligatoires ne peut pas être établie. À compléter par la coopérative.", 8.3, GRIS);
  }

  const saisons: any[] = (p.par_saison || []).slice(-4);
  titreSection("Performance par saison culturale");
  paragraphe("Calendrier : saison A de septembre à janvier, saison B de février à juin, saison C de juillet à août. Valeurs au prix réel quand il est enregistré, sinon estimées au prix de vente de la coopérative.", 7.5, GRIS);
  if (saisons.length) {
    const tot = (k: string) => fmt(saisons.reduce((a, x) => a + n(x[k]), 0));
    const lignes: any[][] = [
      ["Période", ...saisons.map((x) => x.periode), "—"],
      ["Cultures", ...saisons.map((x) => { const l = x.produits || []; return l.length ? `${l.slice(0, 3).join(", ")}${l.length > 3 ? ` + ${l.length - 3} autre(s)` : ""}` : "—"; }), "—"],
      ...(estCoop ? [["Membres participants", ...saisons.map((x) => fmt(x.participants)), "—"]] : []),
      ["Livraisons", ...saisons.map((x) => fmt(x.nombre)), tot("nombre")],
      ["Quantité livrée (kg)", ...saisons.map((x) => fmt(x.quantite)), tot("quantite")],
      ["Prix moyen (CDF/kg)", ...saisons.map((x) => (x.prix_moyen_cdf != null ? fmt(x.prix_moyen_cdf) : "—")), "—"],
      ["Valeur (CDF)", ...saisons.map((x) => (x.valeur_cdf != null ? fmt(x.valeur_cdf) : "—")), tot("valeur_cdf")],
      ["Valeur (USD)", ...saisons.map((x) => (x.valeur_cdf != null && n(taux) ? fmt(n(x.valeur_cdf) / n(taux)) : "—")), n(taux) ? fmt(saisons.reduce((a, x) => a + n(x.valeur_cdf), 0) / n(taux)) : "—"],
    ];
    const cols: any = {}; for (let k = 1; k <= saisons.length + 1; k++) cols[k] = { halign: "right" };
    cols[saisons.length + 1] = { halign: "right", cellWidth: 25, fontStyle: "bold" };
    tableau(["Indicateur", ...saisons.map((x) => x.saison), "Total"], lignes, { columnStyles: { 0: { fontStyle: "bold", cellWidth: 40 }, ...cols } });

    // Graphiques : valeur par saison et saisonnalité mensuelle
    besoin(62);
    const graphique = (x0: number, w: number, titre: string, barres: { label: string; v: number }[]) => {
      doc.setDrawColor(...LIGNE); doc.setLineWidth(0.3); doc.roundedRect(x0, y, w, 56, 2, 2, "S");
      police(8.5, "bold", ENCRE); doc.text(t(titre), x0 + 4, y + 6);
      const gx = x0 + 11, gy = y + 12, gw = w - 15, gh = 34;
      const max = Math.max(1, ...barres.map((b) => b.v));
      const pas = Math.pow(10, Math.floor(Math.log10(max))); const haut = Math.ceil(max / pas) * pas;
      const unite = max >= 1e6 ? 1e6 : max >= 1e3 ? 1e3 : 1;
      const val = (v: number) => fmt(v / unite, unite === 1 ? 0 : v / unite < 10 ? 1 : 0);
      for (let k = 0; k <= 4; k++) {
        const yy = gy + gh - (gh * k) / 4;
        doc.setDrawColor(235, 238, 242); doc.setLineWidth(0.15); doc.line(gx, yy, gx + gw, yy);
        police(5.8, "normal", GRIS); doc.text(val((haut * k) / 4), gx - 1.5, yy + 1, { align: "right" });
      }
      const bwid = gw / barres.length;
      barres.forEach((b, k) => {
        const h = (b.v / haut) * gh;
        if (b.v > 0) {
          doc.setFillColor(...VERT_MOYEN); doc.rect(gx + k * bwid + bwid * 0.18, gy + gh - Math.max(h, 0.4), bwid * 0.64, Math.max(h, 0.4), "F");
          police(barres.length > 6 ? 5 : 5.8, "bold", ENCRE); doc.text(val(b.v), gx + k * bwid + bwid / 2, gy + gh - Math.max(h, 0.4) - 1.2, { align: "center" });
        }
        police(5.8, "normal", GRIS); doc.text(t(b.label), gx + k * bwid + bwid / 2, gy + gh + 4, { align: "center" });
      });
      police(5.8, "normal", GRIS); doc.text(t(unite === 1e6 ? "Valeurs en millions de CDF" : unite === 1e3 ? "Valeurs en milliers de CDF" : "Valeurs en CDF"), x0 + 4, y + 53);
    };
    const wg = (LARG - 4) / 2;
    graphique(M, wg, "Valeur livrée par saison", saisons.map((x) => ({ label: x.saison.replace("Saison ", ""), v: n(x.valeur_cdf) })));
    graphique(M + wg + 4, wg, "Saisonnalité : valeur livrée par mois", parMois.map((x) => ({ label: MOIS[x.mois - 1], v: n(x.valeur_cdf) })));
    y += 60;
    const vides = parMois.filter((x) => !x.valeur_cdf).map((x) => MOIS_LONGS[x.mois - 1]);
    if (parMois.some((x) => x.valeur_cdf)) paragraphe(`Lecture : ${vides.length ? `aucune livraison en ${vides.join(", ")} : ce sont les périodes de trésorerie tendue, à éviter pour les échéances.` : "des livraisons ont lieu tous les mois de l’année."}`, 7.8, GRIS);
  } else paragraphe("Aucune livraison enregistrée sur la plateforme.", 8.3, GRIS);

  if (!estCoop) {
    titreSection("Exploitation : parcelles cultivées");
    const pl: any[] = detail.parcelles?.liste || [];
    if (pl.length) tableau(["Parcelle", "Saison", "Culture", "Superficie", "Lieu", "Statut foncier"], [...pl.map((x) => [x.code, x.saison || "—", x.culture || "—", x.superficie_ha != null ? `${fmt(x.superficie_ha, 2)} ha` : "—", x.lieu || "—", x.tenure || "—"]), ["Total", "", "", `${fmt(detail.parcelles.total_ha, 2)} ha`, `GPS : ${detail.parcelles.gps} sur ${pl.length}`, ""]]);
    else paragraphe(`Aucune parcelle enregistrée sur la plateforme${d.hectares_cultives ? ` (surface déclarée par le membre : ${fmt(d.hectares_cultives, 2)} ha)` : ""}.`, 8.3, GRIS);
  } else if (detail.stock || detail.ventes) {
    titreSection("Stock et ventes de la coopérative");
    tableau(["Indicateur", "Valeur", "Lecture"], [
      ["Produits en stock", fmt(detail.stock?.produits), `${fmt(detail.stock?.en_ligne)} en ligne sur le marché`],
      ["Valeur du stock", `${fmt(detail.stock?.valeur_cdf)} CDF`, "au prix de vente de la coopérative"],
      ["Commandes reçues", fmt(detail.ventes?.commandes), (detail.ventes?.par_etat || []).map((x: any) => `${x.libelle} : ${x.nombre}`).join(" · ")],
      ["Ventes encaissées", `${fmt(detail.ventes?.montant_encaisse_cdf)} CDF`, `${fmt(detail.ventes?.encaissees)} commande(s) payée(s) ou livrée(s)`],
    ], { columnStyles: { 0: { fontStyle: "bold" }, 1: { halign: "right" } } });
  }

  titreSection("Cash flow et capacité de remboursement");
  const cf = detail.cashflow_bancable || {};
  const di = detail.dscr_indicatif;
  const dep = detail.depenses;
  tableau(["Poste", "CDF", "Lecture"], [
    ["Encaissements réels enregistrés", fmt(cf.total_encaissements_cdf), "montants réellement payés sur la plateforme"],
    ["Cash flow net cumulé", fmt(cf.cash_flow_net_cumule_cdf), `${(cf.par_saison || []).length} saison(s) avec mouvements`],
    ["Cash flow net moyen par saison", fmt(cf.cash_flow_net_moyen_par_saison_cdf), detail.cashflow_source === "demande" ? "figé au moment de la demande" : "calculé à la date du dossier"],
    ...(di ? [["Revenu moyen par saison (indicatif)", fmt(di.revenu_moyen_saison_cdf), di.base || "valeur des livraisons au prix de vente"]] : []),
    ...(di ? [["Échéance par saison", fmt(di.echeance_par_saison_cdf), `${c.periode_remboursement} mois de remboursement`]] : []),
    ...(!estCoop ? [["Dépenses de production déclarées", dep?.nombre ? fmt(dep.total_cdf) : "—", dep?.nombre ? `${dep.nombre} ligne(s)` : "non déclarées : cash flow peut-être surestimé"]] : []),
    ["Capacité de remboursement (DSCR)", dscr != null ? `${fmt(dscr, 2)} ×` : "—", dscr != null ? `${s.dscr_source === "indicatif" ? "indicative" : "réelle"} · seuil indicatif >= 1,25` : "non calculable"],
  ], { columnStyles: { 0: { fontStyle: "bold" }, 1: { halign: "right", cellWidth: 32 } } });

  // ---------- Historique, garanties, risques, score ----------
  titreSection("Historique de crédit");
  const histo: any[] = detail.historique?.credits || [];
  if (histo.length) {
    tableau(["Réf.", "Date", "Objet", "Montant", "Statut", "Remboursement", "Retard max."], histo.map((h) => [reference(h), dateFr(h.date), motifLisible(h) || "—", `${fmt(h.montant, h.currency === "USD" ? 2 : 0)} ${h.currency === "USD" ? "USD" : "CDF"}`, STATUTS[h.status]?.label || "—", h.statut_remboursement ? REMBOURSEMENT[h.statut_remboursement] : "—", h.retard_max_jours ? `${h.retard_max_jours} j` : "—"]), { columnStyles: { 0: { fontStyle: "bold" }, 3: { halign: "right" } } });
  } else paragraphe("Aucune autre demande de crédit : première demande de ce demandeur.", 8.3, GRIS);
  if (estCoop && detail.remboursement_membres) {
    const rm = detail.remboursement_membres;
    paragraphe(`Crédits des membres de la coopérative : ${fmt(rm.accordes)} accordé(s) sur ${fmt(rm.demandes)} · ${fmt(rm.soldes)} soldé(s) · ${fmt(rm.defauts)} défaut(s)${rm.taux_remboursement_pct != null ? ` · taux de remboursement ${fmt(rm.taux_remboursement_pct, 1)} %` : ""}.`, 8, GRIS);
  }

  titreSection("Garanties proposées");
  const gl: any[] = detail.garanties?.liste || [];
  if (gl.length) {
    tableau(["Garantie", "Valeur (CDF)", "Valeur (USD)", "Statut"], [
      ...gl.map((g) => [g.libelle, g.valeur_cdf ? fmt(g.valeur_cdf) : "—", g.valeur_cdf && n(taux) ? fmt(n(g.valeur_cdf) / n(taux)) : "—", g.valeur_cdf ? "Valeur déclarée, à vérifier" : "Non chiffrée"]),
      ["Total des garanties chiffrées", fmt(detail.garanties.total_cdf), n(taux) ? fmt(n(detail.garanties.total_cdf) / n(taux)) : "—", detail.garanties.couverture_pct != null ? `${fmt(detail.garanties.couverture_pct)} % du montant demandé` : "—"],
    ], {
      columnStyles: { 0: { fontStyle: "bold" }, 1: { halign: "right" }, 2: { halign: "right" } },
      didParseCell: (h: any) => { if (h.section === "body" && h.row.index === gl.length) { h.cell.styles.fillColor = FOND_VERT; h.cell.styles.fontStyle = "bold"; } },
    });
  } else paragraphe("Aucune garantie déclarée par le demandeur.", 8.3, GRIS);

  titreSection("Risques et mesures d’atténuation");
  const NIV: Record<string, RGB> = { Faible: VERT_MOYEN, Moyen: ORANGE, "Élevé": ROUGE };
  tableau(["Risque", "Niveau", "Mesure d’atténuation"], (detail.risques || []).map((x: any) => [x.risque, x.niveau, x.mesure]), {
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 62 }, 1: { cellWidth: 22 } },
    didParseCell: (h: any) => { if (h.section === "body" && h.column.index === 1) { h.cell.styles.textColor = NIV[String(h.cell.raw)] || ENCRE; h.cell.styles.fontStyle = "bold"; } },
  });

  titreSection("Détail du score (modèle v1.0, indicatif)");
  for (const k of s.detail_score || []) {
    besoin(10);
    police(8.6, "bold", ENCRE); doc.text(t(k.critere), M, y);
    police(6.8, "normal", GRIS); doc.text(doc.splitTextToSize(t(`Poids ${k.poids} % · ${k.justification}`), 100)[0], M, y + 3.4);
    const xb = 120, wb = 56, pct = k.points / k.max;
    doc.setFillColor(226, 230, 228); doc.roundedRect(xb, y - 1.6, wb, 2.6, 1.3, 1.3, "F");
    const coul: RGB = pct >= 0.75 ? VERT_MOYEN : pct >= 0.5 ? [132, 176, 64] : pct >= 0.3 ? [190, 124, 32] : ROUGE;
    if (pct > 0) { doc.setFillColor(...coul); doc.roundedRect(xb, y - 1.6, wb * pct, 2.6, 1.3, 1.3, "F"); }
    police(8.6, "bold", ENCRE); doc.text(`${k.points} / ${k.max}`, L - M, y + 0.4, { align: "right" });
    y += 8.5;
  }
  doc.setDrawColor(...VERT_MOYEN); doc.setLineWidth(0.4); doc.line(M, y - 3, L - M, y - 3);
  police(10, "bold", ENCRE); doc.text("Score total", M, y + 2);
  police(11, "bold", ORANGE); doc.text(`${s.score ?? "—"} / 100 · classe ${s.classe || "—"}`, L - M, y + 2, { align: "right" });
  y += 9;

  const manquants: string[] = [
    ...(s.donnees_manquantes || []),
    ...((detail.confiance?.manquants || []).length ? [`Non renseigné sur la plateforme : ${detail.confiance.manquants.map((x: string) => x.toLowerCase()).join(", ")}.`] : []),
  ];
  if (manquants.length) {
    police(8.4, "normal", ENCRE);
    const lignesM = manquants.map((x) => doc.splitTextToSize(t(`• ${x}`), LARG - 12));
    const hM = 10 + lignesM.reduce((h, b) => h + b.length * 3.7, 0);
    besoin(hM + 2);
    doc.setFillColor(...FOND_ORANGE); doc.rect(M, y, LARG, hM, "F"); doc.setFillColor(...ORANGE); doc.rect(M, y, 1.2, hM, "F");
    police(9, "bold", ORANGE); doc.text(t("Données manquantes qui amélioreraient le score"), M + 6, y + 6);
    let ym = y + 11; police(8.4, "normal", ENCRE);
    for (const b of lignesM) { doc.text(b, M + 6, ym); ym += b.length * 3.7; }
    y += hM + 6;
  }

  // ---------- Pièces jointes, consentement, signatures ----------
  besoin(70);
  const pj: any[] = detail.pieces_jointes || [];
  const yP = y;
  police(9, "bold", ENCRE); doc.text(t("Pièces jointes"), M, y);
  police(7.6, "normal", ENCRE);
  let yp = y + 5;
  if (pj.length) for (const x of pj) { doc.text(doc.splitTextToSize(t(`${x.code} · ${x.libelle}${x.date_ajout ? ` (${dateFr(x.date_ajout)})` : ""}`), 64), M, yp); yp += 3.6; }
  else { doc.text(t("Aucune pièce jointe déposée."), M, yp); yp += 3.6; }
  police(9, "bold", ENCRE); doc.text(t("Consentement et traçabilité"), 86, yP);
  const consent = estCoop
    ? `La coopérative a adressé ce dossier à ${banque || "l’institution financière"} via la plateforme le ${dateFr(dateCredit(c))}.`
    : `${d.nom} ${d.kyc?.consentement ? "a consenti au partage de ses données (identité, activité agricole, livraisons)" : "n’a pas encore enregistré son consentement au partage de ses données"} avec ${banque || "l’institution financière"}.`;
  police(7.6, "normal", ENCRE);
  const lc = doc.splitTextToSize(t(`${consent} Les chiffres « réels » proviennent des paiements enregistrés sur la plateforme ; les valeurs « indicatives » sont estimées au prix de vente de la coopérative.`), 78);
  doc.text(lc, 86, yP + 5);
  doc.setDrawColor(...VERT); doc.setLineWidth(0.4); doc.roundedRect(L - M - 24, yP - 3, 24, 20, 1.5, 1.5, "S");
  police(5.8, "normal", GRIS); doc.text(t("Référence de vérification"), L - M - 12, yP + 1.5, { align: "center" });
  police(9, "bold", VERT); doc.text(ref, L - M - 12, yP + 8, { align: "center" });
  police(6, "normal", GRIS); doc.text(t(emis), L - M - 12, yP + 12.5, { align: "center" });
  y = Math.max(yp, yP + 5 + lc.length * 3.3, yP + 20) + 6;
  police(8.2, "normal", ENCRE);
  doc.text(t(`Décision de la banque :   [  ] Validée    [  ] En examen    [  ] Rejetée          Statut actuel : ${STATUTS[c.status]?.label || "—"}`), M, y);
  y += 18;
  const signataires = estCoop
    ? ["Le/la président(e) de la coopérative", "Agent de vérification HewAgri Kivugreen", "Pour l’institution financière"]
    : ["Le/la demandeur(se)", "Le/la président(e) de la coopérative", "Pour l’institution financière"];
  signataires.forEach((sg, i) => {
    const cx = M + LARG / 6 + (i * LARG) / 3;
    doc.setDrawColor(...GRIS); doc.setLineWidth(0.25); doc.line(cx - 26, y, cx + 26, y);
    police(7.6, "normal", GRIS); doc.text(t(sg), cx, y + 4, { align: "center" });
  });

  // ---------- Pied de page sur toutes les pages ----------
  const total = doc.getNumberOfPages();
  for (let k = 1; k <= total; k++) {
    doc.setPage(k);
    doc.setDrawColor(...LIGNE); doc.setLineWidth(0.25); doc.line(M, 279, L - M, 279);
    police(6.8, "normal", GRIS); doc.text(t(`Dossier généré par la plateforme HewAgri Kivugreen · Réf. ${ref}`), M, 282.5);
    police(7, "bold", ENCRE); doc.text(`Page ${k} / ${total}`, L - M, 282.5, { align: "right" });
    police(6, "normal", GRIS);
    doc.text(t(`Taux indicatif : 1 USD = ${fmt(taux)} CDF (à actualiser à la date de décision) · Score indicatif : la décision de crédit appartient à l’institution financière.`), M, 286);
    doc.text(t(`Document confidentiel, réservé à ${banque || "l’institution destinataire"}. Données issues de la plateforme au ${emis}.`), M, 289);
  }
  doc.save(`Dossier_Credit_${estCoop ? "Cooperative" : "Membre"}_${t(d.nom || ref).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "_")}_${ref}.pdf`);
}
