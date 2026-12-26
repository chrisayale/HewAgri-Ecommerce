"use client";

import { useState } from "react";
import { useQuery } from "react-query";
import { Alert, Button, Skeleton } from "antd";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Check, CircleAlert, HandCoins, Package, ShoppingBag, Users, X } from "lucide-react";
import { _vueEnsemble, GroupeCredit, Montants, VueEnsembleDonnees } from "@/controller/tanstack/cooperative/vueEnsemble.service";

/* Onglet « Vue d'ensemble » d'une coopérative : niveaux, chiffres clés, ventes, évolution, produits, crédits. */

const nb = (v: any) => (Number(v) || 0).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const argent = (v: any, d = "CDF") => `${(Number(v) || 0).toLocaleString("fr-FR", { maximumFractionDigits: d === "CDF" ? 0 : 2 })} ${d}`;
/** 179810899 -> « 179,8 millions CDF » : lisible d'un coup d'œil, le montant exact est dans l'infobulle. */
const abrege = (v: number) => (v >= 1e9 ? `${nb(v / 1e9)} Md` : v >= 1e6 ? `${nb(v / 1e6)} M` : v >= 1e4 ? `${nb(Math.round(v / 1e3))} k` : nb(Math.round(v)));
const montants = (m: Montants, vide = "0 CDF") => Object.entries(m).map(([d, v]) => argent(v, d)).join(" et ") || vide;
const quantites = (m: Montants) => Object.entries(m).map(([u, v]) => `${nb(v)} ${u}`).join(" et ") || "—";
const s = (n: number) => (n > 1 ? "s" : "");
const date = (d?: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—");
const nomMois = (m: string, long = false) => new Date(`${m}-15T12:00:00`).toLocaleDateString("fr-FR", long ? { month: "long", year: "numeric" } : { month: "short" });

const carte = "min-w-0 rounded-xl border border-slate-200 bg-white p-5";
const Titre = ({ children, aide }: { children: React.ReactNode; aide?: React.ReactNode }) => <div className="mb-4"><h3 className="text-[15px] font-bold text-slate-900">{children}</h3>{aide ? <p className="mt-0.5 text-[12.5px] text-slate-500">{aide}</p> : null}</div>;

/* ------------------------------- Niveaux ------------------------------- */

const niveau = (v: number) => (v >= 75 ? { l: "Bon niveau", b: "bg-emerald-600", p: "bg-emerald-100", t: "bg-emerald-50 text-emerald-800" } : v >= 40 ? { l: "En progrès", b: "bg-amber-500", p: "bg-amber-100", t: "bg-amber-50 text-amber-800" } : { l: "À renforcer", b: "bg-rose-600", p: "bg-rose-100", t: "bg-rose-50 text-rose-800" });
type Poste = { libelle: string; points: number; sur: number; note?: string; criteres?: [string, boolean][] };

function Niveau({ titre, valeur, etiquette, postes, conseils }: { titre: string; valeur: number; etiquette?: string; postes: Poste[]; conseils?: string[] }) {
  const n = niveau(valeur);
  return (
    <section className={carte}>
      <div className="flex items-start justify-between gap-3">
        <div><h3 className="text-[15px] font-bold text-slate-900">{titre}</h3>{etiquette ? <p className="mt-0.5 text-[12.5px] text-slate-500">{etiquette}</p> : null}</div>
        <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold ${n.t}`}>{n.l}</span>
      </div>
      <p className="mt-3 text-[32px] font-extrabold leading-none text-slate-900">{nb(valeur)}<span className="text-[16px] font-semibold text-slate-500"> / 100</span></p>
      <div role="img" aria-label={`${titre} : ${nb(valeur)} sur 100`} className={`mt-3 h-2 overflow-hidden rounded-full ${n.p}`}><div className={`h-2 rounded-full ${n.b}`} style={{ width: `${Math.min(100, valeur)}%` }} /></div>
      <ul className="mt-4 divide-y divide-slate-100">
        {postes.map((p) => (
          <li key={p.libelle} className="py-3 text-[13px]">
            <div className="flex justify-between gap-3"><span className="font-semibold text-slate-800">{p.libelle}</span><span className="whitespace-nowrap tabular-nums text-slate-600"><b className="text-slate-900">{nb(p.points)}</b> / {p.sur} points</span></div>
            {p.note ? <p className="mt-0.5 text-slate-500">{p.note}</p> : null}
            {p.criteres?.length ? <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">{p.criteres.map(([c, ok]) => <li key={c} className={`inline-flex items-center gap-1 ${ok ? "text-slate-700" : "text-slate-500"}`}>{ok ? <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden /> : <X className="h-3.5 w-3.5 text-rose-600" aria-hidden />}{c}<span className="sr-only">{ok ? " : fait" : " : manque"}</span></li>)}</ul> : null}
          </li>
        ))}
      </ul>
      {conseils?.length ? <div className="mt-2 rounded-lg bg-slate-50 p-3 text-[13px] text-slate-700"><p className="font-semibold text-slate-900">Pour progresser</p><ul className="mt-1 list-disc space-y-0.5 pl-4">{conseils.map((c) => <li key={c}>{c}</li>)}</ul></div> : null}
    </section>
  );
}

function Niveaux({ p }: { p: any }) {
  const d = p.digitalisation || {}, f = p.formalisation || {}, c = d.completude || {}, a = d.activite || {}, declares = Number(p.nombre_membres_declares) || 0;
  const obligatoires: [string, boolean][] = (f.documents_obligatoires || []).map((x: any) => [x.libelle, x.satisfait]);
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Niveau titre="Digitalisation" etiquette="Utilisation de la plateforme par la coopérative" valeur={Number(p.taux_digitalisation_membres) || 0}
        conseils={[...(declares ? [] : ["Déclarer le nombre de membres : 60 points en dépendent"]), ...(c.paiements === false ? ["Enregistrer un compte Mobile Money"] : []), ...(c.comite_gestion === false ? ["Renseigner le comité de gestion"] : []), ...(c.cultures_cultivees === false ? ["Indiquer les cultures"] : [])]}
        postes={[
          { libelle: "Membres enregistrés", points: d.score_membres || 0, sur: 60, note: declares ? `${nb(p.membres_digitalises)} enregistré${s(p.membres_digitalises)} sur ${nb(declares)} déclaré${s(declares)}, soit ${nb(d.ratio_membres_pct)} %` : `${nb(p.membres_digitalises)} enregistré${s(p.membres_digitalises)}, mais le nombre de membres déclarés manque` },
          { libelle: "Profil complet", points: d.score_completude || 0, sur: 20, criteres: [["Compte Mobile Money", !!c.paiements], ["Comité de gestion", !!c.comite_gestion], ["Cultures", !!c.cultures_cultivees], ["Parcelles communautaires", !!c.parcelles_communautaires], ["Frais d'adhésion et commission", !!c.frais_adhesion_commission]] },
          { libelle: "Activité", points: d.score_activite || 0, sur: 20, criteres: [["Livraisons des membres", !!a.approvisionnements], ["Commandes reçues", !!a.commandes]] },
        ]} />
      <Niveau titre="Formalisation" etiquette={`${p.isformel ? "Coopérative formelle" : "Coopérative informelle"}, palier : ${f.palier || "Informel"}`} valeur={Number(f.score_total) || 0} conseils={f.recommandations}
        postes={[
          { libelle: "Statut légal", points: f.score_statut || 0, sur: 30 },
          { libelle: "Documents validés", points: f.score_documents || 0, sur: 40, criteres: obligatoires, note: `${nb(f.nb_documents_additionnels)} document${s(f.nb_documents_additionnels)} complémentaire${s(f.nb_documents_additionnels)}` },
          { libelle: "Import et export", points: f.score_import_export || 0, sur: 15, note: f.nb_documents_import_export ? `${nb(f.nb_documents_import_export)} document${s(f.nb_documents_import_export)}` : "Aucun document" },
          { libelle: "Compte bancaire ou Mobile Money professionnel", points: f.score_rib || 0, sur: 15 },
        ]} />
    </div>
  );
}

/* ---------------------------- Chiffres clés ---------------------------- */

const Chiffre = ({ Icone, titre, valeur, exact, lignes }: { Icone: typeof Users; titre: string; valeur: string; exact?: string; lignes: string[] }) => (
  <div className="bg-white p-5">
    <p className="flex items-center gap-2 text-[13px] font-semibold text-slate-600"><Icone className="h-4 w-4 text-emerald-700" aria-hidden />{titre}</p>
    <p className="mt-2 text-[24px] font-extrabold leading-tight text-slate-900" title={exact}>{valeur}</p>
    {lignes.map((l) => <p key={l} className="mt-1 text-[12.5px] text-slate-600">{l}</p>)}
  </div>
);

/* -------------------------------- Ventes ------------------------------- */

const CIRCUITS = [["en_ligne", "En ligne (Mobile Money)", "#257de0"], ["comptoir_cash", "Au comptoir, en espèces", "#f47230"], ["comptoir_mobile_money", "Au comptoir, en Mobile Money", "#00b894"]] as const;
const ETATS = [["livrees", "Livrées"], ["payees", "Payées, à livrer"], ["en_livraison", "En livraison"], ["non_payees", "Non payées"], ["annulees", "Annulées"]] as const;

function Ventes({ v }: { v: VueEnsembleDonnees["ventes"] }) {
  const r = v.repartition, p = v.partage;
  return (
    <section className={carte}>
      <Titre aide="Commandes payées ou livrées sur le site, et ventes directes au comptoir.">Ventes encaissées</Titre>
      {r.total.nombre ? (
        <>
          <p className="text-[24px] font-extrabold leading-tight text-slate-900">{argent(r.total.montant_cdf)}</p>
          <div role="img" aria-label={CIRCUITS.map(([c, l]) => `${l} : ${nb(r.detail[c].pct)} %`).join(", ")} className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full">{CIRCUITS.filter(([c]) => r.detail[c].montant_cdf > 0).map(([c, l, k]) => <span key={c} title={`${l} : ${argent(r.detail[c].montant_cdf)}`} style={{ flexGrow: r.detail[c].montant_cdf, background: k }} />)}</div>
          <table className="mt-3 w-full text-[13px]"><thead className="sr-only"><tr><th>Moyen</th><th>Ventes</th><th>Montant</th><th>Part</th></tr></thead><tbody className="divide-y divide-slate-100">{CIRCUITS.map(([c, l, k]) => <tr key={c}><td className="py-2 text-slate-700"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: k }} aria-hidden />{l}</td><td className="text-right tabular-nums text-slate-600">{nb(r.detail[c].nombre)} vente{s(r.detail[c].nombre)}</td><td className="pl-3 text-right font-semibold tabular-nums text-slate-900">{argent(r.detail[c].montant_cdf)}</td><td className="w-16 text-right tabular-nums text-slate-600">{nb(r.detail[c].pct)} %</td></tr>)}</tbody></table>
        </>
      ) : <p className="text-[13px] text-slate-500">Aucune vente encaissée sur cette période.</p>}
      {p.ventes ? (
        <dl className="mt-3 border-t border-slate-200 pt-3 text-[13px]">
          {p.renseignees ? [["Commission de la coopérative", montants(p.commission_cooperative)], ["Part des producteurs", montants(p.net_producteurs)]].map(([l, x]) => <div key={l} className="flex justify-between gap-3 py-1"><dt className="text-slate-600">{l}</dt><dd className="text-right font-semibold text-slate-900">{x}</dd></div>) : null}
          {p.renseignees < p.ventes ? <div className="flex gap-1.5 text-slate-500"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><dt className="sr-only">Remarque</dt><dd>Le partage entre commission et producteurs n&apos;a pas été enregistré pour {p.ventes - p.renseignees} vente{s(p.ventes - p.renseignees)} en ligne.</dd></div> : null}
        </dl>
      ) : null}
    </section>
  );
}

function Commandes({ v }: { v: VueEnsembleDonnees["ventes"] }) {
  const max = Math.max(1, ...Object.values(v.etats_commandes));
  return (
    <section className={carte}>
      <Titre aide={`${nb(v.total_commandes)} commande${s(v.total_commandes)} reçue${s(v.total_commandes)} sur le site.`}>Commandes en ligne</Titre>
      <ul className="space-y-3">{ETATS.map(([c, l]) => <li key={c} className="grid grid-cols-[8.5rem_minmax(0,1fr)_2rem] items-center gap-3 text-[13px]"><span className="text-slate-700">{l}</span><span className="h-2" aria-hidden><span className="block h-2 rounded-r bg-emerald-700" style={{ width: `${(v.etats_commandes[c] / max) * 100}%` }} /></span><b className="text-right tabular-nums text-slate-900">{nb(v.etats_commandes[c])}</b></li>)}</ul>
    </section>
  );
}

/* ------------------------------ Évolution ------------------------------ */

type Mois = VueEnsembleDonnees["mensuel"];
function Evolution({ titre, cle, mois }: { titre: string; cle: "ventes_cdf" | "approvisionnements_cdf"; mois: Mois }) {
  const total = mois.reduce((t, m) => t + m[cle], 0);
  return (
    <section className={carte}>
      <Titre aide={mois.length ? `De ${nomMois(mois[0].mois, true)} à ${nomMois(mois[mois.length - 1].mois, true)}, en francs congolais. Total : ${argent(total)}.` : undefined}>{titre}</Titre>
      {total ? (
        <>
          <div className="h-52"><ResponsiveContainer width="100%" height="100%">
            <BarChart data={mois} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} accessibilityLayer>
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="mois" tickFormatter={(m) => nomMois(m)} tick={{ fontSize: 12, fill: "#64748b" }} tickLine={false} axisLine={{ stroke: "#cbd5e1" }} minTickGap={8} />
              <YAxis tickFormatter={abrege} tick={{ fontSize: 12, fill: "#64748b" }} tickLine={false} axisLine={false} width={52} />
              <Tooltip cursor={{ fill: "#f1f5f9" }} content={({ active, payload }: any) => (active && payload?.length ? <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[12.5px] shadow-sm"><p className="text-slate-600">{nomMois(payload[0].payload.mois, true)}</p><p className="font-bold text-slate-900">{argent(payload[0].payload[cle])}</p></div> : null)} />
              <Bar dataKey={cle} fill="#15803d" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer></div>
          <details className="mt-2 text-[12.5px] text-slate-600"><summary className="cursor-pointer font-semibold text-emerald-800">Voir les chiffres</summary><table className="mt-2 w-full"><tbody className="divide-y divide-slate-100">{mois.map((m) => <tr key={m.mois}><td className="py-1">{nomMois(m.mois, true)}</td><td className="text-right tabular-nums text-slate-900">{argent(m[cle])}</td></tr>)}</tbody></table></details>
        </>
      ) : <p className="text-[13px] text-slate-500">Rien d&apos;enregistré sur cette période.</p>}
    </section>
  );
}

/* ------------------------------- Produits ------------------------------ */

const th = "px-3 py-2.5 text-[12px] font-semibold text-slate-500";
const td = "px-3 py-3 text-[13px] text-slate-700";
function Produits({ l }: { l: VueEnsembleDonnees["produits"] }) {
  const [tous, setTous] = useState(false);
  return (
    <section className={carte}>
      <Titre aide="Livraisons des membres sur la période, et stock disponible aujourd'hui.">Produits</Titre>
      {!l.length ? <p className="text-[13px] text-slate-500">Aucun produit livré ni en stock.</p> : (
        <div className="-mx-2 overflow-x-auto"><table className="w-full min-w-[760px]">
          <thead className="border-b border-slate-200"><tr>{["Produit", "Quantité livrée", "Valeur", "Livraisons", "Producteurs", "Dernière livraison", "Stock disponible"].map((t, i) => <th key={t} className={`${th} ${i ? "text-right" : "text-left"}`}>{t}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{(tous ? l : l.slice(0, 8)).map((p) => (
            <tr key={p.id_produit}>
              <td className={`${td} font-semibold text-slate-900`}>{p.produit}{p.en_ligne ? <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[11.5px] font-semibold text-emerald-800">En vente sur le site</span> : null}</td>
              <td className={`${td} text-right tabular-nums`}>{quantites(p.livre)}</td><td className={`${td} text-right font-semibold tabular-nums text-slate-900`}>{argent(p.valeur_cdf)}</td>
              <td className={`${td} text-right tabular-nums`}>{nb(p.livraisons)}</td><td className={`${td} text-right tabular-nums`}>{nb(p.producteurs)}</td><td className={`${td} whitespace-nowrap text-right`}>{date(p.derniere)}</td>
              <td className={`${td} text-right tabular-nums`}>{quantites(p.stock)}{p.stock_faible ? <span className="block text-[12px] font-semibold text-amber-800">Stock bas</span> : null}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {l.length > 8 ? <Button type="link" className="!px-1" onClick={() => setTous(!tous)}>{tous ? "Voir moins" : `Voir les ${l.length} produits`}</Button> : null}
    </section>
  );
}

/* -------------------------------- Crédits ------------------------------ */

const ETATS_CREDIT = [["en_attente", "En attente"], ["en_examen", "En examen à la banque"], ["valides", "Accordés"], ["rejetes", "Refusés"]] as const;
function Credits({ c, dossier, taux }: { c: VueEnsembleDonnees["credits"]; dossier: any; taux: number | null }) {
  const cellule = (g: GroupeCredit, e: (typeof ETATS_CREDIT)[number][0]) => (g.etats[e].nombre ? <><b className="text-slate-900">{nb(g.etats[e].nombre)}</b><span className="block text-[12px] text-slate-500">{montants(g.etats[e].montants)}</span></> : <span className="text-slate-400">0</span>);
  const suivi = (g: GroupeCredit) => (g.en_cours.nombre || g.soldes || g.defauts ? [g.en_cours.nombre ? `${nb(g.en_cours.nombre)} en cours (${montants(g.en_cours.montants)})` : "", g.soldes ? `${nb(g.soldes)} remboursé${s(g.soldes)}` : "", g.defauts ? `${nb(g.defauts)} en défaut` : ""].filter(Boolean).join(", ") : "Aucun suivi enregistré");
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section className={carte}>
        <Titre>Demandes de crédit</Titre>
        {!(c.cooperative.total + c.membres.total) ? <p className="text-[13px] text-slate-500">Aucune demande de crédit sur cette période.</p> : (
          <div className="-mx-2 overflow-x-auto"><table className="w-full min-w-[460px]">
            <thead className="border-b border-slate-200"><tr>{["", "Coopérative", "Membres"].map((t, i) => <th key={i} className={`${th} ${i ? "text-right" : "text-left"}`}>{t}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {ETATS_CREDIT.map(([e, l]) => <tr key={e}><td className={td}>{l}</td><td className={`${td} text-right`}>{cellule(c.cooperative, e)}</td><td className={`${td} text-right`}>{cellule(c.membres, e)}</td></tr>)}
              <tr><td className={td}>Remboursement</td><td className={`${td} text-right`}>{suivi(c.cooperative)}</td><td className={`${td} text-right`}>{suivi(c.membres)}</td></tr>
              {taux !== null && taux !== undefined ? <tr><td className={td}>Crédits internes remboursés</td><td className={`${td} text-right text-slate-400`}>—</td><td className={`${td} text-right font-semibold text-slate-900`}>{nb(taux)} %</td></tr> : null}
            </tbody>
          </table></div>
        )}
      </section>
      <section className={carte}>
        <Titre>Dossier de crédit</Titre>
        {dossier ? <><p className="text-[24px] font-extrabold leading-tight text-slate-900">{nb(dossier.score)}<span className="text-[15px] font-semibold text-slate-500"> / 100, classe {dossier.classe}</span></p><p className="mt-2 text-[13px] text-slate-600">Référence {dossier.reference}<br />Créé le {date(dossier.date)}</p></> : <p className="text-[13px] text-slate-500">Aucun dossier n&apos;a encore été créé pour cette coopérative.</p>}
      </section>
    </div>
  );
}

/** `profil` : fiche complète, hors période. Un niveau ne dépend pas des dates choisies. */
export default function VueEnsemble({ id, token, periode, profil, membres, dossier, tauxRemboursement }: { id: number; token: string; periode: [string, string] | null; profil: any; membres: any; dossier: any; tauxRemboursement: number | null }) {
  const { data: d, error, refetch } = useQuery(["coop-vue-ensemble", id, periode], () => _vueEnsemble(id, token, periode), { retry: 1 });
  const r = d?.ventes.repartition, cr = d?.credits, demandes = (cr?.cooperative.total || 0) + (cr?.membres.total || 0), accordes = (cr?.cooperative.etats.valides.nombre || 0) + (cr?.membres.etats.valides.nombre || 0), enCours = (cr?.cooperative.en_cours.nombre || 0) + (cr?.membres.en_cours.nombre || 0);
  return (
    <div className="space-y-4">
      {d ? (
        <>
          <p className="text-[13px] text-slate-600">{periode ? `Chiffres du ${date(periode[0])} au ${date(periode[1])}. Le nombre de membres, le stock et les niveaux sont ceux d'aujourd'hui.` : "Tous les chiffres enregistrés. Pour une période précise, choisissez les dates en haut de la page."}</p>
          <div className="grid gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-2 xl:grid-cols-4">
            <Chiffre Icone={Users} titre="Membres" valeur={nb(membres?.membres_actifs)} lignes={[`${nb(membres?.hommes)} homme${s(membres?.hommes)}, ${nb(membres?.femmes)} femme${s(membres?.femmes)}${membres?.non_renseigne ? `, ${nb(membres.non_renseigne)} non précisé${s(membres.non_renseigne)}` : ""}`, d.approvisionnements.producteurs ? `${nb(d.approvisionnements.producteurs)} ${d.approvisionnements.producteurs > 1 ? "ont" : "a"} livré des produits` : "Aucun n'a livré de produit"]} />
            <Chiffre Icone={ShoppingBag} titre="Ventes encaissées" valeur={`${abrege(r!.total.montant_cdf)} CDF`} exact={argent(r!.total.montant_cdf)} lignes={[`${nb(r!.total.nombre)} vente${s(r!.total.nombre)}`, r!.mobile_money.pct === null ? "Aucun paiement" : `${nb(r!.mobile_money.pct)} % en Mobile Money, ${nb(r!.cash.pct)} % en espèces`]} />
            <Chiffre Icone={Package} titre="Livraisons des membres" valeur={`${abrege(d.approvisionnements.valeur_cdf)} CDF`} exact={argent(d.approvisionnements.valeur_cdf)} lignes={[...(d.approvisionnements.livraisons ? [quantites(d.approvisionnements.quantites)] : []), `${nb(d.approvisionnements.livraisons)} livraison${s(d.approvisionnements.livraisons)}`]} />
            <Chiffre Icone={HandCoins} titre="Crédits" valeur={`${nb(demandes)} demande${s(demandes)}`} lignes={[`${nb(accordes)} accordé${s(accordes)}`, `${nb(enCours)} en cours de remboursement`]} />
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"><Ventes v={d.ventes} /><Commandes v={d.ventes} /></div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2"><Evolution titre="Ventes par mois" cle="ventes_cdf" mois={d.mensuel} /><Evolution titre="Livraisons des membres par mois" cle="approvisionnements_cdf" mois={d.mensuel} /></div>
          <Produits l={d.produits} />
          <Credits c={d.credits} dossier={dossier} taux={tauxRemboursement} />
        </>
      ) : error ? <Alert type="error" showIcon message={(error as Error).message} action={<Button size="small" onClick={() => refetch()}>Réessayer</Button>} /> : <div className={carte}><Skeleton active paragraph={{ rows: 8 }} /></div>}
      <Niveaux p={profil} />
    </div>
  );
}
