"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BuildingLibraryIcon, LockClosedIcon, ShieldCheckIcon, ChartBarIcon, QrCodeIcon } from "@heroicons/react/24/outline";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { loginBanque, resetAuthStatus } from "@/lib/redux/slices/authSlice";
import { Bouton, Alerte } from "./ui";

const champ = "w-full rounded-lg border-0 px-3 py-2.5 text-[14px] ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-primary-green";

/** Connexion d'une banque partenaire (identifiant + code PIN reçu par SMS). */
export function ConnexionBanque() {
  const dispatch = useAppDispatch();
  const { loading } = useAppSelector((s) => s.auth);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [erreur, setErreur] = useState("");
  const [voirPin, setVoirPin] = useState(false);

  // L'état d'authentification partagé ne doit pas garder l'erreur d'une autre page.
  useEffect(() => { dispatch(resetAuthStatus()); }, [dispatch]);

  const connecter = (e: React.FormEvent) => {
    e.preventDefault();
    setErreur("");
    dispatch(loginBanque({ identifiant: phone.trim(), pin: password }))
      .unwrap()
      .catch((r: any) => { setErreur(r?.message || "Connexion impossible."); dispatch(resetAuthStatus()); });
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-2">
      <div className="rounded-3xl bg-gradient-to-br from-primary-green to-emerald-900 p-8 text-white">
        <BuildingLibraryIcon className="h-10 w-10 opacity-90" />
        <h1 className="mt-4 text-2xl font-bold">Espace banque partenaire</h1>
        <p className="mt-2 text-[14px] text-white/80">Recevez les demandes de crédit des coopératives et de leurs membres, analysez leur cash flow et décidez en ligne.</p>
        <ul className="mt-6 space-y-3 text-[13.5px]">
          {[[ChartBarIcon, "Cash flow bancable et DSCR calculés à partir des livraisons et dépenses réelles"], [QrCodeIcon, "Scan des cartes coopérative et agriculteur"], [ShieldCheckIcon, "Seuls les dossiers adressés à votre banque vous sont visibles"]].map(([I, t], i) => {
            const Icone = I as any;
            return <li key={i} className="flex gap-3"><Icone className="h-5 w-5 shrink-0 text-emerald-200" /><span>{t as string}</span></li>;
          })}
        </ul>
      </div>
      <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Connexion</h2>
        <p className="mt-1 text-[13px] text-slate-500">Utilisez le téléphone ou l’e-mail de la banque et le code PIN reçu par SMS à la validation du partenariat.</p>
        <form className="mt-6 space-y-4" onSubmit={connecter}>
          <label className="block text-[13px] font-medium text-slate-700">Téléphone ou e-mail
            <input className={`${champ} mt-1`} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="username" placeholder="0810000000 ou credit@banque.cd" />
          </label>
          <label className="block text-[13px] font-medium text-slate-700">Code PIN
            <span className="relative mt-1 block">
              <input className={`${champ} pr-20 tracking-widest`} type={voirPin ? "text" : "password"} inputMode="numeric" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" placeholder="••••••" />
              <button type="button" onClick={() => setVoirPin((v) => !v)} className="absolute inset-y-0 right-2 my-auto h-7 rounded-md px-2 text-[12px] font-semibold text-slate-500 hover:bg-slate-100">{voirPin ? "Masquer" : "Afficher"}</button>
            </span>
            <span className="mt-1 block text-[12px] font-normal text-slate-500">Code à 6 chiffres reçu par SMS à la validation du partenariat.</span>
          </label>
          {erreur ? <Alerte ton="rouge">{erreur}</Alerte> : null}
          <Bouton type="submit" variante="primaire" className="w-full py-2.5" disabled={loading || !phone.trim() || !password}>
            <LockClosedIcon className="h-4 w-4" />{loading ? "Connexion…" : "Se connecter"}
          </Bouton>
        </form>
        <div className="mt-6 space-y-2 border-t border-slate-100 pt-5 text-[13px] text-slate-600">
          <p>Votre établissement n’est pas encore partenaire ? <Link href="/devenir-banque-partenaire" className="font-semibold text-primary-green hover:underline">Devenir banque partenaire</Link></p>
          <p>Demande déjà envoyée ? <Link href="/devenir-banque-partenaire#suivi" className="font-semibold text-primary-green hover:underline">Suivre ma demande</Link></p>
        </div>
      </div>
    </div>
  );
}

/** Compte connecté sans banque active : explique pourquoi et quoi faire. */
export function AccesBanqueIndisponible({ moncompte, erreur }: { moncompte: any; erreur: string | null }) {
  const statut = moncompte?.statut;
  const titres: Record<string, string> = { en_attente: "Demande de partenariat en cours d’examen", inactive: "Accès banque suspendu", rejetee: "Demande de partenariat non retenue" };
  return (
    <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <BuildingLibraryIcon className="mx-auto h-10 w-10 text-slate-400" />
      <h1 className="mt-3 text-xl font-bold text-slate-900">{moncompte ? titres[statut] || "Accès non actif" : "Aucune banque associée à ce compte"}</h1>
      <p className="mt-2 text-[13.5px] text-slate-600">
        {moncompte
          ? moncompte.message_acces || erreur
          : "Ce compte n’est rattaché à aucune banque partenaire. Connectez-vous avec le compte reçu à la validation du partenariat, ou faites une demande."}
      </p>
      {moncompte ? <p className="mt-3 text-[12.5px] text-slate-500">{moncompte.bank} · référence {moncompte.reference}</p> : null}
      {statut === "rejetee" && moncompte?.motif_rejet ? <div className="mt-4 text-left"><Alerte ton="rouge" titre="Motif">{moncompte.motif_rejet}</Alerte></div> : null}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/devenir-banque-partenaire#suivi" className="rounded-lg px-3 py-2 text-[13px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50">Suivre une demande</Link>
        {!moncompte || statut === "rejetee" ? <Link href="/devenir-banque-partenaire" className="rounded-lg bg-primary-green px-3 py-2 text-[13px] font-semibold text-white hover:bg-emerald-800">Faire une demande</Link> : null}
      </div>
    </div>
  );
}
