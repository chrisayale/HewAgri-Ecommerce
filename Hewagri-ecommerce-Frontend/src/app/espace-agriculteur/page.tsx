"use client";

import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { loginByCard, loginUser, logout, resetAuthStatus, setStatus } from "@/lib/redux/slices/authSlice";
import { espaceDuCompte, ESPACES, type EspaceCompte } from "@/lib/espaceCompte";
import CardPinLogin from "@/components/Login/CardPinLogin";
import { baseUrl } from "@/constants";
import { resolveImageUrl } from "@/utils";
import axios from "axios";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import {
  BanknotesIcon, BuildingStorefrontIcon, ChevronRightIcon, CreditCardIcon, DevicePhoneMobileIcon,
  IdentificationIcon, LockClosedIcon, MapPinIcon, ReceiptPercentIcon, UserIcon,
} from "@heroicons/react/24/outline";

interface Adhesion {
  id: number;
  est_principale: boolean;
  statut: string;
  __tbl_ecom_cooperative?: { id: number; cooperative: string; sigle?: string; logo?: string; adresse?: string };
}

const champ = "mt-1 w-full rounded-lg border-0 px-3 py-2.5 text-[14px] ring-1 ring-inset ring-black/15 focus:ring-2 focus:ring-primary-green";
const STATUTS_CREDIT: Record<number, string> = { 0: "En attente", 1: "Validé", 2: "En examen", 3: "Rejeté" };

/** Connexion du membre agriculteur : carte + PIN (scan ou saisie) ou téléphone + mot de passe. */
function ConnexionAgriculteur() {
  const dispatch = useAppDispatch();
  const { loading, status } = useAppSelector((s) => s.auth);
  const [mode, setMode] = useState<"carte" | "telephone">("carte");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    if (status === 200) dispatch(resetAuthStatus());
  }, [status, dispatch]);

  // Message précis du serveur (ex. « Carte introuvable. ») plutôt que le statut HTTP.
  const tenter = (action: any) => {
    setErreur("");
    dispatch(action).unwrap().catch((e: any) => {
      setErreur(typeof e?.data === "string" ? e.data : e?.message || "Connexion impossible.");
      dispatch(setStatus(null));
    });
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-2">
      <div className="rounded-3xl bg-gradient-to-br from-primary-green to-emerald-900 p-8 text-white">
        <UserIcon className="h-10 w-10 opacity-90" />
        <h1 className="mt-4 text-2xl font-bold">Espace agriculteur</h1>
        <p className="mt-2 text-[14px] text-white/80">Retrouvez vos coopératives, suivez vos demandes de crédit et vos dépenses d’exploitation.</p>
        <ul className="mt-6 space-y-3 text-[13.5px]">
          {([
            [BuildingStorefrontIcon, "Toutes les coopératives dont vous êtes membre"],
            [BanknotesIcon, "Demandes de crédit auprès des banques partenaires, et leur suivi"],
            [ReceiptPercentIcon, "Dépenses d’exploitation par coopérative"],
          ] as const).map(([Icone, t]) => (
            <li key={t} className="flex gap-3"><Icone className="h-5 w-5 shrink-0 text-emerald-200" /><span>{t}</span></li>
          ))}
        </ul>
      </div>

      <div className="rounded-3xl border border-black/10 bg-white p-6 shadow-sm sm:p-8">
        <h2 className="text-lg font-semibold text-dark">Connexion</h2>
        <p className="mt-1 text-[13px] text-black/55">Avec la carte de membre remise par votre coopérative, ou votre téléphone.</p>

        <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-black/5 p-1 text-[13px] font-semibold">
          {([["carte", CreditCardIcon, "Carte + PIN"], ["telephone", DevicePhoneMobileIcon, "Téléphone"]] as const).map(([m, Icone, l]) => (
            <button key={m} type="button" onClick={() => { setMode(m); setErreur(""); }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${mode === m ? "bg-white text-primary-green shadow-sm" : "text-black/55 hover:text-dark"}`}>
              <Icone className="h-4 w-4" />{l}
            </button>
          ))}
        </div>

        {erreur ? <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-700 ring-1 ring-inset ring-rose-200">{erreur}</p> : null}

        <div className="mt-5">
          {mode === "carte" ? (
            <CardPinLogin loading={!!loading} onSubmit={(v) => tenter(loginByCard(v))} />
          ) : (
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); tenter(loginUser({ phone: phone.trim(), password })); }}>
              <label className="block text-[13px] font-medium text-black/70">Téléphone ou e-mail
                <input className={champ} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="username" placeholder="0810000000" />
              </label>
              <label className="block text-[13px] font-medium text-black/70">Mot de passe
                <input className={champ} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              </label>
              <button disabled={!!loading || !phone.trim() || !password} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary-green py-2.5 text-[14px] font-semibold text-white hover:bg-secondary-green disabled:opacity-50">
                <LockClosedIcon className="h-4 w-4" />{loading ? "Connexion…" : "Se connecter"}
              </button>
            </form>
          )}
        </div>

        <p className="mt-6 border-t border-black/10 pt-4 text-[12.5px] text-black/55">
          Pas encore de carte ? Demandez votre adhésion à une coopérative inscrite sur HewAgri ; elle vous remettra votre carte et votre code PIN.
        </p>
      </div>
    </div>
  );
}

/** Session d'un autre espace (banque, coopérative…) : pas de faux espace agriculteur. */
function AutreCompte({ espace, nom }: { espace: EspaceCompte; nom: string }) {
  const dispatch = useAppDispatch();
  const e = ESPACES[espace];
  return (
    <div className="mx-auto max-w-xl rounded-3xl bg-white p-8 text-center shadow-sm ring-1 ring-black/5">
      <UserIcon className="mx-auto h-10 w-10 text-primary-green" />
      <h1 className="mt-3 text-xl font-bold text-slate-900">Espace réservé aux agriculteurs</h1>
      <p className="mt-2 text-[14px] text-slate-600">
        Vous êtes connecté avec le compte <b>{nom}</b>, qui relève de {e.libelle}. Pour accéder à l’espace agriculteur, déconnectez-vous puis connectez-vous avec la carte ou le téléphone d’un membre.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href={e.lien} className="rounded-lg bg-primary-green px-4 py-2.5 text-[14px] font-semibold text-white hover:bg-emerald-800">Aller à {e.libelle}</Link>
        <button type="button" onClick={() => dispatch(logout())} className="rounded-lg px-4 py-2.5 text-[14px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50">Se déconnecter</button>
      </div>
    </div>
  );
}

const Page = () => {
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);
  const espace = espaceDuCompte(user);
  const [adhesions, setAdhesions] = useState<Adhesion[]>([]);
  const [credits, setCredits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const u = (user as any) || {};
  const userId = u.id;

  useEffect(() => {
    if (!isAuthenticated || !userId || espace !== "agriculteur") {
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([
      axios.get(`${baseUrl}/api/members/mescooperatives/${userId}`).then((r) => r.data?.data?.rows || []).catch(() => []),
      axios.get(`${baseUrl}/api/credits/bymember/${userId}`).then((r) => {
        const d = r.data?.data;
        return Array.isArray(d) ? d : d?.rows || [];
      }).catch(() => []),
    ])
      .then(([a, c]) => { setAdhesions(a); setCredits(c); })
      .finally(() => setLoading(false));
  }, [isAuthenticated, userId, espace]);

  if (!isAuthenticated) {
    return (
      <main className="w-full bg-slate-50">
        <div className="section-container px-5 py-10 md:px-10 lg:px-20"><ConnexionAgriculteur /></div>
      </main>
    );
  }

  const nom = [u.nom, u.postnom, u.prenom].filter(Boolean).join(" ") || "Agriculteur";
  if (espace !== "agriculteur") {
    return (
      <main className="w-full bg-slate-50">
        <div className="section-container px-5 py-10 md:px-10 lg:px-20"><AutreCompte espace={espace} nom={nom} /></div>
      </main>
    );
  }
  const initiales = nom.split(" ").slice(0, 2).map((m: string) => m[0]).join("").toUpperCase();
  const actives = adhesions.filter((a) => a.__tbl_ecom_cooperative);
  const parStatut = (s: number) => credits.filter((c) => Number(c.status) === s).length;
  const chiffres = [
    { label: "Coopératives", valeur: actives.length, detail: (actives.find((a) => a.est_principale) || actives[0])?.__tbl_ecom_cooperative?.cooperative || "Aucune adhésion" },
    { label: "Demandes de crédit", valeur: credits.length, detail: credits.length ? `${parStatut(0) + parStatut(2)} en cours · ${parStatut(1)} validée(s)` : "Aucune demande" },
  ];

  return (
    <main className="w-full bg-slate-50">
      <div className="section-container space-y-6 px-5 py-8 md:px-10 lg:px-20">
        <div className="flex flex-wrap items-center gap-4 rounded-3xl bg-gradient-to-br from-primary-green to-emerald-900 p-6 text-white">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-[18px] font-bold notranslate">{initiales}</span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-white/70">Mon espace agriculteur</p>
            <h1 className="truncate text-[22px] font-bold notranslate">{nom}</h1>
            <p className="mt-0.5 flex flex-wrap gap-x-4 text-[13px] text-white/80 notranslate">
              {u.phone ? <span>{u.phone}</span> : null}
              {u.email ? <span>{u.email}</span> : null}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {chiffres.map((c) => (
            <div key={c.label} className="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
              <p className="text-[12.5px] font-medium text-black/50">{c.label}</p>
              <p className="mt-1 text-[24px] font-bold leading-none text-dark">{loading ? "…" : c.valeur}</p>
              <p className="mt-1 truncate text-[12px] text-black/50">{loading ? "" : c.detail}</p>
            </div>
          ))}
        </div>

        <section className="rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
          <h2 className="text-[16px] font-semibold text-dark">Mes coopératives</h2>
          <p className="text-[12.5px] text-black/50">Ouvrez une coopérative pour demander un crédit ou suivre vos dépenses.</p>
          <div className="mt-4">
            {loading ? (
              <div className="grid gap-3 md:grid-cols-2">{[1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-black/5" />)}</div>
            ) : actives.length === 0 ? (
              <div className="flex flex-col items-center rounded-xl border border-dashed border-black/15 py-10 text-center">
                <IdentificationIcon className="h-8 w-8 text-black/30" />
                <p className="mt-2 text-[14px] font-medium text-dark">Aucune adhésion trouvée</p>
                <p className="text-[12.5px] text-black/50">Votre compte n’est rattaché à aucune coopérative pour le moment.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {actives.map((a) => {
                  const coop = a.__tbl_ecom_cooperative!;
                  return (
                    <Link key={a.id} href={`/espace-agriculteur/${coop.id}`}
                      className="group flex min-w-0 items-center gap-3 rounded-xl border border-black/10 p-4 transition hover:border-primary-green hover:shadow-sm">
                      {coop.logo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={resolveImageUrl(coop.logo)} alt={coop.cooperative} className="h-12 w-12 shrink-0 rounded-xl object-cover" />
                      ) : (
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-green/10 text-primary-green"><BuildingStorefrontIcon className="h-6 w-6" /></span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-dark">{coop.cooperative}{coop.sigle ? ` (${coop.sigle})` : ""}</p>
                        {coop.adresse ? <p className="flex items-center gap-1 truncate text-[12px] text-black/50"><MapPinIcon className="h-3.5 w-3.5 shrink-0" />{coop.adresse}</p> : null}
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${a.est_principale ? "bg-emerald-50 text-emerald-700" : "bg-sky-50 text-sky-700"}`}>
                            {a.est_principale ? "Coopérative principale" : "Coopérative secondaire"}
                          </span>
                          {a.statut ? <span className="rounded-full bg-black/5 px-2 py-0.5 text-[11px] font-medium capitalize text-black/60">{String(a.statut).replace(/_/g, " ")}</span> : null}
                        </div>
                      </div>
                      <ChevronRightIcon className="h-5 w-5 shrink-0 text-black/30 transition group-hover:translate-x-0.5 group-hover:text-primary-green" />
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {credits.length ? (
          <section className="rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
            <h2 className="text-[16px] font-semibold text-dark">Mes dernières demandes de crédit</h2>
            <ul className="mt-3 divide-y divide-black/5">
              {credits.slice(0, 5).map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-[13.5px]">
                  <span className="min-w-0 flex-1 truncate text-dark">{String(c.motif || "Crédit").replace(/^CRD-[A-Z0-9]+\s*\|\s*/i, "")}</span>
                  <span className="shrink-0 font-semibold notranslate">{Number(c.montant || 0).toLocaleString("fr-FR")} {c.currency || ""}</span>
                  <span className="shrink-0 rounded-full bg-black/5 px-2 py-0.5 text-[11.5px] text-black/60">{STATUTS_CREDIT[Number(c.status)] || "—"}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </main>
  );
};

export default Page;
