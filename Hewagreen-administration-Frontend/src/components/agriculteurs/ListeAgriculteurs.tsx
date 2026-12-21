"use client";

import React, { useMemo, useState } from "react";
import { Pagination, Tooltip } from "antd";
import {
  ArrowDownWideNarrow, BadgeCheck, Building2, CalendarClock, CreditCard, LandPlot, MapPin, Phone, PhoneOff, Scale, ShieldAlert,
  Sprout, Users, UsersRound, Wheat,
} from "lucide-react";
import { baseURL } from "@/controller/api/config/baseUrl";

/**
 * Liste des agriculteurs membres (GET /members/list) : identité, coopérative,
 * exploitation déclarée et activité réelle (apports enregistrés). Les profils
 * et l'activité sont calculés côté serveur (helper.profilmembre.ts).
 */
interface Props {
  lignes: any[];
  detail: (item: any) => React.ReactNode;
}

const fr = (n: number, d = 0) => Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: d });
const poids = (kg: number) => (kg >= 1000 ? `${fr(kg / 1000, 1)} t` : `${fr(kg)} kg`);
const ha = (v: any) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : 0; };
const femme = (s: any) => /^f/i.test(String(s || ""));
const homme = (s: any) => /^(m|h)/i.test(String(s || ""));
const nomComplet = (u: any) => [u?.nom, u?.postnom, u?.prenom].filter(Boolean).join(" ") || "Sans nom";
const age = (d: any) => {
  if (!d) return null;
  const t = new Date(d).getTime(); if (!Number.isFinite(t)) return null;
  const a = Math.floor((Date.now() - t) / (365.25 * 86400000));
  return a > 10 && a < 110 ? a : null;
};
const ilYa = (iso?: string | null) => {
  if (!iso) return null;
  const j = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (j <= 0) return "aujourd'hui";
  if (j === 1) return "hier";
  if (j < 30) return `il y a ${j} j`;
  if (j < 365) return `il y a ${Math.round(j / 30)} mois`;
  return `il y a ${Math.round(j / 365)} an(s)`;
};
const initiales = (u: any) => ((u?.nom?.[0] || "") + (u?.prenom?.[0] || u?.postnom?.[0] || "")).toUpperCase() || "?";
const carteDe = (r: any): { libelle: string; ton: "vert" | "rouge" | "neutre" } => {
  const exp = r?.date_expiration_carte ? new Date(r.date_expiration_carte).getTime() : null;
  if (exp && exp > Date.now()) return { libelle: "Carte PVC valide", ton: "vert" };
  if (exp) return { libelle: "Carte expirée", ton: "rouge" };
  return { libelle: "Carte QR", ton: "neutre" };
};

const Puce = ({ Icone, children, ton = "neutre", titre }: { Icone?: any; children: React.ReactNode; ton?: "neutre" | "vert" | "ambre" | "rouge"; titre?: string }) => {
  const t = { neutre: "bg-slate-50 text-slate-600 ring-slate-200", vert: "bg-emerald-50 text-emerald-700 ring-emerald-200", ambre: "bg-amber-50 text-amber-800 ring-amber-200", rouge: "bg-rose-50 text-rose-700 ring-rose-200" }[ton];
  const el = <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11.5px] font-medium ring-1 ${t}`}>{Icone && <Icone size={12} />}{children}</span>;
  return titre ? <Tooltip title={titre}>{el}</Tooltip> : el;
};

const Avatar = ({ u }: { u: any }) => {
  const [echec, setEchec] = useState(false);
  if (u?.avatar && !echec) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`${baseURL}/${u.avatar}`} alt="" onError={() => setEchec(true)} className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-slate-200" />;
  }
  const f = femme(u?.sexe);
  return <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ring-1 ${f ? "bg-orange-50 text-orange-700 ring-orange-200" : "bg-sky-50 text-sky-700 ring-sky-200"}`}>{initiales(u)}</div>;
};

const TRIS = [
  { cle: "recents", libelle: "Plus récents" },
  { cle: "production", libelle: "Production" },
  { cle: "superficie", libelle: "Superficie" },
  { cle: "activite", libelle: "Dernier apport" },
  { cle: "nom", libelle: "Nom (A → Z)" },
] as const;
type Tri = (typeof TRIS)[number]["cle"];

const Choix = ({ valeur, options, onChange, label }: { valeur: string; options: [string, string][]; onChange: (v: string) => void; label: string }) => (
  <div className="flex items-center gap-0.5 rounded-xl bg-slate-100 p-0.5" role="group" aria-label={label}>
    {options.map(([v, l]) => (
      <button key={v} type="button" aria-pressed={valeur === v} onClick={() => onChange(v)}
        className={`rounded-lg px-2.5 py-1 text-[12.5px] font-medium transition ${valeur === v ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>{l}</button>
    ))}
  </div>
);

export default function ListeAgriculteurs({ lignes, detail }: Props) {
  const [coop, setCoop] = useState("toutes");
  const [sexe, setSexe] = useState("tous");
  const [activiteF, setActiviteF] = useState("tous");
  const [tri, setTri] = useState<Tri>("recents");
  const [page, setPage] = useState(1);
  const parPage = 15;

  // « Secondaire » seulement si le membre a vraiment une autre adhésion :
  // des adhésions uniques sans drapeau est_principale ne sont pas secondaires.
  const multi = useMemo(() => {
    const n = new Map<number, number>();
    lignes.forEach((r) => n.set(Number(r?.TblEcomUserId), (n.get(Number(r?.TblEcomUserId)) || 0) + 1));
    return n;
  }, [lignes]);
  const secondaire = (r: any) => r?.est_principale === false && (multi.get(Number(r?.TblEcomUserId)) || 0) > 1;

  const cooperatives = useMemo(() => {
    const m = new Map<string, { nom: string; n: number }>();
    lignes.forEach((r) => { const c = r?.__tbl_ecom_cooperative; if (!c) return; const k = String(c.id); const e = m.get(k) || { nom: c.sigle || c.cooperative, n: 0 }; e.n += 1; m.set(k, e); });
    return Array.from(m.entries()).sort((a, b) => a[1].nom.localeCompare(b[1].nom, "fr"));
  }, [lignes]);

  const filtres = useMemo(() => lignes.filter((r) => {
    const u = r?.__tbl_ecom_user;
    if (coop !== "toutes" && String(r?.__tbl_ecom_cooperative?.id) !== coop) return false;
    if (sexe === "f" && !femme(u?.sexe)) return false;
    if (sexe === "h" && !homme(u?.sexe)) return false;
    if (activiteF === "actifs" && !(r?.activite?.apports > 0)) return false;
    if (activiteF === "sans" && r?.activite?.apports > 0) return false;
    return true;
  }), [lignes, coop, sexe, activiteF]);

  const tries = useMemo(() => {
    const a = [...filtres];
    const t = (iso?: string | null) => (iso ? new Date(iso).getTime() : 0);
    if (tri === "production") a.sort((x, y) => (y?.activite?.production_kg || 0) - (x?.activite?.production_kg || 0));
    if (tri === "superficie") a.sort((x, y) => ha(y?.__tbl_ecom_user?.hectare_cultive) - ha(x?.__tbl_ecom_user?.hectare_cultive));
    if (tri === "activite") a.sort((x, y) => t(y?.activite?.dernier_apport) - t(x?.activite?.dernier_apport));
    if (tri === "nom") a.sort((x, y) => nomComplet(x?.__tbl_ecom_user).localeCompare(nomComplet(y?.__tbl_ecom_user), "fr"));
    if (tri === "recents") a.sort((x, y) => Number(y?.id) - Number(x?.id));
    return a;
  }, [filtres, tri]);

  const resume = useMemo(() => {
    let f = 0, h = 0, surface = 0, kg = 0, actifs = 0, cartes = 0, verifies = 0;
    filtres.forEach((r) => {
      const u = r?.__tbl_ecom_user;
      if (femme(u?.sexe)) f += 1; else if (homme(u?.sexe)) h += 1;
      surface += ha(u?.hectare_cultive);
      kg += r?.activite?.production_kg || 0;
      if (r?.activite?.apports > 0) actifs += 1;
      if (carteDe(r).ton === "vert") cartes += 1;
      if (u?.statut_verification === "verifie") verifies += 1;
    });
    return { f, h, surface, kg, actifs, cartes, verifies, total: filtres.length };
  }, [filtres]);

  const pageCourante = Math.min(page, Math.max(1, Math.ceil(tries.length / parPage)));
  const visibles = tries.slice((pageCourante - 1) * parPage, pageCourante * parPage);
  const partF = resume.f + resume.h ? Math.round((resume.f / (resume.f + resume.h)) * 100) : 0;
  const reinit = (fn: (v: any) => void) => (v: any) => { fn(v); setPage(1); };

  return (
    <div className="space-y-4">
      {/* Chiffres de la sélection */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
          <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Users size={14} className="text-emerald-700" />Agriculteurs</p>
          <p className="mt-0.5 text-[20px] font-extrabold text-slate-900">{fr(resume.total)}</p>
          <p className="text-[11.5px] text-slate-500">{fr(resume.verifies)} vérifiés · {fr(resume.cartes)} carte{resume.cartes > 1 ? "s" : ""} PVC valide{resume.cartes > 1 ? "s" : ""}</p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
          <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><UsersRound size={14} className="text-emerald-700" />Femmes / hommes</p>
          <p className="mt-0.5 text-[20px] font-extrabold text-slate-900">{partF} % <span className="text-[12.5px] font-medium text-slate-500">de femmes</span></p>
          <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-slate-100" aria-label={`${resume.f} femmes, ${resume.h} hommes`}>
            <div className="h-full bg-[#f47230]" style={{ width: `${partF}%` }} />
            <div className="h-full bg-[#257de0]" style={{ width: `${resume.f + resume.h ? 100 - partF : 0}%`, marginLeft: resume.f && resume.h ? 2 : 0 }} />
          </div>
          <p className="mt-1 flex gap-3 text-[11.5px] text-slate-500">
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#f47230]" />{fr(resume.f)} femmes</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#257de0]" />{fr(resume.h)} hommes</span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
          <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><LandPlot size={14} className="text-emerald-700" />Superficie déclarée</p>
          <p className="mt-0.5 text-[20px] font-extrabold text-slate-900">{resume.surface ? `${fr(resume.surface, 1)} ha` : "—"}</p>
          <p className="text-[11.5px] text-slate-500">{resume.total && resume.surface ? `${fr(resume.surface / resume.total, 2)} ha en moyenne` : "non renseignée"}</p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
          <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Scale size={14} className="text-emerald-700" />Production enregistrée</p>
          <p className="mt-0.5 text-[20px] font-extrabold text-slate-900">{resume.kg ? poids(resume.kg) : "—"}</p>
          <p className="text-[11.5px] text-slate-500">{fr(resume.actifs)} agriculteur{resume.actifs > 1 ? "s" : ""} avec apports</p>
        </div>
      </div>

      {/* Filtres */}
      <div className="flex flex-wrap items-center gap-2.5">
        <select value={coop} onChange={(e) => reinit(setCoop)(e.target.value)} aria-label="Coopérative"
          className="max-w-[240px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[13px] font-medium text-slate-700 outline-none focus:border-emerald-500">
          <option value="toutes">Toutes les coopératives ({lignes.length})</option>
          {cooperatives.map(([id, c]) => <option key={id} value={id}>{c.nom} ({c.n})</option>)}
        </select>
        <Choix label="Sexe" valeur={sexe} onChange={reinit(setSexe)} options={[["tous", "Tous"], ["f", "Femmes"], ["h", "Hommes"]]} />
        <Choix label="Activité" valeur={activiteF} onChange={reinit(setActiviteF)} options={[["tous", "Tous"], ["actifs", "Avec apports"], ["sans", "Sans apport"]]} />
        <label className="ml-auto flex items-center gap-2 text-[12.5px] text-slate-500">
          <ArrowDownWideNarrow size={15} />Trier par
          <select value={tri} onChange={(e) => setTri(e.target.value as Tri)} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[13px] font-medium text-slate-700 outline-none focus:border-emerald-500">
            {TRIS.map((t) => <option key={t.cle} value={t.cle}>{t.libelle}</option>)}
          </select>
        </label>
      </div>

      {/* Liste */}
      {visibles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-14 text-center text-[13.5px] text-slate-500">Aucun agriculteur ne correspond à ces critères.</div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.5fr)_minmax(0,1.6fr)_minmax(0,1.5fr)_auto] gap-4 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-slate-400 xl:grid">
            <span>Agriculteur</span><span>Coopérative</span><span>Exploitation</span><span>Activité</span><span className="w-[72px]" />
          </div>
          <ul className="divide-y divide-slate-100">
            {visibles.map((r) => {
              const u = r?.__tbl_ecom_user || {};
              const c = r?.__tbl_ecom_cooperative || {};
              const a = r?.activite || {};
              const pf = r?.profil || {};
              const ans = age(u?.date_naiss);
              const surface = ha(u?.hectare_cultive);
              const carte = carteDe(r);
              const verifie = u?.statut_verification === "verifie";
              const lieu = [pf.territoire, pf.province].filter(Boolean).join(", ");
              const dernier = ilYa(a.dernier_apport);
              return (
                <li key={r.id} className="grid grid-cols-1 gap-3 px-4 py-3.5 transition hover:bg-emerald-50/30 sm:grid-cols-2 xl:grid-cols-[minmax(0,2.2fr)_minmax(0,1.5fr)_minmax(0,1.6fr)_minmax(0,1.5fr)_auto] xl:items-center xl:gap-4">
                  {/* Agriculteur */}
                  <div className="flex min-w-0 items-start gap-3 sm:col-span-2 xl:col-span-1">
                    <Avatar u={u} />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[14px] font-bold text-slate-900">{nomComplet(u)}</span>
                        {verifie ? <BadgeCheck size={15} className="text-emerald-600" aria-label="Identité vérifiée" /> : null}
                      </p>
                      <p className="text-[12px] text-slate-500">
                        {[femme(u?.sexe) ? "Femme" : homme(u?.sexe) ? "Homme" : null, ans ? `${ans} ans` : null, u?.taille_menage ? `ménage de ${u.taille_menage}` : null].filter(Boolean).join(" · ") || "Profil non renseigné"}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-slate-500">
                        {u?.phone ? <span className="inline-flex items-center gap-1"><Phone size={12} />{u.phone}</span>
                          : <span className="inline-flex items-center gap-1 text-slate-400"><PhoneOff size={12} />Sans téléphone</span>}
                        {lieu && <span className="inline-flex items-center gap-1"><MapPin size={12} />{lieu}</span>}
                      </div>
                    </div>
                  </div>

                  {/* Coopérative */}
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-800"><Building2 size={14} className="shrink-0 text-slate-400" /><span className="truncate" title={c.cooperative}>{c.cooperative || "—"}</span></p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {c.sigle && <Puce>{c.sigle}</Puce>}
                      {secondaire(r) && <Puce ton="ambre" titre="Membre rattaché à une autre coopérative principale">Secondaire</Puce>}
                      <Puce Icone={CreditCard} ton={carte.ton} titre={r?.date_expiration_carte ? `Expire le ${new Date(r.date_expiration_carte).toLocaleDateString("fr-FR")}` : undefined}>{carte.libelle}</Puce>
                    </div>
                    <p className="mt-1 text-[11.5px] text-slate-400">Membre depuis {new Date(r?.date_adhesion || r?.createdAt).toLocaleDateString("fr-FR", { month: "short", year: "numeric" })}</p>
                  </div>

                  {/* Exploitation */}
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-[13px] text-slate-700"><LandPlot size={14} className="text-slate-400" />{surface ? <b className="text-slate-900">{fr(surface, 2)} ha</b> : <span className="text-slate-400">Superficie non déclarée</span>}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {(pf.cultures || []).slice(0, 3).map((x: string) => <Puce key={x} Icone={Sprout} ton="vert">{x}</Puce>)}
                      {(pf.cultures || []).length > 3 && <Puce titre={pf.cultures.slice(3).join(", ")}>+{pf.cultures.length - 3}</Puce>}
                      {!(pf.cultures || []).length && <span className="text-[11.5px] text-slate-400">Cultures non déclarées</span>}
                    </div>
                    {(pf.types_agriculture || []).length > 0 && <p className="mt-1 truncate text-[11.5px] text-slate-500" title={pf.types_agriculture.join(", ")}>{pf.types_agriculture.join(" · ")}</p>}
                  </div>

                  {/* Activité */}
                  <div className="min-w-0">
                    {a.apports ? (
                      <>
                        <p className="flex items-baseline gap-1.5"><Wheat size={14} className="self-center text-slate-400" /><b className="text-[15px] text-slate-900">{a.production_kg ? poids(a.production_kg) : `${fr(a.apports)} apports`}</b>{a.production_kg ? <span className="text-[12px] text-slate-500">· {fr(a.apports)} apport{a.apports > 1 ? "s" : ""}</span> : null}</p>
                        {(a.produits || []).length > 0 && <p className="mt-0.5 truncate text-[12px] text-slate-600" title={a.produits.join(", ")}>{a.produits.join(", ")}</p>}
                        {dernier && <p className="mt-0.5 inline-flex items-center gap-1 text-[11.5px] text-slate-400"><CalendarClock size={12} />Dernier apport {dernier}</p>}
                      </>
                    ) : (
                      <p className="inline-flex items-center gap-1.5 text-[12.5px] text-slate-400"><ShieldAlert size={14} />Aucun apport enregistré</p>
                    )}
                  </div>

                  <div className="flex justify-end sm:col-span-2 xl:col-span-1">{detail({ ...r, adhesion_secondaire: secondaire(r) })}</div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {tries.length > parPage && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-[12.5px] text-slate-500">{(pageCourante - 1) * parPage + 1}–{Math.min(pageCourante * parPage, tries.length)} sur {tries.length}</span>
          <Pagination current={pageCourante} pageSize={parPage} total={tries.length} onChange={setPage} showSizeChanger={false} size="small" />
        </div>
      )}
    </div>
  );
}
