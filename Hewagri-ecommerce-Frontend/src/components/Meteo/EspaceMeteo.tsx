"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Alerte } from "@/components/Banque/ui";
import { chargerMesParcelles, chargerPrevisions, Lieu, Previsions as Donnees, VILLES_PROPOSEES } from "@/lib/meteo";
import { useAppSelector } from "@/lib/hook";
import Previsions from "./Previsions";
import Recherche from "./Recherche";

const MEMOIRE = "meteo-lieu";
const pastille = "rounded-xl px-3.5 py-2 text-[15px] font-semibold transition";

/** Le lieu vit dans l'adresse : la page se partage. Le dernier lieu consulté se rouvre tout seul. */
export default function EspaceMeteo() {
  const router = useRouter(), chemin = usePathname(), params = useSearchParams();
  const { isAuthenticated } = useAppSelector((s) => s.auth);
  const lieu = params.get("lieu") || "";
  const [donnees, setDonnees] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState("");
  const [essai, setEssai] = useState(0);
  const [parcelles, setParcelles] = useState<Lieu[]>([]);
  const choisir = useCallback((id: string) => router.push(`${chemin}?lieu=${encodeURIComponent(id)}`, { scroll: false }), [router, chemin]);

  useEffect(() => { document.title = "Météo agricole | HewAgri"; }, []);
  useEffect(() => {
    if (lieu) return;
    let dernier: string | null = null;
    try { dernier = localStorage.getItem(MEMOIRE); } catch { /* stockage refusé : on part sans lieu */ }
    if (dernier) router.replace(`${chemin}?lieu=${encodeURIComponent(dernier)}`, { scroll: false });
  }, [lieu, router, chemin]);
  useEffect(() => {
    setDonnees(null); setErreur("");
    if (!lieu) return;
    let actif = true;
    chargerPrevisions(lieu).then((d) => {
      if (!actif) return;
      setDonnees(d);
      if (!lieu.startsWith("parcelle-")) try { localStorage.setItem(MEMOIRE, lieu); } catch { /* idem */ }
    }).catch((e) => { if (actif) setErreur(e.message); });
    return () => { actif = false; };
  }, [lieu, essai]);
  useEffect(() => { if (isAuthenticated) chargerMesParcelles().then(setParcelles).catch(() => setParcelles([])); else setParcelles([]); }, [isAuthenticated]);

  return (
    <main className="w-full bg-slate-50 pb-16">
      <section className="bg-primary-green">
        <div className="section-container px-5 pb-6 pt-9 md:px-10 lg:px-20">
          <h1 className="text-[30px] font-bold leading-tight text-white md:text-[38px]">Météo agricole</h1>
          <p className="mb-6 mt-2 max-w-2xl text-[16px] text-emerald-50">La pluie, le vent et la température de votre village sur 9 jours, et ce qu&apos;il faut en faire au champ.</p>
          <Recherche onChoix={choisir} />
        </div>
      </section>
      <div className="section-container space-y-6 px-5 pt-7 md:px-10 lg:px-20">
        {parcelles.length ? (
          <nav aria-label="Mes parcelles"><h2 className="mb-2 text-[15px] font-bold text-slate-900">Mes parcelles</h2>
            <div className="flex flex-wrap gap-2">{parcelles.map((p) => <button key={p.id} type="button" aria-pressed={p.id === lieu} onClick={() => choisir(p.id)} className={`${pastille} ${p.id === lieu ? "bg-primary-green text-white" : "bg-white text-slate-800 ring-1 ring-inset ring-slate-300 hover:bg-slate-100"}`}>{p.nom}{p.detail ? ` (${p.detail})` : ""}</button>)}</div>
          </nav>
        ) : null}
        {erreur ? <Alerte ton="rouge"><span className="text-[15px]">{erreur} <button type="button" className="ml-2 font-semibold underline" onClick={() => setEssai((n) => n + 1)}>Réessayer</button></span></Alerte> : null}
        {donnees ? <Previsions d={donnees} /> : null}
        {lieu && !donnees && !erreur ? (
          <div role="status" className="space-y-6"><span className="sr-only">Chargement des prévisions</span><div className="h-28 animate-pulse rounded-2xl bg-slate-200 motion-reduce:animate-none" /><div className="grid gap-6 lg:grid-cols-2"><div className="h-96 animate-pulse rounded-2xl bg-slate-200 motion-reduce:animate-none" /><div className="h-96 animate-pulse rounded-2xl bg-slate-200 motion-reduce:animate-none" /></div></div>
        ) : null}
        {!lieu || erreur ? (
          <section><h2 className="mb-3 text-[18px] font-bold text-slate-900">Choisir une ville</h2><div className="flex flex-wrap gap-2">{VILLES_PROPOSEES.map(([id, nom]) => <button key={id} type="button" onClick={() => choisir(id)} className={`${pastille} notranslate bg-white text-slate-800 ring-1 ring-inset ring-slate-300 hover:bg-slate-100`}>{nom}</button>)}</div></section>
        ) : null}
      </div>
    </main>
  );
}
