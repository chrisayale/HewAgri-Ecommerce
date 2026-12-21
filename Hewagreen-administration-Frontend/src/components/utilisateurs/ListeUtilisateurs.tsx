"use client";

import React, { useMemo, useState } from "react";
import { Pagination, Popconfirm, Tooltip } from "antd";
import {
  ArrowDownWideNarrow, BadgeCheck, Building, CircleAlert, Handshake, Landmark, Mail, MapPin, Pencil, Phone, ShieldCheck, ShoppingBag,
  Trash2, Truck, UserCog, Users, UserRound,
} from "lucide-react";
import { baseURL } from "@/controller/api/config/baseUrl";

/**
 * Liste des comptes de la plateforme (GET /users/list) : rôles, état du
 * compte, localisation. Actions de la page conservées (callbacks).
 */
export const ROLES: Record<string, { libelle: string; Icone: any; groupe: "equipe" | "client" | "partenaire" }> = {
  super_admin: { libelle: "Super admin", Icone: ShieldCheck, groupe: "equipe" },
  admin: { libelle: "Admin", Icone: ShieldCheck, groupe: "equipe" },
  manager: { libelle: "Gestionnaire", Icone: UserCog, groupe: "equipe" },
  agent: { libelle: "Agent", Icone: UserRound, groupe: "equipe" },
  client: { libelle: "Client", Icone: ShoppingBag, groupe: "client" },
  banque_partenaire: { libelle: "Banque partenaire", Icone: Landmark, groupe: "partenaire" },
  partenaire: { libelle: "Partenaire", Icone: Handshake, groupe: "partenaire" },
  transporteur_partenaire: { libelle: "Transporteur", Icone: Truck, groupe: "partenaire" },
};
export const libelleRole = (r: string) => ROLES[r]?.libelle || String(r || "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
export const nomUtilisateur = (u: any) => [u?.nom, u?.postnom, u?.prenom].filter(Boolean).join(" ") || "Sans nom";
export const ilYa = (iso?: string | null) => {
  if (!iso) return null;
  const j = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (j <= 0) return "aujourd'hui";
  if (j === 1) return "hier";
  if (j < 30) return `il y a ${j} j`;
  if (j < 365) return `il y a ${Math.round(j / 30)} mois`;
  return `il y a ${Math.round(j / 365)} an(s)`;
};
const fr = (n: number) => Number(n || 0).toLocaleString("fr-FR");
const rolesDe = (u: any): string[] => (u?.__tbl_ecom_roles || []).map((r: any) => r?.role).filter(Boolean);
const valide = (u: any) => Number(u?.isvalidated) === 1;

export const AvatarUtilisateur = ({ u, taille = 44 }: { u: any; taille?: number }) => {
  const [echec, setEchec] = useState(false);
  const ini = ((u?.nom?.[0] || "") + (u?.prenom?.[0] || u?.postnom?.[0] || "")).toUpperCase() || "?";
  const style = { width: taille, height: taille };
  // Avatar par défaut du serveur (silhouette) : on préfère les initiales.
  if (u?.avatar && !/default|avatar\.(png|jpg)$/i.test(u.avatar) && !echec) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`${baseURL}/${u.avatar}`} alt="" onError={() => setEchec(true)} style={style} className="shrink-0 rounded-full object-cover ring-1 ring-slate-200" />;
  }
  return <div style={style} className="flex shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[13px] font-bold text-emerald-800 ring-1 ring-emerald-200">{ini}</div>;
};

const Choix = ({ valeur, options, onChange, label }: { valeur: string; options: [string, string][]; onChange: (v: string) => void; label: string }) => (
  <div className="flex items-center gap-0.5 rounded-xl bg-slate-100 p-0.5" role="group" aria-label={label}>
    {options.map(([v, l]) => (
      <button key={v} type="button" aria-pressed={valeur === v} onClick={() => onChange(v)}
        className={`rounded-lg px-2.5 py-1 text-[12.5px] font-medium transition ${valeur === v ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>{l}</button>
    ))}
  </div>
);

interface Props {
  lignes: any[];
  onModifier: (u: any) => void;
  onSupprimer: (id: number) => void;
  detail: (u: any) => React.ReactNode;
}

export default function ListeUtilisateurs({ lignes, onModifier, onSupprimer, detail }: Props) {
  const [role, setRole] = useState("tous");
  const [compte, setCompte] = useState("tous");
  const [tri, setTri] = useState("recents");
  const [page, setPage] = useState(1);
  const parPage = 15;

  const stats = useMemo(() => {
    const parRole: Record<string, number> = {};
    let equipe = 0, clients = 0, partenaires = 0, valides = 0, recents = 0;
    const il30 = Date.now() - 30 * 86400000;
    lignes.forEach((u) => {
      const rs = rolesDe(u);
      rs.forEach((r) => { parRole[r] = (parRole[r] || 0) + 1; });
      if (rs.some((r) => ROLES[r]?.groupe === "equipe")) equipe += 1;
      if (rs.includes("client")) { clients += 1; if (new Date(u?.createdAt).getTime() >= il30) recents += 1; }
      if (rs.some((r) => ROLES[r]?.groupe === "partenaire")) partenaires += 1;
      if (valide(u)) valides += 1;
    });
    return { parRole, equipe, clients, partenaires, valides, recents, total: lignes.length };
  }, [lignes]);

  const rolesPresents = useMemo(() => Object.keys(ROLES).filter((r) => stats.parRole[r]).concat(Object.keys(stats.parRole).filter((r) => !ROLES[r])), [stats]);

  const filtres = useMemo(() => {
    const a = lignes.filter((u) => {
      if (role !== "tous" && !rolesDe(u).includes(role)) return false;
      if (compte === "valides" && !valide(u)) return false;
      if (compte === "attente" && valide(u)) return false;
      return true;
    });
    if (tri === "nom") a.sort((x, y) => nomUtilisateur(x).localeCompare(nomUtilisateur(y), "fr"));
    else a.sort((x, y) => new Date(y?.createdAt).getTime() - new Date(x?.createdAt).getTime() || Number(y?.id) - Number(x?.id));
    return a;
  }, [lignes, role, compte, tri]);

  const pageCourante = Math.min(page, Math.max(1, Math.ceil(filtres.length / parPage)));
  const visibles = filtres.slice((pageCourante - 1) * parPage, pageCourante * parPage);
  const pctValides = stats.total ? Math.round((stats.valides / stats.total) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Users, l: "Comptes", v: fr(stats.total), aide: `${pctValides} % confirmés` },
          { Icone: ShoppingBag, l: "Clients", v: fr(stats.clients), aide: stats.recents ? `+${fr(stats.recents)} en 30 jours` : "acheteurs de la boutique" },
          { Icone: Building, l: "Équipe et coopératives", v: fr(stats.equipe), aide: "admins, gestionnaires, agents" },
          { Icone: Handshake, l: "Partenaires", v: fr(stats.partenaires), aide: "banques, transporteurs…" },
        ].map(({ Icone, l, v, aide }) => (
          <div key={l} className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone size={14} className="text-emerald-700" />{l}</p>
            <p className="mt-0.5 text-[22px] font-extrabold text-slate-900">{v}</p>
            <p className="text-[11.5px] text-slate-500">{aide}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrer par rôle">
        {["tous", ...rolesPresents].map((r) => {
          const actif = role === r;
          const R = ROLES[r];
          return (
            <button key={r} type="button" role="tab" aria-selected={actif} onClick={() => { setRole(r); setPage(1); }}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-medium ring-1 transition ${actif ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
              {R && <R.Icone size={14} />}{r === "tous" ? "Tous les rôles" : libelleRole(r)}
              <span className={`rounded-md px-1.5 text-[11.5px] font-semibold ${actif ? "bg-white/20" : "bg-slate-100 text-slate-500"}`}>{r === "tous" ? stats.total : stats.parRole[r]}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <Choix label="État du compte" valeur={compte} onChange={(v) => { setCompte(v); setPage(1); }} options={[["tous", "Tous"], ["valides", "Confirmés"], ["attente", "Non confirmés"]]} />
        <label className="ml-auto flex items-center gap-2 text-[12.5px] text-slate-500">
          <ArrowDownWideNarrow size={15} />Trier par
          <select value={tri} onChange={(e) => setTri(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[13px] font-medium text-slate-700 outline-none focus:border-emerald-500">
            <option value="recents">Plus récents</option>
            <option value="nom">Nom (A → Z)</option>
          </select>
        </label>
      </div>

      {visibles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-14 text-center text-[13.5px] text-slate-500">Aucun compte ne correspond à ces critères.</div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          <div className="hidden grid-cols-[minmax(0,2.4fr)_minmax(0,1.6fr)_minmax(0,1.4fr)_minmax(0,1.2fr)_auto] gap-4 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-slate-400 xl:grid">
            <span>Utilisateur</span><span>Rôles</span><span>Compte</span><span>Inscription</span><span className="w-[150px]" />
          </div>
          <ul className="divide-y divide-slate-100">
            {visibles.map((u) => {
              const rs = rolesDe(u);
              const lieu = [u?.__tbl_ecom_village?.village, u?.__tbl_ecom_territoire?.territoire, u?.__tbl_ecom_province?.province].filter(Boolean).join(", ");
              const ok = valide(u);
              const verifie = u?.statut_verification === "verifie";
              return (
                <li key={u.id} className="grid grid-cols-1 gap-3 px-4 py-3.5 transition hover:bg-emerald-50/30 sm:grid-cols-2 xl:grid-cols-[minmax(0,2.4fr)_minmax(0,1.6fr)_minmax(0,1.4fr)_minmax(0,1.2fr)_auto] xl:items-center xl:gap-4">
                  <div className="flex min-w-0 items-center gap-3 sm:col-span-2 xl:col-span-1">
                    <AvatarUtilisateur u={u} />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5"><span className="truncate text-[14px] font-bold text-slate-900">{nomUtilisateur(u)}</span>{verifie && <BadgeCheck size={15} className="shrink-0 text-emerald-600" aria-label="Identité vérifiée" />}</p>
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-slate-500">
                        {u?.email && <span className="inline-flex min-w-0 max-w-[240px] items-center gap-1 truncate"><Mail size={12} className="shrink-0" />{u.email}</span>}
                        {u?.phone && <span className="inline-flex items-center gap-1"><Phone size={12} />{u.phone}</span>}
                        {lieu && <span className="inline-flex items-center gap-1"><MapPin size={12} />{lieu}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {rs.length ? rs.map((r) => { const R = ROLES[r]; return (
                      <span key={r} className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold ring-1 ${R?.groupe === "equipe" ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : R?.groupe === "partenaire" ? "bg-sky-50 text-sky-800 ring-sky-200" : "bg-slate-50 text-slate-700 ring-slate-200"}`}>
                        {R && <R.Icone size={12} />}{libelleRole(r)}
                      </span>
                    ); }) : <span className="text-[12px] text-slate-400">Aucun rôle</span>}
                  </div>
                  <div>
                    <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold ring-1 ${ok ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-amber-50 text-amber-800 ring-amber-200"}`}>
                      {ok ? <BadgeCheck size={12} /> : <CircleAlert size={12} />}{ok ? "Compte confirmé" : "Non confirmé"}
                    </span>
                    {u?.kyc_completion ? <p className="mt-1 text-[11.5px] text-slate-500">KYC {u.kyc_completion} %</p> : null}
                  </div>
                  <div className="text-[12.5px]">
                    <p className="font-medium text-slate-700">{new Date(u?.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}</p>
                    <p className="text-[11.5px] text-slate-400">{ilYa(u?.createdAt)}</p>
                  </div>
                  <div className="flex items-center justify-end gap-1.5 sm:col-span-2 xl:col-span-1">
                    <Tooltip title="Modifier le compte et ses rôles">
                      <button type="button" onClick={() => onModifier(u)} aria-label="Modifier" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 ring-1 ring-slate-200 hover:bg-white"><Pencil size={14} /></button>
                    </Tooltip>
                    <Popconfirm placement="left" title="Supprimer cet utilisateur ?" description="Son compte sera retiré de la plateforme." okText="Supprimer" cancelText="Non" okButtonProps={{ danger: true }} onConfirm={() => onSupprimer(u.id)}>
                      <button type="button" aria-label="Supprimer" className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50"><Trash2 size={14} /></button>
                    </Popconfirm>
                    {detail(u)}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {filtres.length > parPage && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-[12.5px] text-slate-500">{(pageCourante - 1) * parPage + 1}–{Math.min(pageCourante * parPage, filtres.length)} sur {filtres.length}</span>
          <Pagination current={pageCourante} pageSize={parPage} total={filtres.length} onChange={setPage} showSizeChanger={false} size="small" />
        </div>
      )}
    </div>
  );
}
