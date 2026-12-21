"use client";

import { useAppDispatch } from "@/lib/hook";
import { clearCart } from "@/lib/redux/slices/cartSlice";
import { createOrder } from "@/lib/redux/slices/orderSlice";
import { analyserTelephone, OPERATEURS } from "@/utils/mobileMoney";
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  CheckIcon,
  ClipboardDocumentIcon,
  DevicePhoneMobileIcon,
  ExclamationTriangleIcon,
  LockClosedIcon,
  MapPinIcon,
  TruckIcon,
  XCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/solid";
import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";
import TransportDetail from "./TransportDetail";
import { kgTexte, quantiteTexte } from "../Produit/Emballage";
import { cdfVersDevise, formatDevise, RequeteDevis, useDevisCommande } from "./useDevisCommande";

const MODALITES: Record<string, string> = {
  entrepot: "Retrait à l'entrepôt",
  proximite: "Point de retrait de proximité",
  domicile: "Livraison à domicile",
};

const ETAPES = ["Paiement", "Vérification", "Confirmation"];

interface Props {
  open: boolean;
  onClose: () => void;
  requete: RequeteDevis;
  isAuthenticated: boolean;
  userPhone?: string;
}

const champ =
  "block w-full rounded-lg border-0 py-2.5 px-3 text-[13px] text-dark shadow-sm ring-1 ring-inset ring-gray-300 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-primary-green outline-none";

function BadgeOperateur({ telephone }: { telephone: string }) {
  const r = analyserTelephone(telephone);
  if (!r.valide || !r.operateur) return null;
  const o = OPERATEURS[r.operateur];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white ${o.couleur}`}>
      {o.service}
    </span>
  );
}

const CheckoutDialog = ({ open, onClose, requete, isAuthenticated, userPhone }: Props) => {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const [etape, setEtape] = useState(0);
  const [guestNom, setGuestNom] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [autreNumero, setAutreNumero] = useState(false);
  const [numeroSaisi, setNumeroSaisi] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreurEnvoi, setErreurEnvoi] = useState<string | null>(null);
  const [resultat, setResultat] = useState<any>(null);
  const [copie, setCopie] = useState(false);

  // Réinitialise le parcours à chaque ouverture (sauf après succès).
  useEffect(() => {
    if (open && !resultat) {
      setEtape(0);
      setErreurEnvoi(null);
    }
  }, [open, resultat]);

  const numeroParDefaut = isAuthenticated ? userPhone || "" : guestPhone;
  const analyseDefaut = analyserTelephone(numeroParDefaut);
  // Un numéro de compte invalide ne peut pas être débité : on impose alors un autre numéro.
  const doitSaisir = autreNumero || !analyseDefaut.valide;
  const numeroPaiement = doitSaisir ? numeroSaisi : numeroParDefaut;
  const analysePaiement = analyserTelephone(numeroPaiement);
  const analyseContact = analyserTelephone(guestPhone);

  const coordonneesOk = isAuthenticated || (guestNom.trim().length >= 2 && analyseContact.valide);
  const emailOk = !guestEmail.trim() || /^\S+@\S+\.\S+$/.test(guestEmail.trim());
  const etape1Ok = coordonneesOk && emailOk && analysePaiement.valide;

  // Devis final (avec le numéro) : uniquement à l'étape de vérification.
  const requeteFinale = useMemo<RequeteDevis | null>(
    () => (open && etape === 1 ? { ...requete, payament_phone: analysePaiement.normalise ?? numeroPaiement } : null),
    [open, etape, requete, analysePaiement.normalise, numeroPaiement]
  );
  const { devis, chargement, erreur } = useDevisCommande(requeteFinale, 0);

  const confirmer = async () => {
    if (!devis?.peut_payer || envoi) return;
    setEnvoi(true);
    setErreurEnvoi(null);
    const corps: any = {
      shipped_to: requete.shipped_to || "",
      payament_phone: analysePaiement.normalise,
      currency_payement: requete.currency_payement,
      type_livraison: requete.type_livraison,
      services: requete.services,
      choix_transporteurs: requete.choix_transporteurs,
      id_zone: requete.id_zone,
      mode_livraison: requete.mode_livraison,
      items: requete.items.map(({ id_produit, qte }) => ({ id_produit, qte })),
    };
    if (!isAuthenticated) {
      corps.guest_nom = guestNom.trim();
      corps.guest_phone = analyseContact.normalise;
      corps.guest_email = guestEmail.trim() || undefined;
    }
    try {
      const reponse: any = await dispatch(createOrder(corps)).unwrap();
      const data = reponse?.data ?? {};
      setResultat({ ...data, montant: devis.total, devise: devis.devise, telephone: analysePaiement.normalise, operateur: analysePaiement.operateur });
      dispatch(clearCart());
      setEtape(2);
    } catch (e: any) {
      setErreurEnvoi(typeof e === "string" ? e : e?.message || "La création de la commande a échoué.");
    } finally {
      setEnvoi(false);
    }
  };

  const fermer = () => {
    if (envoi) return;
    onClose();
    if (resultat) {
      setResultat(null);
      setEtape(0);
    }
  };

  const suivreCommande = () => {
    const ref = resultat?.id_transaction;
    fermer();
    router.push(!isAuthenticated && ref ? `/orders/${ref}` : "/orders");
  };

  const copierReference = async () => {
    try {
      await navigator.clipboard.writeText(String(resultat?.id_transaction ?? ""));
      setCopie(true);
      setTimeout(() => setCopie(false), 1500);
    } catch {}
  };

  return (
    <Dialog open={open} onClose={fermer} className="relative z-50">
      <DialogBackdrop transition className="fixed inset-0 bg-dark/70 backdrop-blur-sm transition duration-200 data-[closed]:opacity-0" />
      <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <DialogPanel
          transition
          className="relative w-full sm:max-w-xl max-h-[92vh] flex flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl transition duration-200 data-[closed]:translate-y-6 data-[closed]:opacity-0"
        >
          {/* En-tête + progression */}
          <div className="bg-gradient-to-br from-primary-green to-secondary-green px-6 pt-5 pb-6 text-white">
            <div className="flex items-start justify-between">
              <div>
                <DialogTitle className="text-[17px] font-bold">Paiement Mobile Money</DialogTitle>
                <p className="text-[12px] text-white/80">Paiement sécurisé — vous validez avec votre code PIN</p>
              </div>
              <button onClick={fermer} className="rounded-full p-1.5 hover:bg-white/15" aria-label="Fermer">
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
            <ol className="mt-5 flex items-center">
              {ETAPES.map((libelle, i) => (
                <li key={libelle} className={`flex items-center ${i < ETAPES.length - 1 ? "flex-1" : ""}`}>
                  <div className="flex flex-col items-center gap-1">
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-bold transition ${
                        i < etape ? "bg-white text-primary-green" : i === etape ? "bg-white text-primary-green ring-4 ring-white/30" : "bg-white/25 text-white"
                      }`}
                    >
                      {i < etape ? <CheckIcon className="h-4 w-4" /> : i + 1}
                    </span>
                    <span className={`text-[10px] ${i <= etape ? "text-white" : "text-white/60"}`}>{libelle}</span>
                  </div>
                  {i < ETAPES.length - 1 && <div className={`mx-2 mb-4 h-0.5 flex-1 rounded ${i < etape ? "bg-white" : "bg-white/25"}`} />}
                </li>
              ))}
            </ol>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            <AnimatePresence mode="wait">
              {/* ÉTAPE 1 : coordonnées et numéro à débiter */}
              {etape === 0 && (
                <motion.div key="e1" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-5">
                  {!isAuthenticated && (
                    <section className="space-y-3">
                      <h3 className="text-[13px] font-semibold text-dark">Vos coordonnées</h3>
                      <div>
                        <label htmlFor="guest-nom" className="mb-1 block text-[12px] text-black/70">Nom complet *</label>
                        <input id="guest-nom" value={guestNom} onChange={(e) => setGuestNom(e.target.value)} placeholder="Ex. Alice Mbuyi" className={champ} />
                      </div>
                      <div>
                        <label htmlFor="guest-phone" className="mb-1 flex items-center justify-between text-[12px] text-black/70">
                          <span>Téléphone de contact *</span>
                          <BadgeOperateur telephone={guestPhone} />
                        </label>
                        <input id="guest-phone" type="tel" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} placeholder="0XXXXXXXXX" className={champ} />
                        {guestPhone && !analyseContact.valide && <p className="mt-1 text-[11px] text-red-600">{analyseContact.motif}</p>}
                      </div>
                      <div>
                        <label htmlFor="guest-email" className="mb-1 block text-[12px] text-black/70">Email (optionnel, pour le reçu)</label>
                        <input id="guest-email" type="email" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} placeholder="vous@exemple.com" className={champ} />
                        {!emailOk && <p className="mt-1 text-[11px] text-red-600">Adresse email invalide.</p>}
                      </div>
                    </section>
                  )}

                  <section className="space-y-3">
                    <h3 className="text-[13px] font-semibold text-dark">Numéro à débiter</h3>
                    {analyseDefaut.valide && (
                      <button
                        type="button"
                        onClick={() => setAutreNumero(false)}
                        className={`flex w-full items-center gap-3 rounded-xl border-2 p-3 text-left transition ${!autreNumero ? "border-primary-green bg-primary-green/5" : "border-gray-200 hover:border-gray-300"}`}
                      >
                        <DevicePhoneMobileIcon className="h-6 w-6 shrink-0 text-primary-green" />
                        <div className="flex-1">
                          <div className="text-[13px] font-semibold">{analyseDefaut.normalise}</div>
                          <div className="text-[11px] text-black/60">{isAuthenticated ? "Numéro de votre compte" : "Votre numéro de contact"}</div>
                        </div>
                        <BadgeOperateur telephone={numeroParDefaut} />
                      </button>
                    )}
                    {isAuthenticated && !analyseDefaut.valide && (
                      <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-[12px] text-amber-800">
                        <ExclamationTriangleIcon className="h-4 w-4 shrink-0" />
                        Le numéro de votre compte ({userPhone || "absent"}) n&apos;est pas un numéro mobile money valide. Saisissez le numéro à débiter.
                      </p>
                    )}
                    {analyseDefaut.valide && (
                      <button
                        type="button"
                        onClick={() => setAutreNumero(true)}
                        className={`flex w-full items-center gap-3 rounded-xl border-2 p-3 text-left transition ${autreNumero ? "border-primary-green bg-primary-green/5" : "border-gray-200 hover:border-gray-300"}`}
                      >
                        <DevicePhoneMobileIcon className="h-6 w-6 shrink-0 text-black/40" />
                        <span className="text-[13px] font-semibold">Payer avec un autre numéro</span>
                      </button>
                    )}
                    {doitSaisir && (
                      <div>
                        <div className="relative">
                          <input type="tel" value={numeroSaisi} onChange={(e) => setNumeroSaisi(e.target.value)} placeholder="Numéro mobile money (0XXXXXXXXX)" className={champ} autoFocus />
                          <div className="absolute right-2 top-1/2 -translate-y-1/2"><BadgeOperateur telephone={numeroSaisi} /></div>
                        </div>
                        {numeroSaisi && !analysePaiement.valide && <p className="mt-1 text-[11px] text-red-600">{analysePaiement.motif}</p>}
                      </div>
                    )}
                  </section>
                </motion.div>
              )}

              {/* ÉTAPE 2 : vérification ligne à ligne (devis serveur) */}
              {etape === 1 && (
                <motion.div key="e2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-5">
                  {(chargement || !devis) && !erreur ? (
                    <div className="space-y-3">
                      {[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-gray-100" />)}
                    </div>
                  ) : erreur ? (
                    <p className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-[12px] text-red-700">
                      <XCircleIcon className="h-4 w-4 shrink-0" /> {erreur}
                    </p>
                  ) : devis && (
                    <>
                      <section>
                        <h3 className="mb-2 text-[13px] font-semibold text-dark">Articles ({devis.lignes.length})</h3>
                        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
                          {devis.lignes.map((l) => (
                            <li key={l.id_produit} className="flex items-start justify-between gap-3 p-3">
                              <div className="min-w-0">
                                <div className="truncate text-[13px] font-semibold">{l.produit}</div>
                                <div className="truncate text-[11px] text-black/50">{l.cooperative}{l.origine ? ` · ${l.origine}` : ""}</div>
                                {l.delai_libelle && (
                                  <div className="text-[11px] text-primary-green">
                                    Livraison : {l.delai_libelle}{l.transporteur ? ` · ${l.transporteur}` : ""}
                                  </div>
                                )}
                                <div className="text-[11px] text-black/70 notranslate">
                                  {quantiteTexte(l.qte, l.unite)} ({kgTexte(l.poids_kg)}) × {formatDevise(cdfVersDevise(l.prix_unitaire_cdf, devis), devis.devise)}
                                  {l.prix_modifie && <span className="ml-1 rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800">prix mis à jour</span>}
                                </div>
                              </div>
                              <div className="shrink-0 text-[13px] font-semibold notranslate">{formatDevise(l.total, devis.devise)}</div>
                            </li>
                          ))}
                        </ul>
                      </section>

                      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="rounded-xl bg-gray-50 p-3">
                          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-black/50"><TruckIcon className="h-3.5 w-3.5" /> Livraison</div>
                          <div className="text-[13px] font-semibold">{devis.livraison.zone?.ville ?? "—"}{devis.livraison.zone?.province ? <span className="font-normal text-black/50"> · {devis.livraison.zone.province}</span> : null}</div>
                          <div className="text-[11px] text-black/60">{MODALITES[devis.livraison.modalite]} · {devis.livraison.methode?.type ?? "—"}</div>
                          {devis.livraison.modalite === "entrepot" && devis.livraison.zone?.nom_entrepot && (
                            <div className="mt-1 flex items-start gap-1 text-[11px] text-black/70"><MapPinIcon className="mt-0.5 h-3 w-3 shrink-0" />{devis.livraison.zone.nom_entrepot}{devis.livraison.zone.adresse_entrepot ? ` — ${devis.livraison.zone.adresse_entrepot}` : ""}</div>
                          )}
                          {requete.shipped_to && devis.livraison.adresse_requise && (
                            <div className="mt-1 flex items-start gap-1 text-[11px] text-black/70"><MapPinIcon className="mt-0.5 h-3 w-3 shrink-0" />{requete.shipped_to}</div>
                          )}
                        </div>
                        <div className="rounded-xl bg-gray-50 p-3">
                          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-black/50"><DevicePhoneMobileIcon className="h-3.5 w-3.5" /> Paiement</div>
                          <div className="flex items-center gap-2 text-[13px] font-semibold">{analysePaiement.normalise}<BadgeOperateur telephone={numeroPaiement} /></div>
                          <div className="text-[11px] text-black/60">Devise : {devis.devise}</div>
                          {!isAuthenticated && <div className="text-[11px] text-black/60">Client : {guestNom}</div>}
                        </div>
                      </section>

                      <section className="space-y-1.5 rounded-xl border border-gray-200 p-4 text-[13px]">
                        <div className="flex justify-between"><span className="text-black/70">Sous-total articles</span><span className="notranslate">{formatDevise(devis.sous_total, devis.devise)}</span></div>
                        <div className="flex justify-between"><span className="text-black/70">Transport</span><span className="notranslate">{formatDevise(devis.livraison.frais, devis.devise)}</span></div>
                        <TransportDetail devis={devis} compact />
                        <div className="flex items-baseline justify-between border-t border-dashed border-gray-300 pt-2">
                          <span className="font-semibold">Total à débiter</span>
                          <span className="text-[18px] font-bold text-primary-green notranslate">{formatDevise(devis.total, devis.devise)}</span>
                        </div>
                        {devis.devise === "USD" && <div className="text-right text-[10px] text-black/50 notranslate">≈ {formatDevise(devis.total_cdf, "CDF")} au taux de {devis.taux_change} CDF/USD</div>}
                      </section>

                      {devis.alertes.length > 0 && (
                        <ul className="space-y-2">
                          {devis.alertes.map((a, i) => (
                            <li key={i} className={`flex items-start gap-2 rounded-lg p-2.5 text-[12px] ${a.niveau === "erreur" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>
                              {a.niveau === "erreur" ? <XCircleIcon className="h-4 w-4 shrink-0" /> : <ExclamationTriangleIcon className="h-4 w-4 shrink-0" />}
                              {a.message}
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                  {erreurEnvoi && (
                    <p className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-[12px] text-red-700">
                      <XCircleIcon className="h-4 w-4 shrink-0" /> {erreurEnvoi}
                    </p>
                  )}
                </motion.div>
              )}

              {/* ÉTAPE 3 : demande de paiement envoyée */}
              {etape === 2 && resultat && (
                <motion.div key="e3" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="space-y-5 text-center">
                  <CheckCircleIcon className="mx-auto h-16 w-16 text-secondary-green" />
                  <div>
                    <h3 className="text-[17px] font-bold">Commande enregistrée</h3>
                    <p className="mt-1 text-[13px] text-black/70">
                      Une demande de paiement de <strong className="notranslate">{formatDevise(resultat.montant, resultat.devise)}</strong> a été envoyée au{" "}
                      <strong>{resultat.telephone}</strong>.
                    </p>
                  </div>
                  <div className="rounded-xl bg-primary-green/5 p-4 text-left text-[13px]">
                    <div className="mb-2 flex items-center gap-2 font-semibold text-primary-green"><LockClosedIcon className="h-4 w-4" /> Dernière étape, sur votre téléphone</div>
                    <ol className="list-decimal space-y-1 pl-5 text-black/75">
                      <li>Attendez la notification {resultat.operateur ? OPERATEURS[resultat.operateur as keyof typeof OPERATEURS].service : "mobile money"}.</li>
                      <li>Vérifiez le montant, puis saisissez votre code PIN.</li>
                      <li>Le statut de la commande se met à jour automatiquement.</li>
                    </ol>
                  </div>
                  {resultat.id_transaction ? (
                    <button onClick={copierReference} className="mx-auto flex items-center gap-2 rounded-lg border border-dashed border-gray-300 px-4 py-2 text-[12px] hover:bg-gray-50">
                      <span className="text-black/60">Référence :</span>
                      <span className="font-mono font-semibold">{resultat.id_transaction}</span>
                      {copie ? <CheckIcon className="h-4 w-4 text-secondary-green" /> : <ClipboardDocumentIcon className="h-4 w-4 text-black/40" />}
                    </button>
                  ) : (
                    <p className="rounded-lg bg-amber-50 p-3 text-[12px] text-amber-800">
                      La commande a été reçue mais la demande de paiement n&apos;a pas pu être confirmée. Consultez vos commandes pour relancer le paiement.
                    </p>
                  )}
                  {Array.isArray(resultat.c_nottreated) && resultat.c_nottreated.length > 0 && (
                    <p className="rounded-lg bg-red-50 p-3 text-left text-[12px] text-red-700">
                      {resultat.c_nottreated.length} article(s) n&apos;ont pas pu être commandés (stock modifié entre-temps). Ils ne vous sont pas facturés.
                    </p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 border-t border-gray-100 bg-gray-50/60 px-6 py-4">
            {etape === 0 && (
              <>
                <button onClick={fermer} className="rounded-lg px-4 py-2.5 text-[13px] font-medium text-black/60 hover:bg-gray-100">Annuler</button>
                <button
                  onClick={() => setEtape(1)}
                  disabled={!etape1Ok}
                  className="ml-auto rounded-lg bg-primary-green px-5 py-2.5 text-[13px] font-semibold text-white transition hover:bg-secondary-green disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Vérifier la commande
                </button>
              </>
            )}
            {etape === 1 && (
              <>
                <button onClick={() => setEtape(0)} disabled={envoi} className="flex items-center gap-1 rounded-lg px-4 py-2.5 text-[13px] font-medium text-black/60 hover:bg-gray-100">
                  <ArrowLeftIcon className="h-4 w-4" /> Retour
                </button>
                <button
                  onClick={confirmer}
                  disabled={!devis?.peut_payer || chargement || envoi}
                  className="ml-auto flex items-center gap-2 rounded-lg bg-primary-green px-5 py-2.5 text-[13px] font-semibold text-white transition hover:bg-secondary-green disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {envoi ? (
                    <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Envoi…</>
                  ) : (
                    <><LockClosedIcon className="h-4 w-4" /> Payer {devis ? formatDevise(devis.total, devis.devise) : ""}</>
                  )}
                </button>
              </>
            )}
            {etape === 2 && (
              <>
                <button onClick={() => { fermer(); router.push("/shop"); }} className="rounded-lg px-4 py-2.5 text-[13px] font-medium text-black/60 hover:bg-gray-100">Continuer mes achats</button>
                <button onClick={suivreCommande} className="ml-auto rounded-lg bg-primary-green px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-secondary-green">Suivre ma commande</button>
              </>
            )}
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
};

export default CheckoutDialog;
