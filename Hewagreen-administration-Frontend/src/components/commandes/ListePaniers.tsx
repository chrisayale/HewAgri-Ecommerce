"use client";

import React, { useMemo, useState } from "react";
import { Pagination } from "antd";
import {
  ArrowDownWideNarrow, Building, CalendarDays, ChevronDown, CreditCard, Layers, ListCollapse, Phone, Receipt, ShoppingBasket,
  Truck, UserRound, Wallet,
} from "lucide-react";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet";
import {
  BadgeEtat, ETATS, ImageProduit, Ligne, Section, dateHeure, encaissee, ilYa, jours, montant, nombre, nomClient, nomCoop,
} from "./ListeCommandes";

/**
 * Commandes regroupées par référence de paiement (un panier = une
 * transaction). Données : GET /commandes/list.
 */
interface Panier {
  ref: string;
  lignes: any[];
  total: number;
  date: string;
  etats: number[];          // états distincts des lignes
  coops: number[];          // coopératives distinctes
  client: any;
  telephone: string;
  livraison: string | null;
}

const etatPanier = (p: Panier) => (p.etats.length === 1 ? p.etats[0] : null);

function grouper(rows: any[]): Panier[] {
  const m = new Map<string, any[]>();
  rows.forEach((c) => { const k = c?.transaction || `sans-ref-${c?.id}`; m.set(k, [...(m.get(k) || []), c]); });
  return Array.from(m.entries()).map(([ref, lignes]) => {
    const tri = lignes.slice().sort((a, b) => new Date(a?.createdAt).getTime() - new Date(b?.createdAt).getTime());
    return {
      ref, lignes: tri,
      total: tri.reduce((s, c) => s + Number(c?.prix_total || 0), 0),
      date: tri[0]?.createdAt,
      etats: Array.from(new Set(tri.map((c) => Number(c?.state)))),
      coops: Array.from(new Set(tri.map((c) => Number(c?.id_cooperative)).filter(Boolean))),
      client: tri.find((c) => c?.__tbl_ecom_user)?.__tbl_ecom_user || null,
      telephone: tri.find((c) => c?.payament_phone)?.payament_phone || "",
      livraison: tri.find((c) => c?.__tbl_ecom_typelivraison)?.__tbl_ecom_typelivraison?.type || null,
    };
  });
}

const PileProduits = ({ p }: { p: Panier }) => (
  <div className="flex shrink-0 items-center">
    {p.lignes.slice(0, 3).map((c, k) => (
      <div key={c.id} className="rounded-xl ring-2 ring-white" style={{ marginLeft: k ? -14 : 0, zIndex: 3 - k }}><ImageProduit c={c} taille={40} /></div>
    ))}
    {p.lignes.length > 3 && <div className="-ml-3.5 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-[12px] font-bold text-slate-600 ring-2 ring-white">+{p.lignes.length - 3}</div>}
  </div>
);

const BadgePanier = ({ p }: { p: Panier }) => {
  const e = etatPanier(p);
  if (e !== null) return <BadgeEtat state={e} />;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {p.etats.map((s) => { const n = p.lignes.filter((c) => Number(c?.state) === s).length; return <span key={s} className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ${ETATS[s]?.classe || ""}`}>{n} {(n === 1 ? ETATS[s]?.libelle : ETATS[s]?.court)?.toLowerCase() || "?"}</span>; })}
    </span>
  );
};

function FichePanier({ p, coopParId }: { p: Panier; coopParId: Map<number, any> }) {
  const encaisse = p.lignes.filter(encaissee).reduce((s, c) => s + Number(c?.prix_total || 0), 0);
  const e = etatPanier(p);
  return (
    <div className="flex min-h-full flex-col bg-slate-50">
      <div className="bg-gradient-to-br from-emerald-700 to-emerald-900 px-6 pb-16 pt-7">
        <p className="text-[12px] font-medium uppercase tracking-wider text-emerald-200">Panier · {p.lignes.length} produit(s)</p>
        <p className="mt-1 break-all font-mono text-[18px] font-bold text-white">{p.ref}</p>
      </div>
      <div className="-mt-12 px-6">
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[12px] text-slate-500">Montant du panier</p>
              <p className="text-[26px] font-extrabold text-slate-900">{montant(p.total)}</p>
              <p className="text-[12.5px] text-slate-500">{encaisse ? `${montant(encaisse)} encaissés` : "rien d'encaissé"}</p>
            </div>
            <div className="text-right"><BadgePanier p={p} /><p className="mt-1.5 text-[12px] text-slate-500">{dateHeure(p.date)}</p></div>
          </div>
        </div>
      </div>
      <div className="space-y-4 px-6 py-5">
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <h3 className="mb-2 flex items-center gap-2 text-[14px] font-bold text-slate-900"><Receipt size={16} className="text-emerald-700" />Contenu du panier</h3>
          <ul className="divide-y divide-slate-100">
            {p.lignes.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2.5">
                <ImageProduit c={c} taille={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold text-slate-900">{c?.__tbl_ecom_produit?.produit}</p>
                  <p className="text-[12px] text-slate-500">{nombre(c?.qte)} {c?.__tbl_ecom_unitesmesure?.unity} × {montant(c?.prix_unit, c?.currency)} · {nomCoop(coopParId.get(Number(c?.id_cooperative)), c?.id_cooperative)}</p>
                </div>
                <div className="text-right">
                  <p className="text-[13.5px] font-bold text-slate-900">{montant(c?.prix_total, c?.currency)}</p>
                  {e === null && <div className="mt-0.5"><BadgeEtat state={c?.state} /></div>}
                </div>
              </li>
            ))}
            <li className="flex justify-between pt-2.5 text-[14px] font-extrabold text-slate-900"><span>Total</span><span>{montant(p.total)}</span></li>
          </ul>
        </section>
        <Section titre="Client" Icone={UserRound}>
          <Ligne label="Nom" valeur={p.client ? nomClient({ __tbl_ecom_user: p.client }) : "Client inconnu (aucun compte rattaché)"} />
          <Ligne label="Téléphone du compte" valeur={p.client?.phone && <a className="text-emerald-700 hover:underline" href={`tel:${p.client.phone}`}>{p.client.phone}</a>} />
        </Section>
        <Section titre="Paiement" Icone={CreditCard}>
          <Ligne label="Numéro mobile money" valeur={p.telephone} />
          <Ligne label="Référence" valeur={<span className="font-mono text-[12px]">{p.ref}</span>} />
          <Ligne label="Encaissé" valeur={`${montant(encaisse)} sur ${montant(p.total)}`} />
        </Section>
        <Section titre="Livraison et coopératives" Icone={Truck}>
          <Ligne label="Mode de livraison" valeur={p.livraison} />
          <Ligne label={p.coops.length > 1 ? "Coopératives" : "Coopérative"} valeur={p.coops.map((id) => nomCoop(coopParId.get(id), id)).join(", ")} />
        </Section>
        <Section titre="Historique" Icone={CalendarDays}>
          <Ligne label="Passé le" valeur={dateHeure(p.date)} />
          <Ligne label="Ancienneté" valeur={ilYa(p.date)} />
        </Section>
      </div>
    </div>
  );
}

interface Props { lignes: any[]; cooperatives: any[]; recherche: string }

export default function ListePaniers({ lignes, cooperatives, recherche }: Props) {
  const [etat, setEtat] = useState("tous");
  const [coop, setCoop] = useState("toutes");
  const [tri, setTri] = useState("recents");
  const [ouverts, setOuverts] = useState<Record<string, boolean>>({});
  const [page, setPage] = useState(1);
  const parPage = 15;

  const coopParId = useMemo(() => new Map((cooperatives || []).map((x: any) => [Number(x.id), x])), [cooperatives]);
  const paniers = useMemo(() => grouper(lignes), [lignes]);

  const stats = useMemo(() => {
    const parEtat: Record<string, number> = {};
    let encaisse = 0, multi = 0, sansClient = 0;
    const clients = new Set<number>();
    paniers.forEach((p) => {
      const e = etatPanier(p); const k = e === null ? "mixte" : String(e);
      parEtat[k] = (parEtat[k] || 0) + 1;
      encaisse += p.lignes.filter(encaissee).reduce((s, c) => s + Number(c?.prix_total || 0), 0);
      if (p.lignes.length > 1) multi += 1;
      if (p.client?.id) clients.add(p.client.id); else sansClient += 1;
    });
    const total = paniers.reduce((s, p) => s + p.total, 0);
    return { parEtat, encaisse, multi, sansClient, clients: clients.size, total, n: paniers.length };
  }, [paniers]);

  const coopsPresentes = useMemo(() => Array.from(new Set(paniers.flatMap((p) => p.coops)))
    .map((id) => ({ id, nom: nomCoop(coopParId.get(id), id) })).sort((a, b) => a.nom.localeCompare(b.nom, "fr")), [paniers, coopParId]);

  const q = recherche.trim().toLowerCase();
  const filtres = useMemo(() => {
    const a = paniers.filter((p) => {
      const e = etatPanier(p);
      if (etat === "mixte" ? e !== null : etat !== "tous" && e !== Number(etat)) return false;
      if (coop !== "toutes" && !p.coops.includes(Number(coop))) return false;
      if (!q) return true;
      return [p.ref, p.telephone, p.client?.nom, p.client?.postnom, p.client?.phone, ...p.lignes.map((c) => c?.__tbl_ecom_produit?.produit), ...p.coops.map((id) => coopParId.get(id)?.cooperative)]
        .some((v) => v && String(v).toLowerCase().includes(q));
    });
    if (tri === "montant") a.sort((x, y) => y.total - x.total);
    else if (tri === "produits") a.sort((x, y) => y.lignes.length - x.lignes.length || y.total - x.total);
    else a.sort((x, y) => new Date(y.date).getTime() - new Date(x.date).getTime());
    return a;
  }, [paniers, etat, coop, tri, q, coopParId]);

  // Correspondance exacte d'une référence : on l'ouvre directement.
  const exact = q ? filtres.find((p) => p.ref.toLowerCase() === q) : undefined;
  const pageCourante = Math.min(page, Math.max(1, Math.ceil(filtres.length / parPage)));
  const visibles = filtres.slice((pageCourante - 1) * parPage, pageCourante * parPage);
  const reset = () => setPage(1);
  const onglets: [string, string, any][] = [["tous", "Tous", null], ...[3, 2, 4, 0, 1].filter((e) => stats.parEtat[e]).map((e) => [String(e), ETATS[e].court, ETATS[e].Icone] as [string, string, any])];
  if (stats.parEtat.mixte) onglets.push(["mixte", "États mixtes", Layers]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Receipt, l: "Paniers (références)", v: nombre(stats.n), aide: `${nombre(lignes.length)} ligne(s) de commande` },
          { Icone: Wallet, l: "Encaissé", v: montant(stats.encaisse), aide: `sur ${montant(stats.total)} commandés` },
          { Icone: ShoppingBasket, l: "Panier moyen", v: montant(stats.n ? stats.total / stats.n : 0), aide: `${nombre(stats.multi)} panier(s) de plusieurs produits` },
          { Icone: UserRound, l: "Clients", v: nombre(stats.clients), aide: stats.sansClient ? `${nombre(stats.sansClient)} panier(s) sans compte client` : "tous rattachés à un compte" },
        ].map(({ Icone, l, v, aide }) => (
          <div key={l} className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone size={14} className="text-emerald-700" />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]">{v}</p>
            <p className="truncate text-[11.5px] text-slate-500">{aide}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrer par état du panier">
        {onglets.map(([v, l, Ic]) => {
          const actif = etat === v;
          return (
            <button key={v} type="button" role="tab" aria-selected={actif} onClick={() => { setEtat(v); reset(); }}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-medium ring-1 transition ${actif ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
              {Ic && <Ic size={14} />}{l}
              <span className={`rounded-md px-1.5 text-[11.5px] font-semibold ${actif ? "bg-white/20" : "bg-slate-100 text-slate-500"}`}>{v === "tous" ? stats.n : stats.parEtat[v]}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <select aria-label="Coopérative" value={coop} onChange={(e) => { setCoop(e.target.value); reset(); }} className="max-w-[260px] rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[13px] font-medium text-slate-700 outline-none focus:border-emerald-500">
          <option value="toutes">Toutes les coopératives</option>
          {coopsPresentes.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
        </select>
        {q && <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-[12.5px] font-medium text-amber-800 ring-1 ring-amber-200">{exact ? "Référence trouvée" : `${filtres.length} résultat(s) pour « ${recherche.trim()} »`}</span>}
        <label className="ml-auto flex items-center gap-2 text-[12.5px] text-slate-500">
          <ArrowDownWideNarrow size={15} />Trier par
          <select value={tri} onChange={(e) => setTri(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[13px] font-medium text-slate-700 outline-none focus:border-emerald-500">
            <option value="recents">Plus récents</option>
            <option value="montant">Montant le plus élevé</option>
            <option value="produits">Nombre de produits</option>
          </select>
        </label>
      </div>

      {visibles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-14 text-center text-[13.5px] text-slate-500">{q ? `Aucune référence ne correspond à « ${recherche.trim()} ».` : "Aucun panier ne correspond à ces critères."}</div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          <div className="hidden grid-cols-[minmax(0,2.3fr)_minmax(0,1.5fr)_minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_auto] gap-4 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-slate-400 xl:grid">
            <span>Référence et contenu</span><span>Client et paiement</span><span>Coopérative et livraison</span><span className="text-right">Montant</span><span>État</span><span className="w-[118px]" />
          </div>
          <ul className="divide-y divide-slate-100">
            {visibles.map((p) => {
              const ouvert = ouverts[p.ref] ?? (exact?.ref === p.ref);
              const attente = p.etats.some((s) => [0, 2, 3].includes(s)) && jours(p.date) >= 2;
              return (
                <li key={p.ref} className={exact?.ref === p.ref ? "bg-amber-50/40" : ""}>
                  <div className="grid grid-cols-1 gap-3 px-4 py-3.5 transition hover:bg-emerald-50/30 sm:grid-cols-2 xl:grid-cols-[minmax(0,2.3fr)_minmax(0,1.5fr)_minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_auto] xl:items-center xl:gap-4">
                    <div className="flex min-w-0 items-center gap-3 sm:col-span-2 xl:col-span-1">
                      <PileProduits p={p} />
                      <div className="min-w-0">
                        <p className="truncate font-mono text-[13.5px] font-bold text-slate-900" title={p.ref}>{p.ref}</p>
                        <p className="truncate text-[12px] text-slate-500">{p.lignes.length > 1 ? `${p.lignes.length} produits · ` : ""}{p.lignes.map((c) => c?.__tbl_ecom_produit?.produit).filter(Boolean).join(", ")}</p>
                        <p className="text-[11.5px] text-slate-400" title={dateHeure(p.date)}>{attente ? <span className="rounded bg-amber-50 px-1 font-semibold text-amber-700 ring-1 ring-amber-200">en attente depuis {jours(p.date)} j</span> : ilYa(p.date)}</p>
                      </div>
                    </div>
                    <div className="min-w-0 text-[12.5px]">
                      <p className={`flex items-center gap-1 truncate font-medium ${p.client ? "text-slate-800" : "italic text-slate-400"}`}><UserRound size={13} className="shrink-0 text-slate-400" />{p.client ? nomClient({ __tbl_ecom_user: p.client }) : "Client inconnu"}</p>
                      <p className="flex items-center gap-1 text-slate-500"><Phone size={12} className="shrink-0" />{p.telephone || p.client?.phone || "—"}</p>
                    </div>
                    <div className="min-w-0 text-[12.5px]">
                      <p className="flex items-center gap-1 truncate font-medium text-slate-800"><Building size={13} className="shrink-0 text-slate-400" />{p.coops.length > 1 ? `${p.coops.length} coopératives` : nomCoop(coopParId.get(p.coops[0]), p.coops[0])}</p>
                      <p className="flex items-center gap-1 truncate text-slate-500"><Truck size={12} className="shrink-0" />{p.livraison || "Livraison non précisée"}</p>
                    </div>
                    <div className="flex items-center gap-2 sm:col-span-2 xl:contents">
                      <div className="xl:text-right"><p className="text-[14.5px] font-extrabold text-slate-900">{montant(p.total)}</p></div>
                      <div><BadgePanier p={p} /></div>
                      <div className="ml-auto flex items-center justify-end gap-1.5 xl:ml-0">
                        <button type="button" onClick={() => setOuverts((o) => ({ ...o, [p.ref]: !ouvert }))} aria-expanded={ouvert} aria-label={ouvert ? "Replier le panier" : "Déplier le panier"}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 ring-1 ring-slate-200 hover:bg-white"><ChevronDown size={15} className={`transition ${ouvert ? "rotate-180" : ""}`} /></button>
                        <Sheet>
                          <SheetTrigger className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12px] font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-white" aria-label="Voir la fiche du panier">
                            <ListCollapse size={14} />Fiche
                          </SheetTrigger>
                          <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-xl">
                            <SheetHeader className="sr-only">
                              <SheetTitle>Panier {p.ref}</SheetTitle>
                              <SheetDescription>Contenu, client, paiement, livraison et coopératives.</SheetDescription>
                            </SheetHeader>
                            <FichePanier p={p} coopParId={coopParId} />
                          </SheetContent>
                        </Sheet>
                      </div>
                    </div>
                  </div>
                  {ouvert && (
                    <ul className="mx-4 mb-3.5 divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/60">
                      {p.lignes.map((c) => (
                        <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-[12.5px]">
                          <ImageProduit c={c} taille={32} />
                          <span className="min-w-[140px] flex-1 font-semibold text-slate-800">{c?.__tbl_ecom_produit?.produit} <span className="font-normal text-slate-400">· n° {c.id}</span></span>
                          <span className="text-slate-600">{nombre(c?.qte)} {c?.__tbl_ecom_unitesmesure?.unity} × {montant(c?.prix_unit, c?.currency)}</span>
                          <span className="text-slate-500">{nomCoop(coopParId.get(Number(c?.id_cooperative)), c?.id_cooperative)}</span>
                          <span className="w-[110px] text-right font-bold text-slate-900">{montant(c?.prix_total, c?.currency)}</span>
                          <BadgeEtat state={c?.state} />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="text-[12.5px] text-slate-500">{filtres.length} panier(s){filtres.length > parPage ? ` · ${(pageCourante - 1) * parPage + 1}–${Math.min(pageCourante * parPage, filtres.length)} affichés` : ""} · {montant(filtres.reduce((s, p) => s + p.total, 0))} au total</span>
        {filtres.length > parPage && <Pagination current={pageCourante} pageSize={parPage} total={filtres.length} onChange={setPage} showSizeChanger={false} size="small" />}
      </div>
    </div>
  );
}
