"use client";

import { baseUrl } from "@/constants";
import { images } from "@/data";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { addItemWithQuantity, removeItemFromCart } from "@/lib/redux/slices/cartSlice";
import { resetStatus } from "@/lib/redux/slices/orderSlice";
import {
  ArrowPathIcon,
  BoltIcon,
  BuildingStorefrontIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  HomeIcon,
  LockClosedIcon,
  MapPinIcon,
  XCircleIcon,
} from "@heroicons/react/24/solid";
import axios from "axios";
import Link from "next/link";
import React, { useEffect, useMemo, useState } from "react";
import { CustomImage } from "../shared";
import CheckoutDialog from "./CheckoutDialog";
import TransportDetail, { libelleDelai } from "./TransportDetail";
import { formatDevise, RequeteDevis, useDevisCommande } from "./useDevisCommande";

type Modalite = "entrepot" | "proximite" | "domicile";

interface ServiceZone {
  id: number;
  type: string;
  description?: string;
  frais_livraison: number;
}

interface Zone {
  id: number;
  ville: string;
  province?: string | null;
  est_entrepot: boolean;
  nom_entrepot?: string | null;
  adresse_entrepot?: string | null;
  prix_kg: number;
  tarifs_emballage?: Record<string, number> | null;
  forfait_entrepot: number | null;
  forfait_proximite: number | null;
  forfait_domicile: number | null;
  delai_min_jours: number;
  delai_max_jours: number;
  modalites: Modalite[];
  services: ServiceZone[];
}

const MODALITES: { id: Modalite; label: string; aide: string; Icone: typeof HomeIcon }[] = [
  { id: "entrepot", label: "Entrepôt", aide: "Vous retirez à l'entrepôt", Icone: BuildingStorefrontIcon },
  { id: "proximite", label: "Proximité", aide: "Point de retrait près de chez vous", Icone: MapPinIcon },
  { id: "domicile", label: "Domicile", aide: "Livré à votre adresse", Icone: HomeIcon },
];

const LOGOS = [
  { src: images.logos.mpesa, alt: "M-Pesa" },
  { src: images.logos.airtel, alt: "Airtel Money" },
  { src: images.logos.orange, alt: "Orange Money" },
  { src: images.logos.africel, alt: "Afrimoney" },
];

const CLE_ZONE = "hewagri:zone-livraison";

const forfait = (z: Zone, m: Modalite) =>
  m === "domicile" ? z.forfait_domicile : m === "proximite" ? z.forfait_proximite : z.forfait_entrepot;

const cdf = (n: number) => formatDevise(n, "CDF");

const Etape = ({ n, titre, fait, children }: { n: number; titre: string; fait: boolean; children: React.ReactNode }) => (
  <section className="space-y-2.5">
    <h3 className="flex items-center gap-2 text-[13px] font-semibold">
      <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] text-white ${fait ? "bg-secondary-green" : "bg-primary-green"}`}>
        {fait ? "✓" : n}
      </span>
      {titre}
    </h3>
    {children}
  </section>
);

const CartSummary = () => {
  const dispatch = useAppDispatch();
  const { currency } = useAppSelector((state) => state.currency);
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const user = useAppSelector((state) => state.auth.user as unknown as { phone?: string } | null);
  const cart = useAppSelector((state) => state.cart);

  const [isClient, setIsClient] = useState(false);
  const [zones, setZones] = useState<Zone[] | null>(null);
  const [erreurZones, setErreurZones] = useState(false);
  const [idZone, setIdZone] = useState<number>(0);
  const [modalite, setModalite] = useState<Modalite>("entrepot");
  const [service, setService] = useState<number>(0);
  const [adresse, setAdresse] = useState("");
  const [ouvert, setOuvert] = useState(false);
  // Commande figée à l'ouverture du paiement : la fenêtre reste affichée
  // (confirmation) même après que le panier a été vidé.
  const [requeteFigee, setRequeteFigee] = useState<RequeteDevis | null>(null);

  const chargerZones = () => {
    setErreurZones(false);
    axios
      .get(`${baseUrl}/api/zoneslivraison`)
      .then((r) => setZones(r.data?.data?.rows ?? []))
      .catch(() => { setZones([]); setErreurZones(true); });
  };

  useEffect(() => {
    setIsClient(true);
    dispatch(resetStatus());
    chargerZones();
    const memo = Number(localStorage.getItem(CLE_ZONE));
    if (memo) setIdZone(memo);
  }, [dispatch]);

  const zone = zones?.find((z) => z.id === idZone) ?? null;

  // Cohérence des choix quand la zone change : modalité proposée, service qui dessert la ville.
  useEffect(() => {
    if (!zones) return;
    if (idZone && !zone) { setIdZone(0); return; }
    if (zones.length === 1 && !idZone) { setIdZone(zones[0].id); return; }
    if (!zone) return;
    localStorage.setItem(CLE_ZONE, String(zone.id));
    if (!zone.modalites.includes(modalite)) setModalite(zone.modalites[0] ?? "entrepot");
    if (!zone.services.some((s) => s.id === service)) setService(zone.services[0]?.id ?? 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zones, idZone]);

  const items = Object.values(cart.items);

  // Devis serveur : montants et contrôles réels, recalculés à chaque changement.
  const requete = useMemo<RequeteDevis | null>(() => {
    if (!isClient || items.length === 0) return null;
    return {
      items: items.map((i) => ({ id_produit: i.id, qte: i.quantity, prix_affiche: i.price })),
      id_zone: idZone || undefined,
      type_livraison: service || undefined,
      mode_livraison: modalite,
      currency_payement: String(currency || "CDF").toUpperCase(),
      shipped_to: modalite === "domicile" ? adresse.trim() || undefined : undefined,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isClient, JSON.stringify(cart.items), idZone, service, modalite, currency, adresse]);
  const { devis, chargement, erreur, recharger } = useDevisCommande(requete);

  if (!isClient) return null;

  const fenetre = requeteFigee && (
    <CheckoutDialog
      open={ouvert}
      onClose={() => setOuvert(false)}
      requete={requeteFigee}
      isAuthenticated={isAuthenticated}
      userPhone={user?.phone}
    />
  );

  if (items.length === 0) {
    return (
      <div className="w-full p-6 text-center space-y-3">
        {fenetre}
        <div className="font-semibold text-[16px]">Résumé de la commande</div>
        <p className="text-[13px] text-black/60">Votre panier est vide.</p>
        <Link href="/shop" className="inline-block text-[13px] font-semibold text-secondary-green">← Découvrir le marché</Link>
      </div>
    );
  }

  const devise = devis?.devise ?? (String(currency).toUpperCase() === "USD" ? "USD" : "CDF");
  const adresseRequise = modalite === "domicile";
  const prixModifies = devis?.lignes.filter((l) => l.prix_modifie) ?? [];
  const attentions = devis?.alertes.filter((a) => a.niveau === "attention") ?? [];
  // Choix encore en cours (zone/service/adresse) : guidés par les étapes, pas listés en rouge.
  const CODES_GUIDES = ["ZONE_MANQUANTE", "SERVICE_MANQUANT", "ADRESSE_MANQUANTE", "METHODE_MANQUANTE", "LIGNE_REJETEE"];
  const autresErreurs = devis?.alertes.filter((a) => a.niveau === "erreur" && !CODES_GUIDES.includes(a.code)) ?? [];
  const raisonBlocage = !zone
    ? "Choisissez votre ville de livraison"
    : !service
      ? "Aucun service de livraison ne dessert cette ville"
      : adresseRequise && !adresse.trim()
        ? "Saisissez l'adresse de livraison"
        : erreur
          ? "Vérification du panier impossible"
          : (devis?.rejets.length ?? 0) > 0 || autresErreurs.length > 0
            ? "Corrigez le panier pour continuer"
            : null;
  const peutContinuer = !raisonBlocage && !!devis?.peut_payer && !chargement;

  const appliquerPrix = () => {
    prixModifies.forEach((l) => {
      const item = cart.items[String(l.id_produit)];
      if (item) dispatch(addItemWithQuantity({ item: { ...item, price: l.prix_unitaire_cdf }, quantity: item.quantity }));
    });
  };

  const ajusterRejet = (r: NonNullable<typeof devis>["rejets"][number]) => {
    const item = cart.items[String(r.id_produit)];
    if (!item) return;
    const possible = Math.floor(Number(r.qte_disponible) || 0);
    if (possible >= (r.qte_min || 1)) dispatch(addItemWithQuantity({ item, quantity: possible }));
    else dispatch(removeItemFromCart(String(r.id_produit)));
  };

  const Montant = ({ valeur, gras }: { valeur?: number; gras?: boolean }) =>
    chargement && !devis ? (
      <span className="inline-block h-4 w-20 animate-pulse rounded bg-gray-200" />
    ) : (
      <span className={`notranslate ${gras ? "font-bold" : "font-semibold"}`}>{formatDevise(valeur ?? 0, devise)}</span>
    );

  const entrepots = zones?.filter((z) => z.est_entrepot) ?? [];
  const villes = zones?.filter((z) => !z.est_entrepot) ?? [];

  // Estimation de l'acheminement du panier vers une ville : par sac selon le
  // tarif de la zone pour chaque emballage, sinon au poids (le montant exact
  // vient du devis serveur).
  const acheminementEstime = (z: Zone) =>
    Object.values(cart.items).reduce((s: number, it: any) => {
      const parSac = it.id_emballage ? Number(z.tarifs_emballage?.[String(it.id_emballage)]) : 0;
      return s + (parSac > 0 ? it.quantity * parSac : it.quantity * (Number(it.kg_par_unite) || 1) * (Number(z.prix_kg) || 0));
    }, 0);

  const CarteZone = ({ z }: { z: Zone }) => {
    const actif = z.id === idZone;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={actif}
        onClick={() => setIdZone(z.id)}
        className={`relative rounded-xl border-2 p-2.5 text-left transition ${actif ? "border-primary-green bg-primary-green/5 shadow-sm" : "border-gray-200 hover:border-gray-300"}`}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="truncate text-[13px] font-semibold">{z.ville}</span>
          {actif && <CheckCircleIcon className="h-4 w-4 shrink-0 text-primary-green" />}
        </div>
        <div className="truncate text-[10px] text-black/50">{z.province || (z.est_entrepot ? "Entrepôt" : "Ville desservie")}</div>
        <div className="mt-1.5 flex items-center justify-between text-[10px]">
          <span className="text-black/60">{libelleDelai({ min: z.delai_min_jours, max: z.delai_max_jours })}</span>
          <span className="font-semibold text-black/70 notranslate" title="Acheminement estimé de votre panier">≈ {Math.round(acheminementEstime(z)).toLocaleString("fr-FR")} CDF</span>
        </div>
      </button>
    );
  };

  return (
    <div className="w-full p-5 space-y-6">
      {fenetre}
      <div className="flex items-center justify-between">
        <div className="font-semibold text-[16px]">Résumé de la commande</div>
        <span className="flex items-center gap-1 text-[11px] text-black/50">
          {chargement ? (
            <><ArrowPathIcon className="h-3.5 w-3.5 animate-spin" /> Calcul…</>
          ) : devis && !erreur ? (
            <><CheckCircleIcon className="h-3.5 w-3.5 text-secondary-green" /> Prix vérifiés</>
          ) : null}
        </span>
      </div>

      {/* Anomalies détectées sur le panier */}
      {erreur && (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-[12px] text-red-700">
          <XCircleIcon className="h-4 w-4 shrink-0" />
          <div className="flex-1">{erreur}</div>
          <button onClick={recharger} className="font-semibold underline">Réessayer</button>
        </div>
      )}
      {devis?.rejets.map((r) => (
        <div key={String(r.id_produit)} className="rounded-lg bg-red-50 p-3 text-[12px] text-red-700 space-y-2">
          <div className="flex items-start gap-2">
            <XCircleIcon className="h-4 w-4 shrink-0" />
            <div><strong>{r.produit ?? `Article #${r.id_produit}`}</strong> — {r.motif}</div>
          </div>
          <button onClick={() => ajusterRejet(r)} className="ml-6 rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700">
            {Number(r.qte_disponible) >= (r.qte_min || 1) && Number(r.qte) > Number(r.qte_disponible)
              ? `Ajuster à ${Math.floor(Number(r.qte_disponible))} ${r.unite ?? ""}`
              : "Retirer du panier"}
          </button>
        </div>
      ))}
      {prixModifies.length > 0 && (
        <div className="rounded-lg bg-amber-50 p-3 text-[12px] text-amber-800 space-y-2">
          {attentions.filter((a) => a.code === "PRIX_MODIFIE").map((a, i) => (
            <div key={i} className="flex items-start gap-2"><ExclamationTriangleIcon className="h-4 w-4 shrink-0" />{a.message}</div>
          ))}
          <button onClick={appliquerPrix} className="ml-6 rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700">
            Mettre le panier à jour
          </button>
        </div>
      )}
      {autresErreurs.map((a) => (
        <div key={a.code} className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-[12px] text-red-700">
          <XCircleIcon className="h-4 w-4 shrink-0" />{a.message}
        </div>
      ))}

      {/* 1. Zone */}
      <Etape n={1} titre="Où livrer ?" fait={!!zone}>
        {zones === null ? (
          <div className="grid grid-cols-2 gap-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-gray-100" />)}</div>
        ) : erreurZones ? (
          <p className="text-[12px] text-red-600">Zones de livraison indisponibles. <button onClick={chargerZones} className="underline">Réessayer</button></p>
        ) : zones.length === 0 ? (
          <p className="rounded-lg bg-amber-50 p-3 text-[12px] text-amber-800">Aucune zone de livraison n&apos;est encore ouverte. Contactez le service client.</p>
        ) : (
          <div className="space-y-3" role="radiogroup">
            {entrepots.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-black/45">
                  <BuildingStorefrontIcon className="h-3 w-3" /> Villes avec entrepôt
                </div>
                <div className="grid grid-cols-2 gap-2">{entrepots.map((z) => <CarteZone key={z.id} z={z} />)}</div>
              </div>
            )}
            {villes.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-black/45">
                  <MapPinIcon className="h-3 w-3" /> Autres villes desservies
                </div>
                <div className="grid grid-cols-2 gap-2">{villes.map((z) => <CarteZone key={z.id} z={z} />)}</div>
              </div>
            )}
          </div>
        )}
      </Etape>

      {zone && (
        <>
          {/* 2. Modalité */}
          <Etape n={2} titre="Comment recevoir ?" fait>
            <div className="grid grid-cols-3 gap-2">
              {MODALITES.map(({ id, label, Icone }) => {
                const dispo = zone.modalites.includes(id);
                const prix = forfait(zone, id);
                const actif = modalite === id;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={!dispo}
                    onClick={() => setModalite(id)}
                    title={dispo ? undefined : `Non proposé à ${zone.ville}`}
                    className={`flex flex-col items-center gap-0.5 rounded-xl border-2 px-1 py-2 text-[12px] font-semibold transition ${
                      actif ? "border-primary-green bg-primary-green text-white" : dispo ? "border-gray-200 text-black/70 hover:border-gray-300" : "border-dashed border-gray-200 text-black/25 cursor-not-allowed"
                    }`}
                  >
                    <Icone className="h-5 w-5" />
                    {label}
                    <span className={`text-[10px] font-medium notranslate ${actif ? "text-white/85" : "text-black/45"}`}>
                      {!dispo ? "Indisponible" : prix ? `+${cdf(prix)}` : "Gratuit"}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-black/55">
              {modalite === "entrepot" && zone.nom_entrepot
                ? <>Retrait à <strong>{zone.nom_entrepot}</strong>{zone.adresse_entrepot ? ` — ${zone.adresse_entrepot}` : ""}</>
                : MODALITES.find((m) => m.id === modalite)?.aide}
            </p>
            {adresseRequise && (
              <div>
                <label htmlFor="adresse-livraison" className="mb-1 block text-[12px] font-medium">Adresse de livraison à {zone.ville} *</label>
                <textarea
                  id="adresse-livraison"
                  rows={2}
                  value={adresse}
                  onChange={(e) => setAdresse(e.target.value)}
                  placeholder="Quartier, avenue, numéro, point de repère…"
                  className={`block w-full rounded-lg border-0 px-3 py-2 text-[13px] shadow-sm ring-1 ring-inset outline-none focus:ring-2 focus:ring-primary-green ${adresse.trim() ? "ring-gray-300" : "ring-amber-400"}`}
                />
              </div>
            )}
          </Etape>

          {/* 3. Service */}
          <Etape n={3} titre="Quel service ?" fait={!!service}>
            {zone.services.length === 0 ? (
              <p className="rounded-lg bg-amber-50 p-3 text-[12px] text-amber-800">Aucun service de livraison ne dessert {zone.ville} pour le moment.</p>
            ) : (
              <div className="space-y-1.5" role="radiogroup">
                {zone.services.map((s) => {
                  const actif = service === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="radio"
                      aria-checked={actif}
                      onClick={() => setService(s.id)}
                      className={`flex w-full items-start gap-2.5 rounded-xl border-2 p-2.5 text-left transition ${actif ? "border-primary-green bg-primary-green/5" : "border-gray-200 hover:border-gray-300"}`}
                    >
                      <span className={`mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border-2 ${actif ? "border-primary-green bg-primary-green ring-2 ring-inset ring-white" : "border-gray-300"}`} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1 text-[12px] font-semibold">
                            {/express/i.test(s.type) && <BoltIcon className="h-3.5 w-3.5 text-amber-500" />}
                            {s.type}
                          </span>
                          <span className={`shrink-0 text-[11px] font-semibold notranslate ${s.frais_livraison > 0 ? "text-black/70" : "text-secondary-green"}`}>
                            {s.frais_livraison > 0 ? `+${cdf(s.frais_livraison)}` : "Sans supplément"}
                          </span>
                        </span>
                        {s.description && <span className="block text-[11px] text-black/55">{String(s.description).trim()}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </Etape>
        </>
      )}

      {/* Montants (devis serveur) */}
      <section className="space-y-2 rounded-xl bg-gray-50 p-4 text-[13px]">
        <div className="flex justify-between">
          <span className="text-black/70">Sous-total ({devis?.lignes.length ?? items.length} article{(devis?.lignes.length ?? items.length) > 1 ? "s" : ""})</span>
          <Montant valeur={devis?.sous_total} />
        </div>
        <div className="flex justify-between">
          <span className="text-black/70">Transport</span>
          {zone && devis?.livraison.disponible ? <Montant valeur={devis.livraison.frais} /> : <span className="text-[12px] text-black/40">{zone ? "—" : "Choisissez la ville"}</span>}
        </div>
        {devis && devis.livraison.disponible && <TransportDetail devis={devis} compact />}
        {devis && zone && !devis.livraison.disponible && devis.livraison.motif_indisponible && service && (
          <p className="text-[11px] text-red-600">{devis.livraison.motif_indisponible}</p>
        )}
        <div className="flex items-baseline justify-between border-t border-dashed border-gray-300 pt-2">
          <span className="font-semibold">Total à payer</span>
          <span className="text-[18px] text-primary-green"><Montant valeur={devis?.total} gras /></span>
        </div>
        {devise === "USD" && devis && (
          <div className="text-right text-[10px] text-black/50 notranslate">≈ {formatDevise(devis.total_cdf, "CDF")} · 1 USD = {devis.taux_change} CDF</div>
        )}
      </section>

      <div className="space-y-2">
        <button
          type="button"
          onClick={() => { setRequeteFigee(requete); setOuvert(true); }}
          disabled={!peutContinuer}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary-green py-3.5 text-[14px] font-semibold text-white shadow-sm transition hover:bg-secondary-green disabled:cursor-not-allowed disabled:bg-gray-300"
        >
          <LockClosedIcon className="h-4 w-4" /> Passer à la caisse
        </button>
        {raisonBlocage && <p className="text-center text-[11px] text-black/50">{raisonBlocage}</p>}
      </div>

      <div className="space-y-2">
        <p className="text-center text-[11px] text-black/50">Paiement mobile money accepté</p>
        <div className="grid grid-cols-4 gap-2">
          {LOGOS.map((l) => (
            <div key={l.alt} className="h-10 overflow-hidden rounded-md">
              <CustomImage src={l.src} alt={l.alt} className="h-full w-full object-contain" width={200} height={200} />
            </div>
          ))}
        </div>
      </div>

      {!isAuthenticated && (
        <Link href="/login" className="block text-center text-[12px] text-primary-green underline">
          Déjà un compte ? Connectez-vous pour suivre vos commandes
        </Link>
      )}
      <Link href="/shop" className="block text-center text-[13px] font-semibold text-secondary-green">
        ← Continuer vos achats
      </Link>
    </div>
  );
};

export default CartSummary;
