"use client";

import React, { useState } from "react";
import Link from "next/link";
import axios from "axios";
import {
  ArrowRightIcon,
  CheckCircleIcon,
  EnvelopeIcon,
  ExclamationTriangleIcon,
  MapPinIcon,
  PhoneIcon,
} from "@heroicons/react/24/outline";
import { FaWhatsapp } from "react-icons/fa6";
import { SocialIcons } from "@/components/shared";
import { baseUrl } from "@/constants";
import { CONTACT, lienWhatsApp } from "@/constants/contact";

const SUJETS: [string, string][] = [
  ["commande", "Commande ou livraison"],
  ["cooperative", "Coopérative / POS"],
  ["agriculteur", "Espace agriculteur"],
  ["partenariat", "Partenariat ou financement"],
  ["autre", "Autre question"],
];

const MAX_MESSAGE = 3000;
const VIDE = { nom: "", email: "", telephone: "", sujet: "commande", message: "", site_web: "" };
type Champs = typeof VIDE;
type Erreurs = Partial<Record<keyof Champs, string>>;

const valider = (f: Champs): Erreurs => {
  const e: Erreurs = {};
  if (f.nom.trim().length < 2) e.nom = "Indiquez votre nom.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email = "Indiquez une adresse email valide.";
  const tel = f.telephone.replace(/[^\d+]/g, "");
  if (tel && !/^\+?\d{9,15}$/.test(tel)) e.telephone = "Numéro invalide (9 à 15 chiffres).";
  if (f.message.trim().length < 10) e.message = "Votre message est trop court (10 caractères au moins).";
  return e;
};

const CANAUX = [
  {
    titre: "WhatsApp",
    texte: "La réponse la plus rapide",
    valeur: CONTACT.telephoneAffiche,
    href: lienWhatsApp("Bonjour HewAgri, "),
    externe: true,
    Icone: FaWhatsapp,
    teinte: "bg-[#25D366]/10 text-[#128C7E]",
  },
  {
    titre: "Téléphone",
    texte: "Appelez notre service client",
    valeur: CONTACT.telephoneAffiche,
    href: `tel:${CONTACT.telephone}`,
    externe: false,
    Icone: PhoneIcon,
    teinte: "bg-emerald-50 text-primary-green",
  },
  {
    titre: "Email",
    texte: "Pour les demandes détaillées",
    valeur: CONTACT.email,
    href: `mailto:${CONTACT.email}`,
    externe: false,
    Icone: EnvelopeIcon,
    teinte: "bg-sky-50 text-sky-700",
  },
];

const RACCOURCIS: [string, string][] = [
  ["Suivre mes commandes", "/orders"],
  ["Espace coopérative (POS)", "/cooperative"],
  ["Devenir banque partenaire", "/devenir-banque-partenaire"],
  ["Devenir transporteur", "/espace-transporteur#demande"],
];

const champ =
  "w-full rounded-xl border bg-white px-4 py-3 text-[15px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-green focus:ring-4 focus:ring-emerald-100";

const Contact = () => {
  const [form, setForm] = useState<Champs>(VIDE);
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [envoi, setEnvoi] = useState(false);
  const [reussite, setReussite] = useState<string | null>(null);
  const [echec, setEchec] = useState<string | null>(null);

  const maj = (k: keyof Champs, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (erreurs[k]) setErreurs((e) => ({ ...e, [k]: undefined }));
  };

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (envoi) return;
    const errs = valider(form);
    setErreurs(errs);
    setEchec(null);
    if (Object.keys(errs).length) return;
    setEnvoi(true);
    try {
      const r = await axios.post(`${baseUrl}/api/contact/message`, form, { timeout: 20000 });
      setReussite(typeof r.data?.data === "string" ? r.data.data : "Merci ! Votre message est bien arrivé.");
      setForm(VIDE);
    } catch (err: any) {
      const d = err?.response?.data;
      setEchec(
        (typeof d?.data === "string" && d.data) ||
          (err?.response ? "Votre message n'a pas pu être envoyé. Réessayez dans un instant." : "Connexion impossible. Vérifiez votre connexion internet puis réessayez.")
      );
    } finally {
      setEnvoi(false);
    }
  };

  const bord = (k: keyof Champs) => (erreurs[k] ? "border-red-400" : "border-slate-300");
  const erreur = (k: keyof Champs) =>
    erreurs[k] ? <p className="mt-1.5 text-[13px] text-red-600">{erreurs[k]}</p> : null;

  return (
    <main id="contact" className="w-full bg-slate-50 pb-16">
      {/* En-tête */}
      <section className="bg-primary-green">
        <div className="section-container px-5 pb-24 pt-12 md:px-10 md:pt-16 lg:px-20">
          <p className="text-[13px] font-semibold uppercase tracking-wider text-emerald-100">Nous contacter</p>
          <h1 className="mt-2 max-w-2xl text-[30px] font-bold leading-tight text-white md:text-[40px]">
            Une question ? Notre équipe vous répond.
          </h1>
          <p className="mt-3 max-w-2xl text-[15.5px] leading-relaxed text-emerald-50">
            Commandes, livraisons, coopératives, financement ou partenariat : écrivez-nous, appelez-nous ou
            envoyez-nous un message WhatsApp.
          </p>
        </div>
      </section>

      <div className="section-container px-5 md:px-10 lg:px-20">
        {/* Canaux directs */}
        <div className="-mt-16 grid gap-4 md:grid-cols-3">
          {CANAUX.map(({ titre, texte, valeur, href, externe, Icone, teinte }) => (
            <a
              key={titre}
              href={href}
              {...(externe ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="group flex items-center gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${teinte}`}>
                <Icone className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold text-slate-900">{titre}</span>
                <span className="block text-[12.5px] text-slate-500">{texte}</span>
                <span className="notranslate mt-1 block truncate text-[14px] font-semibold text-primary-green">{valeur}</span>
              </span>
              <ArrowRightIcon className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-primary-green" />
            </a>
          ))}
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
          {/* Formulaire */}
          <section className="relative rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 md:p-8" aria-labelledby="titre-formulaire">
            {reussite ? (
              <div className="flex flex-col items-center py-10 text-center" role="status">
                <CheckCircleIcon className="h-16 w-16 text-primary-green" />
                <h2 className="mt-4 text-[22px] font-bold text-slate-900">Message envoyé</h2>
                <p className="mt-2 max-w-md text-[15px] leading-relaxed text-slate-600">{reussite}</p>
                <p className="mt-1 max-w-md text-[13.5px] text-slate-500">
                  Besoin d&apos;une réponse immédiate ? Écrivez-nous sur{" "}
                  <a href={lienWhatsApp("Bonjour HewAgri, ")} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary-green underline">WhatsApp</a>.
                </p>
                <button onClick={() => setReussite(null)} className="mt-6 rounded-xl bg-primary-green px-5 py-3 text-[14.5px] font-semibold text-white hover:opacity-90">
                  Envoyer un autre message
                </button>
              </div>
            ) : (
              <form onSubmit={envoyer} noValidate>
                <h2 id="titre-formulaire" className="text-[22px] font-bold text-slate-900">Écrivez-nous</h2>
                <p className="mt-1 text-[14px] text-slate-500">Les champs marqués * sont obligatoires.</p>

                <fieldset className="mt-6">
                  <legend className="mb-2 text-[14px] font-semibold text-slate-800">Votre demande concerne *</legend>
                  <div className="flex flex-wrap gap-2">
                    {SUJETS.map(([v, l]) => (
                      <label key={v} className={`cursor-pointer rounded-full px-4 py-2 text-[13.5px] font-semibold ring-1 ring-inset transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-green ${form.sujet === v ? "bg-primary-green text-white ring-primary-green" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50"}`}>
                        <input type="radio" name="sujet" value={v} checked={form.sujet === v} onChange={() => maj("sujet", v)} className="sr-only" />
                        {l}
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="mt-5 grid gap-5 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <label htmlFor="c-nom" className="mb-1.5 block text-[14px] font-semibold text-slate-800">Nom complet *</label>
                    <input id="c-nom" autoComplete="name" value={form.nom} onChange={(e) => maj("nom", e.target.value)} maxLength={120} className={`${champ} ${bord("nom")}`} placeholder="Ex. Amani Kahindo" aria-invalid={!!erreurs.nom} />
                    {erreur("nom")}
                  </div>
                  <div>
                    <label htmlFor="c-email" className="mb-1.5 block text-[14px] font-semibold text-slate-800">Email *</label>
                    <input id="c-email" type="email" autoComplete="email" inputMode="email" value={form.email} onChange={(e) => maj("email", e.target.value)} maxLength={160} className={`${champ} ${bord("email")}`} placeholder="vous@exemple.com" aria-invalid={!!erreurs.email} />
                    {erreur("email")}
                  </div>
                  <div>
                    <label htmlFor="c-tel" className="mb-1.5 block text-[14px] font-semibold text-slate-800">Téléphone <span className="font-normal text-slate-400">(facultatif)</span></label>
                    <input id="c-tel" type="tel" autoComplete="tel" inputMode="tel" value={form.telephone} onChange={(e) => maj("telephone", e.target.value)} maxLength={20} className={`${champ} ${bord("telephone")}`} placeholder="+243 8XX XXX XXX" aria-invalid={!!erreurs.telephone} />
                    {erreur("telephone")}
                  </div>
                  <div className="md:col-span-2">
                    <label htmlFor="c-message" className="mb-1.5 block text-[14px] font-semibold text-slate-800">Message *</label>
                    <textarea id="c-message" rows={6} value={form.message} onChange={(e) => maj("message", e.target.value)} maxLength={MAX_MESSAGE} className={`${champ} ${bord("message")} resize-y`} placeholder="Décrivez votre demande : numéro de commande, produit, coopérative…" aria-invalid={!!erreurs.message} />
                    <div className="flex items-start justify-between gap-3">
                      {erreur("message")}
                      <span className="ml-auto mt-1.5 text-[12px] text-slate-400">{form.message.length}/{MAX_MESSAGE}</span>
                    </div>
                  </div>
                </div>
                {/* Champ piège anti-robots : invisible pour les visiteurs. */}
                <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
                  <label htmlFor="c-site">Ne pas remplir</label>
                  <input id="c-site" tabIndex={-1} autoComplete="off" value={form.site_web} onChange={(e) => maj("site_web", e.target.value)} />
                </div>

                {echec && (
                  <div className="mt-5 flex gap-3 rounded-xl bg-red-50 p-4 text-[14px] text-red-800 ring-1 ring-red-200" role="alert">
                    <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
                    <p>
                      {echec}{" "}
                      <a href={lienWhatsApp("Bonjour HewAgri, ")} target="_blank" rel="noopener noreferrer" className="font-semibold underline">Écrire sur WhatsApp</a>
                    </p>
                  </div>
                )}

                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-[12.5px] text-slate-500">Vos coordonnées servent uniquement à vous répondre.</p>
                  <button type="submit" disabled={envoi} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-green px-6 py-3 text-[15px] font-semibold text-white shadow-sm transition hover:opacity-90 disabled:opacity-60">
                    {envoi ? (
                      <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Envoi en cours…</>
                    ) : (
                      <>Envoyer le message <ArrowRightIcon className="h-4 w-4" /></>
                    )}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Coordonnées */}
          <aside className="space-y-6">
            <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
              <h2 className="text-[17px] font-bold text-slate-900">Nos bureaux</h2>
              <div className="mt-4 flex gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-primary-green"><MapPinIcon className="h-5 w-5" /></span>
                <div>
                  <p className="notranslate text-[14.5px] font-semibold text-slate-800">{CONTACT.adresse}</p>
                  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Katindo, Goma, RDC")}`} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[13.5px] font-semibold text-primary-green hover:underline">
                    Voir sur la carte
                  </a>
                </div>
              </div>
              <div className="mt-5 border-t border-slate-100 pt-5">
                <p className="text-[13.5px] font-semibold text-slate-800">Suivez-nous</p>
                <div className="mt-2"><SocialIcons size={20} color="green" /></div>
              </div>
            </div>

            <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
              <h2 className="text-[17px] font-bold text-slate-900">Accès rapides</h2>
              <ul className="mt-3 divide-y divide-slate-100">
                {RACCOURCIS.map(([l, href]) => (
                  <li key={href}>
                    <Link href={href} className="group flex items-center justify-between py-3 text-[14.5px] font-medium text-slate-700 hover:text-primary-green">
                      {l}
                      <ArrowRightIcon className="h-4 w-4 text-slate-300 group-hover:text-primary-green" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
};

export default Contact;
