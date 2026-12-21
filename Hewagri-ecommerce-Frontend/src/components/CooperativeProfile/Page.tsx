"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import axios from "axios";
import { useRouter } from "next/navigation";
import {
  BanknotesIcon, BuildingLibraryIcon, BuildingStorefrontIcon, CalendarDaysIcon, CheckBadgeIcon,
  CubeIcon, DevicePhoneMobileIcon, MapPinIcon, ShieldCheckIcon, SparklesIcon, Squares2X2Icon,
  TruckIcon, UserGroupIcon, ClipboardDocumentListIcon, InformationCircleIcon,
} from "@heroicons/react/24/outline";
import { StarIcon } from "@heroicons/react/24/solid";
import { baseUrl } from "@/constants";
import { resolveImageUrl } from "@/utils";
import { useAppDispatch } from "@/lib/hook";
import { setCooperativeIds } from "@/lib/redux/slices/filterSlice";
import { Initiales, versApercu } from "../Home/ApercuCooperative";

/**
 * Profil public d'une coopérative. Deux sources :
 *  - le profil (GET /api/cooperatives/cooperative/:id) : identité, membres,
 *    exploitation (hectares, cultures), digitalisation, formalisation ;
 *  - la vitrine (GET .../:id/vitrine) : production enregistrée sur HewAgri,
 *    ventes livrées, compte bancaire (oui / non) et réputation calculée sur
 *    des faits (commandes, contrôles qualité, crédits, formalisation).
 * Aucun calcul métier ici : tout vient du serveur.
 */

interface Vitrine {
  production: { apports: number; total_kg: number | null; depuis: string | null; produits: { produit: string; unite: string | null; quantite: number; apports: number }[] };
  ventes: { commandes_livrees: number; clients_servis: number; quantite_vendue: number };
  produits_en_ligne: number;
  membres_enregistres: number;
  finances: { compte_bancaire: boolean; mobile_money_pro: boolean };
  reputation: { note: number | null; nouvelle: boolean; faits: number; mention: string; criteres: { code: string; libelle: string; poids: number; score: number | null; detail: string }[] };
}

const nombre = (n: number, dec = 0) => Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: dec });
const quantite = (q: number, unite: string | null) => {
  if (unite && /^kg|kilo/i.test(unite) && q >= 1000) return `${nombre(q / 1000, 1)} t`;
  return `${nombre(q, 1)} ${unite || ""}`.trim();
};
const moisAnnee = (d: Date) => d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
const anciennete = (d: Date) => {
  const ans = Math.floor((Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000));
  return ans >= 1 ? `${ans} an${ans > 1 ? "s" : ""}` : "Moins d'un an";
};
const couleurScore = (s: number) => (s >= 70 ? "bg-emerald-500" : s >= 40 ? "bg-amber-500" : "bg-rose-500");

const Jauge = ({ score, fine = false }: { score: number; fine?: boolean }) => (
  <div className={`w-full ${fine ? "h-1.5" : "h-2.5"} overflow-hidden rounded-full bg-slate-100`}>
    <div className={`h-full rounded-full ${couleurScore(score)} transition-all duration-700`} style={{ width: `${Math.min(Math.max(score || 0, 0), 100)}%` }} />
  </div>
);

const Etoiles = ({ note }: { note: number }) => (
  <div className="flex items-center gap-0.5" aria-label={`${note} sur 5`}>
    {[1, 2, 3, 4, 5].map((i) => {
      const part = Math.max(0, Math.min(1, note - (i - 1)));
      return (
        <span key={i} className="relative h-5 w-5">
          <StarIcon className="absolute inset-0 h-5 w-5 text-slate-200" />
          <span className="absolute inset-0 overflow-hidden" style={{ width: `${part * 100}%` }}>
            <StarIcon className="h-5 w-5 text-amber-400" />
          </span>
        </span>
      );
    })}
  </div>
);

const Carte = ({ titre, Icone, children, className = "" }: { titre: string; Icone: any; children: React.ReactNode; className?: string }) => (
  <section className={`rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm ${className}`}>
    <h2 className="mb-4 flex items-center gap-2 text-[15px] font-bold text-slate-900">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-primary-green"><Icone className="h-[18px] w-[18px]" /></span>
      {titre}
    </h2>
    {children}
  </section>
);

const Chiffre = ({ Icone, label, valeur, aide }: { Icone: any; label: string; valeur: string; aide?: string }) => (
  <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
    <div className="flex items-center gap-2 text-[12.5px] font-medium text-slate-500"><Icone className="h-4 w-4 text-primary-green" />{label}</div>
    <p className="mt-1.5 text-xl font-extrabold tracking-tight text-slate-900 notranslate">{valeur}</p>
    {aide && <p className="mt-0.5 text-[11.5px] text-slate-400">{aide}</p>}
  </div>
);

const Pastille = ({ ok, children }: { ok?: boolean; children: React.ReactNode }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold ring-1 ${ok ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-slate-50 text-slate-600 ring-slate-200"}`}>{children}</span>
);

export const Page = ({ data }: { data: any }) => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const a = useMemo(() => versApercu(data || {}), [data]);
  const [v, setV] = useState<Vitrine | null>(null);
  const [vitrineEchec, setVitrineEchec] = useState(false);

  useEffect(() => {
    if (!data?.id) return;
    let actif = true;
    setV(null); setVitrineEchec(false);
    axios.get(`${baseUrl}/api/cooperatives/cooperative/${data.id}/vitrine`)
      .then(({ data: r }) => actif && setV(r.data))
      .catch(() => actif && setVitrineEchec(true));
    return () => { actif = false; };
  }, [data?.id]);

  const { description, composition_genre, statistiques_telephone, digitalisation, formalisation, membres_digitalises, nombre_membres_declares } = data || {};
  const voirProduits = () => { dispatch(setCooperativeIds([a.id])); router.push("/"); };
  const r = v?.reputation;
  const maxProd = Math.max(1, ...(v?.production.produits || []).map((p) => p.apports));
  const chargement = !v && !vitrineEchec;

  return (
    <div className="w-full section-container space-y-6 p-5 md:p-10 lg:px-20">
      {/* En-tête */}
      <header className="overflow-hidden rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-50 via-white to-white shadow-sm">
        <div className="flex flex-col gap-6 p-6 md:p-8 lg:flex-row lg:items-start">
          <div className="flex min-w-0 flex-1 gap-5">
            {a.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={resolveImageUrl(a.logo)} alt={a.nom} className="h-16 w-16 md:h-20 md:w-20 shrink-0 rounded-2xl bg-white object-cover ring-1 ring-black/5" />
            ) : <Initiales nom={a.nom} taille="h-16 w-16 md:h-20 md:w-20 !text-xl md:!text-2xl !rounded-2xl" />}
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-slate-900 md:text-3xl notranslate">
                {a.nom}{a.sigle ? <span className="text-slate-400"> ({a.sigle})</span> : null}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px] text-slate-600">
                {a.lieu && <span className="flex items-center gap-1"><MapPinIcon className="h-4 w-4 text-primary-green" />{a.lieu}</span>}
                {a.depuis && (
                  <span className="flex items-center gap-1"><CalendarDaysIcon className="h-4 w-4 text-primary-green" />
                    {a.date_creation_connue ? `Créée en ${a.depuis.getFullYear()} · ${anciennete(a.depuis)}` : `Sur HewAgri depuis ${moisAnnee(a.depuis)}`}
                  </span>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Pastille ok={a.formelle}>{a.formelle ? <CheckBadgeIcon className="h-4 w-4" /> : null}{a.formelle ? "Formelle" : "Informelle"}{a.forme_juridique ? ` · ${a.forme_juridique}` : ""}</Pastille>
                {v && <Pastille ok={v.finances.compte_bancaire}><BuildingLibraryIcon className="h-4 w-4" />{v.finances.compte_bancaire ? "Compte bancaire" : "Pas de compte bancaire déclaré"}</Pastille>}
                {v?.finances.mobile_money_pro && <Pastille ok><DevicePhoneMobileIcon className="h-4 w-4" />Mobile money</Pastille>}
                {a.type_majoritaire && <Pastille><SparklesIcon className="h-4 w-4" />{a.type_majoritaire.type}</Pastille>}
              </div>
              {description && <p className="mt-4 max-w-2xl text-[14.5px] leading-relaxed text-slate-600">{description}</p>}
            </div>
          </div>

          {/* Réputation */}
          <div className="w-full shrink-0 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 lg:w-72">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-500">Réputation</p>
            {chargement ? <div className="mt-3 h-16 animate-pulse rounded-xl bg-slate-100" />
              : !r ? <p className="mt-2 text-sm text-slate-500">Indisponible pour le moment.</p>
                : r.note !== null ? (
                  <>
                    <div className="mt-2 flex items-end gap-2">
                      <span className="text-4xl font-extrabold leading-none text-slate-900">{r.note.toLocaleString("fr-FR")}</span>
                      <span className="pb-1 text-sm font-semibold text-slate-400">/ 5</span>
                    </div>
                    <div className="mt-2"><Etoiles note={r.note} /></div>
                    <p className="mt-2 text-[13.5px] font-bold text-emerald-800">{r.mention}</p>
                    <p className="text-[12px] text-slate-500">Calculée sur {r.faits} fait{r.faits > 1 ? "s" : ""} vérifié{r.faits > 1 ? "s" : ""} sur HewAgri</p>
                  </>
                ) : (
                  <>
                    <p className="mt-2 flex items-center gap-2 text-[15px] font-bold text-slate-900"><SparklesIcon className="h-5 w-5 text-amber-500" />{r.mention}</p>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500">Pas encore assez de commandes et de contrôles pour une note. Elle apparaîtra avec ses premières livraisons.</p>
                  </>
                )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-emerald-100/80 bg-white/60 px-6 py-4 md:px-8">
          <button type="button" onClick={voirProduits} className="flex items-center gap-2 rounded-xl bg-primary-green px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700">
            <BuildingStorefrontIcon className="h-5 w-5" />Voir ses produits{v?.produits_en_ligne ? ` (${v.produits_en_ligne})` : ""}
          </button>
          <Link href="/demandes-achat" className="flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-primary-green ring-1 ring-emerald-200 transition hover:bg-emerald-50">
            <ClipboardDocumentListIcon className="h-5 w-5" />Lancer une demande d&apos;achat
          </Link>
        </div>
      </header>

      {/* Chiffres clés */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Chiffre Icone={UserGroupIcon} label="Membres" valeur={nombre(a.membres)} aide={a.membres_declares ? `${nombre(a.membres_declares)} déclarés` : "enregistrés"} />
        <Chiffre Icone={Squares2X2Icon} label="Superficie" valeur={a.hectares ? `${nombre(a.hectares, 1)} ha` : "—"} aide="parcelles des membres" />
        <Chiffre Icone={SparklesIcon} label="Cultures" valeur={a.cultures.length ? nombre(a.cultures.length) : "—"} aide={a.cultures[0]?.culture} />
        <Chiffre Icone={CubeIcon} label="Production" valeur={!v ? "…" : v.production.total_kg ? quantite(v.production.total_kg, "kg") : v.production.apports ? `${nombre(v.production.apports)} apports` : "—"} aide="enregistrée sur HewAgri" />
        <Chiffre Icone={TruckIcon} label="Commandes livrées" valeur={!v ? "…" : nombre(v.ventes.commandes_livrees)} aide={v?.ventes.clients_servis ? `${nombre(v.ventes.clients_servis)} client${v.ventes.clients_servis > 1 ? "s" : ""} servi${v.ventes.clients_servis > 1 ? "s" : ""}` : "sur la boutique"} />
        <Chiffre Icone={BuildingStorefrontIcon} label="Produits en ligne" valeur={!v ? "…" : nombre(v.produits_en_ligne)} aide="sur la boutique" />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        {/* Production */}
        <Carte titre="Production enregistrée sur HewAgri" Icone={CubeIcon} className="lg:col-span-2">
          {chargement ? <div className="h-32 animate-pulse rounded-xl bg-slate-50" />
            : !v?.production.produits.length ? (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Aucun apport de production enregistré pour le moment.</p>
            ) : (
              <>
                <ul className="space-y-3">
                  {v.production.produits.slice(0, 6).map((p) => (
                    <li key={`${p.produit}-${p.unite}`}>
                      <div className="mb-1 flex items-baseline justify-between gap-3 text-[13.5px]">
                        <span className="font-semibold text-slate-800 notranslate">{p.produit}</span>
                        <span className="shrink-0 font-bold text-slate-900">{quantite(p.quantite, p.unite)} <span className="font-medium text-slate-400">· {p.apports} apport{p.apports > 1 ? "s" : ""}</span></span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${(p.apports / maxProd) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-[12px] text-slate-400">
                  {nombre(v.production.apports)} apport{v.production.apports > 1 ? "s" : ""} de membres
                  {v.production.depuis ? ` depuis ${moisAnnee(new Date(v.production.depuis))}` : ""}
                  {v.ventes.quantite_vendue ? ` · ${nombre(v.ventes.quantite_vendue, 1)} unités vendues et livrées` : ""}.
                </p>
              </>
            )}
        </Carte>

        {/* Détail de la réputation */}
        <Carte titre="Ce qui fonde sa réputation" Icone={ShieldCheckIcon}>
          {chargement ? <div className="h-32 animate-pulse rounded-xl bg-slate-50" /> : !r ? <p className="text-sm text-slate-500">Indisponible.</p> : (
            <>
              <ul className="space-y-3.5">
                {r.criteres.map((c) => (
                  <li key={c.code}>
                    <div className="mb-1 flex items-baseline justify-between gap-2 text-[13px]">
                      <span className="font-semibold text-slate-800">{c.libelle}</span>
                      <span className={`font-bold ${c.score === null ? "text-slate-300" : "text-slate-900"}`}>{c.score === null ? "—" : `${c.score} %`}</span>
                    </div>
                    {c.score !== null && <Jauge score={c.score} fine />}
                    <p className="mt-1 text-[11.5px] text-slate-400">{c.detail}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-4 flex gap-1.5 text-[11.5px] leading-relaxed text-slate-400">
                <InformationCircleIcon className="h-4 w-4 shrink-0" />Calcul automatique sur les commandes, contrôles qualité à la réception, crédits remboursés et documents. Un critère sans donnée ne compte pas.
              </p>
            </>
          )}
        </Carte>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <Carte titre="Digitalisation" Icone={DevicePhoneMobileIcon}>
          <div className="flex items-end justify-between"><span className="text-3xl font-extrabold text-slate-900">{a.digitalisation ?? 0}%</span></div>
          <div className="mt-2"><Jauge score={a.digitalisation ?? 0} /></div>
          <p className="mt-3 text-[12px] leading-relaxed text-slate-500">
            {membres_digitalises ?? 0} membre{(membres_digitalises ?? 0) > 1 ? "s" : ""} enregistré{(membres_digitalises ?? 0) > 1 ? "s" : ""}{nombre_membres_declares ? ` sur ${nombre_membres_declares} déclarés` : ""}
            {digitalisation ? ` · profil ${digitalisation.score_completude ?? 0}/20 · activité ${digitalisation.score_activite ?? 0}/20` : ""}.
          </p>
        </Carte>

        <Carte titre="Formalisation" Icone={ShieldCheckIcon}>
          <div className="flex items-end justify-between gap-2">
            <span className="text-3xl font-extrabold text-slate-900">{a.formalisation ?? 0}%</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[12px] font-semibold text-slate-600">{formalisation?.palier || "Informel"}</span>
          </div>
          <div className="mt-2"><Jauge score={a.formalisation ?? 0} /></div>
          <ul className="mt-3 space-y-1 text-[12.5px] text-slate-600">
            <li className="flex items-center gap-2"><BuildingLibraryIcon className="h-4 w-4 text-slate-400" />Compte bancaire : <b>{v ? (v.finances.compte_bancaire ? "oui" : "non") : "…"}</b></li>
            <li className="flex items-center gap-2"><BanknotesIcon className="h-4 w-4 text-slate-400" />Documents additionnels : <b>{formalisation?.nb_documents_additionnels ?? 0}</b> · import-export : <b>{formalisation?.nb_documents_import_export ?? 0}</b></li>
          </ul>
        </Carte>

        <Carte titre="Les membres" Icone={UserGroupIcon}>
          {composition_genre && (composition_genre.hommes || composition_genre.femmes) ? (
            <>
              <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
                <div className="bg-sky-500" style={{ width: `${composition_genre.pourcentage_hommes ?? 0}%` }} />
                <div className="bg-pink-400" style={{ width: `${composition_genre.pourcentage_femmes ?? 0}%` }} />
              </div>
              <div className="mt-2 flex justify-between text-[12.5px] text-slate-600">
                <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-sky-500" />Hommes <b>{composition_genre.hommes ?? 0}</b> ({composition_genre.pourcentage_hommes ?? 0} %)</span>
                <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-pink-400" />Femmes <b>{composition_genre.femmes ?? 0}</b> ({composition_genre.pourcentage_femmes ?? 0} %)</span>
              </div>
            </>
          ) : <p className="text-sm text-slate-500">Répartition non renseignée.</p>}
          {statistiques_telephone && (
            <p className="mt-4 border-t border-slate-100 pt-3 text-[12.5px] text-slate-600">
              <DevicePhoneMobileIcon className="mr-1 inline h-4 w-4 text-slate-400" />
              {statistiques_telephone.pourcentage_avec_telephone ?? 0} % joignables par téléphone ({statistiques_telephone.avec_telephone ?? 0} sur {statistiques_telephone.total ?? (statistiques_telephone.avec_telephone ?? 0) + (statistiques_telephone.sans_telephone ?? 0)})
            </p>
          )}
        </Carte>
      </div>

      {(a.cultures.length > 0 || a.type_majoritaire) && (
        <Carte titre="Cultures et agriculture pratiquée" Icone={SparklesIcon}>
          {a.type_majoritaire && (
            <p className="mb-3 text-[13.5px] text-slate-600">Agriculture majoritaire : <b className="text-emerald-800">{a.type_majoritaire.type}</b>{a.type_majoritaire.part ? ` (${a.type_majoritaire.part} % des membres)` : ""}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {a.cultures.map((c) => (
              <span key={c.culture} className="rounded-full bg-emerald-50 px-3 py-1.5 text-[13px] font-semibold text-emerald-800 ring-1 ring-emerald-100 notranslate">
                {c.culture}{c.membres ? <span className="ml-1 font-medium text-emerald-600/70">· {c.membres} membre{c.membres > 1 ? "s" : ""}</span> : null}
              </span>
            ))}
          </div>
        </Carte>
      )}
    </div>
  );
};

export default Page;
