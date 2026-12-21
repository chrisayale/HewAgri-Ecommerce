"use client";

import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { ArrowRightIcon, CheckBadgeIcon, ChatBubbleLeftRightIcon, MegaphoneIcon, ScaleIcon } from "@heroicons/react/24/outline";
import { useAppSelector } from "@/lib/hook";
import FormulaireDemandeAchat from "./FormulaireDemandeAchat";
import MesDemandesAchat from "./MesDemandesAchat";
import { api, chargerReferences, messageErreur, References } from "./commun";

const ETAPES = [
  { titre: "Publiez votre besoin", texte: "Produit, quantité, prix visé, livraison, paiement et date limite.", Icone: MegaphoneIcon },
  { titre: "Les coopératives répondent", texte: "Elles sont prévenues par WhatsApp ou SMS et vous envoient leurs offres.", Icone: ChatBubbleLeftRightIcon },
  { titre: "Comparez et choisissez", texte: "Prix, quantité, délai : retenez l'offre qui vous convient.", Icone: ScaleIcon },
];

/** Espace « Demandes d'achat » : publier un besoin et comparer les offres des coopératives. */
export default function PageDemandesAchat() {
  const { isAuthenticated } = useAppSelector((s) => s.auth);
  const [connecte, setConnecte] = useState(false);
  const [onglet, setOnglet] = useState<"nouvelle" | "mes">("nouvelle");
  const [refs, setRefs] = useState<References | null>(null);
  const [erreurRefs, setErreurRefs] = useState<string | null>(null);
  const [demandes, setDemandes] = useState<any[]>([]);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [publiee, setPubliee] = useState<any>(null);

  // isAuthenticated vient du localStorage : lu après le montage (pas d'écart serveur / client).
  useEffect(() => setConnecte(!!isAuthenticated), [isAuthenticated]);

  const chargerRefs = useCallback(() => {
    setErreurRefs(null);
    chargerReferences().then(setRefs).catch((e) => setErreurRefs(messageErreur(e, "Le formulaire n'a pas pu être chargé.")));
  }, []);
  useEffect(chargerRefs, [chargerRefs]);

  const chargerMes = useCallback(async () => {
    if (!connecte) return;
    setChargement(true);
    try {
      const { data } = await axios.get(api("/mes"));
      setDemandes(data.data?.rows || []);
      setErreur(null);
    } catch (e: any) {
      setErreur(e?.response?.status === 401 ? "Votre session a expiré : reconnectez-vous pour voir vos demandes." : messageErreur(e, "Vos demandes n'ont pas pu être chargées."));
    } finally {
      setChargement(false);
    }
  }, [connecte]);
  useEffect(() => { chargerMes(); }, [chargerMes]);

  // Ouverture directe de l'onglet depuis un lien (/demandes-achat#mes).
  useEffect(() => { if (window.location.hash === "#mes") setOnglet("mes"); }, []);

  const nbOffres = demandes.reduce((s, d) => s + (d.statut === "ouverte" ? (d.offres || []).filter((o: any) => o.statut === "envoyee").length : 0), 0);

  return (
    <main className="w-full bg-slate-50 pb-16">
      <section className="relative overflow-hidden bg-primary-green">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/5" />
        <div className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-white/5" />
        <div className="section-container relative px-5 pb-24 pt-12 md:px-10 md:pt-16 lg:px-20">
          <p className="text-[13px] font-semibold uppercase tracking-wider text-emerald-100">Demandes d&apos;achat</p>
          <h1 className="mt-2 max-w-3xl text-[30px] font-bold leading-tight text-white md:text-[40px]">
            Dites ce que vous cherchez, les coopératives vous font leurs offres
          </h1>
          <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-emerald-50">
            Achetez en gros directement auprès des coopératives agricoles du Kivu, à vos conditions de prix, de livraison et de paiement.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <button type="button" onClick={() => { setOnglet("nouvelle"); document.getElementById("espace")?.scrollIntoView({ behavior: "smooth" }); }}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-[15px] font-semibold text-primary-green shadow-sm hover:bg-emerald-50">
              Lancer une demande <ArrowRightIcon className="h-4 w-4" />
            </button>
            {connecte && (
              <button type="button" onClick={() => { setOnglet("mes"); document.getElementById("espace")?.scrollIntoView({ behavior: "smooth" }); }}
                className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-[15px] font-semibold text-white ring-1 ring-inset ring-white/50 hover:bg-white/10">
                Suivre mes demandes{nbOffres ? ` · ${nbOffres} offre${nbOffres > 1 ? "s" : ""}` : ""}
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="section-container px-5 md:px-10 lg:px-20">
        <ol className="-mt-14 grid gap-4 md:grid-cols-3">
          {ETAPES.map(({ titre, texte, Icone }, i) => (
            <li key={titre} className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-primary-green"><Icone className="h-6 w-6" /></span>
                <span className="text-[13px] font-bold uppercase tracking-wider text-slate-400">Étape {i + 1}</span>
              </div>
              <p className="mt-4 text-[16px] font-bold text-slate-900">{titre}</p>
              <p className="mt-1 text-[14px] leading-relaxed text-slate-600">{texte}</p>
            </li>
          ))}
        </ol>

        <div id="espace" className="scroll-mt-24 pt-10">
          {connecte && (
            <div className="mb-6 inline-flex rounded-xl bg-white p-1 shadow-sm ring-1 ring-slate-200" role="tablist">
              {([["nouvelle", "Nouvelle demande"], ["mes", `Mes demandes${demandes.length ? ` (${demandes.length})` : ""}`]] as const).map(([v, l]) => (
                <button key={v} type="button" role="tab" aria-selected={onglet === v} onClick={() => setOnglet(v)}
                  className={`relative rounded-lg px-4 py-2.5 text-[14.5px] font-semibold transition ${onglet === v ? "bg-primary-green text-white shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>
                  {l}
                  {v === "mes" && nbOffres > 0 && onglet !== "mes" && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[11px] font-bold text-white">{nbOffres}</span>}
                </button>
              ))}
            </div>
          )}

          {publiee && (
            <div className="mb-6 flex items-start gap-3 rounded-2xl bg-emerald-50 p-5 ring-1 ring-emerald-200" role="status">
              <CheckBadgeIcon className="h-7 w-7 shrink-0 text-primary-green" />
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-bold text-emerald-900">Demande {publiee.reference} publiée</p>
                <p className="mt-0.5 text-[14px] text-emerald-800">Les coopératives sont prévenues. Vous recevrez un message à chaque nouvelle offre ; suivez-les dans « Mes demandes ».</p>
              </div>
              <button type="button" onClick={() => setPubliee(null)} className="text-[13.5px] font-semibold text-emerald-800 underline">OK</button>
            </div>
          )}

          {erreurRefs ? (
            <div className="rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
              <p className="text-[15px] text-slate-700">{erreurRefs}</p>
              <button type="button" onClick={chargerRefs} className="mt-3 font-semibold text-primary-green underline">Réessayer</button>
            </div>
          ) : !refs ? (
            <div className="flex justify-center py-16"><span className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-100 border-t-primary-green" aria-label="Chargement" /></div>
          ) : onglet === "mes" && connecte ? (
            <MesDemandesAchat demandes={demandes} refs={refs} chargement={chargement} erreur={erreur} onRecharger={chargerMes} onNouvelle={() => setOnglet("nouvelle")} />
          ) : (
            <FormulaireDemandeAchat refs={refs} connecte={connecte} onPubliee={(d) => { setPubliee(d); setOnglet("mes"); chargerMes(); window.scrollTo({ top: document.getElementById("espace")?.offsetTop ?? 0, behavior: "smooth" }); }} />
          )}
        </div>
      </div>
    </main>
  );
}
