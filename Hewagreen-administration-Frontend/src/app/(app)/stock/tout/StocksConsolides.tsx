"use client";
import { generateFicheStockPdf } from "@/components/docs/fichestockpdf";
import { frenchFormattedDate } from "@/lib/dates";
import { Drawer, Input, Segmented, Select, Spin, Tooltip } from "antd";
import {
  AlertTriangle,
  Banknote,
  Boxes,
  Building2,
  CalendarDays,
  Globe2,
  Layers,
  Package,
  Printer,
  Search,
  User,
} from "lucide-react";
import React, { useMemo, useState } from "react";

/** Une ligne de stock = un produit déposé dans un approvisionnement d'une coopérative (__tbl_ecom_hasproducts). */
type Ligne = {
  id: string;
  idStock: number;
  idCoop: number;
  coop: string;
  idProduit: number;
  produit: string;
  categorie: string;
  unite: string;
  membre: string;
  qte: number;
  qteEnLigne: number;
  critique: number;
  pu: number;
  prixMarche: number;
  devise: string;
  enLigne: boolean;
  date: string;
  production?: string;
};
type Vue = "produits" | "cooperatives" | "lots";

const nombre = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n);
const argent = (n: number, devise = "CDF") => `${new Intl.NumberFormat("fr-FR").format(Math.round(n))} ${devise || "CDF"}`;
const nomMembre = (m: any) => [m?.prenom, m?.nom, m?.postnom].filter(Boolean).join(" ").trim();
const fourchette = (vals: number[]) => {
  const v = vals.filter((x) => x > 0);
  if (!v.length) return "—";
  const min = Math.min(...v), max = Math.max(...v);
  return min === max ? nombre(min) : `${nombre(min)}–${nombre(max)}`;
};

/** Totaux d'un groupe de lignes, éventuellement en plusieurs unités (kg, sac…). */
const totaux = (ls: Ligne[]) => {
  const parUnite = new Map<string, number>();
  ls.forEach((l) => parUnite.set(l.unite, (parUnite.get(l.unite) ?? 0) + l.qte));
  return {
    qte: ls.reduce((n, l) => n + l.qte, 0),
    enLigne: ls.reduce((n, l) => n + Math.min(l.qteEnLigne, l.qte), 0),
    valeur: ls.reduce((n, l) => n + l.qte * l.pu, 0),
    texte: Array.from(parUnite.entries()).filter(([, q]) => q > 0).map(([u, q]) => `${nombre(q)} ${u}`).join(" + ") || "0",
  };
};

/** Quantités d'un produit par coopérative (vue « Par produit »). */
function grouperParCoop(ls: Ligne[]) {
  const m = new Map<number, { idCoop: number; coop: string; qte: number }>();
  ls.forEach((l) => { const c = m.get(l.idCoop) ?? { idCoop: l.idCoop, coop: l.coop, qte: 0 }; c.qte += l.qte; m.set(l.idCoop, c); });
  return Array.from(m.values()).sort((a, b) => b.qte - a.qte);
}

/** Stock d'une coopérative par produit (fiche coopérative). */
function grouperParProduit(ls: Ligne[]) {
  const m = new Map<number, { produit: string; unite: string; devise: string; qte: number; enLigne: number; valeur: number; lots: number }>();
  ls.forEach((l) => {
    const p = m.get(l.idProduit) ?? { produit: l.produit, unite: l.unite, devise: l.devise, qte: 0, enLigne: 0, valeur: 0, lots: 0 };
    p.qte += l.qte; p.enLigne += Math.min(l.qteEnLigne, l.qte); p.valeur += l.qte * l.pu; p.lots += 1;
    m.set(l.idProduit, p);
  });
  return Array.from(m.values()).sort((a, b) => b.valeur - a.valeur);
}

const Barre = ({ part, enLigne }: { part: number; enLigne: number }) => (
  <Tooltip title={`${Math.round(enLigne * 100)} % publié sur la marketplace`}>
    <span className="relative block h-2 min-w-0 cursor-help overflow-hidden rounded-full bg-slate-100">
      <span className="absolute inset-y-0 left-0 rounded-full bg-emerald-200" style={{ width: `${part * 100}%` }} />
      <span className="absolute inset-y-0 left-0 rounded-full bg-emerald-600" style={{ width: `${part * enLigne * 100}%` }} />
    </span>
  </Tooltip>
);

/**
 * Vue consolidée du stock de toutes les coopératives (api/stocks/list) :
 * par produit, par coopérative ou par approvisionnement (lot). Lecture seule.
 */
const StocksConsolides = ({ rows, chargement }: { rows: any[]; chargement: boolean }) => {
  const [vue, setVue] = useState<Vue>("produits");
  const [recherche, setRecherche] = useState("");
  const [coop, setCoop] = useState<number | undefined>();
  const [produit, setProduit] = useState<number | undefined>();
  const [fiche, setFiche] = useState<number | null>(null);

  /* ------------------------------ Normalisation ----------------------------- */
  const lignes: Ligne[] = useMemo(
    () =>
      (rows ?? []).flatMap((st: any) =>
        (st.__tbl_ecom_produits ?? []).map((p: any) => {
          const h = p.__tbl_ecom_hasproducts ?? {};
          return {
            id: `${st.id}-${p.id}`,
            idStock: st.id,
            idCoop: st.id_cooperative ?? st.__tbl_ecom_cooperative?.id,
            coop: st.__tbl_ecom_cooperative?.cooperative || st.__tbl_ecom_cooperative?.sigle || `Coopérative ${st.id_cooperative ?? ""}`,
            idProduit: p.id,
            produit: p.produit,
            categorie: p.__tbl_ecom_categories?.category || "",
            unite: p.__tbl_ecom_unitesmesures?.unity || "kg",
            membre: nomMembre(p.__tbl_member),
            qte: Number(h.qte) || 0,
            qteEnLigne: Number(h.qte_en_ligne) || 0,
            critique: Number(h.qte_critique) || 0,
            pu: Number(h.prix_unitaire) || 0,
            prixMarche: Number(h.prix_plus_commission) || 0,
            devise: h.currency || "CDF",
            enLigne: Boolean(h.est_en_ligne),
            date: h.createdAt || st.createdAt,
            production: h.date_production || undefined,
          } as Ligne;
        })
      ),
    [rows]
  );

  const coops = useMemo(() => Array.from(new Map(lignes.map((l) => [l.idCoop, l.coop])).entries()).sort((a, b) => a[1].localeCompare(b[1])), [lignes]);
  const produits = useMemo(() => Array.from(new Map(lignes.map((l) => [l.idProduit, l.produit])).entries()).sort((a, b) => a[1].localeCompare(b[1])), [lignes]);

  const q = recherche.trim().toLowerCase();
  const filtrees = lignes.filter(
    (l) => (!coop || l.idCoop === coop) && (!produit || l.idProduit === produit) && (!q || [l.produit, l.coop, l.membre, l.categorie].some((v) => v.toLowerCase().includes(q)))
  );
  const enStock = filtrees.filter((l) => l.qte > 0);

  /* --------------------------------- Chiffres -------------------------------- */
  const t = totaux(enStock);
  const alertes = enStock.filter((l) => l.critique > 0 && l.qte <= l.critique);
  const epuises = filtrees.filter((l) => l.qte <= 0);
  const derniere = filtrees.reduce<string | null>((d, l) => (!d || new Date(l.date) > new Date(d) ? l.date : d), null);

  /* -------------------------------- Regroupements ------------------------------ */
  const grouper = (cle: (l: Ligne) => number, nom: (l: Ligne) => string) => {
    const m = new Map<number, Ligne[]>();
    enStock.forEach((l) => m.set(cle(l), [...(m.get(cle(l)) ?? []), l]));
    return Array.from(m.entries())
      .map(([id, ls]) => ({ id, nom: nom(ls[0]), ls, t: totaux(ls) }))
      .sort((a, b) => b.t.valeur - a.t.valeur || b.t.qte - a.t.qte);
  };
  const parProduit = grouper((l) => l.idProduit, (l) => l.produit);
  const parCoop = grouper((l) => l.idCoop, (l) => l.coop);
  const maxValeurProduit = Math.max(1, ...parProduit.map((g) => g.t.valeur));
  const maxValeurCoop = Math.max(1, ...parCoop.map((g) => g.t.valeur));

  const ficheLignes = fiche === null ? [] : lignes.filter((l) => l.idCoop === fiche);
  const ficheStocks = fiche === null ? [] : (rows ?? []).filter((st: any) => (st.id_cooperative ?? st.__tbl_ecom_cooperative?.id) === fiche);
  const ficheCoop = ficheStocks[0]?.__tbl_ecom_cooperative;

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Tous les stocks</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">
            Le stock consolidé de toutes les coopératives : ce que les membres ont déposé, sa valeur au prix d&apos;achat et la part publiée sur la marketplace.
          </p>
        </div>
        <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><CalendarDays className="h-3.5 w-3.5" />Dernier approvisionnement : <b className="text-slate-700">{derniere ? frenchFormattedDate(derniere) : "—"}</b></p>
      </div>

      {/* ---------------------------- Chiffres ---------------------------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Boxes, l: "Quantité en stock", v: t.texte, aide: `${parProduit.length} produit(s) · ${parCoop.length} coopérative(s) · ${enStock.length} lot(s)` },
          { Icone: Banknote, l: "Valeur du stock", v: argent(t.valeur), aide: "au prix d'achat aux membres" },
          { Icone: Globe2, l: "Publié sur la marketplace", v: t.qte ? `${Math.round((t.enLigne / t.qte) * 100)} %` : "—", aide: t.qte ? `${nombre(t.enLigne)} sur ${nombre(t.qte)} en vente` : "aucun stock" },
          { Icone: AlertTriangle, l: "Alertes", v: String(alertes.length + epuises.length), aide: alertes.length + epuises.length ? `${alertes.length} sous le seuil critique · ${epuises.length} épuisé(s)` : "aucun lot sous son seuil", alerte: alertes.length + epuises.length > 0 },
        ].map(({ Icone, l, v, aide, alerte }) => (
          <div key={l} className={`rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className={`h-3.5 w-3.5 ${alerte ? "text-amber-600" : "text-emerald-700"}`} />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]" title={v}>{v}</p>
            <p className="truncate text-[11.5px] text-slate-500" title={aide}>{aide}</p>
          </div>
        ))}
      </div>

      {/* ---------------------------- Barre d'outils ---------------------------- */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="max-w-full overflow-x-auto">
          <Segmented value={vue} onChange={(v) => setVue(v as Vue)} options={[
            { value: "produits", label: `Par produit (${parProduit.length})` },
            { value: "cooperatives", label: `Par coopérative (${parCoop.length})` },
            { value: "lots", label: `Approvisionnements (${filtrees.length})` },
          ]} />
        </div>
        <div className="ml-auto flex w-full flex-wrap gap-2 sm:w-auto">
          <Select allowClear showSearch optionFilterProp="label" placeholder="Toutes les coopératives" value={coop} onChange={setCoop} className="min-w-[200px] flex-1 sm:flex-none" options={coops.map(([value, label]) => ({ value, label }))} />
          <Select allowClear showSearch optionFilterProp="label" placeholder="Tous les produits" value={produit} onChange={setProduit} className="min-w-[180px] flex-1 sm:flex-none" options={produits.map(([value, label]) => ({ value, label }))} />
          <Input allowClear prefix={<Search className="h-3.5 w-3.5 text-slate-400" />} placeholder="Produit, coopérative, membre…" value={recherche} onChange={(e) => setRecherche(e.target.value)} className="flex-1 sm:!w-56 sm:flex-none" aria-label="Rechercher dans le stock" />
        </div>
      </div>

      {chargement ? (
        <div className="flex justify-center py-16"><Spin /></div>
      ) : lignes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 py-14 text-center">
          <Boxes className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-[14px] font-semibold text-slate-700">Aucun stock enregistré</p>
          <p className="text-[12.5px] text-slate-500">Les coopératives enregistrent les dépôts de leurs membres depuis le POS.</p>
        </div>
      ) : filtrees.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-[13px] text-slate-400">Aucun stock ne correspond aux filtres.</div>
      ) : vue === "produits" ? (
        /* ------------------------------- Par produit ------------------------------- */
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {parProduit.map((g) => {
            const repartition = grouperParCoop(g.ls);
            const u = g.ls[0].unite, dev = g.ls[0].devise;
            return (
              <article key={g.id} className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white"><Package className="h-5 w-5" /></span>
                    <div className="min-w-0">
                      <p className="truncate text-[16px] font-bold text-slate-900">{g.nom}</p>
                      <p className="truncate text-[12px] text-slate-500">{g.ls[0].categorie || "—"} · {repartition.length} coopérative(s) · {g.ls.length} lot(s)</p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[18px] font-extrabold text-slate-900">{g.t.texte}</p>
                    <p className="text-[11.5px] text-slate-500">{argent(g.t.valeur, dev)}</p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-[minmax(0,1fr),auto] items-center gap-3">
                  <Barre part={g.t.valeur / maxValeurProduit} enLigne={g.t.qte ? g.t.enLigne / g.t.qte : 0} />
                  <span className="text-[11.5px] text-slate-500">{g.t.qte ? Math.round((g.t.enLigne / g.t.qte) * 100) : 0} % en vente</span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[
                    [`Prix d'achat (${dev}/${u})`, fourchette(g.ls.map((l) => l.pu))],
                    [`Prix marketplace (${dev}/${u})`, fourchette(g.ls.map((l) => l.prixMarche))],
                    ["Moyenne par lot", `${nombre(g.t.qte / g.ls.length)} ${u}`],
                  ].map(([l, v]) => (
                    <div key={l} className="min-w-0 rounded-lg bg-slate-50/80 px-2.5 py-2 ring-1 ring-slate-200">
                      <p className="truncate text-[11px] text-slate-500" title={l}>{l}</p>
                      <p className="truncate text-[13.5px] font-bold text-slate-900">{v}</p>
                    </div>
                  ))}
                </div>
                <p className="mb-1.5 mt-4 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Répartition par coopérative</p>
                <ul className="space-y-1.5">
                  {repartition.slice(0, 6).map((c) => (
                    <li key={c.idCoop} className="grid grid-cols-[minmax(0,1fr),4rem,auto] items-center gap-2 text-[12.5px] sm:grid-cols-[minmax(0,1fr),6rem,auto]">
                      <button onClick={() => setFiche(c.idCoop)} className="truncate text-left font-medium text-slate-700 hover:text-emerald-800" title={c.coop}>{c.coop}</button>
                      <span className="h-1.5 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-emerald-600" style={{ width: `${(c.qte / Math.max(1, repartition[0].qte)) * 100}%` }} /></span>
                      <span className="w-20 text-right font-bold text-slate-900">{nombre(c.qte)} {u}</span>
                    </li>
                  ))}
                  {repartition.length > 6 && <li className="text-[11.5px] text-slate-400">+ {repartition.length - 6} autre(s) coopérative(s)</li>}
                </ul>
              </article>
            );
          })}
        </div>
      ) : vue === "cooperatives" ? (
        /* ----------------------------- Par coopérative ----------------------------- */
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          <div className="hidden grid-cols-[minmax(0,1.6fr),minmax(0,1fr),minmax(0,1fr),minmax(0,1.2fr),4rem] gap-4 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-slate-500 md:grid">
            <span>Coopérative</span><span className="text-right">Quantité</span><span className="text-right">Valeur</span><span>Part du stock · en vente</span><span />
          </div>
          <ul className="divide-y divide-slate-100">
            {parCoop.map((g) => {
              const nbP = new Set(g.ls.map((l) => l.idProduit)).size;
              const der = g.ls.reduce((d, l) => (new Date(l.date) > new Date(d) ? l.date : d), g.ls[0].date);
              return (
                <li key={g.id} className="grid grid-cols-1 gap-2 px-4 py-3 md:grid-cols-[minmax(0,1.6fr),minmax(0,1fr),minmax(0,1fr),minmax(0,1.2fr),4rem] md:items-center md:gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"><Building2 className="h-4 w-4" /></span>
                    <div className="min-w-0">
                      <button onClick={() => setFiche(g.id)} className="block max-w-full truncate text-left text-[14px] font-semibold text-slate-900 hover:text-emerald-800">{g.nom}</button>
                      <p className="truncate text-[11.5px] text-slate-500">{nbP} produit(s) · {g.ls.length} lot(s) · dernier le {frenchFormattedDate(der)}</p>
                    </div>
                  </div>
                  <p className="text-[13.5px] font-bold text-slate-900 md:text-right">{g.t.texte}</p>
                  <p className="text-[13px] text-slate-700 md:text-right">{argent(g.t.valeur)}</p>
                  <div className="grid grid-cols-[minmax(0,1fr),auto] items-center gap-2">
                    <Barre part={g.t.valeur / maxValeurCoop} enLigne={g.t.qte ? g.t.enLigne / g.t.qte : 0} />
                    <span className="w-10 text-right text-[11.5px] text-slate-500">{g.t.qte ? Math.round((g.t.enLigne / g.t.qte) * 100) : 0} %</span>
                  </div>
                  <button onClick={() => setFiche(g.id)} className="w-fit rounded-lg px-2 py-1 text-[12.5px] font-semibold text-emerald-700 hover:bg-emerald-50">Détail</button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        /* ------------------------------ Approvisionnements ------------------------------ */
        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white">
          <table className="w-full min-w-[860px] text-[12.5px]">
            <thead className="bg-slate-50/70 text-left text-[11.5px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Date</th>
                <th className="px-3 py-2.5 font-semibold">Produit</th>
                <th className="px-3 py-2.5 font-semibold">Coopérative · membre</th>
                <th className="px-3 py-2.5 text-right font-semibold">Quantité</th>
                <th className="px-3 py-2.5 text-right font-semibold">Prix d&apos;achat</th>
                <th className="px-3 py-2.5 text-right font-semibold">Prix marketplace</th>
                <th className="px-4 py-2.5 font-semibold">Vente</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtrees.slice().sort((a, b) => +new Date(b.date) - +new Date(a.date)).map((l) => {
                const bas = l.qte <= 0 || (l.critique > 0 && l.qte <= l.critique);
                return (
                  <tr key={l.id} className="hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">{frenchFormattedDate(l.date)}{l.production && <span className="block text-[11px] text-slate-400">Production : {l.production}</span>}</td>
                    <td className="px-3 py-2.5"><span className="font-semibold text-slate-900">{l.produit}</span>{l.categorie && <span className="block text-[11px] text-slate-400">{l.categorie}</span>}</td>
                    <td className="max-w-[16rem] px-3 py-2.5">
                      <button onClick={() => setFiche(l.idCoop)} className="block max-w-full truncate text-left font-medium text-slate-700 hover:text-emerald-800">{l.coop}</button>
                      {l.membre && <span className="flex items-center gap-1 truncate text-[11px] text-slate-400"><User className="h-3 w-3" />{l.membre}</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <span className={`font-bold ${bas ? "text-amber-700" : "text-slate-900"}`}>{nombre(l.qte)} {l.unite}</span>
                      {bas && <span className="block text-[10.5px] text-amber-600">{l.qte <= 0 ? "épuisé" : `seuil ${nombre(l.critique)}`}</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-700">{l.pu ? argent(l.pu, l.devise) : "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-700">{l.prixMarche ? argent(l.prixMarche, l.devise) : "—"}</td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {l.enLigne && l.qteEnLigne > 0 ? (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">{nombre(Math.min(l.qteEnLigne, l.qte))} en ligne</span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">Non publié</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!chargement && lignes.length > 0 && vue !== "lots" && (
        <div className="flex flex-wrap gap-4 text-[11.5px] text-slate-500">
          <span className="flex items-center gap-1.5"><Layers className="h-3.5 w-3.5" />Longueur de barre : part de la valeur du stock</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />Publié sur la marketplace</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-200" />En stock, non publié</span>
        </div>
      )}

      {/* ----------------------------- Fiche coopérative ----------------------------- */}
      <Drawer open={fiche !== null} onClose={() => setFiche(null)} width={680} title={ficheLignes[0]?.coop ?? "Coopérative"}
        extra={ficheLignes.length ? (
          <button onClick={() => generateFicheStockPdf("Liste des Produits", ficheLignes[0].coop, ficheStocks.flatMap((st: any) => st.__tbl_ecom_produits ?? []))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Printer className="h-3.5 w-3.5" />Imprimer la fiche</button>
        ) : null}>
        {fiche !== null && (() => {
          const tf = totaux(ficheLignes.filter((l) => l.qte > 0));
          const parP = grouperParProduit(ficheLignes);
          return (
            <div className="space-y-5">
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  ["Téléphone", ficheCoop?.phone || "—"],
                  ["E-mail", ficheCoop?.email || "—"],
                  ["N° d'enregistrement", ficheCoop?.num_enregistrement || "—"],
                  ["Quantité", tf.texte],
                  ["Valeur", argent(tf.valeur)],
                  ["En vente", tf.qte ? `${Math.round((tf.enLigne / tf.qte) * 100)} %` : "—"],
                ].map(([l, v]) => (
                  <div key={l} className="min-w-0 rounded-lg bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
                    <dt className="text-[11px] text-slate-500">{l}</dt>
                    <dd className="truncate text-[13px] font-semibold text-slate-900" title={String(v)}>{v}</dd>
                  </div>
                ))}
              </dl>
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Stock par produit</p>
                <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
                  {parP.map((p) => (
                    <li key={p.produit} className="grid grid-cols-[minmax(0,1fr),auto,auto] items-center gap-3 px-3 py-2 text-[13px]">
                      <span className="min-w-0"><span className="block truncate font-medium text-slate-800">{p.produit}</span><span className="text-[11px] text-slate-400">{p.lots} lot(s) · {nombre(p.enLigne)} en ligne</span></span>
                      <span className="text-right font-bold text-slate-900">{nombre(p.qte)} {p.unite}</span>
                      <span className="w-28 text-right text-slate-600">{argent(p.valeur, p.devise)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Derniers approvisionnements</p>
                <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
                  {ficheLignes.slice().sort((a, b) => +new Date(b.date) - +new Date(a.date)).slice(0, 12).map((l) => (
                    <li key={l.id} className="grid grid-cols-[auto,minmax(0,1fr),auto] items-center gap-3 px-3 py-2 text-[12.5px]">
                      <span className="whitespace-nowrap text-slate-500">{frenchFormattedDate(l.date)}</span>
                      <span className="min-w-0 truncate"><b className="text-slate-800">{l.produit}</b>{l.membre ? <span className="text-slate-400"> · {l.membre}</span> : null}</span>
                      <span className="font-bold text-slate-900">{nombre(l.qte)} {l.unite}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          );
        })()}
      </Drawer>
    </div>
  );
};

export default StocksConsolides;
