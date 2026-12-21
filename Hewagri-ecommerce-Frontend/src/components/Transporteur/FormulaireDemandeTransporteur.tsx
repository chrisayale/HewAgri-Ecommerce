"use client";

import React, { useEffect, useState } from "react";
import axios from "axios";
import {
  ArrowRightIcon,
  CheckCircleIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  LockClosedIcon,
  MapPinIcon,
  PlusIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import { baseUrl } from "@/constants";

type Unite = "kg" | "sac";
type Devise = "USD" | "CDF";
type UniteDelai = "heure" | "jour" | "semaine" | "mois";
/** Prix du transporteur sur un trajet défini par HewAgri (départ, arrivée et délai fixés par l'admin). */
interface Trajet { id_trajet: string; prix: string; unite: Unite; devise: Devise }
/** Trajet ouvert par HewAgri (GET /api/centres/trajets). */
export interface TrajetDisponible {
  id: number;
  depart: string;
  adresse_depart: string;
  arrivee: string;
  lieu_arrivee: string;
  adresse_arrivee: string | null;
  delai: number;
  delai_unite: UniteDelai;
  delai_libelle: string;
}

export const UNITES_DELAI: [UniteDelai, string, string][] = [
  ["heure", "heure", "heures"],
  ["jour", "jour", "jours"],
  ["semaine", "semaine", "semaines"],
  ["mois", "mois", "mois"],
];
/** « 3 jours », « 1 semaine »… (vide si le délai n'est pas renseigné). */
export const libelleDelai = (t: any) => {
  const u = UNITES_DELAI.find(([v]) => v === t?.delai_unite);
  const n = Number(t?.delai);
  return u && n >= 1 ? `${n} ${n > 1 ? u[2] : u[1]}` : "";
};

const MAX_TRAJETS = 20;
const trajetVide = (modele?: Trajet): Trajet => ({ id_trajet: "", prix: "", unite: modele?.unite ?? "sac", devise: modele?.devise ?? "USD" });
const VIDE = { nom: "", contact_nom: "", phone: "", email: "", description: "", site_web: "" };
type Champs = typeof VIDE;

const champ =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-[15px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-green focus:ring-4 focus:ring-emerald-100";
const etiquette = "mb-1.5 block text-[14px] font-semibold text-slate-800";
const petiteEtiquette = "mb-1 block text-[13px] font-semibold text-slate-700";

/** Erreurs vérifiées avant l'envoi (le serveur refait les mêmes contrôles). */
const verifier = (f: Champs, trajets: Trajet[]): string | null => {
  if (f.nom.trim().length < 2) return "Indiquez le nom du transporteur ou de l'entreprise.";
  if (!/^\+?\d{9,15}$/.test(f.phone.replace(/[^\d+]/g, ""))) return "Indiquez un numéro de téléphone valide (9 à 15 chiffres).";
  if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) return "L'adresse email n'est pas valide.";
  if (!trajets.length) return "Choisissez au moins un trajet et indiquez votre prix.";
  const vus = new Set<string>();
  for (let i = 0; i < trajets.length; i++) {
    const t = trajets[i];
    if (!t.id_trajet) return `Trajet ${i + 1} : choisissez un trajet dans la liste.`;
    const prix = Number(t.prix.replace(",", "."));
    if (!Number.isFinite(prix) || prix <= 0) return `Trajet ${i + 1} : indiquez un prix valide.`;
    const cle = `${t.id_trajet}|${t.unite}`;
    if (vus.has(cle)) return `Trajet ${i + 1} : ce trajet est déjà dans la liste avec un prix ${t.unite === "kg" ? "au kg" : "au sac"}.`;
    vus.add(cle);
  }
  return null;
};

/** Valeurs de départ en mode « modifier » (profil du transporteur connecté). */
const depuisProfil = (p: any): { form: Champs; trajets: Trajet[] } => ({
  form: {
    nom: p?.nom ?? "", contact_nom: p?.contact_nom ?? "", phone: p?.phone ?? "",
    email: p?.email ?? "", description: p?.description ?? "", site_web: "",
  },
  // Les anciens trajets saisis à la main (sans id_trajet) sont à rechoisir dans la liste de HewAgri.
  trajets: (Array.isArray(p?.trajets) && p.trajets.length ? p.trajets : [null]).map((t: any) =>
    t
      ? {
          id_trajet: t.id_trajet ? String(t.id_trajet) : "", prix: t.prix != null ? String(t.prix) : "",
          unite: t.unite === "kg" ? "kg" : "sac", devise: t.devise === "CDF" ? "CDF" : "USD",
        }
      : trajetVide()
  ),
});

interface Props {
  /** « demande » (public, validée par l'admin) ou « modifier » (transporteur connecté). */
  mode?: "demande" | "modifier";
  profil?: any;
  onEnregistre?: (transporteur: any) => void;
  onAnnuler?: () => void;
}

/**
 * Formulaire transporteur : identité, contact, trajets avec prix (par kg ou
 * par sac) et délai de livraison. En mode « demande », la demande est
 * validée par l'administrateur HewAgri ; en mode « modifier », le
 * transporteur connecté met à jour ses informations et ses trajets.
 */
const FormulaireDemandeTransporteur = ({ mode = "demande", profil, onEnregistre, onAnnuler }: Props) => {
  const modifier = mode === "modifier";
  const depart = modifier ? depuisProfil(profil) : { form: VIDE, trajets: [trajetVide()] };
  const [form, setForm] = useState<Champs>(depart.form);
  const [trajets, setTrajets] = useState<Trajet[]>(depart.trajets);
  const [envoi, setEnvoi] = useState(false);
  const [reussite, setReussite] = useState<string | null>(null);
  const [echec, setEchec] = useState<string | null>(null);
  // Trajets ouverts par HewAgri (centre de collecte → entrepôt) : le
  // transporteur en choisit et fixe seulement son prix.
  const [disponibles, setDisponibles] = useState<TrajetDisponible[] | null>(null);
  useEffect(() => {
    axios.get(`${baseUrl}/api/centres/trajets`).then((r) => setDisponibles(r.data?.data?.rows ?? [])).catch(() => setDisponibles([]));
  }, []);
  const trajetDe = (id: string) => disponibles?.find((d) => String(d.id) === id);
  const anciens = modifier ? (Array.isArray(profil?.trajets) ? profil.trajets.filter((t: any) => !t?.id_trajet) : []) : [];

  const maj = (k: keyof Champs, v: string) => { setForm((f) => ({ ...f, [k]: v })); setEchec(null); };
  const majTrajet = (i: number, k: keyof Trajet, v: string) => {
    setTrajets((ts) => ts.map((t, j) => (j === i ? { ...t, [k]: v } : t)));
    setEchec(null);
  };

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (envoi) return;
    const err = verifier(form, trajets);
    if (err) { setEchec(err); return; }
    setEnvoi(true);
    setEchec(null);
    const corps = { ...form, trajets: trajets.map((t) => ({ ...t, id_trajet: Number(t.id_trajet), prix: t.prix.replace(",", ".") })) };
    try {
      if (modifier) {
        const r = await axios.put(`${baseUrl}/api/transporteurs/transporteur/moncompte`, corps, { timeout: 20000 });
        onEnregistre?.(r.data?.data);
        return;
      }
      const r = await axios.post(`${baseUrl}/api/transporteurs/transporteur/demande`, corps, { timeout: 20000 });
      setReussite(typeof r.data?.data === "string" ? r.data.data : "Merci ! Votre demande est enregistrée.");
      setForm(VIDE);
      setTrajets([trajetVide()]);
    } catch (err: any) {
      const d = err?.response?.data;
      setEchec(
        (typeof d?.data === "string" && d.data) ||
          (err?.response ? "L'enregistrement n'a pas pu se faire. Réessayez dans un instant." : "Connexion impossible. Vérifiez votre connexion internet.")
      );
    } finally {
      setEnvoi(false);
    }
  };

  if (reussite) {
    return (
      <div className="flex flex-col items-center rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200" role="status">
        <CheckCircleIcon className="h-16 w-16 text-primary-green" />
        <h3 className="mt-4 text-[22px] font-bold text-slate-900">Demande envoyée</h3>
        <p className="mt-2 max-w-md text-[15px] leading-relaxed text-slate-600">{reussite}</p>
        <button onClick={() => setReussite(null)} className="mt-6 rounded-xl border border-slate-300 px-5 py-2.5 text-[14px] font-semibold text-slate-700 hover:bg-slate-50">
          Envoyer une autre demande
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={envoyer} noValidate className="relative space-y-8 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 md:p-8">
      {/* 1. Le transporteur */}
      <fieldset>
        <legend className="flex items-center gap-2 text-[17px] font-bold text-slate-900">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-green text-[13px] text-white">1</span>
          Le transporteur
        </legend>
        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <div>
            <label htmlFor="t-nom" className={etiquette}>Nom du transporteur ou de l&apos;entreprise *</label>
            <input id="t-nom" value={form.nom} onChange={(e) => maj("nom", e.target.value)} maxLength={120} className={champ} placeholder="Ex. Transco SARL" autoComplete="organization" />
          </div>
          <div>
            <label htmlFor="t-contact" className={etiquette}>Personne à contacter</label>
            <input id="t-contact" value={form.contact_nom} onChange={(e) => maj("contact_nom", e.target.value)} maxLength={120} className={champ} placeholder="Nom et prénom" autoComplete="name" />
          </div>
          <div>
            <label htmlFor="t-tel" className={etiquette}>Téléphone *</label>
            {modifier ? (
              <>
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-[15px] text-slate-600">
                  <LockClosedIcon className="h-4 w-4" /> <span id="t-tel" className="notranslate">{form.phone}</span>
                </div>
                <p className="mt-1.5 text-[12.5px] text-slate-500">C&apos;est votre identifiant de connexion : pour le changer, contactez HewAgri.</p>
              </>
            ) : (
              <>
                <input id="t-tel" type="tel" inputMode="tel" value={form.phone} onChange={(e) => maj("phone", e.target.value)} maxLength={20} className={champ} placeholder="+243 8XX XXX XXX" autoComplete="tel" />
                <p className="mt-1.5 text-[12.5px] text-slate-500">Votre code de connexion sera envoyé par SMS à ce numéro.</p>
              </>
            )}
          </div>
          <div>
            <label htmlFor="t-email" className={etiquette}>Email <span className="font-normal text-slate-400">(facultatif)</span></label>
            <input id="t-email" type="email" inputMode="email" value={form.email} onChange={(e) => maj("email", e.target.value)} maxLength={160} className={champ} placeholder="contact@transporteur.cd" autoComplete="email" />
          </div>
        </div>
      </fieldset>

      {/* 2. Trajets, prix et délais */}
      <fieldset>
        <legend className="flex items-center gap-2 text-[17px] font-bold text-slate-900">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-green text-[13px] text-white">2</span>
          {modifier ? "Mes trajets et mes prix" : "Vos trajets et vos prix"}
        </legend>
        <p className="mt-1 text-[14px] text-slate-500">
          Choisissez les trajets ouverts par HewAgri (du centre de collecte à l&apos;entrepôt) et indiquez votre prix par kilo ou par sac. Le délai est fixé par HewAgri.
        </p>
        {disponibles !== null && disponibles.length === 0 && (
          <div className="mt-4 flex gap-3 rounded-xl bg-amber-50 p-4 text-[14px] text-amber-900 ring-1 ring-amber-200" role="status">
            <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
            <p>Aucun trajet n&apos;est encore ouvert par HewAgri. Revenez bientôt, ou contactez-nous pour proposer un trajet.</p>
          </div>
        )}
        {anciens.length > 0 && (
          <div className="mt-4 rounded-xl bg-sky-50 p-4 text-[13.5px] text-sky-900 ring-1 ring-sky-200">
            Vos anciens trajets ({anciens.map((t: any) => `${t.depart} → ${t.arrivee}`).join(", ")}) ne sont plus proposés aux clients : choisissez maintenant les trajets correspondants dans la liste de HewAgri.
          </div>
        )}

        <div className="mt-4 space-y-3">
          {trajets.map((t, i) => (
            <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[13px] font-bold uppercase tracking-wider text-slate-500">Trajet {i + 1}</span>
                {trajets.length > 1 && (
                  <button type="button" onClick={() => setTrajets((ts) => ts.filter((_, j) => j !== i))} className="flex items-center gap-1 rounded-lg px-2 py-1 text-[13px] font-semibold text-red-600 hover:bg-red-50" aria-label={`Retirer le trajet ${i + 1}`}>
                    <TrashIcon className="h-4 w-4" /> Retirer
                  </button>
                )}
              </div>
              <label htmlFor={`t-trajet-${i}`} className={petiteEtiquette}>Trajet *</label>
              <select id={`t-trajet-${i}`} value={t.id_trajet} onChange={(e) => majTrajet(i, "id_trajet", e.target.value)} className={champ} disabled={!disponibles?.length}>
                <option value="">{disponibles === null ? "Chargement des trajets…" : "Choisir un trajet"}</option>
                {(disponibles ?? []).map((d) => (
                  <option key={d.id} value={String(d.id)}>{d.depart} → {d.arrivee} · {d.delai_libelle}</option>
                ))}
              </select>
              {trajetDe(t.id_trajet) && (() => {
                const d = trajetDe(t.id_trajet)!;
                return (
                  <div className="mt-2 grid gap-1.5 rounded-lg bg-white p-3 text-[13px] text-slate-600 ring-1 ring-slate-200 sm:grid-cols-3">
                    <span className="flex gap-1.5"><MapPinIcon className="h-4 w-4 shrink-0 text-primary-green" /><span><strong className="text-slate-800">Enlèvement :</strong> {d.adresse_depart}</span></span>
                    <span className="flex gap-1.5"><MapPinIcon className="h-4 w-4 shrink-0 text-slate-400" /><span><strong className="text-slate-800">Déchargement :</strong> {[d.lieu_arrivee, d.adresse_arrivee].filter(Boolean).join(", ")}</span></span>
                    <span className="flex gap-1.5"><ClockIcon className="h-4 w-4 shrink-0 text-slate-400" /><span><strong className="text-slate-800">Délai :</strong> {d.delai_libelle}</span></span>
                  </div>
                );
              })()}
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div>
                  <label htmlFor={`t-prix-${i}`} className={petiteEtiquette}>Prix *</label>
                  <div className="flex">
                    <input id={`t-prix-${i}`} inputMode="decimal" value={t.prix} onChange={(e) => majTrajet(i, "prix", e.target.value.replace(/[^\d.,]/g, ""))} className={`${champ} rounded-r-none`} placeholder="0.00" />
                    <select aria-label={`Devise du trajet ${i + 1}`} value={t.devise} onChange={(e) => majTrajet(i, "devise", e.target.value)} className="rounded-r-xl border border-l-0 border-slate-300 bg-white px-2 text-[14px] font-semibold text-slate-700 outline-none focus:border-primary-green">
                      <option value="USD">USD</option>
                      <option value="CDF">CDF</option>
                    </select>
                  </div>
                </div>
                <div>
                  <span className={petiteEtiquette}>Unité *</span>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-300 bg-white p-1" role="radiogroup" aria-label={`Unité du trajet ${i + 1}`}>
                    {(["sac", "kg"] as Unite[]).map((u) => (
                      <button key={u} type="button" role="radio" aria-checked={t.unite === u} onClick={() => majTrajet(i, "unite", u)}
                        className={`rounded-lg py-2 text-[14px] font-semibold transition ${t.unite === u ? "bg-primary-green text-white" : "text-slate-600 hover:bg-slate-100"}`}>
                        par {u}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {trajets.length < MAX_TRAJETS && (
          <button type="button" onClick={() => setTrajets((ts) => [...ts, trajetVide(ts[ts.length - 1])])}
            className="mt-3 inline-flex items-center gap-2 rounded-xl border-2 border-dashed border-emerald-300 px-4 py-2.5 text-[14px] font-semibold text-primary-green hover:bg-emerald-50">
            <PlusIcon className="h-4 w-4" /> Ajouter un trajet
          </button>
        )}
      </fieldset>

      {/* 3. Informations complémentaires */}
      <fieldset>
        <legend className="flex items-center gap-2 text-[17px] font-bold text-slate-900">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-green text-[13px] text-white">3</span>
          Informations complémentaires
        </legend>
        <label htmlFor="t-desc" className="sr-only">Informations complémentaires</label>
        <textarea id="t-desc" rows={3} value={form.description} onChange={(e) => maj("description", e.target.value)} maxLength={255}
          className={`${champ} mt-4 resize-y`} placeholder="Véhicules, capacité de chargement, jours de passage… (facultatif)" />
      </fieldset>

      {/* Champ piège anti-robots : invisible pour les visiteurs. */}
      {!modifier && (
        <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
          <input tabIndex={-1} autoComplete="off" value={form.site_web} onChange={(e) => maj("site_web", e.target.value)} />
        </div>
      )}

      {echec && (
        <div className="flex gap-3 rounded-xl bg-red-50 p-4 text-[14px] text-red-800 ring-1 ring-red-200" role="alert">
          <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
          <p>{echec}</p>
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-slate-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13px] text-slate-500">
          {modifier ? "Vos modifications sont visibles tout de suite par l'équipe HewAgri." : "Votre demande est examinée par l'équipe HewAgri avant activation."}
        </p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          {modifier && onAnnuler && (
            <button type="button" onClick={onAnnuler} className="rounded-xl border border-slate-300 px-5 py-3 text-[15px] font-semibold text-slate-700 hover:bg-slate-50">
              Annuler
            </button>
          )}
          <button type="submit" disabled={envoi} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-green px-6 py-3 text-[15px] font-semibold text-white shadow-sm transition hover:opacity-90 disabled:opacity-60">
            {envoi ? (
              <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Enregistrement…</>
            ) : modifier ? (
              <>Enregistrer les modifications</>
            ) : (
              <>Envoyer ma demande <ArrowRightIcon className="h-4 w-4" /></>
            )}
          </button>
        </div>
      </div>
    </form>
  );
};

export default FormulaireDemandeTransporteur;
