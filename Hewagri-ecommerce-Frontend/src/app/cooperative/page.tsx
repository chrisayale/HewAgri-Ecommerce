"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowPathIcon, ArrowsPointingOutIcon, ArrowsPointingInIcon, BuildingStorefrontIcon, ExclamationTriangleIcon,
  CubeIcon, ShoppingCartIcon, UserGroupIcon, BanknotesIcon,
} from "@heroicons/react/24/outline";

// Point de vente coopérative (application POS, version web) intégré à
// l'e-commerce : même en-tête, même navigation, sans quitter le site.
// L'adresse du POS se règle avec NEXT_PUBLIC_POS_URL.
const POS_URL = process.env.NEXT_PUBLIC_POS_URL || "http://localhost:8081";
const DELAI_MAX_MS = 20000;

const MODULES = [
  [CubeIcon, "Stock & approvisionnement"],
  [ShoppingCartIcon, "Ventes & commandes"],
  [UserGroupIcon, "Membres & cartes"],
  [BanknotesIcon, "Finances & crédits"],
] as const;

type Etat = "chargement" | "pret" | "indisponible";

export default function CooperativePage() {
  const cadre = useRef<HTMLDivElement>(null);
  const [etat, setEtat] = useState<Etat>("chargement");
  const [cle, setCle] = useState(0);
  const [pleinEcran, setPleinEcran] = useState(false);

  // Si le POS ne répond pas, on l'annonce au lieu de laisser un cadre vide.
  useEffect(() => {
    setEtat("chargement");
    const t = globalThis.setTimeout(() => setEtat((e) => (e === "chargement" ? "indisponible" : e)), DELAI_MAX_MS);
    return () => globalThis.clearTimeout(t);
  }, [cle]);

  useEffect(() => {
    const maj = () => setPleinEcran(!!globalThis.document?.fullscreenElement);
    globalThis.document?.addEventListener("fullscreenchange", maj);
    return () => globalThis.document?.removeEventListener("fullscreenchange", maj);
  }, []);

  const recharger = () => setCle((k) => k + 1);
  const basculerPleinEcran = useCallback(() => {
    if (globalThis.document?.fullscreenElement) globalThis.document.exitFullscreen().catch(() => {});
    else cadre.current?.requestFullscreen?.().catch(() => {});
  }, []);

  const pastille = {
    chargement: ["bg-amber-400", "Ouverture…"],
    pret: ["bg-emerald-500", "Connecté"],
    indisponible: ["bg-rose-500", "Indisponible"],
  }[etat];

  return (
    <section className="w-full bg-slate-50">
      <div className="section-container px-0 pb-6 pt-4 sm:px-5 md:px-10 lg:px-20">
        {/* Bandeau de l'espace */}
        <div className="flex flex-wrap items-center gap-3 px-4 pb-4 sm:px-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary-green text-white shadow-sm">
            <BuildingStorefrontIcon className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="text-[19px] font-bold text-slate-900">Espace coopérative</h1>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-0.5 text-[11.5px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
                <span className={`h-1.5 w-1.5 rounded-full ${pastille[0]}`} />{pastille[1]}
              </span>
            </div>
            <p className="truncate text-[12.5px] text-slate-500">Point de vente HewAgri : connectez-vous avec l’identifiant et le code PIN de votre coopérative.</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={recharger} title="Recharger le point de vente" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-[13px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50">
              <ArrowPathIcon className={`h-4 w-4 ${etat === "chargement" ? "animate-spin" : ""}`} /><span className="hidden sm:inline">Recharger</span>
            </button>
            <button onClick={basculerPleinEcran} title="Plein écran" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-[13px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50">
              {pleinEcran ? <ArrowsPointingInIcon className="h-4 w-4" /> : <ArrowsPointingOutIcon className="h-4 w-4" />}<span className="hidden sm:inline">{pleinEcran ? "Réduire" : "Plein écran"}</span>
            </button>
          </div>
        </div>

        {/* Point de vente */}
        <div ref={cadre} className="relative overflow-hidden border-y border-slate-200 bg-white shadow-sm sm:rounded-2xl sm:border">
          {etat !== "pret" ? (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white px-6 text-center">
              {etat === "chargement" ? (
                <>
                  <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-emerald-100 border-t-primary-green" />
                  <p className="mt-4 text-[14px] font-semibold text-slate-800">Ouverture du point de vente…</p>
                  <div className="mt-6 grid max-w-md grid-cols-2 gap-2">
                    {MODULES.map(([Icone, l]) => (
                      <div key={l} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-left text-[12.5px] text-slate-600">
                        <Icone className="h-4 w-4 shrink-0 text-primary-green" />{l}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <ExclamationTriangleIcon className="h-10 w-10 text-amber-500" />
                  <p className="mt-3 text-[15px] font-semibold text-slate-900">Le point de vente ne répond pas</p>
                  <p className="mt-1 max-w-sm text-[13px] text-slate-500">Vérifiez votre connexion internet puis réessayez. Si le problème continue, contactez le service client.</p>
                  <button onClick={recharger} className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-primary-green px-4 py-2 text-[13px] font-semibold text-white hover:bg-emerald-800">
                    <ArrowPathIcon className="h-4 w-4" />Réessayer
                  </button>
                </>
              )}
            </div>
          ) : null}
          <iframe
            key={cle}
            src={POS_URL}
            title="Point de vente de la coopérative"
            onLoad={() => setEtat("pret")}
            allow="camera; microphone; geolocation; clipboard-read; clipboard-write; fullscreen"
            className={`block w-full border-0 bg-white ${pleinEcran ? "h-screen" : "h-[calc(100dvh-150px)] min-h-[620px]"}`}
          />
        </div>

        <p className="px-4 pt-3 text-center text-[12.5px] text-slate-500 sm:px-0">
          Votre coopérative n’est pas encore inscrite sur HewAgri ?{" "}
          <Link href="/devenir-cooperative" className="font-semibold text-primary-green hover:underline">Demander l’adhésion de votre coopérative</Link>
        </p>
      </div>
    </section>
  );
}
