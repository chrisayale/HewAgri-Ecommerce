"use client";

import React, { useMemo, useState } from "react";
import { Dropdown, Pagination, Popconfirm, Tooltip } from "antd";
import {
  ArrowDownWideNarrow, Banknote, BadgeCheck, CalendarClock, Clock, CreditCard, Landmark, Mail, MapPin, MoreHorizontal,
  Pencil, Phone, Scale, ShoppingBag, Smartphone, Sprout, Trash2, Users, Warehouse, Wifi,
} from "lucide-react";
import { baseURL } from "@/controller/api/config/baseUrl";
import type { IndicateursCooperative } from "@/controller/tanstack/pilotage/pilotage.service";

/**
 * Liste des coopératives de l'admin : identité, statut, profil et activité
 * réelle (indicateurs de GET /statistiques/stat/cooperatives). Les actions
 * restent celles de la page (callbacks), réservées au super_admin.
 */
export type StatutCoop = "toutes" | "en_attente" | "active" | "inactive" | "rejetee";

interface Props {
  lignes: any[];
  toutes: any[];
  indicateurs?: Record<string, IndicateursCooperative>;
  chargementIndicateurs?: boolean;
  statut: StatutCoop;
  onStatut: (s: StatutCoop) => void;
  isSuperAdmin: boolean;
  onOuvrir: (item: any) => void;
  onValider: (id: number) => void;
  onRejeter: (id: number) => void;
  onDesactiver: (id: number) => void;
  onPos: (id: number) => void;
  onModifier: (item: any) => void;
  onSupprimer: (id: number) => void;
  detail: (item: any) => React.ReactNode;
}

const fr = (n: number, d = 0) => Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: d });
const compact = (n: number) => {
  const a = Math.abs(n || 0);
  if (a >= 1e9) return `${fr(n / 1e9, 1)} Md`;
  if (a >= 1e6) return `${fr(n / 1e6, 1)} M`;
  if (a >= 1e3) return `${fr(n / 1e3, 1)} k`;
  return fr(n);
};
const poids = (kg: number) => (kg >= 1000 ? `${fr(kg / 1000, 1)} t` : `${fr(kg)} kg`);
const statutDe = (c: any): Exclude<StatutCoop, "toutes"> => (c?.statut || "active");
const STATUTS: Record<Exclude<StatutCoop, "toutes">, { libelle: string; classe: string; point: string }> = {
  active: { libelle: "Active", classe: "bg-emerald-50 text-emerald-700 ring-emerald-200", point: "bg-emerald-500" },
  en_attente: { libelle: "En attente", classe: "bg-amber-50 text-amber-800 ring-amber-200", point: "bg-amber-500" },
  inactive: { libelle: "Inactive", classe: "bg-slate-100 text-slate-600 ring-slate-200", point: "bg-slate-400" },
  rejetee: { libelle: "Rejetée", classe: "bg-rose-50 text-rose-700 ring-rose-200", point: "bg-rose-500" },
};
const json = (v: any) => {
  if (Array.isArray(v) || (v && typeof v === "object")) return v;
  if (typeof v === "string" && v.trim()) { try { return JSON.parse(v); } catch { return null; } }
  return null;
};
const liste = (v: any): any[] => { const j = json(v); return Array.isArray(j) ? j : []; };
const ilYa = (iso?: string | null) => {
  if (!iso) return null;
  const j = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (j <= 0) return "aujourd'hui";
  if (j === 1) return "hier";
  if (j < 30) return `il y a ${j} j`;
  if (j < 365) return `il y a ${Math.round(j / 30)} mois`;
  return `il y a ${Math.round(j / 365)} an${j >= 730 ? "s" : ""}`;
};

/** Ce que la fiche contient déjà : sert à la jauge « profil » et à la liste des manques. */
function profilDe(c: any) {
  const banques = liste(c?.comptes_bancaires).filter((b: any) => b && (b.numero || b.banque || b.numero_compte));
  const momo = liste(c?.mobile_money).filter((m: any) => m && (m.numero || m.operateur));
  const cultures = liste(c?.cultures_cultivees).map((x: any) => (typeof x === "string" ? x : x?.nom || x?.culture)).filter(Boolean);
  const parcelles = liste(c?.parcelles_communautaires);
  const hectares = parcelles.reduce((s: number, p: any) => s + (Number(p?.superficie_ha) || 0), 0);
  const points: [string, boolean][] = [
    ["Logo", Boolean(c?.logo)],
    ["Description", Boolean(c?.description?.trim?.())],
    ["Téléphone", Boolean(c?.phone)],
    ["E-mail", Boolean(c?.email)],
    ["Adresse", Boolean(c?.adresse)],
    ["Position GPS", Boolean(c?.coordonnees_gps)],
    ["Date de création", Boolean(c?.date_creation)],
    ["Cultures", cultures.length > 0],
    ["Compte bancaire ou mobile money", banques.length + momo.length > 0],
    ["N° d'enregistrement", Boolean(c?.num_enregistrement) || Number(c?.isformel) !== 1],
  ];
  const faits = points.filter(([, ok]) => ok).length;
  return { banques, momo, cultures, hectares, pourcent: Math.round((faits / points.length) * 100), manques: points.filter(([, ok]) => !ok).map(([l]) => l) };
}

const initiales = (nom: string, sigle?: string) =>
  (sigle && sigle.length <= 4 ? sigle : (nom || "?").split(/\s+/).filter((m) => m.length > 2).slice(0, 2).map((m) => m[0]).join("")).toUpperCase() || "?";

const Logo = ({ c }: { c: any }) => {
  const [echec, setEchec] = useState(false);
  if (c?.logo && !echec) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`${baseURL}/${c.logo}`} alt="" onError={() => setEchec(true)} className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-slate-200" />;
  }
  return <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-50 to-emerald-100 text-[13px] font-bold text-emerald-800 ring-1 ring-emerald-200">{initiales(c?.cooperative, c?.sigle)}</div>;
};

const Mesure = ({ Icone, valeur, legende, aide }: { Icone: any; valeur: React.ReactNode; legende: string; aide?: React.ReactNode }) => (
  <div className="min-w-0">
    <p className="flex items-center gap-1 text-[11.5px] font-medium uppercase tracking-wide text-slate-400"><Icone size={12} />{legende}</p>
    <p className="mt-0.5 truncate text-[15px] font-bold text-slate-900">{valeur}</p>
    {aide && <p className="truncate text-[11.5px] text-slate-500">{aide}</p>}
  </div>
);

const Puce = ({ Icone, children, ton = "neutre", titre }: { Icone: any; children: React.ReactNode; ton?: "neutre" | "vert" | "ambre" | "rouge"; titre?: string }) => {
  const t = { neutre: "bg-slate-50 text-slate-600 ring-slate-200", vert: "bg-emerald-50 text-emerald-700 ring-emerald-200", ambre: "bg-amber-50 text-amber-800 ring-amber-200", rouge: "bg-rose-50 text-rose-700 ring-rose-200" }[ton];
  const el = <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium ring-1 ${t}`}><Icone size={12} />{children}</span>;
  return titre ? <Tooltip title={titre}>{el}</Tooltip> : el;
};

const TRIS = [
  { cle: "recentes", libelle: "Plus récentes" },
  { cle: "ventes", libelle: "Ventes" },
  { cle: "membres", libelle: "Membres" },
  { cle: "production", libelle: "Production" },
  { cle: "activite", libelle: "Dernière activité" },
  { cle: "nom", libelle: "Nom (A → Z)" },
] as const;
type Tri = (typeof TRIS)[number]["cle"];

export default function ListeCooperatives(p: Props) {
  const [tri, setTri] = useState<Tri>("recentes");
  const [page, setPage] = useState(1);
  const parPage = 10;
  const ind = (c: any): IndicateursCooperative | undefined => p.indicateurs?.[String(c?.id)];

  const comptes = useMemo(() => {
    const r: Record<StatutCoop, number> = { toutes: p.toutes.length, active: 0, en_attente: 0, inactive: 0, rejetee: 0 };
    p.toutes.forEach((c) => { r[statutDe(c)] += 1; });
    return r;
  }, [p.toutes]);

  const triees = useMemo(() => {
    const v = (c: any, k: keyof IndicateursCooperative) => Number(ind(c)?.[k] || 0);
    const t = (iso?: string | null) => (iso ? new Date(iso).getTime() : 0);
    const a = [...p.lignes];
    if (tri === "ventes") a.sort((x, y) => v(y, "ventes_cdf") - v(x, "ventes_cdf"));
    if (tri === "membres") a.sort((x, y) => v(y, "membres") - v(x, "membres"));
    if (tri === "production") a.sort((x, y) => v(y, "production_kg") - v(x, "production_kg"));
    if (tri === "activite") a.sort((x, y) => t(ind(y)?.derniere_activite) - t(ind(x)?.derniere_activite));
    if (tri === "nom") a.sort((x, y) => String(x?.cooperative || "").localeCompare(String(y?.cooperative || ""), "fr"));
    if (tri === "recentes") a.sort((x, y) => Number(y?.id) - Number(x?.id));
    return a;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.lignes, p.indicateurs, tri]);

  const totaux = useMemo(() => p.lignes.reduce((s, c) => {
    const i = ind(c);
    return { membres: s.membres + (i?.membres || 0), ventes: s.ventes + (i?.ventes_cdf || 0), production: s.production + (i?.production_kg || 0), a_livrer: s.a_livrer + (i?.commandes_a_livrer || 0) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, { membres: 0, ventes: 0, production: 0, a_livrer: 0 }), [p.lignes, p.indicateurs]);

  const pageCourante = Math.min(page, Math.max(1, Math.ceil(triees.length / parPage)));
  const visibles = triees.slice((pageCourante - 1) * parPage, pageCourante * parPage);
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div className="space-y-4">
      {/* Filtres par statut + tri */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrer par statut">
          {(["toutes", "active", "en_attente", "inactive", "rejetee"] as StatutCoop[]).map((s) => {
            const actif = p.statut === s;
            return (
              <button key={s} type="button" role="tab" aria-selected={actif} onClick={() => { p.onStatut(s); setPage(1); }}
                className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-[13px] font-medium ring-1 transition ${actif ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
                {s !== "toutes" && <span className={`h-1.5 w-1.5 rounded-full ${actif ? "bg-white" : STATUTS[s].point}`} />}
                {s === "toutes" ? "Toutes" : STATUTS[s].libelle}
                <span className={`rounded-md px-1.5 text-[11.5px] font-semibold ${actif ? "bg-white/20" : s === "en_attente" && comptes[s] ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-500"}`}>{comptes[s]}</span>
              </button>
            );
          })}
        </div>
        <label className="flex items-center gap-2 text-[12.5px] text-slate-500">
          <ArrowDownWideNarrow size={15} />Trier par
          <select value={tri} onChange={(e) => setTri(e.target.value as Tri)} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[13px] font-medium text-slate-700 outline-none focus:border-emerald-500">
            {TRIS.map((t) => <option key={t.cle} value={t.cle}>{t.libelle}</option>)}
          </select>
        </label>
      </div>

      {/* Totaux de la sélection */}
      <p className="-mb-2 text-[12px] text-slate-400">Totaux pour {p.lignes.length} coopérative{p.lignes.length > 1 ? "s" : ""} affichée{p.lignes.length > 1 ? "s" : ""}</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Users, l: "Membres", v: fr(totaux.membres) },
          { Icone: Banknote, l: "Ventes payées", v: `${compact(totaux.ventes)} CDF` },
          { Icone: Scale, l: "Production enregistrée", v: totaux.production ? poids(totaux.production) : "—" },
          { Icone: ShoppingBag, l: "Commandes à livrer", v: fr(totaux.a_livrer) },
        ].map(({ Icone, l, v }) => (
          <div key={l} className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700"><Icone size={17} /></span>
            <div>
              <p className="text-[12px] text-slate-500">{l}</p>
              <p className="text-[16px] font-bold text-slate-900">{p.chargementIndicateurs ? <span className="inline-block h-4 w-16 animate-pulse rounded bg-slate-100" /> : v}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Lignes */}
      {visibles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-14 text-center text-[13.5px] text-slate-500">Aucune coopérative ne correspond à ce filtre.</div>
      ) : (
        <ul className="space-y-3">
          {visibles.map((c) => {
            const i = ind(c);
            const st = STATUTS[statutDe(c)];
            const pr = profilDe(c);
            const formelle = Number(c?.isformel) === 1;
            const declares = Number(c?.nombre_membres_declares) || 0;
            const carteExp = c?.date_expiration_carte ? new Date(c.date_expiration_carte) : null;
            const carteOk = carteExp && carteExp.getTime() > Date.now();
            const activite = ilYa(i?.derniere_activite);
            const actions = p.isSuperAdmin ? [
              { key: "modifier", icon: <Pencil size={14} />, label: "Modifier la fiche", onClick: () => p.onModifier(c) },
              { type: "divider" as const },
              {
                key: "supprimer", danger: true, icon: <Trash2 size={14} />,
                label: <Popconfirm placement="left" title="Supprimer cette coopérative ?" description="Cette action la retire de la plateforme." okText="Supprimer" cancelText="Non" okButtonProps={{ danger: true }} onConfirm={() => p.onSupprimer(c.id)}><span>Supprimer</span></Popconfirm>,
              },
            ] : [];
            return (
              <li key={c.id}
                onClick={() => p.onOuvrir(c)}
                className={`group rounded-2xl border bg-white p-4 transition hover:border-emerald-200 hover:shadow-[0_10px_28px_-16px_rgba(21,128,61,0.45)] ${statutDe(c) === "en_attente" ? "border-amber-200" : "border-slate-200/80"} ${p.isSuperAdmin ? "cursor-pointer" : ""}`}>
                <div className="flex flex-col gap-4 xl:flex-row xl:items-center">
                  {/* Identité */}
                  <div className="flex min-w-0 items-start gap-3 xl:w-[33%]">
                    <Logo c={c} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="break-words text-[15px] font-bold leading-snug text-slate-900 group-hover:text-emerald-800">{c?.cooperative}</h3>
                        {c?.sigle && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">{c.sigle}</span>}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className={`inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold ring-1 ${st.classe}`}><span className={`h-1.5 w-1.5 rounded-full ${st.point}`} />{st.libelle}</span>
                        <Puce Icone={formelle ? BadgeCheck : Sprout} ton={formelle ? "vert" : "neutre"}>{formelle ? "Formelle" : "Informelle"}</Puce>
                        {c?.forme_juridique && <Puce Icone={Landmark}>{String(c.forme_juridique).replace(/_/g, " ")}</Puce>}
                      </div>
                      {c?.description && <p className="mt-1.5 line-clamp-1 text-[12.5px] text-slate-500" title={c.description}>{c.description}</p>}
                      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-slate-500">
                        {c?.phone && <span className="inline-flex items-center gap-1"><Phone size={12} />{c.phone}</span>}
                        {c?.email && <span className="inline-flex max-w-[220px] items-center gap-1 truncate"><Mail size={12} />{c.email}</span>}
                        {(c?.adresse || c?.centre_collecte_ville) && <span className="inline-flex max-w-[240px] items-center gap-1 truncate"><MapPin size={12} />{c.adresse || c.centre_collecte_ville}</span>}
                      </div>
                    </div>
                  </div>

                  {/* Activité réelle */}
                  <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-slate-50/70 px-4 py-3 sm:grid-cols-4">
                    <Mesure Icone={Users} legende="Membres" valeur={i ? fr(i.membres) : "—"}
                      aide={i?.membres_30j ? <span className="font-semibold text-emerald-700">+{fr(i.membres_30j)} en 30 j</span> : declares ? `${fr(declares)} déclarés` : undefined} />
                    <Mesure Icone={Banknote} legende="Ventes" valeur={i?.ventes_cdf ? `${compact(i.ventes_cdf)} CDF` : "—"}
                      aide={i?.commandes_payees ? `${fr(i.commandes_payees)} cmd · ${fr(i.clients)} client${i.clients > 1 ? "s" : ""}` : undefined} />
                    <Mesure Icone={Scale} legende="Production" valeur={i?.production_kg ? poids(i.production_kg) : i?.apports ? `${fr(i.apports)} apports` : "—"}
                      aide={i?.production_kg ? `${fr(i.apports)} apports` : pr.hectares ? `${fr(pr.hectares, 1)} ha déclarés` : undefined} />
                    <Mesure Icone={Warehouse} legende="Stock" valeur={i?.stocks ? `${fr(i.stocks)} lot${i.stocks > 1 ? "s" : ""}` : "—"}
                      aide={i?.commandes_a_livrer ? <span className="font-semibold text-amber-700">{i.commandes_a_livrer} à livrer</span> : undefined} />
                  </div>

                  {/* Profil + actions */}
                  <div className="flex flex-col gap-2.5 xl:w-[27%]">
                    <div className="flex flex-wrap gap-1.5">
                      {pr.cultures.slice(0, 3).map((x: string) => <Puce key={x} Icone={Sprout}>{x}</Puce>)}
                      {pr.cultures.length > 3 && <Puce Icone={Sprout} titre={pr.cultures.slice(3).join(", ")}>+{pr.cultures.length - 3}</Puce>}
                      {pr.banques.length > 0 && <Puce Icone={Landmark} ton="vert" titre={pr.banques.map((b: any) => b.banque || b.nom_banque).filter(Boolean).join(", ") || undefined}>Banque</Puce>}
                      {pr.momo.length > 0 && <Puce Icone={Smartphone} ton="vert">Mobile money</Puce>}
                      {carteExp && <Puce Icone={CreditCard} ton={carteOk ? "vert" : "rouge"} titre={`Carte ${carteOk ? "valide jusqu'au" : "expirée le"} ${carteExp.toLocaleDateString("fr-FR")}`}>{carteOk ? "Carte valide" : "Carte expirée"}</Puce>}
                    </div>
                    <Tooltip title={pr.manques.length ? `À compléter : ${pr.manques.join(", ")}` : "Fiche complète"}>
                      <div>
                        <div className="mb-1 flex justify-between text-[11.5px]">
                          <span className="text-slate-500">Profil complété</span>
                          <span className="font-semibold text-slate-700">{pr.pourcent} %</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div className={`h-full rounded-full ${pr.pourcent >= 80 ? "bg-emerald-600" : pr.pourcent >= 50 ? "bg-amber-500" : "bg-rose-500"}`} style={{ width: `${pr.pourcent}%` }} />
                        </div>
                      </div>
                    </Tooltip>
                    <span className="inline-flex items-center gap-1 text-[11.5px] text-slate-400">
                      {activite ? <><Clock size={12} />Dernière activité {activite}</> : <><CalendarClock size={12} />Aucune activité enregistrée</>}
                    </span>
                    <div className="flex items-center justify-end" onClick={stop}>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {p.isSuperAdmin && statutDe(c) === "en_attente" && (
                          <>
                            <Popconfirm title="Valider cette coopérative" description="Elle deviendra active immédiatement." okText="Valider" cancelText="Non" onConfirm={() => p.onValider(c.id)}>
                              <button type="button" className="rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-800">Valider</button>
                            </Popconfirm>
                            <button type="button" onClick={() => p.onRejeter(c.id)} className="rounded-lg px-2.5 py-1.5 text-[12px] font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50">Rejeter</button>
                          </>
                        )}
                        {p.isSuperAdmin && statutDe(c) === "active" && (
                          <Tooltip title="Ouvrir le POS mobile de cette coopérative">
                            <button type="button" onClick={() => p.onPos(c.id)} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold text-sky-700 ring-1 ring-sky-200 hover:bg-sky-50"><Wifi size={13} />POS</button>
                          </Tooltip>
                        )}
                        {p.isSuperAdmin && (statutDe(c) === "inactive" || statutDe(c) === "rejetee") && (
                          <Popconfirm title="Activer cette coopérative" okText="Activer" cancelText="Non" onConfirm={() => p.onValider(c.id)}>
                            <button type="button" className="rounded-lg px-2.5 py-1.5 text-[12px] font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50">Activer</button>
                          </Popconfirm>
                        )}
                        {p.detail(c)}
                        {p.isSuperAdmin && (
                          <Dropdown trigger={["click"]} placement="bottomRight" menu={{
                            items: [
                              ...(statutDe(c) === "active" ? [{
                                key: "desactiver",
                                label: <Popconfirm placement="left" title="Désactiver cette coopérative" description="Elle pourra être réactivée ensuite." okText="Désactiver" cancelText="Non" onConfirm={() => p.onDesactiver(c.id)}><span>Désactiver</span></Popconfirm>,
                              }] : []),
                              ...actions,
                            ],
                          }}>
                            <button type="button" aria-label="Plus d'actions" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50"><MoreHorizontal size={16} /></button>
                          </Dropdown>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {triees.length > parPage && (
        <div className="flex items-center justify-between pt-1">
          <span className="text-[12.5px] text-slate-500">{(pageCourante - 1) * parPage + 1}–{Math.min(pageCourante * parPage, triees.length)} sur {triees.length}</span>
          <Pagination current={pageCourante} pageSize={parPage} total={triees.length} onChange={setPage} showSizeChanger={false} size="small" />
        </div>
      )}
    </div>
  );
}
