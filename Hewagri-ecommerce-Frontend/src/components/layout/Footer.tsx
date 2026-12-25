"use client";

import React, { useState } from "react";
import Link from "next/link";
import axios from "axios";
import {
  ArrowRightIcon,
  CheckCircleIcon,
  EnvelopeIcon,
  ExclamationCircleIcon,
  MapPinIcon,
  PhoneIcon,
} from "@heroicons/react/24/outline";
import { SocialIcons } from "../shared";
import { baseUrl } from "@/constants";
import { CONTACT } from "@/constants/contact";

const AVANTAGES = ["Prix et offres du marché", "Conseils agricoles", "Nouvelles de HewAgri"];

const LIENS: { titre: string; liens: [string, string][] }[] = [
  {
    titre: "Marché",
    liens: [
      ["Acheter des produits", "/shop"],
      ["Mes commandes", "/orders"],
      ["Semences et phytosanitaires", "/semences"],
      ["Parcelles et matériel", "/annonces"],
      ["Demandes d'achat", "/demandes-achat"],
      ["HewAgri AI", "/hewagri-ai"],
      ["Météo agricole", "/meteo"],
      ["Blog", "/blog"],
    ],
  },
  {
    titre: "HewAgri",
    liens: [
      ["Nos services", "/services"],
      ["Espace coopérative (POS)", "/cooperative"],
      ["Nos partenaires", "/partenaires"],
      ["Devenir banque partenaire", "/devenir-banque-partenaire"],
      ["Espace transporteur", "/espace-transporteur"],
      ["Espace annonceur", "/espace-annonceur"],
      ["Espace semencier", "/espace-semencier"],
    ],
  },
];

const Newsletter = () => {
  const [email, setEmail] = useState("");
  const [piege, setPiege] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [reussite, setReussite] = useState<string | null>(null);
  const [echec, setEchec] = useState<string | null>(null);

  const abonner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (envoi) return;
    setEchec(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setEchec("Indiquez une adresse email valide.");
      return;
    }
    setEnvoi(true);
    try {
      const r = await axios.post(
        `${baseUrl}/api/services/service/newsletters`,
        { email: email.trim(), site_web: piege, source: "pied-de-page" },
        { timeout: 20000 }
      );
      setReussite(typeof r.data?.data === "string" ? r.data.data : "Merci ! Votre inscription est confirmée.");
      setEmail("");
    } catch (err: any) {
      const d = err?.response?.data;
      setEchec(
        (typeof d?.data === "string" && d.data) ||
          (err?.response ? "L'inscription n'a pas pu être enregistrée. Réessayez dans un instant." : "Connexion impossible. Vérifiez votre connexion internet.")
      );
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div className="relative overflow-hidden rounded-3xl bg-primary-green px-6 py-9 md:px-12 md:py-11">
      <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/5" />
      <div className="pointer-events-none absolute -bottom-24 right-1/3 h-56 w-56 rounded-full bg-white/5" />
      <div className="relative grid items-center gap-8 lg:grid-cols-2">
        <div>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 text-white">
            <EnvelopeIcon className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-[24px] font-bold leading-tight text-white md:text-[28px]">
            Abonnez-vous à notre newsletter
          </h2>
          <p className="mt-2 max-w-md text-[15px] leading-relaxed text-emerald-50">
            Recevez par email les nouveaux produits, les offres et les conseils pour mieux produire et mieux vendre.
          </p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {AVANTAGES.map((a) => (
              <li key={a} className="rounded-full bg-white/10 px-3 py-1 text-[12.5px] font-medium text-white ring-1 ring-inset ring-white/20">
                {a}
              </li>
            ))}
          </ul>
        </div>

        <div>
          {reussite ? (
            <div className="flex items-start gap-3 rounded-2xl bg-white p-5" role="status">
              <CheckCircleIcon className="h-7 w-7 shrink-0 text-primary-green" />
              <div>
                <p className="text-[16px] font-bold text-slate-900">Inscription confirmée</p>
                <p className="mt-1 text-[14px] leading-relaxed text-slate-600">{reussite}</p>
                <button onClick={() => setReussite(null)} className="mt-2 text-[13.5px] font-semibold text-primary-green hover:underline">
                  Inscrire une autre adresse
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={abonner} noValidate>
              <label htmlFor="nl-email" className="sr-only">Votre adresse email</label>
              <div className="flex flex-col gap-2 rounded-2xl bg-white p-2 shadow-lg sm:flex-row">
                <input
                  id="nl-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); if (echec) setEchec(null); }}
                  maxLength={160}
                  placeholder="Votre adresse email"
                  aria-invalid={!!echec}
                  className="min-w-0 flex-1 rounded-xl px-4 py-3 text-[15px] text-slate-900 outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-emerald-200"
                />
                <button
                  type="submit"
                  disabled={envoi}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-green px-6 py-3 text-[15px] font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
                >
                  {envoi ? (
                    <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Inscription…</>
                  ) : (
                    <>S&apos;abonner <ArrowRightIcon className="h-4 w-4" /></>
                  )}
                </button>
              </div>
              {/* Champ piège anti-robots : invisible pour les visiteurs. */}
              <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
                <input tabIndex={-1} autoComplete="off" value={piege} onChange={(e) => setPiege(e.target.value)} />
              </div>
              {echec ? (
                <p className="mt-3 flex items-center gap-2 rounded-lg bg-white/95 px-3 py-2 text-[13.5px] font-medium text-red-700" role="alert">
                  <ExclamationCircleIcon className="h-5 w-5 shrink-0" /> {echec}
                </p>
              ) : (
                <p className="mt-3 text-[12.5px] text-emerald-100">
                  Pas de spam. Vous pouvez vous désinscrire à tout moment en nous écrivant.
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

const Footer = () => {
  return (
    <footer className="w-full border-t border-slate-200 bg-slate-50">
      <div className="section-container px-5 pt-12 md:px-10 lg:px-20">
        <Newsletter />

        <div className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-[18px] font-bold text-slate-900">HewAgri</p>
            <p className="mt-2 text-[14px] leading-relaxed text-slate-600">
              La plateforme qui relie les petits agriculteurs, leurs coopératives, les acheteurs et les banques au
              Nord-Kivu.
            </p>
            <div className="mt-4"><SocialIcons size={20} color="green" /></div>
          </div>

          {LIENS.map(({ titre, liens }) => (
            <nav key={titre} aria-label={titre}>
              <p className="text-[14px] font-bold uppercase tracking-wider text-slate-900">{titre}</p>
              <ul className="mt-3 space-y-2.5">
                {liens.map(([l, href]) => (
                  <li key={href}>
                    <Link href={href} className="text-[14.5px] text-slate-600 hover:text-primary-green">{l}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <div>
            <p className="text-[14px] font-bold uppercase tracking-wider text-slate-900">Contact</p>
            <ul className="mt-3 space-y-3 text-[14.5px] text-slate-600">
              <li>
                <a href={`tel:${CONTACT.telephone}`} className="notranslate flex items-center gap-2 hover:text-primary-green">
                  <PhoneIcon className="h-4 w-4 shrink-0 text-primary-green" /> {CONTACT.telephoneAffiche}
                </a>
              </li>
              <li>
                <a href={`mailto:${CONTACT.email}`} className="notranslate flex items-center gap-2 break-all hover:text-primary-green">
                  <EnvelopeIcon className="h-4 w-4 shrink-0 text-primary-green" /> {CONTACT.email}
                </a>
              </li>
              <li className="flex items-start gap-2">
                <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary-green" /> <span className="notranslate">{CONTACT.adresse}</span>
              </li>
              <li>
                <Link href="/contact" className="inline-flex items-center gap-1 font-semibold text-primary-green hover:underline">
                  Nous contacter <ArrowRightIcon className="h-4 w-4" />
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-200">
        <div className="section-container flex flex-col gap-2 px-5 py-5 text-[13px] text-slate-500 sm:flex-row sm:items-center sm:justify-between md:px-10 lg:px-20">
          <p>© {new Date().getFullYear()} HewAgri — Smart Agriculture. Tous droits réservés.</p>
          <p>Goma, Nord-Kivu, République démocratique du Congo</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
