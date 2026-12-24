"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircleIcon, DevicePhoneMobileIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { Alerte, Bouton, dateFr } from "@/components/Banque/ui";
import { MonAnnonce, payerVisibilite, prixFr, suivrePaiement, TarifVisibilite } from "@/lib/annonces";
import { analyserTelephone, OPERATEURS } from "@/utils/mobileMoney";
import { Champ, champ } from "./champs";

const INTERVALLE_MS = 5000, DUREE_SUIVI_MS = 4 * 60 * 1000;
type Etape = "choix" | "attente" | "paye" | "echoue" | "long";

/** Choix de la durée de visibilité, paiement mobile, puis suivi jusqu'à la mise en ligne. */
export default function PaiementVisibilite({ annonce, tarifs, telephone, onMaj, onFermer }: {
  annonce: MonAnnonce; tarifs: TarifVisibilite[]; telephone: string; onMaj: (a: MonAnnonce) => void; onFermer: () => void;
}) {
  const [choisi, setChoisi] = useState(tarifs[0]?.id ?? 0);
  const [numero, setNumero] = useState(telephone);
  const [etape, setEtape] = useState<Etape>(annonce.paiement_en_attente ? "attente" : "choix");
  const [reference, setReference] = useState(annonce.paiement_en_attente?.reference ?? "");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const rappel = useRef(onMaj); rappel.current = onMaj;

  const verifier = useCallback(async () => {
    const r = await suivrePaiement(annonce.id, reference);
    if (r.etat === "paye") { rappel.current(r.annonce); setEtape("paye"); }
    if (r.etat === "echoue") { rappel.current(r.annonce); setEtape("echoue"); }
    return r.etat;
  }, [annonce.id, reference]);

  useEffect(() => {
    if (etape !== "attente" || !reference) return;
    let actif = true, minuterie: ReturnType<typeof setTimeout>;
    const debut = Date.now();
    const boucle = async () => {
      const etat = await verifier().catch(() => "en_attente");
      if (!actif || etat !== "en_attente") return;
      if (Date.now() - debut > DUREE_SUIVI_MS) return setEtape("long");
      minuterie = setTimeout(boucle, INTERVALLE_MS);
    };
    minuterie = setTimeout(boucle, 1500);
    return () => { actif = false; clearTimeout(minuterie); };
  }, [etape, reference, verifier]);

  const tel = analyserTelephone(numero);
  const tarif = tarifs.find((t) => t.id === choisi);
  const payer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tarif || envoi) return;
    if (!tel.valide) return setErreur(tel.motif || "Numéro mobile money invalide.");
    setEnvoi(true); setErreur("");
    try { setReference((await payerVisibilite(annonce.id, tarif.id, numero)).reference); setEtape("attente"); }
    catch (x: any) { setErreur(x.message); } finally { setEnvoi(false); }
  };
  const enLigne = annonce.statut === "publiee" || annonce.statut === "conclue";

  if (etape === "paye") return (
    <div className="py-6 text-center" role="status">
      <CheckCircleIcon className="mx-auto h-14 w-14 text-emerald-600" />
      <p className="mt-3 text-[20px] font-bold text-slate-900">{annonce.statut === "suspendue" ? "Paiement reçu" : "Votre annonce est en ligne"}</p>
      <p className="mt-1 text-[15px] text-slate-600">Visible jusqu&apos;au {dateFr(annonce.date_expiration)}.</p>
      <Bouton variante="primaire" className="mt-6 px-5 py-3 text-[15px]" onClick={onFermer}>Voir mes annonces</Bouton>
    </div>
  );
  if (etape === "attente") return (
    <div className="py-6 text-center" role="status">
      <DevicePhoneMobileIcon className="mx-auto h-14 w-14 animate-pulse text-primary-green" />
      <p className="mt-3 text-[20px] font-bold text-slate-900">Validez sur votre téléphone</p>
      <p className="mx-auto mt-1 max-w-sm text-[15px] text-slate-600">Entrez votre code mobile money dans le message reçu. L&apos;annonce est publiée dès que le paiement est confirmé.</p>
      <p className="notranslate mt-4 text-[13px] text-slate-400">Référence {reference}</p>
      <button type="button" onClick={() => setEtape("choix")} className="mt-3 text-[14px] font-semibold text-slate-600 hover:underline">Rien reçu ? Changer de numéro</button>
    </div>
  );
  if (etape === "long") return (
    <div className="space-y-4 py-4 text-center">
      <p className="text-[18px] font-bold text-slate-900">Paiement pas encore confirmé</p>
      <p className="text-[15px] text-slate-600">Si votre compte a été débité, l&apos;annonce sera publiée dès la confirmation de l&apos;opérateur. Vous pouvez fermer cette fenêtre.</p>
      <div className="flex flex-wrap justify-center gap-3"><Bouton variante="primaire" onClick={() => setEtape("attente")}>Vérifier de nouveau</Bouton><Bouton onClick={() => setEtape("choix")}>Payer autrement</Bouton></div>
    </div>
  );

  return (
    <form onSubmit={payer} className="space-y-5">
      {etape === "echoue" ? <Alerte ton="rouge" titre="Le paiement n'a pas abouti">Vérifiez votre solde ou essayez un autre numéro.</Alerte> : null}
      {!tarifs.length ? <Alerte ton="ambre" titre="Publication bientôt disponible">Les prix de visibilité ne sont pas encore fixés par HewAgri. Votre annonce est enregistrée : revenez la publier plus tard.</Alerte> : (
        <>
          <fieldset>
            <legend className="mb-3 text-[14px] font-semibold text-slate-800">{enLigne ? "Prolonger la visibilité de" : "Durée de visibilité"}</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {tarifs.map((t) => (
                <label key={t.id} className={`cursor-pointer rounded-xl p-4 text-center ring-inset transition focus-within:ring-2 focus-within:ring-primary-green ${choisi === t.id ? "bg-emerald-50 ring-2 ring-primary-green" : "ring-1 ring-slate-300 hover:bg-slate-50"}`}>
                  <input type="radio" name="duree" className="sr-only" checked={choisi === t.id} onChange={() => setChoisi(t.id)} />
                  <span className="block text-[14px] font-medium text-slate-600">{t.mois} mois</span>
                  <span className="notranslate mt-0.5 block text-[19px] font-bold tabular-nums text-slate-900">{prixFr(t.prix, t.devise)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <Champ label="Numéro mobile money qui paie" aide={tel.valide && tel.operateur ? `${OPERATEURS[tel.operateur].service} (${OPERATEURS[tel.operateur].nom})` : "Vodacom, Airtel, Orange ou Africell"}><input className={champ} type="tel" inputMode="tel" value={numero} onChange={(e) => { setNumero(e.target.value); setErreur(""); }} placeholder="0991234567" /></Champ>
          {erreur ? <p className="flex items-start gap-2 text-[14px] font-medium text-red-700" role="alert"><ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />{erreur}</p> : null}
          <Bouton type="submit" variante="primaire" className="w-full py-3.5 text-[15px]" disabled={envoi || !tarif}>{envoi ? "Envoi de la demande…" : tarif ? `Payer ${prixFr(tarif.prix, tarif.devise)}` : "Choisir une durée"}</Bouton>
        </>
      )}
    </form>
  );
}
