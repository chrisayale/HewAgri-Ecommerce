"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BuildingStorefrontIcon, MagnifyingGlassIcon, ShoppingCartIcon } from "@heroicons/react/24/outline";
import CarteProduit from "@/components/Semences/CarteProduit";
import { chargerCatalogue, chargerReferences, PageCatalogue, References, usePanierSemences } from "@/lib/semences";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { fetchProvinces } from "@/lib/redux/slices/provincesSlice";

const saisieCls = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[14px] text-slate-800 outline-none focus:border-primary-green focus:ring-4 focus:ring-emerald-100";

/** Catalogue des semences et des produits phytosanitaires. Les filtres vivent dans l'adresse. */
function Catalogue() {
  const router = useRouter(), chemin = usePathname(), params = useSearchParams(), dispatch = useAppDispatch();
  const provinces: any = useAppSelector((s: any) => s.provinces?.provinces?.data?.rows ?? s.provinces?.provinces?.data ?? []);
  const { lignes } = usePanierSemences();
  const [refs, setRefs] = useState<References | null>(null);
  const [donnees, setDonnees] = useState<PageCatalogue | null>(null);
  const [erreur, setErreur] = useState("");
  const [chargement, setChargement] = useState(true);
  const [essai, setEssai] = useState(0);
  const [saisie, setSaisie] = useState(params.get("q") || "");
  const lu = (k: string) => params.get(k) || "";
  const f = { famille: lu("famille"), categorie: lu("categorie"), province: lu("province"), dispo: lu("dispo"), aire: lu("aire"), altitude: lu("altitude"), q: lu("q"), page: lu("page") };
  const cle = JSON.stringify(f);

  useEffect(() => { document.title = "Semences et produits phytosanitaires | HewAgri"; }, []);
  useEffect(() => { dispatch(fetchProvinces()); chargerReferences().then(setRefs).catch(() => {}); }, [dispatch, essai]);
  useEffect(() => {
    let actif = true;
    setChargement(true); setErreur("");
    chargerCatalogue(JSON.parse(cle)).then((d) => { if (actif) setDonnees(d); }).catch((e) => { if (actif) setErreur(e.message); }).finally(() => { if (actif) setChargement(false); });
    return () => { actif = false; };
  }, [cle, essai]);

  const changer = (v: Partial<typeof f>) => {
    const p = new URLSearchParams();
    Object.entries({ ...f, page: "", ...v }).forEach(([k, x]) => { if (x) p.set(k, String(x)); });
    router.push(`${chemin}${p.size ? `?${p}` : ""}`, { scroll: "page" in v });
  };
  const filtre = Boolean(f.categorie || f.province || f.dispo || f.q || f.famille || f.aire || f.altitude);
  const cats = (refs?.categories || []).filter((c) => (!f.famille || c.famille === f.famille) && ((donnees?.compteurs[c.id] || 0) > 0 || String(c.id) === f.categorie));
  const pastille = (actif: boolean) => `shrink-0 rounded-xl px-3.5 py-2 text-[14px] font-semibold transition ${actif ? "bg-primary-green text-white shadow-sm" : "bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50"}`;

  return (
    <main className="w-full bg-slate-50 pb-16">
      <section className="bg-primary-green">
        <div className="section-container flex flex-wrap items-end justify-between gap-6 px-5 py-10 md:px-10 lg:px-20">
          <div className="max-w-2xl">
            <h1 className="text-[28px] font-bold leading-tight text-white md:text-[36px]">Semences et produits phytosanitaires</h1>
            <p className="mt-2 text-[15.5px] text-emerald-50">Des variétés inscrites au catalogue national de la RDC, avec leur fiche technique, vendues par des semenciers vérifiés par HewAgri.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {lignes.length ? <Link href="/semences/panier" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-[15px] font-semibold text-primary-green shadow-sm hover:bg-emerald-50"><ShoppingCartIcon className="h-5 w-5" />Mon panier ({lignes.length})</Link> : null}
            <Link href="/espace-semencier" className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-[15px] font-semibold text-white ring-1 ring-inset ring-white/60 hover:bg-white/10"><BuildingStorefrontIcon className="h-5 w-5" />Vendre mes produits</Link>
          </div>
        </div>
      </section>

      <div className="section-container px-5 md:px-10 lg:px-20">
        <div className="mt-6 grid gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:grid-cols-2 lg:grid-cols-3">
          <form className="relative" onSubmit={(e) => { e.preventDefault(); changer({ q: saisie.trim() }); }}>
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className={`${saisieCls} pl-9`} type="search" placeholder="Variété, maladie, zone…" aria-label="Rechercher" value={saisie} onChange={(e) => { setSaisie(e.target.value); if (!e.target.value && f.q) changer({ q: "" }); }} />
          </form>
          <select className={saisieCls} aria-label="Famille" value={f.famille} onChange={(e) => changer({ famille: e.target.value, categorie: "", ...(e.target.value === "phyto" ? { aire: "", altitude: "" } : {}) })}>
            <option value="">Semences et phytosanitaires</option>
            {Object.entries(refs?.familles || {}).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          {f.famille !== "phyto" ? (
            <>
              <select className={saisieCls} aria-label="Aire de culture" value={f.aire} onChange={(e) => changer({ aire: e.target.value })}>
                <option value="">Aire de culture : toutes</option>
                {Object.entries(refs?.provinces_culture || {}).map(([k, l]) => <option key={k} value={k}>Se cultive : {l}</option>)}
              </select>
              <select className={saisieCls} aria-label="Altitude de culture" value={f.altitude} onChange={(e) => changer({ altitude: e.target.value })}>
                <option value="">Altitude : toutes</option>
                {Object.entries(refs?.altitudes || {}).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </>
          ) : null}
          <select className={saisieCls} aria-label="Province du vendeur" value={f.province} onChange={(e) => changer({ province: e.target.value })}>
            <option value="">Vendeurs de toutes les provinces</option>
            {(Array.isArray(provinces) ? provinces : []).map((p: any) => <option key={p.id} value={p.id}>{p.province}</option>)}
          </select>
          <label className="flex cursor-pointer items-center gap-2.5 px-1 text-[14px] font-medium text-slate-700">
            <input type="checkbox" checked={f.dispo === "1"} onChange={(e) => changer({ dispo: e.target.checked ? "1" : "" })} className="h-5 w-5 rounded border-slate-300 text-primary-green focus:ring-primary-green" />En stock seulement
          </label>
        </div>

        {f.aire || f.altitude ? <p className="mt-3 text-[14px] text-slate-600">D&apos;après le catalogue national. Les variétés dont l&apos;aire de culture n&apos;y est pas précisée ne sont pas affichées.</p> : null}

        {cats.length ? (
          <div className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1 md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="Catégories">
            <button onClick={() => changer({ categorie: "" })} aria-pressed={!f.categorie} className={pastille(!f.categorie)}>Tout <span className="tabular-nums opacity-70">{donnees?.toutes}</span></button>
            {cats.map((c) => <button key={c.id} onClick={() => changer({ categorie: String(c.id) })} aria-pressed={f.categorie === String(c.id)} className={pastille(f.categorie === String(c.id))}>{c.nom} <span className="tabular-nums opacity-70">{donnees?.compteurs[c.id] || 0}</span></button>)}
          </div>
        ) : null}

        {erreur ? (
          <div className="mt-6 rounded-2xl bg-red-50 p-6 text-red-800 ring-1 ring-red-200" role="alert">
            <p className="font-semibold">{erreur}</p>
            <button onClick={() => setEssai((x) => x + 1)} className="mt-3 rounded-xl bg-white px-4 py-2 text-[14px] font-semibold ring-1 ring-red-200 hover:bg-red-100">Réessayer</button>
          </div>
        ) : !donnees ? (
          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-72 animate-pulse rounded-2xl bg-slate-200/70" />)}</div>
        ) : !donnees.rows.length ? (
          <div className="mt-6 rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-slate-200">
            <p className="text-[17px] font-semibold text-slate-900">{filtre ? "Aucun produit ne correspond à ces filtres" : "Le catalogue ouvre bientôt"}</p>
            <p className="mt-1 text-[14.5px] text-slate-500">{filtre ? "Élargissez la recherche pour voir plus de produits." : "HewAgri choisit les semences et les produits qui seront proposés ici."}</p>
            {filtre ? <button onClick={() => { setSaisie(""); router.push(chemin!); }} className="mt-4 rounded-xl bg-primary-green px-4 py-2.5 text-[14px] font-semibold text-white">Effacer les filtres</button> : null}
          </div>
        ) : (
          <div className={`mt-6 transition-opacity ${chargement ? "opacity-50" : ""}`}>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">{donnees.rows.map((p) => <CarteProduit key={p.id} p={p} />)}</div>
            {donnees.pages > 1 ? (
              <nav className="mt-8 flex items-center justify-center gap-3 text-[14px]" aria-label="Pages">
                <button disabled={donnees.page <= 1} onClick={() => changer({ page: String(donnees.page - 1) })} className="rounded-xl bg-white px-4 py-2 font-semibold ring-1 ring-slate-300 disabled:opacity-40">Précédent</button>
                <span className="tabular-nums text-slate-600">Page {donnees.page} sur {donnees.pages}</span>
                <button disabled={donnees.page >= donnees.pages} onClick={() => changer({ page: String(donnees.page + 1) })} className="rounded-xl bg-white px-4 py-2 font-semibold ring-1 ring-slate-300 disabled:opacity-40">Suivant</button>
              </nav>
            ) : null}
          </div>
        )}
      </div>
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={<main className="min-h-[50vh] bg-slate-50" />}><Catalogue /></Suspense>;
}
