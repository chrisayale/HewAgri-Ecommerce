"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Dialog, DialogPanel, DialogTitle } from "@headlessui/react";
import { PencilSquareIcon, PhoneIcon, PlusIcon, TrashIcon, XMarkIcon } from "@heroicons/react/24/outline";
import ConnexionTelephonePin from "@/components/Login/ConnexionTelephonePin";
import { Case, Champ, champ, Choix } from "@/components/Annonces/champs";
import { Alerte, Bouton, dateFr } from "@/components/Banque/ui";
import { prixFr } from "@/lib/annonces";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { logout, resetAuthStatus } from "@/lib/redux/slices/authSlice";
import { fetchProvinces } from "@/lib/redux/slices/provincesSlice";
import {
  avancerCommande, chargerMesCommandes, chargerMesOffres, chargerMonCatalogue, chargerMonCompte, chargerReferences, CommandeRecue, CompteSemencier, demanderCompte, MonOffre, Produit, References, StatutCommande, supprimerOffre,
} from "@/lib/semences";
import { nomComplet, PhotoProduit } from "./CarteProduit";
import FormulaireOffre from "./FormulaireOffre";

/* --------------------- Demande « Devenir semencier » --------------------- */

function Demande({ connecte, telephone, onEnvoyee }: { connecte: boolean; telephone: string; onEnvoyee?: () => void }) {
  const dispatch = useAppDispatch();
  const provinces: any = useAppSelector((s: any) => s.provinces?.provinces?.data?.rows ?? s.provinces?.provinces?.data ?? []);
  const [refs, setRefs] = useState<References | null>(null);
  const [f, setF] = useState({ nom: "", structure: "", contact_nom: "", phone: "", email: "", id_province: "", adresse: "", numero_agrement: "", presentation: "", vend_semences: false, vend_phyto: false, site_web: "" });
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const [merci, setMerci] = useState("");
  useEffect(() => { dispatch(fetchProvinces()); chargerReferences().then(setRefs).catch((e) => setErreur(e.message)); }, [dispatch]);
  const maj = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (envoi) return;
    setEnvoi(true); setErreur("");
    try { setMerci(await demanderCompte({ ...f, phone: f.phone || telephone }, connecte)); onEnvoyee?.(); } catch (x: any) { setErreur(x.message); } finally { setEnvoi(false); }
  };
  if (merci) return <Alerte ton="vert" titre="Demande envoyée">{merci}</Alerte>;
  return (
    <form onSubmit={envoyer} className="space-y-4">
      <Champ label="Nom de l'entreprise ou de l'organisation"><input className={champ} required minLength={2} maxLength={120} value={f.nom} onChange={maj("nom")} /></Champ>
      <Champ label="Type d'organisation"><Choix valeur={f.structure} options={refs?.structures || {}} vide="Choisir" onChange={(v) => setF({ ...f, structure: v })} /></Champ>
      <fieldset className="space-y-2.5"><legend className="mb-2 text-[14px] font-semibold text-slate-800">Que vendez-vous ?</legend>
        <Case coche={f.vend_semences} onChange={(v) => setF({ ...f, vend_semences: v })}>Des semences, boutures ou plants</Case>
        <Case coche={f.vend_phyto} onChange={(v) => setF({ ...f, vend_phyto: v })}>Des produits phytosanitaires</Case>
      </fieldset>
      <Champ label="Numéro d'agrément ou d'autorisation de vente" aide="HewAgri le vérifie avant de valider."><input className={champ} required maxLength={120} value={f.numero_agrement} onChange={maj("numero_agrement")} /></Champ>
      {connecte && telephone ? <p className="text-[14px] text-slate-600">La demande portera sur votre compte <span className="notranslate font-semibold text-slate-900">{telephone}</span>.</p>
        : <Champ label="Téléphone" aide="Ce sera votre identifiant de connexion."><input className={champ} type="tel" required value={f.phone} onChange={maj("phone")} placeholder="0991234567" /></Champ>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Champ label="Personne à contacter"><input className={champ} maxLength={120} value={f.contact_nom} onChange={maj("contact_nom")} /></Champ>
        <Champ label="Email (facultatif)"><input className={champ} type="email" value={f.email} onChange={maj("email")} /></Champ>
        <Champ label="Province"><Choix valeur={f.id_province} vide="Choisir" options={Object.fromEntries((Array.isArray(provinces) ? provinces : []).map((p: any) => [p.id, p.province]))} onChange={(v) => setF({ ...f, id_province: v })} /></Champ>
        <Champ label="Adresse du point de vente"><input className={champ} required maxLength={200} value={f.adresse} onChange={maj("adresse")} /></Champ>
      </div>
      <Champ label="Présentation (facultatif)"><textarea className={`${champ} min-h-20`} maxLength={600} value={f.presentation} onChange={maj("presentation")} /></Champ>
      <input className="hidden" tabIndex={-1} autoComplete="off" aria-hidden value={f.site_web} onChange={maj("site_web")} />
      {erreur ? <Alerte ton="rouge">{erreur}</Alerte> : null}
      <Bouton type="submit" variante="primaire" className="w-full py-3.5 text-[15px]" disabled={envoi}>{envoi ? "Envoi…" : "Envoyer ma demande"}</Bouton>
    </form>
  );
}

const Entete = ({ titre, texte, children }: { titre: string; texte: React.ReactNode; children?: React.ReactNode }) => (
  <section className="bg-primary-green"><div className="section-container flex flex-wrap items-end justify-between gap-4 px-5 py-9 md:px-10 lg:px-20"><div className="max-w-3xl"><h1 className="text-[27px] font-bold leading-tight text-white md:text-[34px]">{titre}</h1><p className="mt-1.5 text-[15px] text-emerald-50">{texte}</p></div>{children}</div></section>
);
const Accueil = ({ children }: { children: React.ReactNode }) => (
  <main className="w-full bg-slate-50 pb-16">
    <Entete titre="Vendez vos semences et vos produits phytosanitaires" texte="HewAgri vérifie votre agrément et choisit les produits du catalogue. Vous fixez vos prix et vos stocks, les clients paient par mobile money.">
      <Link href="/semences" className="text-[15px] font-semibold text-white underline underline-offset-4">Voir le catalogue</Link>
    </Entete>
    <div className="section-container px-5 pt-8 md:px-10 lg:px-20">{children}</div>
  </main>
);
const Bloc = ({ titre, texte, children }: { titre: string; texte?: string; children?: React.ReactNode }) => (
  <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 md:p-8"><h2 className="text-[20px] font-bold text-slate-900">{titre}</h2>{texte ? <p className="mt-1 text-[14.5px] text-slate-600">{texte}</p> : null}{children ? <div className="mt-6">{children}</div> : null}</section>
);

/* ------------------------------- Commandes ------------------------------- */

const COULEURS: Record<StatutCommande, string> = { a_payer: "bg-slate-100 text-slate-700", payee: "bg-amber-100 text-amber-900", prete: "bg-sky-100 text-sky-900", expediee: "bg-sky-100 text-sky-900", livree: "bg-emerald-100 text-emerald-900", annulee: "bg-rose-100 text-rose-800" };
const ACTIONS: Partial<Record<StatutCommande, string>> = { prete: "Marquer prête", expediee: "Partie en livraison", livree: "Remise au client" };

function CommandeLigne({ c, onAvancer }: { c: CommandeRecue; onAvancer: (s: StatutCommande) => Promise<void> }) {
  const [envoi, setEnvoi] = useState(false);
  const suites = c.suites.filter((s) => c.remise === "livraison" || s !== "expediee");
  const agir = async (s: StatutCommande) => { if (s === "livree" && !window.confirm("Le client a bien reçu la commande ? Cette étape est définitive.")) return; setEnvoi(true); await onAvancer(s); setEnvoi(false); };
  return (
    <li className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="flex flex-wrap items-center gap-2"><span className={`rounded-lg px-2 py-0.5 text-[12.5px] font-bold ${COULEURS[c.statut]}`}>{c.libelle_statut}</span><span className="notranslate text-[13px] text-slate-400">{c.reference}</span></p><p className="mt-1.5 text-[16px] font-semibold text-slate-900">{c.acheteur_nom}</p><a href={`tel:${c.acheteur_phone}`} className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-primary-green"><PhoneIcon className="h-4 w-4" /><span className="notranslate">{c.acheteur_phone}</span></a></div>
        <div className="text-right"><p className="notranslate text-[18px] font-bold tabular-nums text-slate-900">{prixFr(c.total, c.devise)}</p>{c.commission && c.statut !== "annulee" ? <p className="text-[13px] text-slate-500">Vous recevez <span className="notranslate font-semibold">{prixFr(c.net, c.devise)}</span> après {c.taux_commission} % de commission</p> : null}</div>
      </div>
      <ul className="mt-3 space-y-1 text-[14px] text-slate-700">{c.lignes.map((l) => <li key={l.id}><b>{l.qte} ×</b> {l.nom}, {l.conditionnement}{l.numero_lot ? ` (lot ${l.numero_lot})` : ""}</li>)}</ul>
      <p className="mt-2 text-[14px] text-slate-600">{c.remise === "livraison" ? `À livrer : ${c.adresse}.` : "Le client vient chercher la commande."} Payée le {dateFr(c.date_paiement, true)}.</p>
      {c.stock_insuffisant && c.statut !== "annulee" ? <div className="mt-3"><Alerte titre="Stock insuffisant au moment du paiement">Appelez le client et prévenez HewAgri si vous ne pouvez pas livrer.</Alerte></div> : null}
      {c.motif_annulation ? <p className="mt-2 text-[14px] text-rose-700">Motif : {c.motif_annulation}</p> : null}
      {c.statut === "livree" ? <p className="mt-2 text-[14px] font-medium text-slate-700">{c.verse_le ? `Versé par HewAgri le ${dateFr(c.verse_le)} (${c.versement_reference})` : "Versement par HewAgri à venir"}</p> : null}
      {suites.length ? <div className="mt-4 flex flex-wrap gap-2">{suites.map((s, i) => <Bouton key={s} variante={i ? "secondaire" : "primaire"} disabled={envoi} onClick={() => agir(s)}>{ACTIONS[s]}</Bouton>)}</div> : null}
    </li>
  );
}

/* --------------------------------- Gestion --------------------------------- */

function Gestion({ compte, onExpire }: { compte: CompteSemencier; onExpire: () => void }) {
  const [refs, setRefs] = useState<References | null>(null);
  const [catalogue, setCatalogue] = useState<Produit[]>([]);
  const [offres, setOffres] = useState<MonOffre[] | null>(null);
  const [commandes, setCommandes] = useState<CommandeRecue[] | null>(null);
  const [onglet, setOnglet] = useState<"commandes" | "offres">("offres");
  const [edition, setEdition] = useState<MonOffre | "nouvelle" | null>(null);
  const [erreur, setErreur] = useState("");
  const traiter = useCallback((e: any) => { if (e.code === 401) onExpire(); else setErreur(e.message); }, [onExpire]);
  const charger = useCallback(async () => {
    setErreur("");
    try { const [r, c, o, x] = await Promise.all([chargerReferences(), chargerMonCatalogue(), chargerMesOffres(), chargerMesCommandes()]); setRefs(r); setCatalogue(c); setOffres(o); setCommandes(x); return x; } catch (e) { traiter(e); return null; }
  }, [traiter]);
  useEffect(() => { charger().then((x) => { if (x?.some((c) => c.suites.length)) setOnglet("commandes"); }); }, [charger]);
  const aTraiter = commandes?.filter((c) => c.suites.length).length || 0;
  const etatOffre = (o: MonOffre): [string, string] => o.suspendue ? ["Suspendue par HewAgri", "bg-rose-100 text-rose-800"] : !o.produit.en_vente ? ["Produit retiré du catalogue", "bg-slate-200 text-slate-700"] : o.disponible ? ["En vente", "bg-emerald-100 text-emerald-900"] : !o.en_ligne ? ["Masquée", "bg-slate-200 text-slate-700"] : o.stock < 1 ? ["Stock épuisé", "bg-amber-100 text-amber-900"] : ["Lot périmé", "bg-amber-100 text-amber-900"];

  return (
    <main className="w-full bg-slate-50 pb-16">
      <Entete titre="Mon espace semencier" texte={<>{compte.nom} · <span className="notranslate">{compte.phone}</span></>}>
        {refs ? <button onClick={() => setEdition("nouvelle")} className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-[15px] font-semibold text-primary-green shadow-sm hover:bg-emerald-50"><PlusIcon className="h-5 w-5" />Vendre un produit</button> : null}
      </Entete>
      <div className="section-container px-5 pt-6 md:px-10 lg:px-20">
        <div className="mb-5 flex gap-2">{([["offres", "Mes offres", offres?.length], ["commandes", "Commandes", aTraiter]] as const).map(([k, l, n]) => <button key={k} onClick={() => setOnglet(k)} aria-pressed={onglet === k} className={`rounded-xl px-4 py-2.5 text-[14.5px] font-semibold ${onglet === k ? "bg-primary-green text-white shadow-sm" : "bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50"}`}>{l}{n ? <span className="ml-2 tabular-nums opacity-75">{n}</span> : null}</button>)}</div>
        {erreur ? <div className="mb-5"><Alerte ton="rouge">{erreur} <button className="ml-2 font-semibold underline" onClick={charger}>Recharger</button></Alerte></div> : null}
        {!offres || !commandes ? (erreur ? null : <div className="h-44 animate-pulse rounded-2xl bg-slate-200/70" />) : onglet === "commandes" ? (
          commandes.length ? <ul className="space-y-4">{commandes.map((c) => <CommandeLigne key={c.id} c={c} onAvancer={(s) => avancerCommande(c.id, s).then((n) => setCommandes((l) => l!.map((x) => (x.id === n.id ? n : x)))).catch(traiter)} />)}</ul>
            : <div className="rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-slate-200"><p className="text-[17px] font-semibold text-slate-900">Aucune commande pour le moment</p><p className="mt-1 text-[14.5px] text-slate-500">Vous recevez un SMS dès qu&apos;un client a payé.</p></div>
        ) : offres.length ? (
          <ul className="grid gap-4 md:grid-cols-2">{offres.map((o) => { const [l, cl] = etatOffre(o); return (
            <li key={o.id} className="flex gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
              <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100"><PhotoProduit p={o.produit} image={o.produit.images[0]} sizes="96px" /></div>
              <div className="min-w-0 flex-1">
                <span className={`rounded-lg px-2 py-0.5 text-[12.5px] font-bold ${cl}`}>{l}</span>
                <p className="mt-1 text-[15.5px] font-semibold text-slate-900">{nomComplet(o.produit)}</p>
                <p className="text-[14px] text-slate-600"><b className="notranslate tabular-nums text-slate-900">{prixFr(o.prix, o.devise)}</b> pour {o.conditionnement}, {o.stock} en stock</p>
                <p className="text-[13px] text-slate-500">Lot {o.numero_lot}{o.date_expiration ? `, jusqu'au ${dateFr(o.date_expiration)}` : ""}</p>
                {o.motif_suspension ? <p className="mt-1 text-[13px] text-rose-700">Motif : {o.motif_suspension}</p> : null}
                <div className="-ml-3 mt-1 flex">{o.produit.en_vente ? <Bouton variante="fantome" onClick={() => setEdition(o)}><PencilSquareIcon className="h-4 w-4" />Modifier</Bouton> : null}<Bouton variante="fantome" onClick={() => { if (window.confirm(`Supprimer l'offre « ${nomComplet(o.produit)}, ${o.conditionnement} » ?`)) supprimerOffre(o.id).then(charger).catch(traiter); }}><TrashIcon className="h-4 w-4" />Supprimer</Bouton></div>
              </div>
            </li>); })}</ul>
        ) : <div className="rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-slate-200"><p className="text-[17px] font-semibold text-slate-900">Vous ne vendez encore rien</p><p className="mt-1 text-[14.5px] text-slate-500">Choisissez un produit du catalogue, puis indiquez votre prix, votre lot et votre stock.</p><Bouton variante="primaire" className="mt-5 px-5 py-3 text-[15px]" onClick={() => setEdition("nouvelle")}>Vendre un produit</Bouton></div>}
      </div>
      <Dialog open={Boolean(edition)} onClose={() => {}} className="relative z-[60]">
        <div className="fixed inset-0 bg-black/50" aria-hidden />
        <div className="fixed inset-0 overflow-y-auto"><div className="flex min-h-full items-center justify-center p-4">
          <DialogPanel className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-start justify-between gap-4"><DialogTitle className="text-[19px] font-bold text-slate-900">{edition === "nouvelle" ? "Vendre un produit" : "Modifier l'offre"}</DialogTitle><button onClick={() => setEdition(null)} aria-label="Fermer" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><XMarkIcon className="h-5 w-5" /></button></div>
            {edition && refs ? <FormulaireOffre refs={refs} catalogue={catalogue} offre={edition === "nouvelle" ? null : edition} onAnnuler={() => setEdition(null)} onEnregistree={() => { setEdition(null); setOnglet("offres"); charger(); }} /> : null}
          </DialogPanel>
        </div></div>
      </Dialog>
    </main>
  );
}

/* --------------------------------- Espace --------------------------------- */

export default function EspaceSemencier() {
  const dispatch = useAppDispatch();
  const { isAuthenticated } = useAppSelector((s) => s.auth);
  const [etat, setEtat] = useState<{ compte: CompteSemencier | null; telephone: string | null } | null>(null);
  const [erreur, setErreur] = useState("");
  const [expiree, setExpiree] = useState(false);
  const expirer = useCallback(() => { setExpiree(true); setEtat(null); dispatch(logout()); }, [dispatch]);
  const charger = useCallback(() => { setErreur(""); chargerMonCompte().then(setEtat).catch((e) => { if (e.code === 401) expirer(); else setErreur(e.message); }); }, [expirer]);
  useEffect(() => { document.title = "Espace semencier | HewAgri"; dispatch(resetAuthStatus()); }, [dispatch]);
  useEffect(() => { if (isAuthenticated) { setExpiree(false); charger(); } else setEtat(null); }, [isAuthenticated, charger]);

  if (!isAuthenticated) return (
    <Accueil>
      {expiree ? <div className="mb-6"><Alerte titre="Votre session a expiré">Reconnectez-vous avec votre numéro et votre code PIN.</Alerte></div> : null}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Bloc titre="Se connecter" texte="Déjà semencier, ou déjà un compte HewAgri."><ConnexionTelephonePin /></Bloc>
        <Bloc titre="Devenir semencier" texte="HewAgri examine votre demande et vous prévient par SMS."><Demande connecte={false} telephone="" /></Bloc>
      </div>
    </Accueil>
  );
  if (erreur) return <Accueil><Alerte ton="rouge">{erreur} <button className="ml-2 font-semibold underline" onClick={charger}>Réessayer</button></Alerte></Accueil>;
  if (!etat) return <main className="flex min-h-[50vh] items-center justify-center"><span className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-100 border-t-primary-green" aria-label="Chargement" /></main>;
  const { compte, telephone } = etat;
  if (compte?.statut === "active") return <Gestion compte={compte} onExpire={expirer} />;
  return (
    <Accueil>
      <div className="max-w-2xl">
        {compte?.statut === "en_attente" ? <Bloc titre="Votre demande est à l'étude" texte={`HewAgri vérifie l'agrément de « ${compte.nom} ». Vous recevrez un SMS au ${compte.phone} dès la validation.`} />
          : compte?.statut === "inactive" ? <Bloc titre="Votre compte semencier est suspendu" texte="Vos produits ne sont plus visibles. Contactez HewAgri pour le réactiver."><Link href="/contact" className="font-semibold text-primary-green underline">Nous contacter</Link></Bloc>
            : <Bloc titre="Devenir semencier" texte="HewAgri examine votre demande et vous prévient par SMS.">{compte?.statut === "rejetee" ? <div className="mb-5"><Alerte ton="rouge" titre="Votre demande précédente n'a pas été acceptée">{compte.motif_rejet}</Alerte></div> : null}<Demande connecte telephone={telephone || ""} onEnvoyee={charger} /></Bloc>}
      </div>
    </Accueil>
  );
}
