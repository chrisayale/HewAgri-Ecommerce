"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { EnvelopeIcon, GlobeAltIcon, MapPinIcon, PhoneIcon } from "@heroicons/react/24/outline";
import { chargerPartenaires, Partenaire } from "@/lib/partenaires";
import { resolveImageUrl } from "@/utils";

const hote = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };
const lien = "flex items-start gap-2 break-words hover:text-primary-green";
const icone = "mt-0.5 h-4 w-4 shrink-0 text-primary-green";

const Carte = ({ p }: { p: Partenaire }) => (
  <li id={p.cle} className="flex scroll-mt-28 flex-col rounded-2xl bg-white p-6 ring-1 ring-slate-200 target:ring-2 target:ring-primary-green">
    <div className="flex h-20 items-center"><img src={resolveImageUrl(p.logo)} alt={`Logo ${p.nom}`} className="max-h-full max-w-[220px] object-contain" /></div>
    <h3 className="notranslate mt-5 text-[18px] font-bold leading-snug text-slate-900">{p.nom}</h3>
    <p className="text-[13.5px] text-slate-500">{p.type}</p>
    {p.presentation ? <p className="mt-3 whitespace-pre-line text-[14.5px] leading-relaxed text-slate-600">{p.presentation}</p> : null}
    {p.site_web || p.phone || p.email || p.adresse ? (
      <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-[14px] text-slate-700">
        {p.adresse ? <li className="flex items-start gap-2"><MapPinIcon className={icone} />{p.adresse}</li> : null}
        {p.phone ? <li><a href={`tel:${p.phone}`} className={lien}><PhoneIcon className={icone} />{p.phone}</a></li> : null}
        {p.email ? <li><a href={`mailto:${p.email}`} className={lien}><EnvelopeIcon className={icone} /><span className="min-w-0 break-all">{p.email}</span></a></li> : null}
        {p.site_web ? <li><a href={p.site_web} target="_blank" rel="noopener noreferrer" className={lien}><GlobeAltIcon className={icone} /><span className="min-w-0 break-all">{hote(p.site_web)}</span></a></li> : null}
      </ul>
    ) : null}
  </li>
);

/** Banques et autres partenaires mis en ligne par l'administration. */
export default function Page() {
  const [liste, setListe] = useState<Partenaire[] | null>(null);
  const [erreur, setErreur] = useState(false);
  const [essai, setEssai] = useState(0);

  useEffect(() => { document.title = "Nos partenaires | HewAgri"; }, []);
  useEffect(() => { setErreur(false); chargerPartenaires().then(setListe).catch(() => setErreur(true)); }, [essai]);
  // La cible de l'adresse (#banque-3) n'existe qu'une fois la liste chargée.
  useEffect(() => { if (liste?.length && window.location.hash) window.location.replace(window.location.hash); }, [liste]);

  const groupes: [string, Partenaire[]][] = [
    ["Banques", (liste || []).filter((p) => p.genre === "banque")],
    ["Autres partenaires", (liste || []).filter((p) => p.genre === "partenaire")],
  ];
  return (
    <div className="w-full bg-slate-50 pb-16">
      <header className="bg-primary-green">
        <div className="section-container px-5 py-10 md:px-10 md:py-14 lg:px-20">
          <h1 className="text-[30px] font-bold leading-tight text-white md:text-[38px]">Nos partenaires</h1>
          <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-emerald-50">Les banques et les organisations qui travaillent avec HewAgri pour les agriculteurs et leurs coopératives.</p>
        </div>
      </header>
      <div className="section-container px-5 md:px-10 lg:px-20">
        {erreur ? (
          <div className="mt-10 rounded-2xl bg-white p-8 text-center ring-1 ring-slate-200">
            <p className="text-[15px] text-slate-700">Les partenaires n&apos;ont pas pu être chargés. Vérifiez votre connexion.</p>
            <button onClick={() => setEssai((n) => n + 1)} className="mt-4 rounded-xl bg-primary-green px-5 py-2.5 text-[14.5px] font-semibold text-white hover:opacity-90">Réessayer</button>
          </div>
        ) : !liste ? (
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Chargement des partenaires">{[1, 2, 3].map((i) => <div key={i} className="h-56 animate-pulse rounded-2xl bg-slate-200/70" />)}</div>
        ) : !liste.length ? (
          <p className="mt-10 rounded-2xl bg-white p-8 text-center text-[15px] text-slate-600 ring-1 ring-slate-200">Nos partenaires seront présentés ici prochainement.</p>
        ) : groupes.filter(([, l]) => l.length).map(([titre, l]) => (
          <section key={titre} className="mt-10">
            <h2 className="text-[22px] font-bold text-slate-900">{titre}</h2>
            <ul className="mt-4 grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-3">{l.map((p) => <Carte key={p.cle} p={p} />)}</ul>
          </section>
        ))}
        <div className="mt-12 flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-white p-6 ring-1 ring-slate-200 md:p-8">
          <p className="max-w-xl text-[16px] font-semibold text-slate-900">Votre organisation veut travailler avec les coopératives du Nord-Kivu&nbsp;?</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/devenir-banque-partenaire" className="rounded-xl bg-primary-green px-5 py-3 text-[14.5px] font-semibold text-white hover:opacity-90">Devenir banque partenaire</Link>
            <Link href="/contact" className="rounded-xl px-5 py-3 text-[14.5px] font-semibold text-primary-green ring-1 ring-inset ring-primary-green hover:bg-emerald-50">Nous contacter</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
