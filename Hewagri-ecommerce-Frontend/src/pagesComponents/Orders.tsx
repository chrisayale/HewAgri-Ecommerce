"use client";

import { CustomImage } from "@/components/shared";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { AchatResume, chargerMesAchats, COULEURS_STATUT, dateLongue, montant } from "@/lib/commandes";
import { retryOrder } from "@/lib/redux/slices/orderSlice";
import { resolveImageUrl } from "@/utils";
import { quantiteTexte } from "@/components/Produit/Emballage";
import {
  ArrowPathIcon,
  BanknotesIcon,
  ChevronRightIcon,
  ClockIcon,
  DocumentTextIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  ShoppingBagIcon,
  TruckIcon,
} from "@heroicons/react/24/solid";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";

const FILTRES = [
  { id: "tout", label: "Toutes" },
  { id: "en_attente_paiement", label: "À payer" },
  { id: "en_cours", label: "En cours" },
  { id: "livree", label: "Livrées" },
  { id: "annulee", label: "Annulées" },
] as const;

type Filtre = (typeof FILTRES)[number]["id"];

const correspond = (a: AchatResume, f: Filtre) =>
  f === "tout" ? true : f === "en_cours" ? ["payee", "en_livraison"].includes(a.statut.code) : a.statut.code === f;

const Orders = () => {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { isAuthenticated } = useAppSelector((state) => state.auth);
  const { currency } = useAppSelector((state) => state.currency);
  const [achats, setAchats] = useState<AchatResume[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<Filtre>("tout");
  const [recherche, setRecherche] = useState("");
  const [relance, setRelance] = useState<Record<string, string>>({});
  const [refInvite, setRefInvite] = useState("");

  const charger = () => {
    setErreur(null);
    chargerMesAchats().then(setAchats).catch(() => { setAchats([]); setErreur("Impossible de charger vos achats."); });
  };

  useEffect(() => {
    if (isAuthenticated) charger();
    else setAchats([]);
  }, [isAuthenticated]);

  const stats = useMemo(() => {
    const liste = achats ?? [];
    const parDevise = liste.filter((a) => a.statut.code !== "annulee" && a.statut.code !== "en_attente_paiement").reduce<Record<string, number>>((acc, a) => {
      acc[a.devise] = (acc[a.devise] || 0) + a.total;
      return acc;
    }, {});
    return {
      total: liste.length,
      aPayer: liste.filter((a) => a.statut.code === "en_attente_paiement").length,
      enCours: liste.filter((a) => ["payee", "en_livraison"].includes(a.statut.code)).length,
      livrees: liste.filter((a) => a.statut.code === "livree").length,
      depense: Object.entries(parDevise).map(([dv, v]) => montant(v, dv)).join(" + ") || montant(0, String(currency || "CDF").toUpperCase()),
    };
  }, [achats, currency]);

  const visibles = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return (achats ?? []).filter((a) => correspond(a, filtre)).filter((a) =>
      !q || a.transaction.toLowerCase().includes(q) || a.articles.some((x) => x.produit.toLowerCase().includes(q) || x.cooperative.toLowerCase().includes(q)) || (a.livraison?.ville ?? "").toLowerCase().includes(q)
    );
  }, [achats, filtre, recherche]);

  const repayer = async (t: string) => {
    setRelance((r) => ({ ...r, [t]: "envoi" }));
    try {
      await dispatch(retryOrder({ id_transaction: t })).unwrap();
      setRelance((r) => ({ ...r, [t]: "Demande renvoyée : validez sur votre téléphone." }));
    } catch (e: any) {
      setRelance((r) => ({ ...r, [t]: typeof e === "string" ? e : "Échec de la relance." }));
    }
  };

  if (!isAuthenticated) {
    return (
      <section className="section-container p-5 md:px-10 lg:px-20 py-16">
        <div className="mx-auto max-w-md space-y-5 rounded-2xl bg-white p-8 text-center ring-1 ring-black/5">
          <ShoppingBagIcon className="mx-auto h-12 w-12 text-primary-green" />
          <h1 className="text-[20px] font-bold">Mes achats</h1>
          <p className="text-[13px] text-black/60">Connectez-vous pour retrouver toutes vos commandes, factures et bons de livraison.</p>
          <Link href="/login" className="block rounded-xl bg-primary-green py-3 text-[14px] font-semibold text-white hover:bg-secondary-green">Se connecter</Link>
          <div className="border-t border-gray-100 pt-5 space-y-2">
            <p className="text-[12px] text-black/55">Commande passée sans compte ? Entrez sa référence :</p>
            <form onSubmit={(e) => { e.preventDefault(); if (refInvite.trim()) router.push(`/orders/${encodeURIComponent(refInvite.trim())}`); }} className="flex gap-2">
              <input value={refInvite} onChange={(e) => setRefInvite(e.target.value)} placeholder="Référence de commande" className="flex-1 rounded-lg border-0 px-3 py-2 text-[13px] ring-1 ring-gray-300 outline-none focus:ring-2 focus:ring-primary-green" />
              <button className="rounded-lg bg-dark px-4 text-[13px] font-semibold text-white">Suivre</button>
            </form>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="w-full bg-gray-50/60">
      <div className="section-container space-y-6 p-5 md:px-10 lg:px-20 py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[24px] font-bold">Mes achats</h1>
            <p className="text-[13px] text-black/55">Suivez vos commandes et téléchargez factures et bons de livraison.</p>
          </div>
          <button onClick={charger} className="inline-flex items-center gap-1.5 text-[13px] text-black/60 hover:text-primary-green">
            <ArrowPathIcon className="h-4 w-4" /> Actualiser
          </button>
        </div>

        {/* Statistiques */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { label: "Commandes", valeur: stats.total, Icone: ShoppingBagIcon, couleur: "text-primary-green bg-primary-green/10" },
            { label: "À payer", valeur: stats.aPayer, Icone: ClockIcon, couleur: "text-amber-700 bg-amber-50" },
            { label: "En cours", valeur: stats.enCours, Icone: TruckIcon, couleur: "text-indigo-700 bg-indigo-50" },
            { label: "Total payé", valeur: stats.depense, Icone: BanknotesIcon, couleur: "text-green-700 bg-green-50" },
          ].map(({ label, valeur, Icone, couleur }) => (
            <div key={label} className="flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-black/5">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${couleur}`}><Icone className="h-5 w-5" /></span>
              <div className="min-w-0">
                <div className="text-[11px] text-black/50">{label}</div>
                <div className="truncate text-[16px] font-bold notranslate">{achats === null ? "…" : valeur}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Filtres */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1 overflow-x-auto rounded-xl bg-white p-1 ring-1 ring-black/5">
            {FILTRES.map((f) => {
              const n = (achats ?? []).filter((a) => correspond(a, f.id)).length;
              return (
                <button key={f.id} onClick={() => setFiltre(f.id)} className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[12px] font-semibold transition ${filtre === f.id ? "bg-primary-green text-white" : "text-black/60 hover:bg-gray-50"}`}>
                  {f.label} <span className={filtre === f.id ? "text-white/75" : "text-black/35"}>{n}</span>
                </button>
              );
            })}
          </div>
          <div className="relative w-full sm:w-72">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-black/35" />
            <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Produit, coopérative, ville, référence…" className="w-full rounded-xl border-0 bg-white py-2.5 pl-9 pr-3 text-[13px] ring-1 ring-black/10 outline-none focus:ring-2 focus:ring-primary-green" />
          </div>
        </div>

        {erreur && <p className="rounded-lg bg-red-50 p-3 text-[13px] text-red-700">{erreur} <button onClick={charger} className="underline">Réessayer</button></p>}

        {/* Liste */}
        {achats === null ? (
          <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-36 animate-pulse rounded-2xl bg-white" />)}</div>
        ) : visibles.length === 0 ? (
          <div className="rounded-2xl bg-white p-10 text-center ring-1 ring-black/5 space-y-3">
            <ShoppingBagIcon className="mx-auto h-10 w-10 text-black/20" />
            <p className="text-[14px] text-black/60">{achats.length === 0 ? "Vous n'avez pas encore passé de commande." : "Aucune commande ne correspond à ce filtre."}</p>
            {achats.length === 0 && <Link href="/shop" className="inline-block rounded-xl bg-primary-green px-5 py-2.5 text-[13px] font-semibold text-white">Découvrir le marché</Link>}
          </div>
        ) : (
          <div className="space-y-3">
            {visibles.map((a) => (
              <article key={a.transaction} className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/5 transition hover:shadow-md">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 bg-gray-50/70 px-5 py-3 text-[12px]">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-black/55">
                    <span>Réf. <strong className="font-mono text-black/80">{a.transaction}</strong></span>
                    <span>{dateLongue(a.date)}</span>
                    {a.livraison?.ville && <span className="inline-flex items-center gap-1"><MapPinIcon className="h-3.5 w-3.5" />{a.livraison.ville} · {a.livraison.modalite_libelle}</span>}
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${COULEURS_STATUT[a.statut.code]}`}>{a.statut.libelle}</span>
                </div>
                <div className="flex flex-wrap items-center gap-5 px-5 py-4">
                  <div className="flex -space-x-3">
                    {a.articles.slice(0, 4).map((x, i) => (
                      <div key={i} className="h-14 w-14 overflow-hidden rounded-xl bg-gray-100 ring-2 ring-white">
                        {x.image && <CustomImage src={resolveImageUrl(x.image)} alt={x.produit} className="h-full w-full object-cover" width={120} height={120} />}
                      </div>
                    ))}
                    {a.articles.length > 4 && <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-gray-100 text-[12px] font-semibold ring-2 ring-white">+{a.articles.length - 4}</div>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-semibold">{a.articles.map((x) => x.produit).join(", ")}</div>
                    <div className="truncate text-[12px] text-black/50">
                      {a.articles.map((x) => quantiteTexte(x.qte, x.unite)).join(" · ")} — {Array.from(new Set(a.articles.map((x) => x.cooperative))).join(", ")}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-black/45">dont transport {montant(a.frais_livraison, a.devise)}</div>
                    <div className="text-[18px] font-bold notranslate">{montant(a.total, a.devise)}</div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 px-5 py-3">
                  <Link href={`/orders/${a.transaction}/facture`} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium text-black/70 hover:bg-gray-100">
                    <DocumentTextIcon className="h-4 w-4 text-primary-green" /> Facture
                  </Link>
                  <Link href={`/orders/${a.transaction}/bon-livraison`} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium text-black/70 hover:bg-gray-100">
                    <TruckIcon className="h-4 w-4 text-primary-green" /> Bon de livraison
                  </Link>
                  {a.statut.code === "en_attente_paiement" && (
                    <button onClick={() => repayer(a.transaction)} disabled={relance[a.transaction] === "envoi"} className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-amber-600 disabled:opacity-50">
                      <ArrowPathIcon className={`h-4 w-4 ${relance[a.transaction] === "envoi" ? "animate-spin" : ""}`} /> Payer
                    </button>
                  )}
                  {relance[a.transaction] && relance[a.transaction] !== "envoi" && <span className="text-[11px] text-black/55">{relance[a.transaction]}</span>}
                  <Link href={`/orders/${a.transaction}`} className="ml-auto inline-flex items-center gap-1 rounded-lg bg-primary-green px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-secondary-green">
                    Détails <ChevronRightIcon className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default Orders;
