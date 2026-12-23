"use client";

import React, { useState } from "react";
import {
  BadgeCheck, Building2, CalendarDays, CreditCard, LandPlot, Mail, MapPin, Phone, PhoneOff, Scale, ShieldAlert, Smartphone,
  Sprout, UserRound, Wheat,
} from "lucide-react";
import { baseURL } from "@/controller/api/config/baseUrl";
import ParcellesAgriculteur from "@/components/parcelles/ParcellesAgriculteur";

/**
 * Fiche détaillée d'un agriculteur (panneau latéral de la liste admin).
 * N'affiche que ce que GET /members/list renvoie : profil déclaré,
 * coopérative, carte de membre et apports réels (helper.profilmembre.ts).
 */
const fr = (n: number, d = 0) => Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: d });
const poids = (kg: number) => (kg >= 1000 ? `${fr(kg / 1000, 1)} t` : `${fr(kg)} kg`);
const ha = (v: any) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : 0; };
const femme = (s: any) => /^f/i.test(String(s || ""));
const homme = (s: any) => /^(m|h)/i.test(String(s || ""));
const date = (d: any, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }) => {
  if (!d) return null; const t = new Date(d); return Number.isFinite(t.getTime()) ? t.toLocaleDateString("fr-FR", opts) : null;
};
const age = (d: any) => {
  if (!d) return null; const t = new Date(d).getTime(); if (!Number.isFinite(t)) return null;
  const a = Math.floor((Date.now() - t) / (365.25 * 86400000)); return a > 10 && a < 110 ? a : null;
};
const duree = (d: any) => {
  if (!d) return null; const j = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  if (!Number.isFinite(j) || j < 0) return null;
  if (j < 31) return `${j} jour${j > 1 ? "s" : ""}`;
  if (j < 365) return `${Math.round(j / 30)} mois`;
  const a = Math.floor(j / 365); return `${a} an${a > 1 ? "s" : ""}`;
};
const ETAT_CIVIL: Record<string, string> = { celibataire: "Célibataire", marie: "Marié(e)", mariee: "Mariée", veuf: "Veuf / veuve", veuve: "Veuve", divorce: "Divorcé(e)", union_libre: "Union libre" };
const libelle = (v: any) => (v ? ETAT_CIVIL[String(v).toLowerCase()] || String(v).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : null);

const Section = ({ titre, Icone, children, aide }: { titre: string; Icone: any; children: React.ReactNode; aide?: string }) => (
  <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
    <div className="mb-3 flex items-baseline justify-between gap-2">
      <h3 className="flex items-center gap-2 text-[14px] font-bold text-slate-900"><Icone size={16} className="text-emerald-700" />{titre}</h3>
      {aide && <span className="text-[11.5px] text-slate-400">{aide}</span>}
    </div>
    {children}
  </section>
);

const Ligne = ({ label, valeur }: { label: string; valeur: React.ReactNode }) => (
  <div className="flex items-start justify-between gap-4 py-2 text-[13px]">
    <dt className="shrink-0 text-slate-500">{label}</dt>
    <dd className="min-w-0 text-right font-medium text-slate-800">{valeur ?? <span className="font-normal text-slate-400">Non renseigné</span>}</dd>
  </div>
);

const Tuile = ({ Icone, label, valeur, aide }: { Icone: any; label: string; valeur: string; aide?: string }) => (
  <div className="rounded-xl bg-white/80 px-3 py-2.5 ring-1 ring-slate-200/80">
    <p className="flex items-center gap-1 text-[11.5px] text-slate-500"><Icone size={12} />{label}</p>
    <p className="mt-0.5 text-[17px] font-extrabold leading-tight text-slate-900">{valeur}</p>
    {aide && <p className="text-[11px] text-slate-500">{aide}</p>}
  </div>
);

const Photo = ({ u }: { u: any }) => {
  const [echec, setEchec] = useState(false);
  const ini = ((u?.nom?.[0] || "") + (u?.prenom?.[0] || u?.postnom?.[0] || "")).toUpperCase() || "?";
  if (u?.avatar && !echec) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`${baseURL}/${u.avatar}`} alt="" onError={() => setEchec(true)} className="h-20 w-20 shrink-0 rounded-2xl object-cover ring-4 ring-white shadow-md" />;
  }
  return <div className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl text-[24px] font-extrabold ring-4 ring-white shadow-md ${femme(u?.sexe) ? "bg-orange-50 text-orange-700" : "bg-sky-50 text-sky-700"}`}>{ini}</div>;
};

export default function FicheAgriculteur({ item }: { item: any }) {
  const u = item?.__tbl_ecom_user || {};
  const c = item?.__tbl_ecom_cooperative || {};
  const a = item?.activite || { apports: 0, production_kg: 0, par_produit: [] };
  const pf = item?.profil || {};
  const nom = [u.nom, u.postnom, u.prenom].filter(Boolean).join(" ") || "Agriculteur";
  const ans = age(u.date_naiss);
  const surface = ha(u.hectare_cultive);
  const verifie = u.statut_verification === "verifie";
  const lieu = [pf.territoire, pf.province].filter(Boolean).join(", ");
  const adhesion = item?.date_adhesion || item?.createdAt;
  const exp = item?.date_expiration_carte ? new Date(item.date_expiration_carte) : null;
  const carteValide = exp && exp.getTime() > Date.now();
  const parProduit: any[] = a.par_produit || [];
  const maxApports = Math.max(1, ...parProduit.map((p) => p.apports));
  const kyc = Number(u.kyc_completion) || 0;
  const rendement = surface && a.production_kg ? a.production_kg / surface : 0;

  return (
    <div className="flex min-h-full flex-col bg-slate-50">
      {/* En-tête */}
      <div className="bg-gradient-to-br from-emerald-700 to-emerald-900 px-6 pb-16 pt-7 text-white">
        <p className="text-[12px] font-medium uppercase tracking-wider text-emerald-200">Fiche agriculteur</p>
      </div>
      <div className="-mt-12 px-6">
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80">
          <div className="flex items-start gap-4">
            <Photo u={u} />
            <div className="min-w-0 flex-1 pt-1">
              <h2 className="flex flex-wrap items-center gap-1.5 text-[19px] font-extrabold leading-tight text-slate-900">
                {nom}{verifie && <BadgeCheck size={19} className="text-emerald-600" aria-label="Identité vérifiée" />}
              </h2>
              <p className="mt-0.5 text-[13px] text-slate-500">
                {[femme(u.sexe) ? "Femme" : homme(u.sexe) ? "Homme" : null, ans ? `${ans} ans` : null, lieu || null].filter(Boolean).join(" · ") || "Profil à compléter"}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold ring-1 ${verifie ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-amber-50 text-amber-800 ring-amber-200"}`}>
                  {verifie ? <BadgeCheck size={12} /> : <ShieldAlert size={12} />}{verifie ? "Identité vérifiée" : "Vérification en attente"}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-1.5 py-0.5 text-[11.5px] font-semibold text-slate-600 ring-1 ring-slate-200"><Building2 size={12} />{c.sigle || c.cooperative}{item?.adhesion_secondaire ? " · secondaire" : ""}</span>
                <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold ring-1 ${carteValide ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : exp ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-slate-50 text-slate-600 ring-slate-200"}`}>
                  <CreditCard size={12} />{carteValide ? "Carte PVC valide" : exp ? "Carte expirée" : "Carte QR"}
                </span>
              </div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {u.phone && <a href={`tel:${u.phone}`} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-800"><Phone size={14} />{u.phone}</a>}
            {u.email && <a href={`mailto:${u.email}`} className="inline-flex max-w-full items-center gap-1.5 truncate rounded-lg px-3 py-1.5 text-[12.5px] font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"><Mail size={14} />{u.email}</a>}
            {!u.phone && <span className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] text-slate-500 ring-1 ring-slate-200"><PhoneOff size={14} />Pas de téléphone</span>}
          </div>
        </div>
      </div>

      <div className="space-y-4 px-6 py-5">
        {/* Chiffres clés */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Tuile Icone={Scale} label="Production" valeur={a.production_kg ? poids(a.production_kg) : "—"} aide={a.production_kg && parProduit.some((p) => !/^(kg|kilo|t$|tonne)/i.test(p.unite || "")) ? "hors sacs et autres unités" : undefined} />
          <Tuile Icone={Wheat} label="Apports" valeur={fr(a.apports)} aide={a.dernier_apport ? `dernier le ${date(a.dernier_apport, { day: "numeric", month: "short" })}` : undefined} />
          <Tuile Icone={LandPlot} label="Superficie" valeur={surface ? `${fr(surface, 2)} ha` : "—"} aide={rendement ? `${fr(rendement)} kg / ha` : undefined} />
          <Tuile Icone={CalendarDays} label="Membre depuis" valeur={duree(adhesion) || "—"} aide={date(adhesion, { month: "short", year: "numeric" }) || undefined} />
        </div>

        {/* Production apportée */}
        <Section titre="Production apportée" Icone={Wheat} aide={a.premier_apport ? `du ${date(a.premier_apport, { day: "numeric", month: "short" })} au ${date(a.dernier_apport, { day: "numeric", month: "short", year: "numeric" })}` : undefined}>
          {parProduit.length ? (
            <ul className="space-y-2.5">
              {parProduit.map((p) => (
                <li key={`${p.produit}|${p.unite}`}>
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
                    <span className="truncate font-medium text-slate-800">{p.produit}</span>
                    <span className="shrink-0 font-semibold text-slate-900">{fr(p.quantite, 2)} {p.unite || ""} <span className="font-normal text-slate-400">· {p.apports} apport{p.apports > 1 ? "s" : ""}</span></span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${(p.apports / maxApports) * 100}%` }} /></div>
                </li>
              ))}
              <li className="pt-1 text-[11.5px] text-slate-400">Barres : nombre d&apos;apports par produit et unité.</li>
            </ul>
          ) : (
            <p className="rounded-xl bg-slate-50 p-3 text-[13px] text-slate-500">Aucun apport enregistré pour ce membre.</p>
          )}
        </Section>

        {/* Parcelles relevées au GPS (POS) */}
        {u.id ? <ParcellesAgriculteur idUser={Number(u.id)} surfaceDeclaree={surface} /> : null}

        {/* Exploitation */}
        <Section titre="Exploitation" Icone={Sprout}>
          <dl className="divide-y divide-slate-100">
            <Ligne label="Superficie cultivée" valeur={surface ? `${fr(surface, 2)} ha` : null} />
            <Ligne label="Cultures" valeur={(pf.cultures || []).length ? (
              <span className="flex flex-wrap justify-end gap-1">{pf.cultures.map((x: string) => <span key={x} className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11.5px] font-semibold text-emerald-700 ring-1 ring-emerald-200">{x}</span>)}</span>
            ) : null} />
            <Ligne label="Type d'agriculture" valeur={(pf.types_agriculture || []).length ? pf.types_agriculture.join(", ") : null} />
            <Ligne label="Localisation" valeur={lieu || null} />
          </dl>
        </Section>

        {/* Identité et ménage */}
        <Section titre="Identité et ménage" Icone={UserRound}>
          <dl className="divide-y divide-slate-100">
            <Ligne label="Sexe" valeur={femme(u.sexe) ? "Femme" : homme(u.sexe) ? "Homme" : null} />
            <Ligne label="Date de naissance" valeur={date(u.date_naiss) ? `${date(u.date_naiss)}${ans ? ` (${ans} ans)` : ""}` : null} />
            <Ligne label="État civil" valeur={libelle(u.etat_civil)} />
            <Ligne label="Taille du ménage" valeur={u.taille_menage ? `${u.taille_menage} personne${u.taille_menage > 1 ? "s" : ""}` : null} />
            <Ligne label="Téléphone personnel" valeur={u.a_telephone === false || u.a_telephone === 0 ? "Non (joignable via un proche)" : u.phone || null} />
            <Ligne label="Mobile money" valeur={u.operateur_mobile_money ? <span className="inline-flex items-center gap-1"><Smartphone size={13} />{u.operateur_mobile_money}</span> : null} />
            <Ligne label="Inscrit sur HewAgri" valeur={date(u.createdAt)} />
          </dl>
          <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5">
            <div className="mb-1 flex justify-between text-[12px]"><span className="text-slate-500">Dossier KYC complété</span><span className="font-semibold text-slate-800">{kyc} %</span></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-200"><div className={`h-full rounded-full ${kyc >= 80 ? "bg-emerald-600" : kyc >= 40 ? "bg-amber-500" : "bg-rose-500"}`} style={{ width: `${Math.min(100, kyc)}%` }} /></div>
          </div>
        </Section>

        {/* Coopérative */}
        <Section titre="Coopérative" Icone={Building2}>
          <div className="mb-2 flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[12px] font-bold text-emerald-800 ring-1 ring-emerald-200">{(c.sigle || c.cooperative || "?").slice(0, 4).toUpperCase()}</div>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold text-slate-900">{c.cooperative}</p>
              <p className="text-[12px] text-slate-500">{Number(c.isformel) === 1 ? "Coopérative formelle" : "Organisation informelle"}{item?.adhesion_secondaire ? " · adhésion secondaire" : " · coopérative principale"}</p>
            </div>
          </div>
          <dl className="divide-y divide-slate-100">
            <Ligne label="Adhésion" valeur={date(adhesion)} />
            <Ligne label="Carte de membre" valeur={carteValide ? `PVC valide jusqu'au ${date(exp)}` : exp ? `PVC expirée le ${date(exp)}` : "Carte QR (pas de carte PVC)"} />
            <Ligne label="Téléphone" valeur={c.phone || null} />
            <Ligne label="E-mail" valeur={c.email || null} />
            <Ligne label="Adresse" valeur={c.adresse ? <span className="inline-flex items-center gap-1"><MapPin size={12} />{c.adresse}</span> : null} />
          </dl>
        </Section>
      </div>
    </div>
  );
}
