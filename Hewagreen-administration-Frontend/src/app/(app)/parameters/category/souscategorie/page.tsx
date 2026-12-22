"use client";
import { generateSousCategProduitPdf } from "@/components/docs/souscategorieproduit";
import useAuth from "@/controller/hooks/useAuth";
import { _categorieProduit } from "@/controller/tanstack/categorieProduit/getCategProduit.service";
import { _produit } from "@/controller/tanstack/produit/getProduit.service";
import { _sousCategorieProduit } from "@/controller/tanstack/sousCategProd/getSousCategProduit.service";
import useDeleteSousCateg from "@/controller/tanstack/sousCategProd/useDeleteSousCateg";
import useSousCategorieProduit from "@/controller/tanstack/sousCategProd/useSousCategProduit";
import useUpdatesousCateg from "@/controller/tanstack/sousCategProd/useUpdateSousCateg";
import { _stocks } from "@/controller/tanstack/stocks/getStocks.service";
import { Form, Input, Modal, Popconfirm, Select, Spin, Tooltip } from "antd";
import { Boxes, CircleDashed, FolderTree, Package, Pencil, Plus, Printer, Search, Tag, Trash2 } from "lucide-react";
import React, { useMemo, useState } from "react";
import { useQuery } from "react-query";

const nombre = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(Number(n) || 0);
const argent = (n: number) => `${new Intl.NumberFormat("fr-FR").format(Math.round(Number(n) || 0))} CDF`;
/* Mêmes règles que le catalogue Produits (null = actif). */
const enVente = (p: any) => p?.actif_marketplace !== false && p?.actif_marketplace !== 0;
type Filtre = "toutes" | "utilisees" | "vides" | "stock";

/**
 * Sous-catégories de produits, regroupées par catégorie, avec pour chacune
 * ses produits et le stock disponible dans les coopératives (GET stocks/list).
 * Ajout / modification / suppression réservés au super_admin.
 */
const HomeSousCategorie = () => {
  const { token, isSuperAdmin } = useAuth();
  const opts = { enabled: Boolean(token), retry: (n: number, e: any) => e?.response?.status !== 401 && n < 2 };
  const { data: dataSous, isLoading, refetch } = useQuery("auth-sous", () => _sousCategorieProduit(token!), opts);
  const { data: dataCateg } = useQuery("auth-categ", () => _categorieProduit(token!), opts);
  const { data: dataProduits } = useQuery("auth-produits", () => _produit(token!), opts);
  const { data: dataStocks } = useQuery("stocks-catalogue", () => _stocks(token!), opts);

  const { mutateAsync: ajouter, isLoading: ajoutEnCours } = useSousCategorieProduit();
  const { mutateAsync: modifier, isLoading: modifEnCours } = useUpdatesousCateg();
  const { mutateAsync: supprimer } = useDeleteSousCateg();

  const [recherche, setRecherche] = useState("");
  const [categ, setCateg] = useState<number | undefined>();
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  const [edition, setEdition] = useState<any | "nouvelle" | null>(null);
  const [form] = Form.useForm();

  const sous: any[] = useMemo(() => (dataSous?.data?.rows ?? []) as any[], [dataSous]);
  const categories: any[] = useMemo(() => ((dataCateg as any)?.data?.rows ?? []) as any[], [dataCateg]);
  const produits: any[] = useMemo(() => ((dataProduits as any)?.data?.rows ?? []) as any[], [dataProduits]);

  const stockParProduit = useMemo(() => {
    const m = new Map<number, { qte: number; valeur: number; unite: string }>();
    ((dataStocks as any)?.data?.rows ?? []).forEach((st: any) => (st.__tbl_ecom_produits ?? []).forEach((p: any) => {
      const h = p.__tbl_ecom_hasproducts ?? {};
      const e = m.get(p.id) ?? { qte: 0, valeur: 0, unite: p.__tbl_ecom_unitesmesures?.unity || "kg" };
      e.qte += Number(h.qte) || 0; e.valeur += (Number(h.qte) || 0) * (Number(h.prix_unitaire) || 0);
      m.set(p.id, e);
    }));
    return m;
  }, [dataStocks]);

  const fiches = useMemo(() => sous.map((s) => {
    const ps = produits.filter((p) => Number(p.id_souscategory) === Number(s.id));
    let qte = 0, valeur = 0; const unites = new Set<string>();
    ps.forEach((p) => { const st = stockParProduit.get(p.id); if (st) { qte += st.qte; valeur += st.valeur; if (st.qte > 0) unites.add(st.unite); } });
    return { s, ps, qte, valeur, unite: unites.size === 1 ? Array.from(unites)[0] : "unités", enLigne: ps.filter(enVente).length };
  }), [sous, produits, stockParProduit]);

  const FILTRES: Record<Filtre, { l: string; g: (f: (typeof fiches)[number]) => boolean }> = {
    toutes: { l: "Toutes", g: () => true },
    utilisees: { l: "Avec produits", g: (f) => f.ps.length > 0 },
    vides: { l: "Sans produit", g: (f) => f.ps.length === 0 },
    stock: { l: "Avec stock", g: (f) => f.qte > 0 },
  };
  const q = recherche.trim().toLowerCase();
  const visibles = fiches.filter((f) => (!categ || Number(f.s.id_category) === categ) && FILTRES[filtre].g(f)
    && (!q || [f.s.souscategory, f.s.description, ...f.ps.map((p) => p.produit)].some((v) => String(v ?? "").toLowerCase().includes(q))));
  const groupes = categories
    .map((c) => ({ c, fs: visibles.filter((f) => Number(f.s.id_category) === Number(c.id)) }))
    .concat([{ c: { id: -1, category: "Sans catégorie" }, fs: visibles.filter((f) => !categories.some((c) => Number(c.id) === Number(f.s.id_category))) }])
    .filter((g) => g.fs.length);

  const vides = fiches.filter((f) => !f.ps.length).length;
  const avecStock = fiches.filter((f) => f.qte > 0).length;

  const ouvrir = (s: any | "nouvelle") => {
    setEdition(s);
    form.setFieldsValue(s === "nouvelle"
      ? { id_categorie: categ, souscategory: "", description: "" }
      : { id_categorie: Number(s.id_category), souscategory: s.souscategory, description: s.description });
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
          <h2 className="text-[20px] font-bold text-slate-900">Sous-catégories de produits</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">Le classement fin du catalogue, regroupé par catégorie : chaque sous-catégorie avec ses produits et le stock disponible dans les coopératives.</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <button onClick={() => generateSousCategProduitPdf("Listes de sous categorie", visibles.map((f) => f.s))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Printer className="h-4 w-4" />Imprimer</button>
          {isSuperAdmin && (
            <button onClick={() => ouvrir("nouvelle")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800"><Plus className="h-4 w-4" />Ajouter une sous-catégorie</button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Tag, l: "Sous-catégories", v: String(sous.length), aide: `réparties dans ${new Set(sous.map((s) => s.id_category)).size} catégorie(s)` },
          { Icone: Package, l: "Avec produits", v: String(sous.length - vides), aide: `${produits.filter((p) => sous.some((s) => Number(s.id) === Number(p.id_souscategory))).length} produit(s) classé(s)` },
          { Icone: Boxes, l: "Avec du stock", v: String(avecStock), aide: avecStock ? argent(fiches.reduce((n, f) => n + f.valeur, 0)) : "aucun stock en coopérative" },
          { Icone: CircleDashed, l: "Sans produit", v: String(vides), aide: vides ? "à compléter ou à supprimer" : "toutes sont utilisées", alerte: vides > 0 },
        ].map(({ Icone, l, v, aide, alerte }) => (
          <div key={l} className={`rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className={`h-3.5 w-3.5 ${alerte ? "text-amber-600" : "text-emerald-700"}`} />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]" title={v}>{v}</p>
            <p className="truncate text-[11.5px] text-slate-500" title={aide}>{aide}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(FILTRES) as Filtre[]).map((k) => (
          <button key={k} onClick={() => setFiltre(k)}
            className={`rounded-full px-3 py-1 text-[12.5px] ring-1 ${filtre === k ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
            {FILTRES[k].l} <span className={filtre === k ? "text-emerald-100" : "text-slate-400"}>{fiches.filter((f) => (!categ || Number(f.s.id_category) === categ) && FILTRES[k].g(f)).length}</span>
          </button>
        ))}
        <div className="ml-auto flex w-full flex-wrap gap-2 sm:w-auto">
          <Select allowClear showSearch optionFilterProp="label" placeholder="Toutes les catégories" value={categ} onChange={setCateg}
            className="min-w-[210px] flex-1 sm:flex-none" options={categories.map((c) => ({ value: Number(c.id), label: c.category }))} aria-label="Catégorie" />
          <Input allowClear prefix={<Search className="h-3.5 w-3.5 text-slate-400" />} placeholder="Sous-catégorie, produit…" value={recherche}
            onChange={(e) => setRecherche(e.target.value)} className="flex-1 sm:!w-56 sm:flex-none" aria-label="Rechercher une sous-catégorie" />
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spin /></div>
      ) : !sous.length ? (
        <div className="rounded-2xl border border-dashed border-slate-200 py-14 text-center">
          <Tag className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-[14px] font-semibold text-slate-700">Aucune sous-catégorie</p>
          <p className="text-[12.5px] text-slate-500">Ajoutez-en pour classer plus finement les produits de chaque catégorie.</p>
        </div>
      ) : !groupes.length ? (
        <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-[13px] text-slate-400">Aucune sous-catégorie ne correspond aux filtres.</div>
      ) : (
        <div className="space-y-6">
          {groupes.map(({ c, fs }) => (
            <section key={c.id}>
              <div className="mb-2 flex items-center gap-2">
                <FolderTree className="h-4 w-4 text-emerald-700" />
                <h3 className="text-[15px] font-bold text-slate-900">{c.category}</h3>
                <span className="text-[12px] text-slate-500">· {fs.length} sous-catégorie(s) · {fs.reduce((n, f) => n + f.ps.length, 0)} produit(s)</span>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {fs.map((f) => (
                  <article key={f.s.id} className={`flex min-w-0 flex-col rounded-2xl border bg-white p-4 ${f.ps.length ? "border-slate-200/80" : "border-dashed border-slate-300"}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[14.5px] font-bold text-slate-900">{f.s.souscategory}</p>
                        <p className="line-clamp-2 text-[12px] text-slate-500" title={f.s.description}>{f.s.description || "Pas de description"}</p>
                      </div>
                      {isSuperAdmin && (
                        <div className="flex shrink-0 gap-0.5">
                          <Tooltip title="Modifier"><button onClick={() => ouvrir(f.s)} aria-label={`Modifier ${f.s.souscategory}`} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><Pencil className="h-4 w-4" /></button></Tooltip>
                          <Popconfirm title="Supprimer cette sous-catégorie ?" okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true }} onConfirm={() => effacer(f.s.id)}
                            description={f.ps.length ? `${f.ps.length} produit(s) y sont rattachés.` : "Aucun produit n'y est rattaché."}>
                            <Tooltip title="Supprimer"><button aria-label={`Supprimer ${f.s.souscategory}`} className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button></Tooltip>
                          </Popconfirm>
                        </div>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
                      <span className="text-slate-500"><b className="text-slate-900">{f.ps.length}</b> produit(s){f.ps.length ? ` · ${f.enLigne} en ligne` : ""}</span>
                      <span className="text-slate-500">{f.qte > 0 ? <><b className="text-slate-900">{nombre(f.qte)} {f.unite}</b> en stock · {argent(f.valeur)}</> : "pas de stock"}</span>
                    </div>
                    {f.ps.length > 0 ? (
                      <ul className="mt-2.5 space-y-1 border-t border-slate-100 pt-2.5">
                        {f.ps.map((p) => {
                          const st = stockParProduit.get(p.id);
                          return (
                            <li key={p.id} className="grid grid-cols-[minmax(0,1fr),auto] items-center gap-2 text-[12.5px]">
                              <span className="flex min-w-0 items-center gap-1.5"><span className={`h-1.5 w-1.5 shrink-0 rounded-full ${enVente(p) ? "bg-emerald-500" : "bg-amber-400"}`} /><span className="truncate text-slate-700">{p.produit}</span></span>
                              <span className={st?.qte ? "font-bold text-slate-900" : "text-slate-400"}>{st?.qte ? `${nombre(st.qte)} ${st.unite}` : "—"}</span>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="mt-2.5 border-t border-slate-100 pt-2.5 text-[12px] text-amber-700">Aucun produit : à compléter dans Produits, ou à supprimer.</p>
                    )}
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <Modal open={edition !== null} onCancel={() => setEdition(null)} onOk={enregistrer} confirmLoading={ajoutEnCours || modifEnCours}
        okText={edition === "nouvelle" ? "Créer la sous-catégorie" : "Enregistrer"} cancelText="Annuler" destroyOnClose
        title={edition === "nouvelle" ? "Nouvelle sous-catégorie" : `Modifier « ${edition?.souscategory ?? ""} »`}>
        <Form form={form} layout="vertical" requiredMark={false} className="pt-2">
          <Form.Item name="id_categorie" label="Catégorie" rules={[{ required: true, message: "Choisissez la catégorie." }]}>
            <Select showSearch optionFilterProp="label" placeholder="Choisir la catégorie" options={categories.map((c) => ({ value: Number(c.id), label: c.category }))} />
          </Form.Item>
          <Form.Item name="souscategory" label="Nom de la sous-catégorie" rules={[{ required: true, whitespace: true, message: "Le nom est obligatoire." }]}>
            <Input placeholder="Ex. Maïs" maxLength={120} />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input.TextArea rows={3} placeholder="Ex. Maïs grain blanc, maïs grain jaune" maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default HomeSousCategorie;
