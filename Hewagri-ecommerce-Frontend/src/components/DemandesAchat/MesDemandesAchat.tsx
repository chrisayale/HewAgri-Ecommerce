"use client";

import React, { useState } from "react";
import axios from "axios";
import {
  BuildingStorefrontIcon,
  CheckBadgeIcon,
  ClockIcon,
  InboxIcon,
  MapPinIcon,
  PhoneIcon,
  SparklesIcon,
  TruckIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { resolveImageUrl } from "@/utils/resolveImageUrl";
import { api, argent, dateLongue, messageErreur, nombre, quantite, References, STATUTS, tempsRestant } from "./commun";

/** Écart en % entre le prix proposé par la coopérative et le prix visé par le client. */
const ecart = (prix: number, vise: number) => (vise > 0 ? Math.round(((prix - vise) / vise) * 100) : 0);

const Offre = ({ o, d, refs, meilleure, onRetenir, occupe }: { o: any; d: any; refs: References; meilleure: boolean; onRetenir: () => void; occupe: boolean }) => {
  const u = refs.unites[d.unite] || d.unite;
  const e = ecart(o.prix_unitaire, d.prix_unitaire);
  const partielle = o.quantite < d.quantite;
  const retenue = o.statut === "retenue";
  return (
    <li className={`rounded-xl border p-4 ${retenue ? "border-blue-300 bg-blue-50/50" : meilleure ? "border-emerald-300 bg-emerald-50/40" : "border-slate-200 bg-white"}`}>
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200">
          {o.cooperative.logo ? <img src={resolveImageUrl(o.cooperative.logo)} alt="" className="h-full w-full object-cover" /> : <BuildingStorefrontIcon className="h-5 w-5 text-slate-400" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-[15px] font-bold text-slate-900">
            <span className="break-words">{o.cooperative.nom || "Coopérative"}</span>
            {o.cooperative.formelle && <CheckBadgeIcon className="h-4 w-4 text-primary-green" title="Coopérative formelle" />}
            {meilleure && !retenue && <span className="rounded-full bg-primary-green px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">Meilleur prix</span>}
            {retenue && <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">Retenue</span>}
          </p>
          {o.cooperative.ville && <p className="mt-0.5 flex items-center gap-1 text-[13px] text-slate-500"><MapPinIcon className="h-3.5 w-3.5" /> {o.cooperative.ville}</p>}
        </div>
        <div className="basis-full pl-14 sm:basis-auto sm:pl-0 sm:text-right">
          <p className="text-[18px] font-bold text-slate-900">{argent(o.prix_unitaire, d.devise)}<span className="text-[13px] font-semibold text-slate-500"> / {u}</span></p>
          <p className={`text-[12.5px] font-semibold ${e < 0 ? "text-emerald-700" : e > 0 ? "text-amber-700" : "text-slate-500"}`}>
            {e === 0 ? "Votre prix" : `${e > 0 ? "+" : ""}${e} % par rapport à votre prix`}
          </p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13.5px] text-slate-700">
        <span><b>{quantite(o.quantite, u)}</b>{partielle ? <span className="text-amber-700"> (sur {nombre(d.quantite)})</span> : " (tout)"}</span>
        <span className="flex items-center gap-1"><TruckIcon className="h-4 w-4 text-slate-400" /> Livraison sous {o.delai_livraison_jours} jour{o.delai_livraison_jours > 1 ? "s" : ""}</span>
        <span className="font-semibold">Total : {argent(o.quantite * o.prix_unitaire, d.devise)}</span>
      </div>
      {o.message && <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-[13.5px] italic text-slate-600">« {o.message} »</p>}
      {retenue && o.cooperative.telephone && (
        <a href={`tel:${o.cooperative.telephone}`} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-[14px] font-bold text-white hover:bg-blue-700">
          <PhoneIcon className="h-4 w-4" /> Appeler la coopérative : {o.cooperative.telephone}
        </a>
      )}
      {d.statut !== "attribuee" && d.statut !== "annulee" && o.statut === "envoyee" && (
        <button type="button" onClick={onRetenir} disabled={occupe}
          className="mt-3 inline-flex items-center gap-2 rounded-xl bg-primary-green px-4 py-2.5 text-[14px] font-bold text-white hover:bg-emerald-700 disabled:opacity-60">
          <CheckBadgeIcon className="h-4 w-4" /> Retenir cette offre
        </button>
      )}
    </li>
  );
};

/** Demandes publiées par le client connecté et offres reçues des coopératives. */
export default function MesDemandesAchat({ demandes, refs, chargement, erreur, onRecharger, onNouvelle }: { demandes: any[]; refs: References; chargement: boolean; erreur: string | null; onRecharger: () => void; onNouvelle: () => void }) {
  const [confirmer, setConfirmer] = useState<{ d: any; o: any } | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  const retenir = async () => {
    if (!confirmer) return;
    setOccupe(true);
    try {
      const { data } = await axios.put(api(`/demande/${confirmer.d.id}/offres/${confirmer.o.id}/retenir`));
      const c = data.data?.cooperative;
      setMessage({ ok: true, texte: `Offre retenue. ${c?.nom || "La coopérative"} a été prévenue${c?.telephone ? ` ; vous pouvez l'appeler au ${c.telephone}` : ""}.` });
      setConfirmer(null);
      onRecharger();
    } catch (e: any) {
      setMessage({ ok: false, texte: messageErreur(e, "L'offre n'a pas pu être retenue.") });
      setConfirmer(null);
    } finally {
      setOccupe(false);
    }
  };

  const annuler = async (d: any) => {
    if (!window.confirm(`Annuler la demande ${d.reference} ? Les coopératives ne pourront plus y répondre.`)) return;
    try {
      await axios.put(api(`/demande/${d.id}/annuler`));
      setMessage({ ok: true, texte: `Demande ${d.reference} annulée.` });
      onRecharger();
    } catch (e: any) {
      setMessage({ ok: false, texte: messageErreur(e, "La demande n'a pas pu être annulée.") });
    }
  };

  if (chargement && !demandes.length) {
    return <div className="flex justify-center py-16"><span className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-100 border-t-primary-green" aria-label="Chargement" /></div>;
  }

  return (
    <div className="space-y-4">
      {message && (
        <div className={`flex items-start justify-between gap-3 rounded-xl px-4 py-3 text-[14px] ring-1 ${message.ok ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : "bg-red-50 text-red-800 ring-red-200"}`} role="status">
          <span>{message.texte}</span>
          <button type="button" onClick={() => setMessage(null)} aria-label="Fermer"><XMarkIcon className="h-5 w-5" /></button>
        </div>
      )}
      {erreur && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-800 ring-1 ring-red-200">
          <span>{erreur}</span>
          <button type="button" onClick={onRecharger} className="font-semibold underline">Réessayer</button>
        </div>
      )}

      {!demandes.length && !erreur && (
        <div className="rounded-2xl bg-white px-6 py-14 text-center shadow-sm ring-1 ring-slate-200">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-primary-green"><InboxIcon className="h-7 w-7" /></span>
          <p className="mt-4 text-[17px] font-bold text-slate-900">Aucune demande pour l&apos;instant</p>
          <p className="mx-auto mt-1 max-w-md text-[14px] text-slate-500">Dites ce que vous cherchez : les coopératives vous envoient leurs offres, vous choisissez la meilleure.</p>
          <button type="button" onClick={onNouvelle} className="mt-5 rounded-xl bg-primary-green px-5 py-3 text-[15px] font-bold text-white hover:bg-emerald-700">Lancer une demande d&apos;achat</button>
        </div>
      )}

      {demandes.map((d) => {
        const st = STATUTS[d.statut] || STATUTS.ouverte;
        const u = refs.unites[d.unite] || d.unite;
        const offres = [...(d.offres || [])].sort((a, b) => (a.statut === "retenue" ? -1 : b.statut === "retenue" ? 1 : a.prix_unitaire - b.prix_unitaire));
        const actives = offres.filter((o) => o.statut === "envoyee");
        const meilleurPrix = actives.length ? Math.min(...actives.map((o) => o.prix_unitaire)) : null;
        return (
          <article key={d.id} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-5">
              <div className="min-w-0">
                <p className="text-[12.5px] font-semibold text-slate-400">{d.reference} · publiée le {dateLongue(d.createdAt)}</p>
                <h3 className="mt-1 break-words text-[18px] font-bold text-slate-900">{quantite(d.quantite, u)} de {d.produit}</h3>
                <p className="mt-0.5 text-[14px] text-slate-600">Votre prix : <b>{argent(d.prix_unitaire, d.devise)} / {u}</b> · Budget {argent(d.quantite * d.prix_unitaire, d.devise)}</p>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <span className={`rounded-full px-3 py-1 text-[12.5px] font-bold ring-1 ${st.classe}`}>{st.label}</span>
                {d.statut === "ouverte" && <span className="flex items-center gap-1 text-[12.5px] font-semibold text-slate-500"><ClockIcon className="h-4 w-4" /> {tempsRestant(d.date_limite)}</span>}
              </div>
            </header>

            <div className="flex flex-wrap gap-x-6 gap-y-1.5 bg-slate-50/70 px-5 py-3 text-[13px] text-slate-600">
              <span><b className="text-slate-800">Livraison :</b> {refs.conditions_livraison[d.conditions_livraison]} · {d.lieu_livraison}{d.date_livraison ? ` · vers le ${dateLongue(d.date_livraison)}` : ""}</span>
              <span><b className="text-slate-800">Paiement :</b> {refs.conditions_paiement[d.conditions_paiement]}{d.acompte_pct ? ` (${d.acompte_pct} %)` : ""}{d.delai_paiement_jours ? ` (${d.delai_paiement_jours} j)` : ""} · {(d.modes_paiement || []).map((m: string) => refs.modes_paiement[m]).join(", ")}</span>
              <span><b className="text-slate-800">Offres jusqu&apos;au :</b> {dateLongue(d.date_limite)}</span>
            </div>

            <div className="p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-[15px] font-bold text-slate-900">
                  {offres.length ? `${offres.length} offre${offres.length > 1 ? "s" : ""} reçue${offres.length > 1 ? "s" : ""}` : "Aucune offre pour l'instant"}
                </p>
                {d.statut === "ouverte" && (
                  <button type="button" onClick={() => annuler(d)} className="text-[13.5px] font-semibold text-slate-500 hover:text-red-600">Annuler la demande</button>
                )}
              </div>
              {!offres.length && (
                <p className="flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-3 text-[14px] text-slate-600">
                  <SparklesIcon className="h-5 w-5 shrink-0 text-primary-green" />
                  {d.statut === "ouverte" ? "Les coopératives ont été prévenues. Vous recevrez un message dès la première offre." : "La demande s'est fermée sans offre. Vous pouvez en publier une nouvelle."}
                </p>
              )}
              <ul className="space-y-3">
                {offres.map((o) => (
                  <Offre key={o.id} o={o} d={d} refs={refs} meilleure={meilleurPrix !== null && o.prix_unitaire === meilleurPrix && actives.length > 1} occupe={occupe} onRetenir={() => setConfirmer({ d, o })} />
                ))}
              </ul>
            </div>
          </article>
        );
      })}

      {confirmer && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="titre-confirmer">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 id="titre-confirmer" className="text-[18px] font-bold text-slate-900">Retenir l&apos;offre de {confirmer.o.cooperative.nom} ?</h3>
            <p className="mt-2 text-[14.5px] leading-relaxed text-slate-600">
              {quantite(confirmer.o.quantite, refs.unites[confirmer.d.unite] || confirmer.d.unite)} à {argent(confirmer.o.prix_unitaire, confirmer.d.devise)}, soit <b>{argent(confirmer.o.quantite * confirmer.o.prix_unitaire, confirmer.d.devise)}</b>, livrés sous {confirmer.o.delai_livraison_jours} jour{confirmer.o.delai_livraison_jours > 1 ? "s" : ""}.
            </p>
            <p className="mt-2 text-[13.5px] text-slate-500">La demande sera fermée aux autres offres. La coopérative recevra votre nom et votre numéro pour organiser la livraison et le paiement.</p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setConfirmer(null)} className="rounded-xl px-4 py-2.5 text-[14.5px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50">Retour</button>
              <button type="button" onClick={retenir} disabled={occupe} className="rounded-xl bg-primary-green px-4 py-2.5 text-[14.5px] font-bold text-white hover:bg-emerald-700 disabled:opacity-60">
                {occupe ? "Un instant…" : "Oui, retenir cette offre"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
