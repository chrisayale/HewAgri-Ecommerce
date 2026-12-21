import React from "react";
import Link from "next/link";
import { BookOpenIcon } from "@heroicons/react/24/outline";
import { dateArticle, ArticleBlog } from "@/lib/blog";
import { resolveImageUrl } from "@/utils/resolveImageUrl";

/** Carte d'un article dans la liste du blog et dans « À lire aussi ». */
export default function CarteArticle({ a }: { a: ArticleBlog }) {
  return (
    <Link href={`/blog/${a.slug}`} className="group flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[16/9] overflow-hidden bg-gradient-to-br from-emerald-600 to-primary-green">
        {a.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={resolveImageUrl(a.image)} alt="" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" loading="lazy" />
        ) : (
          <BookOpenIcon className="absolute inset-0 m-auto h-12 w-12 text-white/40" />
        )}
        <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11.5px] font-semibold text-primary-green shadow-sm">{a.categorie_libelle}</span>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h2 className="text-[17px] font-bold leading-snug text-slate-900 group-hover:text-primary-green">{a.titre}</h2>
        <p className="mt-2 line-clamp-3 flex-1 text-[14px] leading-relaxed text-slate-600">{a.resume}</p>
        <p className="mt-4 text-[12.5px] text-slate-500">{dateArticle(a.publie_le)}</p>
      </div>
    </Link>
  );
}
