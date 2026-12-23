"use client";
import MemberHistoryDrawer from "@/app/(app)/creditbank/creditbymember/components/MemberHistoryDrawer";
import { generateCreditsPdf } from "@/components/docs/creditspdf";
import useAuth from "@/controller/hooks/useAuth";
import { _banks } from "@/controller/tanstack/banks/getBanks.service";
import { _categorieCooperative } from "@/controller/tanstack/categorieCooperative/getCategCooperative.service";
import { _credits } from "@/controller/tanstack/credits/getCredits.service";
import useDeleteCredit from "@/controller/tanstack/credits/useDeleteCredit";
import { _identification } from "@/controller/tanstack/identification/getIdentification.service";
import { _province } from "@/controller/tanstack/province/getProvince.service";
import { frenchFormattedDate } from "@/lib/dates";
import { Drawer, Input, Popconfirm, Segmented, Select, Spin, Tooltip } from "antd";
import {
  Banknote, Building2, CheckCircle2, Clock, FileSearch, History, Landmark, Printer, Search, ShieldCheck, Trash2, XCircle,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import { useQuery } from "react-query";

/* status : 0 en attente, 2 en examen, 1 validé, 3 rejeté (model.credits.ts). */
const STATUTS: Record<number, { l: string; cls: string; barre: string; Icone: any }> = {
  0: { l: "En attente", cls: "bg-amber-50 text-amber-800 ring-amber-200", barre: "bg-amber-400", Icone: Clock },
  2: { l: "En examen", cls: "bg-sky-50 text-sky-700 ring-sky-200", barre: "bg-sky-500", Icone: FileSearch },
  1: { l: "Validé", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", barre: "bg-emerald-600", Icone: CheckCircle2 },
  3: { l: "Rejeté", cls: "bg-rose-50 text-rose-700 ring-rose-200", barre: "bg-rose-400", Icone: XCircle },
};
const ORDRE = [0, 2, 1, 3];
/* statut_remboursement des crédits validés (model.credits.ts). */
const REMB: Record<string, { l: string; cls: string }> = {
  en_cours: { l: "Remboursement en cours", cls: "text-sky-700" },
  solde: { l: "Soldé", cls: "text-emerald-700" },
  defaut: { l: "En défaut", cls: "text-rose-700 font-semibold" },
};
/* Libellés des motifs : helper.creditmotifs.ts (serveur). */
const MOTIFS: Record<string, string> = {
  semences: "Semences et plants", engrais: "Engrais", phytosanitaires: "Phytosanitaires", preparation_sol: "Préparation du sol",
  main_oeuvre: "Main-d'œuvre", location_terre: "Location de terre", irrigation: "Irrigation", materiel: "Petit matériel",
  post_recolte: "Séchage et stockage", transformation: "Transformation", transport: "Transport et vente", elevage: "Élevage",
  certification: "Certification", fonds_roulement: "Fonds de roulement", autre: "Autre",
};

const json = (v: any) => { if (Array.isArray(v)) return v; if (typeof v === "string") { try { const x = JSON.parse(v); return Array.isArray(x) ? x : []; } catch { return []; } } return []; };
const montant = (n: number, d = "CDF") => `${new Intl.NumberFormat("fr-FR").format(Math.round(Number(n) || 0))} ${d || "CDF"}`;
const parDevise = (cs: any[]) => {
  const m: Record<string, number> = {};
  cs.forEach((c) => { const d = c.currency || "CDF"; m[d] = (m[d] ?? 0) + (Number(c.montant) || 0); });
  return Object.entries(m).sort((a, b) => (a[0] === "CDF" ? -1 : b[0] === "CDF" ? 1 : 0)).map(([d, v]) => montant(v, d)).join(" + ") || "—";
};
const nom = (u: any) => [u?.nom, u?.postnom].filter(Boolean).join(" ").trim();
const dateDemande = (c: any) => c.created_at || c.createdat || c.createdAt;

/**
 * Toutes les demandes de crédit (membres et coopératives) : pipeline par
 * statut, montants par devise, motifs, garanties, banque. Lecture et
 * suppression ; la décision appartient aux banques partenaires.
 */
const Home = () => {
  const { token } = useAuth();
  const opts = { enabled: Boolean(token), retry: (n: number, e: any) => e?.response?.status !== 401 && n < 2 };
  const { data: dataCredits, isLoading } = useQuery("auth-credits", () => _credits(token!), opts);
  const { data: dataBanks } = useQuery("auth-banks-credits", () => _banks(token!), opts);
  const { data: dataProvince } = useQuery("auth-province", () => _province(token!), opts);
  const { data: dataIdentification } = useQuery("auth-profil2", () => _identification(token!), opts);
  const { data: dataCategCoop } = useQuery("auth-categ-coop", () => _categorieCooperative(token!), opts);
  const { mutateAsync: supprimer } = useDeleteCredit();

  const [statut, setStatut] = useState<number | "tous">("tous");
  const [type, setType] = useState<"tous" | "member" | "cooperative">("tous");
  const [coop, setCoop] = useState<number | undefined>();
  const [recherche, setRecherche] = useState("");
  const [detail, setDetail] = useState<any | null>(null);
  const [supprimes, setSupprimes] = useState<number[]>([]);
  const [historique, setHistorique] = useState<{ id: string; name: string; avatar?: string } | null>(null);

  const credits: any[] = useMemo(() => ((dataCredits as any)?.data?.rows ?? []).filter((c: any) => !supprimes.includes(c.id)), [dataCredits, supprimes]);
  const banques: any[] = ((dataBanks as any)?.data?.rows ?? []) as any[];
  const banque = (id: any) => banques.find((b) => Number(b.id) === Number(id))?.bank;
  const coops = useMemo(() => Array.from(new Map(credits.filter((c) => c.__tbl_ecom_cooperative).map((c) => [Number(c.id_cooperative), c.__tbl_ecom_cooperative.cooperative])).entries()).sort((a, b) => String(a[1]).localeCompare(String(b[1]))), [credits]);

  const q = recherche.trim().toLowerCase();
  const base = credits.filter((c) => (type === "tous" || c.type_credit === type) && (!coop || Number(c.id_cooperative) === coop)
    && (!q || [nom(c.__tbl_ecom_user), c.__tbl_ecom_user?.phone, c.__tbl_ecom_cooperative?.cooperative, c.motif, ...json(c.motifs).map((m: string) => MOTIFS[m] ?? m)].some((v) => String(v ?? "").toLowerCase().includes(q))));
  const visibles = base.filter((c) => statut === "tous" || Number(c.status) === statut);

  const valides = base.filter((c) => Number(c.status) === 1);
  const enCours = base.filter((c) => [0, 2].includes(Number(c.status)));
  const decides = base.filter((c) => [1, 3].includes(Number(c.status))).length;
  const garantis = base.filter((c) => json(c.garanties).length > 0).length;

  const effacer = async (id: number) => {
    try { await supprimer({ creditid: id, token: token! }); setSupprimes((s) => [...s, id]); setDetail(null); } catch (e) { console.error(e); }
  };

  const Statut = ({ s }: { s: number }) => { const x = STATUTS[s] ?? STATUTS[0]; return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${x.cls}`}><x.Icone className="h-3 w-3" />{x.l}</span>; };
  const Demandeur = ({ c }: { c: any }) => c.type_credit === "cooperative" || !c.__tbl_ecom_user ? (
    <span className="flex min-w-0 items-center gap-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"><Building2 className="h-4 w-4" /></span>
      <span className="min-w-0"><b className="block truncate text-slate-900">{c.__tbl_ecom_cooperative?.cooperative ?? "Coopérative"}</b><span className="text-[11px] text-slate-400">Crédit coopérative{c.__tbl_ecom_cooperative?.phone ? ` · ${c.__tbl_ecom_cooperative.phone}` : ""}</span></span>
    </span>
  ) : (
    <span className="flex min-w-0 items-center gap-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[12px] font-bold text-slate-600">{(c.__tbl_ecom_user?.nom ?? "?").slice(0, 1)}{(c.__tbl_ecom_user?.postnom ?? "").slice(0, 1)}</span>
      <span className="min-w-0"><b className="block truncate text-slate-900">{nom(c.__tbl_ecom_user)}</b><span className="block truncate text-[11px] text-slate-400">{c.__tbl_ecom_user?.phone} · {c.__tbl_ecom_cooperative?.cooperative ?? "—"}</span></span>
    </span>
  );

  const dc = detail; const coopD = dc?.__tbl_ecom_cooperative; const idents: any[] = ((dataIdentification as any)?.data?.rows ?? []) as any[];
  const personne = (id: any) => idents.find((u) => Number(u.id) === Number(id));
  const garD = json(dc?.garanties); const valGar = garD.reduce((n: number, g: any) => n + (Number(g.valeur_cdf) || 0), 0);

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Demandes de crédit</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">Toutes les demandes des membres et des coopératives : où elles en sont, pour quels montants, pourquoi, avec quelles garanties et auprès de quelle banque.</p>
        </div>
        <button onClick={() => generateCreditsPdf("Liste des credits", visibles)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Printer className="h-4 w-4" />Imprimer</button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Banknote, l: "Demandes", v: String(base.length), aide: `${base.filter((c) => c.type_credit === "member").length} membres · ${base.filter((c) => c.type_credit === "cooperative").length} coopératives` },
          { Icone: CheckCircle2, l: "Montant validé", v: parDevise(valides), aide: `${valides.length} crédit(s) validé(s)` },
          { Icone: Clock, l: "À traiter", v: String(enCours.length), aide: enCours.length ? parDevise(enCours) : "aucune demande en cours", alerte: enCours.length > 0 },
          { Icone: ShieldCheck, l: "Taux de validation", v: decides ? `${Math.round((valides.length / decides) * 100)} %` : "—", aide: `${garantis} avec garantie · ${base.filter((c) => c.statut_remboursement === "defaut").length} en défaut · ${base.filter((c) => c.statut_remboursement === "solde").length} soldé(s)` },
        ].map(({ Icone, l, v, aide, alerte }) => (
          <div key={l} className={`rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className={`h-3.5 w-3.5 ${alerte ? "text-amber-600" : "text-emerald-700"}`} />{l}</p>
            <p className={`mt-0.5 font-extrabold text-slate-900 ${v.includes(" + ") ? "text-[15px] leading-tight sm:text-[16px]" : "truncate text-[17px] sm:text-[21px]"}`} title={v}>
              {v.split(" + ").map((x, i) => <span key={i} className="block truncate">{i ? `+ ${x}` : x}</span>)}
            </p>
            <p className="truncate text-[11.5px] text-slate-500" title={aide}>{aide}</p>
          </div>
        ))}
      </div>

      {/* --------------------------- Pipeline par statut --------------------------- */}
      {base.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100">
            {ORDRE.map((s) => { const n = base.filter((c) => Number(c.status) === s).length; return n ? <span key={s} className={`${STATUTS[s].barre} border-r-2 border-white last:border-r-0`} style={{ width: `${(n / base.length) * 100}%` }} /> : null; })}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
            {ORDRE.map((s) => {
              const cs = base.filter((c) => Number(c.status) === s); const x = STATUTS[s]; const actif = statut === s;
              return (
                <button key={s} onClick={() => setStatut(actif ? "tous" : s)} aria-pressed={actif}
                  className={`rounded-xl px-3 py-2 text-left ring-1 transition ${actif ? "bg-slate-900 text-white ring-slate-900" : "bg-white ring-slate-200 hover:bg-slate-50"}`}>
                  <span className="flex items-center gap-1.5 text-[12px]"><span className={`h-2 w-2 rounded-full ${x.barre}`} /><span className={actif ? "text-slate-200" : "text-slate-500"}>{x.l}</span></span>
                  <span className="block text-[18px] font-extrabold">{cs.length}</span>
                  <span className={`block truncate text-[11px] ${actif ? "text-slate-300" : "text-slate-400"}`} title={parDevise(cs)}>{cs.length ? parDevise(cs) : "—"}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={type} onChange={(v) => setType(v as any)} options={[{ value: "tous", label: "Tous" }, { value: "member", label: "Membres" }, { value: "cooperative", label: "Coopératives" }]} />
        {statut !== "tous" && <button onClick={() => setStatut("tous")} className="rounded-full bg-slate-100 px-3 py-1 text-[12px] text-slate-600 hover:bg-slate-200">Statut : {STATUTS[statut].l} ✕</button>}
        <div className="ml-auto flex w-full flex-wrap gap-2 sm:w-auto">
          <Select allowClear showSearch optionFilterProp="label" placeholder="Toutes les coopératives" value={coop} onChange={setCoop} className="min-w-[220px] flex-1 sm:flex-none" options={coops.map(([value, label]) => ({ value, label }))} aria-label="Coopérative" />
          <Input allowClear prefix={<Search className="h-3.5 w-3.5 text-slate-400" />} placeholder="Nom, téléphone, motif…" value={recherche} onChange={(e) => setRecherche(e.target.value)} className="flex-1 sm:!w-56 sm:flex-none" aria-label="Rechercher une demande" />
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spin /></div>
      ) : !credits.length ? (
        <div className="rounded-2xl border border-dashed border-slate-200 py-14 text-center"><Banknote className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-2 text-[14px] font-semibold text-slate-700">Aucune demande de crédit</p></div>
      ) : !visibles.length ? (
        <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-[13px] text-slate-400">Aucune demande ne correspond aux filtres.</div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white">
          <table className="w-full min-w-[1080px] text-[12.5px]">
            <thead className="whitespace-nowrap bg-slate-50/70 text-left text-[11.5px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Demandeur</th>
                <th className="px-3 py-2.5 text-right font-semibold">Montant</th>
                <th className="px-3 py-2.5 font-semibold">Objet</th>
                <th className="px-3 py-2.5 font-semibold">Garantie</th>
                <th className="px-3 py-2.5 font-semibold">Banque</th>
                <th className="px-3 py-2.5 font-semibold">Statut</th>
                <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibles.map((c) => {
                const ms = json(c.motifs); const gs = json(c.garanties); const cibles = json(c.banques_cibles);
                const vg = gs.reduce((n: number, g: any) => n + (Number(g.valeur_cdf) || 0), 0);
                const nomBanque = c.__tbl_ecom_bank?.bank || banque(c.validated_by_bank);
                return (
                  <tr key={c.id} className="align-top hover:bg-slate-50/60">
                    <td className="max-w-[20rem] px-4 py-3"><Demandeur c={c} /></td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <b className="text-[13.5px] text-slate-900">{montant(c.montant, c.currency)}</b>
                      <span className="block text-[11px] text-slate-400">{c.periode_remboursement} mois{c.campagne ? ` · saison ${c.campagne}${c.annee ? ` ${c.annee}` : ""}` : ""}</span>
                      <span className="block text-[11px] text-slate-400">{dateDemande(c) ? frenchFormattedDate(dateDemande(c)) : ""}</span>
                    </td>
                    <td className="max-w-[16rem] px-3 py-3">
                      {ms.length ? (
                        <span className="flex flex-wrap gap-1">{ms.map((m: string) => <span key={m} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">{MOTIFS[m] ?? m}</span>)}</span>
                      ) : <span className="line-clamp-2 text-slate-600" title={c.motif}>{String(c.motif ?? "—").replace(/^CRD-\w+\s*\|\s*/, "")}</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {gs.length ? <Tooltip title={gs.map((g: any) => g.libelle).join(" · ")}><span className="cursor-help"><b className="text-slate-800">{gs.length} garantie(s)</b>{vg > 0 && <span className="block text-[11px] text-slate-400">{montant(vg)}</span>}</span></Tooltip>
                        : <span className="text-slate-400">{c.a_garantie === 0 || c.a_garantie === false ? "Aucune" : "—"}</span>}
                    </td>
                    <td className="max-w-[11rem] px-3 py-3">
                      {nomBanque && Number(c.validated_by_bank) > 0 ? <span className="flex items-center gap-1 text-slate-700"><Landmark className="h-3.5 w-3.5 shrink-0 text-slate-400" /><span className="truncate">{nomBanque}</span></span>
                        : <span className="text-[11.5px] text-slate-400">{cibles.length ? `${cibles.length} banque(s) ciblée(s)` : "Toutes les banques"}</span>}
                    </td>
                    <td className="px-3 py-3">
                      <Statut s={Number(c.status)} />
                      {REMB[c.statut_remboursement] && <span className={`mt-1 block whitespace-nowrap text-[11px] ${REMB[c.statut_remboursement].cls}`}>{REMB[c.statut_remboursement].l}</span>}
                      {Number(c.status) === 1 && c.statut_remboursement !== "solde" && c.date_echeance && <span className="block whitespace-nowrap text-[11px] text-slate-400">échéance {frenchFormattedDate(c.date_echeance)}</span>}
                      {Number(c.retard_max_jours) > 0 && <span className="block whitespace-nowrap text-[11px] text-amber-700">retard max {c.retard_max_jours} j</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button onClick={() => setDetail(c)} className="rounded-lg px-2 py-1 text-[12.5px] font-semibold text-emerald-700 hover:bg-emerald-50">Détail</button>
                      {c.__tbl_ecom_user && (
                        <Tooltip title="Historique des crédits du membre"><button onClick={() => setHistorique({ id: String(c.__tbl_ecom_user.id), name: nom(c.__tbl_ecom_user) })} aria-label="Historique du membre" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><History className="h-4 w-4" /></button></Tooltip>
                      )}
                      <Popconfirm title="Supprimer cette demande de crédit ?" description="La demande et son suivi seront définitivement supprimés." okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true }} onConfirm={() => effacer(c.id)}>
                        <Tooltip title="Supprimer"><button aria-label="Supprimer la demande" className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button></Tooltip>
                      </Popconfirm>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ------------------------------- Détail ------------------------------- */}
      <Drawer open={!!dc} onClose={() => setDetail(null)} width={640} title={dc ? `Crédit de ${montant(dc.montant, dc.currency)}` : ""} extra={dc ? <Statut s={Number(dc.status)} /> : null}>
        {dc && (
          <div className="space-y-5 text-[13px]">
            <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200"><Demandeur c={dc} /></div>
            {[
              ["La demande", [
                ["Montant", montant(dc.montant, dc.currency)], ["Durée", `${dc.periode_remboursement} mois`],
                ["Saison", dc.campagne ? `${dc.campagne}${dc.annee ? ` ${dc.annee}` : ""}` : "—"], ["Déposée le", dateDemande(dc) ? frenchFormattedDate(dateDemande(dc)) : "—"],
                ["Type", dc.type_credit === "cooperative" ? "Crédit coopérative" : "Crédit membre"],
                ["Banque", Number(dc.validated_by_bank) > 0 ? (dc.__tbl_ecom_bank?.bank || banque(dc.validated_by_bank) || "—") : json(dc.banques_cibles).length ? json(dc.banques_cibles).map((b: any) => banque(b) ?? `#${b}`).join(", ") : "Toutes les banques"],
              ]],
              ...(Number(dc.status) === 1 ? [["Le remboursement", [
                ["Validé le", dc.date_validation ? frenchFormattedDate(dc.date_validation) : "—"], ["Échéance", dc.date_echeance ? frenchFormattedDate(dc.date_echeance) : "—"],
                ["État", REMB[dc.statut_remboursement]?.l ?? "Non suivi"], ["Soldé le", dc.date_remboursement_effectif ? frenchFormattedDate(dc.date_remboursement_effectif) : "—"],
                ["Retard maximal", Number(dc.retard_max_jours) > 0 ? `${dc.retard_max_jours} jour(s)` : "Aucun retard"],
              ]]] : []),
              ...(dc.__tbl_ecom_user ? [["Le membre", [["Nom", nom(dc.__tbl_ecom_user)], ["Téléphone", dc.__tbl_ecom_user.phone || "—"], ["E-mail", dc.__tbl_ecom_user.email || "—"], ["Genre", dc.__tbl_ecom_user.sexe || "—"]]]] : []),
              ["La coopérative", [
                ["Nom", coopD?.cooperative || "—"], ["Téléphone", coopD?.phone || "—"], ["E-mail", coopD?.email || "—"],
                ["Statut", coopD ? (Number(coopD.isformel) === 1 ? "Formelle" : "Non formelle") : "—"],
                ["Province", ((dataProvince as any)?.data?.rows ?? []).find((p: any) => Number(p.id) === Number(coopD?.id_province))?.province || "—"],
                ["Catégorie", ((dataCategCoop as any)?.data?.rows ?? []).find((x: any) => Number(x.id) === Number(coopD?.id_category))?.category || "—"],
                ["Responsable", [nom(personne(coopD?.id_responsable)), personne(coopD?.id_responsable)?.phone].filter(Boolean).join(" · ") || "—"],
                ["Adjoint", [nom(personne(coopD?.id_adjoint)), personne(coopD?.id_adjoint)?.phone].filter(Boolean).join(" · ") || "—"],
              ]],
            ].map(([t, items]: any) => (
              <section key={t}>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{t}</p>
                <dl className="grid grid-cols-2 gap-2">
                  {items.map(([l, v]: any) => (
                    <div key={l} className="min-w-0 rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200"><dt className="text-[11px] text-slate-500">{l}</dt><dd className="truncate font-semibold text-slate-900" title={String(v)}>{v}</dd></div>
                  ))}
                </dl>
              </section>
            ))}
            <section>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Objet du crédit</p>
              {json(dc.motifs).length > 0 && <div className="mb-2 flex flex-wrap gap-1.5">{json(dc.motifs).map((m: string) => <span key={m} className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[12px] text-emerald-800 ring-1 ring-emerald-200">{MOTIFS[m] ?? m}</span>)}</div>}
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-slate-700 ring-1 ring-slate-200">{dc.motif || "—"}{dc.motif_autre ? ` — ${dc.motif_autre}` : ""}</p>
            </section>
            <section>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Garanties proposées</p>
              {garD.length ? (
                <>
                  <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
                    {garD.map((g: any, i: number) => <li key={i} className="flex items-center justify-between gap-3 px-3 py-2"><span className="flex items-center gap-1.5 text-slate-700"><ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />{g.libelle || g.code}</span><b className="whitespace-nowrap text-slate-900">{g.valeur_cdf ? montant(g.valeur_cdf) : "—"}</b></li>)}
                  </ul>
                  {valGar > 0 && dc.currency === "CDF" && Number(dc.montant) > 0 && (
                    <p className="mt-2 text-[12px] text-slate-500">Couverture : les garanties valent <b className="text-slate-800">{Math.round((valGar / Number(dc.montant)) * 100)} %</b> du montant demandé.</p>
                  )}
                </>
              ) : <p className="text-slate-400">{dc.a_garantie === 0 || dc.a_garantie === false ? "Le demandeur n'a proposé aucune garantie." : "Information non renseignée (ancienne demande)."}</p>}
            </section>
            {dc.__tbl_ecom_user && (
              <button onClick={() => setHistorique({ id: String(dc.__tbl_ecom_user.id), name: nom(dc.__tbl_ecom_user) })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"><History className="h-4 w-4" />Historique des crédits du membre</button>
            )}
          </div>
        )}
      </Drawer>

      <MemberHistoryDrawer memberId={historique?.id ?? ""} memberName={historique?.name ?? ""} memberAvatar={historique?.avatar} isOpen={!!historique} onClose={() => setHistorique(null)} />
    </div>
  );
};

export default Home;
