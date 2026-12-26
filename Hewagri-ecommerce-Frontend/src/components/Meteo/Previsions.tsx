"use client";

import Link from "next/link";
import { CheckCircleIcon, ExclamationTriangleIcon, MegaphoneIcon, XCircleIcon } from "@heroicons/react/24/solid";
import { WiCloudy, WiDayCloudy, WiDaySunny, WiFog, WiNightAltCloudy, WiNightClear, WiRain, WiShowers, WiThunderstorm } from "react-icons/wi";
import { Avis, Ciel, Conseil, ConseilsCulture, Jour, mm, nomJour, Previsions as Donnees } from "@/lib/meteo";
import { dateFr } from "@/components/Banque/ui";
import { ChoixCulture, GuideCulture, SemencesCulture } from "./Culture";

const carte = "rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 md:p-7";
const ICONES: Record<Ciel, typeof WiRain> = { orage: WiThunderstorm, forte_pluie: WiRain, pluie: WiRain, averses: WiShowers, brouillard: WiFog, couvert: WiCloudy, eclaircies: WiDayCloudy, soleil: WiDaySunny };
const TEINTES: Record<Ciel, string> = { orage: "text-violet-700", forte_pluie: "text-sky-800", pluie: "text-sky-700", averses: "text-sky-600", brouillard: "text-slate-500", couvert: "text-slate-500", eclaircies: "text-amber-600", soleil: "text-amber-500" };
const estNuit = (h: number) => h < 6 || h >= 18;
const IconeCiel = ({ ciel, nuit, className }: { ciel: Ciel; nuit?: boolean; className: string }) => {
  const clair = ciel === "soleil" || ciel === "eclaircies", I = nuit && clair ? (ciel === "soleil" ? WiNightClear : WiNightAltCloudy) : ICONES[ciel];
  return <I className={`${className} ${nuit && clair ? "text-indigo-700" : TEINTES[ciel]} shrink-0`} aria-hidden />;
};

const AVIS: Record<Avis, { l: string; c: string; I: typeof CheckCircleIcon }> = {
  favorable: { l: "Favorable", c: "text-emerald-800", I: CheckCircleIcon }, prudence: { l: "Prudence", c: "text-amber-800", I: ExclamationTriangleIcon }, defavorable: { l: "Défavorable", c: "text-rose-800", I: XCircleIcon },
};
/** « Défavorable » ne dit rien d'un arrosage : chaque conseil a ses propres mots. */
const MOTS: Record<string, Partial<Record<Avis, string>>> = {
  eau: { favorable: "Pas nécessaire", prudence: "À prévoir", defavorable: "Nécessaire" }, maladies: { favorable: "Risque faible", prudence: "Risque élevé" }, traitement: { defavorable: "Attendez" }, semis: { defavorable: "Attendez" }, engrais: { defavorable: "Attendez" }, recolte: { defavorable: "Attendez" }, climat: { favorable: "Convient", prudence: "À vérifier" },
};

function UnConseil({ c, aujourdhui }: { c: Conseil; aujourdhui: string }) {
  const a = AVIS[c.avis];
  return (
    <li className="py-5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1"><h3 className="text-[16.5px] font-bold text-slate-900">{c.titre}</h3><p className={`inline-flex items-center gap-1.5 text-[14.5px] font-semibold ${a.c}`}><a.I className="h-5 w-5" aria-hidden />{MOTS[c.cle]?.[c.avis] || a.l}</p></div>
      <p className="mt-1 text-[15.5px] text-slate-800">{c.resume}</p>
      {c.creneaux?.length ? <ul className="mt-2 flex flex-wrap gap-2">{c.creneaux.map((k) => <li key={`${k.date}${k.de}`} className="rounded-lg bg-emerald-50 px-3 py-1.5 text-[14.5px] font-semibold text-emerald-900">{nomJour(k.date, aujourdhui)}, {k.de} h à {k.a} h</li>)}</ul> : null}
      <p className="mt-1.5 text-[14.5px] text-slate-600">{c.detail}</p>
    </li>
  );
}

/** Barre de pluie : même échelle pour tous les jours (30 mm au moins, pour qu'une bruine reste petite). */
function LigneJour({ j, aujourdhui, echelle, libelle }: { j: Jour; aujourdhui: string; echelle: number; libelle: string }) {
  return (
    <li className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-3 sm:grid-cols-[2.25rem_minmax(0,11rem)_minmax(0,1fr)_5.5rem]">
      <IconeCiel ciel={j.ciel} className="h-9 w-9" />
      <div className="min-w-0"><p className="text-[15.5px] font-semibold text-slate-900">{nomJour(j.date, aujourdhui)}</p><p className="text-[14px] text-slate-600">{libelle}{j.date === aujourdhui && !j.complet ? ", d'ici ce soir" : ""}</p></div>
      <div className="col-span-2 col-start-2 row-start-2 flex items-center gap-3 sm:col-span-1 sm:col-start-3 sm:row-start-1">
        <span className="h-2 flex-1 rounded bg-slate-100" aria-hidden><span className="block h-2 rounded bg-sky-600" style={{ width: `${Math.min(100, (j.pluie / echelle) * 100)}%` }} /></span>
        <span className="w-16 text-right text-[14.5px] tabular-nums text-slate-700"><span className="sr-only">Pluie : </span>{mm(j.pluie)}</span>
      </div>
      <p className="text-right text-[15.5px] tabular-nums text-slate-600"><span className="font-bold text-slate-900"><span className="sr-only">Maximum </span>{j.max}°</span> <span className="sr-only">minimum </span>{j.min}°</p>
    </li>
  );
}

export default function Previsions({ d, culture, conseils, erreurCulture, onCulture, onReessayer }: { d: Donnees; culture: string; conseils: ConseilsCulture | null; erreurCulture: string; onCulture: (c: string) => void; onReessayer: () => void }) {
  const { lieu, maintenant: m, jours, heures } = d, aujourdhui = jours[0]?.date || m?.date || "";
  const dire = (c: Ciel, h: number) => (c === "soleil" && estNuit(h) ? "Ciel clair" : d.libelles[c]);
  const enPhrase = (l: string[]) => l.map((x, i) => (i ? nomJour(x, aujourdhui).toLowerCase() : nomJour(x, aujourdhui))).join(", ");
  const echelle = Math.max(30, ...jours.map((j) => j.pluie)), pic = Math.max(5, ...heures.map((h) => h.pluie)), semences = lieu.province === "province-orientale" ? null : lieu.province;
  return (
    <div className="space-y-6">
      <section className={`${carte} flex flex-wrap items-center justify-between gap-x-10 gap-y-5`} aria-labelledby="meteo-lieu">
        <div className="min-w-0">
          <h2 id="meteo-lieu" className="notranslate text-[24px] font-bold text-slate-900">{lieu.nom}</h2>
          <p className="mt-0.5 text-[15px] text-slate-600"><span className="notranslate">{lieu.detail}</span>{lieu.altitude !== null ? `${lieu.detail ? ", " : ""}${Math.round(lieu.altitude)} m d'altitude` : ""}</p>
        </div>
        {m ? (
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <div className="flex items-center gap-3"><IconeCiel ciel={m.ciel} nuit={estNuit(m.heure)} className="h-16 w-16" /><div><p className="text-[36px] font-bold leading-none text-slate-900">{m.temp} °C</p><p className="mt-1 text-[15px] text-slate-700">{dire(m.ciel, m.heure)} en ce moment</p></div></div>
            <dl className="flex gap-6 text-[15px]">{[["Pluie", mm(m.pluie)], ["Vent", `${m.vent} km/h`], ["Humidité", `${m.hr} %`]].map(([l, v]) => <div key={l}><dt className="text-[14px] text-slate-600">{l}</dt><dd className="font-semibold text-slate-900">{v}</dd></div>)}</dl>
          </div>
        ) : null}
      </section>

      {d.messages?.length ? (
        <section aria-label="Messages de HewAgri" className="space-y-2">
          {d.messages.map((x) => (
            <div key={x.id} className={`flex gap-3 rounded-xl px-4 py-3 ring-1 ring-inset ${x.niveau === "danger" ? "bg-rose-50 text-rose-950 ring-rose-200" : x.niveau === "attention" ? "bg-amber-50 text-amber-950 ring-amber-200" : "bg-sky-50 text-sky-950 ring-sky-200"}`}>
              <MegaphoneIcon className={`h-6 w-6 shrink-0 ${x.niveau === "danger" ? "text-rose-700" : x.niveau === "attention" ? "text-amber-700" : "text-sky-700"}`} aria-hidden />
              <div className="min-w-0"><p className="text-[14px]">Message de HewAgri</p><p className="text-[15.5px] font-bold">{x.titre}</p><p className="whitespace-pre-line break-words text-[15px]">{x.message}</p></div>
            </div>
          ))}
        </section>
      ) : null}

      {d.alertes.length ? (
        <section aria-label="Alertes" className="space-y-2">
          {d.alertes.map((a, i) => (
            <div key={i} className={`flex gap-3 rounded-xl px-4 py-3 ring-1 ring-inset ${a.niveau === "danger" ? "bg-rose-50 text-rose-950 ring-rose-200" : "bg-amber-50 text-amber-950 ring-amber-200"}`}>
              <ExclamationTriangleIcon className={`h-6 w-6 shrink-0 ${a.niveau === "danger" ? "text-rose-700" : "text-amber-700"}`} aria-hidden />
              <div><p className="text-[15.5px] font-bold">{a.titre}</p>{a.dates.length ? <p className="text-[15px] font-semibold">{enPhrase(a.dates)}</p> : null}<p className="text-[15px]">{a.conseil}</p></div>
            </div>
          ))}
        </section>
      ) : null}

      <ChoixCulture d={d} culture={culture} conseils={conseils} onCulture={onCulture} />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className={carte} aria-busy={Boolean(culture && !conseils && !erreurCulture)}>
          <h2 className="mb-5 text-[20px] font-bold text-slate-900">Que faire au champ{conseils ? <> pour {conseils.culture.article}</> : null}</h2>
          {culture && erreurCulture ? <p role="alert" className="mb-5 rounded-xl bg-amber-50 px-4 py-3 text-[15px] text-amber-950 ring-1 ring-inset ring-amber-200">{erreurCulture} Voici les conseils généraux. <button type="button" onClick={onReessayer} className="font-semibold underline">Réessayer</button></p> : null}
          {culture && !conseils && !erreurCulture
            ? <div role="status" className="space-y-4"><span className="sr-only">Chargement des conseils</span>{[0, 1, 2, 3].map((i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none" />)}</div>
            : <ul className="divide-y divide-slate-200">{(conseils?.conseils || d.conseils).map((c) => <UnConseil key={c.cle} c={c} aujourdhui={aujourdhui} />)}</ul>}
          <p className="mt-5 border-t border-slate-200 pt-4 text-[14px] text-slate-600">Conseils calculés à partir des prévisions. Regardez aussi votre sol, et demandez à votre agronome en cas de doute.</p>
        </section>
        <section className={carte}>
          <h2 className="text-[20px] font-bold text-slate-900">Les prochains jours</h2>
          <p className="mt-1 text-[14.5px] text-slate-600">Pluie en millimètres : 1 mm, c&apos;est 1 litre d&apos;eau par mètre carré. Au-delà de 5 jours, la prévision est moins sûre.</p>
          <ul className="mt-2 divide-y divide-slate-200">{jours.map((j) => <LigneJour key={j.date} j={j} aujourdhui={aujourdhui} echelle={echelle} libelle={d.libelles[j.ciel]} />)}</ul>
        </section>
      </div>

      {conseils ? <SemencesCulture c={conseils} lieu={lieu.nom} /> : null}
      {conseils?.guide.length ? <GuideCulture c={conseils} /> : null}

      {heures.length ? (
        <section className={carte}>
          <h2 className="text-[20px] font-bold text-slate-900">Heure par heure</h2>
          <p className="mt-1 text-[14.5px] text-slate-600">Température, pluie en mm et vent en km/h, à l&apos;heure du lieu.</p>
          <div className="relative mt-4 overflow-x-auto pb-2" tabIndex={0} role="region" aria-label="Prévisions heure par heure">
            <ol className="flex w-max gap-0.5">
              {heures.map((h, i) => (
                <li key={`${h.date}${h.heure}`} className={`w-14 text-center text-[14px] ${i && h.heure === 0 ? "border-l border-slate-300" : ""}`}>
                  <p className="h-5 whitespace-nowrap text-left text-[13.5px] font-semibold text-slate-900">{i === 0 || h.heure === 0 ? <span className="pl-2">{nomJour(h.date, aujourdhui)}</span> : null}</p>
                  <p className="mt-1 text-slate-600">{h.heure} h</p>
                  <IconeCiel ciel={h.ciel} nuit={estNuit(h.heure)} className="mx-auto h-8 w-8" /><span className="sr-only">{dire(h.ciel, h.heure)}</span>
                  <p className="font-bold text-slate-900">{h.temp}°</p>
                  <div className="mx-auto mt-1 flex h-12 w-6 items-end border-b border-slate-300" aria-hidden><span className="block w-full rounded-t bg-sky-600" style={{ height: `${(h.pluie / pic) * 100}%` }} /></div>
                  <p className="mt-1 tabular-nums text-slate-700"><span className="sr-only">Pluie </span>{h.pluie ? h.pluie.toLocaleString("fr-FR") : "0"}</p>
                  <p className="tabular-nums text-slate-500"><span className="sr-only">Vent </span>{h.vent}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-4 text-[14px] text-slate-600">
        <p>Prévisions de <a className="font-semibold underline" href="https://api.met.no/" target="_blank" rel="noopener noreferrer">MET Norway</a>, sous licence <a className="underline" href="https://creativecommons.org/licenses/by/4.0/deed.fr" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>, regroupées par jour par HewAgri.{d.publiee_le ? ` Mises à jour le ${dateFr(d.publiee_le, true)}.` : ""}</p>
        <Link href={semences ? `/semences?famille=semence&aire=${semences}` : "/semences"} className="text-[15px] font-semibold text-primary-green hover:underline">Voir les semences pour cette zone</Link>
      </div>
    </div>
  );
}
