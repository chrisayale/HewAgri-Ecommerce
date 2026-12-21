"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  ChatBubbleLeftEllipsisIcon,
  ExclamationCircleIcon,
  PhoneIcon,
} from "@heroicons/react/24/outline";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { definirPinParCode, demanderCodePin, loginByPin, setStatus } from "@/lib/redux/slices/authSlice";
import { erreurNouveauPin } from "@/lib/codePin";
import PinInput from "../shared/PinInput";

const champTelephone =
  "block w-full rounded-xl border border-slate-300 bg-white py-3 pl-11 pr-4 text-[15px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-green focus:ring-4 focus:ring-emerald-100";

const boutonPrincipal =
  "flex w-full items-center justify-center gap-2 rounded-xl bg-primary-green px-4 py-3.5 text-[15px] font-semibold text-white shadow-sm transition hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-green disabled:opacity-60";

const Erreur = ({ texte }: { texte: string }) =>
  texte ? (
    <div className="flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-[14px] font-medium text-red-700 ring-1 ring-red-200" role="alert">
      <ExclamationCircleIcon className="mt-0.5 h-5 w-5 shrink-0" />
      <span>{texte}</span>
    </div>
  ) : null;

const Chargement = ({ texte }: { texte: string }) => (
  <>
    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> {texte}
  </>
);

function ChampTelephone({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <div>
      <label htmlFor="phone" className="mb-1.5 block text-[14px] font-semibold text-slate-800">
        Numéro de téléphone
      </label>
      <div className="relative">
        <PhoneIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
        <input
          id="phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          autoFocus={autoFocus}
          placeholder="Ex. +243 999 999 999"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={champTelephone}
        />
      </div>
    </div>
  );
}

const numeroValide = (phone: string) => phone.replace(/[^\d]/g, "").length >= 9;

/**
 * Création (ou remplacement) du code PIN : un code à 6 chiffres est envoyé
 * par SMS au numéro du compte, puis le nouveau PIN est enregistré et la
 * personne est connectée directement (controller.users.ts definirpinparcode()).
 */
function CreerPin({ phoneInitial, raison, onRetour }: { phoneInitial: string; raison: "absent" | "oublie"; onRetour: (info?: string) => void }) {
  const dispatch = useAppDispatch();
  const { loading } = useAppSelector((s) => s.auth);
  const [etape, setEtape] = useState<"numero" | "code">("numero");
  const [phone, setPhone] = useState(phoneInitial);
  const [envoi, setEnvoi] = useState(false);
  const [info, setInfo] = useState("");
  const [erreur, setErreur] = useState("");
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [attente, setAttente] = useState(0);

  useEffect(() => {
    if (attente <= 0) return;
    const t = setTimeout(() => setAttente((a) => a - 1), 1000);
    return () => clearTimeout(t);
  }, [attente]);

  const envoyer = async () => {
    if (!numeroValide(phone)) return setErreur("Saisissez le numéro de téléphone de votre compte.");
    setErreur("");
    setEnvoi(true);
    const r = await demanderCodePin(phone.trim());
    setEnvoi(false);
    if (!r.ok) return setErreur(r.message);
    setInfo(r.message);
    setEtape("code");
    setAttente(60);
  };

  const valider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) return setErreur("Saisissez les 6 chiffres du code reçu par SMS.");
    const probleme = erreurNouveauPin(pin, confirmation);
    if (probleme) return setErreur(probleme);
    setErreur("");
    const r: any = await dispatch(definirPinParCode({ phone: phone.trim(), code, pin }));
    if (definirPinParCode.rejected.match(r)) {
      const p: any = r.payload;
      if (p?.code === "PIN_ENREGISTRE") return onRetour(p.message);
      setErreur(p?.message || "Le code PIN n'a pas pu être enregistré.");
      if (p?.code === "CODE_INCORRECT") setCode("");
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-emerald-50 px-4 py-3.5 ring-1 ring-emerald-100">
        <p className="text-[15px] font-semibold text-emerald-900">
          {raison === "absent" ? "Créez votre code PIN" : "Nouveau code PIN"}
        </p>
        <p className="mt-0.5 text-[13.5px] leading-relaxed text-emerald-800">
          {raison === "absent"
            ? "Votre compte existe déjà. La connexion se fait maintenant avec un code PIN à 4 chiffres : confirmez votre numéro par SMS pour le créer."
            : "Recevez un code par SMS pour choisir un nouveau code PIN à 4 chiffres."}
        </p>
      </div>

      {etape === "numero" ? (
        <div className="space-y-5">
          <ChampTelephone value={phone} onChange={setPhone} autoFocus={!phoneInitial} />
          <Erreur texte={erreur} />
          <button type="button" onClick={envoyer} disabled={envoi} className={boutonPrincipal}>
            {envoi ? <Chargement texte="Envoi du SMS…" /> : <><ChatBubbleLeftEllipsisIcon className="h-5 w-5" /> Recevoir le code par SMS</>}
          </button>
        </div>
      ) : (
        <form onSubmit={valider} className="space-y-5">
          {info && (
            <p className="flex items-center gap-2 text-[13.5px] font-medium text-emerald-700">
              <CheckCircleIcon className="h-5 w-5 shrink-0" /> {info}
            </p>
          )}
          <PinInput id="code-sms" label="Code reçu par SMS" longueur={6} masque={false} value={code} onChange={setCode} autoFocus />
          <PinInput id="nouveau-pin" label="Nouveau code PIN" value={pin} onChange={setPin} aide="4 chiffres, ni identiques ni qui se suivent (pas 0000 ni 1234)." />
          <PinInput id="confirmer-pin" label="Confirmez le code PIN" value={confirmation} onChange={setConfirmation} />
          <Erreur texte={erreur} />
          <button type="submit" disabled={!!loading} className={boutonPrincipal}>
            {loading ? <Chargement texte="Enregistrement…" /> : <>Enregistrer et me connecter <ArrowRightIcon className="h-4 w-4" /></>}
          </button>
          <p className="text-center text-[13.5px] text-slate-500">
            Pas reçu le SMS ?{" "}
            {attente > 0 ? (
              <span>Renvoyer dans {attente} s</span>
            ) : (
              <button type="button" onClick={envoyer} disabled={envoi} className="font-semibold text-primary-green hover:underline">
                Renvoyer le code
              </button>
            )}
          </p>
        </form>
      )}

      <button type="button" onClick={() => onRetour()} className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-slate-500 hover:text-primary-green">
        <ArrowLeftIcon className="h-4 w-4" /> Retour à la connexion
      </button>
    </div>
  );
}

/**
 * Connexion par numéro de téléphone + code PIN à 4 chiffres (clients,
 * agriculteurs, transporteurs). Si le compte n'a pas encore de PIN, ou si
 * le PIN est oublié, propose de le créer avec un code reçu par SMS.
 * La suite d'une connexion réussie (fenêtre de bienvenue, redirection) est
 * gérée par la page, à partir de l'état auth (status 200).
 */
export default function ConnexionTelephonePin({ onCompteNonValide }: { onCompteNonValide?: (phone: string) => void }) {
  const dispatch = useAppDispatch();
  const { loading } = useAppSelector((s) => s.auth);
  const [vue, setVue] = useState<"connexion" | "creer">("connexion");
  const [raison, setRaison] = useState<"absent" | "oublie">("oublie");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [erreur, setErreur] = useState("");
  const [info, setInfo] = useState("");

  const seConnecter = async (valeur = pin) => {
    if (!numeroValide(phone)) return setErreur("Saisissez votre numéro de téléphone.");
    if (valeur.length !== 4) return setErreur("Saisissez les 4 chiffres de votre code PIN.");
    setErreur("");
    setInfo("");
    const r: any = await dispatch(loginByPin({ phone: phone.trim(), pin: valeur }));
    if (!loginByPin.rejected.match(r)) return;
    const p: any = r.payload || {};
    dispatch(setStatus(null));
    setPin("");
    if (p.code === "PIN_ABSENT") {
      setRaison("absent");
      setVue("creer");
    } else if (p.code === "COMPTE_NON_VALIDE" && onCompteNonValide) {
      onCompteNonValide(phone.trim());
    } else {
      setErreur(p.message || "Connexion impossible.");
    }
  };

  if (vue === "creer") {
    return (
      <CreerPin
        phoneInitial={phone}
        raison={raison}
        onRetour={(message) => {
          setVue("connexion");
          setErreur("");
          setInfo(message || "");
        }}
      />
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        seConnecter();
      }}
      className="space-y-5"
    >
      {info && (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-[14px] font-medium text-emerald-800 ring-1 ring-emerald-200">
          <CheckCircleIcon className="h-5 w-5 shrink-0" /> {info}
        </p>
      )}
      <ChampTelephone value={phone} onChange={setPhone} />
      <PinInput
        id="pin"
        label="Code PIN"
        value={pin}
        onChange={(v) => {
          setPin(v);
          if (erreur) setErreur("");
        }}
        invalide={!!erreur && pin.length === 0}
        onComplete={(v) => {
          if (numeroValide(phone)) seConnecter(v);
        }}
      />
      <Erreur texte={erreur} />
      <button type="submit" disabled={!!loading} className={boutonPrincipal}>
        {loading ? <Chargement texte="Connexion…" /> : <>Se connecter <ArrowRightIcon className="h-4 w-4" /></>}
      </button>
      <p className="text-center text-[13.5px] text-slate-500">
        <button
          type="button"
          onClick={() => {
            setRaison("oublie");
            setVue("creer");
            setErreur("");
          }}
          className="font-semibold text-primary-green hover:underline"
        >
          Code PIN oublié ou pas encore de code PIN ?
        </button>
      </p>
    </form>
  );
}
