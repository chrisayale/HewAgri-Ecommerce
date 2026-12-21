"use client";

import React from "react";
import { BadgeCheck, CalendarDays, CircleAlert, Mail, MapPin, Phone, ShieldCheck, UserRound } from "lucide-react";
import { AvatarUtilisateur, ROLES, ilYa, libelleRole, nomUtilisateur } from "./ListeUtilisateurs";

const date = (d: any) => { if (!d) return null; const t = new Date(d); return Number.isFinite(t.getTime()) ? t.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : null; };
const age = (d: any) => { if (!d) return null; const a = Math.floor((Date.now() - new Date(d).getTime()) / (365.25 * 86400000)); return a > 10 && a < 110 ? a : null; };

const Section = ({ titre, Icone, children }: { titre: string; Icone: any; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
    <h3 className="mb-2 flex items-center gap-2 text-[14px] font-bold text-slate-900"><Icone size={16} className="text-emerald-700" />{titre}</h3>
    {children}
  </section>
);
const Ligne = ({ label, valeur }: { label: string; valeur: React.ReactNode }) => (
  <div className="flex items-start justify-between gap-4 py-2 text-[13px]">
    <dt className="shrink-0 text-slate-500">{label}</dt>
    <dd className="min-w-0 text-right font-medium text-slate-800">{valeur ?? <span className="font-normal text-slate-400">Non renseigné</span>}</dd>
  </div>
);

export default function FicheUtilisateur({ u }: { u: any }) {
  const roles: string[] = (u?.__tbl_ecom_roles || []).map((r: any) => r?.role).filter(Boolean);
  const ok = Number(u?.isvalidated) === 1;
  const verifie = u?.statut_verification === "verifie";
  const sexe = /^f/i.test(u?.sexe || "") ? "Femme" : /^(m|h)/i.test(u?.sexe || "") ? "Homme" : null;
  const ans = age(u?.date_naiss);
  return (
    <div className="flex min-h-full flex-col bg-slate-50">
      <div className="bg-gradient-to-br from-emerald-700 to-emerald-900 px-6 pb-16 pt-7"><p className="text-[12px] font-medium uppercase tracking-wider text-emerald-200">Compte utilisateur</p></div>
      <div className="-mt-12 px-6">
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80">
          <div className="flex items-start gap-4">
            <AvatarUtilisateur u={u} taille={72} />
            <div className="min-w-0 flex-1 pt-1">
              <h2 className="flex flex-wrap items-center gap-1.5 text-[19px] font-extrabold leading-tight text-slate-900">{nomUtilisateur(u)}{verifie && <BadgeCheck size={19} className="text-emerald-600" />}</h2>
              <p className="mt-0.5 text-[13px] text-slate-500">Inscrit {ilYa(u?.createdAt)} · {date(u?.createdAt)}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {roles.map((r) => { const R = ROLES[r]; return <span key={r} className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11.5px] font-semibold text-emerald-800 ring-1 ring-emerald-200">{R && <R.Icone size={12} />}{libelleRole(r)}</span>; })}
                <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold ring-1 ${ok ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-amber-50 text-amber-800 ring-amber-200"}`}>{ok ? <BadgeCheck size={12} /> : <CircleAlert size={12} />}{ok ? "Compte confirmé" : "Non confirmé"}</span>
              </div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {u?.phone && <a href={`tel:${u.phone}`} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-800"><Phone size={14} />{u.phone}</a>}
            {u?.email && <a href={`mailto:${u.email}`} className="inline-flex max-w-full items-center gap-1.5 truncate rounded-lg px-3 py-1.5 text-[12.5px] font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"><Mail size={14} />{u.email}</a>}
          </div>
        </div>
      </div>
      <div className="space-y-4 px-6 py-5">
        <Section titre="Accès et rôles" Icone={ShieldCheck}>
          <dl className="divide-y divide-slate-100">
            <Ligne label="Rôles" valeur={roles.length ? roles.map(libelleRole).join(", ") : null} />
            <Ligne label="Compte" valeur={ok ? "Confirmé" : "En attente de confirmation"} />
            <Ligne label="Vérification d'identité" valeur={verifie ? "Vérifiée" : u?.statut_verification === "rejete" ? "Rejetée" : "En attente"} />
            <Ligne label="Dossier KYC" valeur={u?.kyc_completion ? `${u.kyc_completion} % complété` : null} />
          </dl>
        </Section>
        <Section titre="Identité" Icone={UserRound}>
          <dl className="divide-y divide-slate-100">
            <Ligne label="Sexe" valeur={sexe} />
            <Ligne label="Date de naissance" valeur={date(u?.date_naiss) ? `${date(u.date_naiss)}${ans ? ` (${ans} ans)` : ""}` : null} />
            <Ligne label="Téléphone" valeur={u?.phone || null} />
            <Ligne label="E-mail" valeur={u?.email || null} />
          </dl>
        </Section>
        <Section titre="Localisation" Icone={MapPin}>
          <dl className="divide-y divide-slate-100">
            <Ligne label="Province" valeur={u?.__tbl_ecom_province?.province || null} />
            <Ligne label="Territoire" valeur={u?.__tbl_ecom_territoire?.territoire || null} />
            <Ligne label="Village" valeur={u?.__tbl_ecom_village?.village || null} />
            <Ligne label="Adresse" valeur={u?.adresse_lieu_dit || null} />
          </dl>
        </Section>
        <Section titre="Historique" Icone={CalendarDays}>
          <dl className="divide-y divide-slate-100">
            <Ligne label="Inscription" valeur={date(u?.createdAt)} />
            <Ligne label="Dernière modification" valeur={date(u?.updatedAt)} />
          </dl>
        </Section>
      </div>
    </div>
  );
}
