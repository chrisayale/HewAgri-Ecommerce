"use client";

/**
 * Marché : produits mis en ligne par les coopératives, présentés à partir des
 * données réelles (GET /api/marketplace). Trois lectures : par catégorie, par
 * coopérative ou en liste ; compteurs, fourchettes de prix et disponibilités
 * sont calculés sur les produits affichés, jamais saisis à la main.
 */
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AdjustmentsHorizontalIcon, BuildingStorefrontIcon, CheckIcon, MagnifyingGlassIcon, ShoppingBagIcon,
  TagIcon, XMarkIcon, ArrowRightIcon, CubeIcon, ScaleIcon,
} from "@heroicons/react/24/outline";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { fetchProducts } from "@/lib/redux/slices/productsSlice";
import { addCategoryId, addCooperativeId, clearFilters, removeCategoryId, removeCooperativeId, setCategoryIds, setSearch } from "@/lib/redux/slices/filterSlice";
import { addItemToCart } from "@/lib/redux/slices/cartSlice";
import { useToast } from "@/context";
import { formatMoney, resolveImageUrl } from "@/utils";
import CustomImage from "@/components/shared/CustomImage";
import LoadingProduct from "@/components/LoadingProduct";
import { ErrorComponent } from "@/components/shared";
import { AucunProduitEnLigne } from "@/components/Home/ChiffresMarche";
import { BadgeEmballage, kgTexte, quantiteTexte, useEmballages } from "@/components/Produit/Emballage";

type Vue = "categorie" | "cooperative" | "liste";
type Tri = "pertinence" | "prix_asc" | "prix_desc" | "stock" | "recent";

interface ProduitMarche {
  id: number;
  /** Clé du produit catalogue : une même référence vendue par plusieurs coopératives. */
  produitCle: string;
  nom: string;
  image: string;
  categorieId: number | null;
  categorie: string;
  coopId: number;
  coop: string;
  sigle: string | null;
  prix: number;
  unite: string;
  disponible: number;
  kgParUnite: number | null;
  critique: number | null;
  minCommande: number | null;
  idEmballage: number | null;
  date: number;
}

const nombre = (v: number, d = 0) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: d }).format(v).replace(/[  ]/g, " ");
const tonnage = (kg: number) => (kg >= 1000 ? `${nombre(kg / 1000, kg >= 10000 ? 0 : 1)} t` : `${nombre(kg)} kg`);

/** Lit une ligne de l'API marketplace en objet d'affichage. */
function lire(r: any): ProduitMarche {
  const p = r.__tbl_ecom_produit || {};
  const u = r.__tbl_ecom_unitesmesure || {};
  const c = r.__tbl_ecom_cooperative || {};
  const cat = r.__tbl_ecom_category || {};
  const kg = Number(p.equivalence_kg) || Number(u.equival_kgs) || null;
  return {
    id: r.id,
    produitCle: String(p.id ?? r.TblEcomProduitId ?? (p.produit || "").trim().toLowerCase()) + "|" + (u.unity || ""),
    nom: p.produit || "Produit",
    image: resolveImageUrl(p.image),
    categorieId: r.TblEcomCategoryId ?? cat.id ?? p.id_category ?? null,
    categorie: cat.category || "Autres produits",
    coopId: r.TblEcomCooperativeId ?? c.id,
    coop: c.cooperative || "Coopérative",
    sigle: c.sigle || null,
    prix: Number(r.prix_ecommerce ?? r.prix_plus_commission) || 0,
    // Vente en gros par emballage (« Sac bande rouge ») : l'unité est l'emballage.
    unite: (p.id_emballage && p.unite_mesure) || u.unity || p.unite_mesure || "unité",
    idEmballage: p.id_emballage ? Number(p.id_emballage) : null,
    disponible: Number(r.qte_en_ligne ?? r.qte) || 0,
    kgParUnite: kg,
    critique: r.qte_critique != null ? Number(r.qte_critique) : null,
    minCommande: p.qte_min_commande != null ? Number(p.qte_min_commande) : null,
    date: new Date(r.updatedAt || r.createdAt || 0).getTime(),
  };
}

const initiales = (t: string) => t.split(/\s+/).filter((m) => m.length > 2 || /^[A-Z]/.test(m)).slice(0, 2).map((m) => m[0]).join("").toUpperCase() || "C";

// ---------- Carte produit ----------
function CarteProduit({ p }: { p: ProduitMarche }) {
  const dispatch = useAppDispatch();
  const notify = useToast();
  const { currency, rate } = useAppSelector((s) => s.currency);
  const limite = p.critique != null && p.disponible <= p.critique;
  const emb = useEmballages().get(p.idEmballage ?? -1);
  const ajouter = () => {
    dispatch(addItemToCart({ id: String(p.id), name: p.nom, price: p.prix, quantity: Math.max(1, p.minCommande || 1), image: p.image, qte_min_commande: p.minCommande ?? undefined, unite: p.unite, kg_par_unite: p.kgParUnite, couleur_emballage: emb?.couleur ?? null, type_emballage: emb?.type ?? null, id_emballage: p.idEmballage } as any));
    notify(`${p.nom} ajouté au panier`, "success");
  };
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-black/5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md hover:ring-primary-green/40">
      <Link href={`/produits/${p.id}`} className="relative block aspect-[4/3] overflow-hidden bg-slate-100">
        <CustomImage src={p.image} alt={p.nom} width={600} height={450} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
        <span className="absolute left-2.5 top-2.5 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-slate-700 backdrop-blur">{p.categorie}</span>
        {limite ? <span className="absolute right-2.5 top-2.5 rounded-full bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-white">Stock limité</span> : null}
      </Link>
      <div className="flex flex-1 flex-col p-3.5">
        <h3 className="line-clamp-2 text-[14.5px] font-semibold leading-snug text-slate-900">
          <Link href={`/produits/${p.id}`} className="hover:text-primary-green">{p.nom}</Link>
        </h3>
        <Link href={`/cooperatives/${p.coopId}`} className="mt-1 inline-flex items-center gap-1 text-[12px] text-slate-500 hover:text-primary-green notranslate">
          <BuildingStorefrontIcon className="h-3.5 w-3.5" />{p.sigle || p.coop}
        </Link>
        <p className="mt-3 text-[18px] font-bold text-primary-green notranslate">
          {formatMoney(p.prix, currency, rate)}<span className="ml-1 text-[12px] font-medium text-slate-500">/ {p.unite.charAt(0).toLowerCase() + p.unite.slice(1)}</span>
        </p>
        {emb ? <BadgeEmballage nom={emb.nom} couleur={emb.couleur} type={emb.type} kg={p.kgParUnite} className="mt-1 self-start" /> : null}
        <dl className="mt-2 grid grid-cols-2 gap-2 text-[11.5px]">
          <div className="rounded-lg bg-slate-50 px-2 py-1.5"><dt className="text-slate-500">Disponible</dt><dd className="font-semibold text-slate-800">{quantiteTexte(p.disponible, p.unite)}{p.idEmballage && p.kgParUnite ? <span className="block text-[10.5px] font-normal text-slate-500">{kgTexte(p.disponible * p.kgParUnite)}</span> : null}</dd></div>
          <div className="rounded-lg bg-slate-50 px-2 py-1.5"><dt className="text-slate-500">Commande min.</dt><dd className="font-semibold text-slate-800">{p.minCommande ? quantiteTexte(p.minCommande, p.unite) : "—"}</dd></div>
        </dl>
        <button type="button" onClick={ajouter} disabled={p.disponible <= 0}
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary-green px-3 py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300">
          <ShoppingBagIcon className="h-[18px] w-[18px]" />{p.disponible > 0 ? "Ajouter au panier" : "Épuisé"}
        </button>
      </div>
    </article>
  );
}

/** Un produit et toutes ses offres (une par coopérative), triées du moins cher au plus cher. */
interface ProduitGroupe { cle: string; offres: ProduitMarche[] }

function regrouper(l: ProduitMarche[]): ProduitGroupe[] {
  const m = new Map<string, ProduitMarche[]>();
  for (const p of l) m.set(p.produitCle, [...(m.get(p.produitCle) || []), p]);
  return Array.from(m.entries()).map(([cle, offres]) => ({ cle, offres: [...offres].sort((a, b) => a.prix - b.prix) }));
}

function CarteOffres({ g }: { g: ProduitGroupe }) {
  const [ouvert, setOuvert] = useState(false);
  const emballages = useEmballages();
  const dispatch = useAppDispatch();
  const notify = useToast();
  const { currency, rate } = useAppSelector((s) => s.currency);
  if (g.offres.length === 1) return <CarteProduit p={g.offres[0]} />;
  const best = g.offres[0];
  const max = g.offres[g.offres.length - 1].prix;
  const total = g.offres.reduce((t, o) => t + o.disponible, 0);
  const ajouter = (o: ProduitMarche) => {
    const e = emballages.get(o.idEmballage ?? -1);
    dispatch(addItemToCart({ id: String(o.id), name: o.nom, price: o.prix, quantity: Math.max(1, o.minCommande || 1), image: o.image, qte_min_commande: o.minCommande ?? undefined, unite: o.unite, kg_par_unite: o.kgParUnite, couleur_emballage: e?.couleur ?? null, type_emballage: e?.type ?? null, id_emballage: o.idEmballage } as any));
    notify(`${o.nom} (${o.sigle || o.coop}) ajouté au panier`, "success");
  };
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-black/5 shadow-sm transition hover:shadow-md hover:ring-primary-green/40">
      <Link href={`/produits/${best.id}`} className="relative block aspect-[4/3] overflow-hidden bg-slate-100">
        <CustomImage src={best.image} alt={best.nom} width={600} height={450} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
        <span className="absolute left-2.5 top-2.5 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-slate-700 backdrop-blur">{best.categorie}</span>
        <span className="absolute right-2.5 top-2.5 rounded-full bg-primary-green px-2.5 py-1 text-[11px] font-semibold text-white">{g.offres.length} offres</span>
      </Link>
      <div className="flex flex-1 flex-col p-3.5">
        <h3 className="line-clamp-2 text-[14.5px] font-semibold leading-snug text-slate-900"><Link href={`/produits/${best.id}`} className="hover:text-primary-green">{best.nom}</Link></h3>
        <p className="mt-1 text-[12px] text-slate-500">Proposé par {g.offres.length} coopératives</p>
        <p className="mt-3 text-[12px] text-slate-500">Meilleur prix</p>
        <p className="text-[18px] font-bold leading-tight text-primary-green notranslate">
          {formatMoney(best.prix, currency, rate)}<span className="ml-1 text-[12px] font-medium text-slate-500">/ {best.unite.charAt(0).toLowerCase() + best.unite.slice(1)}</span>
        </p>
        <p className="text-[11.5px] text-slate-500 notranslate">{max > best.prix ? `jusqu’à ${formatMoney(max, currency, rate)} · ` : ""}chez {best.sigle || best.coop}</p>
        <dl className="mt-2 grid grid-cols-2 gap-2 text-[11.5px]">
          <div className="rounded-lg bg-slate-50 px-2 py-1.5"><dt className="text-slate-500">Disponible (total)</dt><dd className="font-semibold text-slate-800">{quantiteTexte(total, best.unite)}</dd></div>
          <div className="rounded-lg bg-slate-50 px-2 py-1.5"><dt className="text-slate-500">Commande min.</dt><dd className="font-semibold text-slate-800">{best.minCommande ? quantiteTexte(best.minCommande, best.unite) : "—"}</dd></div>
        </dl>
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => ajouter(best)} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary-green px-3 py-2.5 text-[13px] font-semibold text-white hover:bg-emerald-800">
            <ShoppingBagIcon className="h-[18px] w-[18px]" />Ajouter
          </button>
          <button type="button" onClick={() => setOuvert((v) => !v)} aria-expanded={ouvert} className="rounded-xl px-3 py-2.5 text-[13px] font-semibold text-primary-green ring-1 ring-inset ring-primary-green/40 hover:bg-emerald-50">
            {ouvert ? "Masquer" : `Comparer (${g.offres.length})`}
          </button>
        </div>
        {ouvert ? (
          <ul className="mt-3 divide-y divide-slate-100 rounded-xl ring-1 ring-inset ring-slate-200">
            {g.offres.map((o, i) => (
              <li key={o.id} className="flex items-center gap-2 px-2.5 py-2 text-[12px]">
                <div className="min-w-0 flex-1">
                  <Link href={`/produits/${o.id}`} className="block truncate font-semibold text-slate-800 hover:text-primary-green notranslate">{o.sigle || o.coop}</Link>
                  <span className="text-slate-500">{nombre(o.disponible)} {o.unite}{i === 0 ? <span className="ml-1 font-semibold text-emerald-700">· meilleur prix</span> : null}</span>
                </div>
                <span className="shrink-0 font-semibold text-slate-900 notranslate">{formatMoney(o.prix, currency, rate)}</span>
                <button type="button" onClick={() => ajouter(o)} aria-label={`Ajouter l’offre de ${o.coop}`} className="shrink-0 rounded-lg p-1.5 text-primary-green ring-1 ring-inset ring-primary-green/30 hover:bg-emerald-50"><ShoppingBagIcon className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </article>
  );
}

const GrilleGroupes = ({ groupes }: { groupes: ProduitGroupe[] }) => (
  <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
    {groupes.map((g) => <CarteOffres key={g.cle} g={g} />)}
  </div>
);

const Grille = ({ produits }: { produits: ProduitMarche[] }) => (
  <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
    {produits.map((p) => <CarteProduit key={p.id} p={p} />)}
  </div>
);

function fourchette(produits: ProduitMarche[], currency: string, rate: any) {
  const prix = produits.map((p) => p.prix).filter((v) => v > 0);
  if (!prix.length) return null;
  const min = Math.min(...prix), max = Math.max(...prix);
  return min === max ? formatMoney(min, currency, rate) : `${formatMoney(min, currency, rate)} – ${formatMoney(max, currency, rate)}`;
}

/** Groupe (catégorie ou coopérative) : en-tête chiffré puis ses produits, repliable au-delà de 8. */
function Groupe({ titre, sousTitre, entete, produits, ancre, lien, regroupe }: { titre: string; sousTitre: string; entete?: React.ReactNode; produits: ProduitMarche[]; ancre: string; lien?: { href: string; label: string }; regroupe?: boolean }) {
  const [tout, setTout] = useState(false);
  const groupes = regroupe ? regrouper(produits) : null;
  const nb = groupes ? groupes.length : produits.length;
  return (
    <section id={ancre} className="scroll-mt-28 rounded-3xl bg-white/60 p-4 ring-1 ring-black/5 md:p-5">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-3">
          {entete}
          <div>
            <h2 className="text-[18px] font-bold text-slate-900 notranslate">{titre}</h2>
            <p className="text-[12.5px] text-slate-500">{sousTitre}</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
        {lien ? <Link href={lien.href} className="text-[13px] font-semibold text-slate-600 hover:text-primary-green">{lien.label}</Link> : null}
        {nb > 8 ? (
          <button type="button" onClick={() => setTout((v) => !v)} className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary-green hover:underline">
            {tout ? "Réduire" : `Voir les ${nb} produits`}<ArrowRightIcon className={`h-4 w-4 transition ${tout ? "-rotate-90" : ""}`} />
          </button>
        ) : null}
        </div>
      </header>
      {groupes ? <GrilleGroupes groupes={tout ? groupes : groupes.slice(0, 8)} /> : <Grille produits={tout ? produits : produits.slice(0, 8)} />}
    </section>
  );
}

export default function Marche() {
  const dispatch = useAppDispatch();
  const { products, loading, error } = useAppSelector((s) => s.products);
  const filtre = useAppSelector((s) => s.filter);
  const { currency, rate } = useAppSelector((s) => s.currency);
  const [vue, setVue] = useState<Vue>("categorie");
  const [tri, setTri] = useState<Tri>("pertinence");
  const [limiteListe, setLimiteListe] = useState(24);
  const [filtresMobile, setFiltresMobile] = useState(false);

  useEffect(() => { dispatch(fetchProducts()); }, [dispatch]);

  const tous = useMemo<ProduitMarche[]>(() => ((products as any)?.data?.rows || []).map(lire), [products]);

  // Filtres (recherche, catégories, coopératives) puis tri.
  const visibles = useMemo(() => {
    const q = (filtre.search || "").trim().toLowerCase();
    const l = tous.filter((p) =>
      (!q || [p.nom, p.categorie, p.coop, p.sigle || ""].some((t) => t.toLowerCase().includes(q))) &&
      (!filtre.categoryIds.length || (p.categorieId != null && filtre.categoryIds.includes(p.categorieId))) &&
      (!filtre.cooperativeIds.length || filtre.cooperativeIds.includes(p.coopId)),
    );
    const cmp: Record<Tri, (a: ProduitMarche, b: ProduitMarche) => number> = {
      pertinence: (a, b) => b.disponible * (b.kgParUnite || 1) - a.disponible * (a.kgParUnite || 1),
      prix_asc: (a, b) => a.prix - b.prix,
      prix_desc: (a, b) => b.prix - a.prix,
      stock: (a, b) => b.disponible - a.disponible,
      recent: (a, b) => b.date - a.date,
    };
    return [...l].sort(cmp[tri]);
  }, [tous, filtre.search, filtre.categoryIds, filtre.cooperativeIds, tri]);

  // Compteurs des filtres : calculés sur tout le catalogue en ligne.
  const categories = useMemo(() => {
    const m = new Map<string, { id: number | null; nom: string; n: number }>();
    for (const p of tous) { const k = String(p.categorieId); const e = m.get(k) || { id: p.categorieId, nom: p.categorie, n: 0 }; e.n++; m.set(k, e); }
    return Array.from(m.values()).sort((a, b) => b.n - a.n);
  }, [tous]);
  const cooperatives = useMemo(() => {
    const m = new Map<number, { id: number; nom: string; sigle: string | null; n: number }>();
    for (const p of tous) { const e = m.get(p.coopId) || { id: p.coopId, nom: p.coop, sigle: p.sigle, n: 0 }; e.n++; m.set(p.coopId, e); }
    return Array.from(m.values()).sort((a, b) => b.n - a.n);
  }, [tous]);

  const kpi = useMemo(() => {
    const kg = visibles.reduce((t, p) => t + (p.kgParUnite ? p.disponible * p.kgParUnite : 0), 0);
    const prix = visibles.map((p) => p.prix).filter((v) => v > 0);
    return {
      produits: new Set(visibles.map((p) => p.produitCle)).size,
      offres: visibles.length,
      coops: new Set(visibles.map((p) => p.coopId)).size,
      categories: new Set(visibles.map((p) => p.categorieId)).size,
      kg,
      prixMin: prix.length ? Math.min(...prix) : null,
    };
  }, [visibles]);

  const parCategorie = useMemo(() => {
    const m = new Map<string, ProduitMarche[]>();
    for (const p of visibles) { const k = p.categorie; m.set(k, [...(m.get(k) || []), p]); }
    return Array.from(m.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [visibles]);
  // Liste : un produit par carte, dans l'ordre du tri choisi (première offre rencontrée).
  const groupesListe = useMemo(() => {
    const ordre: string[] = []; const m = new Map<string, ProduitMarche[]>();
    for (const p of visibles) { if (!m.has(p.produitCle)) { ordre.push(p.produitCle); m.set(p.produitCle, []); } m.get(p.produitCle)!.push(p); }
    return ordre.map((cle) => ({ cle, offres: [...m.get(cle)!].sort((a, b) => a.prix - b.prix) }));
  }, [visibles]);
  const parCoop = useMemo(() => {
    const m = new Map<number, ProduitMarche[]>();
    for (const p of visibles) m.set(p.coopId, [...(m.get(p.coopId) || []), p]);
    return Array.from(m.values()).sort((a, b) => b.length - a.length);
  }, [visibles]);

  const actifs = filtre.categoryIds.length + filtre.cooperativeIds.length + (filtre.search ? 1 : 0);
  const basculerCat = (id: number | null) => { if (id == null) return; dispatch(filtre.categoryIds.includes(id) ? removeCategoryId(id) : addCategoryId(id)); };
  const basculerCoop = (id: number) => dispatch(filtre.cooperativeIds.includes(id) ? removeCooperativeId(id) : addCooperativeId(id));

  if (loading) {
    return (
      <div className="section-container p-5 md:p-10 lg:px-20">
        <div className="mb-6 h-40 animate-pulse rounded-3xl bg-slate-100" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{[1, 2, 3, 4, 5, 6, 7, 8].map((i) => <LoadingProduct key={i} />)}</div>
      </div>
    );
  }
  if (error) return <div className="section-container p-10"><ErrorComponent error={error} /></div>;
  if (!tous.length) return <div className="section-container p-5 md:p-10 lg:px-20"><AucunProduitEnLigne filtre={false} onEffacer={() => dispatch(clearFilters())} /></div>;

  const panneauFiltres = (
    <div className="space-y-6">
      <div>
        <h3 className="mb-2 flex items-center gap-2 text-[12px] font-bold uppercase tracking-wide text-slate-500"><TagIcon className="h-4 w-4" />Catégories</h3>
        <ul className="space-y-0.5">
          {categories.map((c) => {
            const on = c.id != null && filtre.categoryIds.includes(c.id);
            return (
              <li key={String(c.id)}>
                <button type="button" onClick={() => basculerCat(c.id)} className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13.5px] transition ${on ? "bg-primary-green/10 font-semibold text-primary-green" : "text-slate-700 hover:bg-slate-100"}`}>
                  <span className="flex items-center gap-2"><span className={`flex h-4 w-4 items-center justify-center rounded border ${on ? "border-primary-green bg-primary-green text-white" : "border-slate-300"}`}>{on ? <CheckIcon className="h-3 w-3" /> : null}</span>{c.nom}</span>
                  <span className="rounded-full bg-slate-100 px-2 text-[11.5px] text-slate-600">{c.n}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div>
        <h3 className="mb-2 flex items-center gap-2 text-[12px] font-bold uppercase tracking-wide text-slate-500"><BuildingStorefrontIcon className="h-4 w-4" />Coopératives</h3>
        <ul className="max-h-[360px] space-y-0.5 overflow-y-auto pr-1">
          {cooperatives.map((c) => {
            const on = filtre.cooperativeIds.includes(c.id);
            return (
              <li key={c.id}>
                <button type="button" onClick={() => basculerCoop(c.id)} className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13.5px] transition ${on ? "bg-primary-green/10 font-semibold text-primary-green" : "text-slate-700 hover:bg-slate-100"}`}>
                  <span className="flex min-w-0 items-center gap-2"><span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? "border-primary-green bg-primary-green text-white" : "border-slate-300"}`}>{on ? <CheckIcon className="h-3 w-3" /> : null}</span><span className="truncate notranslate">{c.nom}</span></span>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 text-[11.5px] text-slate-600">{c.n}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {actifs ? (
        <button type="button" onClick={() => dispatch(clearFilters())} className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-[13px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-50">
          <XMarkIcon className="h-4 w-4" />Effacer les filtres ({actifs})
        </button>
      ) : null}
    </div>
  );

  const vues: [Vue, string][] = [["categorie", "Par catégorie"], ["cooperative", "Par coopérative"], ["liste", "Tous les produits"]];

  return (
    <div className="bg-slate-50">
      {/* En-tête chiffré */}
      <div className="section-container px-5 pt-8 md:px-10 lg:px-20">
        <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-primary-green to-emerald-900 p-6 text-white md:p-8">
          <p className="text-[12.5px] font-semibold uppercase tracking-wide text-emerald-200">Marché HewAgri</p>
          <h1 className="mt-1 text-[26px] font-bold md:text-[30px]">Produits frais des coopératives</h1>
          <p className="mt-1 max-w-2xl text-[14px] text-white/80">Achetez directement auprès des coopératives agricoles : prix affichés frais de transfert inclus, quantités réellement disponibles.</p>
          <dl className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-5">
            {[
              [CubeIcon, "Produits", nombre(kpi.produits)],
              [TagIcon, "Offres en ligne", nombre(kpi.offres)],
              [BuildingStorefrontIcon, "Coopératives", nombre(kpi.coops)],
              [ScaleIcon, "Volume disponible", kpi.kg ? tonnage(kpi.kg) : "—"],
              [ShoppingBagIcon, "À partir de", kpi.prixMin != null ? formatMoney(kpi.prixMin, currency, rate) : "—"],
            ].map(([Icone, l, v]: any) => (
              <div key={l} className="rounded-2xl bg-white/10 p-3 ring-1 ring-white/15">
                <dt className="flex items-center gap-1.5 text-[11.5px] text-emerald-100"><Icone className="h-4 w-4" />{l}</dt>
                <dd className="mt-1 text-[19px] font-bold notranslate">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* Barre d'outils */}
      <div className="sticky top-0 z-20 mt-5 border-y border-black/5 bg-white/90 backdrop-blur">
        <div className="section-container flex flex-wrap items-center gap-3 px-5 py-3 md:px-10 lg:px-20">
          <label className="relative min-w-[220px] flex-1">
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={filtre.search} onChange={(e) => dispatch(setSearch(e.target.value))} placeholder="Rechercher un produit, une catégorie, une coopérative…"
              className="w-full rounded-xl border-0 bg-slate-100 py-2.5 pl-9 pr-3 text-[14px] focus:bg-white focus:ring-2 focus:ring-primary-green" />
          </label>
          <div role="tablist" aria-label="Présentation" className="flex rounded-xl bg-slate-100 p-1">
            {vues.map(([v, l]) => (
              <button key={v} role="tab" aria-selected={vue === v} type="button" onClick={() => setVue(v)}
                className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold transition ${vue === v ? "bg-white text-primary-green shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>{l}</button>
            ))}
          </div>
          <select value={tri} onChange={(e) => setTri(e.target.value as Tri)} aria-label="Trier" className="rounded-xl border-0 bg-slate-100 py-2.5 pl-3 pr-8 text-[13.5px] focus:ring-2 focus:ring-primary-green">
            <option value="pertinence">Plus gros volumes</option>
            <option value="prix_asc">Prix croissant</option>
            <option value="prix_desc">Prix décroissant</option>
            <option value="stock">Quantité disponible</option>
            <option value="recent">Nouveautés</option>
          </select>
          <button type="button" onClick={() => setFiltresMobile(true)} className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2.5 text-[13.5px] font-semibold lg:hidden">
            <AdjustmentsHorizontalIcon className="h-4 w-4" />Filtres{actifs ? ` (${actifs})` : ""}
          </button>
        </div>
        {/* Catégories en raccourci */}
        <div className="section-container flex gap-2 overflow-x-auto px-5 pb-3 md:px-10 lg:px-20">
          <button type="button" onClick={() => dispatch(setCategoryIds([]))} className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold ring-1 ring-inset ${!filtre.categoryIds.length ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-200"}`}>Tout ({tous.length})</button>
          {categories.map((c) => {
            const on = c.id != null && filtre.categoryIds.includes(c.id);
            return <button key={String(c.id)} type="button" onClick={() => basculerCat(c.id)} className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold ring-1 ring-inset ${on ? "bg-primary-green text-white ring-primary-green" : "bg-white text-slate-700 ring-slate-200 hover:ring-primary-green"}`}>{c.nom} <span className="opacity-70">{c.n}</span></button>;
          })}
        </div>
      </div>

      <div className="section-container grid gap-6 px-5 py-6 md:px-10 lg:grid-cols-[260px_1fr] lg:px-20">
        <aside className="hidden lg:block"><div className="sticky top-36 rounded-2xl bg-white p-4 ring-1 ring-black/5">{panneauFiltres}</div></aside>

        <div className="min-w-0 space-y-5">
          <p className="text-[13px] text-slate-500">
            <b className="text-slate-800">{nombre(kpi.produits)}</b> produit(s) · <b className="text-slate-800">{nombre(visibles.length)}</b> offre(s) de <b className="text-slate-800">{kpi.coops}</b> coopérative(s){actifs ? " correspondant aux filtres" : ""}.
          </p>

          {!visibles.length ? (
            <AucunProduitEnLigne filtre={true} onEffacer={() => dispatch(clearFilters())} />
          ) : vue === "categorie" ? (
            parCategorie.map(([nom, l]) => (
              <Groupe key={nom} ancre={`cat-${nom}`} titre={nom} produits={l} regroupe
                entete={<span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-primary-green"><TagIcon className="h-5 w-5" /></span>}
                sousTitre={`${new Set(l.map((p) => p.produitCle)).size} produit(s) · ${l.length} offre(s) · ${new Set(l.map((p) => p.coopId)).size} coopérative(s) · ${fourchette(l, currency, rate) || "prix sur demande"}`} />
            ))
          ) : vue === "cooperative" ? (
            parCoop.map((l) => {
              const c = l[0];
              const cats = Array.from(new Set(l.map((p) => p.categorie)));
              return (
                <Groupe key={c.coopId} ancre={`coop-${c.coopId}`} titre={c.coop} produits={l} lien={{ href: `/cooperatives/${c.coopId}`, label: "Voir la coopérative" }}
                  entete={<span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-green text-[14px] font-bold text-white notranslate">{initiales(c.sigle || c.coop)}</span>}
                  sousTitre={`${l.length} produit(s) · ${cats.slice(0, 3).join(", ")}${cats.length > 3 ? ` + ${cats.length - 3}` : ""}`} />
              );
            })
          ) : (
            <>
              <GrilleGroupes groupes={groupesListe.slice(0, limiteListe)} />
              {groupesListe.length > limiteListe ? (
                <div className="text-center">
                  <button type="button" onClick={() => setLimiteListe((n) => n + 24)} className="rounded-xl bg-white px-5 py-2.5 text-[13.5px] font-semibold text-primary-green ring-1 ring-inset ring-primary-green/40 hover:bg-emerald-50">
                    Afficher plus ({groupesListe.length - limiteListe} restants)
                  </button>
                </div>
              ) : null}
            </>
          )}

        </div>
      </div>

      {/* Filtres sur mobile */}
      {filtresMobile ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-label="Filtres">
          <button type="button" aria-label="Fermer" className="absolute inset-0 bg-black/40" onClick={() => setFiltresMobile(false)} />
          <div className="absolute inset-y-0 right-0 w-[86%] max-w-sm overflow-y-auto bg-white p-5">
            <div className="mb-4 flex items-center justify-between"><p className="text-[16px] font-bold">Filtres</p><button type="button" onClick={() => setFiltresMobile(false)} aria-label="Fermer"><XMarkIcon className="h-6 w-6" /></button></div>
            {panneauFiltres}
            <button type="button" onClick={() => setFiltresMobile(false)} className="mt-6 w-full rounded-xl bg-primary-green py-3 text-[14px] font-semibold text-white">Voir {visibles.length} produit(s)</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
