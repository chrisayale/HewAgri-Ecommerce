"use client";

import { useToast } from "@/context";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import {
  loginUser,
  loginByCard,
  resetAuthStatus,
  setStatus,
} from "@/lib/redux/slices/authSlice";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useModal } from "../layout/Modal";
import { CheckBadgeIcon } from "@heroicons/react/24/solid";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CreditCardIcon,
  DevicePhoneMobileIcon,
  ExclamationCircleIcon,
  EyeIcon,
  EyeSlashIcon,
  LockClosedIcon,
  UserIcon,
} from "@heroicons/react/24/outline";
import { FaWhatsapp } from "react-icons/fa6";
import { DialogTitle } from "@headlessui/react";
import CardPinLogin from "./CardPinLogin";
import ConnexionTelephonePin from "./ConnexionTelephonePin";
import { CustomImage } from "../shared";
import { images } from "@/data";
import { lienWhatsApp } from "@/constants/contact";

const champ =
  "block w-full rounded-xl border border-slate-300 bg-white py-3 pl-11 pr-4 text-[15px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-green focus:ring-4 focus:ring-emerald-100";

export default function LoginForm() {
  const router = useRouter();
  const { openModal, closeModal } = useModal();
  const notify = useToast();
  const dispatch = useAppDispatch();
  const { loading, status, message, data, error } = useAppSelector(
    (state) => state.auth
  );
  // Clients, agriculteurs et transporteurs : téléphone + code PIN (par défaut)
  // ou carte membre + PIN. Le mot de passe reste pour les banques partenaires
  // et l'équipe HewAgri.
  const [mode, setMode] = useState<"pin" | "carte" | "password">("pin");
  const [voirMotDePasse, setVoirMotDePasse] = useState(false);

  const [credentials, setCredentials] = useState({
    phone: "",
    password: "",
  });

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCredentials({
      ...credentials,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      dispatch(loginUser(credentials));
    } catch (error) {
      notify("Invalid email or password", "error");
      console.error("An error occurred", error);
    }
  };

  const handleOpenModal = () => {
    openModal(
      <div className="space-y-5 flex flex-col items-center justify-center">
        <DialogTitle>Bienvenu sur Hewagri</DialogTitle>
        <CheckBadgeIcon className="w-16 h-16 text-green-500" />
      </div>
    );
  };

  useEffect(() => {
    if (status === 200 && !loading) {
      notify("Login successful!", "success");
      dispatch(resetAuthStatus());
      handleOpenModal();
      setTimeout(() => {
        closeModal();
        // Retour à la page qui a demandé la connexion (/login?retour=/demandes-achat) ;
        // seulement un chemin interne, jamais une adresse externe.
        const retour = new URLSearchParams(window.location.search).get("retour") || "";
        window.location.href = /^\/(?!\/)[\w\-/#?=&]*$/.test(retour) ? retour : "/";
      }, 5000);
    } else if (status === 406 && !loading && mode === "password") {
      if (typeof window !== "undefined") {
        localStorage.setItem("phone", credentials.phone);
      }
      router.push("/validation");
      notify("Please verify your account", "info");
      dispatch(setStatus(null));
    } else if (status && status !== 200 && !loading && mode !== "pin") {
      // Le mode PIN affiche ses propres messages (essais restants, blocage…).
      notify(message || "Connexion impossible", "error");
      dispatch(setStatus(null));
    }
  }, [
    status,
    error,
    notify,
    loading,
    router,
    credentials.phone,
    dispatch,
    closeModal,
    mode,
    message,
  ]);

  const handleCardLogin = (values: { carte: string; pin: string }) => {
    dispatch(loginByCard(values));
  };

  const onglet = (actif: boolean) =>
    `flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-[13.5px] font-semibold transition ${
      actif ? "bg-white text-primary-green shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-700"
    }`;

  return (
    <div className="w-full max-w-md">
      {/* Logo (petits écrans : le panneau vert est masqué) */}
      <div className="mb-8 h-[56px] w-[120px] lg:hidden">
        <CustomImage src={images.logos.logo1} alt="HewAgri" className="h-full w-full object-contain object-left" width={600} height={350} />
      </div>

      <h2 className="text-[28px] font-bold leading-tight text-slate-900">Connexion</h2>
      <p className="mt-1.5 text-[15px] text-slate-500">Heureux de vous revoir. Connectez-vous avec votre numéro et votre code PIN à 4 chiffres.</p>

      <div className="mt-8 flex gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Mode de connexion">
        <button type="button" role="tab" aria-selected={mode !== "carte"} onClick={() => setMode("pin")} className={onglet(mode !== "carte")}>
          <DevicePhoneMobileIcon className="h-4 w-4 shrink-0" /> <span className="whitespace-nowrap">Téléphone</span>
        </button>
        <button type="button" role="tab" aria-selected={mode === "carte"} onClick={() => setMode("carte")} className={onglet(mode === "carte")}>
          <CreditCardIcon className="h-4 w-4 shrink-0" /> <span className="whitespace-nowrap">Carte membre</span>
        </button>
      </div>

      <div className="mt-6">
        {mode === "pin" ? (
          <ConnexionTelephonePin
            onCompteNonValide={(phone) => {
              localStorage.setItem("phone", phone);
              notify("Veuillez vérifier votre compte", "info");
              router.push("/validation");
            }}
          />
        ) : mode === "carte" ? (
          <>
            <p className="mb-4 text-[13.5px] text-slate-500">Agriculteurs membres : scannez ou saisissez le numéro de votre carte, puis votre code PIN.</p>
            <CardPinLogin onSubmit={handleCardLogin} loading={loading} />
          </>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200">
              <p className="text-[13px] text-slate-600">Connexion par mot de passe : banques partenaires et équipe HewAgri.</p>
              <button type="button" onClick={() => setMode("pin")} className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-primary-green hover:underline">
                <ArrowLeftIcon className="h-3.5 w-3.5" /> Code PIN
              </button>
            </div>
            {error && status !== 406 && !loading ? (
              <div className="flex items-center gap-2 rounded-xl bg-red-50 px-4 py-3 text-[14px] font-medium text-red-700 ring-1 ring-red-200" role="alert">
                <ExclamationCircleIcon className="h-5 w-5 shrink-0" />
                Numéro de téléphone ou mot de passe incorrect.
              </div>
            ) : error && status === 406 && !loading ? (
              <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-[14px] font-medium text-amber-800 ring-1 ring-amber-200" role="alert">
                <ExclamationCircleIcon className="h-5 w-5 shrink-0" />
                Veuillez vérifier votre compte.
              </div>
            ) : null}

            <div>
              <label htmlFor="phone" className="mb-1.5 block text-[14px] font-semibold text-slate-800">
                Numéro de téléphone ou email
              </label>
              <div className="relative">
                <UserIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  id="phone"
                  name="phone"
                  type="text"
                  required
                  placeholder="Ex. +243 999 999 999"
                  minLength={9}
                  autoComplete="username"
                  value={credentials.phone}
                  onChange={handleInputChange}
                  className={champ}
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="password" className="block text-[14px] font-semibold text-slate-800">
                  Mot de passe
                </label>
                <Link href="/reset-password" className="text-[13.5px] font-semibold text-primary-green hover:underline">
                  Mot de passe oublié ?
                </Link>
              </div>
              <div className="relative">
                <LockClosedIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  name="password"
                  type={voirMotDePasse ? "text" : "password"}
                  placeholder="••••••••"
                  required
                  autoComplete="current-password"
                  value={credentials.password}
                  onChange={handleInputChange}
                  className={`${champ} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setVoirMotDePasse((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  aria-label={voirMotDePasse ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                >
                  {voirMotDePasse ? <EyeSlashIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary-green px-4 py-3.5 text-[15px] font-semibold text-white shadow-sm transition hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-green disabled:opacity-60"
            >
              {loading ? (
                <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Connexion…</>
              ) : (
                <>Se connecter <ArrowRightIcon className="h-4 w-4" /></>
              )}
            </button>
          </form>
        )}
      </div>

      {mode !== "password" && (
        <p className="mt-5 text-center text-[12.5px] text-slate-400">
          Banque partenaire ou équipe HewAgri ?{" "}
          <button type="button" onClick={() => setMode("password")} className="font-medium text-slate-500 underline-offset-2 hover:text-primary-green hover:underline">
            Connexion avec mot de passe
          </button>
        </p>
      )}

      <div className="mt-6 border-t border-slate-100 pt-6 text-center">
        <p className="text-[14.5px] text-slate-600">
          Vous n&apos;avez pas de compte ?{" "}
          <Link href="/register" className="font-semibold text-primary-green hover:underline">
            Inscrivez-vous
          </Link>
        </p>
        <a
          href={lienWhatsApp("Bonjour HewAgri, j'ai besoin d'aide pour me connecter.")}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 text-[13.5px] text-slate-500 hover:text-primary-green"
        >
          <FaWhatsapp className="h-4 w-4 text-[#25D366]" /> Besoin d&apos;aide pour vous connecter ?
        </a>
      </div>
    </div>
  );
}
