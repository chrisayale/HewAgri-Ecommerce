"use client";

import Link from "next/link";
import { CalendarDaysIcon, ChevronDownIcon } from "@heroicons/react/24/outline";
import { PhotoProduit } from "@/components/Semences/CarteProduit";
import { prixFr } from "@/lib/annonces";
import { ConseilsCulture, Previsions, VarieteConseillee } from "@/lib/meteo";

const carte = "rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 md:p-7";
const pastille = (actif: boolean) => `rounded-xl px-3.5 py-2 text-[15px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-green ${actif ? "bg-primary-green text-white" : "bg-white text-slate-800 ring-1 ring-inset ring-slate-300 hover:bg-slate-100"}`;

/** Saison en cours, puis choix de la culture. */
export function ChoixCulture({ d, culture, conseils, onCulture }: { d: Previsions; culture: string; conseils: ConseilsCulture | null; onCulture: (c: string) => void }) {
  const { saison: s, cultures } = d, p = conseils?.periode;
  if (!s || !cultures?.length) return null;
  const groupes: [string, typeof cultures][] = [["Avec des conseils d'agronomes", cultures.filter((c) => c.validee)], ["Conseils généraux et variétés", cultures.filter((c) => !c.validee)]];
  return (
    <section className={carte} aria-labelledby="meteo-culture">
      <div className="flex flex-wrap items-start gap-x-10 gap-y-4 border-b border-slate-200 pb-5">
        <div className="flex gap-3">
          <CalendarDaysIcon className="mt-0.5 h-7 w-7 shrink-0 text-primary-green" aria-hidden />
          <div><p className="text-[14px] text-slate-600">Saison en cours</p><p className="text-[20px] font-bold leading-tight text-slate-900">{s.nom}</p><p className="mt-0.5 text-[15px] text-slate-700">{s.periode}</p></div>
        </div>
        {p ? (
          <div><p className="text-[14px] text-slate-600">{p.etat === "ouverte" ? "Semis en cours" : "Prochain semis"} : {conseils.culture.nom.toLowerCase()}</p><p className="text-[20px] font-bold leading-tight text-slate-900 first-letter:uppercase">{p.dit}</p><p className="mt-0.5 text-[15px] text-slate-700">{p.etat === "ouverte" ? "C'est le moment" : `Dans ${p.dans} jour${p.dans > 1 ? "s" : ""}`}</p></div>
        ) : null}
        {!s.validee ? <p className="max-w-md text-[14.5px] text-slate-600">Découpage des saisons A, B et C de l&apos;est du pays. Dans votre province, les pluies peuvent commencer à une autre date : demandez à un agronome.</p> : null}
      </div>
      <h2 id="meteo-culture" className="mt-5 text-[20px] font-bold text-slate-900">Quelle est votre culture ?</h2>
      <p className="mt-1 text-[15px] text-slate-600">Les conseils et les semences s&apos;adaptent à votre choix, au temps prévu et à votre altitude.</p>
      {groupes.map(([titre, l]) => (
        <div key={titre} role="group" aria-label={titre} className="mt-4">
          <p className="mb-2 text-[14px] text-slate-600">{titre}</p>
          <div className="flex flex-wrap gap-2">{l.map((c) => <button key={c.cle} type="button" aria-pressed={c.cle === culture} onClick={() => onCulture(c.cle === culture ? "" : c.cle)} className={pastille(c.cle === culture)}>{c.nom}</button>)}</div>
        </div>
      ))}
    </section>
  );
}

function UneVariete({ v, culture }: { v: VarieteConseillee; culture: string }) {
  const infos = [["Cycle", v.cycle], ["Rendement au champ", v.rendement], ["Sécheresse", v.secheresse && `résistance ${v.secheresse.toLowerCase()}`]].filter(([, x]) => x) as [string, string][];
  return (
    <li className="flex gap-4 py-4 sm:py-5">
      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100"><PhotoProduit p={{ famille: "semence", nom: `${culture} ${v.nom}` }} image={v.image || undefined} sizes="80px" /></div>
      <div className="min-w-0 flex-1">
        <h3 className="notranslate text-[16.5px] font-bold text-slate-900">{v.nom}{v.code ? <span className="ml-2 text-[14px] font-normal text-slate-600">{v.code}</span> : null}</h3>
        <p className="text-[14.5px] font-medium text-emerald-800">{v.raisons.length === 2 ? "Convient à votre province et à votre altitude" : v.raisons[0] === "province" ? "Cultivée dans votre province" : "Convient à votre altitude, province non précisée"}</p>
        {infos.length ? <dl className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-[14.5px]">{infos.map(([l, x]) => <div key={l} className="flex min-w-0 gap-1.5"><dt className="shrink-0 text-slate-600">{l} :</dt><dd className="min-w-0 break-words text-slate-900">{x}</dd></div>)}</dl> : null}
        <p className="mt-1.5 text-[14.5px]">
          {v.a_partir_de ? <span className="notranslate mr-3 font-bold text-slate-900">{prixFr(v.a_partir_de.prix, v.a_partir_de.devise)} pour {v.a_partir_de.conditionnement}</span> : null}
          {v.en_vente ? <Link href={`/semences/${v.slug}`} className="font-semibold text-primary-green underline-offset-2 hover:underline">{v.offres ? "Voir et acheter" : "Voir la fiche"}</Link> : <span className="text-slate-600">Pas encore vendue sur HewAgri</span>}
        </p>
      </div>
    </li>
  );
}

/** Variétés du catalogue national qui conviennent au lieu ; à défaut, le conseil de choix seul. */
export function SemencesCulture({ c, lieu }: { c: ConseilsCulture; lieu: string }) {
  const s = c.semences;
  return (
    <section className={carte} aria-labelledby="meteo-semences">
      <h2 id="meteo-semences" className="text-[20px] font-bold text-slate-900">Semences pour {c.culture.article} à <span className="notranslate">{lieu}</span></h2>
      {s.conseil ? <p className="mt-1.5 max-w-3xl text-[15.5px] text-slate-800">{s.conseil}</p> : null}
      {s.rows.length ? <ul className="mt-2 grid divide-y divide-slate-200 lg:grid-cols-2 lg:gap-x-10 lg:divide-y-0">{s.rows.map((v) => <UneVariete key={v.slug} v={v} culture={c.culture.nom} />)}</ul> : (
        <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-[15px] text-slate-700">
          {s.au_catalogue === null ? "Le catalogue des semences n'a pas répondu. Réessayez dans un instant." : s.au_catalogue === 0 ? "Le catalogue national n'a pas encore de variété pour cette culture. Demandez une semence certifiée à votre agronome ou au SENASEM." : "Aucune variété du catalogue national ne cite votre province ou votre altitude. Demandez conseil au SENASEM avant d'acheter."}
        </p>
      )}
      {s.rows.length ? <p className="mt-5 border-t border-slate-200 pt-4 text-[14px] text-slate-600">{s.total > s.rows.length ? `${s.rows.length} variétés sur ${s.total} qui conviennent. ` : ""}D&apos;après le catalogue national des variétés. Achetez une semence certifiée et vérifiez l&apos;étiquette.</p> : null}
    </section>
  );
}

export function GuideCulture({ c }: { c: ConseilsCulture }) {
  return (
    <section className={carte} aria-labelledby="meteo-guide">
      <h2 id="meteo-guide" className="text-[20px] font-bold text-slate-900">Cultiver {c.culture.article}, étape par étape</h2>
      <div className="mt-3 divide-y divide-slate-200">
        {c.guide.map((g, i) => (
          <details key={g.titre} open={i === 0} className="group py-1">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-3 text-[16.5px] font-bold text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-green [&::-webkit-details-marker]:hidden">{i + 1}. {g.titre}<ChevronDownIcon className="h-5 w-5 shrink-0 text-slate-500 transition group-open:rotate-180 motion-reduce:transition-none" aria-hidden /></summary>
            <ul className="mb-3 list-disc space-y-1.5 pl-5 text-[15.5px] text-slate-800">{g.points.map((x) => <li key={x}>{x}</li>)}</ul>
          </details>
        ))}
      </div>
      {c.source ? <p className="mt-4 border-t border-slate-200 pt-4 text-[14px] text-slate-600">{c.saison.validee ? c.source : c.source.replace("de la province", "du Nord-Kivu")}{c.saison.validee ? "" : " À adapter à votre région."}</p> : null}
    </section>
  );
}
