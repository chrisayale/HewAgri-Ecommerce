"use client";

import { useState } from "react";
import axios from "axios";
import { ClockIcon, PauseCircleIcon, EyeIcon } from "@heroicons/react/24/outline";
import { baseUrl } from "@/constants";
import { libelleDelai } from "./FormulaireDemandeTransporteur";

/**
 * Espace transporteur : ses trajets et tarifs, chacun avec un interrupteur.
 * En pause (pas de véhicule, panne…), le trajet n'est plus proposé aux
 * clients dans le panier ; réactivé, il revient tout de suite.
 * PUT /api/transporteurs/transporteur/moncompte/trajet - même liste de
 * raisons que helper.partenaires.ts MOTIFS_PAUSE_TRAJET.
 */
export const MOTIFS_PAUSE: { code: string; libelle: string }[] = [
  { code: "pas_de_vehicule", libelle: "Pas de véhicule disponible" },
  { code: "vehicule_en_panne", libelle: "Véhicule en panne ou en entretien" },
  { code: "complet", libelle: "Capacité complète pour le moment" },
  { code: "indisponible", libelle: "Indisponible (congé, route coupée…)" },
];
const libelleMotif = (code?: string | null) => MOTIFS_PAUSE.find((m) => m.code === code)?.libelle || "En pause";

const prixLisible = (t: any) =>
  `${Number(t.prix).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} ${t.devise} / ${t.unite === "kg" ? "kg" : "sac"}`;
const depuis = (d?: string | null) => (d && !isNaN(new Date(d).getTime()) ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : null);

const Interrupteur = ({ actif, occupe, onClick, libelle }: { actif: boolean; occupe: boolean; onClick: () => void; libelle: string }) => (
  <button
    type="button" role="switch" aria-checked={actif} aria-label={libelle} disabled={occupe} onClick={onClick}
    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-green focus-visible:ring-offset-2 disabled:opacity-60 ${actif ? "bg-primary-green" : "bg-slate-300"}`}
  >
    <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${actif ? "translate-x-[22px]" : "translate-x-0.5"}`} />
  </button>
);

export default function MesTrajetsTarifs({ tarifs, onMaj }: { tarifs: any[]; onMaj: (transporteur: any) => void }) {
  const [pauseOuverte, setPauseOuverte] = useState<string | null>(null);
  const [motif, setMotif] = useState("pas_de_vehicule");
  const [occupe, setOccupe] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const cle = (t: any) => `${t.id_trajet}|${t.unite}`;
  const actifs = tarifs.filter((t) => t.actif !== false).length;

  const envoyer = async (t: any, actif: boolean) => {
    setOccupe(cle(t)); setErreur(null); setMessage(null);
    try {
      const { data } = await axios.put(`${baseUrl}/api/transporteurs/transporteur/moncompte/trajet`,
        { id_trajet: t.id_trajet, unite: t.unite, actif, ...(actif ? {} : { motif }) }, { timeout: 20000 });
      onMaj(data?.data);
      setPauseOuverte(null);
      setMessage(actif ? `${t.depart} → ${t.arrivee} est de nouveau proposé aux clients.` : `${t.depart} → ${t.arrivee} est en pause : il n'est plus proposé aux clients.`);
    } catch (e: any) {
      const d = e?.response?.data;
      setErreur((typeof d?.data === "string" && d.data) || (e?.response ? "Le trajet n'a pas pu être mis à jour." : "Connexion impossible. Vérifiez votre connexion internet."));
    } finally {
      setOccupe(null);
    }
  };

  if (tarifs.length === 0) return null;

  return (
    <div className="mt-3">
      <p className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-[12.5px] font-medium ${actifs ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>
        {actifs ? <EyeIcon className="h-4 w-4 shrink-0" /> : <PauseCircleIcon className="h-4 w-4 shrink-0" />}
        {actifs
          ? `${actifs} trajet${actifs > 1 ? "s" : ""} sur ${tarifs.length} visible${actifs > 1 ? "s" : ""} par les clients`
          : "Tous vos trajets sont en pause : aucun client ne peut vous choisir."}
      </p>

      <ul className="mt-2 divide-y divide-slate-100">
        {tarifs.map((t) => {
          const k = cle(t);
          const actif = t.actif !== false;
          return (
            <li key={k} className="py-3">
              <div className="flex items-start justify-between gap-3">
                <div className={`min-w-0 ${actif ? "" : "opacity-60"}`}>
                  <p className="text-[14.5px] font-medium text-slate-800">{t.depart} → {t.arrivee}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] text-slate-500">
                    <span className="notranslate font-semibold text-primary-green">{prixLisible(t)}</span>
                    {libelleDelai(t) && <span className="flex items-center gap-1"><ClockIcon className="h-3.5 w-3.5" />{libelleDelai(t)}</span>}
                  </p>
                </div>
                <Interrupteur
                  actif={actif && pauseOuverte !== k} occupe={occupe === k}
                  libelle={actif ? `Mettre en pause ${t.depart} → ${t.arrivee}` : `Réactiver ${t.depart} → ${t.arrivee}`}
                  onClick={() => (actif ? (setPauseOuverte(pauseOuverte === k ? null : k), setMotif("pas_de_vehicule"), setErreur(null)) : envoyer(t, true))}
                />
              </div>

              {!actif && (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[12px] font-semibold text-amber-800 ring-1 ring-amber-200">
                  <PauseCircleIcon className="h-3.5 w-3.5" />En pause · {libelleMotif(t.motif_pause)}{depuis(t.pause_le) ? ` · depuis le ${depuis(t.pause_le)}` : ""}
                </p>
              )}

              {actif && pauseOuverte === k && (
                <div className="mt-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
                  <p className="text-[13px] font-semibold text-slate-800">Pourquoi mettre ce trajet en pause ?</p>
                  <div className="mt-2 space-y-1.5" role="radiogroup">
                    {MOTIFS_PAUSE.map((m) => (
                      <label key={m.code} className="flex cursor-pointer items-center gap-2 text-[13px] text-slate-700">
                        <input type="radio" name={`motif-${k}`} value={m.code} checked={motif === m.code} onChange={() => setMotif(m.code)} className="accent-primary-green" />
                        {m.libelle}
                      </label>
                    ))}
                  </div>
                  <p className="mt-2 text-[12px] text-slate-500">Les clients ne verront plus ce trajet jusqu&apos;à ce que vous le réactiviez.</p>
                  <div className="mt-3 flex gap-2">
                    <button type="button" disabled={occupe === k} onClick={() => envoyer(t, false)} className="rounded-lg bg-amber-600 px-3 py-2 text-[13px] font-semibold text-white hover:bg-amber-700 disabled:opacity-60">
                      {occupe === k ? "Mise en pause…" : "Mettre en pause"}
                    </button>
                    <button type="button" onClick={() => setPauseOuverte(null)} className="rounded-lg px-3 py-2 text-[13px] font-semibold text-slate-600 hover:bg-slate-100">Annuler</button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {erreur && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700" role="alert">{erreur}</p>}
      {message && <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-[13px] text-emerald-800" role="status">{message}</p>}
    </div>
  );
}
