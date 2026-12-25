import React from "react";
import Link from "next/link";
import BandeauPartenaires from "@/components/Partenaires/BandeauPartenaires";
import {
  ArrowRightIcon,
  BanknotesIcon,
  BuildingStorefrontIcon,
  ChartBarIcon,
  CheckIcon,
  CloudIcon,
  CpuChipIcon,
  MapPinIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  SparklesIcon,
  UserGroupIcon,
  UsersIcon,
} from "@heroicons/react/24/outline";

/** Chiffres clés : à mettre à jour ici uniquement. */
const CHIFFRES = [
  { valeur: "43 000+", libelle: "ménages de petits agriculteurs", Icone: UsersIcon },
  { valeur: "56", libelle: "coopératives agricoles", Icone: UserGroupIcon },
  { valeur: "Nord-Kivu", libelle: "République démocratique du Congo", Icone: MapPinIcon },
];

const PHARES = [
  {
    badge: "Intelligence artificielle",
    titre: "L'IA au service de l'information agricole",
    texte:
      "Nos outils d'intelligence artificielle analysent les données du terrain pour donner aux agriculteurs et aux coopératives des informations agricoles plus précises, au bon moment.",
    points: [
      "HewAgri AI : la maladie d'une plante ou d'une volaille à partir d'une photo",
      "Conseils adaptés à chaque culture et à chaque saison",
      "Informations météo et de marché plus précises",
      "Des données de terrain qui guident de meilleures décisions",
    ],
    Icone: CpuChipIcon,
    lien: { href: "/hewagri-ai", libelle: "Essayer HewAgri AI" },
  },
  {
    badge: "Crédit agricole",
    titre: "Scoring bancaire pour le crédit agricole",
    texte:
      "Nous transformons l'activité réelle des agriculteurs et des coopératives en un profil de crédit fiable, pour que les banques financent l'agriculture en confiance.",
    points: [
      "Score fondé sur des données réelles : livraisons, ventes, adhésions et historique de crédit",
      "Cash-flow bancable et capacité de remboursement calculés par saison",
      "Dossier de crédit vérifiable par QR code par les banques partenaires",
    ],
    Icone: ShieldCheckIcon,
    lien: { href: "/devenir-banque-partenaire", libelle: "Devenir banque partenaire" },
  },
];

const SERVICES: { titre: string; texte: string; Icone: typeof CloudIcon; lien?: { href: string; libelle: string } }[] = [
  {
    titre: "Météo agricole",
    texte: "Les prévisions de votre village sur 9 jours, avec des conseils pour semer, traiter, arroser et sécher la récolte.",
    Icone: CloudIcon,
    lien: { href: "/meteo", libelle: "Voir la météo de mon village" },
  },
  {
    titre: "Prix du marché",
    texte: "Les prix relevés par nos collecteurs locaux, diffusés par SMS, pour négocier et vendre au meilleur moment.",
    Icone: ChartBarIcon,
  },
  {
    titre: "Accès au crédit",
    texte: "Un accompagnement des coopératives et de leurs membres jusqu'au financement : dossier complet, suivi et remboursement.",
    Icone: BanknotesIcon,
  },
  {
    titre: "Conseils agricoles",
    texte: "Des pratiques durables partagées avec des agriculteurs expérimentés et publiées sur notre blog.",
    Icone: SparklesIcon,
  },
  {
    titre: "Vente des récoltes",
    texte: "Un marché en ligne qui relie directement les coopératives aux acheteurs, avec paiement mobile et livraison.",
    Icone: ShoppingBagIcon,
  },
  {
    titre: "Gestion des coopératives",
    texte: "Point de vente, stocks, cartes membres et suivi des livraisons : la coopérative gérée depuis un téléphone.",
    Icone: BuildingStorefrontIcon,
  },
];

const Services = () => {
  return (
    <main id="services" className="w-full bg-slate-50 pb-16">
      {/* En-tête */}
      <section className="relative overflow-hidden bg-primary-green">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/5" />
        <div className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-white/5" />
        <div className="section-container relative px-5 pb-28 pt-12 md:px-10 md:pt-16 lg:px-20">
          <p className="text-[13px] font-semibold uppercase tracking-wider text-emerald-100">Nos services</p>
          <h1 className="mt-2 max-w-3xl text-[30px] font-bold leading-tight text-white md:text-[42px]">
            Des outils numériques pour une agriculture plus productive et mieux financée
          </h1>
          <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-emerald-50">
            Information agricole, intelligence artificielle, crédit et vente des récoltes : HewAgri accompagne les petits
            agriculteurs et leurs coopératives, du champ jusqu&apos;au marché.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/contact" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-[15px] font-semibold text-primary-green shadow-sm hover:bg-emerald-50">
              Nous contacter <ArrowRightIcon className="h-4 w-4" />
            </Link>
            <Link href="/devenir-cooperative" className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-[15px] font-semibold text-white ring-1 ring-inset ring-white/50 hover:bg-white/10">
              Inscrire ma coopérative
            </Link>
          </div>
        </div>
      </section>

      <div className="section-container px-5 md:px-10 lg:px-20">
        {/* Chiffres clés */}
        <div className="-mt-16 grid gap-4 md:grid-cols-3">
          {CHIFFRES.map(({ valeur, libelle, Icone }) => (
            <div key={libelle} className="flex items-center gap-4 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-primary-green">
                <Icone className="h-6 w-6" />
              </span>
              <div>
                <p className="notranslate text-[28px] font-bold leading-none text-slate-900">{valeur}</p>
                <p className="mt-1.5 text-[14px] text-slate-500">{libelle}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Services phares : IA et scoring bancaire */}
        <section className="mt-14" aria-labelledby="titre-innovations">
          <div className="max-w-2xl">
            <p className="text-[13px] font-semibold uppercase tracking-wider text-primary-green">Innovations</p>
            <h2 id="titre-innovations" className="mt-1 text-[26px] font-bold leading-tight text-slate-900 md:text-[30px]">
              Des données agricoles qui ouvrent l&apos;accès au financement
            </h2>
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            {PHARES.map(({ badge, titre, texte, points, Icone, lien }) => (
              <article key={titre} className="flex flex-col rounded-2xl bg-white p-7 shadow-sm ring-1 ring-slate-200">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-green text-white shadow-sm">
                    <Icone className="h-6 w-6" />
                  </span>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-[12px] font-semibold text-primary-green ring-1 ring-inset ring-emerald-200">
                    {badge}
                  </span>
                </div>
                <h3 className="mt-5 text-[21px] font-bold leading-snug text-slate-900">{titre}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{texte}</p>
                <ul className="mt-5 flex-1 space-y-3">
                  {points.map((p) => (
                    <li key={p} className="flex gap-3 text-[14.5px] text-slate-700">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-primary-green">
                        <CheckIcon className="h-3.5 w-3.5" strokeWidth={2.5} />
                      </span>
                      {p}
                    </li>
                  ))}
                </ul>
                <Link href={lien.href} className="mt-6 inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-primary-green hover:underline">
                  {lien.libelle} <ArrowRightIcon className="h-4 w-4" />
                </Link>
              </article>
            ))}
          </div>
        </section>

        {/* Tous les services */}
        <section className="mt-14" aria-labelledby="titre-services">
          <div className="max-w-2xl">
            <p className="text-[13px] font-semibold uppercase tracking-wider text-primary-green">Au quotidien</p>
            <h2 id="titre-services" className="mt-1 text-[26px] font-bold leading-tight text-slate-900 md:text-[30px]">
              Tout ce dont un agriculteur et sa coopérative ont besoin
            </h2>
          </div>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {SERVICES.map(({ titre, texte, Icone, lien }) => (
              <article key={titre} className="group rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-md">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-primary-green transition group-hover:bg-primary-green group-hover:text-white">
                  <Icone className="h-6 w-6" />
                </span>
                <h3 className="mt-4 text-[17px] font-bold text-slate-900">{titre}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-slate-600">{texte}</p>
                {lien ? <Link href={lien.href} className="mt-3 inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-primary-green hover:underline">{lien.libelle} <ArrowRightIcon className="h-4 w-4" /></Link> : null}
              </article>
            ))}
          </div>
        </section>

        <BandeauPartenaires className="mt-14" />

        {/* Appel à l'action */}
        <section className="mt-14 rounded-3xl bg-slate-900 px-6 py-10 md:px-12 md:py-12">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <p className="text-[13px] font-semibold uppercase tracking-wider text-emerald-300">Travaillons ensemble</p>
              <h2 className="mt-2 text-[24px] font-bold leading-tight text-white md:text-[28px]">
                Coopérative, banque ou partenaire : rejoignez le réseau HewAgri
              </h2>
              <p className="mt-2 text-[15px] leading-relaxed text-slate-300">
                Plus de 43 000 ménages agricoles et 56 coopératives nous font déjà confiance au Nord-Kivu.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/devenir-cooperative" className="inline-flex items-center gap-2 rounded-xl bg-primary-green px-5 py-3 text-[15px] font-semibold text-white hover:opacity-90">
                Inscrire ma coopérative
              </Link>
              <Link href="/devenir-banque-partenaire" className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-5 py-3 text-[15px] font-semibold text-white ring-1 ring-inset ring-white/20 hover:bg-white/15">
                Devenir banque partenaire
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
};

export default Services;
