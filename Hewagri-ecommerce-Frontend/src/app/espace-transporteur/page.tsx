"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRightIcon,
  BanknotesIcon,
  CheckBadgeIcon,
  ClipboardDocumentListIcon,
  DevicePhoneMobileIcon,
  ClockIcon,
  MapIcon,
  PencilSquareIcon,
  TruckIcon,
} from "@heroicons/react/24/outline";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { fetchMonCompteTransporteur, fetchMesTrajets, majMonCompteTransporteur } from "@/lib/redux/slices/transporteurSlice";
import { logout } from "@/lib/redux/slices/authSlice";
import FormulaireDemandeTransporteur, { libelleDelai } from "@/components/Transporteur/FormulaireDemandeTransporteur";

const LIBELLE_ETAPE: Record<string, { label: string; color: string }> = {
  nouvelle: { label: "Nouvelle", color: "bg-amber-100 text-amber-700" },
  acceptee: { label: "En préparation", color: "bg-blue-100 text-blue-700" },
  refusee: { label: "Refusée", color: "bg-red-100 text-red-700" },
  prete_transfert: { label: "Prête pour transfert", color: "bg-green-100 text-green-700" },
  transfert_prepare: { label: "Transfert préparé", color: "bg-green-100 text-green-700" },
  en_route: { label: "En route", color: "bg-green-100 text-green-700" },
};

const STATUT_COMPTE: Record<string, { label: string; color: string }> = {
  active: { label: "Partenaire actif", color: "bg-emerald-100 text-emerald-800" },
  inactive: { label: "Compte suspendu", color: "bg-slate-200 text-slate-700" },
  en_attente: { label: "En attente de validation", color: "bg-amber-100 text-amber-800" },
  rejetee: { label: "Demande rejetée", color: "bg-red-100 text-red-700" },
};

const ETAPES = [
  { titre: "Envoyez votre demande", texte: "Votre entreprise, vos contacts, vos trajets, vos prix par kg ou par sac et vos délais.", Icone: ClipboardDocumentListIcon },
  { titre: "Validation par HewAgri", texte: "Notre équipe vérifie votre demande avant de vous référencer.", Icone: CheckBadgeIcon },
  { titre: "Recevez votre code par SMS", texte: "Connectez-vous et suivez les transports qui vous sont confiés.", Icone: DevicePhoneMobileIcon },
];

const prixLisible = (t: any) =>
  `${Number(t.prix).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} ${t.devise} / ${t.unite === "kg" ? "kg" : "sac"}`;

/** Accueil public : présentation, étapes et formulaire de demande. */
const Accueil = ({ connecte, sessionExpiree = false }: { connecte: boolean; sessionExpiree?: boolean }) => (
  <main className="w-full bg-slate-50 pb-16">
    <section className="relative overflow-hidden bg-primary-green">
      <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/5" />
      <div className="section-container relative px-5 pb-24 pt-12 md:px-10 md:pt-16 lg:px-20">
        <p className="text-[13px] font-semibold uppercase tracking-wider text-emerald-100">Espace transporteur</p>
        <h1 className="mt-2 max-w-3xl text-[30px] font-bold leading-tight text-white md:text-[40px]">
          Transportez les récoltes des coopératives avec HewAgri
        </h1>
        <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-emerald-50">
          Proposez vos trajets et vos prix, et recevez des transports entre les coopératives agricoles et les acheteurs
          du Nord-Kivu.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <a href="#demande" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-[15px] font-semibold text-primary-green shadow-sm hover:bg-emerald-50">
            Devenir transporteur <ArrowRightIcon className="h-4 w-4" />
          </a>
          {!connecte && (
            <Link href="/login" className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-[15px] font-semibold text-white ring-1 ring-inset ring-white/50 hover:bg-white/10">
              Déjà partenaire ? Se connecter
            </Link>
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

      {sessionExpiree && (
        <div className="mt-8 rounded-2xl bg-amber-50 p-5 text-[14.5px] text-amber-900 ring-1 ring-amber-200" role="status">
          Votre session a expiré. <Link href="/login" className="font-semibold underline">Reconnectez-vous</Link> avec votre
          numéro de téléphone et votre code PIN pour accéder à votre espace transporteur.
        </div>
      )}

      {connecte && (
        <div className="mt-8 rounded-2xl bg-amber-50 p-5 text-[14.5px] text-amber-900 ring-1 ring-amber-200">
          Votre compte n&apos;est relié à aucun transporteur partenaire. Envoyez une demande ci-dessous : une fois
          validée, vous recevrez par SMS le code de connexion de votre espace transporteur.
        </div>
      )}

      <section id="demande" className="mt-12 scroll-mt-24">
        <h2 className="text-[26px] font-bold text-slate-900 md:text-[30px]">Demande de partenariat</h2>
        <p className="mt-1 mb-6 text-[15px] text-slate-600">Remplissez ce formulaire : l&apos;équipe HewAgri vous recontacte après examen.</p>
        <FormulaireDemandeTransporteur />
      </section>
    </div>
  </main>
);

/**
 * Espace transporteur partenaire. Visiteur ou compte non relié à un
 * transporteur : présentation + demande (validée par l'administrateur).
 * Transporteur validé : ses trajets (prix, délai de livraison), qu'il peut
 * modifier lui-même, et les transports qui lui sont confiés (voir
 * controller.transporteurs.ts moncompte/modifierMonCompte/mesTrajets).
 */
const Page = () => {
  const dispatch = useAppDispatch();
  const { isAuthenticated } = useAppSelector((state) => state.auth);
  const { moncompte, moncompteStatut, moncompteErreur, trajets, loading } = useAppSelector((state) => state.transporteur);
  const [sessionExpiree, setSessionExpiree] = useState(false);
  const [edition, setEdition] = useState(false);
  const [enregistre, setEnregistre] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    dispatch(fetchMonCompteTransporteur());
    dispatch(fetchMesTrajets());
  }, [isAuthenticated, dispatch]);

  // Session refusée par le serveur (jeton expiré) : on déconnecte
  // proprement au lieu d'afficher une erreur, et on invite à se reconnecter.
  useEffect(() => {
    if (moncompteStatut !== "expiree") return;
    setSessionExpiree(true);
    dispatch(logout());
  }, [moncompteStatut, dispatch]);

  if (!isAuthenticated || moncompteStatut === "expiree") return <Accueil connecte={false} sessionExpiree={sessionExpiree || moncompteStatut === "expiree"} />;
  if (moncompteStatut === "aucun") return <Accueil connecte />;
  if (moncompteStatut === "idle" || moncompteStatut === "chargement") {
    return (
      <main className="section-container flex min-h-[40vh] items-center justify-center p-5">
        <span className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-100 border-t-primary-green" aria-label="Chargement" />
      </main>
    );
  }
  if (moncompteStatut === "erreur") {
    return (
      <main className="section-container p-5 md:px-10 lg:px-20">
        <div className="rounded-2xl bg-red-50 p-6 text-red-800 ring-1 ring-red-200">
          <p className="font-semibold">Votre espace transporteur n&apos;a pas pu être chargé.</p>
          {moncompteErreur && <p className="mt-1 text-[14px]">{moncompteErreur}</p>}
          <button onClick={() => dispatch(fetchMonCompteTransporteur())} className="mt-3 rounded-xl bg-white px-4 py-2 text-[14px] font-semibold ring-1 ring-red-200 hover:bg-red-100">
            Réessayer
          </button>
        </div>
      </main>
    );
  }

  const statut = STATUT_COMPTE[moncompte?.statut] ?? STATUT_COMPTE.active;
  const tarifs: any[] = Array.isArray(moncompte?.trajets) ? moncompte.trajets : [];

  return (
    <main className="w-full bg-slate-50 pb-16">
      <section className="bg-primary-green">
        <div className="section-container flex flex-wrap items-end justify-between gap-4 px-5 pb-10 pt-10 md:px-10 lg:px-20">
          <div>
            <p className="text-[13px] font-semibold uppercase tracking-wider text-emerald-100">Espace transporteur</p>
            <h1 className="mt-1 text-[28px] font-bold text-white md:text-[34px]">{moncompte?.nom}</h1>
            <p className="mt-1 text-[14.5px] text-emerald-50">
              {[moncompte?.contact_nom, moncompte?.phone, moncompte?.email].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className={`rounded-full px-3 py-1 text-[13px] font-semibold ${statut.color}`}>{statut.label}</span>
            {!edition && (
              <button onClick={() => { setEdition(true); setEnregistre(false); }} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-[14px] font-semibold text-primary-green shadow-sm hover:bg-emerald-50">
                <PencilSquareIcon className="h-4 w-4" /> Modifier mes informations et trajets
              </button>
            )}
          </div>
        </div>
      </section>

      {edition && (
        <div className="section-container px-5 pt-8 md:px-10 lg:px-20">
          <FormulaireDemandeTransporteur
            mode="modifier"
            profil={moncompte}
            onAnnuler={() => setEdition(false)}
            onEnregistre={(t) => { dispatch(majMonCompteTransporteur(t)); setEdition(false); setEnregistre(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          />
        </div>
      )}

      {enregistre && !edition && (
        <div className="section-container px-5 pt-6 md:px-10 lg:px-20">
          <p className="rounded-xl bg-emerald-50 px-4 py-3 text-[14px] font-medium text-emerald-800 ring-1 ring-emerald-200" role="status">
            Vos informations et vos trajets ont été enregistrés.
          </p>
        </div>
      )}

      <div className="section-container grid gap-6 px-5 pt-8 md:px-10 lg:grid-cols-[380px_1fr] lg:px-20">
        <section className="h-fit rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200" aria-labelledby="titre-tarifs">
          <h2 id="titre-tarifs" className="flex items-center gap-2 text-[17px] font-bold text-slate-900">
            <MapIcon className="h-5 w-5 text-primary-green" /> Mes trajets et tarifs
          </h2>
          {tarifs.length === 0 ? (
            <p className="mt-3 text-[14px] text-slate-500">Aucun trajet enregistré. Cliquez sur « Modifier mes informations et trajets » pour en ajouter.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {tarifs.map((t, i) => (
                <li key={i} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-[14.5px] font-medium text-slate-800">{t.depart} → {t.arrivee}</p>
                    {libelleDelai(t) && (
                      <p className="mt-0.5 flex items-center gap-1 text-[12.5px] text-slate-500"><ClockIcon className="h-3.5 w-3.5" /> Livraison en {libelleDelai(t)}</p>
                    )}
                  </div>
                  <span className="notranslate shrink-0 rounded-lg bg-emerald-50 px-2.5 py-1 text-[13px] font-semibold text-primary-green">{prixLisible(t)}</span>
                </li>
              ))}
            </ul>
          )}
          {!edition && (
            <button onClick={() => { setEdition(true); setEnregistre(false); }} className="mt-4 inline-flex items-center gap-2 text-[14px] font-semibold text-primary-green hover:underline">
              <BanknotesIcon className="h-4 w-4" /> Ajouter ou modifier un trajet
            </button>
          )}
        </section>

        <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200" aria-labelledby="titre-transports">
          <h2 id="titre-transports" className="flex items-center gap-2 text-[17px] font-bold text-slate-900">
            <TruckIcon className="h-5 w-5 text-primary-green" /> Transports qui me sont confiés
          </h2>
          {loading ? (
            <p className="mt-3 text-[14px] text-slate-500">Chargement…</p>
          ) : trajets.length === 0 ? (
            <p className="mt-3 text-[14px] text-slate-500">Aucun transport assigné pour le moment.</p>
          ) : (
            <div className="mt-3 space-y-3">
              {trajets.map((t: any) => {
                const etape = LIBELLE_ETAPE[t.etape] || LIBELLE_ETAPE.nouvelle;
                return (
                  <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                    <div>
                      <p className="notranslate font-semibold text-slate-900">Transaction : {t.transaction}</p>
                      <p className="text-[13px] text-slate-500">Chauffeur : {t.chauffeur_nom || "—"} · Plaque : {t.vehicule_plaque || "—"}</p>
                      {t.date_depart && <p className="text-[13px] text-slate-500">Départ : {new Date(t.date_depart).toLocaleString("fr-FR")}</p>}
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${etape.color}`}>{etape.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
};

export default Page;
