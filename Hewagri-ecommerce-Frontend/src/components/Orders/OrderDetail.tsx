"use client";

import { CustomImage } from "@/components/shared";
import { baseUrl } from "@/constants";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import {
  chargerDocument,
  COULEURS_STATUT,
  dateHeure,
  dateLongue,
  DocumentCommande,
  LIBELLE_STATUT_LIVRAISON,
  montant,
} from "@/lib/commandes";
import { retryOrder } from "@/lib/redux/slices/orderSlice";
import { resolveImageUrl } from "@/utils";
import {
  ArrowLeftIcon,
  ArrowPathIcon,
  BanknotesIcon,
  CheckIcon,
  ClipboardDocumentIcon,
  DocumentTextIcon,
  MapPinIcon,
  SunIcon,
  TruckIcon,
  UserIcon,
  XCircleIcon,
} from "@heroicons/react/24/solid";
import axios from "axios";
import Link from "next/link";
import React, { useCallback, useEffect, useState } from "react";
import TransportLignes from "./TransportLignes";
import { kgTexte, quantiteTexte, SacBande } from "../Produit/Emballage";

const ETAPES = [
  { etape: 1, libelle: "Commandée" },
  { etape: 2, libelle: "Payée" },
  { etape: 3, libelle: "En livraison" },
  { etape: 4, libelle: "Livrée" },
];

/** Confirmation de réception par le client (code de remise reçu par SMS). */
const ConfirmationReception = ({ transaction, onDone }: { transaction: string; onDone: () => void }) => {
  const [code, setCode] = useState("");
  const [anomalie, setAnomalie] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  const confirmer = async (signaler: boolean) => {
    if (!code.trim()) return setMessage({ ok: false, texte: "Entrez le code de remise reçu par SMS." });
    setEnvoi(true);
    setMessage(null);
    try {
      await axios.put(`${baseUrl}/api/livraisons/${transaction}/ouverture`, {
        code_remise: code.trim(),
        anomalie: signaler ? anomalie.trim() || "Anomalie signalée" : undefined,
      });
      setMessage({ ok: true, texte: "Merci ! Réception enregistrée." });
      onDone();
    } catch (e: any) {
      const d = e?.response?.data;
      setMessage({ ok: false, texte: (typeof d?.data === "string" && d.data) || "Code de remise invalide." });
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border-2 border-primary-green/30 bg-primary-green/5 p-5">
      <div className="font-semibold text-primary-green">Votre colis vous a été remis</div>
      <p className="text-[13px] text-black/70">Confirmez la réception avec le code reçu par SMS. Signalez tout article manquant ou abîmé.</p>
      <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code de remise (SMS)" className="w-full rounded-lg border-0 px-3 py-2.5 text-[13px] ring-1 ring-gray-300 outline-none focus:ring-2 focus:ring-primary-green" />
      <textarea value={anomalie} onChange={(e) => setAnomalie(e.target.value)} placeholder="Anomalie éventuelle (facultatif)" rows={2} className="w-full rounded-lg border-0 px-3 py-2 text-[13px] ring-1 ring-gray-300 outline-none focus:ring-2 focus:ring-primary-green" />
      <div className="grid grid-cols-2 gap-2">
        <button disabled={envoi} onClick={() => confirmer(false)} className="rounded-lg bg-primary-green py-2.5 text-[13px] font-semibold text-white hover:bg-secondary-green disabled:opacity-50">Reçu, tout va bien</button>
        <button disabled={envoi} onClick={() => confirmer(true)} className="rounded-lg bg-red-600 py-2.5 text-[13px] font-semibold text-white hover:bg-red-700 disabled:opacity-50">Signaler un problème</button>
      </div>
      {message && <p className={`text-[12px] ${message.ok ? "text-primary-green" : "text-red-600"}`}>{message.texte}</p>}
    </div>
  );
};

const Carte = ({ titre, Icone, children }: { titre: string; Icone: typeof UserIcon; children: React.ReactNode }) => (
  <div className="rounded-2xl border border-black/10 bg-white p-5">
    <div className="mb-3 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-black/50">
      <Icone className="h-4 w-4 text-primary-green" /> {titre}
    </div>
    <div className="space-y-1 text-[13px]">{children}</div>
  </div>
);

const OrderDetail = ({ transaction }: { transaction: string }) => {
  const dispatch = useAppDispatch();
  const { isAuthenticated } = useAppSelector((s) => s.auth);
  const [doc, setDoc] = useState<DocumentCommande | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [relance, setRelance] = useState<string | null>(null);
  const [copie, setCopie] = useState(false);

  const charger = useCallback(() => {
    chargerDocument(transaction)
      .then((d) => { setDoc(d); setErreur(null); })
      .catch((e) => setErreur(e?.response?.status === 404 ? "Cette commande est introuvable." : "Impossible de charger la commande."));
  }, [transaction]);

  useEffect(() => { charger(); }, [charger]);

  const repayer = async () => {
    setRelance("envoi");
    try {
      await dispatch(retryOrder({ id_transaction: transaction })).unwrap();
      setRelance("Demande de paiement renvoyée : validez-la sur votre téléphone.");
    } catch (e: any) {
      setRelance(typeof e === "string" ? e : "La relance du paiement a échoué.");
    }
  };

  if (erreur) {
    return (
      <div className="section-container p-5 md:px-10 lg:px-20 py-16 text-center space-y-3">
        <XCircleIcon className="mx-auto h-12 w-12 text-red-400" />
        <p className="text-[15px] font-semibold">{erreur}</p>
        <Link href="/orders" className="text-[13px] text-secondary-green underline">Voir mes achats</Link>
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="section-container p-5 md:px-10 lg:px-20 py-8 space-y-4">
        {[0, 1, 2].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-gray-100" />)}
      </div>
    );
  }

  const d = doc.devise;
  const liv = doc.livraison;
  const annulee = doc.statut.code === "annulee";

  return (
    <section className="w-full bg-gray-50/60">
      <div className="section-container space-y-6 p-5 md:px-10 lg:px-20 py-8">
        <Link href="/orders" className="inline-flex items-center gap-1.5 text-[13px] text-black/60 hover:text-primary-green">
          <ArrowLeftIcon className="h-4 w-4" /> Mes achats
        </Link>

        {/* En-tête */}
        <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl bg-white p-5 ring-1 ring-black/5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[20px] font-bold">Commande</h1>
              <button
                onClick={async () => { await navigator.clipboard.writeText(doc.transaction).catch(() => {}); setCopie(true); setTimeout(() => setCopie(false), 1500); }}
                className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-2 py-0.5 font-mono text-[13px] hover:bg-gray-200"
              >
                {doc.transaction} {copie ? <CheckIcon className="h-3.5 w-3.5 text-secondary-green" /> : <ClipboardDocumentIcon className="h-3.5 w-3.5 text-black/40" />}
              </button>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${COULEURS_STATUT[doc.statut.code]}`}>{doc.statut.libelle}</span>
            </div>
            <p className="text-[12px] text-black/55">Passée le {dateHeure(doc.date)} · {doc.totaux.nombre_articles} article{doc.totaux.nombre_articles > 1 ? "s" : ""} · {doc.totaux.poids_total_kg} kg</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/orders/${transaction}/facture`} className="inline-flex items-center gap-1.5 rounded-lg border border-black/10 px-3 py-2 text-[13px] font-medium hover:bg-gray-50">
              <DocumentTextIcon className="h-4 w-4 text-primary-green" /> Facture
            </Link>
            <Link href={`/orders/${transaction}/bon-livraison`} className="inline-flex items-center gap-1.5 rounded-lg border border-black/10 px-3 py-2 text-[13px] font-medium hover:bg-gray-50">
              <TruckIcon className="h-4 w-4 text-primary-green" /> Bon de livraison
            </Link>
            {doc.statut.code === "en_attente_paiement" && isAuthenticated && (
              <button onClick={repayer} disabled={relance === "envoi"} className="inline-flex items-center gap-1.5 rounded-lg bg-primary-green px-3 py-2 text-[13px] font-semibold text-white hover:bg-secondary-green disabled:opacity-50">
                <ArrowPathIcon className={`h-4 w-4 ${relance === "envoi" ? "animate-spin" : ""}`} /> Payer maintenant
              </button>
            )}
          </div>
          {relance && relance !== "envoi" && <p className="w-full text-[12px] text-primary-green">{relance}</p>}
        </div>

        {/* Suivi */}
        {!annulee && (
          <div className="rounded-2xl bg-white p-5 ring-1 ring-black/5">
            <ol className="flex items-center">
              {ETAPES.map((e, i) => {
                const fait = doc.statut.etape >= e.etape;
                return (
                  <li key={e.etape} className={`flex items-center ${i < ETAPES.length - 1 ? "flex-1" : ""}`}>
                    <div className="flex flex-col items-center gap-1.5">
                      <span className={`flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-bold ${fait ? "bg-primary-green text-white" : "bg-gray-100 text-black/35"}`}>
                        {fait ? <CheckIcon className="h-4 w-4" /> : e.etape}
                      </span>
                      <span className={`text-[11px] ${fait ? "font-semibold text-black/80" : "text-black/40"}`}>{e.libelle}</span>
                    </div>
                    {i < ETAPES.length - 1 && <div className={`mx-2 mb-5 h-1 flex-1 rounded ${doc.statut.etape > e.etape ? "bg-primary-green" : "bg-gray-100"}`} />}
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {liv?.statut === "remise" && <ConfirmationReception transaction={transaction} onDone={charger} />}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Articles */}
          <div className="space-y-3 lg:col-span-2">
            {doc.lignes.map((l) => (
              <div key={l.numero} className="flex gap-4 rounded-2xl bg-white p-4 ring-1 ring-black/5">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-gray-100">
                  {l.image && <CustomImage src={resolveImageUrl(l.image)} alt={l.produit} className="h-full w-full object-cover" width={200} height={200} />}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold">{l.produit}</div>
                    <div className="shrink-0 font-bold notranslate">{montant(l.prix_total, d)}</div>
                  </div>
                  <div className="text-[12px] text-black/55">{quantiteTexte(l.qte, l.unite)} × {montant(l.prix_unitaire, d)} · <strong className="text-black/70">{kgTexte(l.poids_kg)}</strong></div>
                  {l.emballage && (
                    <div className="inline-flex items-center gap-1.5 text-[11px] text-black/55">
                      <SacBande couleur={l.emballage.couleur} className="h-4 w-4" />
                      {l.emballage.nom}{l.poids_unitaire_kg ? ` de ${kgTexte(l.poids_unitaire_kg)}` : ""}{l.emballage.dimensions ? ` · ${l.emballage.dimensions}` : ""}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-black/65"><MapPinIcon className="h-3 w-3" />{l.cooperative}{l.origine ? ` · ${l.origine}` : ""}</span>
                    {l.saisons.map((s) => <span key={s} className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-amber-800"><SunIcon className="h-3 w-3" />{s}</span>)}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Récapitulatif */}
          <div className="space-y-4">
            <Carte titre="Montant" Icone={BanknotesIcon}>
              <div className="flex justify-between"><span className="text-black/60">Articles</span><span className="notranslate">{montant(doc.totaux.sous_total, d)}</span></div>
              <div className="flex justify-between"><span className="text-black/60">Transport</span><span className="notranslate">{montant(doc.totaux.frais_livraison, d)}</span></div>
              {liv && liv.detail_frais.length > 0 && <TransportLignes lignes={liv.detail_frais} />}
              <div className="flex items-baseline justify-between border-t border-dashed border-gray-200 pt-2">
                <span className="font-semibold">Total</span>
                <span className="text-[18px] font-bold text-primary-green notranslate">{montant(doc.totaux.total, d)}</span>
              </div>
              <div className="pt-1 text-[12px] text-black/55">
                {doc.paiement.moyen} · {doc.paiement.telephone ?? "—"} · <strong className={doc.paiement.code === "paye" ? "text-green-700" : "text-amber-700"}>{doc.paiement.libelle}</strong>
              </div>
            </Carte>

            <Carte titre="Livraison" Icone={TruckIcon}>
              {liv ? (
                <>
                  <div className="font-semibold">{liv.zone?.ville ?? "—"}{liv.zone?.province ? <span className="font-normal text-black/50"> · {liv.zone.province}</span> : null}</div>
                  <div className="text-black/65">{liv.modalite_libelle}{liv.service ? ` · ${liv.service}` : ""}</div>
                  {liv.modalite === "domicile" && liv.adresse && <div className="text-black/65">{liv.adresse}</div>}
                  {liv.modalite === "entrepot" && liv.zone?.nom_entrepot && <div className="text-black/65">{liv.zone.nom_entrepot}{liv.zone.adresse_entrepot ? ` — ${liv.zone.adresse_entrepot}` : ""}</div>}
                  {liv.delai && <div className="text-[12px] text-black/50">Délai annoncé : {liv.delai.min}–{liv.delai.max} jours</div>}
                  <div className="pt-1"><span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">{LIBELLE_STATUT_LIVRAISON[liv.statut] ?? liv.statut}</span></div>
                  {liv.date_remise && <div className="text-[12px] text-black/50">Remis le {dateLongue(liv.date_remise)}</div>}
                </>
              ) : (
                <div className="text-black/50">Non renseignée.</div>
              )}
            </Carte>

            <Carte titre="Client" Icone={UserIcon}>
              <div className="font-semibold">{doc.client.nom}</div>
              {doc.client.telephone && <div className="text-black/65">{doc.client.telephone}</div>}
              {doc.client.email && <div className="text-black/65">{doc.client.email}</div>}
            </Carte>
          </div>
        </div>
      </div>
    </section>
  );
};

export default OrderDetail;
