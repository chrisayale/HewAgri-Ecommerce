"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MagnifyingGlassIcon, MegaphoneIcon } from "@heroicons/react/24/outline";
import CarteAnnonce from "@/components/Annonces/CarteAnnonce";
import { chargerAnnonces, chargerReferences, PageAnnonces, References } from "@/lib/annonces";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { fetchProvinces } from "@/lib/redux/slices/provincesSlice";

const select = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[14px] text-slate-800 outline-none focus:border-primary-green focus:ring-4 focus:ring-emerald-100";

/**
 * Annonces publiques : parcelles et matériel agricole, à vendre ou à louer.
 * Les filtres vivent dans l'adresse : la recherche se partage et le retour
 * arrière depuis une annonce la retrouve.
 */
function Annonces() {
  const router = useRouter();
  const chemin = usePathname();
  const params = useSearchParams();
  const dispatch = useAppDispatch();
  const provinces: any[] = useAppSelector((s: any) => s.provinces?.provinces?.data?.rows ?? s.provinces?.provinces?.data ?? []);
  const [refs, setRefs] = useState<References | null>(null);
  const [donnees, setDonnees] = useState<PageAnnonces | null>(null);
  const [erreur, setErreur] = useState("");
  const [chargement, setChargement] = useState(true);
  const [essai, setEssai] = useState(0);
  const [saisie, setSaisie] = useState(params.get("q") || "");

  const f = { operation: params.get("operation") || "", type: params.get("type") || "", province: params.get("province") || "", culture: params.get("culture") || "", categorie: params.get("categorie") || "", tri: params.get("tri") || "", q: params.get("q") || "", page: params.get("page") || "" };
  const cle = JSON.stringify(f);

  useEffect(() => { document.title = "Parcelles et matériel agricole | HewAgri"; }, []);
  useEffect(() => { dispatch(fetchProvinces()); chargerReferences().then(setRefs).catch(() => {}); }, [dispatch, essai]);
  useEffect(() => {
    let actif = true;
    setChargement(true); setErreur("");
    chargerAnnonces(JSON.parse(cle))
      .then((d) => { if (actif) setDonnees(d); })
      .catch((e) => { if (actif) setErreur(e.message); })
      .finally(() => { if (actif) setChargement(false); });
    return () => { actif = false; };
  }, [cle, essai]);

  const changer = (v: Partial<typeof f>) => {
    const p = new URLSearchParams();
    Object.entries({ ...f, page: "", ...v }).forEach(([k, x]) => { if (x) p.set(k, String(x)); });
    router.push(`${chemin}${p.size ? `?${p}` : ""}`, { scroll: "page" in v });
  };
  const listeProvinces = Array.isArray(provinces) ? provinces : [];
  const filtre = Boolean(f.operation || f.type || f.province || f.culture || f.categorie || f.q);
  const n = donnees?.compteurs;

  return (
    <main className="w-full bg-slate-50 pb-16">
      <section className="bg-primary-green">
        <div className="section-container flex flex-wrap items-end justify-between gap-6 px-5 py-10 md:px-10 lg:px-20">
          <div className="max-w-2xl">
            <h1 className="text-[28px] font-bold leading-tight text-white md:text-[36px]">Parcelles et matériel agricole</h1>
            <p className="mt-2 text-[15.5px] text-emerald-50">Trouvez une terre à cultiver, un tracteur pour la journée ou des outils, à vendre ou à louer.</p>
          </div>
          <Link href="/espace-annonceur" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-[15px] font-semibold text-primary-green shadow-sm hover:bg-emerald-50">
            <MegaphoneIcon className="h-5 w-5" /> Publier une annonce
          </Link>
        </div>
      </section>

      <div className="section-container px-5 md:px-10 lg:px-20">
        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="À vendre ou à louer">
          {([["", "Toutes", n?.toutes], ["vente", "À vendre", n?.vente], ["location", "À louer", n?.location]] as const).map(([v, l, c]) => (
            <button key={v} onClick={() => changer({ operation: v })} aria-pressed={f.operation === v}
              className={`rounded-xl px-4 py-2.5 text-[14.5px] font-semibold transition ${f.operation === v ? "bg-primary-green text-white shadow-sm" : "bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50"}`}>
              {l}{c !== undefined ? <span className={`ml-2 tabular-nums ${f.operation === v ? "text-emerald-100" : "text-slate-400"}`}>{c}</span> : null}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:grid-cols-2 lg:grid-cols-5">
          <form className="relative sm:col-span-2 lg:col-span-1" onSubmit={(e) => { e.preventDefault(); changer({ q: saisie.trim() }); }}>
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className={`${select} pl-9`} type="search" placeholder="Lieu, mot-clé…" aria-label="Rechercher" value={saisie} onChange={(e) => { setSaisie(e.target.value); if (!e.target.value && f.q) changer({ q: "" }); }} />
          </form>
          <select className={select} aria-label="Type d'annonce" value={f.type} onChange={(e) => changer({ type: e.target.value, culture: "", categorie: "" })}>
            <option value="">Parcelles et matériel</option>
            {Object.entries(refs?.types || {}).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          {f.type === "materiel" ? (
            <select className={select} aria-label="Catégorie de matériel" value={f.categorie} onChange={(e) => changer({ categorie: e.target.value })}>
              <option value="">Tout le matériel</option>
              {Object.entries(refs?.categories_materiel || {}).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          ) : (
            <select className={select} aria-label="Culture" value={f.culture} onChange={(e) => changer({ culture: e.target.value, type: e.target.value ? "parcelle" : f.type })}>
              <option value="">Toutes les cultures</option>
              {Object.entries(refs?.cultures || {}).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          )}
          <select className={select} aria-label="Province" value={f.province} onChange={(e) => changer({ province: e.target.value })}>
            <option value="">Toutes les provinces</option>
            {listeProvinces.map((p) => <option key={p.id} value={p.id}>{p.province}</option>)}
          </select>
          <select className={select} aria-label="Trier" value={f.tri || "recentes"} onChange={(e) => changer({ tri: e.target.value === "recentes" ? "" : e.target.value })}>
            {Object.entries(refs?.tris || { recentes: "Plus récentes" }).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>

        {erreur ? (
          <div className="mt-6 rounded-2xl bg-red-50 p-6 text-red-800 ring-1 ring-red-200" role="alert">
            <p className="font-semibold">{erreur}</p>
            <button onClick={() => setEssai((x) => x + 1)} className="mt-3 rounded-xl bg-white px-4 py-2 text-[14px] font-semibold ring-1 ring-red-200 hover:bg-red-100">Réessayer</button>
          </div>
        ) : !donnees ? (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-80 animate-pulse rounded-2xl bg-slate-200/70" />)}</div>
        ) : donnees.rows.length === 0 ? (
          <div className="mt-6 rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-slate-200">
            <p className="text-[17px] font-semibold text-slate-900">{filtre ? "Aucune annonce ne correspond à ces filtres" : "Aucune annonce pour le moment"}</p>
            <p className="mt-1 text-[14.5px] text-slate-500">{filtre ? "Élargissez la recherche pour voir plus de résultats." : "Vous avez une parcelle ou du matériel ? Publiez la première annonce."}</p>
            {filtre ? <button onClick={() => { setSaisie(""); router.push(chemin!); }} className="mt-4 rounded-xl bg-primary-green px-4 py-2.5 text-[14px] font-semibold text-white">Effacer les filtres</button>
              : <Link href="/espace-annonceur" className="mt-4 inline-block rounded-xl bg-primary-green px-4 py-2.5 text-[14px] font-semibold text-white">Publier une annonce</Link>}
          </div>
        ) : (
          <div className={`mt-6 transition-opacity ${chargement ? "opacity-50" : ""}`}>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{donnees.rows.map((a) => <CarteAnnonce key={a.id} a={a} />)}</div>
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
  return <Suspense fallback={<main className="min-h-[50vh] bg-slate-50" />}><Annonces /></Suspense>;
}
