"use client";
import React, { useEffect, useState } from "react";
import { BookOpenIcon, MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { chargerArticles, PageArticles } from "@/lib/blog";
import CarteArticle from "@/components/Blog/CarteArticle";

const CATEGORIES_DEFAUT: Record<string, string> = {
  conseils: "Conseils agricoles",
  actualites: "Actualités HewAgri",
  guides: "Guides",
};

const BlogPage = () => {
  const [categorie, setCategorie] = useState("");
  const [saisie, setSaisie] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [tentative, setTentative] = useState(0);
  const [donnees, setDonnees] = useState<PageArticles | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => { document.title = "Blog | HewAgri"; }, []);

  useEffect(() => {
    let actif = true;
    setChargement(true);
    setErreur(null);
    chargerArticles({ categorie: categorie || undefined, q: q || undefined, page })
      .then((d) => { if (actif) setDonnees(d); })
      .catch((e) => { if (actif) setErreur(e.message); })
      .finally(() => { if (actif) setChargement(false); });
    return () => { actif = false; };
  }, [categorie, q, page, tentative]);

  const categories = donnees?.categories ?? CATEGORIES_DEFAUT;
  const choisir = (c: string) => { setCategorie(c); setPage(1); };
  const filtre = Boolean(categorie || q);
  const toutVoir = () => { setCategorie(""); setQ(""); setSaisie(""); setPage(1); };

  return (
    <section className="bg-slate-50 pb-16">
      <div className="bg-primary-green">
        <div className="section-container px-5 pb-14 pt-10 md:px-10 md:pb-16 md:pt-14 lg:px-20">
          <p className="text-[13px] font-semibold uppercase tracking-wider text-emerald-100">Le blog HewAgri</p>
          <h1 className="mt-2 max-w-2xl text-[28px] font-bold leading-tight text-white md:text-[36px]">Cultiver, vendre et grandir ensemble</h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-emerald-50">Conseils agricoles, actualités de la plateforme et guides pour acheter, vendre et financer vos récoltes.</p>
        </div>
      </div>

      <div className="section-container px-5 md:px-10 lg:px-20">
        <div className="-mt-7 flex flex-col gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200 md:flex-row md:items-center md:justify-between">
          <div className="flex gap-2 overflow-x-auto pb-1 md:pb-0">
            {[["", "Tous les articles"], ...Object.entries(categories)].map(([c, l]) => (
              <button
                key={c || "tous"}
                onClick={() => choisir(c)}
                aria-pressed={categorie === c}
                className={`shrink-0 rounded-full px-4 py-2 text-[13.5px] font-semibold transition ${categorie === c ? "bg-primary-green text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
              >
                {l}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => { e.preventDefault(); setQ(saisie.trim()); setPage(1); }}
            className="flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 md:w-72"
          >
            <MagnifyingGlassIcon className="h-4 w-4 shrink-0 text-slate-500" />
            <input
              value={saisie}
              onChange={(e) => { setSaisie(e.target.value); if (!e.target.value && q) { setQ(""); setPage(1); } }}
              placeholder="Rechercher un article"
              aria-label="Rechercher un article"
              className="w-full bg-transparent text-[14px] outline-none placeholder:text-slate-400"
            />
          </form>
        </div>

        {erreur ? (
          <div className="mt-10 rounded-2xl bg-white p-8 text-center ring-1 ring-slate-200">
            <p className="font-semibold text-slate-800">{erreur}</p>
            <button onClick={() => setTentative((t) => t + 1)} className="mt-4 rounded-lg bg-primary-green px-4 py-2 text-[14px] font-semibold text-white">
              Réessayer
            </button>
          </div>
        ) : chargement && !donnees ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-80 animate-pulse rounded-2xl bg-slate-200/70" />)}
          </div>
        ) : donnees && donnees.rows.length === 0 ? (
          <div className="mt-10 flex flex-col items-center rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-slate-200">
            <BookOpenIcon className="h-12 w-12 text-primary-green" />
            <p className="mt-4 text-[17px] font-semibold text-slate-900">{filtre ? "Aucun article ne correspond" : "Les premiers articles arrivent bientôt"}</p>
            <p className="mt-1 max-w-md text-[14px] text-slate-500">
              {filtre ? "Essayez une autre catégorie ou d'autres mots." : "Conseils agricoles, actualités et guides HewAgri seront publiés ici."}
            </p>
            {filtre && (
              <button onClick={toutVoir} className="mt-5 rounded-lg bg-primary-green px-4 py-2 text-[14px] font-semibold text-white">
                Voir tous les articles
              </button>
            )}
          </div>
        ) : (
          <>
            <div className={`mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 ${chargement ? "opacity-60" : ""}`}>
              {donnees?.rows.map((a) => <CarteArticle key={a.id} a={a} />)}
            </div>
            {donnees && donnees.pages > 1 && (
              <nav className="mt-10 flex items-center justify-center gap-3" aria-label="Pages d'articles">
                <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg bg-white px-4 py-2 text-[14px] font-semibold text-slate-700 ring-1 ring-slate-300 disabled:opacity-40">Précédent</button>
                <span className="text-[14px] text-slate-600">Page {donnees.page} sur {donnees.pages}</span>
                <button disabled={page >= donnees.pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg bg-white px-4 py-2 text-[14px] font-semibold text-slate-700 ring-1 ring-slate-300 disabled:opacity-40">Suivant</button>
              </nav>
            )}
          </>
        )}
      </div>
    </section>
  );
};

export default BlogPage;
