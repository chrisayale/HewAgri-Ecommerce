"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeftIcon, TrashIcon } from "@heroicons/react/24/outline";
import ConnexionTelephonePin from "@/components/Login/ConnexionTelephonePin";
import { Alerte, Bouton, dateFr } from "@/components/Banque/ui";
import { CustomImage } from "@/components/shared";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { logout, resetAuthStatus } from "@/lib/redux/slices/authSlice";
import { Analyse, AnalyseDetail, chargerAnalyse, chargerAnalyses, chargerFiches, chargerService, Fiches, GUIDE, Service, supprimerAnalyse } from "@/lib/hewagriai";
import { resolveImageUrl } from "@/utils/resolveImageUrl";
import Annuaire from "./Annuaire";
import Capture from "./Capture";
import Rapport, { ETATS } from "./Rapport";

const ONGLETS = [["diagnostic", "Diagnostic"], ["analyses", "Mes analyses"], ["annuaire", "Annuaire"]] as const;
const carte = "rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 md:p-7";
const Tourne = () => <span className="block h-9 w-9 animate-spin rounded-full border-4 border-emerald-100 border-t-primary-green motion-reduce:animate-none" aria-hidden />;

/** Suit une analyse jusqu'à son résultat : elle continue sur le serveur même si la page est fermée. */
function Resultat({ id, fiches, onSession, onNouvelle }: { id: number; fiches: Fiches | null; onSession: () => void; onNouvelle: () => void }) {
  const [a, setA] = useState<AnalyseDetail | null>(null);
  const [erreur, setErreur] = useState<{ message: string; definitive: boolean } | null>(null);
  useEffect(() => {
    let actif = true, minuterie: any;
    setA(null); setErreur(null);
    const lire = async () => {
      try {
        const d = await chargerAnalyse(id);
        if (!actif) return;
        setA(d); setErreur(null);
        if (d.statut === "en_cours") minuterie = setTimeout(lire, 3000);
      } catch (e: any) {
        if (!actif) return;
        if (e.code === 401) return onSession();
        setErreur({ message: e.message, definitive: e.code === 404 });
        if (e.code !== 404) minuterie = setTimeout(lire, 6000);
      }
    };
    lire();
    return () => { actif = false; clearTimeout(minuterie); };
  }, [id, onSession]);

  const retour = <button type="button" onClick={onNouvelle} className="inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-primary-green hover:underline"><ArrowLeftIcon className="h-4 w-4" />Nouvelle analyse</button>;
  if (erreur?.definitive) return <div className="space-y-4">{retour}<Alerte ton="rouge">{erreur.message}</Alerte></div>;
  if (a?.statut === "termine" && a.rapport) return <div className="space-y-4">{retour}<Rapport a={a} fiches={fiches} onSession={onSession} /></div>;
  if (a?.statut === "echoue") return <div className="space-y-4">{retour}<Alerte ton="rouge" titre="L'analyse n'a pas abouti">{a.erreur}</Alerte></div>;
  return (
    <div className={`${carte} flex flex-col items-center gap-4 py-14 text-center`} role="status">
      <Tourne />
      <div><p className="text-[18px] font-bold text-slate-900">{a ? "Analyse en cours" : "Chargement"}</p>{a ? <p className="mt-1 max-w-md text-[15px] text-slate-600">Cela prend en général moins d&apos;une minute, un peu plus pour une vidéo. Vous pouvez fermer la page : le résultat sera dans « Mes analyses ».</p> : null}</div>
      {erreur ? <p className="text-[14px] text-amber-800">{erreur.message}</p> : null}
    </div>
  );
}

function MesAnalyses({ onOuvrir, onSession }: { onOuvrir: (id: number) => void; onSession: () => void }) {
  const [rows, setRows] = useState<Analyse[] | null>(null);
  const [erreur, setErreur] = useState("");
  const [aSupprimer, setASupprimer] = useState(0);
  const traiter = useCallback((e: any) => { if (e.code === 401) onSession(); else setErreur(e.message); }, [onSession]);
  useEffect(() => { chargerAnalyses().then(setRows).catch(traiter); }, [traiter]);
  const supprimer = (id: number) => { setASupprimer(0); setErreur(""); supprimerAnalyse(id).then(() => setRows((l) => l!.filter((x) => x.id !== id))).catch(traiter); };
  if (erreur && !rows) return <Alerte ton="rouge">{erreur}</Alerte>;
  if (!rows) return <div className="flex justify-center py-14"><Tourne /></div>;
  if (!rows.length) return <p className={`${carte} py-12 text-center text-[15px] text-slate-600`}>Vous n&apos;avez pas encore d&apos;analyse.</p>;
  return (
    <div className="space-y-3">
      {erreur ? <Alerte ton="rouge">{erreur}</Alerte> : null}
      <ul className="divide-y divide-slate-200 rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
        {rows.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
            <button type="button" onClick={() => onOuvrir(a.id)} className="group flex min-w-0 flex-1 items-center gap-4 text-left">
              <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-slate-100">{a.image ? <CustomImage src={resolveImageUrl(a.image)} alt="" fill sizes="64px" className="object-cover" /> : <span className="grid h-full place-items-center text-[12px] text-slate-500">Vidéo</span>}</span>
              <span className="min-w-0"><span className="block text-[15.5px] font-bold text-slate-900 group-hover:underline">{a.statut === "termine" ? (a.categorie === "inconnu" ? "Sujet non reconnu" : a.diagnostic) : a.statut === "en_cours" ? "Analyse en cours" : "Analyse non aboutie"}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-2 text-[14px] text-slate-600">{dateFr(a.createdAt, true)}{a.etat && a.categorie !== "inconnu" ? <span className={`rounded-lg px-2 py-0.5 text-[13px] font-semibold ${ETATS[a.etat].c}`}>{ETATS[a.etat].l}</span> : null}</span></span>
            </button>
            {aSupprimer === a.id ? <span className="flex gap-2"><Bouton onClick={() => setASupprimer(0)}>Garder</Bouton><Bouton variante="danger" onClick={() => supprimer(a.id)}>Supprimer</Bouton></span>
              : a.statut !== "en_cours" ? <button type="button" aria-label="Supprimer cette analyse" onClick={() => setASupprimer(a.id)} className="rounded-lg p-2.5 text-slate-500 hover:bg-slate-100 hover:text-red-700"><TrashIcon className="h-5 w-5" /></button> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

const Guide = () => (
  <section>
    <h2 className="text-[20px] font-bold text-slate-900">Reconnaître les signes</h2>
    <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-4">
      {[["tomate", "Feuille de tomate tachée"], ["mais", "Rouille sur une feuille de maïs"], ["poule", "Poule pondeuse"]].map(([f, l]) => (
        <figure key={f}><div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-slate-200"><Image src={`/images/hewagri-ai/${f}.jpg`} alt="" fill sizes="(max-width: 1024px) 33vw, 380px" className="object-cover" /></div><figcaption className="mt-1.5 text-[13.5px] text-slate-600">{l}</figcaption></figure>
      ))}
    </div>
    <dl className="mt-6 grid gap-x-10 gap-y-6 md:grid-cols-2">
      {GUIDE.map((g) => <div key={g.nom}><dt className="text-[16px] font-bold text-slate-900">{g.nom}</dt><dd className="mt-1 text-[15px] text-slate-700">{g.signes}</dd><dd className="mt-1 text-[15px] text-slate-500">{g.photo}</dd></div>)}
    </dl>
  </section>
);

/** L'onglet et l'analyse ouverte vivent dans l'adresse : recharger la page les retrouve. */
export default function EspaceHewagriAI() {
  const router = useRouter();
  const chemin = usePathname();
  const params = useSearchParams();
  const dispatch = useAppDispatch();
  const { isAuthenticated } = useAppSelector((s) => s.auth);
  const [service, setService] = useState<Service | null>(null);
  const [fiches, setFiches] = useState<Fiches | null>(null);
  const [erreurFiches, setErreurFiches] = useState("");
  const [erreurService, setErreurService] = useState("");
  const [expiree, setExpiree] = useState(false);
  const analyse = Number(params.get("analyse")) || 0;
  const onglet = analyse ? "diagnostic" : ONGLETS.find(([k]) => k === params.get("onglet"))?.[0] || "diagnostic";

  const chargerS = useCallback(() => { setErreurService(""); chargerService().then(setService).catch((e) => setErreurService(e.message)); }, []);
  const chargerF = useCallback(() => { setErreurFiches(""); chargerFiches().then(setFiches).catch((e) => setErreurFiches(e.message)); }, []);
  useEffect(() => { document.title = "HewAgri AI | HewAgri"; dispatch(resetAuthStatus()); chargerS(); chargerF(); }, [dispatch, chargerS, chargerF]);
  useEffect(() => { if (isAuthenticated) setExpiree(false); }, [isAuthenticated]);
  const session = useCallback(() => { setExpiree(true); dispatch(logout()); }, [dispatch]);
  const aller = (q: string) => router.push(`${chemin}${q}`, { scroll: false });

  const connexion = <div className={`${carte} mx-auto max-w-lg`}><h2 className="mb-5 text-[20px] font-bold text-slate-900">Connectez-vous pour voir vos analyses</h2><ConnexionTelephonePin /></div>;
  return (
    <main className="w-full bg-slate-50 pb-16">
      <section className="bg-primary-green">
        <div className="section-container px-5 pt-9 md:px-10 lg:px-20">
          <h1 className="notranslate text-[30px] font-bold leading-tight text-white md:text-[38px]">HewAgri AI</h1>
          <p className="mt-2 max-w-2xl text-[16px] text-emerald-50">Une feuille tachée, une poule abattue ? Envoyez une photo ou une courte vidéo : HewAgri AI indique la maladie probable et ce qu&apos;il faut faire.</p>
          <nav className="mt-7 flex gap-5 overflow-x-auto sm:gap-8" aria-label="HewAgri AI">
            {ONGLETS.map(([k, l]) => <button key={k} type="button" aria-current={onglet === k ? "page" : undefined} onClick={() => aller(k === "diagnostic" ? "" : `?onglet=${k}`)} className={`whitespace-nowrap border-b-[3px] pb-3 text-[15px] font-semibold ${onglet === k ? "border-white text-white" : "border-transparent text-emerald-100 hover:text-white"}`}>{l}</button>)}
          </nav>
        </div>
      </section>
      <div className="section-container space-y-8 px-5 pt-7 md:px-10 lg:px-20">
        {expiree && !isAuthenticated ? <Alerte titre="Votre session a expiré">Reconnectez-vous avec votre numéro et votre code PIN.</Alerte> : null}
        {erreurService && onglet === "diagnostic" ? <Alerte ton="rouge">{erreurService} <button className="ml-2 font-semibold underline" onClick={chargerS}>Réessayer</button></Alerte> : null}
        {onglet === "annuaire" ? <Annuaire fiches={fiches} erreur={erreurFiches} onRecharger={chargerF} connecte={isAuthenticated} onSession={session} />
          : onglet === "analyses" ? (isAuthenticated ? <MesAnalyses onOuvrir={(id) => aller(`?analyse=${id}`)} onSession={session} /> : connexion)
            : analyse ? (isAuthenticated ? <Resultat id={analyse} fiches={fiches} onSession={session} onNouvelle={() => aller("")} /> : connexion)
              : (
                <>
                  <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                    <section className={carte}><h2 className="mb-5 text-[20px] font-bold text-slate-900">Nouvelle analyse</h2><Capture service={service} connecte={isAuthenticated} onLancee={(a) => aller(`?analyse=${a.id}`)} onErreur={session} /></section>
                    <section className="px-1 text-[15px] text-slate-700 lg:pt-6">
                      <h2 className="text-[18px] font-bold text-slate-900">Pour un bon résultat</h2>
                      <ul className="mt-3 list-disc space-y-2 pl-5 marker:text-primary-green">
                        <li>Photographiez en plein jour, à 15 ou 20 cm, une seule plante ou un seul animal.</li>
                        <li>Pour une volaille qui boite ou respire mal, filmez 5 à 15 secondes.</li>
                        <li>Indiquez l&apos;espèce et depuis quand les signes sont apparus.</li>
                      </ul>
                      <p className="mt-5">HewAgri AI peut se tromper. Avant d&apos;acheter un traitement, demandez l&apos;avis d&apos;un agronome ou d&apos;un vétérinaire.</p>
                      {service ? <p className="mt-3">Vous disposez de {service.analyses_par_jour} analyses par jour.</p> : null}
                    </section>
                  </div>
                  <Guide />
                </>
              )}
      </div>
    </main>
  );
}
