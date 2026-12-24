"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Dialog, DialogPanel, DialogTitle } from "@headlessui/react";
import { MagnifyingGlassIcon, MapPinIcon, PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import ConnexionTelephonePin from "@/components/Login/ConnexionTelephonePin";
import { Alerte, Bouton } from "@/components/Banque/ui";
import { Case, Champ, champ, Choix } from "@/components/Annonces/champs";
import { chargerMesFiches, distanceKm, Expert, Fiches, Genre, MesFiches, position, proposerFiche, Suivi } from "@/lib/hewagriai";
import { Appeler } from "./Rapport";

const norm = (s: any) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const TYPES = { agronome: "Agronome", veterinaire: "Vétérinaire", pharmacie: "Pharmacie agro-vétérinaire" };
const CATEGORIES = { plante: "Plante", volaille: "Volaille", mixte: "Plante et volaille" };
const STATUTS: Record<Suivi["statut"], { l: string; c: string }> = {
  en_attente: { l: "En cours de validation", c: "bg-amber-100 text-amber-900" }, validee: { l: "Visible sur le site", c: "bg-emerald-100 text-emerald-800" }, rejetee: { l: "Refusée", c: "bg-red-100 text-red-800" },
};
const select = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[14px] text-slate-800 outline-none focus:border-primary-green focus:ring-4 focus:ring-emerald-100 sm:w-auto";

function Formulaire({ genre, fiche, pointsDeVente, onFini, onSession }: { genre: Genre; fiche: any | null; pointsDeVente: Expert[]; onFini: () => void; onSession: () => void }) {
  const [f, setF] = useState<Record<string, any>>(fiche || { en_stock: true });
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const maj = (k: string) => (e: any) => setF((x) => ({ ...x, [k]: e.target.value }));
  const entree = (k: string, label: string, options: any = {}) => <Champ label={label}><input className={champ} value={f[k] ?? ""} onChange={maj(k)} {...options} /></Champ>;
  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (envoi) return;
    setEnvoi(true); setErreur("");
    try { await proposerFiche(genre, f, fiche?.id); onFini(); } catch (x: any) { if (x.code === 401) onSession(); else setErreur(x.message); } finally { setEnvoi(false); }
  };
  return (
    <form onSubmit={envoyer} className="mt-5 space-y-4">
      {genre === "experts" ? (
        <>
          <Champ label="Activité"><Choix valeur={f.type || ""} options={TYPES} vide="Choisir" onChange={(v) => setF({ ...f, type: v })} /></Champ>
          {entree("nom", "Nom de la personne ou de la pharmacie", { required: true, maxLength: 120 })}
          {entree("phone", "Téléphone", { required: true, type: "tel", placeholder: "0991234567" })}
          {entree("adresse", "Adresse ou ville", { required: true, maxLength: 200 })}
          <div className="flex flex-wrap items-center gap-3 text-[14px] text-slate-600">
            <Bouton onClick={() => { setErreur(""); position().then((p) => setF((x) => ({ ...x, gps_latitude: p.lat.toFixed(6), gps_longitude: p.lng.toFixed(6) }))).catch((x) => setErreur(x.message)); }}><MapPinIcon className="h-4 w-4" />Ajouter ma position</Bouton>
            {f.gps_latitude ? <span className="notranslate tabular-nums">{Number(f.gps_latitude).toFixed(4)}, {Number(f.gps_longitude).toFixed(4)}</span> : <span>Facultatif, pour être trouvé par distance.</span>}
          </div>
          {entree("specialites", "Spécialités (facultatif)", { maxLength: 400 })}
          {entree("horaires", "Horaires (facultatif)", { maxLength: 120, placeholder: "Ex. lundi à samedi, 8 h à 17 h" })}
        </>
      ) : (
        <>
          {entree("nom", "Nom du produit", { required: true, maxLength: 140 })}
          <Champ label="Pour"><Choix valeur={f.categorie || ""} options={CATEGORIES} vide="Choisir" onChange={(v) => setF({ ...f, categorie: v })} /></Champ>
          {entree("matiere_active", "Matière active", { required: true, maxLength: 200 })}
          {entree("cibles", "Maladies ou ravageurs visés", { required: true, maxLength: 400 })}
          <Champ label="Mode d'emploi et dose"><textarea className={`${champ} min-h-24`} required maxLength={1500} value={f.mode_emploi ?? ""} onChange={maj("mode_emploi")} /></Champ>
          <Champ label="Précautions et délai avant récolte ou consommation"><textarea className={`${champ} min-h-20`} required maxLength={800} value={f.precautions ?? ""} onChange={maj("precautions")} /></Champ>
          <div className="grid gap-4 sm:grid-cols-2">{entree("homologation", "N° d'homologation (facultatif)", { maxLength: 80 })}{entree("conditionnement", "Format et prix (facultatif)", { maxLength: 120, placeholder: "Ex. sachet 100 g, 5 USD" })}</div>
          {pointsDeVente.length ? <Champ label="Point de vente (facultatif)"><Choix valeur={f.id_expert ? String(f.id_expert) : ""} options={Object.fromEntries(pointsDeVente.map((e) => [String(e.id), `${e.nom}, ${e.adresse}`]))} onChange={(v) => setF({ ...f, id_expert: v })} /></Champ> : null}
          <Case coche={f.en_stock !== false} onChange={(v) => setF({ ...f, en_stock: v })}>En stock</Case>
        </>
      )}
      {erreur ? <div role="alert"><Alerte ton="rouge">{erreur}</Alerte></div> : null}
      <Bouton type="submit" variante="primaire" className="w-full py-3.5 text-[15px]" disabled={envoi}>{envoi ? "Envoi…" : "Envoyer pour validation"}</Bouton>
    </form>
  );
}

export default function Annuaire({ fiches, erreur, onRecharger, connecte, onSession }: { fiches: Fiches | null; erreur: string; onRecharger: () => void; connecte: boolean; onSession: () => void }) {
  const [genre, setGenre] = useState<Genre>("experts");
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [ici, setIci] = useState<{ lat: number; lng: number } | null>(null);
  const [erreurGps, setErreurGps] = useState("");
  const [ouvert, setOuvert] = useState<{ fiche: any | null } | null>(null);
  const [mes, setMes] = useState<MesFiches | null>(null);
  const [merci, setMerci] = useState(false);

  const chargerMes = useCallback(() => { if (connecte) chargerMesFiches().then(setMes).catch((e) => { if (e.code === 401) onSession(); }); else setMes(null); }, [connecte, onSession]);
  useEffect(() => { chargerMes(); }, [chargerMes]);
  const changer = (g: Genre) => { setGenre(g); setType(""); setQ(""); setMerci(false); };

  const dist = useCallback((e: Expert) => (ici && e.gps_latitude !== null && e.gps_longitude !== null ? distanceKm(ici, e.gps_latitude, e.gps_longitude) : null), [ici]);
  const experts = useMemo(() => (fiches?.experts || []).filter((e) => (!type || e.type === type) && (!q || norm([e.nom, e.organisation, e.adresse, e.specialites].join(" ")).includes(norm(q)))).sort((a, b) => (ici ? (dist(a) ?? 1e9) - (dist(b) ?? 1e9) : 0)), [fiches, type, q, ici, dist]);
  const traitements = useMemo(() => (fiches?.traitements || []).filter((t) => (!type || t.categorie === type || t.categorie === "mixte") && (!q || norm([t.nom, t.matiere_active, t.cibles, t.fabricant].join(" ")).includes(norm(q)))), [fiches, type, q]);
  const miennes: any[] = mes?.[genre] || [];
  const mesPoints = Array.from(new Map([...(mes?.experts.filter((e) => e.statut !== "rejetee") || []), ...(fiches?.experts || [])].filter((e) => e.type === "pharmacie").map((e) => [e.id, e as Expert])).values());
  const total = genre === "experts" ? fiches?.experts.length : fiches?.traitements.length;
  const affiches = genre === "experts" ? experts.length : traitements.length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-xl bg-slate-200/70 p-1" role="tablist" aria-label="Annuaire">
          {([["experts", "Experts"], ["traitements", "Traitements"]] as [Genre, string][]).map(([g, l]) => <button key={g} type="button" role="tab" aria-selected={genre === g} onClick={() => changer(g)} className={`rounded-lg px-4 py-2 text-[14px] font-semibold ${genre === g ? "bg-white text-primary-green shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>{l}</button>)}
        </div>
        <Bouton onClick={() => { setMerci(false); setOuvert({ fiche: null }); }}><PlusIcon className="h-4 w-4" />{genre === "experts" ? "Ajouter un expert ou une pharmacie" : "Ajouter un traitement"}</Bouton>
      </div>
      {merci ? <Alerte ton="vert" titre="Fiche envoyée">Elle apparaîtra sur le site dès que HewAgri l&apos;aura validée.</Alerte> : null}

      {miennes.length ? (
        <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <h2 className="text-[16px] font-bold text-slate-900">Mes fiches</h2>
          <ul className="mt-2 divide-y divide-slate-200">{miennes.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-[14.5px]">
              <div><b className="text-slate-900">{x.nom}</b> <span className={`ml-1 inline-block rounded-lg px-2 py-0.5 text-[13px] font-semibold ${STATUTS[x.statut as Suivi["statut"]].c}`}>{STATUTS[x.statut as Suivi["statut"]].l}</span>{x.statut === "rejetee" && x.motif_rejet ? <p className="mt-1 text-red-800">Motif : {x.motif_rejet}</p> : null}</div>
              <Bouton onClick={() => { setMerci(false); setOuvert({ fiche: x }); }}>Modifier</Bouton>
            </li>))}</ul>
        </section>
      ) : null}

      {total ? (
        <div className="flex flex-wrap gap-2">
          <label className="relative min-w-[200px] flex-1"><span className="sr-only">Rechercher</span><MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" /><input className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-[14px] outline-none focus:border-primary-green focus:ring-4 focus:ring-emerald-100" value={q} onChange={(e) => setQ(e.target.value)} placeholder={genre === "experts" ? "Nom, ville, spécialité" : "Produit, matière active, maladie"} /></label>
          <select aria-label="Filtrer" className={select} value={type} onChange={(e) => setType(e.target.value)}><option value="">{genre === "experts" ? "Toutes les activités" : "Plantes et volailles"}</option>{Object.entries(genre === "experts" ? TYPES : { plante: "Plantes", volaille: "Volailles" }).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          {genre === "experts" && !ici ? <Bouton onClick={() => { setErreurGps(""); position().then(setIci).catch((e) => setErreurGps(e.message)); }}><MapPinIcon className="h-4 w-4" />Trier par distance</Bouton> : null}
        </div>
      ) : null}
      {erreurGps ? <p className="text-[14px] text-red-700">{erreurGps}</p> : null}

      {erreur ? <Alerte ton="rouge">{erreur} <button className="ml-2 font-semibold underline" onClick={onRecharger}>Réessayer</button></Alerte>
        : !fiches ? <p className="py-10 text-center text-[15px] text-slate-500">Chargement…</p>
          : !affiches ? <p className="rounded-2xl bg-white px-5 py-10 text-center text-[15px] text-slate-600 ring-1 ring-slate-200">{total ? "Aucun résultat pour cette recherche." : genre === "experts" ? "Aucun expert n'est encore inscrit." : "Aucun traitement n'est encore inscrit."}</p>
            : (
              <ul className="divide-y divide-slate-200 rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
                {genre === "experts" ? experts.map((e) => { const d = dist(e); return (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 p-5">
                    <div className="min-w-0 text-[14.5px] text-slate-600">
                      <p className="text-[16px] font-bold text-slate-900">{e.nom}</p>
                      <p>{e.libelle_type}{e.organisation ? `, ${e.organisation}` : ""}</p>
                      <p>{e.adresse}{d !== null ? ` (à ${d < 10 ? d.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) : Math.round(d)} km)` : ""}</p>
                      {e.specialites ? <p>{e.specialites}</p> : null}{e.horaires ? <p>{e.horaires}</p> : null}
                    </div>
                    <Appeler e={e} />
                  </li>); })
                  : traitements.map((t) => { const e = fiches.experts.find((x) => x.id === t.id_expert); return (
                    <li key={t.id} className="p-5 text-[14.5px] text-slate-700">
                      <p className="text-[16px] font-bold text-slate-900">{t.nom} <span className="text-[14px] font-normal text-slate-600">({t.matiere_active})</span></p>
                      <p>{t.libelle_categorie}. Contre : {t.cibles}{t.en_stock ? "" : ". En rupture de stock"}</p>
                      <details className="mt-2"><summary className="cursor-pointer font-semibold text-primary-green">Mode d&apos;emploi et précautions</summary>
                        <div className="mt-2 space-y-2"><p className="whitespace-pre-line">{t.mode_emploi}</p>{t.precautions ? <p className="whitespace-pre-line"><b>Précautions :</b> {t.precautions}</p> : null}{t.conservation ? <p><b>Conservation :</b> {t.conservation}</p> : null}{t.fabricant || t.homologation ? <p>{[t.fabricant, t.homologation ? `homologation ${t.homologation}` : ""].filter(Boolean).join(", ")}</p> : null}</div>
                      </details>
                      {e ? <div className="mt-3 flex flex-wrap items-center gap-3"><span>En vente chez <b className="text-slate-900">{e.nom}</b>, {e.adresse}{t.conditionnement ? ` (${t.conditionnement})` : ""}</span><Appeler e={e} /></div> : null}
                    </li>); })}
              </ul>
            )}

      <Dialog open={!!ouvert} onClose={() => setOuvert(null)} className="relative z-50">
        <div className="fixed inset-0 bg-slate-900/50" aria-hidden />
        <div className="fixed inset-0 overflow-y-auto"><div className="flex min-h-full items-start justify-center p-3 sm:p-8">
          <DialogPanel className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-xl sm:p-7">
            <div className="flex items-start justify-between gap-4"><DialogTitle className="text-[19px] font-bold text-slate-900">{ouvert?.fiche ? "Modifier la fiche" : genre === "experts" ? "Ajouter un expert ou une pharmacie" : "Ajouter un traitement"}</DialogTitle><button type="button" aria-label="Fermer" onClick={() => setOuvert(null)} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"><XMarkIcon className="h-6 w-6" /></button></div>
            <p className="mt-1 text-[14px] text-slate-600">{connecte ? "HewAgri vérifie chaque fiche avant de la publier." : "Connectez-vous d'abord avec votre numéro et votre code PIN."}</p>
            {ouvert && connecte ? <Formulaire key={`${genre}-${ouvert.fiche?.id ?? 0}`} genre={genre} fiche={ouvert.fiche} pointsDeVente={mesPoints} onSession={onSession} onFini={() => { setOuvert(null); setMerci(true); chargerMes(); onRecharger(); }} /> : ouvert ? <div className="mt-5"><ConnexionTelephonePin /></div> : null}
          </DialogPanel>
        </div></div>
      </Dialog>
    </div>
  );
}
