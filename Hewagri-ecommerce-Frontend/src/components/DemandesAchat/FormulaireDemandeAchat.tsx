"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import axios from "axios";
import {
  BanknotesIcon,
  CalendarDaysIcon,
  CheckCircleIcon,
  CheckIcon,
  CubeIcon,
  ExclamationTriangleIcon,
  LockClosedIcon,
  MagnifyingGlassIcon,
  MegaphoneIcon,
  PencilSquareIcon,
  ScaleIcon,
  TruckIcon,
} from "@heroicons/react/24/outline";
import { resolveImageUrl } from "@/utils/resolveImageUrl";
import { api, argent, jourDans, messageErreur, quantite, References } from "./commun";

const BROUILLON = "hewagri_brouillon_demande_achat";

const VIDE = {
  id_produit: "",
  produit: "",
  description: "",
  quantite: "",
  unite: "kg",
  prix_unitaire: "",
  devise: "USD",
  conditions_livraison: "entrepot_kivugreen",
  lieu_livraison: "",
  id_zone: "",
  adresse_livraison: "",
  date_livraison: "",
  conditions_paiement: "livraison",
  acompte_pct: "30",
  delai_paiement_jours: "30",
  modes_paiement: ["mobile_money"] as string[],
  date_limite: "",
};
type Champs = typeof VIDE;

const champ =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-[15px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-green focus:ring-4 focus:ring-emerald-100";
const etiquette = "mb-1.5 block text-[14px] font-semibold text-slate-800";
const suffixe = "flex items-center rounded-r-xl border border-l-0 border-slate-300 bg-slate-50 px-3 text-[15px] font-semibold text-slate-800 outline-none focus:border-primary-green";

const DUREES = [3, 7, 14, 30];

const AIDE_LIVRAISON: Record<string, string> = {
  livre_adresse: "La coopérative ou son transporteur livre chez vous.",
  entrepot_kivugreen: "Vous récupérez la marchandise à l'entrepôt KivuGreen.",
  enlevement: "Vous venez chercher la marchandise au centre de la coopérative.",
};
const AIDE_PAIEMENT: Record<string, string> = {
  commande: "Vous payez tout dès que vous retenez une offre.",
  livraison: "Vous payez tout à la réception de la marchandise.",
  acompte: "Une partie à la commande, le reste à la livraison.",
  terme: "Vous payez quelques jours après la livraison.",
};

const nb = (v: string) => Number(String(v).replace(/\s/g, "").replace(",", "."));
const sansAccents = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Contrôles avant envoi (le serveur refait les mêmes). Renvoie l'étape fautive. */
const verifier = (f: Champs): { etape: number; message: string } | null => {
  if (!f.id_produit && f.produit.trim().length < 2) return { etape: 1, message: "Choisissez un produit du catalogue ou précisez le produit recherché." };
  if (!(nb(f.quantite) > 0)) return { etape: 2, message: "Indiquez la quantité souhaitée." };
  if (!(nb(f.prix_unitaire) > 0)) return { etape: 2, message: "Indiquez le prix unitaire que vous proposez." };
  if (f.lieu_livraison.trim().length < 2) return { etape: 3, message: "Indiquez la ville de livraison." };
  if (f.conditions_livraison === "livre_adresse" && f.adresse_livraison.trim().length < 5) return { etape: 3, message: "Indiquez l'adresse de livraison (quartier, avenue, repère)." };
  if (f.conditions_paiement === "acompte" && !(nb(f.acompte_pct) >= 5 && nb(f.acompte_pct) <= 95)) return { etape: 4, message: "L'acompte doit être entre 5 et 95 %." };
  if (f.conditions_paiement === "terme" && !(nb(f.delai_paiement_jours) >= 1 && nb(f.delai_paiement_jours) <= 180)) return { etape: 4, message: "Le délai de paiement doit être entre 1 et 180 jours." };
  if (!f.modes_paiement.length) return { etape: 4, message: "Choisissez au moins un mode de paiement." };
  if (!f.date_limite) return { etape: 5, message: "Choisissez jusqu'à quand les coopératives peuvent répondre." };
  if (f.date_livraison && f.date_livraison < f.date_limite) return { etape: 3, message: "La date de livraison souhaitée doit venir après la date limite des offres." };
  return null;
};

const Etape = ({ n, titre, sousTitre, Icone, children, erreur }: { n: number; titre: string; sousTitre: string; Icone: any; children: React.ReactNode; erreur?: boolean }) => (
  <section id={`etape-${n}`} className={`scroll-mt-28 rounded-2xl bg-white p-5 shadow-sm md:p-6 ${erreur ? "ring-2 ring-red-300" : "ring-1 ring-slate-200"}`}>
    <header className="mb-5 flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-primary-green"><Icone className="h-5 w-5" /></span>
      <div className="min-w-0">
        <p className="text-[12px] font-bold uppercase tracking-wider text-slate-400">Étape {n} sur 5</p>
        <h2 className="text-[17px] font-bold text-slate-900">{titre}</h2>
        <p className="text-[13.5px] text-slate-500">{sousTitre}</p>
      </div>
    </header>
    {children}
  </section>
);

/** Carte à choix unique (conditions de livraison / de paiement). */
const Choix = ({ actif, titre, aide, onClick }: { actif: boolean; titre: string; aide?: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} aria-pressed={actif}
    className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition ${actif ? "border-primary-green bg-emerald-50/60 ring-2 ring-emerald-100" : "border-slate-200 bg-white hover:border-slate-300"}`}>
    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${actif ? "border-primary-green bg-primary-green" : "border-slate-300"}`}>
      {actif && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
    </span>
    <span className="min-w-0">
      <span className="block text-[14.5px] font-semibold text-slate-900">{titre}</span>
      {aide && <span className="mt-0.5 block text-[13px] leading-snug text-slate-500">{aide}</span>}
    </span>
  </button>
);

/**
 * Formulaire « Nouvelle demande d'achat » (e-commerce) : produit du catalogue
 * ou autre, quantité, prix unitaire, conditions de livraison et de paiement,
 * moyens de paiement, date limite des offres. Backend : controller.demandesachat.ts.
 */
export default function FormulaireDemandeAchat({ refs, connecte, onPubliee }: { refs: References; connecte: boolean; onPubliee: (d: any) => void }) {
  const [f, setF] = useState<Champs>(() => ({ ...VIDE, date_limite: jourDans(7) }));
  const [recherche, setRecherche] = useState("");
  const [autre, setAutre] = useState(false);
  const [autreVille, setAutreVille] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<{ etape: number; message: string } | null>(null);
  const [restaure, setRestaure] = useState(false);

  // Brouillon : la saisie survit à la connexion (« Se connecter pour publier »).
  useEffect(() => {
    try {
      const b = JSON.parse(localStorage.getItem(BROUILLON) || "null");
      if (b && typeof b === "object" && (b.produit || b.quantite || b.prix_unitaire)) {
        setF((x) => ({ ...x, ...b, date_limite: b.date_limite && b.date_limite >= jourDans(0) ? b.date_limite : jourDans(7) }));
        if (!b.id_produit && b.produit) setAutre(true);
        if (!b.id_zone && b.lieu_livraison) setAutreVille(true);
        setRestaure(true);
      }
    } catch { /* brouillon illisible : ignoré */ }
  }, []);
  useEffect(() => {
    const t = setTimeout(() => { try { localStorage.setItem(BROUILLON, JSON.stringify(f)); } catch { /* stockage plein */ } }, 400);
    return () => clearTimeout(t);
  }, [f]);

  const maj = (v: Partial<Champs>) => { setF((x) => ({ ...x, ...v })); setErreur(null); };
  const repartir = () => { localStorage.removeItem(BROUILLON); setF({ ...VIDE, date_limite: jourDans(7) }); setAutre(false); setAutreVille(false); setRestaure(false); };

  const produitChoisi = refs.produits.find((p) => String(p.id) === f.id_produit) || null;
  const produits = useMemo(() => {
    const q = sansAccents(recherche.trim());
    const liste = q ? refs.produits.filter((p) => sansAccents(p.produit).includes(q)) : refs.produits;
    // Le produit choisi reste visible même s'il n'est pas dans les 12 premiers.
    const premiers = liste.slice(0, 12);
    return produitChoisi && !premiers.some((p) => p.id === produitChoisi.id) ? [produitChoisi, ...premiers.slice(0, 11)] : premiers;
  }, [recherche, refs.produits, produitChoisi]);

  const libUnite = refs.unites[f.unite] || f.unite;
  const total = nb(f.quantite) > 0 && nb(f.prix_unitaire) > 0 ? nb(f.quantite) * nb(f.prix_unitaire) : 0;
  const nomProduit = produitChoisi?.produit || f.produit.trim();
  const zoneChoisie = refs.zones.find((z) => String(z.id) === f.id_zone);

  const choisirVille = (valeur: string) => {
    if (valeur === "autre") { setAutreVille(true); maj({ id_zone: "", lieu_livraison: "" }); return; }
    const z = refs.zones.find((x) => String(x.id) === valeur);
    setAutreVille(false);
    maj({ id_zone: valeur, lieu_livraison: z?.ville || "" });
  };

  const publier = async () => {
    const e = verifier(f);
    if (e) {
      setErreur(e);
      document.getElementById(`etape-${e.etape}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    setEnvoi(true);
    try {
      const { data } = await axios.post(api("/demande"), {
        ...f,
        id_produit: f.id_produit || null,
        id_zone: f.id_zone || null,
        date_livraison: f.date_livraison || null,
      });
      repartir();
      onPubliee(data.data);
    } catch (err: any) {
      setErreur({ etape: 0, message: messageErreur(err, "La demande n'a pas pu être publiée. Réessayez.") });
    } finally {
      setEnvoi(false);
    }
  };

  const recap: [string, string][] = [
    ["Quantité", nb(f.quantite) > 0 ? quantite(f.quantite, libUnite) : "—"],
    ["Prix proposé", nb(f.prix_unitaire) > 0 ? `${argent(f.prix_unitaire, f.devise)} / ${libUnite}` : "—"],
    ["Livraison", `${refs.conditions_livraison[f.conditions_livraison] || ""}${f.lieu_livraison ? ` · ${f.lieu_livraison}` : ""}`],
    ["Paiement", `${refs.conditions_paiement[f.conditions_paiement] || ""}${f.conditions_paiement === "acompte" ? ` (${f.acompte_pct} %)` : f.conditions_paiement === "terme" ? ` (${f.delai_paiement_jours} j)` : ""}`],
    ["Moyens", f.modes_paiement.map((m) => refs.modes_paiement[m]).join(", ") || "—"],
    ["Offres jusqu'au", f.date_limite ? new Date(`${f.date_limite}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "—"],
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-5">
        {restaure && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50 px-4 py-3 text-[13.5px] text-blue-900 ring-1 ring-blue-200">
            <span>Nous avons gardé votre saisie précédente.</span>
            <button type="button" className="font-semibold underline" onClick={repartir}>Repartir de zéro</button>
          </div>
        )}

        <Etape n={1} titre="Quel produit cherchez-vous ?" sousTitre="Choisissez dans le catalogue HewAgri ou décrivez un autre produit." Icone={CubeIcon} erreur={erreur?.etape === 1}>
          {!autre ? (
            <>
              <div className="relative">
                <MagnifyingGlassIcon className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher : maïs, haricot, café…" className={`${champ} pl-11`} aria-label="Rechercher un produit" />
              </div>
              <div className="mt-4 grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 sm:grid-cols-3 xl:grid-cols-4">
                {produits.map((p) => {
                  const actif = String(p.id) === f.id_produit;
                  return (
                    <button key={p.id} type="button" onClick={() => maj({ id_produit: actif ? "" : String(p.id), produit: actif ? "" : p.produit })} aria-pressed={actif}
                      className={`flex items-center gap-2.5 rounded-xl border p-2 text-left transition ${actif ? "border-primary-green bg-emerald-50 ring-2 ring-emerald-100" : "border-slate-200 bg-white hover:border-slate-300"}`}>
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                        {p.image ? <img src={resolveImageUrl(p.image)} alt="" className="h-full w-full object-cover" loading="lazy" /> : <CubeIcon className="h-5 w-5 text-slate-400" />}
                      </span>
                      <span className="line-clamp-2 min-w-0 flex-1 text-[13.5px] font-semibold leading-tight text-slate-800">{p.produit}</span>
                      {actif && <CheckCircleIcon className="h-5 w-5 shrink-0 text-primary-green" />}
                    </button>
                  );
                })}
              </div>
              {!produits.length && <p className="mt-3 text-[14px] text-slate-500">Aucun produit du catalogue ne correspond à « {recherche} ».</p>}
              <button type="button" onClick={() => { setAutre(true); maj({ id_produit: "", produit: recherche.trim() }); }}
                className="mt-4 inline-flex items-center gap-2 text-left text-[14px] font-semibold text-primary-green hover:underline">
                <PencilSquareIcon className="h-4 w-4 shrink-0" /> Mon produit n&apos;est pas dans la liste : je le précise
              </button>
            </>
          ) : (
            <>
              <label className={etiquette} htmlFor="da-produit">Produit recherché</label>
              <input id="da-produit" value={f.produit} onChange={(e) => maj({ produit: e.target.value })} maxLength={160} placeholder="Ex. : sorgho rouge, pommes de terre…" className={champ} />
              <button type="button" onClick={() => { setAutre(false); maj({ produit: "" }); }} className="mt-3 text-[14px] font-semibold text-primary-green hover:underline">
                ← Choisir plutôt dans le catalogue
              </button>
            </>
          )}
          <label className={`${etiquette} mt-5`} htmlFor="da-desc">Précisions sur la qualité <span className="font-normal text-slate-400">(facultatif)</span></label>
          <textarea id="da-desc" value={f.description} onChange={(e) => maj({ description: e.target.value })} maxLength={500} rows={2}
            placeholder="Variété, calibre, taux d'humidité, emballage, certification bio…" className={`${champ} resize-y`} />
        </Etape>

        <Etape n={2} titre="Quantité et prix" sousTitre="Le prix que vous proposez ; les coopératives peuvent faire une contre-offre." Icone={ScaleIcon} erreur={erreur?.etape === 2}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={etiquette} htmlFor="da-qte">Quantité</label>
              <div className="flex">
                <input id="da-qte" inputMode="decimal" value={f.quantite} onChange={(e) => maj({ quantite: e.target.value.replace(/[^\d.,\s]/g, "") })} placeholder="Ex. : 500" className={`${champ} min-w-0 rounded-r-none`} />
                <select value={f.unite} onChange={(e) => maj({ unite: e.target.value })} aria-label="Unité" className={suffixe}>
                  {Object.entries(refs.unites).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className={etiquette} htmlFor="da-prix">Prix unitaire proposé</label>
              <div className="flex">
                <input id="da-prix" inputMode="decimal" value={f.prix_unitaire} onChange={(e) => maj({ prix_unitaire: e.target.value.replace(/[^\d.,\s]/g, "") })} placeholder={`Prix par ${libUnite}`} className={`${champ} min-w-0 rounded-r-none`} />
                <select value={f.devise} onChange={(e) => maj({ devise: e.target.value })} aria-label="Devise" className={suffixe}>
                  {refs.devises.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200">
            <span className="text-[14px] text-slate-600">Budget estimé</span>
            <span className="text-right text-[18px] font-bold text-slate-900">{total ? argent(total, f.devise) : "—"}</span>
          </div>
        </Etape>

        <Etape n={3} titre="Livraison" sousTitre="Où et comment vous souhaitez recevoir la marchandise." Icone={TruckIcon} erreur={erreur?.etape === 3}>
          <div className="grid gap-2.5 md:grid-cols-3">
            {Object.entries(refs.conditions_livraison).map(([v, l]) => (
              <Choix key={v} actif={f.conditions_livraison === v} titre={l} aide={AIDE_LIVRAISON[v]} onClick={() => maj({ conditions_livraison: v })} />
            ))}
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className={etiquette} htmlFor="da-ville">Ville de livraison</label>
              <select id="da-ville" value={autreVille ? "autre" : f.id_zone} onChange={(e) => choisirVille(e.target.value)} className={champ}>
                <option value="" disabled>Choisir une ville</option>
                {refs.zones.map((z) => <option key={z.id} value={z.id}>{z.ville}{z.province ? ` (${z.province})` : ""}</option>)}
                <option value="autre">Autre ville…</option>
              </select>
              {autreVille && (
                <input value={f.lieu_livraison} onChange={(e) => maj({ lieu_livraison: e.target.value })} maxLength={120} placeholder="Nom de la ville ou de la cité" className={`${champ} mt-2`} aria-label="Autre ville" />
              )}
              {f.conditions_livraison === "entrepot_kivugreen" && zoneChoisie && !zoneChoisie.est_entrepot && (
                <p className="mt-1.5 text-[12.5px] text-amber-700">Pas encore d&apos;entrepôt KivuGreen à {zoneChoisie.ville} : la coopérative vous proposera un point de retrait.</p>
              )}
            </div>
            <div>
              <label className={etiquette} htmlFor="da-date-liv">Livraison souhaitée <span className="font-normal text-slate-400">(facultatif)</span></label>
              <input id="da-date-liv" type="date" value={f.date_livraison} min={f.date_limite || jourDans(0)} onChange={(e) => maj({ date_livraison: e.target.value })} className={champ} />
            </div>
          </div>
          {f.conditions_livraison === "livre_adresse" && (
            <div className="mt-4">
              <label className={etiquette} htmlFor="da-adresse">Adresse de livraison</label>
              <input id="da-adresse" value={f.adresse_livraison} onChange={(e) => maj({ adresse_livraison: e.target.value })} maxLength={255} placeholder="Quartier, avenue, numéro, point de repère" className={champ} />
              <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-slate-500"><LockClosedIcon className="h-3.5 w-3.5 shrink-0" /> Visible uniquement par la coopérative dont vous retenez l&apos;offre.</p>
            </div>
          )}
        </Etape>

        <Etape n={4} titre="Paiement" sousTitre="Quand et comment vous comptez payer la coopérative." Icone={BanknotesIcon} erreur={erreur?.etape === 4}>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {Object.entries(refs.conditions_paiement).map(([v, l]) => (
              <Choix key={v} actif={f.conditions_paiement === v} titre={l} aide={AIDE_PAIEMENT[v]} onClick={() => maj({ conditions_paiement: v })} />
            ))}
          </div>
          {f.conditions_paiement === "acompte" && (
            <div className="mt-4 max-w-xs">
              <label className={etiquette} htmlFor="da-acompte">Acompte à la commande</label>
              <div className="flex">
                <input id="da-acompte" inputMode="numeric" value={f.acompte_pct} onChange={(e) => maj({ acompte_pct: e.target.value.replace(/\D/g, "").slice(0, 2) })} className={`${champ} min-w-0 rounded-r-none`} />
                <span className={suffixe}>%</span>
              </div>
              {total > 0 && nb(f.acompte_pct) > 0 && <p className="mt-1.5 text-[13px] text-slate-500">Soit environ {argent((total * nb(f.acompte_pct)) / 100, f.devise)} à la commande.</p>}
            </div>
          )}
          {f.conditions_paiement === "terme" && (
            <div className="mt-4 max-w-xs">
              <label className={etiquette} htmlFor="da-terme">Délai de paiement après livraison</label>
              <div className="flex">
                <input id="da-terme" inputMode="numeric" value={f.delai_paiement_jours} onChange={(e) => maj({ delai_paiement_jours: e.target.value.replace(/\D/g, "").slice(0, 3) })} className={`${champ} min-w-0 rounded-r-none`} />
                <span className={suffixe}>jours</span>
              </div>
            </div>
          )}
          <p className={`${etiquette} mt-5`}>Moyens de paiement acceptés</p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(refs.modes_paiement).map(([v, l]) => {
              const actif = f.modes_paiement.includes(v);
              return (
                <button key={v} type="button" aria-pressed={actif} onClick={() => maj({ modes_paiement: actif ? f.modes_paiement.filter((m) => m !== v) : [...f.modes_paiement, v] })}
                  className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[14px] font-semibold transition ${actif ? "border-primary-green bg-primary-green text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"}`}>
                  {actif && <CheckIcon className="h-4 w-4" />} {l}
                </button>
              );
            })}
          </div>
        </Etape>

        <Etape n={5} titre="Validité de la demande" sousTitre="Les coopératives peuvent répondre jusqu'à cette date ; ensuite la demande se ferme." Icone={CalendarDaysIcon} erreur={erreur?.etape === 5}>
          <div className="flex flex-wrap gap-2">
            {DUREES.map((j) => {
              const actif = f.date_limite === jourDans(j);
              return (
                <button key={j} type="button" aria-pressed={actif} onClick={() => maj({ date_limite: jourDans(j) })}
                  className={`rounded-full border px-4 py-2 text-[14px] font-semibold transition ${actif ? "border-primary-green bg-emerald-50 text-primary-green ring-2 ring-emerald-100" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"}`}>
                  {j} jours
                </button>
              );
            })}
          </div>
          <div className="mt-4 max-w-xs">
            <label className={etiquette} htmlFor="da-limite">Ou une date précise</label>
            <input id="da-limite" type="date" value={f.date_limite} min={jourDans(0)} max={jourDans(refs.validite_max_jours)} onChange={(e) => maj({ date_limite: e.target.value })} className={champ} />
          </div>
        </Etape>
      </div>

      <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
          <div className="bg-gradient-to-br from-primary-green to-emerald-800 px-5 py-4 text-white">
            <p className="text-[12px] font-bold uppercase tracking-wider text-emerald-100">Votre demande</p>
            <p className="mt-1 break-words text-[17px] font-bold leading-snug">{nomProduit || "Produit à choisir"}</p>
            <p className="mt-2 break-words text-[26px] font-bold leading-none">{total ? argent(total, f.devise) : "—"}</p>
            <p className="mt-1 text-[12.5px] text-emerald-100">Budget estimé{nb(f.quantite) > 0 ? ` pour ${quantite(f.quantite, libUnite)}` : ""}</p>
          </div>
          <dl className="divide-y divide-slate-100 px-5">
            {recap.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2.5 text-[13.5px]">
                <dt className="shrink-0 text-slate-500">{k}</dt>
                <dd className="min-w-0 break-words text-right font-semibold text-slate-800">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="space-y-3 border-t border-slate-100 p-5">
            {erreur && (
              <p className="flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-[13.5px] text-red-700 ring-1 ring-red-200" role="alert">
                <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" /> {erreur.message}
              </p>
            )}
            {connecte ? (
              <button type="button" onClick={publier} disabled={envoi}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary-green px-5 py-3.5 text-[15px] font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60">
                {envoi ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <MegaphoneIcon className="h-5 w-5" />}
                {envoi ? "Publication…" : "Publier ma demande"}
              </button>
            ) : (
              <Link href="/login?retour=/demandes-achat" className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary-green px-5 py-3.5 text-[15px] font-bold text-white shadow-sm hover:bg-emerald-700">
                <LockClosedIcon className="h-5 w-5" /> Se connecter pour publier
              </Link>
            )}
            <p className="text-center text-[12.5px] leading-relaxed text-slate-500">
              {connecte ? "" : "Votre saisie est gardée pendant la connexion. "}
              Toutes les coopératives HewAgri sont prévenues par WhatsApp ou SMS. Vous comparez leurs offres et choisissez librement.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
