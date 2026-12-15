"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BuildingLibraryIcon, CheckCircleIcon, ClockIcon, XCircleIcon, PauseCircleIcon } from "@heroicons/react/24/outline";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { demanderBanque, resetDemandeStatus, suivreDemandeBanque, resetSuivi } from "@/lib/redux/slices/bankSlice";
import { Bouton, Alerte, dateFr } from "@/components/Banque/ui";

const champ = "mt-1 w-full rounded-lg border-0 px-3 py-2.5 text-[14px] ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-primary-green";
const vide = { bank: "", email: "", phone: "", description: "" };
const ETAPES = [["en_attente", "Demande reçue"], ["examen", "Examen par KivuGreen"], ["active", "Compte créé, PIN par SMS"]];
const ICONES: Record<string, any> = { en_attente: ClockIcon, active: CheckCircleIcon, rejetee: XCircleIcon, inactive: PauseCircleIcon };

function Suivi({ s }: { s: any }) {
  const Icone = ICONES[s.statut] || ClockIcon;
  const ton = s.statut === "active" ? "text-emerald-700 bg-emerald-50" : s.statut === "rejetee" ? "text-rose-700 bg-rose-50" : s.statut === "inactive" ? "text-slate-700 bg-slate-100" : "text-amber-700 bg-amber-50";
  const niveau = s.statut === "active" ? 3 : s.statut === "en_attente" ? 2 : 1;
  return (
    <div className="rounded-2xl border border-slate-200 p-4">
      <div className="flex items-start gap-3">
        <div className={`rounded-xl p-2 ${ton}`}><Icone className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-slate-900">{s.bank}</p>
          <p className="text-[12.5px] text-slate-500">Référence {s.reference} · envoyée le {dateFr(s.date_demande)}</p>
          <p className="mt-1 text-[13px] text-slate-700">{s.message}</p>
        </div>
      </div>
      {s.statut !== "rejetee" && s.statut !== "inactive" ? (
        <ol className="mt-4 grid grid-cols-3 gap-2">
          {ETAPES.map(([id, l], i) => (
            <li key={id} className="text-center">
              <div className={`h-1.5 rounded-full ${i < niveau ? "bg-primary-green" : "bg-slate-200"}`} />
              <p className={`mt-1.5 text-[11.5px] ${i < niveau ? "font-semibold text-slate-800" : "text-slate-400"}`}>{l}</p>
            </li>
          ))}
        </ol>
      ) : null}
      {s.motif_rejet ? <div className="mt-3"><Alerte ton="rouge" titre="Motif">{s.motif_rejet} Vous pouvez envoyer une nouvelle demande.</Alerte></div> : null}
      {s.compte_cree ? <div className="mt-3"><Link href="/espace-banque" className="text-[13px] font-semibold text-primary-green hover:underline">Se connecter à l’espace banque →</Link></div> : null}
    </div>
  );
}

/**
 * Demande publique de partenariat bancaire (POST /banks/bank/demande) et
 * suivi (GET /banks/bank/demande/suivi, e-mail + téléphone). La validation
 * et la création du compte se font côté administration KivuGreen.
 */
const Page = () => {
  const dispatch = useAppDispatch();
  const { demandeStatus, demandeMessage, demandeResultat, suivi, suiviStatus, suiviErreur } = useAppSelector((s) => s.bank);
  const [form, setForm] = useState(vide);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [recherche, setRecherche] = useState({ email: "", phone: "" });

  useEffect(() => () => { dispatch(resetDemandeStatus()); dispatch(resetSuivi()); }, [dispatch]);

  const maj = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [e.target.name]: e.target.value });
  const envoyer = (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (form.bank.trim().length < 2) err.bank = "Indiquez le nom de l’établissement.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) err.email = "Adresse e-mail invalide.";
    if (form.phone.replace(/\D/g, "").length < 9) err.phone = "Numéro de téléphone invalide.";
    setErreurs(err);
    if (!Object.keys(err).length) dispatch(demanderBanque(form));
  };
  const envoyee = demandeStatus === "succeeded" && demandeResultat;

  return (
    <main className="section-container min-h-screen bg-slate-50 p-4 md:p-10 lg:px-20">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-green text-white"><BuildingLibraryIcon className="h-6 w-6" /></div>
          <div>
            <h1 className="text-[22px] font-bold text-slate-900">Devenir banque partenaire</h1>
            <p className="text-[13px] text-slate-500">Financez les coopératives agricoles et leurs membres à partir de données vérifiées.</p>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-5">
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-3">
            {envoyee ? (
              <div className="space-y-4">
                <Alerte ton="vert" titre="Demande envoyée">Conservez votre référence : vous pourrez suivre l’avancement avec votre e-mail et votre téléphone.</Alerte>
                <Suivi s={demandeResultat} />
                <Bouton onClick={() => { dispatch(resetDemandeStatus()); setForm(vide); }}>Nouvelle demande</Bouton>
              </div>
            ) : (
              <form onSubmit={envoyer} className="space-y-4" noValidate>
                <h2 className="text-[15px] font-semibold text-slate-900">Demande de partenariat</h2>
                <label className="block text-[13px] font-medium text-slate-700">Nom de l’établissement *
                  <input name="bank" value={form.bank} onChange={maj} className={champ} placeholder="Ex. Banque Commerciale du Kivu" />
                  {erreurs.bank ? <span className="text-[12px] text-rose-600">{erreurs.bank}</span> : null}
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-[13px] font-medium text-slate-700">E-mail du service crédit *
                    <input name="email" type="email" value={form.email} onChange={maj} className={champ} placeholder="credit@banque.cd" />
                    {erreurs.email ? <span className="text-[12px] text-rose-600">{erreurs.email}</span> : null}
                  </label>
                  <label className="block text-[13px] font-medium text-slate-700">Téléphone *
                    <input name="phone" type="tel" value={form.phone} onChange={maj} className={champ} placeholder="0810000000" />
                    {erreurs.phone ? <span className="text-[12px] text-rose-600">{erreurs.phone}</span> : <span className="text-[11.5px] text-slate-400">Le code PIN de connexion sera envoyé à ce numéro.</span>}
                  </label>
                </div>
                <label className="block text-[13px] font-medium text-slate-700">Présentation (facultatif)
                  <textarea name="description" rows={4} value={form.description} onChange={maj} className={champ} placeholder="Agrément, zones couvertes, produits de crédit agricole…" />
                </label>
                {demandeStatus === "failed" ? <Alerte ton="rouge">{demandeMessage}</Alerte> : null}
                <Bouton type="submit" variante="primaire" className="w-full py-2.5" disabled={demandeStatus === "loading"}>{demandeStatus === "loading" ? "Envoi…" : "Envoyer la demande"}</Bouton>
              </form>
            )}
          </section>

          <aside className="space-y-6 lg:col-span-2">
            <section id="suivi" className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-[15px] font-semibold text-slate-900">Suivre ma demande</h2>
              <p className="mt-1 text-[12.5px] text-slate-500">Saisissez l’e-mail et le téléphone utilisés pour la demande.</p>
              <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); dispatch(suivreDemandeBanque(recherche)); }}>
                <input aria-label="E-mail de la demande" type="email" value={recherche.email} onChange={(e) => setRecherche({ ...recherche, email: e.target.value })} className={champ} placeholder="E-mail" />
                <input aria-label="Téléphone de la demande" type="tel" value={recherche.phone} onChange={(e) => setRecherche({ ...recherche, phone: e.target.value })} className={champ} placeholder="Téléphone" />
                <Bouton type="submit" className="w-full" disabled={!recherche.email.trim() || !recherche.phone.trim() || suiviStatus === "loading"}>{suiviStatus === "loading" ? "Recherche…" : "Voir l’avancement"}</Bouton>
              </form>
              <div className="mt-4">
                {suiviStatus === "failed" ? <Alerte ton="ambre">{suiviErreur}</Alerte> : null}
                {suivi ? <Suivi s={suivi} /> : null}
              </div>
            </section>
            <section className="rounded-3xl border border-slate-200 bg-white p-6 text-[13px] text-slate-600 shadow-sm">
              <h2 className="text-[15px] font-semibold text-slate-900">Comment ça marche</h2>
              <ol className="mt-3 list-decimal space-y-1.5 pl-5">
                <li>Vous envoyez la demande ; elle est examinée par l’équipe KivuGreen.</li>
                <li>À la validation, un compte est créé et un code PIN est envoyé par SMS.</li>
                <li>Vous vous connectez à l’<Link href="/espace-banque" className="font-semibold text-primary-green hover:underline">espace banque</Link> pour traiter les dossiers.</li>
              </ol>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
};

export default Page;
