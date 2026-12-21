"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LineChart, Line, Legend,
} from "recharts";
import {
  ArrowDownRight, ArrowUpRight, Building2, ShoppingBag, Users, Wallet, Sprout, Scale, ShoppingCart, Percent,
  ClipboardList, Truck, RefreshCw, ChevronRight, CheckCircle2, Table2, BarChart3, HandCoins, Package,
} from "lucide-react";
import type { Pilotage, ClassementPilotage } from "@/controller/tanstack/pilotage/pilotage.service";

/**
 * Tableau de bord de pilotage : ne recalcule rien, affiche
 * GET /api/statistiques/stat/pilotage (helper.pilotage.ts côté serveur).
 * Couleurs : vert unique pour les montants (grandeur), deux teintes
 * catégorielles validées (bleu, orange) pour les séries comparées.
 */
const VERT = "#15803d";
const SERIE_1 = "#257de0";
const SERIE_2 = "#f47230";
const GRILLE = "#eef2f6";
const AXE = "#94a3b8";

const fr = (n: number, d = 0) => Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: d });
const compact = (n: number) => {
  const a = Math.abs(n || 0);
  if (a >= 1e9) return `${fr(n / 1e9, 1)} Md`;
  if (a >= 1e6) return `${fr(n / 1e6, 1)} M`;
  if (a >= 1e3) return `${fr(n / 1e3, 1)} k`;
  return fr(n);
};
const cdf = (n: number) => `${compact(n)} CDF`;
const poids = (kg: number) => (kg >= 1000 ? `${fr(kg / 1000, 1)} t` : `${fr(kg)} kg`);

const Variation = ({ v }: { v: number | null }) => {
  if (v === null || v === undefined) return <span className="text-[11.5px] text-slate-400">pas de période de comparaison</span>;
  const hausse = v >= 0;
  const C = hausse ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11.5px] font-semibold ${hausse ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
      <C size={13} />{hausse ? "+" : ""}{v} %<span className="ml-1 font-normal text-slate-500">vs 30 j préc.</span>
    </span>
  );
};

const Tuile = ({ Icone, titre, valeur, detail, pied, lien }: { Icone: any; titre: string; valeur: string; detail?: React.ReactNode; pied?: React.ReactNode; lien?: string }) => {
  const corps = (
    <div className="group h-full rounded-2xl border border-slate-200/80 bg-white p-5 transition hover:border-emerald-200 hover:shadow-[0_8px_24px_-12px_rgba(21,128,61,0.35)]">
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium text-slate-500">{titre}</span>
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><Icone size={18} /></span>
      </div>
      <p className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight text-slate-900">{valeur}</p>
      {detail && <div className="mt-1 text-[12.5px] text-slate-500">{detail}</div>}
      {pied && <div className="mt-3">{pied}</div>}
    </div>
  );
  return lien ? <Link href={lien} className="block h-full">{corps}</Link> : corps;
};

const Mini = ({ Icone, titre, valeur, aide }: { Icone: any; titre: string; valeur: string; aide?: string }) => (
  <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3">
    <Icone size={18} className="shrink-0 text-emerald-700" />
    <div className="min-w-0">
      <p className="truncate text-[12px] text-slate-500">{titre}</p>
      <p className="truncate text-[15px] font-bold text-slate-900">{valeur}{aide && <span className="ml-1 text-[11.5px] font-normal text-slate-400">{aide}</span>}</p>
    </div>
  </div>
);

const Carte = ({ titre, sousTitre, action, children, className = "" }: { titre: string; sousTitre?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section className={`rounded-2xl border border-slate-200/80 bg-white p-5 ${className}`}>
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-[15px] font-bold text-slate-900">{titre}</h2>
        {sousTitre && <p className="mt-0.5 text-[12.5px] text-slate-500">{sousTitre}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

const BasculeTable = ({ table, onChange }: { table: boolean; onChange: (v: boolean) => void }) => (
  <button type="button" onClick={() => onChange(!table)} className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-medium text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50" aria-pressed={table}>
    {table ? <BarChart3 size={14} /> : <Table2 size={14} />}{table ? "Graphique" : "Tableau"}
  </button>
);

const Bulle = ({ active, payload, label, format }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl bg-white px-3 py-2 text-[12.5px] shadow-lg ring-1 ring-slate-200">
      <p className="mb-1 font-semibold text-slate-800">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-slate-600">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />{p.name} : <b className="text-slate-900">{format ? format(p.value, p.dataKey) : fr(p.value)}</b>
        </p>
      ))}
    </div>
  );
};

const Classement = ({ lignes, vide }: { lignes: ClassementPilotage[]; vide: string }) => {
  const max = Math.max(1, ...lignes.map((l) => l.ventes_cdf));
  if (!lignes.length) return <p className="rounded-xl bg-slate-50 p-4 text-[13px] text-slate-500">{vide}</p>;
  return (
    <ol className="space-y-3">
      {lignes.map((l, i) => (
        <li key={l.id}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="flex min-w-0 items-center gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[11px] font-bold text-slate-500">{i + 1}</span>
              <span className="truncate font-medium text-slate-800">{l.nom}</span>
            </span>
            <span className="shrink-0 font-semibold text-slate-900">{cdf(l.ventes_cdf)} <span className="font-normal text-slate-400">· {l.commandes} cmd</span></span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full" style={{ width: `${(l.ventes_cdf / max) * 100}%`, background: VERT }} />
          </div>
        </li>
      ))}
    </ol>
  );
};

const depuis = (iso: string) => {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  return s < 60 ? "à l'instant" : s < 3600 ? `il y a ${Math.round(s / 60)} min` : `à ${new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
};

export default function TableauPilotage({ data, nom, onRafraichir, rafraichit }: { data: Pilotage; nom?: string; onRafraichir?: () => void; rafraichit?: boolean }) {
  const k = data.kpis;
  const [tableVentes, setTableVentes] = useState(false);
  const [tableReseau, setTableReseau] = useState(false);
  const mensuel = data.mensuel;
  const venteMax = useMemo(() => mensuel.reduce((m, x) => (x.ventes_cdf > m.ventes_cdf ? x : m), mensuel[0]), [mensuel]);
  const ventes12 = mensuel.reduce((s, m) => s + m.ventes_cdf, 0);
  const totalEtats = data.commandes_par_etat.reduce((s, e) => s + e.nombre, 0);
  const taches = data.a_traiter.filter((t) => t.nombre > 0);
  const heure = new Date().getHours();

  return (
    <div className="space-y-5">
      {/* En-tête */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-emerald-700">{heure < 18 ? "Bonjour" : "Bonsoir"}{nom ? `, ${nom}` : ""}</p>
          <h1 className="text-[24px] font-extrabold tracking-tight text-slate-900">Vue d&apos;ensemble de HewAgri</h1>
          <p className="text-[12.5px] text-slate-500">
            Mis à jour {depuis(data.genere_le)} · montants en CDF{data.taux ? ` (1 USD = ${fr(data.taux)} CDF)` : ""}
          </p>
        </div>
        {onRafraichir && (
          <button type="button" onClick={onRafraichir} disabled={rafraichit} className="flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-60">
            <RefreshCw size={15} className={rafraichit ? "animate-spin" : ""} />Actualiser
          </button>
        )}
      </div>

      {/* Chiffres clés */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tuile Icone={Wallet} titre="Ventes · 30 derniers jours" valeur={cdf(k.ventes_30j_cdf)} detail={<>Total : <b className="text-slate-700">{cdf(k.ventes_cdf)}</b></>} pied={<Variation v={k.ventes_30j_variation} />} lien="/commande/toutlecommande" />
        <Tuile Icone={ShoppingBag} titre="Commandes payées · 30 j" valeur={fr(k.commandes_30j)} detail={<>{fr(k.commandes_payees)} au total · panier moyen {cdf(k.panier_moyen_cdf)}</>} pied={<Variation v={k.commandes_30j_variation} />} lien="/commande/commandetraiter" />
        <Tuile Icone={Users} titre="Clients" valeur={fr(k.clients)} detail={<><b className="text-slate-700">+{fr(k.clients_30j)}</b> en 30 jours · {fr(k.clients_acheteurs)} ont acheté</>} lien="/identification" />
        <Tuile Icone={Building2} titre="Coopératives actives" valeur={fr(k.cooperatives_actives)} detail={<>{fr(k.cooperatives_formelles)} formelles · {fr(k.cooperatives_total)} inscrites</>} lien="/cooperative" />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Mini Icone={Sprout} titre="Agriculteurs" valeur={fr(k.membres)} aide={k.membres_30j ? `+${fr(k.membres_30j)} / 30 j` : "membres"} />
        <Mini Icone={Scale} titre="Production" valeur={k.production_kg ? poids(k.production_kg) : "—"} aide={`${fr(k.apports)} apports`} />
        <Mini Icone={Percent} titre="Taux de paiement" valeur={k.taux_paiement === null ? "—" : `${k.taux_paiement} %`} aide={`${fr(k.commandes_total)} cmd`} />
        <Mini Icone={Package} titre="Catalogue" valeur={fr(k.produits_catalogue)} aide="produits" />
        <Mini Icone={ShoppingCart} titre="Demandes d'achat" valeur={fr(k.demandes_achat_ouvertes)} aide="ouvertes" />
        <Mini Icone={Truck} titre="Transporteurs" valeur={fr(data.transporteurs.actifs)} aide={data.transporteurs.en_attente ? `+${data.transporteurs.en_attente} en attente` : "actifs"} />
      </div>

      {/* Ventes mensuelles + à traiter */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Carte
          className="xl:col-span-2"
          titre="Ventes par mois"
          sousTitre={ventes12 ? `${cdf(ventes12)} sur 12 mois · meilleur mois : ${venteMax.libelle} (${cdf(venteMax.ventes_cdf)})` : "Aucune vente payée sur les 12 derniers mois"}
          action={<BasculeTable table={tableVentes} onChange={setTableVentes} />}
        >
          {tableVentes ? (
            <div className="max-h-[280px] overflow-auto">
              <table className="w-full text-[13px]">
                <thead className="sticky top-0 bg-white text-left text-slate-500"><tr><th className="py-1.5 font-medium">Mois</th><th className="py-1.5 text-right font-medium">Ventes</th><th className="py-1.5 text-right font-medium">Commandes</th></tr></thead>
                <tbody>{mensuel.map((m) => <tr key={m.mois} className="border-t border-slate-100"><td className="py-1.5">{m.libelle}</td><td className="py-1.5 text-right font-semibold">{fr(m.ventes_cdf)} CDF</td><td className="py-1.5 text-right">{m.commandes}</td></tr>)}</tbody>
              </table>
            </div>
          ) : (
            <div className="h-[280px]">
              <ResponsiveContainer>
                <BarChart data={mensuel} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="28%">
                  <CartesianGrid vertical={false} stroke={GRILLE} />
                  <XAxis dataKey="libelle" tickLine={false} axisLine={{ stroke: GRILLE }} tick={{ fill: AXE, fontSize: 11.5 }} interval="preserveStartEnd" minTickGap={14} />
                  <YAxis tickFormatter={compact} tickLine={false} axisLine={false} tick={{ fill: AXE, fontSize: 11.5 }} width={52} />
                  <Tooltip cursor={{ fill: "#f1f5f9" }} content={<Bulle format={(v: number, cle: string) => (cle === "ventes_cdf" ? `${fr(v)} CDF` : fr(v))} />} />
                  <Bar dataKey="ventes_cdf" name="Ventes" fill={VERT} radius={[4, 4, 0, 0]} maxBarSize={36} animationDuration={600} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Carte>

        <Carte titre="À traiter" sousTitre={taches.length ? "Ce qui attend une action de votre part" : undefined}>
          {taches.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl bg-emerald-50/60 py-10 text-center">
              <CheckCircle2 className="text-emerald-600" size={28} />
              <p className="text-[13.5px] font-semibold text-emerald-800">Tout est à jour</p>
              <p className="text-[12.5px] text-slate-500">Aucune validation ni livraison en attente.</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {data.a_traiter.map((t) => (
                <li key={t.code}>
                  <Link href={t.lien} className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 ring-1 transition ${t.nombre ? "bg-amber-50/60 ring-amber-200 hover:bg-amber-50" : "ring-slate-100 hover:bg-slate-50"}`}>
                    <span className="flex items-center gap-2.5 text-[13px] text-slate-700">
                      <ClipboardList size={16} className={t.nombre ? "text-amber-600" : "text-slate-300"} />{t.libelle}
                    </span>
                    <span className="flex items-center gap-1">
                      <span className={`text-[14px] font-bold ${t.nombre ? "text-slate-900" : "text-slate-300"}`}>{t.nombre}</span>
                      <ChevronRight size={15} className="text-slate-300" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Carte>
      </div>

      {/* Croissance du réseau + commandes par état */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Carte
          className="xl:col-span-2"
          titre="Croissance du réseau"
          sousTitre="Nouveaux clients et nouveaux agriculteurs membres, par mois"
          action={<BasculeTable table={tableReseau} onChange={setTableReseau} />}
        >
          {tableReseau ? (
            <div className="max-h-[260px] overflow-auto">
              <table className="w-full text-[13px]">
                <thead className="sticky top-0 bg-white text-left text-slate-500"><tr><th className="py-1.5 font-medium">Mois</th><th className="py-1.5 text-right font-medium">Clients</th><th className="py-1.5 text-right font-medium">Membres</th><th className="py-1.5 text-right font-medium">Coopératives</th></tr></thead>
                <tbody>{mensuel.map((m) => <tr key={m.mois} className="border-t border-slate-100"><td className="py-1.5">{m.libelle}</td><td className="py-1.5 text-right">{m.clients}</td><td className="py-1.5 text-right">{m.membres}</td><td className="py-1.5 text-right">{m.cooperatives}</td></tr>)}</tbody>
              </table>
            </div>
          ) : (
            <div className="h-[260px]">
              <ResponsiveContainer>
                <LineChart data={mensuel} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={GRILLE} />
                  <XAxis dataKey="libelle" tickLine={false} axisLine={{ stroke: GRILLE }} tick={{ fill: AXE, fontSize: 11.5 }} interval="preserveStartEnd" minTickGap={14} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: AXE, fontSize: 11.5 }} width={36} />
                  <Tooltip cursor={{ stroke: "#cbd5e1", strokeDasharray: "3 3" }} content={<Bulle />} />
                  <Legend verticalAlign="top" align="right" height={28} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} formatter={(v: string) => <span style={{ color: "#475569" }}>{v}</span>} />
                  <Line type="monotone" dataKey="clients" name="Nouveaux clients" stroke={SERIE_1} strokeWidth={2} dot={{ r: 3, strokeWidth: 2, fill: "#fff" }} activeDot={{ r: 5 }} animationDuration={600} />
                  <Line type="monotone" dataKey="membres" name="Nouveaux membres" stroke={SERIE_2} strokeWidth={2} dot={{ r: 3, strokeWidth: 2, fill: "#fff" }} activeDot={{ r: 5 }} animationDuration={600} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Carte>

        <Carte titre="Commandes par état" sousTitre={`${fr(totalEtats)} commande${totalEtats > 1 ? "s" : ""} au total`}>
          <ul className="space-y-3">
            {data.commandes_par_etat.map((e) => {
              const part = totalEtats ? Math.round((e.nombre / totalEtats) * 100) : 0;
              return (
                <li key={e.code}>
                  <div className="mb-1 flex justify-between text-[13px]">
                    <span className="text-slate-700">{e.libelle}</span>
                    <span className="font-semibold text-slate-900">{fr(e.nombre)} <span className="font-normal text-slate-400">· {part} %</span></span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-slate-500" style={{ width: `${part}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Carte>
      </div>

      {/* Classements + crédits */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <Carte titre="Produits les plus vendus" sousTitre="Ventes payées, en CDF">
          <Classement lignes={data.top_produits} vide="Aucune vente payée pour le moment." />
        </Carte>
        <Carte titre="Coopératives qui vendent le plus" sousTitre="Ventes payées, en CDF">
          <Classement lignes={data.top_cooperatives} vide="Aucune vente payée pour le moment." />
        </Carte>
        <Carte titre="Crédits" sousTitre={`${fr(data.credits.total)} demande${data.credits.total > 1 ? "s" : ""}`} action={<Link href="/credit" className="text-[12.5px] font-semibold text-emerald-700 hover:underline">Voir</Link>}>
          <div className="grid grid-cols-2 gap-2">
            {[
              ["En attente", data.credits.en_attente + data.credits.en_examen],
              ["Validés", data.credits.valides],
              ["Rejetés", data.credits.rejetes],
              ["Soldés", data.credits.soldes],
            ].map(([l, v]) => (
              <div key={l as string} className="rounded-xl bg-slate-50 px-3 py-2.5">
                <p className="text-[12px] text-slate-500">{l}</p>
                <p className="text-[18px] font-bold text-slate-900">{fr(v as number)}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-[13px] text-emerald-900">
            <HandCoins size={16} />Montant validé : <b>{cdf(data.credits.montant_valide_cdf)}</b>
          </div>
          {data.credits.en_defaut > 0 && <p className="mt-2 text-[12.5px] font-medium text-rose-700">{data.credits.en_defaut} crédit{data.credits.en_defaut > 1 ? "s" : ""} en défaut de remboursement</p>}
        </Carte>
      </div>
    </div>
  );
}
