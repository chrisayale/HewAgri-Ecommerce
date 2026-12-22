"use client";
import { generateFicheStockPdf } from "@/components/docs/fichestockpdf";
import useAuth from "@/controller/hooks/useAuth";
import { _cooperative } from "@/controller/tanstack/cooperative/getCooperative.service";
import { _ecoulementStock, _stocksByCoop } from "@/controller/tanstack/stocks/getStocks.service";
import { frenchFormattedDate } from "@/lib/dates";
import { Select, Spin, Tooltip } from "antd";
import {
  AlertOctagon,
  AlertTriangle,
  Banknote,
  Boxes,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Mail,
  Phone,
  Printer,
  ShoppingCart,
  TrendingDown,
  User,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "react-query";

const nombre = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(Number(n) || 0);
const argent = (n: number, devise = "CDF") => `${new Intl.NumberFormat("fr-FR").format(Math.round(Number(n) || 0))} ${devise || "CDF"}`;
const nomMembre = (m: any) => [m?.prenom, m?.nom, m?.postnom].filter(Boolean).join(" ").trim();
const jour = (d: any) => { const x = new Date(d); return isNaN(+x) ? "" : `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`; };

/** Statuts calculés par le serveur (helper.ecoulementstock.ts). */
const STATUT: Record<string, { l: string; cls: string; Icone: any; aide: string }> = {
  rupture: { l: "Rupture", cls: "bg-rose-50 text-rose-700 ring-rose-200", Icone: AlertOctagon, aide: "plus rien en stock" },
  critique: { l: "Sous le seuil", cls: "bg-amber-50 text-amber-800 ring-amber-200", Icone: AlertTriangle, aide: "quantité ≤ seuil critique" },
  surveiller: { l: "À surveiller", cls: "bg-sky-50 text-sky-700 ring-sky-200", Icone: Clock, aide: "moins de 14 jours de stock au rythme des ventes" },
  ok: { l: "Disponible", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", Icone: CheckCircle2, aide: "stock suffisant" },
};

/**
 * Stock d'UNE coopérative : état par produit (écoulement, ventes, couverture,
 * réapprovisionnement - GET stocks/stock/ecoulement/:id) et historique de ses
 * approvisionnements (GET stocks/stock/:id). Lecture seule : les entrées se
 * font depuis le POS de la coopérative.
 */
const HomeStockByCoop = () => {
  const { token } = useAuth();
  const [coop, setCoop] = useState<number | undefined>();

  const { data: dataCoops, isLoading: chargeCoops } = useQuery("auth-coop1", () => _cooperative(token!), {
    enabled: Boolean(token),
    retry: (n, e: any) => e?.response?.status !== 401 && n < 2,
    refetchOnWindowFocus: false,
  });
  const coops: any[] = useMemo(() => (dataCoops?.data?.rows ?? []).slice().sort((a: any, b: any) => String(a.cooperative).localeCompare(String(b.cooperative))), [dataCoops]);
  useEffect(() => { if (coop === undefined && coops.length) setCoop(Number(coops[0].id)); }, [coops, coop]);

  const { data: dataStock, isLoading: chargeStock } = useQuery(["auth-stocksby", coop], () => _stocksByCoop(token!, String(coop)), {
    enabled: Boolean(token) && coop !== undefined,
    retry: (n, e: any) => e?.response?.status !== 401 && n < 2,
  });
  const { data: dataEcoul, isLoading: chargeEcoul } = useQuery(["auth-ecoulement", coop], () => _ecoulementStock(token!, String(coop)), {
    enabled: Boolean(token) && coop !== undefined,
    retry: (n, e: any) => e?.response?.status !== 401 && n < 2,
  });

  const stocks: any[] = useMemo(() => (dataStock?.data?.rows ?? []).filter((r: any) => Number(r.id_cooperative ?? r.__tbl_ecom_cooperative?.id) === coop), [dataStock, coop]);
  const ecoul = dataEcoul?.data;
  const produits: any[] = ecoul?.rows ?? [];
  const synth = ecoul?.synthese;
  const fiche = coops.find((c) => Number(c.id) === coop) ?? stocks[0]?.__tbl_ecom_cooperative;

  /* Lignes d'approvisionnement (un produit déposé dans un lot). */
  const lots = useMemo(() => stocks.flatMap((st: any) => (st.__tbl_ecom_produits ?? []).map((p: any) => {
    const h = p.__tbl_ecom_hasproducts ?? {};
    return {
      id: `${st.id}-${p.id}`, date: h.createdAt || st.createdAt, produit: p.produit, categorie: p.__tbl_ecom_categories?.category || "",
      unite: p.__tbl_ecom_unitesmesures?.unity || "kg", membre: nomMembre(p.__tbl_member), tel: p.__tbl_member?.phone,
      qte: Number(h.qte) || 0, enLigne: h.est_en_ligne ? Math.min(Number(h.qte_en_ligne) || 0, Number(h.qte) || 0) : 0,
      pu: Number(h.prix_unitaire) || 0, prixMarche: Number(h.prix_plus_commission) || 0, devise: h.currency || "CDF",
    };
  })).sort((a, b) => +new Date(b.date) - +new Date(a.date)), [stocks]);
  const parJour = useMemo(() => {
    const m = new Map<string, typeof lots>();
    lots.forEach((l) => m.set(jour(l.date), [...(m.get(jour(l.date)) ?? []), l]));
    return Array.from(m.values());
  }, [lots]);

  /* Chiffres clés : stock réel = écoulement (qte_actuelle), à défaut les lots. */
  const valeur = produits.reduce((n, p) => n + (Number(p.valeur_stock) || 0), 0) || lots.reduce((n, l) => n + l.qte * l.pu, 0);
  const parUnite = new Map<string, number>();
  (produits.length ? produits.map((p) => [p.unity || "kg", Number(p.qte_actuelle) || 0] as const) : lots.map((l) => [l.unite, l.qte] as const))
    .forEach(([u, q]) => parUnite.set(u, (parUnite.get(u) ?? 0) + q));
  const qteTexte = Array.from(parUnite.entries()).filter(([, q]) => q > 0).map(([u, q]) => `${nombre(q)} ${u}`).join(" + ") || "0";
  const ca: Record<string, number> = {};
  produits.forEach((p) => Object.entries(p.ventes?.chiffre_affaires ?? {}).forEach(([c, v]) => { ca[c] = (ca[c] ?? 0) + Number(v); }));
  const caTexte = Object.entries(ca).filter(([, v]) => v > 0).map(([c, v]) => argent(v, c)).join(" + ");
  const alertes = (synth?.rupture ?? 0) + (synth?.critique ?? 0) + (synth?.surveiller ?? 0);
  const chargement = chargeStock || chargeEcoul;

  const imprimer = () => {
    const ps = stocks.flatMap((st: any) => st.__tbl_ecom_produits ?? []);
    if (ps.length) generateFicheStockPdf("FICHES DES STOCKS", fiche?.cooperative ?? "", ps);
  };

  return (
    <div className="space-y-7">
      {/* ------------------------------ En-tête ------------------------------ */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Stocks par coopérative</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">L&apos;état du stock d&apos;une coopérative : ce qui reste, ce qui s&apos;écoule, ce qu&apos;il faut réapprovisionner et l&apos;historique des dépôts de ses membres.</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Select showSearch optionFilterProp="label" loading={chargeCoops} value={coop} onChange={setCoop} placeholder="Choisir une coopérative"
            className="min-w-[260px] flex-1 sm:flex-none" options={coops.map((c) => ({ value: Number(c.id), label: c.cooperative }))} aria-label="Coopérative" />
          <button onClick={imprimer} disabled={!stocks.length}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-40"><Printer className="h-4 w-4" />Imprimer la fiche</button>
        </div>
      </div>

      {fiche && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white"><Building2 className="h-5 w-5" /></span>
            <div className="min-w-0">
              <p className="truncate text-[16px] font-bold text-slate-900">{fiche.cooperative}</p>
              <p className="truncate text-[12px] text-slate-500">{[fiche.sigle, fiche.num_enregistrement].filter(Boolean).join(" · ") || "—"}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-slate-600">
            {fiche.phone && <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-slate-400" />{fiche.phone}</span>}
            {fiche.email && <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-slate-400" />{fiche.email}</span>}
            <span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 text-slate-400" />Dernier dépôt : {lots[0] ? frenchFormattedDate(lots[0].date) : "—"}</span>
          </div>
        </div>
      )}

      {chargement ? (
        <div className="flex justify-center py-16"><Spin /></div>
      ) : !produits.length && !lots.length ? (
        <div className="rounded-2xl border border-dashed border-slate-200 py-14 text-center">
          <Boxes className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-[14px] font-semibold text-slate-700">Aucun stock pour cette coopérative</p>
          <p className="text-[12.5px] text-slate-500">Ses dépôts apparaîtront ici dès qu&apos;elle les enregistrera depuis le POS.</p>
        </div>
      ) : (
        <>
          {/* ------------------------------ Chiffres ------------------------------ */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { Icone: Boxes, l: "En stock", v: qteTexte, aide: `${produits.filter((p) => p.qte_actuelle > 0).length || new Set(lots.map((l) => l.produit)).size} produit(s) · ${lots.length} dépôt(s)` },
              { Icone: Banknote, l: "Valeur du stock", v: argent(valeur), aide: "au coût d'approvisionnement" },
              { Icone: ShoppingCart, l: "Ventes payées", v: String(synth?.ventes_nb ?? 0), aide: caTexte || "aucune vente enregistrée" },
              { Icone: AlertTriangle, l: "Alertes", v: String(alertes), alerte: alertes > 0,
                aide: alertes ? `${synth?.rupture ?? 0} rupture · ${synth?.critique ?? 0} sous seuil · ${synth?.surveiller ?? 0} à surveiller` : "tout est disponible" },
            ].map(({ Icone, l, v, aide, alerte }) => (
              <div key={l} className={`rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
                <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className={`h-3.5 w-3.5 ${alerte ? "text-amber-600" : "text-emerald-700"}`} />{l}</p>
                <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]" title={v}>{v}</p>
                <p className="truncate text-[11.5px] text-slate-500" title={aide}>{aide}</p>
              </div>
            ))}
          </div>

          {/* --------------------------- État par produit --------------------------- */}
          {produits.length > 0 && (
            <section>
              <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-bold text-slate-900">État par produit</h3>
                  <p className="text-[12px] text-slate-500">Écoulement = part de ce qui est entré et déjà sorti du stock. Couverture = jours de stock au rythme des ventes des {ecoul?.fenetre_ventes_jours ?? 90} derniers jours.</p>
                </div>
                {synth?.taux_ecoulement_moyen != null && <p className="text-[12px] text-slate-500">Écoulement moyen : <b className="text-slate-800">{nombre(synth.taux_ecoulement_moyen)} %</b></p>}
              </div>
              <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white">
                <table className="w-full min-w-[900px] text-[12.5px]">
                  <thead className="whitespace-nowrap bg-slate-50/70 text-left text-[11.5px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Produit</th>
                      <th className="px-3 py-2.5 font-semibold">Statut</th>
                      <th className="px-3 py-2.5 text-right font-semibold">En stock</th>
                      <th className="px-3 py-2.5 font-semibold">Écoulement</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Vendu 30 j · 90 j</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Couverture</th>
                      <th className="px-3 py-2.5 text-right font-semibold">À commander</th>
                      <th className="px-4 py-2.5 text-right font-semibold">Valeur</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {produits.map((p) => {
                      const s = STATUT[p.statut] ?? STATUT.ok;
                      const u = p.unity || "kg";
                      return (
                        <tr key={p.id_hasproduct ?? p.id_produit} className="hover:bg-slate-50/60">
                          <td className="min-w-[15rem] px-4 py-2.5">
                            <span className="font-semibold text-slate-900">{p.produit}</span>
                            <span className="block text-[11px] text-slate-400">{[p.categorie, `${p.nb_entrees} dépôt(s)`, p.nb_producteurs ? `${p.nb_producteurs} producteur(s)` : null, p.derniere_entree ? `dernier ${frenchFormattedDate(p.derniere_entree)}` : null].filter(Boolean).join(" · ")}</span>
                          </td>
                          <td className="px-3 py-2.5">
                            <Tooltip title={s.aide}><span className={`inline-flex cursor-help items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${s.cls}`}><s.Icone className="h-3 w-3" />{s.l}</span></Tooltip>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right">
                            <span className="font-bold text-slate-900">{nombre(p.qte_actuelle)} {u}</span>
                            {p.seuil_critique > 0 && <span className="block text-[11px] text-slate-400">seuil {nombre(p.seuil_critique)}</span>}
                          </td>
                          <td className="px-3 py-2.5">
                            {p.taux_ecoulement != null ? (
                              <Tooltip title={`${nombre(p.ecoule_total)} sorti(s) sur ${nombre(p.entre_total)} ${u} entré(s)`}>
                                <span className="grid cursor-help grid-cols-[5rem,auto] items-center gap-2">
                                  <span className="h-1.5 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-emerald-600" style={{ width: `${Math.min(100, p.taux_ecoulement)}%` }} /></span>
                                  <span className="whitespace-nowrap text-slate-700">{nombre(p.taux_ecoulement)} %</span>
                                </span>
                              </Tooltip>
                            ) : <span className="text-slate-400">—</span>}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-700">{nombre(p.ventes?.qte_30j)} · {nombre(p.ventes?.qte_90j)} {u}
                            <span className="block text-[11px] text-slate-400">{p.ventes?.derniere ? `dernière vente ${frenchFormattedDate(p.ventes.derniere)}` : "aucune vente"}</span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right">
                            {p.couverture_jours != null ? <span className={p.couverture_jours <= 14 ? "font-semibold text-amber-700" : "text-slate-700"}>{p.couverture_jours > 365 ? "> 1 an" : `${nombre(p.couverture_jours)} j`}</span> : <Tooltip title="Pas encore de ventes pour estimer le rythme"><span className="cursor-help text-slate-400">—</span></Tooltip>}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right">
                            {p.a_commander > 0 ? <span className="inline-flex items-center gap-1 font-bold text-rose-700"><TrendingDown className="h-3.5 w-3.5" />{nombre(p.a_commander)} {u}</span> : <span className="text-slate-400">—</span>}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right text-slate-700">{p.valeur_stock != null ? argent(p.valeur_stock, p.currency_cout || "CDF") : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* ---------------------------- Approvisionnements ---------------------------- */}
          {lots.length > 0 && (
            <section>
              <h3 className="text-[15px] font-bold text-slate-900">Historique des approvisionnements</h3>
              <p className="mb-2 text-[12px] text-slate-500">Chaque dépôt d&apos;un membre, du plus récent au plus ancien, avec le prix payé et le prix affiché sur la marketplace.</p>
              <div className="space-y-4">
                {parJour.map((ls) => (
                  <div key={ls[0].id} className="rounded-2xl border border-slate-200/80 bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
                      <p className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-800"><CalendarDays className="h-4 w-4 text-emerald-700" />{frenchFormattedDate(ls[0].date)}</p>
                      <p className="text-[12px] text-slate-500">{ls.length} dépôt(s) · <b className="text-slate-700">{argent(ls.reduce((n, l) => n + l.qte * l.pu, 0))}</b> payés aux membres</p>
                    </div>
                    <ul className="divide-y divide-slate-100">
                      {ls.map((l) => (
                        <li key={l.id} className="grid grid-cols-2 gap-x-4 gap-y-1 px-4 py-2.5 text-[12.5px] md:grid-cols-[minmax(0,1.4fr),minmax(0,1.2fr),7rem,8rem,8rem,7rem] md:items-center">
                          <span className="min-w-0"><b className="block truncate text-slate-900">{l.produit}</b><span className="text-[11px] text-slate-400">{l.categorie}</span></span>
                          <span className="flex min-w-0 items-center gap-1.5 text-slate-600"><User className="h-3.5 w-3.5 shrink-0 text-slate-400" /><span className="truncate">{l.membre || "Membre non renseigné"}</span></span>
                          <span className="font-bold text-slate-900 md:text-right">{nombre(l.qte)} {l.unite}</span>
                          <span className="text-slate-600 md:text-right"><span className="text-[11px] text-slate-400 md:hidden">Achat </span>{l.pu ? `${argent(l.pu, l.devise)}/${l.unite}` : "—"}</span>
                          <span className="text-slate-600 md:text-right"><span className="text-[11px] text-slate-400 md:hidden">Marketplace </span>{l.prixMarche ? `${argent(l.prixMarche, l.devise)}/${l.unite}` : "—"}</span>
                          <span className="md:text-right">{l.enLigne > 0
                            ? <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">{nombre(l.enLigne)} en ligne</span>
                            : <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">Non publié</span>}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};

export default HomeStockByCoop;
