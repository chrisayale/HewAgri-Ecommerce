"use client";

import React, { useMemo, useState } from "react";
import { Input, Modal, Popconfirm } from "antd";
import {
  BadgeCheck, CalendarDays, CircleAlert, CirclePause, Clock3, KeyRound, ListCollapse, Mail, MapPinned, Phone, Power, Route, Search,
  Trash2, Trophy, Truck, UserRound, UserRoundX, XCircle,
} from "lucide-react";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet";
import { Ligne, Section, dateHeure, ilYa, nombre } from "@/components/commandes/ListeCommandes";

/**
 * Transporteurs partenaires (GET /transporteurs/list) croisés avec le réseau
 * de l'admin (GET /centres/admin/list : trajets centre → ville et offres).
 */
export const STATUTS: Record<string, { libelle: string; court: string; Icone: any; classe: string }> = {
  active: { libelle: "Actif", court: "Actifs", Icone: BadgeCheck, classe: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  en_attente: { libelle: "Demande en attente", court: "En attente", Icone: Clock3, classe: "bg-amber-50 text-amber-800 ring-amber-200" },
  inactive: { libelle: "Inactif", court: "Inactifs", Icone: CirclePause, classe: "bg-slate-100 text-slate-600 ring-slate-200" },
  rejetee: { libelle: "Rejeté", court: "Rejetés", Icone: XCircle, classe: "bg-rose-50 text-rose-700 ring-rose-200" },
};
const BadgeStatut = ({ s }: { s: string }) => {
  const x = STATUTS[s] || STATUTS.en_attente;
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold ring-1 ${x.classe}`}><x.Icone size={12} />{x.libelle}</span>;
};

const UNITES_DELAI: Record<string, [string, string]> = { heure: ["heure", "heures"], jour: ["jour", "jours"], semaine: ["semaine", "semaines"], mois: ["mois", "mois"] };
export const delaiLisible = (t: any) => {
  const u = UNITES_DELAI[t?.delai_unite]; const n = Number(t?.delai);
  return u && n >= 1 ? `${n} ${n > 1 ? u[1] : u[0]}` : "—";
};
export const prixLisible = (t: any) => `${Number(t?.prix || 0).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} ${t?.devise || ""} / ${t?.unite === "sac" ? "sac" : "kg"}`;
const trajetsDe = (x: any): any[] => (Array.isArray(x?.trajets) ? x.trajets : []);
const initiales = (nom: string) => nom.replace(/\(.*?\)/g, "").trim().split(/\s+/).slice(0, 2).map((m) => m[0]?.toUpperCase()).join("") || "?";
const ORDRE_STATUT: Record<string, number> = { en_attente: 0, active: 1, inactive: 2, rejetee: 3 };
const COULEURS = ["#047857", "#0369a1", "#7c3aed", "#b45309", "#be123c", "#0f766e"];

/** Clé de comparaison : même trajet, même unité, même devise. */
const cle = (t: any) => `${t?.id_trajet ?? `${t?.depart}>${t?.arrivee}`}|${t?.unite}|${t?.devise}`;

function TableTrajets({ x, moinsCher }: { x: any; moinsCher: Map<string, number> }) {
  const ts = trajetsDe(x);
  if (!ts.length) return <p className="rounded-xl bg-slate-50 px-3 py-3 text-[12.5px] text-slate-500">Aucun trajet ni prix indiqué.</p>;
  return (
    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
      {ts.map((t, i) => {
        const pause = t?.actif === false;
        const top = !pause && x.statut === "active" && moinsCher.get(cle(t)) === x.id;
        return (
          <li key={i} className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-[12.5px] ${pause ? "bg-slate-50/80" : ""}`}>
            <span className={`min-w-0 basis-full sm:basis-0 sm:flex-1 ${pause ? "text-slate-400" : "text-slate-800"}`}>
              <span className="font-medium">{t.depart}</span> <span className="text-slate-400">→</span> <span className="font-semibold">{t.arrivee}</span>
            </span>
            <span className="flex items-center gap-1 text-slate-500"><Clock3 size={12} />{delaiLisible(t)}</span>
            <span className={`ml-auto text-right font-bold sm:ml-0 sm:w-[118px] ${pause ? "text-slate-400 line-through" : "text-slate-900"}`}>{prixLisible(t)}</span>
            {pause && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">En pause</span>}
            {top && <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200" title="Prix le plus bas sur ce trajet, présélectionné au panier"><Trophy size={11} />Le moins cher</span>}
          </li>
        );
      })}
    </ul>
  );
}

function FicheTransporteur({ x, moinsCher, couleur }: { x: any; moinsCher: Map<string, number>; couleur: string }) {
  const u = x.__tbl_ecom_user;
  return (
    <div className="flex min-h-full flex-col bg-slate-50">
      <div className="px-6 pb-16 pt-7" style={{ background: `linear-gradient(135deg, ${couleur}, #064e3b)` }}>
        <p className="text-[12px] font-medium uppercase tracking-wider text-white/70">Transporteur n° {x.id}</p>
        <p className="mt-1 text-[20px] font-bold text-white">{x.nom}</p>
      </div>
      <div className="-mt-12 px-6">
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <BadgeStatut s={x.statut} />
            <span className="text-[12px] text-slate-500">{nombre(trajetsDe(x).length)} trajet(s) · inscrit {ilYa(x.createdAt)}</span>
          </div>
          {!x.id_responsable && x.statut === "active" && <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[12.5px] font-medium text-amber-900 ring-1 ring-amber-200"><CircleAlert size={15} className="mt-0.5 shrink-0" />Actif, mais sans compte de connexion : il ne peut pas gérer ses trajets ni ses prix.</p>}
          {x.motif_rejet && <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[12.5px] text-rose-800 ring-1 ring-rose-200">Motif du rejet : {x.motif_rejet}</p>}
        </div>
      </div>
      <div className="space-y-4 px-6 py-5">
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <h3 className="mb-3 flex items-center gap-2 text-[14px] font-bold text-slate-900"><Route size={16} className="text-emerald-700" />Trajets, délais et prix</h3>
          <TableTrajets x={x} moinsCher={moinsCher} />
        </section>
        <Section titre="Contact" Icone={Phone}>
          <Ligne label="Personne à contacter" valeur={x.contact_nom} />
          <Ligne label="Téléphone" valeur={x.phone && <a className="text-emerald-700 hover:underline" href={`tel:${x.phone}`}>{x.phone}</a>} />
          <Ligne label="E-mail" valeur={x.email && <a className="text-emerald-700 hover:underline" href={`mailto:${x.email}`}>{x.email}</a>} />
        </Section>
        <Section titre="Compte de connexion" Icone={KeyRound}>
          <Ligne label="Compte" valeur={x.id_responsable ? "Créé" : "Pas encore créé"} />
          <Ligne label="Responsable" valeur={u && [u.nom, u.postnom, u.prenom].filter(Boolean).join(" ")} />
          <Ligne label="Téléphone du compte" valeur={u?.phone} />
        </Section>
        {x.description && (
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <h3 className="mb-1.5 text-[14px] font-bold text-slate-900">Informations complémentaires</h3>
            <p className="whitespace-pre-wrap text-[13px] text-slate-700">{x.description}</p>
          </section>
        )}
        <Section titre="Historique" Icone={CalendarDays}>
          <Ligne label="Inscrit le" valeur={dateHeure(x.createdAt)} />
          <Ligne label="Dernière mise à jour" valeur={x.updatedAt && `${dateHeure(x.updatedAt)} (${ilYa(x.updatedAt)})`} />
        </Section>
      </div>
    </div>
  );
}

interface Props {
  transporteurs: any[];
  reseau: any[];
  onCreerCompte: (id: number) => Promise<any>;
  onRejeter: (id: number, motif: string) => Promise<any>;
  onBasculer: (id: number) => Promise<any>;
  onSupprimer: (id: number) => Promise<any>;
}

export default function ListeTransporteurs({ transporteurs, reseau, onCreerCompte, onRejeter, onBasculer, onSupprimer }: Props) {
  const [statut, setStatut] = useState("tous");
  const [recherche, setRecherche] = useState("");
  const [rejet, setRejet] = useState<any>(null);
  const [motif, setMotif] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const couleurDe = useMemo(() => new Map(transporteurs.map((x, i) => [x.id, COULEURS[i % COULEURS.length]])), [transporteurs]);

  // Transporteur le moins cher par trajet (actifs, offres non en pause, même unité et devise).
  const moinsCher = useMemo(() => {
    const m = new Map<string, { id: number; prix: number }>();
    transporteurs.filter((x) => x.statut === "active").forEach((x) => trajetsDe(x).forEach((t) => {
      if (t?.actif === false) return;
      const k = cle(t); const p = Number(t.prix); const cur = m.get(k);
      if (!cur || p < cur.prix) m.set(k, { id: x.id, prix: p });
    }));
    return new Map(Array.from(m.entries()).map(([k, v]) => [k, v.id]));
  }, [transporteurs]);

  const stats = useMemo(() => {
    const par: Record<string, number> = {};
    transporteurs.forEach((x) => { par[x.statut] = (par[x.statut] || 0) + 1; });
    const actifsReseau = reseau.filter((t) => t.actif !== false);
    const couverts = actifsReseau.filter((t) => (t.offres || []).some((o: any) => o.statut === "active" && o.actif !== false));
    return {
      par,
      sansCompte: transporteurs.filter((x) => x.statut === "active" && !x.id_responsable).length,
      offres: transporteurs.filter((x) => x.statut === "active").reduce((s, x) => s + trajetsDe(x).filter((t) => t?.actif !== false).length, 0),
      reseau: actifsReseau.length, couverts: couverts.length,
    };
  }, [transporteurs, reseau]);

  const q = recherche.trim().toLowerCase();
  const filtres = useMemo(() => transporteurs.filter((x) => {
    if (statut !== "tous" && x.statut !== statut) return false;
    if (!q) return true;
    return [x.nom, x.contact_nom, x.phone, x.email, ...trajetsDe(x).flatMap((t) => [t.depart, t.arrivee])].some((v) => v && String(v).toLowerCase().includes(q));
  }).sort((a, b) => (ORDRE_STATUT[a.statut] ?? 9) - (ORDRE_STATUT[b.statut] ?? 9) || String(a.nom).localeCompare(String(b.nom), "fr")), [transporteurs, statut, q]);

  const confirmerRejet = async () => {
    if (!motif.trim() || !rejet) return;
    setEnvoi(true);
    try { await onRejeter(rejet.id, motif.trim()); setRejet(null); setMotif(""); } catch { /* toast */ } finally { setEnvoi(false); }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Truck, l: "Transporteurs actifs", v: nombre(stats.par.active || 0), aide: `sur ${nombre(transporteurs.length)} inscrit(s) · ${nombre(stats.offres)} offre(s) de prix` },
          { Icone: Clock3, l: "Demandes en attente", v: nombre(stats.par.en_attente || 0), aide: stats.par.en_attente ? "à valider ou rejeter" : "aucune demande", alerte: (stats.par.en_attente || 0) > 0 },
          { Icone: MapPinned, l: "Trajets couverts", v: `${nombre(stats.couverts)} / ${nombre(stats.reseau)}`, aide: stats.reseau - stats.couverts > 0 ? `${nombre(stats.reseau - stats.couverts)} trajet(s) sans transporteur` : "tout le réseau est couvert", alerte: stats.reseau - stats.couverts > 0 },
          { Icone: UserRoundX, l: "Sans compte de connexion", v: nombre(stats.sansCompte), aide: stats.sansCompte ? "actifs mais ne peuvent pas se connecter" : "tous les actifs ont un compte", alerte: stats.sansCompte > 0 },
        ].map(({ Icone, l, v, aide, alerte }) => (
          <div key={l} className={`rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone size={14} className={alerte ? "text-amber-600" : "text-emerald-700"} />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]">{v}</p>
            <p className="truncate text-[11.5px] text-slate-500">{aide}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrer par statut">
          {["tous", "active", "en_attente", "inactive", "rejetee"].map((v) => {
            const n = v === "tous" ? transporteurs.length : stats.par[v] || 0;
            if (v !== "tous" && !n) return null;
            const actif = statut === v; const S = STATUTS[v];
            return (
              <button key={v} type="button" role="tab" aria-selected={actif} onClick={() => setStatut(v)}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-medium ring-1 transition ${actif ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
                {S && <S.Icone size={14} />}{S ? S.court : "Tous"}
                <span className={`rounded-md px-1.5 text-[11.5px] font-semibold ${actif ? "bg-white/20" : "bg-slate-100 text-slate-500"}`}>{n}</span>
              </button>
            );
          })}
        </div>
        <label className="relative ml-auto w-full sm:w-[280px]">
          <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Nom, téléphone, ville, centre…" aria-label="Rechercher un transporteur"
            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2 text-[13px] text-slate-700 outline-none focus:border-emerald-500" />
        </label>
      </div>

      {filtres.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-14 text-center text-[13.5px] text-slate-500">{transporteurs.length ? "Aucun transporteur ne correspond à ces critères." : "Aucun transporteur inscrit pour le moment. Les demandes « Devenir transporteur » du site apparaîtront ici."}</div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {filtres.map((x) => {
            const couleur = couleurDe.get(x.id) || COULEURS[0];
            const ts = trajetsDe(x);
            const villes = Array.from(new Set(ts.map((t) => t.arrivee).filter(Boolean)));
            return (
              <article key={x.id} className={`flex min-w-0 flex-col rounded-2xl border bg-white p-4 ${x.statut === "en_attente" ? "border-amber-200 shadow-sm" : "border-slate-200/80"}`}>
                <div className="flex items-start gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-[15px] font-bold text-white" style={{ background: couleur }}>{initiales(x.nom)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="truncate text-[15px] font-bold text-slate-900">{x.nom}</h3>
                      <BadgeStatut s={x.statut} />
                    </div>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px] text-slate-500">
                      {x.contact_nom && <span className="flex items-center gap-1"><UserRound size={12} />{x.contact_nom}</span>}
                      {x.phone && <a href={`tel:${x.phone}`} className="flex items-center gap-1 hover:text-emerald-700"><Phone size={12} />{x.phone}</a>}
                      {x.email && <span className="flex min-w-0 items-center gap-1 truncate"><Mail size={12} />{x.email}</span>}
                    </p>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  {[
                    { l: "Trajets", v: nombre(ts.length) },
                    { l: "Villes desservies", v: nombre(villes.length) },
                    { l: "Trajets au meilleur prix", v: x.statut === "active" ? nombre(ts.filter((t) => t?.actif !== false && moinsCher.get(cle(t)) === x.id).length) : "—" },
                  ].map(({ l, v }) => (
                    <div key={l} className="rounded-xl bg-slate-50 px-2 py-2"><p className="text-[15px] font-extrabold text-slate-900">{v}</p><p className="text-[11px] leading-tight text-slate-500">{l}</p></div>
                  ))}
                </div>

                <div className="mt-3"><TableTrajets x={x} moinsCher={moinsCher} /></div>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11.5px]">
                  {x.id_responsable
                    ? <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-200"><KeyRound size={11} />Compte de connexion créé</span>
                    : x.statut === "active" ? <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800 ring-1 ring-amber-200"><KeyRound size={11} />Sans compte de connexion</span>
                    : x.statut === "en_attente" ? <span className="text-slate-500">Compte créé à la validation (PIN par SMS)</span> : null}
                  <span className="text-slate-400">Inscrit le {dateHeure(x.createdAt)}</span>
                </div>

                <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3" style={{ marginTop: 12 }}>
                  {x.statut === "en_attente" && !x.id_responsable && (
                    <>
                      <Popconfirm title="Valider et créer le compte" description="Un code PIN sera généré et envoyé par SMS au numéro du transporteur." okText="Créer le compte" cancelText="Annuler" onConfirm={() => onCreerCompte(x.id)}>
                        <button type="button" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-[12.5px] font-semibold text-white hover:bg-emerald-800"><KeyRound size={14} />Valider et créer le compte</button>
                      </Popconfirm>
                      <button type="button" onClick={() => { setRejet(x); setMotif(""); }} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50"><XCircle size={14} />Rejeter</button>
                    </>
                  )}
                  {(x.statut === "active" || x.statut === "inactive") && !x.id_responsable && (
                    <Popconfirm title="Créer le compte de connexion"
                      description={<span className="block max-w-[260px]">Un code PIN sera généré et envoyé par SMS au {x.phone || "numéro du transporteur"}. Il pourra gérer ses trajets et ses prix.{x.statut === "inactive" ? " Le transporteur sera aussi réactivé." : ""}</span>}
                      okText="Créer le compte" cancelText="Annuler" onConfirm={() => onCreerCompte(x.id)}>
                      <button type="button" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-[12.5px] font-semibold text-white hover:bg-emerald-800"><KeyRound size={14} />Créer le compte</button>
                    </Popconfirm>
                  )}
                  {(x.statut === "active" || x.statut === "inactive") && (
                    <Popconfirm title={x.statut === "active" ? "Désactiver ce transporteur ?" : "Réactiver ce transporteur ?"} description={x.statut === "active" ? "Il ne sera plus proposé aux clients au panier." : "Il sera de nouveau proposé aux clients sur ses trajets."} okText="Oui" cancelText="Non" onConfirm={() => onBasculer(x.id)}>
                      <button type="button" className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"><Power size={14} />{x.statut === "active" ? "Désactiver" : "Réactiver"}</button>
                    </Popconfirm>
                  )}
                  <Sheet>
                    <SheetTrigger className="inline-flex h-8 items-center gap-1 rounded-lg px-3 text-[12.5px] font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"><ListCollapse size={14} />Fiche</SheetTrigger>
                    <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-xl">
                      <SheetHeader className="sr-only"><SheetTitle>{x.nom}</SheetTitle><SheetDescription>Trajets, prix, contact et compte du transporteur.</SheetDescription></SheetHeader>
                      <FicheTransporteur x={x} moinsCher={moinsCher} couleur={couleur} />
                    </SheetContent>
                  </Sheet>
                  <Popconfirm title="Supprimer ce transporteur ?" description="Ses trajets et ses prix ne seront plus proposés." okText="Supprimer" okButtonProps={{ danger: true }} cancelText="Annuler" onConfirm={() => onSupprimer(x.id)}>
                    <button type="button" aria-label={`Supprimer ${x.nom}`} className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50"><Trash2 size={14} /></button>
                  </Popconfirm>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Couverture du réseau de l'admin : offres par trajet, de la moins chère à la plus chère. */}
      {reseau.length > 0 && (
        <section aria-labelledby="titre-couverture" className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <h2 id="titre-couverture" className="flex items-center gap-2 text-[15px] font-bold text-slate-900"><MapPinned size={17} className="text-emerald-700" />Couverture du réseau</h2>
          <p className="mb-3 text-[12.5px] text-slate-500">Trajets définis dans Centres &amp; trajets et prix proposés par les transporteurs. Le moins cher est présélectionné au panier ; sans transporteur, le tarif HewAgri de la zone s’applique.</p>
          <ul className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
            {reseau.map((t) => {
              const offres = (t.offres || []).filter((o: any) => o.statut === "active").slice().sort((a: any, b: any) => (a.actif === false ? 1 : 0) - (b.actif === false ? 1 : 0) || Number(a.prix) - Number(b.prix));
              const dispo = offres.filter((o: any) => o.actif !== false);
              return (
                <li key={t.id} className={`min-w-0 rounded-xl px-3 py-2.5 ring-1 ${t.actif === false ? "bg-slate-50 ring-slate-200" : dispo.length ? "bg-white ring-slate-200" : "bg-amber-50/60 ring-amber-200"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 text-[13px] text-slate-800"><span className="font-medium">{t.depart}</span> <span className="text-slate-400">→</span> <span className="font-semibold">{t.arrivee}</span></p>
                    <span className="shrink-0 text-[11.5px] text-slate-500">{t.delai_libelle || delaiLisible(t)}{t.actif === false ? " · trajet désactivé" : ""}</span>
                  </div>
                  {offres.length === 0 ? (
                    <p className="mt-1 flex items-center gap-1 text-[12px] font-medium text-amber-800"><CircleAlert size={13} />Aucun transporteur : tarif HewAgri de la zone appliqué</p>
                  ) : (
                    <ol className="mt-1.5 space-y-1">
                      {offres.map((o: any, i: number) => (
                        <li key={i} className={`flex items-center justify-between gap-2 text-[12px] ${o.actif === false ? "text-slate-400" : "text-slate-700"}`}>
                          <span className="flex min-w-0 items-center gap-1.5 truncate">{i === 0 && o.actif !== false ? <Trophy size={12} className="shrink-0 text-emerald-600" /> : <span className="w-3 shrink-0" />}{o.transporteur}{o.actif === false && " (en pause)"}</span>
                          <span className={`shrink-0 font-semibold ${o.actif === false ? "line-through" : ""}`}>{prixLisible(o)}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Modal open={!!rejet} title="Rejeter cette demande de transporteur" okText="Rejeter la demande" cancelText="Annuler" onCancel={() => setRejet(null)} onOk={confirmerRejet}
        okButtonProps={{ danger: true, disabled: !motif.trim(), loading: envoi }} destroyOnClose>
        {rejet && (
          <div className="space-y-3">
            <p className="text-[13px] text-slate-600"><span className="font-semibold text-slate-900">{rejet.nom}</span>{rejet.phone ? ` · ${rejet.phone}` : ""} · {nombre(trajetsDe(rejet).length)} trajet(s) proposé(s)</p>
            <div className="flex flex-wrap gap-1.5">
              {["Informations de contact incomplètes", "Prix trop élevés par rapport au marché", "Trajets hors de notre réseau", "Impossible de joindre le transporteur"].map((m) => (
                <button key={m} type="button" onClick={() => setMotif(m)} className={`rounded-lg px-2.5 py-1 text-[12px] ring-1 ${motif === m ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>{m}</button>
              ))}
            </div>
            <Input.TextArea value={motif} onChange={(e) => setMotif(e.target.value)} rows={3} maxLength={250} showCount placeholder="Motif du rejet (obligatoire)" aria-label="Motif du rejet" />
          </div>
        )}
      </Modal>
    </div>
  );
}
