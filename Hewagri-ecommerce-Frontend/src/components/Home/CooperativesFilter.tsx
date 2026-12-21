"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { CheckBadgeIcon, InformationCircleIcon, MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { fetchCooperatives } from "@/lib/redux/slices/cooperativesSlice";
import { setCooperativeIds } from "@/lib/redux/slices/filterSlice";
import SectionFiltre, { Case } from "./SectionFiltre";
import ApercuCooperative, { chargerApercu, Initiales } from "./ApercuCooperative";

const LARGEUR = 340;
const VISIBLES = 8;
const sansAccents = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

type Survol = { id: number; nom: string; logo: string | null; top: number; left: number; mode: "survol" | "fiche" };

/**
 * Filtre par coopérative. Au survol d'une coopérative (ou via le bouton « i »
 * au toucher / clavier), un aperçu affiche son profil : membres, hectares,
 * cultures, ancienneté, digitalisation, formalisation, localisation et type
 * d'agriculture majoritaire (voir ApercuCooperative.tsx).
 */
const CooperativesFilter = () => {
  const dispatch = useAppDispatch();
  const { cooperatives } = useAppSelector((state) => state.cooperatives);
  const cooperativeIds = useAppSelector((state) => state.filter.cooperativeIds);
  const [ouvert, setOuvert] = useState(true);
  const [recherche, setRecherche] = useState("");
  const [tout, setTout] = useState(false);
  const [survol, setSurvol] = useState<Survol | null>(null);
  const [monte, setMonte] = useState(false);
  const minuteur = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { dispatch(fetchCooperatives()); setMonte(true); }, [dispatch]);

  const rows: any[] = useMemo(() => {
    const l = (cooperatives as { data: { rows: any[] } })?.data?.rows || [];
    return l.filter((c) => !c.statut || c.statut === "active").sort((a, b) => String(a.cooperative).localeCompare(String(b.cooperative), "fr"));
  }, [cooperatives]);

  const filtres = useMemo(() => {
    const q = sansAccents(recherche.trim());
    return q ? rows.filter((c) => sansAccents(`${c.cooperative} ${c.sigle || ""} ${c.adresse || ""}`).includes(q)) : rows;
  }, [rows, recherche]);
  // Les coopératives cochées restent toujours visibles, en tête.
  const affichees = useMemo(() => {
    if (tout || recherche) return filtres;
    const cochees = filtres.filter((c) => cooperativeIds.includes(c.id));
    const autres = filtres.filter((c) => !cooperativeIds.includes(c.id));
    return [...cochees, ...autres].slice(0, Math.max(VISIBLES, cochees.length));
  }, [filtres, tout, recherche, cooperativeIds]);

  const basculer = (id: number) =>
    dispatch(setCooperativeIds(cooperativeIds.includes(id) ? cooperativeIds.filter((c) => c !== id) : [...cooperativeIds, id]));

  const annulerFermeture = () => { if (minuteur.current) clearTimeout(minuteur.current); };
  const fermerBientot = () => { annulerFermeture(); minuteur.current = setTimeout(() => setSurvol((s) => (s?.mode === "survol" ? null : s)), 180); };

  const placer = (el: HTMLElement, c: any, mode: Survol["mode"]): Survol => {
    const r = el.getBoundingClientRect();
    // Collé au bord du panneau de filtres, pas au milieu de la ligne.
    const bord = (el.closest("aside") || el).getBoundingClientRect();
    const hauteur = 470;
    const aDroite = bord.right + 12 + LARGEUR <= window.innerWidth - 8;
    const left = aDroite ? bord.right + 12 : Math.max(8, bord.left - LARGEUR - 12);
    const top = Math.min(Math.max(8, r.top - 24), Math.max(8, window.innerHeight - hauteur - 8));
    return { id: c.id, nom: String(c.cooperative || "").trim(), logo: c.logo || null, top, left, mode };
  };

  const survoler = (e: React.MouseEvent<HTMLElement>, c: any) => {
    if (window.matchMedia("(hover: none)").matches) return;
    const el = e.currentTarget;
    chargerApercu(c.id).catch(() => {}); // préchargement pendant le délai
    annulerFermeture();
    minuteur.current = setTimeout(() => setSurvol(placer(el, c, "survol")), survol ? 60 : 280);
  };

  const ouvrirFiche = (c: any, el: HTMLElement) => {
    annulerFermeture();
    // Petit écran / toucher : fiche en bas de l'écran ; sinon même aperçu, épinglé.
    setSurvol(placer(el, c, "fiche"));
  };

  const fermer = useCallback(() => { annulerFermeture(); setSurvol(null); }, []);
  // Le filtre mobile reste monté d'une page à l'autre (menu) : la fiche se ferme au changement de page.
  const chemin = usePathname();
  useEffect(() => { fermer(); }, [chemin, fermer]);
  // Fiche mobile ouverte : la page derrière ne défile pas.
  useEffect(() => {
    if (!survol || survol.mode !== "fiche" || window.innerWidth >= 768) return;
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = avant; };
  }, [survol]);
  useEffect(() => {
    if (!survol) return;
    const echap = (e: KeyboardEvent) => e.key === "Escape" && fermer();
    const defile = () => survol.mode === "survol" && fermer();
    window.addEventListener("keydown", echap);
    window.addEventListener("scroll", defile, { passive: true });
    return () => { window.removeEventListener("keydown", echap); window.removeEventListener("scroll", defile); };
  }, [survol, fermer]);

  const petitEcran = monte && window.innerWidth < 768;

  return (
    <SectionFiltre titre="Coopératives" actifs={cooperativeIds.length} ouvert={ouvert} onBasculer={() => setOuvert(!ouvert)}>
      {rows.length > 6 && (
        <div className="relative mx-1 mb-2">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder={`Rechercher parmi ${rows.length} coopératives`} aria-label="Rechercher une coopérative"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-8 text-[13px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-primary-green focus:bg-white focus:ring-4 focus:ring-emerald-100" />
          {recherche && <button type="button" onClick={() => setRecherche("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" aria-label="Effacer"><XMarkIcon className="h-4 w-4" /></button>}
        </div>
      )}

      {!rows.length ? (
        <div className="space-y-2 px-2 pb-1">{[0, 1, 2, 3].map((i) => <div key={i} className="h-11 animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : !affichees.length ? (
        <p className="px-3 py-3 text-[13px] text-slate-500">Aucune coopérative ne correspond à « {recherche} ».</p>
      ) : (
        <ul className="space-y-0.5">
          {affichees.map((c) => {
            const cochee = cooperativeIds.includes(c.id);
            const nom = String(c.cooperative || "").trim();
            const actif = survol?.id === c.id;
            return (
              <li key={c.id} onMouseEnter={(e) => survoler(e, c)} onMouseLeave={fermerBientot}
                className={`group flex items-center gap-1 rounded-xl pr-1 transition ${cochee ? "bg-emerald-50/80" : actif ? "bg-slate-50" : "hover:bg-slate-50"}`}>
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-2 py-2">
                  <input type="checkbox" className="sr-only" checked={cochee} onChange={() => basculer(c.id)} />
                  <Case cochee={cochee} />
                  <Initiales nom={nom} logo={c.logo} taille="h-8 w-8" />
                  <span className="min-w-0 flex-1">
                    <span className={`notranslate line-clamp-2 text-[13.5px] capitalize leading-snug ${cochee ? "font-semibold text-emerald-800" : "font-medium text-slate-700 group-hover:text-slate-900"}`}>{nom.toLowerCase()}</span>
                    {Number(c.isformel) === 1 && <span className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-emerald-600"><CheckBadgeIcon className="h-3 w-3" />Formelle</span>}
                  </span>
                </label>
                <button type="button" onClick={(e) => (actif && survol?.mode === "fiche" ? fermer() : ouvrirFiche(c, e.currentTarget.parentElement as HTMLElement))}
                  aria-label={`Profil de ${nom}`} aria-expanded={actif}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${actif ? "bg-emerald-100 text-primary-green" : "text-slate-400 hover:bg-white hover:text-primary-green"}`}>
                  <InformationCircleIcon className="h-[18px] w-[18px]" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {!recherche && filtres.length > VISIBLES && (
        <button type="button" onClick={() => setTout(!tout)} className="mx-2 mt-1 rounded-lg px-1 py-1.5 text-[13px] font-semibold text-primary-green hover:underline">
          {tout ? "Afficher moins" : `Voir les ${filtres.length - affichees.length} autres`}
        </button>
      )}

      {monte && survol && createPortal(
        petitEcran ? (
          <div className="fixed inset-0 z-[60] flex items-end bg-slate-900/40" onClick={fermer}>
            <div role="dialog" aria-modal="true" aria-label={`Profil de ${survol.nom}`} onClick={(e) => e.stopPropagation()}
              className="max-h-[88vh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl">
              {/* En-tête collant : poignée et bouton Fermer toujours visibles, même après défilement. */}
              <div className="sticky top-0 z-10 flex items-center justify-between bg-white px-3 pb-1 pt-2.5">
                <span className="w-9" />
                <span className="h-1.5 w-10 rounded-full bg-slate-200" />
                <button type="button" onClick={fermer} aria-label="Fermer" className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 active:bg-slate-200"><XMarkIcon className="h-5 w-5" /></button>
              </div>
              <ApercuCooperative id={survol.id} nom={survol.nom} logo={survol.logo} selectionnee={cooperativeIds.includes(survol.id)} onFiltrer={() => { basculer(survol.id); fermer(); }} onNaviguer={fermer} />
            </div>
          </div>
        ) : (
          <div role="dialog" aria-label={`Profil de ${survol.nom}`} onMouseEnter={annulerFermeture} onMouseLeave={fermerBientot}
            style={{ top: survol.top, left: survol.left, width: LARGEUR }}
            className="fixed z-[60] max-h-[calc(100vh-16px)] overflow-y-auto rounded-2xl bg-white shadow-[0_20px_50px_-12px_rgba(15,40,28,0.35)] ring-1 ring-slate-200 animate-[apparaitre_.16s_ease-out]">
            {survol.mode === "fiche" && <button type="button" onClick={fermer} aria-label="Fermer" className="absolute right-2.5 top-2.5 z-10 rounded-full p-1 text-slate-400 hover:bg-slate-100"><XMarkIcon className="h-4 w-4" /></button>}
            <ApercuCooperative id={survol.id} nom={survol.nom} logo={survol.logo} selectionnee={cooperativeIds.includes(survol.id)} onFiltrer={() => { basculer(survol.id); fermer(); }} onNaviguer={fermer} />
          </div>
        ),
        document.body
      )}
    </SectionFiltre>
  );
};

export default CooperativesFilter;
