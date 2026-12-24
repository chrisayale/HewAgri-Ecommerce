"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "@heroicons/react/24/outline";
import { chargerPartenaires, Partenaire } from "@/lib/partenaires";
import { resolveImageUrl } from "@/utils";

/** Logos des partenaires en ligne. Rien ne s'affiche s'il n'y en a pas, ou si le serveur ne répond pas. */
export default function BandeauPartenaires({ className = "" }: { className?: string }) {
  const [liste, setListe] = useState<Partenaire[]>([]);
  useEffect(() => { chargerPartenaires().then(setListe).catch(() => {}); }, []);
  if (!liste.length) return null;
  return (
    <section className={className} aria-labelledby="titre-partenaires">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h2 id="titre-partenaires" className="text-[22px] font-bold text-slate-900 md:text-[26px]">Nos partenaires</h2>
        <Link href="/partenaires" className="inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-primary-green hover:underline">Découvrir nos partenaires <ArrowRightIcon className="h-4 w-4" /></Link>
      </div>
      <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {liste.slice(0, 10).map((p) => (
          <li key={p.cle}>
            <Link href={`/partenaires#${p.cle}`} className="flex h-full flex-col items-center rounded-2xl bg-white p-4 text-center ring-1 ring-slate-200 transition hover:ring-primary-green">
              <span className="flex h-16 w-full items-center justify-center"><img src={resolveImageUrl(p.logo)} alt="" loading="lazy" className="max-h-full max-w-full object-contain" /></span>
              <span className="notranslate mt-3 text-[14px] font-semibold leading-snug text-slate-900">{p.nom}</span>
              <span className="mt-0.5 text-[12.5px] text-slate-500">{p.type}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
