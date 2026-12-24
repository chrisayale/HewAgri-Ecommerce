"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Dialog, DialogPanel, DialogTitle } from "@headlessui/react";
import { ArrowTopRightOnSquareIcon, EyeIcon, PencilSquareIcon, PlusIcon, TrashIcon, XMarkIcon } from "@heroicons/react/24/outline";
import ConnexionTelephonePin from "@/components/Login/ConnexionTelephonePin";
import { Alerte, Bouton, dateFr } from "@/components/Banque/ui";
import { CustomImage } from "@/components/shared";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { logout, resetAuthStatus } from "@/lib/redux/slices/authSlice";
import {
  chargerMesAnnonces, chargerMonCompte, chargerReferences, CompteAnnonceur, conclureAnnonce, demanderCompteAnnonceur, MonAnnonce, OPERATION, References, StatutAnnonce, supprimerAnnonce,
} from "@/lib/annonces";
import { resolveImageUrl } from "@/utils/resolveImageUrl";
import { Prix } from "./CarteAnnonce";
import { Champ, champ } from "./champs";
import FormulaireAnnonce from "./FormulaireAnnonce";
import PaiementVisibilite from "./PaiementVisibilite";

const STATUTS: Record<StatutAnnonce, string> = {
  brouillon: "bg-slate-100 text-slate-700", en_attente_paiement: "bg-amber-100 text-amber-800", publiee: "bg-emerald-100 text-emerald-800",
  expiree: "bg-slate-200 text-slate-700", suspendue: "bg-red-100 text-red-700", conclue: "bg-sky-100 text-sky-800",
};
const jours = (d: string | null) => (d ? Math.max(0, Math.ceil((new Date(d).getTime() - Date.now()) / 86400000)) : 0);

/* --------------------- Demande « Devenir annonceur » --------------------- */

function Demande({ connecte, telephone, onEnvoyee }: { connecte: boolean; telephone: string; onEnvoyee?: () => void }) {
  const [f, setF] = useState({ nom: "", contact_nom: "", phone: "", email: "", adresse: "", activite: "", site_web: "" });
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const [merci, setMerci] = useState("");
  const maj = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (envoi) return;
    setEnvoi(true); setErreur("");
    try { setMerci(await demanderCompteAnnonceur({ ...f, phone: f.phone || telephone }, connecte)); onEnvoyee?.(); } catch (x: any) { setErreur(x.message); } finally { setEnvoi(false); }
  };
  if (merci) return <Alerte ton="vert" titre="Demande envoyée">{merci}</Alerte>;
  return (
    <form onSubmit={envoyer} className="space-y-4">
      <Champ label="Votre nom ou celui de votre entreprise"><input className={champ} required minLength={2} maxLength={120} value={f.nom} onChange={maj("nom")} /></Champ>
      {connecte && telephone ? <p className="text-[14px] text-slate-600">La demande portera sur votre compte <span className="notranslate font-semibold text-slate-900">{telephone}</span>.</p>
        : <Champ label="Téléphone" aide="Ce sera votre identifiant de connexion."><input className={champ} type="tel" required value={f.phone} onChange={maj("phone")} placeholder="0991234567" /></Champ>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Champ label="Email (facultatif)"><input className={champ} type="email" value={f.email} onChange={maj("email")} /></Champ>
        <Champ label="Adresse (facultatif)"><input className={champ} maxLength={200} value={f.adresse} onChange={maj("adresse")} /></Champ>
      </div>
      <Champ label="Que voulez-vous publier ?"><textarea className={`${champ} min-h-24`} required maxLength={600} value={f.activite} onChange={maj("activite")} placeholder="Ex. deux parcelles à louer à Rutshuru et un tracteur" /></Champ>
      <input className="hidden" tabIndex={-1} autoComplete="off" aria-hidden value={f.site_web} onChange={maj("site_web")} />
      {erreur ? <Alerte ton="rouge">{erreur}</Alerte> : null}
      <Bouton type="submit" variante="primaire" className="w-full py-3.5 text-[15px]" disabled={envoi}>{envoi ? "Envoi…" : "Envoyer ma demande"}</Bouton>
    </form>
  );
}

const Accueil = ({ children }: { children: React.ReactNode }) => (
  <main className="w-full bg-slate-50 pb-16">
    <section className="bg-primary-green">
      <div className="section-container px-5 py-10 md:px-10 lg:px-20">
        <h1 className="max-w-3xl text-[28px] font-bold leading-tight text-white md:text-[36px]">Vendez ou louez vos parcelles et votre matériel agricole</h1>
        <p className="mt-2 max-w-2xl text-[15.5px] text-emerald-50">Votre compte est validé par HewAgri. Ensuite vous publiez, vous choisissez la durée de visibilité et vous payez par mobile money.</p>
        <Link href="/annonces" className="mt-5 inline-block text-[15px] font-semibold text-white underline underline-offset-4">Voir les annonces en ligne</Link>
      </div>
    </section>
    <div className="section-container px-5 pt-8 md:px-10 lg:px-20">{children}</div>
  </main>
);
const Bloc = ({ titre, texte, children }: { titre: string; texte?: string; children?: React.ReactNode }) => (
  <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 md:p-8">
    <h2 className="text-[20px] font-bold text-slate-900">{titre}</h2>
    {texte ? <p className="mt-1 text-[14.5px] text-slate-600">{texte}</p> : null}
    {children ? <div className="mt-6">{children}</div> : null}
  </section>
);

/* ------------------------------ Mes annonces ------------------------------ */

function Ligne({ a, onModifier, onPayer, onConclure, onSupprimer }: { a: MonAnnonce; onModifier: () => void; onPayer: () => void; onConclure: () => void; onSupprimer: () => void }) {
  const enLigne = a.statut === "publiee", reste = jours(a.date_expiration);
  return (
    <li className="flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:flex-row">
      <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:w-44">
        {a.images[0] ? <CustomImage src={resolveImageUrl(a.images[0])} alt="" fill sizes="(max-width: 640px) 100vw, 176px" className="object-cover" /> : <span className="flex h-full items-center justify-center text-[13px] text-slate-400">Sans photo</span>}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
          <span className={`rounded-lg px-2 py-0.5 font-bold ${OPERATION[a.operation].classe}`}>{OPERATION[a.operation].libelle}</span>
          <span className={`rounded-lg px-2 py-0.5 font-semibold ${STATUTS[a.statut]}`}>{a.libelle_statut}</span>
          <span className="notranslate text-slate-400">{a.reference}</span>
        </div>
        <p className="mt-1.5 text-[16px] font-semibold text-slate-900">{a.titre}</p>
        <Prix a={a} />
        <p className="mt-1 flex flex-wrap gap-x-4 text-[13.5px] text-slate-500">
          {enLigne ? <span className={reste <= 5 ? "font-semibold text-amber-700" : ""}>Visible jusqu&apos;au {dateFr(a.date_expiration)} ({reste} j)</span> : a.statut === "expiree" ? <span>Expirée le {dateFr(a.date_expiration)}</span> : null}
          {a.deja_payee ? <span className="inline-flex items-center gap-1"><EyeIcon className="h-4 w-4" />{a.vues} vue{a.vues > 1 ? "s" : ""}</span> : null}
        </p>
        {a.statut === "suspendue" ? <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-[13.5px] text-red-800">Motif : {a.motif_suspension}</p> : null}
        <div className="mt-auto flex flex-wrap gap-2 pt-3">
          {a.statut !== "suspendue" && a.statut !== "conclue" ? <Bouton variante={enLigne ? "secondaire" : "primaire"} onClick={onPayer}>{enLigne ? "Prolonger" : a.statut === "en_attente_paiement" ? "Suivre le paiement" : a.statut === "expiree" ? "Republier" : "Publier"}</Bouton> : null}
          {enLigne || a.statut === "conclue" ? <Bouton onClick={onConclure}>{a.statut === "conclue" ? "Remettre en ligne" : a.operation === "vente" ? "Marquer vendue" : "Marquer louée"}</Bouton> : null}
          {enLigne ? <Link href={`/annonces/${a.id}`} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold text-slate-600 hover:bg-slate-100"><ArrowTopRightOnSquareIcon className="h-4 w-4" />Voir</Link> : null}
          <Bouton variante="fantome" onClick={onModifier}><PencilSquareIcon className="h-4 w-4" />Modifier</Bouton>
          <Bouton variante="fantome" onClick={onSupprimer}><TrashIcon className="h-4 w-4" />Supprimer</Bouton>
        </div>
      </div>
    </li>
  );
}

function MesAnnonces({ compte, onExpire }: { compte: CompteAnnonceur; onExpire: () => void }) {
  const [refs, setRefs] = useState<References | null>(null);
  const [annonces, setAnnonces] = useState<MonAnnonce[] | null>(null);
  const [erreur, setErreur] = useState("");
  const [edition, setEdition] = useState<MonAnnonce | "nouvelle" | null>(null);
  const [paiement, setPaiement] = useState<number | null>(null);
  const [aSupprimer, setASupprimer] = useState<MonAnnonce | null>(null);

  const traiter = useCallback((e: any) => { if (e.code === 401) onExpire(); else setErreur(e.message); }, [onExpire]);
  const charger = useCallback(() => {
    setErreur("");
    Promise.all([chargerMesAnnonces(), chargerReferences()]).then(([a, r]) => { setAnnonces(a); setRefs(r); }).catch(traiter);
  }, [traiter]);
  useEffect(() => { charger(); }, [charger]);
  const remplacer = (a: MonAnnonce) => setAnnonces((l) => (l?.some((x) => x.id === a.id) ? l.map((x) => (x.id === a.id ? a : x)) : [a, ...(l || [])]));
  const enPaiement = annonces?.find((a) => a.id === paiement);

  return (
    <main className="w-full bg-slate-50 pb-16">
      <section className="bg-primary-green">
        <div className="section-container flex flex-wrap items-end justify-between gap-4 px-5 py-9 md:px-10 lg:px-20">
          <div><h1 className="text-[26px] font-bold text-white md:text-[32px]">{edition ? (edition === "nouvelle" ? "Nouvelle annonce" : "Modifier l'annonce") : "Mes annonces"}</h1><p className="mt-1 text-[14.5px] text-emerald-50">{compte.nom} · <span className="notranslate">{compte.phone}</span></p></div>
          {!edition && refs ? <button onClick={() => setEdition("nouvelle")} className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-[15px] font-semibold text-primary-green shadow-sm hover:bg-emerald-50"><PlusIcon className="h-5 w-5" />Nouvelle annonce</button> : null}
        </div>
      </section>
      <div className={`section-container px-5 pt-7 md:px-10 lg:px-20 ${edition ? "max-w-4xl" : ""}`}>
        {erreur ? <div className="mb-5"><Alerte ton="rouge">{erreur} <button className="ml-2 font-semibold underline" onClick={charger}>Recharger</button></Alerte></div> : null}
        {edition && refs ? (
          <FormulaireAnnonce refs={refs} annonce={edition === "nouvelle" ? null : edition} telephone={compte.phone} onAnnuler={() => { setEdition(null); charger(); }}
            onEnregistree={(a, payer) => { remplacer(a); setEdition(null); window.scrollTo({ top: 0 }); if (payer) setPaiement(a.id); }} />
        ) : !annonces ? (erreur ? null : <div className="h-44 animate-pulse rounded-2xl bg-slate-200/70" />) : annonces.length === 0 ? (
          <div className="rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-slate-200">
            <p className="text-[17px] font-semibold text-slate-900">Vous n&apos;avez pas encore d&apos;annonce</p>
            <p className="mt-1 text-[14.5px] text-slate-500">Décrivez votre parcelle ou votre matériel, ajoutez des photos, puis choisissez la durée de visibilité.</p>
            <Bouton variante="primaire" className="mt-5 px-5 py-3 text-[15px]" onClick={() => setEdition("nouvelle")}>Créer ma première annonce</Bouton>
          </div>
        ) : (
          <ul className="space-y-4">{annonces.map((a) => (
            <Ligne key={a.id} a={a} onModifier={() => { setEdition(a); window.scrollTo({ top: 0 }); }} onSupprimer={() => setASupprimer(a)}
              onPayer={() => { if (a.images.length) setPaiement(a.id); else { setErreur("Ajoutez au moins une photo avant de publier."); setEdition(a); } }}
              onConclure={() => conclureAnnonce(a.id, a.statut !== "conclue").then(remplacer).catch(traiter)} />
          ))}</ul>
        )}
      </div>

      <Dialog open={Boolean(enPaiement)} onClose={() => setPaiement(null)} className="relative z-[60]">
        <div className="fixed inset-0 bg-black/50" aria-hidden />
        <div className="fixed inset-0 overflow-y-auto"><div className="flex min-h-full items-center justify-center p-4">
          <DialogPanel className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div className="min-w-0"><DialogTitle className="text-[19px] font-bold text-slate-900">Publier l&apos;annonce</DialogTitle><p className="truncate text-[14px] text-slate-500">{enPaiement?.titre}</p></div>
              <button onClick={() => setPaiement(null)} aria-label="Fermer" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><XMarkIcon className="h-5 w-5" /></button>
            </div>
            {enPaiement && refs ? <PaiementVisibilite key={enPaiement.id} annonce={enPaiement} tarifs={refs.tarifs_visibilite} telephone={compte.phone} onMaj={remplacer} onFermer={() => setPaiement(null)} /> : null}
          </DialogPanel>
        </div></div>
      </Dialog>

      <Dialog open={Boolean(aSupprimer)} onClose={() => setASupprimer(null)} className="relative z-[60]">
        <div className="fixed inset-0 bg-black/50" aria-hidden />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <DialogPanel className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <DialogTitle className="text-[18px] font-bold text-slate-900">Supprimer « {aSupprimer?.titre} » ?</DialogTitle>
            <p className="mt-2 text-[14.5px] text-slate-600">{aSupprimer?.statut === "publiee" ? `L'annonce quitte le site et les ${jours(aSupprimer.date_expiration)} jours de visibilité restants sont perdus.` : "L'annonce ne pourra pas être récupérée."}</p>
            <div className="mt-6 flex justify-end gap-3"><Bouton onClick={() => setASupprimer(null)}>Garder l&apos;annonce</Bouton><Bouton variante="danger" onClick={() => { const a = aSupprimer!; setASupprimer(null); supprimerAnnonce(a.id).then(() => setAnnonces((l) => l!.filter((x) => x.id !== a.id))).catch(traiter); }}>Supprimer</Bouton></div>
          </DialogPanel>
        </div>
      </Dialog>
    </main>
  );
}

/* --------------------------------- Espace --------------------------------- */

export default function EspaceAnnonceur() {
  const dispatch = useAppDispatch();
  const { isAuthenticated } = useAppSelector((s) => s.auth);
  const [etat, setEtat] = useState<{ compte: CompteAnnonceur | null; telephone: string | null } | null>(null);
  const [erreur, setErreur] = useState("");
  const [expiree, setExpiree] = useState(false);

  const expirer = useCallback(() => { setExpiree(true); setEtat(null); dispatch(logout()); }, [dispatch]);
  const charger = useCallback(() => {
    setErreur("");
    chargerMonCompte().then(setEtat).catch((e) => { if (e.code === 401) expirer(); else setErreur(e.message); });
  }, [expirer]);
  useEffect(() => { document.title = "Espace annonceur | HewAgri"; dispatch(resetAuthStatus()); }, [dispatch]);
  useEffect(() => { if (isAuthenticated) { setExpiree(false); charger(); } else setEtat(null); }, [isAuthenticated, charger]);

  if (!isAuthenticated) return (
    <Accueil>
      {expiree ? <div className="mb-6"><Alerte titre="Votre session a expiré">Reconnectez-vous avec votre numéro et votre code PIN.</Alerte></div> : null}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Bloc titre="Se connecter" texte="Déjà annonceur, ou déjà un compte HewAgri."><ConnexionTelephonePin /></Bloc>
        <Bloc titre="Devenir annonceur" texte="HewAgri examine votre demande et vous prévient par SMS."><Demande connecte={false} telephone="" /></Bloc>
      </div>
    </Accueil>
  );
  if (erreur) return <Accueil><Alerte ton="rouge">{erreur} <button className="ml-2 font-semibold underline" onClick={charger}>Réessayer</button></Alerte></Accueil>;
  if (!etat) return <main className="flex min-h-[50vh] items-center justify-center"><span className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-100 border-t-primary-green" aria-label="Chargement" /></main>;

  const { compte, telephone } = etat;
  if (compte?.statut === "active") return <MesAnnonces compte={compte} onExpire={expirer} />;
  return (
    <Accueil>
      <div className="max-w-2xl">
        {compte?.statut === "en_attente" ? <Bloc titre="Votre demande est à l'étude" texte={`HewAgri examine la demande de « ${compte.nom} ». Vous recevrez un SMS au ${compte.phone} dès sa validation.`} />
          : compte?.statut === "inactive" ? <Bloc titre="Votre compte annonceur est suspendu" texte="Vos annonces ne sont plus visibles. Contactez HewAgri pour le réactiver."><Link href="/contact" className="font-semibold text-primary-green underline">Nous contacter</Link></Bloc>
            : (
              <Bloc titre="Devenir annonceur" texte="HewAgri examine votre demande et vous prévient par SMS.">
                {compte?.statut === "rejetee" ? <div className="mb-5"><Alerte ton="rouge" titre="Votre demande précédente n'a pas été acceptée">{compte.motif_rejet}</Alerte></div> : null}
                <Demande connecte telephone={telephone || ""} onEnvoyee={charger} />
              </Bloc>
            )}
      </div>
    </Accueil>
  );
}
