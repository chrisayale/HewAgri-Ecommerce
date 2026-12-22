"use client";

import React, { useMemo, useState } from "react";
import { Pagination } from "antd";
import {
  ArrowDownWideNarrow, Ban, Building, CalendarDays, CircleCheck, Clock3, CreditCard, ListCollapse, Package, PackageCheck,
  Phone, Receipt, ShoppingCart, Truck, UserRound, Wallet,
} from "lucide-react";
import { urlImage } from "@/lib/utils";
import { baseURL } from "@/controller/api/config/baseUrl";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet";

/**
 * Toutes les commandes (GET /commandes/list), une ligne par commande.
 * États : 0 non payée, 1 annulée, 2 en livraison, 3 payée à livrer, 4 livrée.
 * Ventes encaissées = états 2, 3 et 4.
 */
export const ETATS: Record<number, { libelle: string; court: string; Icone: any; classe: string }> = {
  0: { libelle: "Non payée", court: "Non payées", Icone: Clock3, classe: "bg-rose-50 text-rose-700 ring-rose-200" },
  1: { libelle: "Annulée", court: "Annulées", Icone: Ban, classe: "bg-slate-100 text-slate-600 ring-slate-200" },
  2: { libelle: "En livraison", court: "En livraison", Icone: Truck, classe: "bg-amber-50 text-amber-800 ring-amber-200" },
  3: { libelle: "Payée, à livrer", court: "À livrer", Icone: PackageCheck, classe: "bg-sky-50 text-sky-800 ring-sky-200" },
  4: { libelle: "Livrée", court: "Livrées", Icone: CircleCheck, classe: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
};
const ORDRE_ETATS = [3, 2, 4, 0, 1];
export const encaissee = (c: any) => [2, 3, 4].includes(Number(c?.state));
export const montant = (n: any, devise = "CDF") => `${Math.round(Number(n || 0)).toLocaleString("fr-FR")} ${devise || "CDF"}`;
export const nombre = (n: any) => Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
export const nomClient = (c: any) => [c?.__tbl_ecom_user?.nom, c?.__tbl_ecom_user?.postnom].filter(Boolean).join(" ") || "Client inconnu";
export const nomCoop = (co: any, id: any) => co?.cooperative || (id ? `Coopérative n° ${id}` : "—");
export const ilYa = (iso?: string) => {
  if (!iso) return "";
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return m <= 1 ? "à l'instant" : `il y a ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `il y a ${h} h`;
  const j = Math.floor(h / 24);
  return j === 1 ? "hier" : j < 30 ? `il y a ${j} j` : `il y a ${Math.round(j / 30)} mois`;
};
export const dateHeure = (iso?: string) => iso ? new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

export const BadgeEtat = ({ state }: { state: number }) => {
  const e = ETATS[Number(state)];
  if (!e) return <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11.5px] text-slate-500">État inconnu</span>;
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold ring-1 ${e.classe}`}><e.Icone size={12} />{e.libelle}</span>;
};

export const ImageProduit = ({ c, taille = 44 }: { c: any; taille?: number }) => {
  const [echec, setEchec] = useState(false);
  const img = c?.__tbl_ecom_produit?.image;
  if (img && !echec) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={urlImage(img, baseURL)} alt="" loading="lazy" onError={() => setEchec(true)} style={{ width: taille, height: taille }} className="shrink-0 rounded-xl object-cover ring-1 ring-slate-200" />;
  }
  return <div style={{ width: taille, height: taille }} className="flex shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"><Package size={taille / 2.4} /></div>;
};

export const Ligne = ({ label, valeur }: { label: string; valeur: React.ReactNode }) => (
  <div className="flex items-start justify-between gap-4 py-2 text-[13px]">
    <dt className="shrink-0 text-slate-500">{label}</dt>
    <dd className="min-w-0 break-words text-right font-medium text-slate-800">{valeur || <span className="font-normal text-slate-400">Non renseigné</span>}</dd>
  </div>
);
export const Section = ({ titre, Icone, children }: { titre: string; Icone: any; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
    <h3 className="mb-1 flex items-center gap-2 text-[14px] font-bold text-slate-900"><Icone size={16} className="text-emerald-700" />{titre}</h3>
    <dl className="divide-y divide-slate-100">{children}</dl>
  </section>
);

/** Fiche détaillée d'une commande, avec les autres lignes de la même transaction. */
function FicheCommande({ c, coop, memeTransaction }: { c: any; coop: any; memeTransaction: any[] }) {
  const unite = c?.__tbl_ecom_unitesmesure?.unity || "";
  const totalTx = memeTransaction.reduce((s, x) => s + Number(x?.prix_total || 0), 0);
  const etapes = [{ e: 0, l: "Commandée" }, { e: 3, l: "Payée" }, { e: 2, l: "En livraison" }, { e: 4, l: "Livrée" }];
  const rang = ({ 0: 0, 3: 1, 2: 2, 4: 3 } as Record<number, number>)[Number(c?.state)] ?? -1;
  return (
    <div className="flex min-h-full flex-col bg-slate-50">
      <div className="bg-gradient-to-br from-emerald-700 to-emerald-900 px-6 pb-16 pt-7">
        <p className="text-[12px] font-medium uppercase tracking-wider text-emerald-200">Commande n° {c?.id}</p>
        <p className="mt-1 break-all font-mono text-[12.5px] text-emerald-100">{c?.transaction}</p>
      </div>
      <div className="-mt-12 px-6">
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80">
          <div className="flex items-start gap-4">
            <ImageProduit c={c} taille={68} />
            <div className="min-w-0 flex-1">
              <h2 className="text-[18px] font-extrabold leading-tight text-slate-900">{c?.__tbl_ecom_produit?.produit || "Produit"}</h2>
              <p className="mt-0.5 text-[13px] text-slate-500">{nombre(c?.qte)} {unite} × {montant(c?.prix_unit, c?.currency)}</p>
              <div className="mt-2"><BadgeEtat state={c?.state} /></div>
            </div>
            <div className="text-right">
              <p className="text-[11.5px] text-slate-500">Total</p>
              <p className="text-[19px] font-extrabold text-slate-900">{montant(c?.prix_total, c?.currency)}</p>
            </div>
          </div>
          {Number(c?.state) === 1 ? (
            <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-[12.5px] text-slate-600">Cette commande a été annulée.</p>
          ) : (
            <ol className="mt-4 grid grid-cols-4 gap-1.5" aria-label="Progression de la commande">
              {etapes.map((x, i) => (
                <li key={x.e} className="text-center">
                  <div className={`h-1.5 rounded-full ${i <= rang ? "bg-emerald-600" : "bg-slate-200"}`} />
                  <p className={`mt-1 text-[11px] ${i <= rang ? "font-semibold text-emerald-800" : "text-slate-400"}`}>{x.l}</p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
      <div className="space-y-4 px-6 py-5">
        <Section titre="Client" Icone={UserRound}>
          <Ligne label="Nom" valeur={nomClient(c)} />
          <Ligne label="Téléphone" valeur={c?.__tbl_ecom_user?.phone && <a className="text-emerald-700 hover:underline" href={`tel:${c.__tbl_ecom_user.phone}`}>{c.__tbl_ecom_user.phone}</a>} />
        </Section>
        <Section titre="Paiement" Icone={CreditCard}>
          <Ligne label="Montant" valeur={montant(c?.prix_total, c?.currency)} />
          <Ligne label="Numéro mobile money" valeur={c?.payament_phone} />
          <Ligne label="Référence" valeur={<span className="font-mono text-[12px]">{c?.transaction}</span>} />
          <Ligne label="Encaissée" valeur={encaissee(c) ? "Oui" : Number(c?.state) === 1 ? "Non (annulée)" : "Pas encore"} />
        </Section>
        <Section titre="Livraison" Icone={Truck}>
          <Ligne label="Mode" valeur={c?.__tbl_ecom_typelivraison?.type} />
          <Ligne label="Description" valeur={c?.__tbl_ecom_typelivraison?.description} />
          <Ligne label="Lieu" valeur={c?.__tbl_ecom_typelivraison?.lieux} />
        </Section>
        <Section titre="Coopérative vendeuse" Icone={Building}>
          <Ligne label="Nom" valeur={coop?.cooperative} />
          <Ligne label="Téléphone" valeur={coop?.phone} />
          <Ligne label="Adresse" valeur={coop?.adresse} />
        </Section>
        {memeTransaction.length > 1 && (
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <h3 className="mb-2 flex items-center gap-2 text-[14px] font-bold text-slate-900"><Receipt size={16} className="text-emerald-700" />Même panier ({memeTransaction.length} produits)</h3>
            <ul className="divide-y divide-slate-100">
              {memeTransaction.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                  <span className={`min-w-0 truncate ${x.id === c.id ? "font-bold text-slate-900" : "text-slate-700"}`}>{x?.__tbl_ecom_produit?.produit} · {nombre(x?.qte)} {x?.__tbl_ecom_unitesmesure?.unity}</span>
                  <span className="shrink-0 font-medium text-slate-800">{montant(x?.prix_total, x?.currency)}</span>
                </li>
              ))}
              <li className="flex justify-between pt-2 text-[13px] font-bold text-slate-900"><span>Total du panier</span><span>{montant(totalTx, c?.currency)}</span></li>
            </ul>
          </section>
        )}
        <Section titre="Historique" Icone={CalendarDays}>
          <Ligne label="Passée le" valeur={dateHeure(c?.createdAt)} />
        </Section>
      </div>
    </div>
  );
}

/** Libellés propres à une page d'état (pages « Payées, à livrer », « Livrées »…). */
const PAR_ETAT: Record<number, { montant: string; pied: string; age: "ancienne" | "recente"; ageAide: string }> = {
  0: { montant: "À encaisser", pied: "à encaisser", age: "ancienne", ageAide: "attend toujours son paiement" },
  1: { montant: "Montant annulé", pied: "annulés", age: "recente", ageAide: "dernière commande annulée" },
  2: { montant: "En cours de livraison", pied: "en livraison", age: "ancienne", ageAide: "commande la plus ancienne en route" },
  3: { montant: "Payé, à livrer", pied: "à livrer", age: "ancienne", ageAide: "attend sa livraison" },
  4: { montant: "Montant livré", pied: "livrés", age: "recente", ageAide: "dernière commande livrée" },
};
export const jours = (iso?: string) => iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400000) : 0;

interface Props { lignes: any[]; cooperatives: any[]; etatFixe?: number }

export default function ListeCommandes({ lignes, cooperatives, etatFixe }: Props) {
  const fixe = etatFixe !== undefined && PAR_ETAT[etatFixe] ? PAR_ETAT[etatFixe] : null;
  const [etat, setEtat] = useState<string>("toutes");
  const [coop, setCoop] = useState("toutes");
  const [produit, setProduit] = useState("tous");
  const [tri, setTri] = useState("recentes");
  const [page, setPage] = useState(1);
  const parPage = 15;

  const coopParId = useMemo(() => new Map((cooperatives || []).map((x: any) => [Number(x.id), x])), [cooperatives]);
  const parTransaction = useMemo(() => {
    const m = new Map<string, any[]>();
    lignes.forEach((c) => { if (c?.transaction) m.set(c.transaction, [...(m.get(c.transaction) || []), c]); });
    return m;
  }, [lignes]);

  const stats = useMemo(() => {
    const parEtat: Record<number, number> = {};
    let ventes = 0, aLivrer = 0;
    const clients = new Set<number>(), ventesProduit = new Map<string, { n: number; total: number }>();
    lignes.forEach((c) => {
      const s = Number(c?.state);
      parEtat[s] = (parEtat[s] || 0) + 1;
      if (c?.__tbl_ecom_user?.id) clients.add(c.__tbl_ecom_user.id);
      if (encaissee(c)) ventes += Number(c?.prix_total || 0);
      if (s === 3) aLivrer += Number(c?.prix_total || 0);
      const p = c?.__tbl_ecom_produit?.produit || "Inconnu";
      const v = ventesProduit.get(p) || { n: 0, total: 0 };
      ventesProduit.set(p, { n: v.n + 1, total: v.total + (encaissee(c) ? Number(c?.prix_total || 0) : 0) });
    });
    const produits = Array.from(ventesProduit.entries()).sort((a, b) => b[1].n - a[1].n);
    const payees = (parEtat[2] || 0) + (parEtat[3] || 0) + (parEtat[4] || 0);
    const montantTotal = lignes.reduce((x, c) => x + Number(c?.prix_total || 0), 0);
    const parCoop = new Map<number, { n: number; total: number }>();
    const parProduitMontant = new Map<string, { n: number; total: number }>();
    lignes.forEach((c) => {
      const id = Number(c?.id_cooperative) || 0, v = parCoop.get(id) || { n: 0, total: 0 };
      parCoop.set(id, { n: v.n + 1, total: v.total + Number(c?.prix_total || 0) });
      const p = c?.__tbl_ecom_produit?.produit || "Inconnu", w = parProduitMontant.get(p) || { n: 0, total: 0 };
      parProduitMontant.set(p, { n: w.n + 1, total: w.total + Number(c?.prix_total || 0) });
    });
    const dates = lignes.map((c) => c?.createdAt).filter(Boolean).sort();
    return { parEtat, ventes, aLivrer, clients: clients.size, produits, payees, total: lignes.length, montantTotal, parCoop, parProduitMontant, plusAncienne: dates[0], plusRecente: dates[dates.length - 1] };
  }, [lignes]);

  const coopsPresentes = useMemo(() => {
    const ids = Array.from(new Set(lignes.map((c) => Number(c?.id_cooperative)).filter(Boolean)));
    return ids.map((id) => ({ id, nom: nomCoop(coopParId.get(id), id) })).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  }, [lignes, coopParId]);

  const filtres = useMemo(() => {
    const a = lignes.filter((c) => {
      if (etat !== "toutes" && Number(c?.state) !== Number(etat)) return false;
      if (coop !== "toutes" && Number(c?.id_cooperative) !== Number(coop)) return false;
      if (produit !== "tous" && (c?.__tbl_ecom_produit?.produit || "Inconnu") !== produit) return false;
      return true;
    });
    if (tri === "montant") a.sort((x, y) => Number(y?.prix_total) - Number(x?.prix_total));
    else a.sort((x, y) => new Date(y?.createdAt).getTime() - new Date(x?.createdAt).getTime() || Number(y?.id) - Number(x?.id));
    return a;
  }, [lignes, etat, coop, produit, tri]);

  const pageCourante = Math.min(page, Math.max(1, Math.ceil(filtres.length / parPage)));
  const visibles = filtres.slice((pageCourante - 1) * parPage, pageCourante * parPage);
  const totalFiltre = filtres.reduce((s, c) => s + (fixe || encaissee(c) ? Number(c?.prix_total || 0) : 0), 0);
  const topCoops = Array.from(stats.parCoop.entries()).sort((x, y) => y[1].total - x[1].total).slice(0, 5);
  const topProduits = Array.from(stats.parProduitMontant.entries()).sort((x, y) => y[1].total - x[1].total).slice(0, 5);
  const maxCoop = Math.max(1, ...topCoops.map(([, v]) => v.total));
  const maxProd = Math.max(1, ...topProduits.map(([, v]) => v.total));
  const coopPrincipale = topCoops[0] ? nomCoop(coopParId.get(topCoops[0][0]), topCoops[0][0]) : "—";
  const dateRef = fixe?.age === "recente" ? stats.plusRecente : stats.plusAncienne;
  const tuiles = fixe ? [
    { Icone: ShoppingCart, l: "Commandes", v: nombre(stats.total), aide: `${nombre(stats.clients)} client(s) · ${nombre(parTransaction.size)} panier(s)` },
    { Icone: Wallet, l: fixe.montant, v: montant(stats.montantTotal), aide: stats.total ? `${montant(stats.montantTotal / stats.total)} en moyenne` : "aucune commande" },
    { Icone: Building, l: "Coopératives", v: nombre(stats.parCoop.size), aide: stats.total ? `principale : ${coopPrincipale}` : "—" },
    { Icone: Clock3, l: fixe.age === "recente" ? "Plus récente" : "Plus ancienne", v: dateRef ? ilYa(dateRef) : "—", aide: dateRef ? `${fixe.ageAide} · ${new Date(dateRef).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}` : "—" },
  ] : [
    { Icone: ShoppingCart, l: "Commandes", v: nombre(stats.total), aide: `${nombre(stats.clients)} client(s) · ${nombre(parTransaction.size)} panier(s)` },
    { Icone: Wallet, l: "Ventes encaissées", v: montant(stats.ventes), aide: `${nombre(stats.payees)} commande(s) payée(s)` },
    { Icone: PackageCheck, l: "Payées, à livrer", v: nombre(stats.parEtat[3] || 0), aide: stats.aLivrer ? `${montant(stats.aLivrer)} en attente de livraison` : "rien en attente" },
    { Icone: Truck, l: "En livraison", v: nombre(stats.parEtat[2] || 0), aide: `${nombre(stats.parEtat[4] || 0)} déjà livrée(s)` },
  ];
  const reset = () => setPage(1);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tuiles.map(({ Icone, l, v, aide }) => (
          <div key={l} className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone size={14} className="text-emerald-700" />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold sm:text-[21px] text-slate-900">{v}</p>
            <p className="truncate text-[11.5px] text-slate-500">{aide}</p>
          </div>
        ))}
      </div>

      {stats.total > 0 && (
        <div className="grid gap-3 lg:grid-cols-2">
          {[
            { titre: "Par coopérative", Icone: Building, items: topCoops.map(([id, v]) => ({ cle: String(id), nom: nomCoop(coopParId.get(id), id), v, actif: coop === String(id), clic: () => { setCoop(coop === String(id) ? "toutes" : String(id)); reset(); } })), max: maxCoop, n: stats.parCoop.size },
            { titre: "Par produit", Icone: Package, items: topProduits.map(([p, v]) => ({ cle: p, nom: p, v, actif: produit === p, clic: () => { setProduit(produit === p ? "tous" : p); reset(); } })), max: maxProd, n: stats.parProduitMontant.size },
          ].map((bloc) => (
            <div key={bloc.titre} className="rounded-2xl border border-slate-200/80 bg-white p-4">
              <p className="mb-2.5 flex items-center justify-between text-[13px] font-bold text-slate-800">
                <span className="flex items-center gap-1.5"><bloc.Icone size={15} className="text-emerald-700" />{bloc.titre}</span>
                <span className="text-[11.5px] font-medium text-slate-400">{bloc.n > 5 ? `5 premiers sur ${bloc.n}` : `${bloc.n} au total`} · cliquer pour filtrer</span>
              </p>
              <ul className="space-y-1.5">
                {bloc.items.map((it) => (
                  <li key={it.cle}>
                    <button type="button" onClick={it.clic} aria-pressed={it.actif} className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg px-2 py-1 text-left transition ${it.actif ? "bg-emerald-50 ring-1 ring-emerald-200" : "hover:bg-slate-50"}`}>
                      <span className="truncate text-[12.5px] font-medium text-slate-700">{it.nom} <span className="text-slate-400">· {it.v.n}</span></span>
                      <span className="text-[12.5px] font-bold text-slate-900">{montant(it.v.total)}</span>
                      <span className="col-span-2 mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-emerald-600" style={{ width: `${Math.max(3, (it.v.total / bloc.max) * 100)}%` }} /></span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {!fixe && <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrer par état">
        {["toutes", ...ORDRE_ETATS.filter((e) => stats.parEtat[e]).map(String)].map((e) => {
          const actif = etat === e;
          const E = e === "toutes" ? null : ETATS[Number(e)];
          return (
            <button key={e} type="button" role="tab" aria-selected={actif} onClick={() => { setEtat(e); reset(); }}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-medium ring-1 transition ${actif ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
              {E && <E.Icone size={14} />}{E ? E.court : "Toutes"}
              <span className={`rounded-md px-1.5 text-[11.5px] font-semibold ${actif ? "bg-white/20" : "bg-slate-100 text-slate-500"}`}>{E ? stats.parEtat[Number(e)] : stats.total}</span>
            </button>
          );
        })}
      </div>}

      <div className="flex flex-wrap items-center gap-2.5">
        <select aria-label="Coopérative" value={coop} onChange={(e) => { setCoop(e.target.value); reset(); }} className="max-w-[260px] rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[13px] font-medium text-slate-700 outline-none focus:border-emerald-500">
          <option value="toutes">Toutes les coopératives</option>
          {coopsPresentes.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
        </select>
        <select aria-label="Produit" value={produit} onChange={(e) => { setProduit(e.target.value); reset(); }} className="max-w-[240px] rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[13px] font-medium text-slate-700 outline-none focus:border-emerald-500">
          <option value="tous">Tous les produits</option>
          {stats.produits.map(([p, v]) => <option key={p} value={p}>{p} ({v.n})</option>)}
        </select>
        <label className="ml-auto flex items-center gap-2 text-[12.5px] text-slate-500">
          <ArrowDownWideNarrow size={15} />Trier par
          <select value={tri} onChange={(e) => setTri(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[13px] font-medium text-slate-700 outline-none focus:border-emerald-500">
            <option value="recentes">Plus récentes</option>
            <option value="montant">Montant le plus élevé</option>
          </select>
        </label>
      </div>

      {visibles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-14 text-center text-[13.5px] text-slate-500">Aucune commande ne correspond à ces critères.</div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          <div className="hidden grid-cols-[minmax(0,2.1fr)_minmax(0,1.5fr)_minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,1fr)_auto] gap-4 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-slate-400 xl:grid">
            <span>Produit</span><span>Client et paiement</span><span>Coopérative et livraison</span><span className="text-right">Montant</span><span>État</span><span className="w-[72px]" />
          </div>
          <ul className="divide-y divide-slate-100">
            {visibles.map((c) => {
              const co = coopParId.get(Number(c?.id_cooperative));
              const tx = parTransaction.get(c?.transaction) || [c];
              return (
                <li key={c.id} className="grid grid-cols-1 gap-3 px-4 py-3.5 transition hover:bg-emerald-50/30 sm:grid-cols-2 xl:grid-cols-[minmax(0,2.1fr)_minmax(0,1.5fr)_minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,1fr)_auto] xl:items-center xl:gap-4">
                  <div className="flex min-w-0 items-center gap-3 sm:col-span-2 xl:col-span-1">
                    <ImageProduit c={c} />
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-bold text-slate-900">{c?.__tbl_ecom_produit?.produit || "Produit"}</p>
                      <p className="text-[12px] text-slate-500"><strong className="font-semibold text-slate-700">{nombre(c?.qte)} {c?.__tbl_ecom_unitesmesure?.unity}</strong> × {montant(c?.prix_unit, c?.currency)}</p>
                      <p className="text-[11.5px] text-slate-400" title={dateHeure(c?.createdAt)}>n° {c.id} · {[0, 2, 3].includes(Number(c?.state)) && jours(c?.createdAt) >= 2 ? "" : ilYa(c?.createdAt)}
                        {[0, 2, 3].includes(Number(c?.state)) && jours(c?.createdAt) >= 2 && <span className=" rounded bg-amber-50 px-1 font-semibold text-amber-700 ring-1 ring-amber-200">en attente depuis {jours(c?.createdAt)} j</span>}
                      </p>
                    </div>
                  </div>
                  <div className="min-w-0 text-[12.5px]">
                    <p className="flex items-center gap-1 truncate font-medium text-slate-800"><UserRound size={13} className="shrink-0 text-slate-400" />{nomClient(c)}</p>
                    <p className="flex items-center gap-1 text-slate-500"><Phone size={12} className="shrink-0" />{c?.payament_phone || c?.__tbl_ecom_user?.phone || "—"}</p>
                    <p className="truncate font-mono text-[11px] text-slate-400" title={c?.transaction}>{c?.transaction}{tx.length > 1 ? ` · panier de ${tx.length}` : ""}</p>
                  </div>
                  <div className="min-w-0 text-[12.5px]">
                    <p className="flex items-center gap-1 truncate font-medium text-slate-800"><Building size={13} className="shrink-0 text-slate-400" />{nomCoop(co, c?.id_cooperative)}</p>
                    <p className="flex items-center gap-1 truncate text-slate-500"><Truck size={12} className="shrink-0" />{c?.__tbl_ecom_typelivraison?.type || "Livraison non précisée"}</p>
                  </div>
                  {/* Mobile : montant, état et fiche sur une ligne ; grand écran : 3 colonnes. */}
                  <div className="flex items-center gap-2 sm:col-span-2 xl:contents">
                  <div className="xl:text-right">
                    <p className="text-[14.5px] font-extrabold text-slate-900">{montant(c?.prix_total, c?.currency)}</p>
                  </div>
                  <div><BadgeEtat state={c?.state} /></div>
                  <div className="ml-auto flex justify-end xl:ml-0">
                    <Sheet>
                      <SheetTrigger className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12px] font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-white" aria-label="Voir la fiche de la commande">
                        <ListCollapse size={14} />Fiche
                      </SheetTrigger>
                      <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-xl">
                        <SheetHeader className="sr-only">
                          <SheetTitle>Commande n° {c.id}</SheetTitle>
                          <SheetDescription>Produit, client, paiement, livraison et coopérative.</SheetDescription>
                        </SheetHeader>
                        <FicheCommande c={c} coop={co} memeTransaction={tx} />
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
        <span className="text-[12.5px] text-slate-500">
          {filtres.length} commande(s){filtres.length > parPage ? ` · ${(pageCourante - 1) * parPage + 1}–${Math.min(pageCourante * parPage, filtres.length)} affichées` : ""} · {montant(totalFiltre)} {fixe ? fixe.pied : "encaissés"}
        </span>
        {filtres.length > parPage && <Pagination current={pageCourante} pageSize={parPage} total={filtres.length} onChange={setPage} showSizeChanger={false} size="small" />}
      </div>
    </div>
  );
}
