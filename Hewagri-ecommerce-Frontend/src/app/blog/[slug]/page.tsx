"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeftIcon, BookOpenIcon, LinkIcon } from "@heroicons/react/24/outline";
import { chargerArticle, dateArticle, ArticleBlog } from "@/lib/blog";
import { resolveImageUrl } from "@/utils/resolveImageUrl";
import ContenuArticle from "@/components/Blog/ContenuArticle";
import CarteArticle from "@/components/Blog/CarteArticle";

const ArticlePage = () => {
  const { slug } = useParams() as { slug: string };
  const [article, setArticle] = useState<ArticleBlog | null>(null);
  const [etat, setEtat] = useState<"chargement" | "pret" | "introuvable" | "erreur">("chargement");
  const [erreur, setErreur] = useState("");
  const [tentative, setTentative] = useState(0);
  const [copie, setCopie] = useState(false);

  useEffect(() => {
    let actif = true;
    setEtat("chargement");
    chargerArticle(slug)
      .then((a) => {
        if (!actif) return;
        setArticle(a);
        setEtat(a ? "pret" : "introuvable");
        if (a) document.title = `${a.titre} | Blog HewAgri`;
      })
      .catch((e) => { if (actif) { setErreur(e.message); setEtat("erreur"); } });
    return () => { actif = false; };
  }, [slug, tentative]);

  const copierLien = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopie(true);
      setTimeout(() => setCopie(false), 2500);
    } catch { /* presse-papiers refusé : le lien reste dans la barre d'adresse */ }
  };

  const retour = (
    <Link href="/blog" className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-primary-green hover:underline">
      <ArrowLeftIcon className="h-4 w-4" /> Tous les articles
    </Link>
  );

  if (etat === "chargement")
    return (
      <div className="section-container animate-pulse px-5 py-10 md:px-10 lg:px-20">
        <div className="mx-auto max-w-3xl space-y-4">
          <div className="h-5 w-40 rounded bg-slate-200" />
          <div className="h-10 w-full rounded bg-slate-200" />
          <div className="aspect-[16/9] w-full rounded-2xl bg-slate-200" />
          <div className="h-4 w-full rounded bg-slate-200" />
          <div className="h-4 w-5/6 rounded bg-slate-200" />
        </div>
      </div>
    );

  if (etat !== "pret" || !article)
    return (
      <div className="section-container px-5 py-16 md:px-10 lg:px-20">
        <div className="mx-auto flex max-w-lg flex-col items-center text-center">
          <BookOpenIcon className="h-12 w-12 text-primary-green" />
          <p className="mt-4 text-[18px] font-semibold text-slate-900">{etat === "introuvable" ? "Cet article n'est plus disponible" : erreur}</p>
          <div className="mt-6 flex items-center gap-4">
            {etat === "erreur" && (
              <button onClick={() => setTentative((t) => t + 1)} className="rounded-lg bg-primary-green px-4 py-2 text-[14px] font-semibold text-white">Réessayer</button>
            )}
            {retour}
          </div>
        </div>
      </div>
    );

  const partage = typeof window !== "undefined" ? window.location.href : "";

  return (
    <article className="bg-white pb-16">
      <div className="section-container px-5 pt-8 md:px-10 lg:px-20">
        <div className="mx-auto max-w-3xl">
          {retour}
          <p className="mt-6 text-[13px] font-semibold uppercase tracking-wider text-primary-green">{article.categorie_libelle}</p>
          <h1 className="mt-2 text-[28px] font-bold leading-tight text-slate-900 md:text-[38px]">{article.titre}</h1>
          <p className="mt-4 text-[14px] text-slate-500">
            {article.auteur || "Équipe HewAgri"} · {dateArticle(article.publie_le)}
            {article.temps_lecture ? ` · ${article.temps_lecture} min de lecture` : ""}
          </p>
        </div>
        {article.image && (
          <div className="mx-auto mt-8 max-w-4xl overflow-hidden rounded-2xl bg-slate-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={resolveImageUrl(article.image)} alt="" className="max-h-[480px] w-full object-cover" />
          </div>
        )}
        <div className="mx-auto mt-8 max-w-3xl">
          <ContenuArticle texte={article.contenu || ""} />

          <div className="mt-12 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-6">
            <span className="text-[14px] font-semibold text-slate-700">Partager :</span>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`${article.titre} ${partage}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-[#25D366] px-3 py-2 text-[13.5px] font-semibold text-white hover:opacity-90"
            >
              WhatsApp
            </a>
            <button onClick={copierLien} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-[13.5px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50">
              <LinkIcon className="h-4 w-4" /> {copie ? "Lien copié" : "Copier le lien"}
            </button>
          </div>
        </div>
      </div>

      {article.suggestions && article.suggestions.length > 0 && (
        <div className="mt-14 bg-slate-50 py-12">
          <div className="section-container px-5 md:px-10 lg:px-20">
            <h2 className="text-[22px] font-bold text-slate-900">À lire aussi</h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {article.suggestions.map((s) => <CarteArticle key={s.id} a={s} />)}
            </div>
          </div>
        </div>
      )}
    </article>
  );
};

export default ArticlePage;
