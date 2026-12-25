"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CheckCircleIcon, DevicePhoneMobileIcon, PhoneIcon } from "@heroicons/react/24/outline";
import { Champ, champ } from "@/components/Annonces/champs";
import { Alerte, Bouton, dateFr } from "@/components/Banque/ui";
import { prixFr } from "@/lib/annonces";
import { Commande, lieuVendeur, payerCommande, suivreCommande } from "@/lib/semences";
import { analyserTelephone, OPERATEURS } from "@/utils/mobileMoney";

const INTERVALLE_MS = 5000, DUREE_SUIVI_MS = 4 * 60 * 1000;

function Paiement({ c, onMaj }: { c: Commande; onMaj: () => Promise<Commande | null> }) {
  const [numero, setNumero] = useState("");
  const [attente, setAttente] = useState(c.paiement === "en_attente");
  const [long, setLong] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const tel = analyserTelephone(numero);

  useEffect(() => {
    if (!attente) return;
    let actif = true, minuterie: ReturnType<typeof setTimeout>;
    const debut = Date.now();
    const boucle = async () => {
      const x = await onMaj();
      if (!actif || (x && x.statut !== "a_payer")) return;
      if (x?.paiement === "echoue") { setAttente(false); setErreur("Le paiement n'a pas abouti. Vérifiez votre solde ou essayez un autre numéro."); return; }
      if (Date.now() - debut > DUREE_SUIVI_MS) { setAttente(false); setLong(true); return; }
      minuterie = setTimeout(boucle, INTERVALLE_MS);
    };
    minuterie = setTimeout(boucle, 2000);
    return () => { actif = false; clearTimeout(minuterie); };
  }, [attente, onMaj]);

  const payer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (envoi) return;
    if (!tel.valide) return setErreur(tel.motif || "Numéro mobile money invalide.");
    setEnvoi(true); setErreur(""); setLong(false);
    try { await payerCommande(c.reference, numero); setAttente(true); } catch (x: any) { setErreur(x.message); if (x.code === 409) onMaj(); } finally { setEnvoi(false); }
  };
  if (attente) return (
    <div className="py-4 text-center" role="status">
      <DevicePhoneMobileIcon className="mx-auto h-14 w-14 animate-pulse text-primary-green" />
      <p className="mt-3 text-[20px] font-bold text-slate-900">Validez sur votre téléphone</p>
      <p className="mx-auto mt-1 max-w-sm text-[15px] text-slate-600">Entrez votre code mobile money dans le message reçu.</p>
      <button type="button" onClick={() => setAttente(false)} className="mt-4 text-[14px] font-semibold text-slate-600 hover:underline">Rien reçu ? Changer de numéro</button>
    </div>
  );
  return (
    <form onSubmit={payer} className="space-y-4">
      {long ? <Alerte titre="Paiement pas encore confirmé">Si votre compte a été débité, ne payez pas une deuxième fois : la commande se met à jour dès la confirmation de l&apos;opérateur. <button type="button" className="font-semibold underline" onClick={() => { setLong(false); setAttente(true); }}>Vérifier de nouveau</button></Alerte> : null}
      <Champ label="Numéro mobile money qui paie" aide={tel.valide && tel.operateur ? `${OPERATEURS[tel.operateur].service} (${OPERATEURS[tel.operateur].nom})` : "Vodacom, Airtel, Orange ou Africell"}><input className={champ} type="tel" value={numero} onChange={(e) => { setNumero(e.target.value); setErreur(""); }} placeholder="0991234567" /></Champ>
      {erreur ? <Alerte ton="rouge">{erreur}</Alerte> : null}
      <Bouton type="submit" variante="primaire" className="w-full py-3.5 text-[15px]" disabled={envoi}>{envoi ? "Envoi de la demande…" : `Payer ${prixFr(c.total, c.devise)}`}</Bouton>
    </form>
  );
}

/** Paiement puis suivi d'une commande, avec sa seule référence (achat possible sans compte). */
export default function Page() {
  const { reference } = useParams() as { reference: string };
  const [c, setC] = useState<Commande | null>(null);
  const [erreur, setErreur] = useState("");
  const charger = useCallback(async () => { try { const x = await suivreCommande(reference); setC(x); setErreur(""); return x; } catch (e: any) { setErreur(e.message); return null; } }, [reference]);
  useEffect(() => { document.title = "Ma commande | HewAgri"; charger(); }, [charger]);

  if (!c) return (
    <main className="section-container flex min-h-[50vh] flex-col items-center justify-center gap-4 p-5 text-center">
      {erreur ? <><p className="text-[18px] font-semibold text-slate-900">{erreur}</p><button onClick={charger} className="rounded-xl bg-primary-green px-4 py-2.5 text-[14px] font-semibold text-white">Réessayer</button></> : <span className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-100 border-t-primary-green" aria-label="Chargement" />}
    </main>
  );
  const v = c.semencier;
  return (
    <main className="w-full bg-slate-50 pb-16">
      <div className="section-container grid items-start gap-6 px-5 pt-8 md:px-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:px-20">
        <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h1 className="text-[24px] font-bold text-slate-900">Commande <span className="notranslate">{c.reference}</span></h1><p className="text-[14px] text-slate-500">Passée le {dateFr(c.createdAt, true)}</p></div>
            <span className={`rounded-lg px-3 py-1.5 text-[13.5px] font-bold ${c.statut === "a_payer" ? "bg-amber-100 text-amber-900" : c.statut === "annulee" ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-900"}`}>{c.libelle_statut}</span>
          </div>
          {c.motif_annulation ? <div className="mt-4"><Alerte ton="rouge" titre="Commande annulée">{c.motif_annulation}</Alerte></div> : null}
          <ul className="mt-5 divide-y divide-slate-100">{c.lignes.map((l) => <li key={l.id} className="flex justify-between gap-4 py-3 text-[14.5px]"><span><b className="font-semibold text-slate-900">{l.nom}</b><br /><span className="text-slate-500">{l.qte} × {l.conditionnement}{l.numero_lot ? `, lot ${l.numero_lot}` : ""}</span></span><span className="notranslate font-semibold tabular-nums text-slate-900">{prixFr(l.total, c.devise)}</span></li>)}</ul>
          <p className="flex justify-between border-t border-slate-200 pt-4 text-[17px] font-bold text-slate-900"><span>Total</span><span className="notranslate tabular-nums">{prixFr(c.total, c.devise)}</span></p>
          <p className="mt-4 text-[14px] text-slate-600">{c.remise === "livraison" ? `Livraison : ${c.adresse}` : "Retrait chez le vendeur"}</p>
        </section>
        <aside className="space-y-5">
          <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
            {c.statut === "a_payer" ? <><h2 className="mb-4 text-[18px] font-bold text-slate-900">Payer par mobile money</h2><Paiement c={c} onMaj={charger} /></>
              : c.statut === "annulee" ? <p className="text-[15px] text-slate-700">Cette commande ne sera pas livrée. Une question ? <Link href="/contact" className="font-semibold text-primary-green underline">Contactez-nous</Link>.</p>
                : <div className="text-center" role="status"><CheckCircleIcon className="mx-auto h-14 w-14 text-emerald-600" /><p className="mt-2 text-[19px] font-bold text-slate-900">Paiement reçu</p><p className="mt-1 text-[14.5px] text-slate-600">{c.statut === "livree" ? "Votre commande vous a été remise." : "Le vendeur prépare votre commande et vous appelle."}</p></div>}
          </section>
          {v ? <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200"><p className="text-[13px] text-slate-500">Vendeur</p><p className="text-[16px] font-bold text-slate-900">{v.nom}</p><p className="text-[14px] text-slate-600">{lieuVendeur(v)}</p>{c.statut !== "a_payer" && v.phone ? <a href={`tel:${v.phone}`} className="mt-3 inline-flex items-center gap-2 text-[15px] font-semibold text-primary-green"><PhoneIcon className="h-4 w-4" /><span className="notranslate">{v.phone}</span></a> : null}</section> : null}
          <p className="px-1 text-[13.5px] text-slate-500">Gardez la référence ou l&apos;adresse de cette page pour suivre votre commande.</p>
        </aside>
      </div>
    </main>
  );
}
