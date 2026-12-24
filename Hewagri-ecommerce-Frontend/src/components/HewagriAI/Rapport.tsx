"use client";

import { useState } from "react";
import { ExclamationTriangleIcon, MapPinIcon, PaperAirplaneIcon, PhoneIcon } from "@heroicons/react/24/outline";
import { Alerte, Bouton, dateFr } from "@/components/Banque/ui";
import { champ } from "@/components/Annonces/champs";
import { CustomImage } from "@/components/shared";
import { AnalyseDetail, distanceKm, EtatSante, Expert, Fiches, poserQuestion, position, Question } from "@/lib/hewagriai";
import { resolveImageUrl } from "@/utils/resolveImageUrl";

export const ETATS: Record<EtatSante, { l: string; c: string }> = {
  sain: { l: "Sain", c: "bg-emerald-100 text-emerald-800" }, surveillance: { l: "À surveiller", c: "bg-amber-100 text-amber-900" },
  malade: { l: "Malade", c: "bg-red-100 text-red-800" }, critique: { l: "État critique", c: "bg-red-700 text-white" },
};
const URGENCES = { faible: "Faible", modere: "Modérée", eleve: "Élevée", urgence_veterinaire: "Vétérinaire, sans attendre" };
const RISQUES = { aucun: "Aucun", faible: "Faible", modere: "Modéré", eleve: "Élevé" };
const nettoyer = (t: string) => t.replace(/\*\*?/g, "");

const Liste = ({ titre, lignes, numerotee }: { titre: string; lignes: string[]; numerotee?: boolean }) => lignes.length ? (
  <section>
    <h3 className="text-[17px] font-bold text-slate-900">{titre}</h3>
    {numerotee ? <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-[15px] text-slate-700 marker:font-bold marker:text-primary-green">{lignes.map((x, i) => <li key={i} className="pl-1">{x}</li>)}</ol>
      : <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] text-slate-700 marker:text-slate-400">{lignes.map((x, i) => <li key={i} className="pl-1">{x}</li>)}</ul>}
  </section>
) : null;

const Jauge = ({ libelle, valeur }: { libelle: string; valeur: number }) => (
  <div>
    <div className="flex justify-between text-[14px] text-slate-700"><span>{libelle}</span><span className="font-semibold tabular-nums text-slate-900">{valeur} %</span></div>
    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-primary-green" style={{ width: `${valeur}%` }} /></div>
  </div>
);

export const Appeler = ({ e }: { e: Expert }) => (
  <a href={`tel:${e.phone}`} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-[14px] font-semibold text-primary-green ring-1 ring-inset ring-emerald-300 hover:bg-emerald-50"><PhoneIcon className="h-4 w-4" /><span className="notranslate">{e.phone}</span></a>
);

/** Contacts utiles pour ce sujet ; triés par distance quand la personne donne sa position. */
function Contacts({ experts, volaille }: { experts: Expert[]; volaille: boolean }) {
  const [ici, setIci] = useState<{ lat: number; lng: number } | null>(null);
  const [erreur, setErreur] = useState("");
  const dist = (e: Expert) => (ici && e.gps_latitude !== null && e.gps_longitude !== null ? distanceKm(ici, e.gps_latitude, e.gps_longitude) : null);
  const utiles = experts.filter((e) => e.type === "pharmacie" || e.type === (volaille ? "veterinaire" : "agronome"))
    .sort((a, b) => Number(a.type === "pharmacie") - Number(b.type === "pharmacie") || 0).sort((a, b) => (ici ? (dist(a) ?? 1e9) - (dist(b) ?? 1e9) : 0)).slice(0, 4);
  if (!utiles.length) return null;
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[17px] font-bold text-slate-900">Qui contacter</h3>
        {!ici ? <button type="button" onClick={() => { setErreur(""); position().then(setIci).catch((e) => setErreur(e.message)); }} className="inline-flex items-center gap-1 text-[14px] font-semibold text-primary-green underline underline-offset-4"><MapPinIcon className="h-4 w-4" />Trier par distance</button> : null}
      </div>
      {erreur ? <p className="mt-1 text-[14px] text-red-700">{erreur}</p> : null}
      <ul className="mt-2 divide-y divide-slate-200">
        {utiles.map((e) => { const d = dist(e); return (
          <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0"><p className="text-[15px] font-semibold text-slate-900">{e.nom}</p><p className="text-[14px] text-slate-600">{e.libelle_type}, {e.adresse}{d !== null ? ` (à ${d < 10 ? d.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) : Math.round(d)} km)` : ""}</p></div>
            <Appeler e={e} />
          </li>
        ); })}
      </ul>
    </section>
  );
}

function Questions({ id, initiales, onSession }: { id: number; initiales: Question[]; onSession: () => void }) {
  const [liste, setListe] = useState(initiales);
  const [texte, setTexte] = useState("");
  const [envoi, setEnvoi] = useState("");
  const [erreur, setErreur] = useState("");
  const envoyer = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const q = texte.trim();
    if (q.length < 2 || envoi) return;
    setEnvoi(q); setErreur("");
    try { const r = await poserQuestion(id, q); setListe((l) => [...l, r]); setTexte(""); } catch (e: any) { if (e.code === 401) onSession(); else setErreur(e.message); } finally { setEnvoi(""); }
  };
  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 md:p-7">
      <h2 className="text-[18px] font-bold text-slate-900">Poser une question</h2>
      <div className="mt-3 space-y-4" aria-live="polite">
        {liste.map((m) => (
          <div key={m.id} className="space-y-2">
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-emerald-50 px-4 py-2.5 text-[15px] text-slate-900">{m.question}</p>
            <p className="w-fit max-w-[92%] whitespace-pre-line rounded-2xl rounded-bl-md bg-slate-100 px-4 py-2.5 text-[15px] text-slate-800">{nettoyer(m.reponse)}</p>
          </div>
        ))}
        {envoi ? <div className="space-y-2"><p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-emerald-50 px-4 py-2.5 text-[15px] text-slate-900">{envoi}</p><p className="text-[14px] text-slate-500">Réponse en cours…</p></div> : null}
      </div>
      {erreur ? <div className="mt-3" role="alert"><Alerte ton="rouge">{erreur}</Alerte></div> : null}
      <form onSubmit={envoyer} className="mt-4 flex gap-2">
        <input aria-label="Votre question" className={champ} maxLength={600} value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Ex. puis-je encore vendre la récolte ?" />
        <Bouton type="submit" variante="primaire" className="shrink-0 px-4" disabled={!!envoi || texte.trim().length < 2}><PaperAirplaneIcon className="h-5 w-5" /><span className="sr-only sm:not-sr-only">Envoyer</span></Bouton>
      </form>
    </section>
  );
}

export default function Rapport({ a, fiches, onSession }: { a: AnalyseDetail; fiches: Fiches | null; onSession: () => void }) {
  const r = a.rapport!;
  const inconnu = r.categorie === "inconnu", volaille = r.categorie === "volaille";
  const vendeur = (id: number | null) => { const t = id ? fiches?.traitements.find((x) => x.id === id) : null; return { t, e: t?.id_expert ? fiches?.experts.find((x) => x.id === t.id_expert) : undefined }; };
  return (
    <div className="space-y-6">
      <article className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
        <div className="grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="relative min-h-[220px] bg-slate-100">
            {a.image ? <CustomImage src={resolveImageUrl(a.image)} alt={r.espece} fill sizes="(max-width: 768px) 100vw, 40vw" className="object-cover" /> : <span className="absolute inset-0 grid place-items-center text-[14px] text-slate-500">Vidéo analysée</span>}
          </div>
          <div className="p-5 md:p-7">
            <div className="flex flex-wrap items-center gap-2 text-[14px] text-slate-600">
              {!inconnu ? <span className={`rounded-lg px-2.5 py-1 text-[13.5px] font-bold ${ETATS[r.etat].c}`}>{ETATS[r.etat].l}</span> : null}
              <span>{dateFr(a.createdAt, true)}</span>
            </div>
            <h2 className="mt-3 text-[24px] font-bold leading-tight text-slate-900 md:text-[28px]">{inconnu ? "Sujet non reconnu" : r.diagnostic}</h2>
            {!inconnu ? <p className="mt-1 text-[15px] text-slate-600">{r.espece}{r.nom_scientifique ? <>, <i className="notranslate">{r.nom_scientifique}</i></> : null}</p> : null}
            <p className="mt-3 text-[15.5px] leading-relaxed text-slate-800">{r.resume}</p>
            {!inconnu ? (
              <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-slate-200 pt-4 text-[14px]">
                {[["Confiance", `${r.confiance} %`], ["Urgence", URGENCES[r.urgence]], ["Contagion", RISQUES[r.contagion]]].map(([l, v]) => <div key={l}><dt className="text-slate-500">{l}</dt><dd className="font-bold text-slate-900">{v}</dd></div>)}
              </dl>
            ) : null}
          </div>
        </div>
      </article>

      {r.urgence === "urgence_veterinaire" ? <div role="alert"><Alerte ton="rouge" titre="Appelez un vétérinaire sans attendre">Isolez les volailles touchées, ne les vendez pas et ne les consommez pas avant son avis.</Alerte></div> : null}
      {!inconnu && (r.confiance < 60 || r.mesures.nettete < 50) ? <Alerte titre="Résultat à confirmer">L&apos;image ne suffit pas pour être sûr. Reprenez une photo nette, de près et à la lumière du jour, ou demandez l&apos;avis d&apos;un expert.</Alerte> : null}

      {!inconnu ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="space-y-7 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 md:p-7">
            <Liste titre="À faire tout de suite" lignes={r.actions_immediates} numerotee />
            <Liste titre="Soins" lignes={r.soins} />
            {r.traitements.length ? (
              <section>
                <h3 className="text-[17px] font-bold text-slate-900">Traitements</h3>
                <ul className="mt-2 divide-y divide-slate-200">
                  {r.traitements.map((t, i) => { const { t: f, e } = vendeur(t.id_catalogue); return (
                    <li key={i} className="space-y-1.5 py-4 text-[15px] text-slate-700 first:pt-1">
                      <p className="font-bold text-slate-900">{t.nom}{t.matiere_active && t.matiere_active !== t.nom ? <span className="font-normal text-slate-600"> ({t.matiere_active})</span> : null}</p>
                      <p className={`text-[14px] font-semibold ${t.id_catalogue ? "text-emerald-700" : "text-amber-800"}`}>{t.id_catalogue ? `Produit vérifié par HewAgri${f && !f.en_stock ? ", en rupture de stock" : ""}` : "Hors catalogue HewAgri : faites confirmer le produit et la dose par un expert"}</p>
                      {t.raison ? <p>{t.raison}</p> : null}
                      <p className="whitespace-pre-line"><b className="text-slate-900">Mode d&apos;emploi :</b> {t.mode_emploi}</p>
                      {t.precautions ? <p className="flex gap-1.5 whitespace-pre-line"><ExclamationTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" /><span>{t.precautions}</span></p> : null}
                      {e ? <div className="flex flex-wrap items-center gap-3 pt-1"><span>En vente chez <b className="text-slate-900">{e.nom}</b>, {e.adresse}{f?.conditionnement ? ` (${f.conditionnement})` : ""}</span><Appeler e={e} /></div> : null}
                    </li>
                  ); })}
                </ul>
              </section>
            ) : null}
            <Liste titre="Pour l'éviter la prochaine fois" lignes={r.prevention} />
          </div>
          <div className="space-y-7 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 md:p-7">
            <Liste titre="Signes observés" lignes={r.symptomes} />
            {r.observations_video.length ? <section><h3 className="text-[17px] font-bold text-slate-900">Dans la vidéo</h3><ul className="mt-2 space-y-1.5 text-[15px] text-slate-700">{r.observations_video.map((o, i) => <li key={i} className="flex gap-3"><b className="tabular-nums text-slate-900">{o.instant || "—"}</b><span>{o.observation}</span></li>)}</ul></section> : null}
            <section className="space-y-3"><h3 className="text-[17px] font-bold text-slate-900">Estimations</h3><Jauge libelle="Sévérité" valeur={r.mesures.severite} /><Jauge libelle="Risque de propagation" valeur={r.mesures.propagation} /><Jauge libelle="Chances de rétablissement" valeur={r.mesures.retablissement} /><Jauge libelle="Netteté de l'image" valeur={r.mesures.nettete} /></section>
            {r.autres_hypotheses.length ? <section><h3 className="text-[17px] font-bold text-slate-900">Autres possibilités</h3><ul className="mt-2 space-y-3 text-[15px] text-slate-700">{r.autres_hypotheses.map((h, i) => <li key={i}><p className="font-semibold text-slate-900">{h.nom} <span className="font-normal tabular-nums text-slate-600">({h.probabilite} %)</span></p><p>{h.signe_distinctif}</p></li>)}</ul></section> : null}
            {fiches ? <Contacts experts={fiches.experts} volaille={volaille} /> : null}
          </div>
        </div>
      ) : null}
      <p className="text-[14px] text-slate-600">{r.avertissement}</p>
      <Questions key={a.id} id={a.id} initiales={a.questions} onSession={onSession} />
    </div>
  );
}
