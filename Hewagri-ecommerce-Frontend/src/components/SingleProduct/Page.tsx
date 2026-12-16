"use client";

import { baseUrl } from "@/constants";
import { useToast } from "@/context";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { addItemWithQuantity } from "@/lib/redux/slices/cartSlice";
import { formatMoney, resolveImageUrl } from "@/utils";
import {
  ArrowLeftIcon,
  BuildingStorefrontIcon,
  CalendarDaysIcon,
  CheckBadgeIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  MapPinIcon,
  MinusIcon,
  PhotoIcon,
  PlusIcon,
  ShoppingBagIcon,
  SunIcon,
  TruckIcon,
  UserGroupIcon,
} from "@heroicons/react/24/solid";
import axios from "axios";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";
import { CustomImage } from "../shared";
import { BadgeEmballage, Conditionnement, FicheEmballage, kgTexte, quantiteTexte, SacBande } from "../Produit/Emballage";

interface Production {
  lieu: {
    cooperative: string | null;
    adresse: string | null;
    territoire: string | null;
    province: string | null;
    coordonnees_gps: string | null;
    formelle: boolean | null;
    num_enregistrement: string | null;
  };
  cultures: string[];
  nombre_lots: number;
  nombre_producteurs: number;
  premiere_production: string | null;
  derniere_production: string | null;
  saisons: string[];
  expiration_proche: string | null;
}

interface ZoneTarif {
  id: number;
  ville: string;
  province?: string | null;
  est_entrepot: boolean;
  prix_kg: number;
  tarifs_emballage?: Record<string, number> | null;
  forfait_entrepot: number | null;
  forfait_proximite: number | null;
  forfait_domicile: number | null;
  delai_min_jours: number;
  delai_max_jours: number;
  modalites: string[];
  services: { frais_livraison: number }[];
}

const dateFr = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : null;

const Info = ({ Icone, label, children }: { Icone: typeof MapPinIcon; label: string; children: React.ReactNode }) => (
  <div className="flex items-start gap-3 rounded-xl bg-gray-50 p-3">
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-green/10">
      <Icone className="h-4 w-4 text-primary-green" />
    </span>
    <div className="min-w-0">
      <div className="text-[11px] uppercase tracking-wide text-black/45">{label}</div>
      <div className="text-[13px] font-medium text-black/85">{children}</div>
    </div>
  </div>
);

const Page = ({ data }: any) => {
  const { currency, rate } = useAppSelector((state) => state.currency);
  const dispatch = useAppDispatch();
  const router = useRouter();
  const notify = useToast();

  const produit = data.__tbl_ecom_produit;
  const qteMin = produit.qte_min_commande || 1;
  // Vente en gros : l'unité de vente est l'emballage (ex. « Sac bande rouge »
  // de 170 kg) ; prix, stock et quantités sont comptés par emballage.
  const cond: Conditionnement = data.conditionnement ?? {
    par_emballage: false,
    unite: data.__tbl_ecom_unitesmesure?.unity || produit.unite_mesure || "kg",
    poids_kg: Number(produit.equivalence_kg) || Number(data.__tbl_ecom_unitesmesure?.equival_kgs) || 1,
    emballage: null,
  };
  const emb = cond.emballage;
  const unite = cond.unite;
  const equivalenceKg = cond.poids_kg;
  const q = (n: number) => quantiteTexte(n, unite);
  // Quantité réellement commandable = quantité PUBLIÉE (qte_en_ligne), jamais le stock physique total.
  const disponible = Math.max(0, Math.floor(Number(data.qte_en_ligne ?? data.qte) || 0));
  const critique = Number(data.qte_critique) || 0;
  const price = data.prix_ecommerce ?? data.prix_plus_commission;
  const prixCooperative = data.prix_cooperative ?? data.prix_plus_commission;
  const fraisTransfert = data.frais_transfert ?? 0;
  const production: Production | null = data.production ?? null;
  const caracteristiques = produit.caracteristiques;

  const [quantite, setQuantite] = useState(Math.min(qteMin, Math.max(disponible, qteMin)));
  const [onglet, setOnglet] = useState<"origine" | "fiche" | "livraison">("origine");
  const [zones, setZones] = useState<ZoneTarif[] | null>(null);

  // 1 = couverture, 2 = le produit dans son emballage (à défaut la photo de
  // l'emballage du catalogue), 3 = autre vue utile.
  const images: (string | null)[] = [produit.image, produit.image2 || emb?.image || null, produit.image3];
  const LEGENDES = ["Couverture", emb ? `Dans son ${emb.type === "sac" ? "sac" : "emballage"}` : "Conditionné", "Autre vue"];
  const presentes = images.map((img, i) => ({ img, i })).filter((x) => x.img);
  const [active, setActive] = useState(presentes[0]?.i ?? 0);

  useEffect(() => {
    if (onglet !== "livraison" || zones) return;
    axios.get(`${baseUrl}/api/zoneslivraison`).then((r) => setZones(r.data?.data?.rows ?? [])).catch(() => setZones([]));
  }, [onglet, zones]);

  const poids = quantite * equivalenceKg;
  const enRupture = disponible < qteMin;
  const stockBas = !enRupture && critique > 0 && disponible <= critique;
  const total = quantite * price;

  const changerQuantite = (q: number) => setQuantite(Math.min(Math.max(qteMin, Math.round(q) || qteMin), Math.max(disponible, qteMin)));

  const ajouter = (puisPanier = false) => {
    if (enRupture) return;
    dispatch(
      addItemWithQuantity({
        item: { id: data.id, name: produit.produit, price, quantity: quantite, image: resolveImageUrl(produit.image), qte_min_commande: qteMin, unite, kg_par_unite: equivalenceKg, couleur_emballage: emb?.couleur ?? null, type_emballage: emb?.type ?? null, id_emballage: emb?.id ?? null } as any,
        quantity: quantite,
      })
    );
    notify(`${produit.produit} ajouté au panier : ${q(quantite)} (${kgTexte(poids)})`, "success");
    if (puisPanier) router.push("/cart");
  };

  const naviguer = (sens: 1 | -1) => {
    if (presentes.length < 2) return;
    const pos = presentes.findIndex((p) => p.i === active);
    setActive(presentes[(pos + sens + presentes.length) % presentes.length].i);
  };

  const lieu = production?.lieu;
  const lieuTexte = [lieu?.adresse, lieu?.territoire, lieu?.province].filter(Boolean).join(" · ");
  const gps = lieu?.coordonnees_gps && /-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?/.test(lieu.coordonnees_gps) ? lieu.coordonnees_gps.replace(/\s/g, "") : null;

  const estimations = useMemo(
    () =>
      (zones ?? []).map((z) => {
        const forfaits = [z.forfait_entrepot, z.forfait_proximite, z.forfait_domicile].filter((f): f is number => f !== null && f !== undefined);
        const minService = Math.min(...(z.services.length ? z.services.map((s) => Number(s.frais_livraison) || 0) : [0]));
        // Transport payé par sac selon l'emballage, sinon au poids.
        const parSac = emb ? Number(z.tarifs_emballage?.[String(emb.id)]) || 0 : 0;
        const acheminement = parSac > 0 ? quantite * parSac : poids * (Number(z.prix_kg) || 0);
        return { zone: z, parSac, des: acheminement + (forfaits.length ? Math.min(...forfaits) : 0) + minService };
      }),
    [zones, poids, quantite, emb]
  );

  return (
    <section className="w-full mx-auto">
      <div className="section-container space-y-8 p-5 md:p-10 lg:px-20">
        <button onClick={() => router.back()} className="inline-flex items-center gap-1.5 text-[13px] text-black/60 hover:text-primary-green">
          <ArrowLeftIcon className="h-4 w-4" /> Retour
        </button>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Galerie */}
          <div className="space-y-3 lg:col-span-5">
            <div className="group relative aspect-square w-full overflow-hidden rounded-2xl bg-gray-50 ring-1 ring-black/5">
              {images[active] ? (
                <CustomImage src={resolveImageUrl(images[active])} alt={produit.produit} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" width={1200} height={1200} />
              ) : (
                <div className="flex h-full items-center justify-center text-black/20"><PhotoIcon className="h-16 w-16" /></div>
              )}
              {presentes.length > 1 && (
                <>
                  <button onClick={() => naviguer(-1)} aria-label="Photo précédente" className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-2 shadow opacity-0 transition group-hover:opacity-100"><ChevronLeftIcon className="h-4 w-4" /></button>
                  <button onClick={() => naviguer(1)} aria-label="Photo suivante" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-2 shadow opacity-0 transition group-hover:opacity-100"><ChevronRightIcon className="h-4 w-4" /></button>
                  <span className="absolute bottom-3 right-3 rounded-full bg-black/55 px-2 py-0.5 text-[11px] text-white">
                    {presentes.findIndex((p) => p.i === active) + 1} / {presentes.length}
                  </span>
                </>
              )}
              <span className="absolute bottom-3 left-3 rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur">{LEGENDES[active]}</span>
              {production?.saisons?.[0] && (
                <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-primary-green shadow-sm">
                  <SunIcon className="h-3.5 w-3.5 text-amber-500" /> {production.saisons[0].split(" (")[0]}
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-3">
              {images.map((img, i) => (
                <button
                  key={i}
                  type="button"
                  disabled={!img}
                  onClick={() => img && setActive(i)}
                  className={`aspect-square overflow-hidden rounded-xl ring-2 transition ${active === i ? "ring-secondary-green" : "ring-transparent hover:ring-black/10"} ${img ? "" : "cursor-default bg-gray-50"}`}
                >
                  {img ? (
                    <span className="relative block h-full w-full">
                      <CustomImage src={resolveImageUrl(img)} alt={`${produit.produit} — ${LEGENDES[i]}`} className="h-full w-full object-cover" width={300} height={300} />
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-1.5 pb-1 pt-3 text-[10px] font-medium text-white">{LEGENDES[i]}</span>
                    </span>
                  ) : i === 1 && emb ? (
                    <span className="flex h-full flex-col items-center justify-center gap-1 bg-amber-50/60 text-[10px] text-black/45"><SacBande couleur={emb.couleur} type={emb.type} className="h-10 w-10" />{LEGENDES[i]}</span>
                  ) : (
                    <span className="flex h-full flex-col items-center justify-center gap-1 text-[10px] text-black/25"><PhotoIcon className="h-6 w-6" />{LEGENDES[i]}</span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Achat */}
          <div className="space-y-5 lg:col-span-7">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {data.__tbl_ecom_category?.category && <span className="rounded-full bg-primary-green/10 px-2.5 py-1 font-semibold text-primary-green">{data.__tbl_ecom_category.category}</span>}
                {lieu?.formelle && <span className="flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 font-semibold text-blue-700"><CheckBadgeIcon className="h-3.5 w-3.5" />Coopérative enregistrée</span>}
              </div>
              <h1 className="text-[24px] font-bold leading-tight md:text-[28px]">{produit.produit}</h1>
              <Link href={`/cooperatives/${data.__tbl_ecom_cooperative?.id}`} className="inline-flex items-center gap-1.5 text-[13px] text-secondary-green hover:underline">
                <BuildingStorefrontIcon className="h-4 w-4" /> {data.__tbl_ecom_cooperative?.cooperative}
                {lieuTexte && <span className="text-black/45">· {lieuTexte}</span>}
              </Link>
            </div>

            <div className="rounded-2xl border border-black/5 bg-gradient-to-br from-primary-green/5 to-transparent p-5 space-y-1">
              <div className="flex items-baseline gap-2">
                <span className="text-[28px] font-bold text-primary-green notranslate">{formatMoney(price, currency, rate)}</span>
                <span className="text-[14px] text-black/60">/ {unite.charAt(0).toLowerCase() + unite.slice(1)}</span>
              </div>
              {emb && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <BadgeEmballage nom={emb.nom} couleur={emb.couleur} type={emb.type} kg={equivalenceKg} />
                  <span className="text-[12px] text-black/55 notranslate">soit ≈ {formatMoney(price / equivalenceKg, currency, rate)} / kg</span>
                </div>
              )}
              {fraisTransfert > 0 && (
                <p className="text-[12px] text-black/55 notranslate">
                  Prix coopérative {formatMoney(prixCooperative, currency, rate)} + transfert jusqu&apos;à l&apos;entrepôt {formatMoney(fraisTransfert, currency, rate)}
                </p>
              )}
              <p className="text-[12px] text-black/55">{emb ? `Prix fixe par ${emb.type === "sac" ? "sac" : "emballage"} · ` : `1 ${unite} = ${kgTexte(equivalenceKg)} · `}Transport jusqu&apos;à votre ville calculé au panier</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold ${enRupture ? "bg-red-50 text-red-700" : stockBas ? "bg-amber-50 text-amber-800" : "bg-green-50 text-green-700"}`}>
                <span className={`h-2 w-2 rounded-full ${enRupture ? "bg-red-500" : stockBas ? "bg-amber-500 animate-pulse" : "bg-green-500"}`} />
                {enRupture ? "Rupture de stock" : `${q(disponible)} disponible${disponible > 1 ? "s" : ""} (${kgTexte(disponible * equivalenceKg)})${stockBas ? " — stock bas" : ""}`}
              </span>
              <span className="rounded-full bg-gray-100 px-3 py-1 text-black/60">Minimum : {q(qteMin)}</span>
            </div>

            {produit.description && <p className="text-[14px] leading-relaxed text-black/70">{produit.description}</p>}

            {/* Quantité + actions */}
            <div className="space-y-4 rounded-2xl border border-black/10 p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="text-[13px] font-semibold">{emb ? `Nombre de ${emb.type === "sac" ? "sacs" : "emballages"}` : "Quantité"}</span>
                  <div className="flex items-center overflow-hidden rounded-xl border border-black/15">
                    <button type="button" onClick={() => changerQuantite(quantite - 1)} disabled={quantite <= qteMin} className="p-2.5 hover:bg-gray-100 disabled:opacity-30" aria-label="Diminuer"><MinusIcon className="h-4 w-4" /></button>
                    <input
                      inputMode="numeric"
                      value={quantite}
                      onChange={(e) => changerQuantite(Number(e.target.value))}
                      className="w-16 border-x border-black/10 py-2 text-center text-[14px] font-semibold outline-none"
                    />
                    <button type="button" onClick={() => changerQuantite(quantite + 1)} disabled={quantite >= disponible} className="p-2.5 hover:bg-gray-100 disabled:opacity-30" aria-label="Augmenter"><PlusIcon className="h-4 w-4" /></button>
                  </div>
                  <span className="text-[13px] text-black/60">{quantite > 1 ? q(quantite).replace(/^[\d\s.,]+/, "") : unite.charAt(0).toLowerCase() + unite.slice(1)}</span>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-black/50">Total produits</div>
                  <div className="text-[20px] font-bold notranslate">{formatMoney(total, currency, rate)}</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-gray-50 px-3 py-2 text-[12.5px] notranslate">
                {emb && <SacBande couleur={emb.couleur} type={emb.type} className="h-5 w-5" />}
                <span><strong>{q(quantite)}</strong> × {kgTexte(equivalenceKg)}</span>
                <span className="text-black/40">=</span>
                <strong className="text-primary-green">{kgTexte(poids)}</strong>
                <span className="text-black/40">·</span>
                <span>{quantite} × {formatMoney(price, currency, rate)} = <strong>{formatMoney(total, currency, rate)}</strong></span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button type="button" disabled={enRupture} onClick={() => ajouter(false)} className="flex items-center justify-center gap-2 rounded-xl border-2 border-primary-green py-3 text-[14px] font-semibold text-primary-green transition hover:bg-primary-green/5 disabled:opacity-40">
                  <ShoppingBagIcon className="h-5 w-5" /> Ajouter au panier
                </button>
                <button type="button" disabled={enRupture} onClick={() => ajouter(true)} className="rounded-xl bg-primary-green py-3 text-[14px] font-semibold text-white transition hover:bg-secondary-green disabled:opacity-40">
                  Acheter maintenant
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Onglets d'information */}
        <div className="rounded-2xl border border-black/10">
          <div className="flex gap-1 overflow-x-auto border-b border-black/10 px-3 pt-3">
            {([
              ["origine", "Origine & production"],
              ["fiche", "Fiche technique"],
              ["livraison", "Livraison & transport"],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setOnglet(id)}
                className={`whitespace-nowrap rounded-t-lg px-4 py-2.5 text-[13px] font-semibold transition ${onglet === id ? "border-b-2 border-primary-green text-primary-green" : "text-black/50 hover:text-black/80"}`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="p-5">
            {onglet === "origine" && (
              production ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Info Icone={MapPinIcon} label="Lieu de production">
                    {lieuTexte || "Non renseigné"}
                    {gps && <a href={`https://www.google.com/maps?q=${gps}`} target="_blank" rel="noreferrer" className="block text-[11px] font-normal text-secondary-green hover:underline">Voir sur la carte</a>}
                  </Info>
                  <Info Icone={BuildingStorefrontIcon} label="Coopérative">
                    {lieu?.cooperative}
                    {lieu?.num_enregistrement && <span className="block text-[11px] font-normal text-black/50">N° {lieu.num_enregistrement}</span>}
                  </Info>
                  <Info Icone={SunIcon} label="Saison de récolte">
                    {production.saisons.length ? production.saisons.join(" · ") : "Non renseignée"}
                  </Info>
                  <Info Icone={CalendarDaysIcon} label="Période de production">
                    {production.premiere_production
                      ? production.premiere_production === production.derniere_production
                        ? dateFr(production.premiere_production)
                        : `Du ${dateFr(production.premiere_production)} au ${dateFr(production.derniere_production)}`
                      : "Non renseignée"}
                  </Info>
                  <Info Icone={UserGroupIcon} label="Producteurs">
                    {production.nombre_producteurs > 0
                      ? `${production.nombre_producteurs} producteur${production.nombre_producteurs > 1 ? "s" : ""} membre${production.nombre_producteurs > 1 ? "s" : ""} · ${production.nombre_lots} lot${production.nombre_lots > 1 ? "s" : ""}`
                      : "Lots de la coopérative"}
                  </Info>
                  <Info Icone={ClockIcon} label="À consommer de préférence avant">
                    {dateFr(production.expiration_proche) ?? "Non renseigné"}
                  </Info>
                  {production.cultures.length > 0 && (
                    <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap gap-1.5">
                      <span className="text-[11px] text-black/45 mr-1">Autres cultures de la coopérative :</span>
                      {production.cultures.map((c) => <span key={c} className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-black/65">{c}</span>)}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[13px] text-black/50">Informations de production non disponibles pour cette offre.</p>
              )
            )}

            {onglet === "fiche" && (
              <div className="space-y-5">
              <FicheEmballage cond={cond} produit={produit.produit} />
              {caracteristiques ? (
                <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
                  {[
                    ["Variété", caracteristiques.variete],
                    ["Origine / Zone", caracteristiques.origine],
                    ["Qualité / Grade", caracteristiques.qualite],
                    ["Conditionnement", emb ? null : caracteristiques.conditionnement],
                    ["Conservation", caracteristiques.conservation],
                    ...((caracteristiques.libres || []) as { cle: string; valeur: string }[]).map((l) => [l.cle, l.valeur]),
                  ]
                    .filter(([, v]) => v)
                    .map(([label, v]) => (
                      <div key={label} className="flex justify-between gap-4 border-b border-dashed border-gray-200 py-2.5 text-[13px]">
                        <dt className="text-black/55">{label}</dt>
                        <dd className="text-right font-medium">{v}</dd>
                      </div>
                    ))}
                </dl>
              ) : null}
              </div>
            )}

            {onglet === "livraison" && (
              <div className="space-y-3">
                <p className="text-[13px] text-black/65">
                  Estimation pour <strong>{q(quantite)}</strong> ({kgTexte(poids)}) : acheminement jusqu&apos;à la ville ({emb ? `payé par ${emb.type === "sac" ? "sac" : "emballage"} selon la ville` : "au kg"}) + forfait de remise. Le montant exact est calculé au panier selon la modalité et le service choisis.
                </p>
                {zones === null ? (
                  <div className="grid grid-cols-2 gap-2 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-gray-100" />)}</div>
                ) : zones.length === 0 ? (
                  <p className="text-[13px] text-black/50">Zones de livraison non disponibles.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-5">
                    {estimations.map(({ zone, des, parSac }) => (
                      <div key={zone.id} className="rounded-xl border border-black/10 p-3">
                        <div className="flex items-center gap-1 text-[13px] font-semibold">
                          {zone.est_entrepot ? <BuildingStorefrontIcon className="h-3.5 w-3.5 text-primary-green" /> : <TruckIcon className="h-3.5 w-3.5 text-black/40" />}
                          {zone.ville}
                        </div>
                        <div className="text-[10px] text-black/45">{zone.est_entrepot ? "Entrepôt" : "Ville desservie"} · {zone.delai_min_jours}–{zone.delai_max_jours} j</div>
                        <div className="mt-1 text-[10.5px] text-black/55 notranslate">{parSac > 0 ? `${formatMoney(parSac, currency, rate)} / ${emb!.type === "sac" ? "sac" : "emballage"}` : `${zone.prix_kg} CDF / kg`}</div>
                        {parSac > 0 && <div className="text-[10px] text-black/45 notranslate">≈ {formatMoney(parSac / equivalenceKg, currency, rate)} / kg transporté</div>}
                        <div className="mt-1 text-[11px] text-black/55">dès <strong className="text-[13px] text-black/85 notranslate">{formatMoney(des, currency, rate)}</strong></div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default Page;
