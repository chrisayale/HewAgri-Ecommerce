"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowPathIcon,
  ClockIcon,
  EnvelopeIcon,
  EyeIcon,
  PhoneIcon,
  WrenchScrewdriverIcon,
} from "@heroicons/react/24/outline";
import { FaWhatsapp } from "react-icons/fa";
import { CONTACT, lienWhatsApp } from "@/constants/contact";

/** État renvoyé par GET /api/configurations/maintenance. */
export interface EtatMaintenance {
  active: boolean;
  titre: string;
  message: string;
  fin: string | null;
  depuis: string | null;
}

const dateLongue = (d: Date) =>
  d.toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** « dans 1 h 20 min », « dans 5 min »… ou null si l'heure est passée. */
const delaiRestant = (fin: Date, maintenant: number) => {
  const minutes = Math.ceil((fin.getTime() - maintenant) / 60000);
  if (minutes <= 0) return null;
  if (minutes < 60) return `dans ${minutes} min`;
  const h = Math.floor(minutes / 60), m = minutes % 60;
  if (h < 24) return `dans ${h} h${m ? ` ${String(m).padStart(2, "0")} min` : ""}`;
  const j = Math.round(h / 24);
  return `dans ${j} jour${j > 1 ? "s" : ""}`;
};

/** Feuille décorative (fond). */
const Feuille = ({ className }: { className: string }) => (
  <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
    <path d="M60 110 C 20 90 10 50 30 15 C 70 20 100 55 60 110 Z" fill="currentColor" />
    <path d="M60 110 C 52 80 42 50 30 15" stroke="white" strokeOpacity=".35" strokeWidth="3" fill="none" />
  </svg>
);

/**
 * Page affichée aux visiteurs pendant la maintenance du site (activée dans
 * l'administration). Elle vérifie toute seule toutes les 30 s si le site est
 * revenu (voir MaintenanceGate) ; le bouton « Réessayer » force la vérification.
 */
export default function MaintenancePage({
  etat,
  apercu,
  onReessayer,
}: {
  etat: EtatMaintenance;
  apercu?: boolean;
  onReessayer: () => Promise<void> | void;
}) {
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const [verification, setVerification] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setMaintenant(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const fin = etat.fin ? new Date(etat.fin) : null;
  const finValide = fin && !isNaN(fin.getTime()) ? fin : null;
  const restant = finValide ? delaiRestant(finValide, maintenant) : null;

  const reessayer = async () => {
    setVerification(true);
    try {
      await onReessayer();
    } finally {
      setTimeout(() => setVerification(false), 600);
    }
  };

  return (
    <main className="relative flex min-h-screen w-full flex-col overflow-hidden bg-gradient-to-br from-[#f3faf5] via-white to-[#fdf6e9] font-montserrat text-dark">
      {apercu && (
        <div className="relative z-20 flex items-center justify-center gap-2 bg-amber-500 px-4 py-2 text-center text-sm font-semibold text-white">
          <EyeIcon className="h-4 w-4 shrink-0" />
          Aperçu : la maintenance n&apos;est pas active, les visiteurs voient le site normalement.
        </div>
      )}

      {/* Décor */}
      <Feuille className="pointer-events-none absolute -left-10 top-16 h-56 w-56 -rotate-12 text-primary-green/10" />
      <Feuille className="pointer-events-none absolute -right-12 bottom-10 h-72 w-72 rotate-[150deg] text-secondary-green/10" />
      <Feuille className="pointer-events-none absolute right-[18%] top-[8%] h-20 w-20 rotate-45 text-amber-400/20" />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-primary-green/10 blur-3xl" />

      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 py-12 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/logos/logo1.png" alt="HewAgri" className="mb-6 h-24 w-auto object-contain mix-blend-multiply sm:h-28" />

        <div className="relative mb-8">
          <span className="absolute inset-0 animate-ping rounded-full bg-primary-green/20 animate-duration-[2500ms]" />
          <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-primary-green text-white shadow-lg shadow-primary-green/30">
            <WrenchScrewdriverIcon className="h-11 w-11" />
          </div>
        </div>

        <span className="mb-4 inline-flex items-center gap-2 rounded-full bg-amber-100 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-amber-800">
          <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
          Maintenance en cours
        </span>

        <h1 className="mb-4 text-3xl font-extrabold leading-tight sm:text-5xl">{etat.titre}</h1>
        <p className="mb-8 max-w-xl whitespace-pre-line text-base leading-relaxed text-gray-600 sm:text-lg">{etat.message}</p>

        {finValide && (
          <div className="mb-8 flex w-full max-w-md items-center gap-4 rounded-2xl border border-primary-green/15 bg-white/80 p-4 text-left shadow-sm backdrop-blur">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-green/10 text-primary-green">
              <ClockIcon className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Retour prévu</p>
              <p className="font-bold first-letter:uppercase">{dateLongue(finValide)}</p>
              <p className="text-sm text-primary-green">{restant ?? "Encore quelques instants…"}</p>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={reessayer}
          disabled={verification}
          className="mb-10 inline-flex items-center gap-2 rounded-full bg-primary-green px-7 py-3 text-sm font-bold text-white shadow-md shadow-primary-green/25 transition hover:bg-[#036b37] disabled:opacity-70"
        >
          <ArrowPathIcon className={`h-5 w-5 ${verification ? "animate-spin" : ""}`} />
          {verification ? "Vérification…" : "Réessayer"}
        </button>

        <div className="w-full max-w-xl border-t border-gray-200 pt-6">
          <p className="mb-4 text-sm text-gray-500">Une commande urgente ou une question ? Nous restons joignables :</p>
          <div className="flex flex-wrap justify-center gap-3">
            <a
              href={lienWhatsApp("Bonjour HewAgri, le site est en maintenance. J'ai une question :")}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-[#25D366]/40 bg-white px-4 py-2 text-sm font-semibold text-[#128C7E] transition hover:bg-[#25D366]/10"
            >
              <FaWhatsapp className="h-5 w-5" /> WhatsApp
            </a>
            <a
              href={`tel:${CONTACT.telephone}`}
              className="notranslate inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition hover:border-primary-green hover:text-primary-green"
            >
              <PhoneIcon className="h-4 w-4" /> {CONTACT.telephoneAffiche}
            </a>
            <a
              href={`mailto:${CONTACT.email}`}
              className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition hover:border-primary-green hover:text-primary-green"
            >
              <EnvelopeIcon className="h-4 w-4" /> E-mail
            </a>
          </div>
        </div>
      </div>

      <footer className="relative z-10 pb-6 text-center text-xs text-gray-400">
        © {new Date().getFullYear()} HewAgri · Cultiver, vendre, financer. · Cette page se met à jour toute seule.
      </footer>
    </main>
  );
}
