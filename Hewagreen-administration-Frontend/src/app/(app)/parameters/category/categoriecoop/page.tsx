"use client";

import { Drawer, Empty, Form, Input, Modal, Popconfirm, Spin, Tooltip, message } from "antd";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "react-query";
import {
  AlertTriangle, ArrowRight, CheckCircle2, Layers, Pencil, Plus, Printer, Search, Smartphone, Trash2, UserCheck, Users,
} from "lucide-react";
import useAuth from "@/controller/hooks/useAuth";
import {
  _categoriesAvecStats, _enregistrerCategorie, _supprimerCategorie,
  CategorieAvecStats, CooperativeDeCategorie, StatsCategorie, StatutCooperative,
} from "@/controller/tanstack/categorieCooperative/getCategCooperative.service";
import { generateCategCooperativePdf } from "@/components/docs/categcooperative";

/* ------------------------------------------------------------------ */
/*  Outils                                                             */
/* ------------------------------------------------------------------ */

const nf = (n?: number | null) => (n ?? 0).toLocaleString("fr-FR");
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
/** Teintes des catégories, de la plus petite tranche à la plus grande. */
const TEINTES = ["#65A30D", "#059669", "#0F766E", "#1D4ED8", "#7C3AED", "#B45309"];
const STATUTS: Record<StatutCooperative, { label: string; cls: string }> = {
  active: { label: "Active", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  en_attente: { label: "En attente", cls: "bg-amber-50 text-amber-700 ring-amber-200" },
  inactive: { label: "Suspendue", cls: "bg-slate-100 text-slate-600 ring-slate-200" },
  rejetee: { label: "Rejetée", cls: "bg-rose-50 text-rose-700 ring-rose-200" },
};

type Tranche = { min: number; max: number | null } | null;
/** Même lecture que le serveur (controller.categscoopec.ts → trancheDepuisLibelle). */
const lireTranche = (libelle?: string): Tranche => {
  const t = String(libelle ?? "").replace(/\s+/g, " ");
  const i = t.match(/(\d[\d ]*)\s*(?:-|–|à)\s*(\d[\d ]*)/);
  if (i) { const a = parseInt(i[1].replace(/ /g, ""), 10), b = parseInt(i[2].replace(/ /g, ""), 10); return { min: Math.min(a, b), max: Math.max(a, b) }; }
  const o = t.match(/(\d[\d ]*)\s*(?:et plus|\+|ou plus)/i);
  return o ? { min: parseInt(o[1].replace(/ /g, ""), 10), max: null } : null;
};
const texteTranche = (t: Tranche) => (!t ? "Tranche non précisée" : t.max === null ? `${nf(t.min)} membres et plus` : `${nf(t.min)} à ${nf(t.max)} membres`);
const chevauche = (a: Tranche, b: Tranche) => !!a && !!b && a.min <= (b.max ?? Infinity) && b.min <= (a.max ?? Infinity);
/** Nom court : « Petite coopérative (OP 2-100 membres) » → « Petite coopérative ». */
const nomCourt = (c: string) => c.replace(/\s*\(.*\)\s*$/, "").trim() || c;
const sigleType = (c: string) => c.match(/\((U?OP)\b/i)?.[1]?.toUpperCase();

/* ------------------------------------------------------------------ */
/*  Petits composants                                                  */
/* ------------------------------------------------------------------ */

const Chiffre = ({ icone, label, valeur, detail, alerte, onClick }: { icone: React.ReactNode; label: string; valeur: React.ReactNode; detail?: React.ReactNode; alerte?: boolean; onClick?: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={!onClick}
    className={`min-w-0 rounded-xl border px-4 py-3 text-left transition ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"} ${onClick ? "hover:shadow-sm" : "cursor-default"}`}
  >
    <p className={`flex items-center gap-1.5 truncate text-[12px] ${alerte ? "text-amber-700" : "text-slate-500"}`}>{icone}{label}</p>
    <p className="mt-0.5 text-[21px] font-extrabold tabular-nums text-slate-900">{valeur}</p>
    {detail && <p className="truncate text-[11.5px] text-slate-500">{detail}</p>}
  </button>
);

const Barre = ({ valeur, total, couleur }: { valeur: number; total: number; couleur: string }) => (
  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
    <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct(valeur, total))}%`, background: couleur }} />
  </div>
);

const Statut = ({ s }: { s: StatutCooperative }) => (
  <span className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${STATUTS[s]?.cls ?? STATUTS.inactive.cls}`}>{STATUTS[s]?.label ?? s}</span>
);

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */

type Detail = { titre: string; sousTitre: string; couleur: string; liste: CooperativeDeCategorie[] };

const CategoriesCooperatives = () => {
  const { token } = useAuth();
  const { data, isLoading, isFetching, refetch, error } = useQuery(["categories-coop-stats"], () => _categoriesAvecStats(token!), {
    enabled: Boolean(token),
    retry: 1,
  });

  const [recherche, setRecherche] = useState("");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [filtreDetail, setFiltreDetail] = useState<"toutes" | "hors_tranche">("toutes");
  const [edition, setEdition] = useState<{ id: number | null } | null>(null);
  const [form] = Form.useForm<{ category: string; description: string }>();
  const nomSaisi = Form.useWatch("category", form);

  const enregistrer = useMutation(
    (v: { category: string; description: string }) => _enregistrerCategorie(v, edition?.id ?? null, token!),
    {
      onSuccess: () => { message.success(edition?.id ? "Catégorie modifiée." : "Catégorie ajoutée."); setEdition(null); refetch(); },
      onError: (e: Error) => { message.error(e.message); },
    }
  );
  const supprimer = useMutation((id: number) => _supprimerCategorie(id, token!), {
    onSuccess: () => { message.success("Catégorie supprimée."); refetch(); },
    onError: (e: Error) => { message.error(e.message); },
  });

  /* Catégories triées par tranche (petite → grande), avec leur teinte. */
  const categories = useMemo(() => {
    const rows = [...(data?.rows ?? [])].sort((a, b) => (a.tranche?.min ?? Infinity) - (b.tranche?.min ?? Infinity) || a.category.localeCompare(b.category));
    return rows.map((c, i) => ({ ...c, couleur: TEINTES[i % TEINTES.length] }));
  }, [data]);
  const filtrees = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return q ? categories.filter((c) => `${c.category} ${c.description}`.toLowerCase().includes(q)) : categories;
  }, [categories, recherche]);

  const sans = data?.sans_categorie;
  const total = data?.total_cooperatives ?? 0;
  const classees = total - (sans?.stats.cooperatives ?? 0);
  const aReclasser = categories.reduce((s, c) => s + c.stats.a_reclasser, 0);
  const declares = categories.reduce((s, c) => s + c.stats.membres_declares, 0) + (sans?.stats.membres_declares ?? 0);
  const digitalises = categories.reduce((s, c) => s + c.stats.membres_digitalises, 0) + (sans?.stats.membres_digitalises ?? 0);
  const sansTranche = categories.filter((c) => !c.tranche).length;

  const ouvrir = (c: (typeof categories)[number], filtre: "toutes" | "hors_tranche" = "toutes") => {
    setFiltreDetail(filtre);
    setDetail({ titre: c.category, sousTitre: texteTranche(c.tranche), couleur: c.couleur, liste: c.cooperatives });
  };
  const ouvrirSans = () => {
    if (!sans) return;
    setFiltreDetail("toutes");
    setDetail({ titre: "Coopératives sans catégorie", sousTitre: "À classer dans une catégorie", couleur: "#D97706", liste: sans.cooperatives });
  };
  const ouvrirReclasser = () => {
    setFiltreDetail("hors_tranche");
    setDetail({ titre: "Coopératives à reclasser", sousTitre: "Leur effectif ne correspond pas à la tranche de leur catégorie", couleur: "#D97706", liste: categories.flatMap((c) => c.cooperatives.filter((k) => k.hors_tranche)) });
  };

  const ouvrirEdition = (c?: CategorieAvecStats) => {
    form.setFieldsValue({ category: c?.category ?? "", description: c?.description ?? "" });
    setEdition({ id: c?.id ?? null });
  };
  const trancheSaisie = lireTranche(nomSaisi);
  const conflitTranche = trancheSaisie ? categories.find((c) => c.id !== edition?.id && chevauche(trancheSaisie, c.tranche)) : undefined;

  if (isLoading) return <div className="flex justify-center py-16"><Spin /></div>;

  return (
    <div className="space-y-6">
      {/* ------------------------------ En-tête ------------------------------ */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Catégories de coopératives</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">
            Chaque coopérative est classée selon son nombre de membres : OP pour les organisations paysannes, UOP pour les unions. La tranche indiquée dans le nom de la catégorie permet de repérer les coopératives mal classées.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => generateCategCooperativePdf("Catégories de coopératives", categories)}
            disabled={!categories.length}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" />Imprimer
          </button>
          <button onClick={() => ouvrirEdition()} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800">
            <Plus className="h-4 w-4" />Nouvelle catégorie
          </button>
        </div>
      </div>

      {error ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-700">
          <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4" />{(error as Error).message}</span>
          <button onClick={() => refetch()} className="font-semibold underline">Réessayer</button>
        </div>
      ) : null}

      {/* ------------------------------ Chiffres ------------------------------ */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Chiffre icone={<Layers className="h-3.5 w-3.5 text-emerald-700" />} label="Catégories" valeur={nf(categories.length)} detail={sansTranche ? `${sansTranche} sans tranche précisée` : "toutes avec une tranche"} />
        <Chiffre icone={<Users className="h-3.5 w-3.5 text-emerald-700" />} label="Coopératives classées" valeur={<>{nf(classees)}<span className="text-[13px] font-semibold text-slate-400"> / {nf(total)}</span></>} detail={`${pct(classees, total)} % du total`} />
        <Chiffre icone={<AlertTriangle className="h-3.5 w-3.5" />} label="Sans catégorie" valeur={nf(sans?.stats.cooperatives)} detail={sans?.stats.cooperatives ? "à classer — voir la liste" : "aucune"} alerte={!!sans?.stats.cooperatives} onClick={sans?.stats.cooperatives ? ouvrirSans : undefined} />
        <Chiffre icone={<AlertTriangle className="h-3.5 w-3.5" />} label="À reclasser" valeur={nf(aReclasser)} detail={aReclasser ? "effectif hors tranche — voir" : "classement cohérent"} alerte={aReclasser > 0} onClick={aReclasser ? ouvrirReclasser : undefined} />
        <Chiffre icone={<Smartphone className="h-3.5 w-3.5 text-emerald-700" />} label="Membres digitalisés" valeur={nf(digitalises)} detail={declares ? `${pct(digitalises, declares)} % des ${nf(declares)} déclarés` : "aucun effectif déclaré"} />
      </div>

      {/* ------------------------------ Répartition ------------------------------ */}
      {total > 0 && (
        <div className="rounded-xl border border-slate-200/80 bg-white px-5 py-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[13.5px] font-semibold text-slate-800">Répartition des {nf(total)} coopératives</p>
            {isFetching && <span className="text-[11.5px] text-slate-400">Mise à jour…</span>}
          </div>
          <div className="mt-3 flex h-3 w-full gap-[2px] overflow-hidden rounded-full bg-slate-100">
            {categories.filter((c) => c.stats.cooperatives).map((c) => (
              <Tooltip key={c.id} title={`${nomCourt(c.category)} : ${nf(c.stats.cooperatives)} (${pct(c.stats.cooperatives, total)} %)`}>
                <div className="h-full" style={{ width: `${pct(c.stats.cooperatives, total)}%`, background: c.couleur, minWidth: 6 }} />
              </Tooltip>
            ))}
            {!!sans?.stats.cooperatives && (
              <Tooltip title={`Sans catégorie : ${nf(sans.stats.cooperatives)}`}>
                <div className="h-full bg-amber-400" style={{ width: `${pct(sans.stats.cooperatives, total)}%`, minWidth: 6 }} />
              </Tooltip>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
            {categories.map((c) => (
              <span key={c.id} className="inline-flex items-center gap-1.5 text-[12.5px] text-slate-600">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: c.couleur }} />
                {nomCourt(c.category)}
                <span className="font-semibold tabular-nums text-slate-900">{nf(c.stats.cooperatives)}</span>
                <span className="text-slate-400">({pct(c.stats.cooperatives, total)} %)</span>
              </span>
            ))}
            {!!sans?.stats.cooperatives && (
              <span className="inline-flex items-center gap-1.5 text-[12.5px] text-slate-600">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />Sans catégorie<span className="font-semibold tabular-nums text-slate-900">{nf(sans.stats.cooperatives)}</span>
              </span>
            )}
          </div>
        </div>
      )}

      {/* ------------------------------ Catégories ------------------------------ */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] font-bold text-slate-900">Les catégories <span className="font-semibold text-slate-400">({nf(filtrees.length)})</span></p>
        <Input allowClear prefix={<Search className="h-4 w-4 text-slate-400" />} placeholder="Rechercher une catégorie" value={recherche} onChange={(e) => setRecherche(e.target.value)} className="max-w-xs" />
      </div>

      {!filtrees.length ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white py-12">
          <Empty description={recherche ? "Aucune catégorie ne correspond à la recherche." : "Aucune catégorie pour l'instant."} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtrees.map((c) => {
            const s = c.stats;
            const type = sigleType(c.category);
            return (
              <div key={c.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                <div className="h-1.5" style={{ background: c.couleur }} />
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: c.couleur }}>
                      <Users className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15.5px] font-bold text-slate-900" title={c.category}>{nomCourt(c.category)}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full px-2 py-0.5 text-[11.5px] font-semibold" style={{ color: c.couleur, background: `${c.couleur}14` }}>{texteTranche(c.tranche)}</span>
                        {type && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">{type}</span>}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Tooltip title="Modifier">
                        <button onClick={() => ouvrirEdition(c)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-700"><Pencil className="h-4 w-4" /></button>
                      </Tooltip>
                      {s.cooperatives > 0 ? (
                        <Tooltip title={`Utilisée par ${nf(s.cooperatives)} coopérative${s.cooperatives > 1 ? "s" : ""} : suppression impossible`}>
                          <span className="cursor-not-allowed rounded-lg p-1.5 text-slate-300"><Trash2 className="h-4 w-4" /></span>
                        </Tooltip>
                      ) : (
                        <Popconfirm title="Supprimer cette catégorie ?" description="Aucune coopérative ne l'utilise." okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true }} onConfirm={() => supprimer.mutateAsync(c.id).catch(() => undefined)}>
                          <button className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
                        </Popconfirm>
                      )}
                    </div>
                  </div>

                  <p className="mt-3 line-clamp-2 text-[12.5px] text-slate-500">{c.description}</p>

                  <div className="mt-4 grid grid-cols-3 divide-x divide-slate-200/70 rounded-xl bg-slate-50 py-3 text-center">
                    <div>
                      <p className="text-[20px] font-extrabold tabular-nums text-slate-900">{nf(s.cooperatives)}</p>
                      <p className="text-[11px] text-slate-500">coopératives</p>
                    </div>
                    <div>
                      <p className="text-[20px] font-extrabold tabular-nums text-slate-900">{nf(s.membres_declares)}</p>
                      <p className="text-[11px] text-slate-500">membres déclarés</p>
                    </div>
                    <div>
                      <p className="text-[20px] font-extrabold tabular-nums text-slate-900">{nf(s.membres_digitalises)}</p>
                      <p className="text-[11px] text-slate-500">digitalisés</p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <div>
                      <div className="mb-1 flex justify-between text-[12px]"><span className="text-slate-500">Part des coopératives</span><span className="font-semibold tabular-nums text-slate-800">{pct(s.cooperatives, total)} %</span></div>
                      <Barre valeur={s.cooperatives} total={total} couleur={c.couleur} />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-[12px]"><span className="text-slate-500">Membres digitalisés / déclarés</span><span className="font-semibold tabular-nums text-slate-800">{s.membres_declares ? `${pct(s.membres_digitalises, s.membres_declares)} %` : "—"}</span></div>
                      <Barre valeur={s.membres_digitalises} total={s.membres_declares} couleur={c.couleur} />
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-1.5 text-[11.5px]">
                    {s.actives > 0 && <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">{nf(s.actives)} active{s.actives > 1 ? "s" : ""}</span>}
                    {s.en_attente > 0 && <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">{nf(s.en_attente)} en attente</span>}
                    {s.inactives > 0 && <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">{nf(s.inactives)} suspendue{s.inactives > 1 ? "s" : ""}</span>}
                    {s.rejetees > 0 && <span className="rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">{nf(s.rejetees)} rejetée{s.rejetees > 1 ? "s" : ""}</span>}
                    {!s.cooperatives && <span className="text-slate-400">Aucune coopérative dans cette catégorie</span>}
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-3" style={{ marginTop: 16 }}>
                    {s.a_reclasser > 0 ? (
                      <button onClick={() => ouvrir(c, "hors_tranche")} className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[12px] font-semibold text-amber-700 ring-1 ring-amber-200 hover:bg-amber-100">
                        <AlertTriangle className="h-3.5 w-3.5" />{nf(s.a_reclasser)} à reclasser
                      </button>
                    ) : s.cooperatives > 0 && c.tranche ? (
                      <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />Classement cohérent</span>
                    ) : <span />}
                    <button onClick={() => ouvrir(c)} disabled={!s.cooperatives} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-emerald-700 hover:underline disabled:text-slate-300 disabled:no-underline">
                      Voir les coopératives<ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {!!sans?.stats.cooperatives && !recherche && (
            <button onClick={ouvrirSans} className="flex flex-col items-start justify-center gap-2 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/50 p-5 text-left hover:bg-amber-50">
              <span className="inline-flex items-center gap-2 text-[15px] font-bold text-amber-800"><AlertTriangle className="h-5 w-5" />{nf(sans.stats.cooperatives)} coopérative{sans.stats.cooperatives > 1 ? "s" : ""} sans catégorie</span>
              <span className="text-[12.5px] text-amber-800/80">Leur catégorie est vide ou n&apos;existe plus. Modifiez leur fiche depuis la page Coopératives pour les classer.</span>
              <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-amber-800">Voir la liste<ArrowRight className="h-3.5 w-3.5" /></span>
            </button>
          )}
        </div>
      )}

      {/* ------------------------------ Détail ------------------------------ */}
      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        width={620}
        title={
          detail && (
            <div className="flex items-center gap-3">
              <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: detail.couleur }} />
              <div className="min-w-0">
                <p className="truncate text-[15px] font-bold text-slate-900">{detail.titre}</p>
                <p className="text-[12px] font-normal text-slate-500">{detail.sousTitre}</p>
              </div>
            </div>
          )
        }
      >
        {detail && (() => {
          const horsTranche = detail.liste.filter((k) => k.hors_tranche).length;
          const liste = filtreDetail === "hors_tranche" ? detail.liste.filter((k) => k.hors_tranche) : detail.liste;
          const totalDeclares = detail.liste.reduce((s, k) => s + (k.membres_declares ?? 0), 0);
          const totalDigit = detail.liste.reduce((s, k) => s + k.membres_digitalises, 0);
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  { v: detail.liste.length, l: "coopératives" },
                  { v: totalDeclares, l: "membres déclarés" },
                  { v: totalDigit, l: "digitalisés" },
                ].map((x) => (
                  <div key={x.l} className="rounded-xl bg-slate-50 py-2.5">
                    <p className="text-[18px] font-extrabold tabular-nums text-slate-900">{nf(x.v)}</p>
                    <p className="text-[11px] text-slate-500">{x.l}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setFiltreDetail("toutes")} className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ring-1 ${filtreDetail === "toutes" ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200"}`}>Toutes ({nf(detail.liste.length)})</button>
                {horsTranche > 0 && (
                  <button onClick={() => setFiltreDetail("hors_tranche")} className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ring-1 ${filtreDetail === "hors_tranche" ? "bg-amber-600 text-white ring-amber-600" : "bg-white text-amber-700 ring-amber-200"}`}>À reclasser ({nf(horsTranche)})</button>
                )}
              </div>
              {!liste.length ? <Empty description="Aucune coopérative." /> : (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                  {liste.map((k) => (
                    <li key={k.id} className={`px-4 py-3 ${k.hors_tranche ? "bg-amber-50/40" : ""}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-semibold text-slate-900">{k.cooperative}{k.sigle ? <span className="font-normal text-slate-400"> · {k.sigle}</span> : null}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-slate-500">
                            <span className="inline-flex items-center gap-1"><UserCheck className="h-3.5 w-3.5" />{k.membres_declares != null ? `${nf(k.membres_declares)} déclarés` : "effectif non déclaré"}</span>
                            <span className="inline-flex items-center gap-1"><Smartphone className="h-3.5 w-3.5" />{nf(k.membres_digitalises)} digitalisés</span>
                          </p>
                        </div>
                        <Statut s={k.statut} />
                      </div>
                      {k.hors_tranche && (
                        <p className="mt-2 flex items-start gap-1.5 text-[12px] text-amber-800">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>
                            Effectif de {nf(k.membres_declares ?? k.membres_digitalises)} membres, hors de la tranche de sa catégorie.
                            {k.categorie_suggeree ? <> Catégorie adaptée : <strong>{nomCourt(k.categorie_suggeree.category)}</strong>.</> : null}
                          </span>
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-[11.5px] text-slate-400">L&apos;effectif de référence est celui déclaré par la coopérative ; à défaut, le nombre de membres digitalisés. Pour changer la catégorie d&apos;une coopérative, modifiez sa fiche depuis la page Coopératives.</p>
            </div>
          );
        })()}
      </Drawer>

      {/* ------------------------------ Ajout / modification ------------------------------ */}
      <Modal
        open={!!edition}
        onCancel={() => setEdition(null)}
        title={edition?.id ? "Modifier la catégorie" : "Nouvelle catégorie"}
        okText={edition?.id ? "Enregistrer" : "Ajouter"}
        cancelText="Annuler"
        confirmLoading={enregistrer.isLoading}
        okButtonProps={{ className: "!bg-emerald-700" }}
        onOk={async () => { const v = await form.validateFields(); await enregistrer.mutateAsync(v).catch(() => undefined); }}
        forceRender
      >
        <Form form={form} layout="vertical" requiredMark={false} className="pt-2">
          <Form.Item
            name="category"
            label="Nom de la catégorie"
            rules={[{ required: true, whitespace: true, message: "Indiquez le nom de la catégorie." }, { max: 120, message: "120 caractères au maximum." }]}
            extra={<span className="text-[12px]">Indiquez la tranche entre parenthèses, ex. « Petite coopérative (OP 2-100 membres) » ou « Grande coopérative (UOP 1001 et plus) ».</span>}
          >
            <Input placeholder="Moyenne coopérative (UOP 101-1000 membres)" />
          </Form.Item>
          <div className={`-mt-1 mb-4 flex items-start gap-2 rounded-lg px-3 py-2 text-[12.5px] ${!trancheSaisie ? "bg-slate-50 text-slate-500" : conflitTranche ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"}`}>
            {!trancheSaisie ? (
              <span>Aucune tranche détectée : le classement des coopératives de cette catégorie ne pourra pas être vérifié.</span>
            ) : conflitTranche ? (
              <><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>Tranche détectée : <strong>{texteTranche(trancheSaisie)}</strong>. Elle chevauche « {nomCourt(conflitTranche.category)} » ({texteTranche(conflitTranche.tranche)}).</span></>
            ) : (
              <><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /><span>Tranche détectée : <strong>{texteTranche(trancheSaisie)}</strong></span></>
            )}
          </div>
          <Form.Item name="description" label="Description" rules={[{ required: true, whitespace: true, message: "Ajoutez une courte description." }, { max: 255, message: "255 caractères au maximum." }]}>
            <Input.TextArea rows={3} placeholder="Coopérative de taille moyenne avec 101 à 1000 membres (UOP)" showCount maxLength={255} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default CategoriesCooperatives;
