"use client";
import { urlImage } from "@/lib/utils";
import { baseURL } from "@/controller/api/config/baseUrl";
import useAuth from "@/controller/hooks/useAuth";
import { _stocks } from "@/controller/tanstack/stocks/getStocks.service";
import { Drawer, Input, Popconfirm, Select, Spin, Switch, Tooltip } from "antd";
import {
  Boxes,
  Building2,
  Eye,
  Globe2,
  Layers,
  Package,
  Pencil,
  Plus,
  Printer,
  Search,
  ShoppingBag,
  Tags,
  Trash2,
  Warehouse,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import { useQuery } from "react-query";

/** Stock d'un produit dans une coopérative (ligne __tbl_ecom_hasproducts). */
type LigneStock = { cooperative: string; qte: number; prix: number; enLigne: boolean };
type Filtre = "tous" | "en_ligne" | "hors_ligne" | "inactifs" | "en_stock" | "sans_stock";

const nombre = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n);
const cdf = (n: number) => `${new Intl.NumberFormat("fr-FR").format(Math.round(n))} CDF`;
const unite = (p: any) => (p?.id_emballage ? "sac" : p?.unite_mesure || p?.__tbl_ecom_unitesmesure?.unity || "kg");
const PAR_PAGE = 24;

/**
 * Catalogue de référence des produits (lecture), enrichi du stock réel des
 * coopératives (api/stocks/list) : quantités, prix publiés, nombre de
 * coopératives. Les actions (modifier, supprimer, mise en ligne, activation)
 * restent dans page.tsx et sont passées en props.
 */
const CatalogueProduits = ({
  produits,
  categories,
  chargement,
  isSuperAdmin,
  onAjouter,
  onImprimer,
  onModifier,
  onSupprimer,
  onBasculerEnLigne,
  onBasculerActif,
}: {
  produits: any[];
  categories: { id: number; category: string }[];
  chargement: boolean;
  isSuperAdmin: boolean;
  onAjouter: () => void;
  onImprimer: (lignes: any[]) => void;
  onModifier: (p: any) => void;
  onSupprimer: (id: number) => Promise<unknown> | void;
  onBasculerEnLigne: (p: any) => void;
  onBasculerActif: (p: any) => void;
}) => {
  const { token } = useAuth();
  const [recherche, setRecherche] = useState("");
  const [categorie, setCategorie] = useState<number | undefined>();
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [limite, setLimite] = useState(PAR_PAGE);
  const [fiche, setFiche] = useState<any | null>(null);

  const { data: dataStocks, isLoading: chargementStocks } = useQuery("stocks-catalogue", () => _stocks(token!), { enabled: Boolean(token) });

  /* --------------------------- Stock par produit --------------------------- */
  const stocks = useMemo(() => {
    const m = new Map<number, LigneStock[]>();
    ((dataStocks?.data?.rows as any[]) ?? []).forEach((st) => {
      (st.__tbl_ecom_produits ?? []).forEach((p: any) => {
        const h = p.__tbl_ecom_hasproducts ?? {};
        const l: LigneStock = {
          cooperative: st.__tbl_ecom_cooperative?.cooperative || st.__tbl_ecom_cooperative?.sigle || `Coopérative ${st.id_cooperative ?? ""}`,
          qte: Number(h.qte) || 0,
          prix: Number(h.prix_plus_commission || h.prix_unitaire) || 0,
          enLigne: Boolean(h.est_en_ligne),
        };
        m.set(p.id, [...(m.get(p.id) ?? []), l]);
      });
    });
    return m;
  }, [dataStocks]);
  const resume = (id: number) => {
    const l = (stocks.get(id) ?? []).filter((x) => x.qte > 0);
    const prix = l.map((x) => x.prix).filter(Boolean);
    return { qte: l.reduce((n, x) => n + x.qte, 0), coops: new Set(l.map((x) => x.cooperative)).size, min: prix.length ? Math.min(...prix) : 0, max: prix.length ? Math.max(...prix) : 0 };
  };

  /* ------------------------------- Chiffres ------------------------------ */
  const enLigne = produits.filter((p) => p.actif_marketplace !== false);
  const actifs = produits.filter((p) => p.actif_production !== false);
  const enStock = produits.filter((p) => resume(p.id).qte > 0);
  const auSac = produits.filter((p) => p.id_emballage);
  const coopsAvecStock = new Set(Array.from(stocks.values()).flat().filter((l) => l.qte > 0).map((l) => l.cooperative)).size;

  const parCategorie = useMemo(() => {
    const m = new Map<number, { nom: string; n: number; stock: number }>();
    produits.forEach((p) => {
      const id = p.id_category;
      const c = m.get(id) ?? { nom: p.__tbl_ecom_category?.category || "Sans catégorie", n: 0, stock: 0 };
      c.n += 1;
      if (resume(p.id).qte > 0) c.stock += 1;
      m.set(id, c);
    });
    return Array.from(m.entries()).map(([id, c]) => ({ id, ...c })).sort((a, b) => b.n - a.n);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [produits, stocks]);
  const maxCat = Math.max(1, ...parCategorie.map((c) => c.n));

  /* ------------------------------- Filtres ------------------------------- */
  const FILTRES: Record<Filtre, { l: string; g: (p: any) => boolean }> = {
    tous: { l: "Tous", g: () => true },
    en_ligne: { l: "En ligne", g: (p) => p.actif_marketplace !== false },
    hors_ligne: { l: "Hors ligne", g: (p) => p.actif_marketplace === false },
    inactifs: { l: "Inactifs", g: (p) => p.actif_production === false },
    en_stock: { l: "En stock", g: (p) => resume(p.id).qte > 0 },
    sans_stock: { l: "Sans stock", g: (p) => resume(p.id).qte === 0 },
  };
  const q = recherche.trim().toLowerCase();
  const visibles = produits.filter(
    (p) =>
      FILTRES[filtre].g(p) &&
      (!categorie || p.id_category === categorie) &&
      (!q || [p.produit, p.description, p.__tbl_ecom_category?.category, p.__tbl_ecom_souscategory?.souscategory, p.caracteristiques?.variete, p.caracteristiques?.origine].some((v) => String(v || "").toLowerCase().includes(q)))
  );
  const changer = (f: () => void) => { f(); setLimite(PAR_PAGE); };

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Catalogue des produits</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">
            La liste de référence : les coopératives choisissent parmi ces produits pour enregistrer leur production et vendre sur la marketplace. Le stock et les prix affichés viennent des coopératives.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => onImprimer(visibles)} disabled={!visibles.length} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <Printer className="h-4 w-4" /> Imprimer
          </button>
          {isSuperAdmin && (
            <button onClick={onAjouter} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
              <Plus className="h-4 w-4" /> Ajouter un produit
            </button>
          )}
        </div>
      </div>

      {/* ---------------------------- Chiffres ---------------------------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Package, l: "Produits au catalogue", v: String(produits.length), aide: `${parCategorie.length} catégorie(s) · ${actifs.length} actif(s) pour la production` },
          { Icone: Globe2, l: "En ligne", v: `${enLigne.length} / ${produits.length}`, aide: produits.length - enLigne.length ? `${produits.length - enLigne.length} masqué(s) sur la marketplace` : "tous visibles sur la marketplace" },
          { Icone: Warehouse, l: "Avec du stock", v: chargementStocks ? "…" : String(enStock.length), aide: chargementStocks ? "chargement du stock" : `dans ${coopsAvecStock} coopérative(s) · ${produits.length - enStock.length} sans stock`, alerte: !chargementStocks && enStock.length < produits.length / 2 },
          { Icone: ShoppingBag, l: "Vendus au sac", v: String(auSac.length), aide: auSac.length ? "stock, prix et commandes par sac" : "tous vendus au poids" },
        ].map(({ Icone, l, v, aide, alerte }) => (
          <div key={l} className={`rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className={`h-3.5 w-3.5 ${alerte ? "text-amber-600" : "text-emerald-700"}`} />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]">{v}</p>
            <p className="truncate text-[11.5px] text-slate-500" title={aide}>{aide}</p>
          </div>
        ))}
      </div>

      {/* ------------------------- Répartition par catégorie ------------------------ */}
      {parCategorie.length > 1 && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <h3 className="flex items-center gap-2 text-[15px] font-bold text-slate-900"><Layers className="h-4 w-4 text-emerald-700" />Répartition par catégorie</h3>
          <p className="mb-3 text-[12.5px] text-slate-500">Nombre de produits par catégorie, dont ceux qui ont du stock. Cliquez pour filtrer.</p>
          <ul className="grid grid-cols-1 gap-x-8 gap-y-2 md:grid-cols-2">
            {parCategorie.map((c) => (
              <li key={c.id}>
                <button onClick={() => changer(() => setCategorie(categorie === c.id ? undefined : c.id))} aria-pressed={categorie === c.id}
                  className={`grid w-full grid-cols-[minmax(0,11rem),minmax(0,1fr),auto] items-center gap-3 rounded-lg px-2 py-1 text-left transition ${categorie === c.id ? "bg-emerald-50 ring-1 ring-emerald-200" : "hover:bg-slate-50"}`}>
                  <span className="truncate text-[12.5px] font-medium text-slate-700" title={c.nom}>{c.nom}</span>
                  <Tooltip title={`${c.stock} avec stock · ${c.n - c.stock} sans stock`}>
                    <span className="flex h-2.5 min-w-0 overflow-hidden rounded-full bg-slate-100">
                      <span className="h-full bg-emerald-600" style={{ width: `${(c.stock / maxCat) * 100}%` }} />
                      <span className="h-full bg-emerald-200" style={{ width: `${((c.n - c.stock) / maxCat) * 100}%` }} />
                    </span>
                  </Tooltip>
                  <span className="text-right text-[12.5px] font-bold text-slate-900">{c.n}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-4 text-[11.5px] text-slate-500">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />Avec stock</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-200" />Sans stock</span>
          </div>
        </section>
      )}

      {/* -------------------------------- Produits -------------------------------- */}
      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5" role="tablist">
            {(Object.keys(FILTRES) as Filtre[]).map((k) => (
              <button key={k} role="tab" aria-selected={filtre === k} onClick={() => changer(() => setFiltre(k))}
                className={`rounded-full px-3 py-1 text-[12.5px] font-medium ring-1 transition ${filtre === k ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
                {FILTRES[k].l} <span className={filtre === k ? "text-emerald-100" : "text-slate-400"}>{produits.filter(FILTRES[k].g).length}</span>
              </button>
            ))}
          </div>
          <div className="ml-auto flex w-full flex-wrap gap-2 sm:w-auto">
            <Select allowClear placeholder="Toutes les catégories" value={categorie} onChange={(v) => changer(() => setCategorie(v))} className="min-w-[200px] flex-1 sm:flex-none"
              options={categories.map((c) => ({ value: c.id, label: c.category }))} />
            <Input allowClear prefix={<Search className="h-3.5 w-3.5 text-slate-400" />} placeholder="Produit, variété, origine…" value={recherche} onChange={(e) => changer(() => setRecherche(e.target.value))} className="flex-1 sm:!w-60 sm:flex-none" aria-label="Rechercher un produit" />
          </div>
        </div>

        {chargement ? (
          <div className="flex justify-center py-16"><Spin /></div>
        ) : visibles.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-12 text-center text-[13px] text-slate-400">Aucun produit ne correspond.</div>
        ) : (
          <>
            <p className="mb-2 text-[12px] text-slate-500">{visibles.length} produit(s){categorie || q || filtre !== "tous" ? " correspondant(s)" : ""}</p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {visibles.slice(0, limite).map((p) => {
                const r = resume(p.id);
                const u = unite(p);
                const enL = p.actif_marketplace !== false;
                const act = p.actif_production !== false;
                return (
                  <article key={p.id} className={`flex min-w-0 flex-col rounded-2xl border bg-white p-4 ${act ? "border-slate-200/80" : "border-dashed border-slate-300"}`}>
                    <div className="flex items-start gap-3">
                      <button onClick={() => setFiche(p)} className="shrink-0" aria-label={`Fiche de ${p.produit}`}>
                        {p.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={urlImage(p.image, baseURL)} alt="" className={`h-16 w-16 rounded-xl object-cover ring-1 ring-slate-200 ${act ? "" : "grayscale"}`} />
                        ) : (
                          <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-slate-100 text-slate-400"><Package className="h-6 w-6" /></span>
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <button onClick={() => setFiche(p)} className="block max-w-full truncate text-left text-[15px] font-bold text-slate-900 hover:text-emerald-800">{p.produit}</button>
                        <p className="truncate text-[12px] text-slate-500">
                          {p.__tbl_ecom_category?.category || "Sans catégorie"}{p.__tbl_ecom_souscategory?.souscategory ? ` › ${p.__tbl_ecom_souscategory.souscategory}` : ""}
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ${enL ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-slate-100 text-slate-500 ring-slate-200"}`}>{enL ? "En ligne" : "Hors ligne"}</span>
                          {!act && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-500 ring-1 ring-slate-200">Inactif</span>}
                          <Tooltip title={p.methode_gestion_stock === "FEFO" ? "Premier périmé, premier sorti" : "Premier entré, premier sorti"}>
                            <span className={`cursor-help rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ${p.methode_gestion_stock === "FEFO" ? "bg-orange-50 text-orange-700 ring-orange-200" : "bg-violet-50 text-violet-700 ring-violet-200"}`}>{p.methode_gestion_stock || "FIFO"}</span>
                          </Tooltip>
                          <span className="rounded-full bg-slate-50 px-2 py-0.5 text-[10.5px] font-medium text-slate-600 ring-1 ring-slate-200">
                            {p.id_emballage ? `${p.unite_mesure} · ${nombre(p.equivalence_kg)} kg` : `Au ${u}`}
                          </span>
                        </div>
                      </div>
                    </div>

                    <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-[12.5px] text-slate-600">{p.description || <span className="text-slate-400">Pas de description</span>}</p>

                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <div className="min-w-0 rounded-lg bg-slate-50/80 px-2.5 py-2 ring-1 ring-slate-200">
                        <p className="flex items-center gap-1 truncate text-[11px] text-slate-500"><Boxes className="h-3 w-3 shrink-0" />Stock</p>
                        <p className={`truncate text-[13.5px] font-bold ${r.qte ? "text-slate-900" : "text-slate-300"}`}>{chargementStocks ? "…" : r.qte ? `${nombre(r.qte)} ${u}` : "Aucun"}</p>
                      </div>
                      <div className="min-w-0 rounded-lg bg-slate-50/80 px-2.5 py-2 ring-1 ring-slate-200">
                        <p className="flex items-center gap-1 truncate text-[11px] text-slate-500"><Building2 className="h-3 w-3 shrink-0" />Coopératives</p>
                        <p className={`truncate text-[13.5px] font-bold ${r.coops ? "text-slate-900" : "text-slate-300"}`}>{chargementStocks ? "…" : r.coops || "—"}</p>
                      </div>
                      <div className="min-w-0 rounded-lg bg-slate-50/80 px-2.5 py-2 ring-1 ring-slate-200">
                        <p className="flex items-center gap-1 truncate text-[11px] text-slate-500"><Tags className="h-3 w-3 shrink-0" />Prix / {u}</p>
                        <p className={`truncate text-[13.5px] font-bold ${r.min ? "text-slate-900" : "text-slate-300"}`} title={r.min ? `${cdf(r.min)} – ${cdf(r.max)}` : undefined}>
                          {chargementStocks ? "…" : r.min ? (r.min === r.max ? cdf(r.min) : `${nombre(r.min)}–${nombre(r.max)}`) : "—"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      {isSuperAdmin ? (
                        <div className="flex flex-wrap items-center gap-3 text-[12px] text-slate-600">
                          <label className="flex items-center gap-1.5"><Switch size="small" checked={enL} onChange={() => onBasculerEnLigne(p)} aria-label={`En ligne : ${p.produit}`} />En ligne</label>
                          <label className="flex items-center gap-1.5"><Switch size="small" checked={act} onChange={() => onBasculerActif(p)} aria-label={`Actif : ${p.produit}`} />Actif</label>
                        </div>
                      ) : <span />}
                      <div className="flex items-center">
                        <button onClick={() => setFiche(p)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label={`Voir ${p.produit}`}><Eye className="h-4 w-4" /></button>
                        {isSuperAdmin && (
                          <>
                            <button onClick={() => onModifier(p)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label={`Modifier ${p.produit}`}><Pencil className="h-4 w-4" /></button>
                            <Popconfirm title={`Supprimer « ${p.produit} » ?`} description={r.qte ? "Attention : ce produit a du stock dans des coopératives." : "Il disparaîtra du catalogue."} okText="Supprimer" cancelText="Annuler" onConfirm={() => Promise.resolve(onSupprimer(p.id)).catch(() => undefined)}>
                              <button className="rounded-lg p-1.5 text-red-600 hover:bg-red-50" aria-label={`Supprimer ${p.produit}`}><Trash2 className="h-4 w-4" /></button>
                            </Popconfirm>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            {visibles.length > limite && (
              <div className="mt-4 flex justify-center">
                <button onClick={() => setLimite((l) => l + PAR_PAGE)} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-[13px] font-semibold text-slate-700 hover:bg-slate-50">
                  Afficher plus ({visibles.length - limite} restant{visibles.length - limite > 1 ? "s" : ""})
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* ------------------------------- Fiche produit ------------------------------ */}
      <Drawer open={fiche !== null} onClose={() => setFiche(null)} width={620} title={fiche?.produit}
        extra={isSuperAdmin && fiche ? <button onClick={() => { const p = fiche; setFiche(null); onModifier(p); }} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800"><Pencil className="h-3.5 w-3.5" />Modifier</button> : null}>
        {fiche && (() => {
          const lignes = (stocks.get(fiche.id) ?? []).slice().sort((a, b) => b.qte - a.qte);
          const r = resume(fiche.id);
          const u = unite(fiche);
          const images = [fiche.image, fiche.image2, fiche.image3].filter(Boolean);
          const carac: [string, string][] = ([
            ["Variété", fiche.caracteristiques?.variete],
            ["Origine / zone", fiche.caracteristiques?.origine],
            ["Qualité / grade", fiche.caracteristiques?.qualite],
            ["Conditionnement", fiche.caracteristiques?.conditionnement],
            ["Conservation", fiche.caracteristiques?.conservation],
            ...((fiche.caracteristiques?.libres ?? []) as any[]).map((l) => [l.cle, l.valeur]),
          ] as [string, string][]).filter(([, v]) => v);
          return (
            <div className="space-y-6">
              {images.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {images.map((im: string, i: number) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={i} src={urlImage(im, baseURL)} alt="" className={`w-full rounded-xl object-cover ring-1 ring-slate-200 ${i === 0 ? "col-span-2 row-span-2 aspect-square" : "aspect-square"}`} />
                  ))}
                </div>
              )}
              <div>
                <p className="text-[13px] text-slate-500">{fiche.__tbl_ecom_category?.category}{fiche.__tbl_ecom_souscategory?.souscategory ? ` › ${fiche.__tbl_ecom_souscategory.souscategory}` : ""}</p>
                <p className="mt-1 text-[13.5px] text-slate-700">{fiche.description || "Pas de description."}</p>
              </div>

              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  ["Unité de vente", fiche.id_emballage ? `${fiche.unite_mesure} (${nombre(fiche.equivalence_kg)} kg)` : u],
                  ["Commande minimale", `${fiche.qte_min_commande || 1} ${u}`],
                  ["Gestion du stock", fiche.methode_gestion_stock || "FIFO"],
                  ["TVA", fiche.tva !== undefined && fiche.tva !== null && fiche.tva !== "" ? `${nombre(Number(fiche.tva) <= 1 ? Number(fiche.tva) * 100 : Number(fiche.tva))} %` : "—"],
                  ["Marketplace", fiche.actif_marketplace !== false ? "En ligne" : "Hors ligne"],
                  ["Production (POS)", fiche.actif_production !== false ? "Actif" : "Inactif"],
                ].map(([l, v]) => (
                  <div key={l} className="rounded-lg bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
                    <dt className="text-[11px] text-slate-500">{l}</dt>
                    <dd className="truncate text-[13px] font-semibold text-slate-900" title={String(v)}>{v}</dd>
                  </div>
                ))}
              </dl>

              {carac.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Fiche technique</p>
                  <dl className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
                    {carac.map(([l, v]) => (
                      <div key={l} className="grid grid-cols-[minmax(0,10rem),1fr] gap-3 px-3 py-2 text-[13px]">
                        <dt className="text-slate-500">{l}</dt><dd className="font-medium text-slate-800">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              <div>
                <p className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  <span>Stock dans les coopératives</span>
                  <span className="normal-case tracking-normal">{r.qte ? `${nombre(r.qte)} ${u} au total` : ""}</span>
                </p>
                {chargementStocks ? <Spin size="small" /> : lignes.length === 0 ? (
                  <p className="rounded-lg bg-slate-50 px-3 py-2 text-[12.5px] text-slate-500">Aucune coopérative n&apos;a enregistré ce produit.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
                    {lignes.map((l, i) => (
                      <li key={i} className="grid grid-cols-[minmax(0,1fr),auto,auto] items-center gap-3 px-3 py-2 text-[13px]">
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-slate-800">{l.cooperative}</span>
                          <span className={`text-[11px] ${l.enLigne ? "text-emerald-700" : "text-slate-400"}`}>{l.enLigne ? "Publié sur la marketplace" : "Non publié"}</span>
                        </span>
                        <span className={`text-right font-bold ${l.qte ? "text-slate-900" : "text-slate-300"}`}>{nombre(l.qte)} {u}</span>
                        <span className="w-28 text-right text-slate-600">{l.prix ? cdf(l.prix) : "—"}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          );
        })()}
      </Drawer>
    </div>
  );
};

export default CatalogueProduits;
