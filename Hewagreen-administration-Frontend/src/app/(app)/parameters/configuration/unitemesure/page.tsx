"use client";

import { Empty, Form, Input, InputNumber, Modal, Popconfirm, Select, Spin, Tooltip, message } from "antd";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "react-query";
import {
  AlertTriangle, ArrowRightLeft, Boxes, Droplets, Package, Pencil, Plus, Printer, Ruler, Search, ShoppingCart, Star, Tag, Trash2, Weight,
} from "lucide-react";
import useAuth from "@/controller/hooks/useAuth";
import { _enregistrerUnite, _supprimerUnite, _unitesAvecUsage, UniteAvecUsage } from "@/controller/tanstack/uniteMesure/getUniteMesure.service";
import { generateUniterPdf } from "@/components/docs/uniterpdf";

/* ------------------------------------------------------------------ */
/*  Outils                                                             */
/* ------------------------------------------------------------------ */

const nf = (n?: number | null, max = 4) => (n ?? 0).toLocaleString("fr-FR", { maximumFractionDigits: max });
const norm = (s?: string) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

type Famille = "poids" | "volume" | "comptage";
const FAMILLES: { cle: Famille; titre: string; aide: string; Icone: typeof Weight; couleur: string }[] = [
  { cle: "poids", titre: "Poids", aide: "Converties exactement en kilogrammes.", Icone: Weight, couleur: "#047857" },
  { cle: "volume", titre: "Volumes", aide: "Équivalence en kg approximative (densité du produit).", Icone: Droplets, couleur: "#0369A1" },
  { cle: "comptage", titre: "Pièces et conditionnements", aide: "Équivalence en kg = poids moyen d'une unité.", Icone: Package, couleur: "#B45309" },
];

/** Famille déduite du code et de la description. */
const familleDe = (u: { unity: string; description?: string }): Famille => {
  const t = norm(`${u.unity} ${u.description ?? ""}`);
  if (/\b(l|litres?|ml|millilitres?|cl|centilitres?|dl|bidons?|jerricans?|bouteilles?)\b/.test(t)) return "volume";
  if (/\b(kg|kgs|g|grammes?|kilogrammes?|mg|t|tonnes?|quintal|quintaux|sacs?)\b/.test(t) || /^sac/.test(norm(u.unity))) return "poids";
  return "comptage";
};

/** Poids écrit dans la description (« Sac (50kg) » → 50), pour le comparer à l'équivalence. */
const poidsDecrit = (description?: string): number | null => {
  const m = norm(description).match(/(\d+(?:[.,]\d+)?)\s*(kg|kgs|kilogrammes?|g|grammes?|t|tonnes?)(?![a-z])/);
  if (!m) return null;
  const v = parseFloat(m[1].replace(",", "."));
  return m[2].startsWith("g") ? v / 1000 : m[2].startsWith("t") ? v * 1000 : v;
};

type Alerte = { texte: string };
const alertesDe = (u: UniteAvecUsage, f: Famille): Alerte[] => {
  const a: Alerte[] = [];
  const p = poidsDecrit(u.description);
  if (p !== null && Math.abs(p - u.equival_kgs) > Math.max(0.001, p * 0.01)) a.push({ texte: `La description indique ${nf(p)} kg mais l'équivalence est ${nf(u.equival_kgs)} kg.` });
  if (f === "comptage" && u.equival_kgs === 1) a.push({ texte: "Équivalence par défaut (1 kg) : vérifiez le poids moyen réel." });
  return a;
};

const estKg = (u: { unity: string }) => norm(u.unity) === "kg";

/* ------------------------------------------------------------------ */
/*  Petits composants                                                  */
/* ------------------------------------------------------------------ */

const Chiffre = ({ icone, label, valeur, detail, alerte }: { icone: React.ReactNode; label: string; valeur: React.ReactNode; detail?: React.ReactNode; alerte?: boolean }) => (
  <div className={`min-w-0 rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
    <p className={`flex items-center gap-1.5 truncate text-[12px] ${alerte ? "text-amber-700" : "text-slate-500"}`}>{icone}{label}</p>
    <p className="mt-0.5 text-[21px] font-extrabold tabular-nums text-slate-900">{valeur}</p>
    {detail && <p className="truncate text-[11.5px] text-slate-500">{detail}</p>}
  </div>
);

const Usage = ({ icone, n, label, titre }: { icone: React.ReactNode; n: number; label: string; titre: string }) =>
  n > 0 ? (
    <Tooltip title={titre}>
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11.5px] font-semibold text-slate-700">{icone}{nf(n)} {label}</span>
    </Tooltip>
  ) : null;

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */

type Valeurs = { unity: string; description: string; equival_kgs: number };

const UnitesDeMesure = () => {
  const { token } = useAuth();
  const { data, isLoading, refetch, error } = useQuery(["unites-mesure-usage"], () => _unitesAvecUsage(token!), { enabled: Boolean(token), retry: 1 });
  const unites = useMemo(() => data ?? [], [data]);

  const [recherche, setRecherche] = useState("");
  const [edition, setEdition] = useState<UniteAvecUsage | "nouvelle" | null>(null);
  const [form] = Form.useForm<Valeurs>();
  const saisie = Form.useWatch([], form) as Partial<Valeurs> | undefined;

  /* Convertisseur */
  const [quantite, setQuantite] = useState<number>(1);
  const [idSource, setIdSource] = useState<number | null>(null);

  const enregistrer = useMutation((v: Valeurs) => _enregistrerUnite(v, edition && edition !== "nouvelle" ? edition.id : null, token!), {
    onSuccess: () => { message.success(edition && edition !== "nouvelle" ? "Unité modifiée." : "Unité ajoutée."); setEdition(null); refetch(); },
    onError: (e: Error) => { message.error(e.message); },
  });
  const supprimer = useMutation((id: number) => _supprimerUnite(id, token!), {
    onSuccess: () => { message.success("Unité supprimée."); refetch(); },
    onError: (e: Error) => { message.error(e.message); },
  });

  const enrichies = useMemo(() => unites.map((u) => { const famille = familleDe(u); return { ...u, famille, alertes: alertesDe(u, famille) }; }), [unites]);
  const filtrees = useMemo(() => {
    const q = norm(recherche);
    return q ? enrichies.filter((u) => norm(`${u.unity} ${u.description}`).includes(q)) : enrichies;
  }, [enrichies, recherche]);

  const utilisees = enrichies.filter((u) => u.usage?.total > 0).length;
  const produits = enrichies.reduce((s, u) => s + (u.usage?.produits ?? 0), 0);
  const lignes = enrichies.reduce((s, u) => s + (u.usage?.lignes_stock ?? 0), 0);
  const aVerifier = enrichies.filter((u) => u.alertes.length).length;

  /* Échelle logarithmique commune pour la barre d'équivalence. */
  const logs = enrichies.map((u) => Math.log10(Math.max(u.equival_kgs, 1e-6)));
  const lmin = Math.min(...logs, 0), lmax = Math.max(...logs, 1);
  const largeur = (eq: number) => 8 + ((Math.log10(Math.max(eq, 1e-6)) - lmin) / (lmax - lmin || 1)) * 92;

  const source = enrichies.find((u) => u.id === idSource) ?? enrichies.find((u) => norm(u.unity) === "sac") ?? enrichies[0];
  const conversions = source
    ? enrichies
        .filter((u) => u.id !== source.id && (u.famille === source.famille || estKg(u)))
        .map((u) => ({ u, v: (quantite * source.equival_kgs) / u.equival_kgs }))
        .sort((a, b) => a.u.equival_kgs - b.u.equival_kgs)
    : [];

  const ouvrir = (u?: UniteAvecUsage) => {
    form.setFieldsValue(u ? { unity: u.unity, description: u.description, equival_kgs: u.equival_kgs } : { unity: "", description: "", equival_kgs: undefined as any });
    setEdition(u ?? "nouvelle");
  };
  const enCours = edition && edition !== "nouvelle" ? edition : null;
  const doublon = saisie?.unity ? enrichies.find((u) => norm(u.unity) === norm(saisie.unity) && u.id !== enCours?.id) : undefined;
  const equivChange = enCours && saisie?.equival_kgs != null && Number(saisie.equival_kgs) !== enCours.equival_kgs;

  if (isLoading) return <div className="flex justify-center py-16"><Spin /></div>;

  return (
    <div className="space-y-6">
      {/* ------------------------------ En-tête ------------------------------ */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Unités de mesure</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">
            Les unités utilisées pour les produits, les stocks et les commandes. Chacune a une équivalence en kilogrammes, l&apos;unité de référence, qui sert aux conversions et aux totaux.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => generateUniterPdf("Unités de mesure", enrichies)} disabled={!enrichies.length} className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50 disabled:opacity-50">
            <Printer className="h-4 w-4" />Imprimer
          </button>
          <button onClick={() => ouvrir()} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800">
            <Plus className="h-4 w-4" />Nouvelle unité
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
        <Chiffre icone={<Ruler className="h-3.5 w-3.5 text-emerald-700" />} label="Unités" valeur={nf(enrichies.length)} detail={FAMILLES.map((f) => `${enrichies.filter((u) => u.famille === f.cle).length} ${f.titre.toLowerCase().split(" ")[0]}`).join(" · ")} />
        <Chiffre icone={<Star className="h-3.5 w-3.5 text-emerald-700" />} label="Unités utilisées" valeur={<>{nf(utilisees)}<span className="text-[13px] font-semibold text-slate-400"> / {nf(enrichies.length)}</span></>} detail={`${nf(enrichies.length - utilisees)} jamais utilisée${enrichies.length - utilisees > 1 ? "s" : ""}`} />
        <Chiffre icone={<Package className="h-3.5 w-3.5 text-emerald-700" />} label="Produits rattachés" valeur={nf(produits)} detail="unité de stock du produit" />
        <Chiffre icone={<Boxes className="h-3.5 w-3.5 text-emerald-700" />} label="Lignes de stock" valeur={nf(lignes)} detail="enregistrées avec une unité" />
        <Chiffre icone={<AlertTriangle className="h-3.5 w-3.5" />} label="À vérifier" valeur={nf(aVerifier)} detail={aVerifier ? "équivalence à contrôler" : "tout est cohérent"} alerte={aVerifier > 0} />
      </div>

      {/* ------------------------------ Convertisseur ------------------------------ */}
      {source && (
        <div className="rounded-xl border border-emerald-100 bg-gradient-to-br from-emerald-50/80 to-white px-5 py-4">
          <p className="flex items-center gap-2 text-[13.5px] font-semibold text-slate-800"><ArrowRightLeft className="h-4 w-4 text-emerald-700" />Convertisseur</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <InputNumber min={0} value={quantite} onChange={(v) => setQuantite(Number(v ?? 0))} className="!w-32" decimalSeparator="," />
            <Select
              value={source.id}
              onChange={setIdSource}
              className="min-w-[220px]"
              showSearch
              optionFilterProp="label"
              options={FAMILLES.map((f) => ({ label: f.titre, options: enrichies.filter((u) => u.famille === f.cle).map((u) => ({ value: u.id, label: `${u.unity} — ${u.description}` })) }))}
            />
            <span className="text-[13px] text-slate-500">=</span>
            <span className="rounded-lg bg-emerald-700 px-3 py-1.5 text-[15px] font-bold tabular-nums text-white">{nf(quantite * source.equival_kgs, 3)} kg</span>
          </div>
          {conversions.filter((c) => !estKg(c.u)).length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {conversions.filter((c) => !estKg(c.u)).map(({ u, v }) => (
                <span key={u.id} className="rounded-lg bg-white px-2.5 py-1 text-[12.5px] text-slate-600 ring-1 ring-slate-200">
                  <span className="font-bold tabular-nums text-slate-900">{source.famille === "poids" ? "" : "≈ "}{nf(v, 3)}</span> {u.unity}
                </span>
              ))}
            </div>
          )}
          {source.famille !== "poids" && <p className="mt-2 text-[11.5px] text-slate-500">Conversion approximative : elle repose sur l&apos;équivalence en kg déclarée pour chaque unité.</p>}
        </div>
      )}

      {/* ------------------------------ Liste ------------------------------ */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] font-bold text-slate-900">Les unités <span className="font-semibold text-slate-400">({nf(filtrees.length)})</span></p>
        <Input allowClear prefix={<Search className="h-4 w-4 text-slate-400" />} placeholder="Rechercher une unité" value={recherche} onChange={(e) => setRecherche(e.target.value)} className="max-w-xs" />
      </div>

      {!filtrees.length ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white py-12"><Empty description={recherche ? "Aucune unité ne correspond à la recherche." : "Aucune unité pour l'instant."} /></div>
      ) : (
        FAMILLES.map((f) => {
          const liste = filtrees.filter((u) => u.famille === f.cle).sort((a, b) => a.equival_kgs - b.equival_kgs || a.unity.localeCompare(b.unity));
          if (!liste.length) return null;
          return (
            <div key={f.cle} className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
              <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg text-white" style={{ background: f.couleur }}><f.Icone className="h-[18px] w-[18px]" /></span>
                <div className="min-w-0">
                  <p className="text-[14.5px] font-bold text-slate-900">{f.titre} <span className="font-semibold text-slate-400">({liste.length})</span></p>
                  <p className="text-[12px] text-slate-500">{f.aide}</p>
                </div>
              </div>
              <div className="hidden grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_minmax(0,1.5fr)_88px] gap-4 bg-slate-50/70 px-5 py-2 text-[11.5px] font-semibold uppercase tracking-wide text-slate-500 lg:grid">
                <span>Unité</span><span>Équivalence</span><span>Utilisation</span><span className="text-right">Actions</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {liste.map((u) => {
                  const us = u.usage ?? ({} as UniteAvecUsage["usage"]);
                  const ref = estKg(u);
                  return (
                    <li key={u.id} className="grid grid-cols-1 gap-3 px-5 py-3.5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_minmax(0,1.5fr)_88px] lg:items-center lg:gap-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="min-w-[56px] rounded-lg px-2 py-1 text-center font-mono text-[13px] font-bold" style={{ color: f.couleur, background: `${f.couleur}12` }}>{u.unity}</span>
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-semibold text-slate-900">{u.description}</p>
                          {ref && <span className="mt-0.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-emerald-700"><Star className="h-3 w-3" />Unité de référence</span>}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13px] text-slate-700">
                          1 {u.unity} {f.cle === "poids" ? "=" : "≈"} <span className="font-bold tabular-nums text-slate-900">{nf(u.equival_kgs)} kg</span>
                          {u.equival_kgs < 1 && <span className="text-slate-400"> · {nf(1 / u.equival_kgs, 2)} {u.unity} = 1 kg</span>}
                        </p>
                        <div className="mt-1.5 h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full" style={{ width: `${largeur(u.equival_kgs)}%`, background: f.couleur }} />
                        </div>
                      </div>
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        {us.total > 0 || us.fiches_produit > 0 ? (
                          <>
                            <Usage icone={<Package className="h-3 w-3" />} n={us.produits} label={`produit${us.produits > 1 ? "s" : ""}`} titre="Produits dont c'est l'unité de stock" />
                            <Usage icone={<Boxes className="h-3 w-3" />} n={us.lignes_stock} label={`ligne${us.lignes_stock > 1 ? "s" : ""} de stock`} titre={`Quantité cumulée : ${nf(us.quantite_stock)} ${u.unity}`} />
                            <Usage icone={<ShoppingCart className="h-3 w-3" />} n={us.commandes} label={`commande${us.commandes > 1 ? "s" : ""}`} titre="Commandes passées dans cette unité" />
                            <Usage icone={<Tag className="h-3 w-3" />} n={us.fiches_produit} label={`fiche${us.fiches_produit > 1 ? "s" : ""} produit`} titre="Fiches produit qui affichent cette unité de vente" />
                          </>
                        ) : (
                          <span className="text-[12px] text-slate-400">Pas encore utilisée</span>
                        )}
                        {u.alertes.map((a, i) => (
                          <Tooltip key={i} title={a.texte}>
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11.5px] font-semibold text-amber-700 ring-1 ring-amber-200"><AlertTriangle className="h-3 w-3" />À vérifier</span>
                          </Tooltip>
                        ))}
                      </div>
                      <div className="flex justify-start gap-1 lg:justify-end">
                        <Tooltip title="Modifier">
                          <button onClick={() => ouvrir(u)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-700"><Pencil className="h-4 w-4" /></button>
                        </Tooltip>
                        {ref || us.total > 0 ? (
                          <Tooltip title={ref ? "Unité de référence : suppression impossible" : "Unité utilisée : suppression impossible"}>
                            <span className="cursor-not-allowed rounded-lg p-1.5 text-slate-300"><Trash2 className="h-4 w-4" /></span>
                          </Tooltip>
                        ) : (
                          <Popconfirm title={`Supprimer l'unité « ${u.unity} » ?`} description="Elle n'est utilisée nulle part." okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true }} onConfirm={() => supprimer.mutateAsync(u.id).catch(() => undefined)}>
                            <button className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
                          </Popconfirm>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })
      )}

      {/* ------------------------------ Ajout / modification ------------------------------ */}
      <Modal
        open={!!edition}
        onCancel={() => setEdition(null)}
        title={enCours ? `Modifier l'unité « ${enCours.unity} »` : "Nouvelle unité de mesure"}
        okText={enCours ? "Enregistrer" : "Ajouter"}
        cancelText="Annuler"
        confirmLoading={enregistrer.isLoading}
        okButtonProps={{ className: "!bg-emerald-700", disabled: !!doublon }}
        onOk={async () => { const v = await form.validateFields(); await enregistrer.mutateAsync({ ...v, equival_kgs: Number(v.equival_kgs) }).catch(() => undefined); }}
        forceRender
      >
        <Form form={form} layout="vertical" requiredMark={false} className="pt-2">
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-[160px_1fr]">
            <Form.Item
              name="unity"
              label="Code"
              rules={[{ required: true, whitespace: true, message: "Indiquez un code." }, { max: 30, message: "30 caractères au maximum." }]}
              validateStatus={doublon ? "error" : undefined}
              help={doublon ? "Ce code existe déjà." : undefined}
            >
              <Input placeholder="sac" disabled={!!enCours && estKg(enCours)} className="font-mono" />
            </Form.Item>
            <Form.Item name="description" label="Description" rules={[{ required: true, whitespace: true, message: "Ajoutez une description." }, { max: 255 }]}>
              <Input placeholder="Sac (50 kg)" />
            </Form.Item>
          </div>
          <Form.Item
            name="equival_kgs"
            label="Équivalence en kilogrammes"
            rules={[{ required: true, message: "Indiquez l'équivalence en kg." }, { type: "number", min: 0.000001, message: "L'équivalence doit être supérieure à 0." }]}
            extra={enCours && estKg(enCours) ? "Le kilogramme est l'unité de référence : son équivalence reste 1." : "Combien de kilogrammes représente 1 unité (ex. 50 pour un sac de 50 kg, 0,001 pour un gramme)."}
          >
            <InputNumber min={0} step={0.5} decimalSeparator="," className="!w-full" addonAfter="kg" disabled={!!enCours && estKg(enCours)} />
          </Form.Item>
          {saisie?.unity && Number(saisie?.equival_kgs) > 0 && (
            <div className="-mt-1 mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-[12.5px] text-emerald-800">
              1 {saisie.unity} = <strong>{nf(Number(saisie.equival_kgs))} kg</strong>
              {" · "}1 kg = <strong>{nf(1 / Number(saisie.equival_kgs), 3)} {saisie.unity}</strong>
              {" · "}famille : <strong>{FAMILLES.find((f) => f.cle === familleDe({ unity: saisie.unity!, description: saisie.description }))?.titre}</strong>
            </div>
          )}
          {(() => {
            const p = poidsDecrit(saisie?.description);
            return p !== null && Number(saisie?.equival_kgs) > 0 && Math.abs(p - Number(saisie?.equival_kgs)) > Math.max(0.001, p * 0.01) ? (
              <div className="mb-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />La description indique {nf(p)} kg : l&apos;équivalence saisie est différente.
              </div>
            ) : null;
          })()}
          {equivChange && enCours!.usage?.total > 0 && (
            <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Cette unité est déjà utilisée ({[enCours!.usage.produits && `${enCours!.usage.produits} produit(s)`, enCours!.usage.lignes_stock && `${enCours!.usage.lignes_stock} ligne(s) de stock`, enCours!.usage.commandes && `${enCours!.usage.commandes} commande(s)`].filter(Boolean).join(", ")}). Changer l&apos;équivalence modifie les conversions en kg de ces données.</span>
            </div>
          )}
        </Form>
      </Modal>
    </div>
  );
};

export default UnitesDeMesure;
