"use client";

import React, { useMemo, useState } from "react";
import { Pagination } from "antd";
import {
  ArrowDownWideNarrow, Ban, CalendarDays, CircleAlert, CircleCheck, Clock3, CreditCard, Hash, ListCollapse, Phone, Receipt,
  Smartphone, TriangleAlert, UserRound, Wallet,
} from "lucide-react";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet";
import { BadgeEtat, ImageProduit, Ligne, Section, dateHeure, ilYa, montant, nombre, nomCoop } from "@/components/commandes/ListeCommandes";

/**
 * Paiements mobile money (GET /payements/list).
 * Statut : 0 initié (en attente de confirmation), 1 réussi, 2 échoué.
 */
export const STATUTS: Record<number, { libelle: string; court: string; Icone: any; classe: string }> = {
  1: { libelle: "Réussi", court: "Réussis", Icone: CircleCheck, classe: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  0: { libelle: "En attente", court: "En attente", Icone: Clock3, classe: "bg-amber-50 text-amber-800 ring-amber-200" },
  2: { libelle: "Échoué", court: "Échoués", Icone: Ban, classe: "bg-rose-50 text-rose-700 ring-rose-200" },
};
const BadgeStatut = ({ s }: { s: number }) => {
  const x = STATUTS[Number(s)];
  if (!x) return <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11.5px] text-slate-500">Inconnu</span>;
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold ring-1 ${x.classe}`}><x.Icone size={12} />{x.libelle}</span>;
};

// Opérateur d'après le préfixe du numéro congolais (081-083 Vodacom, 080/084/085/089 Orange, 097-099 Airtel, 090/091 Africell).
const OPERATEURS: { nom: string; service: string; prefixes: string[]; couleur: string }[] = [
  { nom: "Vodacom", service: "M-Pesa", prefixes: ["81", "82", "83"], couleur: "#e11d48" },
  { nom: "Orange", service: "Orange Money", prefixes: ["80", "84", "85", "89"], couleur: "#f97316" },
  { nom: "Airtel", service: "Airtel Money", prefixes: ["97", "98", "99"], couleur: "#dc2626" },
  { nom: "Africell", service: "Afrimoney", prefixes: ["90", "91"], couleur: "#7c3aed" },
];
export function operateur(tel?: string) {
  let d = String(tel || "").replace(/\D/g, "");
  if (d.startsWith("243")) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  return OPERATEURS.find((o) => o.prefixes.includes(d.slice(0, 2))) || null;
}
const nomPayeur = (u: any) => [u?.nom, u?.postnom, u?.prenom].filter(Boolean).join(" ");

// Cohérence entre le statut du paiement et l'état des commandes liées.
function anomalie(p: any): string | null {
  const cs: any[] = p?.__tbl_ecom_commandes || [];
  if (!cs.length) return "Aucune commande liée à cette référence";
  const s = Number(p?.status);
  if (s === 1 && cs.some((c) => Number(c?.state) === 0)) return "Paiement réussi, mais commande encore « non payée »";
  if (s !== 1 && cs.some((c) => [2, 3, 4].includes(Number(c?.state)))) return `Paiement ${s === 2 ? "échoué" : "non confirmé"}, mais commande marquée payée`;
  const total = cs.reduce((x, c) => x + Number(c?.prix_total || 0), 0);
  if (total > 0 && Math.abs(total - Number(p?.amount || 0)) > Math.max(1, total * 0.01)) return `Montant différent du total des commandes (${montant(total)})`;
  return null;
}

function FichePaiement({ p, produits, coops }: { p: any; produits: Map<number, any>; coops: Map<number, any> }) {
  const op = operateur(p?.customer_phone);
  const cs: any[] = p?.__tbl_ecom_commandes || [];
  const total = cs.reduce((x, c) => x + Number(c?.prix_total || 0), 0);
  const ano = anomalie(p);
  const s = Number(p?.status);
  return (
    <div className="flex min-h-full flex-col bg-slate-50">
      <div className={`bg-gradient-to-br px-6 pb-16 pt-7 ${s === 2 ? "from-rose-700 to-rose-900" : s === 0 ? "from-amber-600 to-amber-800" : "from-emerald-700 to-emerald-900"}`}>
        <p className="text-[12px] font-medium uppercase tracking-wider text-white/70">Paiement n° {p?.id}</p>
        <p className="mt-1 break-all font-mono text-[17px] font-bold text-white">{p?.realref || p?.reference}</p>
      </div>
      <div className="-mt-12 px-6">
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[12px] text-slate-500">Montant</p>
              <p className="text-[27px] font-extrabold text-slate-900">{montant(p?.amount, p?.currency)}</p>
              <p className="text-[12.5px] text-slate-500">{dateHeure(p?.createdAt)}</p>
            </div>
            <BadgeStatut s={s} />
          </div>
          <ol className="mt-4 grid grid-cols-2 gap-1.5" aria-label="Déroulement du paiement">
            {[{ l: "Initié" }, { l: s === 2 ? "Échoué" : "Confirmé" }].map((x, i) => {
              const fait = i === 0 || s !== 0;
              const coul = i === 1 && s === 2 ? "bg-rose-500" : "bg-emerald-600";
              return (
                <li key={x.l} className="text-center">
                  <div className={`h-1.5 rounded-full ${fait ? coul : "bg-slate-200"}`} />
                  <p className={`mt-1 text-[11.5px] ${fait ? "font-semibold text-slate-800" : "text-slate-400"}`}>{x.l}{i === 1 && s === 0 ? " (en attente)" : ""}</p>
                </li>
              );
            })}
          </ol>
          {ano && <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[12.5px] font-medium text-amber-900 ring-1 ring-amber-200"><TriangleAlert size={15} className="mt-0.5 shrink-0" />{ano}</p>}
        </div>
      </div>
      <div className="space-y-4 px-6 py-5">
        <Section titre="Mobile money" Icone={Smartphone}>
          <Ligne label="Numéro débité" valeur={p?.customer_phone} />
          <Ligne label="Opérateur" valeur={op ? `${op.service} (${op.nom})` : "Non reconnu"} />
          <Ligne label="Référence opérateur" valeur={p?.provider_reference ? <span className="font-mono text-[12px]">{p.provider_reference}</span> : "Pas encore reçue"} />
        </Section>
        <Section titre="Références" Icone={Hash}>
          <Ligne label="Référence de commande" valeur={<span className="font-mono text-[12px]">{p?.realref}</span>} />
          <Ligne label="Référence interne" valeur={p?.reference && <span className="font-mono text-[12px]">{p.reference}</span>} />
          <Ligne label="Libellé" valeur={p?.description} />
        </Section>
        <Section titre="Payeur (compte)" Icone={UserRound}>
          <Ligne label="Nom" valeur={nomPayeur(p?.__tbl_ecom_user) || "Aucun compte rattaché"} />
          <Ligne label="Téléphone" valeur={p?.__tbl_ecom_user?.phone} />
          <Ligne label="E-mail" valeur={p?.__tbl_ecom_user?.email} />
        </Section>
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <h3 className="mb-2 flex items-center gap-2 text-[14px] font-bold text-slate-900"><Receipt size={16} className="text-emerald-700" />Commandes payées ({cs.length})</h3>
          {cs.length === 0 ? <p className="text-[13px] text-slate-500">Aucune commande trouvée pour cette référence.</p> : (
            <ul className="divide-y divide-slate-100">
              {cs.map((c) => {
                const pr = produits.get(Number(c?.id_produit));
                return (
                  <li key={c.id} className="flex items-center gap-3 py-2.5">
                    <ImageProduit c={{ __tbl_ecom_produit: pr }} taille={38} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-semibold text-slate-900">{pr?.produit || `Produit n° ${c?.id_produit}`}</p>
                      <p className="text-[12px] text-slate-500">{nombre(c?.qte)} × {montant(c?.prix_unit, c?.currency)} · {nomCoop(coops.get(Number(c?.id_cooperative)), c?.id_cooperative)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[13.5px] font-bold text-slate-900">{montant(c?.prix_total, c?.currency)}</p>
                      <div className="mt-0.5"><BadgeEtat state={c?.state} /></div>
                    </div>
                  </li>
                );
              })}
              <li className="flex justify-between pt-2.5 text-[13.5px] font-extrabold text-slate-900"><span>Total des commandes</span><span>{montant(total)}</span></li>
            </ul>
          )}
        </section>
        <Section titre="Historique" Icone={CalendarDays}>
          <Ligne label="Initié le" valeur={dateHeure(p?.createdAt)} />
          <Ligne label="Ancienneté" valeur={ilYa(p?.createdAt)} />
        </Section>
      </div>
    </div>
  );
}

interface Props { paiements: any[]; produits: any[]; cooperatives: any[] }

export default function ListePaiements({ paiements, produits, cooperatives }: Props) {
  const [statut, setStatut] = useState("tous");
  const [op, setOp] = useState("tous");
  const [anoSeul, setAnoSeul] = useState(false);
  const [tri, setTri] = useState("recents");
  const [page, setPage] = useState(1);
  const parPage = 15;

  const prodParId = useMemo(() => new Map((produits || []).map((x: any) => [Number(x.id), x])), [produits]);
  const coopParId = useMemo(() => new Map((cooperatives || []).map((x: any) => [Number(x.id), x])), [cooperatives]);

  const stats = useMemo(() => {
    const parStatut: Record<number, { n: number; total: number }> = { 0: { n: 0, total: 0 }, 1: { n: 0, total: 0 }, 2: { n: 0, total: 0 } };
    const parOp = new Map<string, { n: number; total: number; couleur: string }>();
    const numeros = new Set<string>(), comptes = new Set<number>();
    let anomalies = 0;
    paiements.forEach((p) => {
      const s = Number(p?.status); const v = parStatut[s] || (parStatut[s] = { n: 0, total: 0 });
      v.n += 1; v.total += Number(p?.amount || 0);
      const o = operateur(p?.customer_phone); const k = o ? o.service : "Autre";
      const w = parOp.get(k) || { n: 0, total: 0, couleur: o?.couleur || "#94a3b8" };
      parOp.set(k, { ...w, n: w.n + 1, total: w.total + (s === 1 ? Number(p?.amount || 0) : 0) });
      if (p?.customer_phone) numeros.add(String(p.customer_phone));
      if (p?.__tbl_ecom_user?.id) comptes.add(p.__tbl_ecom_user.id);
      if (anomalie(p)) anomalies += 1;
    });
    const termines = parStatut[1].n + parStatut[2].n;
    return { parStatut, parOp: Array.from(parOp.entries()).sort((a, b) => b[1].n - a[1].n), numeros: numeros.size, comptes: comptes.size, anomalies, n: paiements.length, taux: termines ? Math.round((parStatut[1].n / termines) * 100) : 0 };
  }, [paiements]);

  const filtres = useMemo(() => {
    const a = paiements.filter((p) => {
      if (statut !== "tous" && Number(p?.status) !== Number(statut)) return false;
      if (op !== "tous" && (operateur(p?.customer_phone)?.service || "Autre") !== op) return false;
      if (anoSeul && !anomalie(p)) return false;
      return true;
    });
    if (tri === "montant") a.sort((x, y) => Number(y?.amount) - Number(x?.amount));
    else a.sort((x, y) => new Date(y?.createdAt).getTime() - new Date(x?.createdAt).getTime() || Number(y?.id) - Number(x?.id));
    return a;
  }, [paiements, statut, op, anoSeul, tri]);

  const pageCourante = Math.min(page, Math.max(1, Math.ceil(filtres.length / parPage)));
  const visibles = filtres.slice((pageCourante - 1) * parPage, pageCourante * parPage);
  const reset = () => setPage(1);
  const maxOp = Math.max(1, ...stats.parOp.map(([, v]) => v.n));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Wallet, l: "Encaissé", v: montant(stats.parStatut[1].total), aide: `${nombre(stats.parStatut[1].n)} paiement(s) réussi(s) · ${stats.taux} % de réussite` },
          { Icone: Clock3, l: "En attente", v: nombre(stats.parStatut[0].n), aide: stats.parStatut[0].n ? `${montant(stats.parStatut[0].total)} non confirmés` : "aucun paiement en attente" },
          { Icone: Ban, l: "Échoués", v: nombre(stats.parStatut[2].n), aide: stats.parStatut[2].n ? `${montant(stats.parStatut[2].total)} non encaissés` : "aucun échec" },
          { Icone: Smartphone, l: "Numéros mobile money", v: nombre(stats.numeros), aide: `${nombre(stats.n)} paiement(s) · ${nombre(stats.comptes)} compte(s) payeur(s)` },
        ].map(({ Icone, l, v, aide }) => (
          <div key={l} className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone size={14} className="text-emerald-700" />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]">{v}</p>
            <p className="truncate text-[11.5px] text-slate-500">{aide}</p>
          </div>
        ))}
      </div>

      {stats.n > 0 && (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <p className="mb-2.5 flex items-center justify-between text-[13px] font-bold text-slate-800">
              <span className="flex items-center gap-1.5"><Smartphone size={15} className="text-emerald-700" />Par opérateur</span>
              <span className="text-[11.5px] font-medium text-slate-400">d’après le préfixe du numéro · cliquer pour filtrer</span>
            </p>
            <ul className="space-y-1.5">
              {stats.parOp.map(([nom, v]) => (
                <li key={nom}>
                  <button type="button" aria-pressed={op === nom} onClick={() => { setOp(op === nom ? "tous" : nom); reset(); }} className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg px-2 py-1 text-left transition ${op === nom ? "bg-emerald-50 ring-1 ring-emerald-200" : "hover:bg-slate-50"}`}>
                    <span className="flex items-center gap-2 truncate text-[12.5px] font-medium text-slate-700"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: v.couleur }} />{nom} <span className="text-slate-400">· {v.n} paiement(s)</span></span>
                    <span className="text-[12.5px] font-bold text-slate-900">{montant(v.total)}</span>
                    <span className="col-span-2 mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full" style={{ width: `${Math.max(3, (v.n / maxOp) * 100)}%`, background: v.couleur }} /></span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <button type="button" onClick={() => { setAnoSeul(!anoSeul); reset(); }} aria-pressed={anoSeul}
            className={`rounded-2xl border p-4 text-left transition ${stats.anomalies ? "border-amber-200 bg-amber-50/60 hover:bg-amber-50" : "border-emerald-200 bg-emerald-50/50"} ${anoSeul ? "ring-2 ring-amber-400" : ""}`}>
            <p className="flex items-center gap-1.5 text-[13px] font-bold text-slate-800">{stats.anomalies ? <TriangleAlert size={15} className="text-amber-600" /> : <CircleCheck size={15} className="text-emerald-600" />}Contrôle de cohérence</p>
            <p className="mt-1 text-[26px] font-extrabold text-slate-900">{nombre(stats.anomalies)}</p>
            <p className="text-[12.5px] text-slate-600">{stats.anomalies ? "paiement(s) dont le statut ou le montant ne correspond pas aux commandes liées." : "Tous les paiements correspondent à leurs commandes."}</p>
            {stats.anomalies > 0 && <p className="mt-2 text-[12px] font-semibold text-amber-800">{anoSeul ? "Afficher tous les paiements" : "Afficher seulement ces paiements →"}</p>}
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrer par statut">
          {(["tous", "1", "0", "2"] as const).map((v) => {
            const actif = statut === v; const S = v === "tous" ? null : STATUTS[Number(v)];
            const n = v === "tous" ? stats.n : stats.parStatut[Number(v)]?.n || 0;
            if (v !== "tous" && !n) return null;
            return (
              <button key={v} type="button" role="tab" aria-selected={actif} onClick={() => { setStatut(v); reset(); }}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-medium ring-1 transition ${actif ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
                {S && <S.Icone size={14} />}{S ? S.court : "Tous"}
                <span className={`rounded-md px-1.5 text-[11.5px] font-semibold ${actif ? "bg-white/20" : "bg-slate-100 text-slate-500"}`}>{n}</span>
              </button>
            );
          })}
        </div>
        <label className="ml-auto flex items-center gap-2 text-[12.5px] text-slate-500">
          <ArrowDownWideNarrow size={15} />Trier par
          <select value={tri} onChange={(e) => setTri(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[13px] font-medium text-slate-700 outline-none focus:border-emerald-500">
            <option value="recents">Plus récents</option>
            <option value="montant">Montant le plus élevé</option>
          </select>
        </label>
      </div>

      {visibles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-14 text-center text-[13.5px] text-slate-500">Aucun paiement ne correspond à ces critères.</div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1.6fr)_minmax(0,1.1fr)_minmax(0,1fr)_auto] gap-4 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-slate-400 xl:grid">
            <span>Référence et commandes</span><span>Mobile money</span><span>Payeur</span><span className="text-right">Montant</span><span>Statut</span><span className="w-[72px]" />
          </div>
          <ul className="divide-y divide-slate-100">
            {visibles.map((p) => {
              const o = operateur(p?.customer_phone);
              const cs: any[] = p?.__tbl_ecom_commandes || [];
              const noms = cs.map((c) => prodParId.get(Number(c?.id_produit))?.produit).filter(Boolean);
              const ano = anomalie(p);
              const S = STATUTS[Number(p?.status)];
              return (
                <li key={p.id} className="grid grid-cols-1 gap-3 px-4 py-3.5 transition hover:bg-emerald-50/30 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1.6fr)_minmax(0,1.1fr)_minmax(0,1fr)_auto] xl:items-center xl:gap-4">
                  <div className="flex min-w-0 items-center gap-3 sm:col-span-2 xl:col-span-1">
                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ${S?.classe || "bg-slate-50 text-slate-500 ring-slate-200"}`}>{S ? <S.Icone size={20} /> : <CreditCard size={20} />}</div>
                    <div className="min-w-0">
                      <p className="truncate font-mono text-[13px] font-bold text-slate-900" title={p?.realref}>{p?.realref || p?.reference || `Paiement n° ${p.id}`}</p>
                      <p className="truncate text-[12px] text-slate-500">{cs.length ? `${cs.length} commande(s) · ${noms.join(", ")}` : "Aucune commande liée"}</p>
                      <p className="text-[11.5px] text-slate-400" title={dateHeure(p?.createdAt)}>n° {p.id} · {ilYa(p?.createdAt)}</p>
                    </div>
                  </div>
                  <div className="min-w-0 text-[12.5px]">
                    <p className="flex items-center gap-1.5 font-medium text-slate-800"><Phone size={12} className="shrink-0 text-slate-400" />{p?.customer_phone || "—"}</p>
                    <p className="flex items-center gap-1.5 text-slate-500"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: o?.couleur || "#cbd5e1" }} />{o ? o.service : "Opérateur non reconnu"}</p>
                  </div>
                  <div className="min-w-0 text-[12.5px]">
                    <p className={`flex items-center gap-1 truncate font-medium ${p?.__tbl_ecom_user ? "text-slate-800" : "italic text-slate-400"}`}><UserRound size={13} className="shrink-0 text-slate-400" />{nomPayeur(p?.__tbl_ecom_user) || "Aucun compte rattaché"}</p>
                    {p?.__tbl_ecom_user?.email && <p className="truncate text-slate-500">{p.__tbl_ecom_user.email}</p>}
                  </div>
                  <div className="flex items-center gap-2 sm:col-span-2 xl:contents">
                    <div className="xl:text-right"><p className={`text-[14.5px] font-extrabold ${Number(p?.status) === 2 ? "text-slate-400 line-through" : "text-slate-900"}`}>{montant(p?.amount, p?.currency)}</p></div>
                    <div className="flex flex-col items-start gap-1">
                      <BadgeStatut s={p?.status} />
                      {ano && <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200" title={ano}><CircleAlert size={11} />À vérifier</span>}
                    </div>
                    <div className="ml-auto flex justify-end xl:ml-0">
                      <Sheet>
                        <SheetTrigger className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12px] font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-white" aria-label="Voir la fiche du paiement">
                          <ListCollapse size={14} />Fiche
                        </SheetTrigger>
                        <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-xl">
                          <SheetHeader className="sr-only">
                            <SheetTitle>Paiement n° {p.id}</SheetTitle>
                            <SheetDescription>Statut, mobile money, références, payeur et commandes payées.</SheetDescription>
                          </SheetHeader>
                          <FichePaiement p={p} produits={prodParId} coops={coopParId} />
                        </SheetContent>
                      </Sheet>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="text-[12.5px] text-slate-500">{filtres.length} paiement(s){filtres.length > parPage ? ` · ${(pageCourante - 1) * parPage + 1}–${Math.min(pageCourante * parPage, filtres.length)} affichés` : ""} · {montant(filtres.filter((p) => Number(p?.status) === 1).reduce((x, p) => x + Number(p?.amount || 0), 0))} encaissés</span>
        {filtres.length > parPage && <Pagination current={pageCourante} pageSize={parPage} total={filtres.length} onChange={setPage} showSizeChanger={false} size="small" />}
      </div>
    </div>
  );
}
