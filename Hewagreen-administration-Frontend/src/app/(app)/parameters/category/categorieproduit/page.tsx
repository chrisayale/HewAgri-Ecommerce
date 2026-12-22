"use client";
import { generateCategProduitPdf } from "@/components/docs/categproduit";
import useAuth from "@/controller/hooks/useAuth";
import { _categorieProduit } from "@/controller/tanstack/categorieProduit/getCategProduit.service";
import useCategorieProduit from "@/controller/tanstack/categorieProduit/useCategorieProduit";
import useDeleteCategProduit from "@/controller/tanstack/categorieProduit/useDeleteCategProduit";
import useUpdateCategProduit from "@/controller/tanstack/categorieProduit/useUpdateCategProduit";
import { _produit } from "@/controller/tanstack/produit/getProduit.service";
import { _sousCategorieProduit } from "@/controller/tanstack/sousCategProd/getSousCategProduit.service";
import { _stocks } from "@/controller/tanstack/stocks/getStocks.service";
import { Form, Input, Modal, Popconfirm, Spin, Tooltip } from "antd";
import { Boxes, FolderTree, Globe2, Layers, Package, Pencil, Plus, Printer, Search, Tags, Trash2 } from "lucide-react";
import React, { useMemo, useState } from "react";
import { useQuery } from "react-query";

const nombre = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(Number(n) || 0);
const argent = (n: number) => `${new Intl.NumberFormat("fr-FR").format(Math.round(Number(n) || 0))} CDF`;
/* Mêmes règles que le catalogue Produits : actif_marketplace / actif_production (null = actif). */
const enVente = (p: any) => p?.actif_marketplace !== false && p?.actif_marketplace !== 0;
const actif = (p: any) => p?.actif_production !== false && p?.actif_production !== 0;

/**
 * Catégories de produits : la taxonomie du catalogue (catégorie →
 * sous-catégories → produits) avec, pour chaque catégorie, le stock réellement
 * disponible dans les coopératives (GET stocks/list). Ajout, modification et
 * suppression réservés au super_admin (superAdminOnly côté serveur).
 */
const HomeCategorieProduit = () => {
  const { token, isSuperAdmin } = useAuth();
  const opts = { enabled: Boolean(token), retry: (n: number, e: any) => e?.response?.status !== 401 && n < 2 };
  const { data: dataCateg, isLoading, refetch } = useQuery("auth-produit-cat", () => _categorieProduit(token!), opts);
  const { data: dataSous } = useQuery("auth-sous-for-categ", () => _sousCategorieProduit(token!), opts);
  const { data: dataProduits } = useQuery("auth-produits", () => _produit(token!), opts);
  const { data: dataStocks } = useQuery("stocks-catalogue", () => _stocks(token!), opts);

  const { mutateAsync: ajouter, isLoading: ajoutEnCours } = useCategorieProduit();
  const { mutateAsync: modifier, isLoading: modifEnCours } = useUpdateCategProduit();
  const { mutateAsync: supprimer } = useDeleteCategProduit();

  const [recherche, setRecherche] = useState("");
  const [edition, setEdition] = useState<any | "nouvelle" | null>(null);
  const [form] = Form.useForm();

  const categories: any[] = useMemo(() => dataCateg?.data?.rows ?? [], [dataCateg]);
  const sous: any[] = useMemo(() => (dataSous?.data?.rows ?? []) as any[], [dataSous]);
  const produits: any[] = useMemo(() => ((dataProduits as any)?.data?.rows ?? []) as any[], [dataProduits]);

  /* Stock par produit (toutes coopératives) : quantité, valeur, coopératives. */
  const stockParProduit = useMemo(() => {
    const m = new Map<number, { qte: number; valeur: number; unite: string; coops: Set<number> }>();
    ((dataStocks as any)?.data?.rows ?? []).forEach((st: any) => (st.__tbl_ecom_produits ?? []).forEach((p: any) => {
      const h = p.__tbl_ecom_hasproducts ?? {};
      const e = m.get(p.id) ?? { qte: 0, valeur: 0, unite: p.__tbl_ecom_unitesmesures?.unity || "kg", coops: new Set<number>() };
      e.qte += Number(h.qte) || 0; e.valeur += (Number(h.qte) || 0) * (Number(h.prix_unitaire) || 0);
      if ((Number(h.qte) || 0) > 0) e.coops.add(st.id_cooperative);
      m.set(p.id, e);
    }));
    return m;
  }, [dataStocks]);

  const fiches = useMemo(() => categories.map((c) => {
    const ss = sous.filter((s) => Number(s.id_category) === Number(c.id));
    const ps = produits.filter((p) => Number(p.id_category) === Number(c.id));
    const coops = new Set<number>();
    let qte = 0, valeur = 0; const unites = new Set<string>();
    ps.forEach((p) => { const s = stockParProduit.get(p.id); if (s) { qte += s.qte; valeur += s.valeur; unites.add(s.unite); s.coops.forEach((x) => coops.add(x)); } });
    return {
      c, ss, ps, qte, valeur, coops: coops.size, unite: unites.size === 1 ? Array.from(unites)[0] : "unités",
      enLigne: ps.filter(enVente).length,
      enStock: ps.filter((p) => (stockParProduit.get(p.id)?.qte ?? 0) > 0).length,
    };
  }), [categories, sous, produits, stockParProduit]);

  const q = recherche.trim().toLowerCase();
  const visibles = fiches.filter((f) => !q || [f.c.category, f.c.description, ...f.ss.map((s) => s.souscategory), ...f.ps.map((p) => p.produit)].some((v) => String(v ?? "").toLowerCase().includes(q)));
  const maxValeur = Math.max(1, ...fiches.map((f) => f.valeur));
  const valeurTotale = fiches.reduce((n, f) => n + f.valeur, 0);
  const sansProduit = fiches.filter((f) => f.ps.length === 0).length;
  const sansCategorie = produits.filter((p) => !categories.some((c) => Number(c.id) === Number(p.id_category))).length;

  const ouvrir = (c: any | "nouvelle") => {
    setEdition(c);
    form.setFieldsValue(c === "nouvelle" ? { category: "", description: "" } : { category: c.category, description: c.description });
  };
  const enregistrer = async () => {
    const v = await form.validateFields();
    try {
      if (edition === "nouvelle") await ajouter({ credentials: v, token: token! });
      else await modifier({ credentials: v, useid: edition.id, token: token! });
      setEdition(null); refetch();
    } catch (e) { console.error(e); }
  };
  const effacer = async (id: number) => {
    try { await supprimer({ useid: id, token: token! }); refetch(); } catch (e) { console.error(e); }
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Catégories de produits</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">La classification du catalogue : chaque catégorie avec ses sous-catégories, ses produits et le stock disponible dans les coopératives.</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Input allowClear prefix={<Search className="h-3.5 w-3.5 text-slate-400" />} placeholder="Catégorie, sous-catégorie, produit…" value={recherche}
            onChange={(e) => setRecherche(e.target.value)} className="flex-1 sm:!w-64 sm:flex-none" aria-label="Rechercher une catégorie" />
          <button onClick={() => generateCategProduitPdf("Listes des categorie produits", visibles.map((f) => f.c))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Printer className="h-4 w-4" />Imprimer</button>
          {isSuperAdmin && (
            <button onClick={() => ouvrir("nouvelle")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800"><Plus className="h-4 w-4" />Ajouter une catégorie</button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: FolderTree, l: "Catégories", v: String(categories.length), aide: `${sous.length} sous-catégorie(s)` },
          { Icone: Package, l: "Produits classés", v: String(produits.length - sansCategorie), aide: sansCategorie ? `${sansCategorie} produit(s) sans catégorie` : "tous les produits sont classés", alerte: sansCategorie > 0 },
          { Icone: Boxes, l: "Valeur du stock", v: argent(valeurTotale), aide: `${fiches.filter((f) => f.qte > 0).length} catégorie(s) avec du stock` },
          { Icone: Layers, l: "Catégories vides", v: String(sansProduit), aide: sansProduit ? "aucun produit rattaché" : "chaque catégorie a des produits", alerte: sansProduit > 0 },
        ].map(({ Icone, l, v, aide, alerte }) => (
          <div key={l} className={`rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className={`h-3.5 w-3.5 ${alerte ? "text-amber-600" : "text-emerald-700"}`} />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]" title={v}>{v}</p>
            <p className="truncate text-[11.5px] text-slate-500" title={aide}>{aide}</p>
          </div>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spin /></div>
      ) : !categories.length ? (
        <div className="rounded-2xl border border-dashed border-slate-200 py-14 text-center">
          <FolderTree className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-[14px] font-semibold text-slate-700">Aucune catégorie</p>
          <p className="text-[12.5px] text-slate-500">Créez la première catégorie pour classer les produits du catalogue.</p>
        </div>
      ) : !visibles.length ? (
        <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-[13px] text-slate-400">Aucune catégorie ne correspond à « {recherche} ».</div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {visibles.map((f) => (
            <article key={f.c.id} className="flex min-w-0 flex-col rounded-2xl border border-slate-200/80 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white"><Tags className="h-5 w-5" /></span>
                  <div className="min-w-0">
                    <p className="text-[15.5px] font-bold leading-snug text-slate-900">{f.c.category}</p>
                    <p className="line-clamp-2 text-[12px] text-slate-500" title={f.c.description}>{f.c.description || "Pas de description"}</p>
                  </div>
                </div>
                {isSuperAdmin && (
                  <div className="flex shrink-0 gap-1">
                    <Tooltip title="Modifier"><button onClick={() => ouvrir(f.c)} aria-label={`Modifier ${f.c.category}`} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><Pencil className="h-4 w-4" /></button></Tooltip>
                    <Popconfirm title="Supprimer cette catégorie ?" okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true }} onConfirm={() => effacer(f.c.id)}
                      description={f.ps.length || f.ss.length ? `${f.ps.length} produit(s) et ${f.ss.length} sous-catégorie(s) y sont rattachés.` : "Elle n'a ni produit ni sous-catégorie."}>
                      <Tooltip title="Supprimer"><button aria-label={`Supprimer ${f.c.category}`} className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button></Tooltip>
                    </Popconfirm>
                  </div>
                )}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                {[
                  ["Sous-catégories", String(f.ss.length), `${f.ss.filter((s) => produits.some((p) => Number(p.id_souscategory) === Number(s.id))).length} utilisée(s)`],
                  ["Produits", String(f.ps.length), `${f.enLigne} en ligne`],
                  ["En stock", f.qte > 0 ? `${nombre(f.qte)} ${f.unite}` : "—", f.qte > 0 ? `${f.enStock} produit(s)` : "aucun produit"],
                ].map(([l, v, aide]) => (
                  <div key={l} className="min-w-0 rounded-lg bg-slate-50/80 px-2.5 py-2 ring-1 ring-slate-200">
                    <p className="truncate text-[11px] text-slate-500">{l}</p>
                    <p className="truncate text-[14px] font-bold text-slate-900" title={v}>{v}</p>
                    <p className="truncate text-[10.5px] text-slate-400" title={aide}>{aide}</p>
                  </div>
                ))}
              </div>

              <div className="mt-3 grid grid-cols-[minmax(0,1fr),auto] items-center gap-3">
                <Tooltip title="Part de la valeur du stock total">
                  <span className="block h-2 cursor-help overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-emerald-600" style={{ width: `${(f.valeur / maxValeur) * 100}%` }} /></span>
                </Tooltip>
                <span className="text-[11.5px] text-slate-500">{f.valeur > 0 ? `${argent(f.valeur)} · ${f.coops} coop.` : "pas de stock"}</span>
              </div>

              <p className="mb-1.5 mt-4 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Sous-catégories</p>
              {f.ss.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {f.ss.map((s) => {
                    const n = produits.filter((p) => Number(p.id_souscategory) === Number(s.id)).length;
                    return (
                      <Tooltip key={s.id} title={s.description || undefined}>
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[12px] text-slate-700 ring-1 ring-slate-200">
                          {s.souscategory}{n > 0 && <b className="rounded-full bg-emerald-50 px-1.5 text-[10.5px] text-emerald-700">{n}</b>}
                        </span>
                      </Tooltip>
                    );
                  })}
                </div>
              ) : <p className="text-[12px] text-slate-400">Aucune sous-catégorie.</p>}

              <p className="mb-1.5 mt-4 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Produits</p>
              {f.ps.length ? (
                <ul className="space-y-1">
                  {f.ps.slice().sort((a, b) => (stockParProduit.get(b.id)?.qte ?? 0) - (stockParProduit.get(a.id)?.qte ?? 0)).slice(0, 5).map((p) => {
                    const s = stockParProduit.get(p.id);
                    const enLigne = enVente(p);
                    return (
                      <li key={p.id} className="grid grid-cols-[minmax(0,1fr),auto] items-center gap-2 text-[12.5px]">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${!actif(p) ? "bg-slate-300" : enLigne ? "bg-emerald-500" : "bg-amber-400"}`} />
                          <span className={`truncate ${actif(p) ? "text-slate-700" : "text-slate-400 line-through"}`}>{p.produit}</span>
                        </span>
                        <span className={s?.qte ? "font-bold text-slate-900" : "text-slate-400"}>{s?.qte ? `${nombre(s.qte)} ${s.unite}` : "pas de stock"}</span>
                      </li>
                    );
                  })}
                  {f.ps.length > 5 && <li className="text-[11.5px] text-slate-400">+ {f.ps.length - 5} autre(s) produit(s)</li>}
                </ul>
              ) : <p className="text-[12px] text-slate-400">Aucun produit dans cette catégorie.</p>}
            </article>
          ))}
        </div>
      )}

      {!isLoading && categories.length > 0 && (
        <div className="flex flex-wrap gap-4 text-[11.5px] text-slate-500">
          <span className="flex items-center gap-1.5"><Globe2 className="h-3.5 w-3.5" />Produits :</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" />en ligne</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-400" />hors ligne</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-slate-300" />inactif en production</span>
        </div>
      )}

      <Modal open={edition !== null} onCancel={() => setEdition(null)} onOk={enregistrer} confirmLoading={ajoutEnCours || modifEnCours}
        okText={edition === "nouvelle" ? "Créer la catégorie" : "Enregistrer"} cancelText="Annuler" destroyOnClose
        title={edition === "nouvelle" ? "Nouvelle catégorie" : `Modifier « ${edition?.category ?? ""} »`}>
        <Form form={form} layout="vertical" requiredMark={false} className="pt-2">
          <Form.Item name="category" label="Nom de la catégorie" rules={[{ required: true, whitespace: true, message: "Le nom est obligatoire." }]}>
            <Input placeholder="Ex. Céréales" maxLength={120} />
          </Form.Item>
          <Form.Item name="description" label="Description" extra="Les produits typiques de cette catégorie, séparés par des virgules.">
            <Input.TextArea rows={3} placeholder="Ex. Maïs, Riz, Sorgho, Mil" maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default HomeCategorieProduit;
