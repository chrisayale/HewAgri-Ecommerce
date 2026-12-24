"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  ArrowPathIcon, ArrowTopRightOnSquareIcon, BuildingOffice2Icon, CheckCircleIcon, ClockIcon, CloudArrowUpIcon, DocumentCheckIcon,
  DocumentTextIcon, ExclamationTriangleIcon, LockClosedIcon, MagnifyingGlassIcon, ShieldCheckIcon, UserGroupIcon, XMarkIcon,
} from "@heroicons/react/24/outline";
import { baseUrl } from "@/constants";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { loginGuichet, logout, resetAuthStatus } from "@/lib/redux/slices/authSlice";
import { Alerte, Bouton, dateFr } from "@/components/Banque/ui";

/* Espace formalisation : les agents du Guichet unique (service de l'État)
   traitent les demandes de formalisation lancées par les coopératives
   depuis leur POS. API : /formalisation/* (controller.formalisation.ts). */

type StatutDemande = "soumise" | "en_cours" | "complement_demande" | "completee" | "rejetee" | "annulee";
const STATUTS: Record<StatutDemande, { l: string; c: string }> = {
  soumise: { l: "Nouvelle", c: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  en_cours: { l: "En traitement", c: "bg-indigo-50 text-indigo-700 ring-indigo-600/20" },
  complement_demande: { l: "Complément demandé", c: "bg-amber-50 text-amber-700 ring-amber-600/20" },
  completee: { l: "Terminée", c: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  rejetee: { l: "Rejetée", c: "bg-rose-50 text-rose-700 ring-rose-600/20" },
  annulee: { l: "Annulée", c: "bg-slate-100 text-slate-600 ring-slate-500/20" },
};
const ACTIONS: Record<string, string> = {
  soumettre: "Demande envoyée par la coopérative", prendre_en_charge: "Prise en charge", demander_complement: "Complément demandé",
  repondre: "Réponse de la coopérative", delivrer: "Document délivré", terminer: "Demande terminée", rejeter: "Demande rejetée", annuler: "Annulée par la coopérative",
};
const FILTRES: [string, string][] = [["actives", "À traiter"], ["soumise", "Nouvelles"], ["en_cours", "En traitement"], ["complement_demande", "Complément demandé"], ["completee", "Terminées"], ["tous", "Toutes"]];

const champ = "w-full rounded-lg border-0 px-3 py-2.5 text-[14px] ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-primary-green";
const lien = (f?: string | null) => (!f ? "#" : /^https?:/.test(f) ? f : `${baseUrl}/${String(f).replace(/^\/+/, "")}`);
const erreurDe = (e: any, defaut: string) => (typeof e?.response?.data?.data === "string" && e.response.data.data) || defaut;
const Pastille = ({ s }: { s: StatutDemande }) => <span className={`inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset ${STATUTS[s]?.c || ""}`}>{STATUTS[s]?.l || s}</span>;

/* ------------------------------------------------------------------ */

function Connexion() {
  const dispatch = useAppDispatch();
  const { loading } = useAppSelector((s) => s.auth);
  const [identifiant, setIdentifiant] = useState("");
  const [pin, setPin] = useState("");
  const [voir, setVoir] = useState(false);
  const [erreur, setErreur] = useState("");
  useEffect(() => { dispatch(resetAuthStatus()); }, [dispatch]);
  const connecter = (e: React.FormEvent) => {
    e.preventDefault();
    setErreur("");
    dispatch(loginGuichet({ identifiant: identifiant.trim(), pin })).unwrap().catch((r: any) => { setErreur(r?.message || "Connexion impossible."); dispatch(resetAuthStatus()); });
  };
  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-2">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-900 via-indigo-800 to-emerald-800 p-8 text-white">
        <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/5" />
        <ShieldCheckIcon className="h-10 w-10 opacity-90" />
        <p className="mt-4 text-[12px] font-semibold uppercase tracking-[0.18em] text-indigo-200">République Démocratique du Congo</p>
        <h1 className="mt-1 text-2xl font-bold">Espace formalisation</h1>
        <p className="mt-2 text-[14px] text-white/80">Réservé aux agents du Guichet unique. Recevez les demandes de formalisation des coopératives agricoles et déposez les documents délivrés.</p>
        <ul className="mt-6 space-y-3 text-[13.5px]">
          {[[DocumentTextIcon, "Dossier complet : identité, comité de gestion, membres et documents déjà vérifiés par HewAgri"], [CloudArrowUpIcon, "Dépôt direct du RCCM, de l’Id. Nat., du certificat SNCOOP… dans le dossier de la coopérative"], [ClockIcon, "Suivi de chaque demande, du dépôt à la clôture"]].map(([I, t], i) => {
            const Icone = I as any;
            return <li key={i} className="flex gap-3"><Icone className="h-5 w-5 shrink-0 text-emerald-200" /><span>{t as string}</span></li>;
          })}
        </ul>
      </div>
      <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Connexion agent</h2>
        <p className="mt-1 text-[13px] text-slate-500">Utilisez le numéro ou l’e-mail enregistré par HewAgri et le code PIN reçu par SMS.</p>
        <form className="mt-6 space-y-4" onSubmit={connecter}>
          <label className="block text-[13px] font-medium text-slate-700">Téléphone ou e-mail
            <input className={`${champ} mt-1`} value={identifiant} onChange={(e) => setIdentifiant(e.target.value)} autoComplete="username" placeholder="+243… ou agent@guichet.cd" />
          </label>
          <label className="block text-[13px] font-medium text-slate-700">Code PIN
            <span className="relative mt-1 block">
              <input className={`${champ} pr-20 tracking-widest`} type={voir ? "text" : "password"} inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} autoComplete="current-password" placeholder="••••••" />
              <button type="button" onClick={() => setVoir((v) => !v)} className="absolute inset-y-0 right-2 my-auto h-7 rounded-md px-2 text-[12px] font-semibold text-slate-500 hover:bg-slate-100">{voir ? "Masquer" : "Afficher"}</button>
            </span>
          </label>
          {erreur ? <Alerte ton="rouge">{erreur}</Alerte> : null}
          <Bouton type="submit" variante="primaire" className="w-full py-2.5" disabled={loading || !identifiant.trim() || !pin}>
            <LockClosedIcon className="h-4 w-4" />{loading ? "Connexion…" : "Se connecter"}
          </Bouton>
        </form>
        <p className="mt-6 border-t border-slate-100 pt-5 text-[12.5px] text-slate-500">Pas encore de compte ? Les comptes du Guichet unique sont créés par l’administration HewAgri.</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Dossier({ id, onFermer, onChange }: { id: number; onFermer: () => void; onChange: () => void }) {
  const [donnees, setDonnees] = useState<any>(null);
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [texte, setTexte] = useState("");
  const [mode, setMode] = useState<null | "complement" | "rejeter" | "terminer">(null);
  const [depot, setDepot] = useState<Record<string, { numero: string; fichier: File | null }>>({});

  const charger = useCallback(() => {
    axios.get(`${baseUrl}/api/formalisation/demandes/${id}`).then((r) => setDonnees(r.data?.data)).catch((e) => setErreur(erreurDe(e, "Dossier introuvable.")));
  }, [id]);
  useEffect(() => { charger(); }, [charger]);

  const agir = async (chemin: string, corps: any = {}) => {
    setEnCours(true); setErreur("");
    try { await axios.put(`${baseUrl}/api/formalisation/demandes/${id}/${chemin}`, corps); setMode(null); setTexte(""); charger(); onChange(); }
    catch (e) { setErreur(erreurDe(e, "Action impossible.")); }
    finally { setEnCours(false); }
  };
  const deposer = async (categorie: string) => {
    const d = depot[categorie];
    if (!d?.fichier) return;
    const fd = new FormData();
    fd.append("fichier", d.fichier);
    fd.append("categorie", categorie);
    if (d.numero.trim()) fd.append("numero", d.numero.trim());
    setEnCours(true); setErreur("");
    try { await axios.post(`${baseUrl}/api/formalisation/demandes/${id}/documents`, fd); setDepot((x) => ({ ...x, [categorie]: { numero: "", fichier: null } })); charger(); onChange(); }
    catch (e) { setErreur(erreurDe(e, "Dépôt impossible.")); }
    finally { setEnCours(false); }
  };

  const dm = donnees?.demande, ds = donnees?.dossier, c = dm?.cooperative;
  const peutDeposer = dm && ["en_cours", "complement_demande"].includes(dm.statut);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40" onClick={onFermer}>
      <div className="h-full w-full max-w-2xl overflow-y-auto bg-slate-50 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200 bg-white px-5 py-4">
          <div className="min-w-0 flex-1">
            <p className="text-[12px] text-slate-500">Demande de formalisation</p>
            <p className="truncate text-[17px] font-bold text-slate-900">{dm?.reference || "…"}</p>
          </div>
          {dm ? <Pastille s={dm.statut} /> : null}
          <button onClick={onFermer} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><XMarkIcon className="h-5 w-5" /></button>
        </div>
        {!donnees ? (
          <div className="p-6">{erreur ? <Alerte ton="rouge">{erreur}</Alerte> : <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />}</div>
        ) : (
          <div className="space-y-4 p-5">
            {erreur ? <Alerte ton="rouge">{erreur}</Alerte> : null}

            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-start gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-emerald-50 text-[13px] font-bold text-emerald-800 ring-1 ring-emerald-100">{(c?.sigle || c?.cooperative || "?").slice(0, 3).toUpperCase()}</span>
                <div className="min-w-0">
                  <p className="text-[16px] font-bold text-slate-900">{c?.cooperative}</p>
                  <p className="text-[12.5px] text-slate-500">{[c?.sigle, c?.territoire, c?.province].filter(Boolean).join(" · ")}</p>
                </div>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
                {[
                  ["Forme visée", dm.libelle_forme_visee || "Non précisée"],
                  ["Statut actuel", c?.isformel ? "Formelle" : "Informelle"],
                  ["Membres enregistrés", `${ds?.membres ?? 0}${ds?.membres_declares ? ` sur ${ds.membres_declares} déclarés` : ""}`],
                  ["Date de création", ds?.date_creation ? dateFr(ds.date_creation) : "—"],
                  ["Adresse", ds?.adresse || "—"],
                  ["Contact", [c?.phone, c?.email].filter(Boolean).join(" · ") || "—"],
                  ["Responsable", ds?.responsable ? [ds.responsable.nom, ds.responsable.phone].filter(Boolean).join(" · ") : "—"],
                  ["N° d’enregistrement", ds?.num_enregistrement || "—"],
                ].map(([k, v]) => (
                  <div key={k as string} className="min-w-0"><dt className="text-[11.5px] text-slate-500">{k}</dt><dd className="truncate font-medium text-slate-800">{v}</dd></div>
                ))}
              </dl>
              {dm.message ? <p className="mt-4 rounded-xl bg-slate-50 p-3 text-[13px] text-slate-700">« {dm.message} »</p> : null}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[14px] font-bold text-slate-900">Documents demandés</h3>
                <span className="text-[12px] text-slate-500">{dm.avancement.delivres}/{dm.avancement.total} délivré(s)</span>
              </div>
              <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${dm.avancement.pourcentage}%` }} /></div>
              <div className="space-y-3">
                {dm.avancement.pieces.map((p: any) => (
                  <div key={p.categorie} className={`rounded-xl border p-3 ${p.delivre ? "border-emerald-200 bg-emerald-50/50" : "border-slate-200"}`}>
                    <div className="flex items-center gap-2">
                      {p.delivre ? <CheckCircleIcon className="h-5 w-5 text-emerald-600" /> : <DocumentTextIcon className="h-5 w-5 text-slate-400" />}
                      <p className="flex-1 text-[13.5px] font-semibold text-slate-800">{p.libelle}</p>
                      {p.delivre && p.document ? <a href={lien(p.document.fichier)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12px] font-semibold text-emerald-700 hover:underline">Voir{p.document.numero ? ` · ${p.document.numero}` : ""}<ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" /></a> : null}
                    </div>
                    {peutDeposer ? (
                      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                        <input className={champ} placeholder="Numéro du document (facultatif)" value={depot[p.categorie]?.numero || ""} onChange={(e) => setDepot((x) => ({ ...x, [p.categorie]: { numero: e.target.value, fichier: x[p.categorie]?.fichier || null } }))} />
                        <label className="flex cursor-pointer items-center gap-2 truncate rounded-lg px-3 py-2.5 text-[13px] text-slate-600 ring-1 ring-inset ring-slate-300 hover:bg-slate-50">
                          <CloudArrowUpIcon className="h-4 w-4 shrink-0" /><span className="truncate">{depot[p.categorie]?.fichier?.name || "PDF ou photo"}</span>
                          <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0] || null; setDepot((x) => ({ ...x, [p.categorie]: { numero: x[p.categorie]?.numero || "", fichier: f } })); }} />
                        </label>
                        <Bouton variante="primaire" disabled={enCours || !depot[p.categorie]?.fichier} onClick={() => deposer(p.categorie)}>{p.delivre ? "Remplacer" : "Déposer"}</Bouton>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
              {peutDeposer ? <p className="mt-3 text-[12px] text-slate-500">Un document déposé ici est ajouté au dossier de la coopérative et validé d’office.</p> : null}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="mb-3 flex items-center gap-2 text-[14px] font-bold text-slate-900"><DocumentCheckIcon className="h-5 w-5 text-emerald-600" />Dossier de la coopérative</h3>
              {ds?.comite_gestion?.length ? (
                <div className="mb-4">
                  <p className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-slate-500"><UserGroupIcon className="h-4 w-4" />Comité de gestion</p>
                  <div className="flex flex-wrap gap-1.5">{ds.comite_gestion.map((m: any, i: number) => <span key={i} className="rounded-full bg-slate-100 px-2.5 py-1 text-[12px] text-slate-700">{[m.nom || m.noms, m.fonction || m.poste].filter(Boolean).join(" — ") || "Membre"}</span>)}</div>
                </div>
              ) : null}
              <div className="space-y-2">
                {ds?.document_creation ? <a href={lien(ds.document_creation)} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-[13px] hover:bg-slate-50"><DocumentTextIcon className="h-4 w-4 text-slate-500" /><span className="flex-1">Document légal déposé à l’inscription</span><ArrowTopRightOnSquareIcon className="h-4 w-4 text-slate-400" /></a> : null}
                {(ds?.documents || []).map((d: any) => (
                  <a key={d.id} href={lien(d.fichier)} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-[13px] hover:bg-slate-50">
                    <DocumentTextIcon className="h-4 w-4 text-slate-500" />
                    <span className="flex-1 truncate">{d.libelle}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${d.statut === "valide" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{d.statut === "valide" ? (d.source === "guichet" ? "Délivré" : "Vérifié HewAgri") : "En vérification"}</span>
                  </a>
                ))}
                {!ds?.document_creation && !(ds?.documents || []).length ? <p className="text-[13px] text-slate-500">Aucun document joint par la coopérative.</p> : null}
              </div>
            </section>

            {dm.motif && ["complement_demande", "rejetee"].includes(dm.statut) ? <Alerte ton={dm.statut === "rejetee" ? "rouge" : "ambre"} titre={dm.statut === "rejetee" ? "Motif du rejet" : "Complément demandé"}>{dm.motif}</Alerte> : null}

            {["soumise", "en_cours", "complement_demande"].includes(dm.statut) ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="mb-3 text-[14px] font-bold text-slate-900">Décision</h3>
                {mode ? (
                  <div className="space-y-3">
                    <p className="text-[13px] text-slate-600">{mode === "complement" ? "Précisez la pièce ou l’information attendue : la coopérative la verra sur son POS." : mode === "rejeter" ? "Indiquez le motif du rejet : la coopérative le verra sur son POS." : "Terminer la demande. Si une forme juridique est visée, la coopérative devient formelle sous cette forme."}</p>
                    {mode !== "terminer" ? <textarea className={`${champ} min-h-[90px]`} value={texte} onChange={(e) => setTexte(e.target.value)} maxLength={1000} /> : null}
                    {mode === "terminer" && dm.avancement.delivres < dm.avancement.total ? <Alerte ton="ambre">{dm.avancement.total - dm.avancement.delivres} document(s) demandé(s) n’ont pas encore été déposés.</Alerte> : null}
                    <div className="flex gap-2">
                      <Bouton onClick={() => { setMode(null); setTexte(""); }}>Annuler</Bouton>
                      <Bouton variante="primaire" disabled={enCours || (mode !== "terminer" && texte.trim().length < 5)} onClick={() => agir(mode, { message: texte })}>
                        {mode === "complement" ? "Envoyer la demande de complément" : mode === "rejeter" ? "Rejeter la demande" : "Terminer la demande"}
                      </Bouton>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {dm.statut === "soumise" ? <Bouton variante="primaire" disabled={enCours} onClick={() => agir("prendre-en-charge")}><ShieldCheckIcon className="h-4 w-4" />Prendre en charge</Bouton> : null}
                    {dm.statut === "en_cours" ? <Bouton onClick={() => setMode("complement")}><ExclamationTriangleIcon className="h-4 w-4" />Demander un complément</Bouton> : null}
                    {dm.statut === "en_cours" ? <Bouton variante="primaire" onClick={() => setMode("terminer")}><CheckCircleIcon className="h-4 w-4" />Terminer</Bouton> : null}
                    <Bouton onClick={() => setMode("rejeter")}><XMarkIcon className="h-4 w-4" />Rejeter</Bouton>
                  </div>
                )}
                {dm.statut === "complement_demande" ? <p className="mt-3 text-[12px] text-slate-500">En attente de la réponse de la coopérative. Vous pouvez déjà déposer des documents.</p> : null}
              </section>
            ) : null}

            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="mb-3 text-[14px] font-bold text-slate-900">Historique</h3>
              <ol className="relative ml-2 border-l border-slate-200">
                {[...(dm.historique || [])].reverse().map((h: any, i: number) => (
                  <li key={i} className="mb-4 ml-4">
                    <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-emerald-600 ring-2 ring-white" />
                    <p className="text-[13px] font-semibold text-slate-800">{ACTIONS[h.action] || h.action}</p>
                    <p className="text-[11.5px] text-slate-500">{dateFr(h.date, true)}{h.nom ? ` · ${h.nom}` : ""}</p>
                    {h.message ? <p className="mt-0.5 text-[12.5px] text-slate-600">{h.message}</p> : null}
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

export default function EspaceFormalisation() {
  const dispatch = useAppDispatch();
  const { isAuthenticated, user } = useAppSelector((s) => s.auth) as any;
  const [filtre, setFiltre] = useState("actives");
  const [q, setQ] = useState("");
  const [liste, setListe] = useState<any>(null);
  const [erreur, setErreur] = useState<{ code?: number; texte: string } | null>(null);
  const [chargement, setChargement] = useState(false);
  const [ouverte, setOuverte] = useState<number | null>(null);

  const charger = useCallback(() => {
    setChargement(true);
    axios.get(`${baseUrl}/api/formalisation/demandes`, { params: { statut: filtre } })
      .then((r) => { setListe(r.data?.data); setErreur(null); })
      .catch((e) => setErreur({ code: e?.response?.status, texte: erreurDe(e, "Impossible de charger les demandes.") }))
      .finally(() => setChargement(false));
  }, [filtre]);
  useEffect(() => { if (isAuthenticated) charger(); }, [isAuthenticated, charger]);

  const lignes = useMemo(() => {
    const n = (s: any) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return (liste?.rows || []).filter((d: any) => !q || [d.reference, d.cooperative?.cooperative, d.cooperative?.sigle, d.cooperative?.province, d.cooperative?.territoire].some((x) => n(x).includes(n(q))));
  }, [liste, q]);

  if (!isAuthenticated) return <main className="section-container bg-slate-50 p-5 md:p-10 lg:px-20"><Connexion /></main>;

  if (erreur?.code === 403 || erreur?.code === 401) {
    return (
      <main className="section-container bg-slate-50 p-5 md:p-10">
        <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <ShieldCheckIcon className="mx-auto h-10 w-10 text-slate-400" />
          <h1 className="mt-3 text-xl font-bold text-slate-900">Accès réservé au Guichet unique</h1>
          <p className="mt-2 text-[14px] text-slate-600">{erreur.texte}</p>
          <Bouton className="mx-auto mt-5" onClick={() => dispatch(logout())}>Se connecter avec un compte agent</Bouton>
        </div>
      </main>
    );
  }

  const c = liste?.compteurs || {};
  const kpis = [
    { l: "Nouvelles demandes", v: c.soumise || 0, d: "À prendre en charge", I: ClockIcon, a: (c.soumise || 0) > 0 },
    { l: "En traitement", v: c.en_cours || 0, d: "Documents à délivrer", I: DocumentTextIcon },
    { l: "Complément demandé", v: c.complement_demande || 0, d: "En attente de la coopérative", I: ExclamationTriangleIcon },
    { l: "Terminées", v: c.completee || 0, d: `${c.rejetee || 0} rejetée(s)`, I: CheckCircleIcon },
  ];

  return (
    <main className="section-container min-h-screen bg-slate-50 p-4 md:p-8 lg:px-16">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-800 text-white"><ShieldCheckIcon className="h-6 w-6" /></div>
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] font-medium text-slate-500">Espace formalisation · Guichet unique</p>
            <h1 className="truncate text-[22px] font-bold text-slate-900">{user?.agent_guichet?.service || "Demandes de formalisation"}</h1>
            <p className="text-[12.5px] text-slate-500">{[user?.nom, user?.agent_guichet?.fonction].filter(Boolean).join(" · ")}</p>
          </div>
          <Bouton onClick={charger}><ArrowPathIcon className={`h-4 w-4 ${chargement ? "animate-spin" : ""}`} />Actualiser</Bouton>
        </header>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {kpis.map((k) => (
            <div key={k.l} className={`rounded-2xl border p-4 ${k.a ? "border-sky-200 bg-sky-50" : "border-slate-200 bg-white"}`}>
              <p className="flex items-center gap-1.5 text-[12.5px] text-slate-500"><k.I className="h-4 w-4" />{k.l}</p>
              <p className="mt-1 text-[26px] font-extrabold tabular-nums text-slate-900">{k.v}</p>
              <p className="text-[12px] text-slate-500">{k.d}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {FILTRES.map(([k, l]) => (
            <button key={k} onClick={() => setFiltre(k)} className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold ring-1 ring-inset transition ${filtre === k ? "bg-indigo-800 text-white ring-indigo-800" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>{l}</button>
          ))}
          <div className="relative ml-auto w-full sm:w-80">
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Référence, coopérative, province…" className="w-full rounded-lg border-0 py-2 pl-9 pr-3 text-[14px] ring-1 ring-inset ring-slate-200 focus:ring-2 focus:ring-indigo-600" />
          </div>
        </div>

        {erreur ? <Alerte ton="rouge">{erreur.texte}</Alerte> : null}

        {!liste && chargement ? <div className="h-48 animate-pulse rounded-2xl bg-slate-200" /> : !lignes.length ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <BuildingOffice2Icon className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-2 text-[14px] font-semibold text-slate-700">Aucune demande {filtre === "actives" ? "à traiter" : "dans cette catégorie"}</p>
            <p className="text-[13px] text-slate-500">Les coopératives lancent leurs demandes depuis leur POS HewAgri.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {lignes.map((d: any) => (
              <button key={d.id} onClick={() => setOuverte(d.id)} className="flex w-full flex-wrap items-center gap-4 border-b border-slate-100 px-5 py-4 text-left last:border-0 hover:bg-slate-50">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-[12px] font-bold text-emerald-800 ring-1 ring-emerald-100">{(d.cooperative?.sigle || d.cooperative?.cooperative || "?").slice(0, 3).toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-slate-900">{d.cooperative?.cooperative}</p>
                  <p className="truncate text-[12px] text-slate-500">{d.reference} · {[d.cooperative?.territoire, d.cooperative?.province].filter(Boolean).join(", ")}{d.libelle_forme_visee ? ` · ${d.libelle_forme_visee}` : ""}</p>
                  <p className="mt-1 truncate text-[12px] text-slate-600">{d.avancement.pieces.map((p: any) => p.libelle.split(" (")[0]).join(" · ")}</p>
                </div>
                <div className="w-40">
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${d.avancement.pourcentage}%` }} /></div>
                  <p className="mt-1 text-[11.5px] text-slate-500">{d.avancement.delivres}/{d.avancement.total} délivré(s)</p>
                </div>
                <div className="w-36 text-right">
                  <Pastille s={d.statut} />
                  <p className="mt-1 text-[11.5px] text-slate-400">{dateFr(d.createdAt)}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
      {ouverte ? <Dossier id={ouverte} onFermer={() => setOuverte(null)} onChange={charger} /> : null}
    </main>
  );
}
