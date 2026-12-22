"use client";
import useAuth from "@/controller/hooks/useAuth";
import {
  _enregistrerZone,
  _supprimerZone,
  _zonesLivraison,
  ZoneLivraison,
  ZoneSaisie,
} from "@/controller/tanstack/zonesLivraison/zonesLivraison.service";
import { useToast } from "@/components/ui/use-toast";
import SacBande from "@/components/emballage/SacBande";
import { _emballagesActifs, Emballage } from "@/controller/tanstack/emballages/emballages.service";
import { Form, Input, InputNumber, Modal, Popconfirm, Segmented, Select, Spin, Switch, Tooltip } from "antd";
import { Calculator, CircleAlert, Clock3, Home, MapPin, MapPinned, Pencil, Phone, Plus, Scale, Search, Store, Trash2, Trophy, Warehouse } from "lucide-react";
import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";

const QUERY_KEY = "zones-livraison-admin";
type Modalite = "entrepot" | "proximite" | "domicile";
const LIBELLES: Record<Modalite, string> = { entrepot: "Retrait entrepôt", proximite: "Proximité", domicile: "Domicile" };

const cdf = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : `${new Intl.NumberFormat("fr-FR").format(n)} CDF`;

const forfait = (z: ZoneLivraison, m: Modalite) => (m === "domicile" ? z.forfait_domicile : m === "proximite" ? z.forfait_proximite : z.forfait_entrepot);

/**
 * Zones de livraison ciblées (villes avec entrepôt ou simplement desservies)
 * et tarif transport : acheminement payé PAR SAC selon le type d'emballage
 * (tarifs_emballage), au kg pour le reste, + forfait par modalité de remise. Le supplément du niveau de service (Standard, Express…) se règle
 * dans l'onglet « Type Livraison » : un service dessert une ville si elle
 * figure dans ses lieux.
 */
const ZonesLivraisonPage = () => {
  const { token } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [form] = Form.useForm();
  const [edition, setEdition] = useState<ZoneLivraison | "nouvelle" | null>(null);
  const [simPoids, setSimPoids] = useState<number>(100);
  const [simSacs, setSimSacs] = useState<number>(10);
  const [simEmballage, setSimEmballage] = useState<number | "kg">("kg");
  const [simModalite, setSimModalite] = useState<Modalite>("domicile");
  const [filtre, setFiltre] = useState<"toutes" | "entrepot" | "desservie" | "inactives">("toutes");
  const [recherche, setRecherche] = useState("");
  const estEntrepot = Form.useWatch("est_entrepot", form);

  const { data, isLoading } = useQuery([QUERY_KEY], () => _zonesLivraison(token!), { enabled: Boolean(token) });
  const { data: dataEmb } = useQuery("emballages-actifs", () => _emballagesActifs(token!), { enabled: Boolean(token) });
  const emballages: Emballage[] = dataEmb?.rows ?? [];
  const embSim = simEmballage === "kg" ? null : emballages.find((e) => e.id === simEmballage) ?? null;

  const enregistrer = useMutation(
    (v: { zone: ZoneSaisie; id?: number }) => _enregistrerZone(v.zone, token!, v.id),
    {
      onSuccess: () => {
        toast({ description: "Zone enregistrée." });
        qc.invalidateQueries(QUERY_KEY);
        setEdition(null);
      },
      onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
    }
  );
  const supprimer = useMutation((id: number) => _supprimerZone(id, token!), {
    onSuccess: () => { toast({ description: "Zone supprimée." }); qc.invalidateQueries(QUERY_KEY); },
    onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
  });

  /** Ouvre le formulaire : une zone existante, une nouvelle zone, ou une nouvelle zone pré-remplie (ville à configurer). */
  const ouvrir = (z: ZoneLivraison | "nouvelle" | { ville: string }) => {
    const nouvelle = z === "nouvelle" || !("id" in z);
    setEdition(nouvelle ? "nouvelle" : (z as ZoneLivraison));
    form.resetFields();
    form.setFieldsValue(
      nouvelle
        ? { est_entrepot: false, actif: true, prix_kg: 0, delai_min_jours: 1, delai_max_jours: 3, ordre: 0, ...(z !== "nouvelle" ? { ville: z.ville } : {}) }
        : { ...z, tarifs: Object.fromEntries(Object.entries((z as ZoneLivraison).tarifs_emballage ?? {}).map(([k, v]) => [k, v])) }
    );
  };

  const valider = async () => {
    const { tarifs, ...v } = await form.validateFields();
    const tarifs_emballage = Object.fromEntries(Object.entries(tarifs ?? {}).filter(([, p]) => p !== null && p !== undefined && p !== ""));
    enregistrer.mutate({ zone: { ...v, tarifs_emballage } as any, id: edition && edition !== "nouvelle" ? edition.id : undefined });
  };

  const rows = data?.rows ?? [];
  const villesSansZone = data?.villes_sans_zone ?? [];
  const fmt = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n);

  /* ------------------------------ Chiffres ------------------------------ */
  const actives = rows.filter((z) => z.actif);
  const entrepots = rows.filter((z) => z.est_entrepot);
  const delais = actives.length ? { min: Math.min(...actives.map((z) => z.delai_min_jours)), max: Math.max(...actives.map((z) => z.delai_max_jours)) } : null;
  const alertes = rows.reduce((n, z) => n + z.alertes.length, 0);
  const sansTarifSac = rows.filter((z) => emballages.some((e) => !z.tarifs_emballage?.[String(e.id)])).length;

  /* ----------------------------- Simulation ----------------------------- */
  const simuler = (z: ZoneLivraison) => {
    const f = forfait(z, simModalite);
    if (f === null || (simModalite === "entrepot" && !z.est_entrepot)) return null;
    const parSac = embSim ? Number(z.tarifs_emballage?.[String(embSim.id)]) || 0 : 0;
    const acheminement = embSim ? (parSac > 0 ? simSacs * parSac : simSacs * embSim.capacite_kg * (Number(z.prix_kg) || 0)) : simPoids * (Number(z.prix_kg) || 0);
    return { acheminement: Math.round(acheminement), forfait: f, total: Math.round(acheminement + f), auKg: Boolean(embSim && !parSac) };
  };
  const simulations = rows
    .filter((z) => z.actif)
    .map((z) => ({ z, r: simuler(z) }))
    .sort((x, y) => (x.r && y.r ? x.r.total - y.r.total : x.r ? -1 : 1));
  const maxSim = Math.max(1, ...simulations.map((s) => s.r?.total ?? 0));
  const poidsSim = embSim ? simSacs * embSim.capacite_kg : simPoids;

  /* ------------------------------- Filtres ------------------------------ */
  const FILTRES: Record<typeof filtre, { libelle: string; garde: (z: ZoneLivraison) => boolean }> = {
    toutes: { libelle: "Toutes", garde: () => true },
    entrepot: { libelle: "Avec entrepôt", garde: (z) => z.est_entrepot },
    desservie: { libelle: "Sans entrepôt", garde: (z) => !z.est_entrepot },
    inactives: { libelle: "Fermées", garde: (z) => !z.actif },
  };
  const q = recherche.trim().toLowerCase();
  const visibles = rows.filter((z) => FILTRES[filtre].garde(z) && (!q || [z.ville, z.province, z.nom_entrepot, ...z.services].some((v) => String(v || "").toLowerCase().includes(q))));

  const Remise = ({ z, m }: { z: ZoneLivraison; m: Modalite }) => {
    const f = forfait(z, m);
    const indispo = f === null || (m === "entrepot" && !z.est_entrepot);
    const Icone = m === "entrepot" ? Warehouse : m === "proximite" ? Store : Home;
    return (
      <div className={`min-w-0 rounded-lg px-2.5 py-2 ring-1 ${indispo ? "bg-slate-50 ring-slate-200" : f === 0 ? "bg-emerald-50 ring-emerald-200" : "bg-white ring-slate-200"}`}>
        <p className="flex items-center gap-1 truncate text-[11px] text-slate-500"><Icone className="h-3 w-3 shrink-0" />{LIBELLES[m]}</p>
        <p className={`truncate text-[13.5px] font-bold ${indispo ? "text-slate-300" : f === 0 ? "text-emerald-700" : "text-slate-900"}`}>{indispo ? "Non proposé" : f === 0 ? "Gratuit" : cdf(f)}</p>
      </div>
    );
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Zones de livraison &amp; tarifs transport</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">
            Les villes où les clients peuvent se faire livrer. Prix payé par le client = <b>acheminement</b> (par sac selon l&apos;emballage, sinon au kg) + <b>forfait de remise</b> (retrait, proximité ou domicile) + <b>supplément du service</b> (onglet Types de livraison).
          </p>
        </div>
        <button onClick={() => ouvrir("nouvelle")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
          <Plus className="h-4 w-4" /> Nouvelle zone
        </button>
      </div>

      {/* ---------------------------- Chiffres ---------------------------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: MapPinned, l: "Zones ouvertes", v: `${actives.length} / ${rows.length}`, aide: rows.length - actives.length ? `${rows.length - actives.length} fermée(s) aux clients` : "toutes ouvertes aux clients" },
          { Icone: Warehouse, l: "Entrepôts HewAgri", v: String(entrepots.length), aide: entrepots.map((z) => z.ville).join(", ") || "aucun" },
          { Icone: Clock3, l: "Délais de livraison", v: delais ? `${delais.min}–${delais.max} j` : "—", aide: delais ? "du plus rapide au plus lent" : "aucune zone ouverte" },
          { Icone: CircleAlert, l: "Villes à configurer", v: String(villesSansZone.length), aide: villesSansZone.length ? "citées dans un service, sans zone" : "toutes les villes ont une zone", alerte: villesSansZone.length > 0 },
        ].map(({ Icone, l, v, aide, alerte }) => (
          <div key={l} className={`rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className={`h-3.5 w-3.5 ${alerte ? "text-amber-600" : "text-emerald-700"}`} />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]">{v}</p>
            <p className="truncate text-[11.5px] text-slate-500" title={aide}>{aide}</p>
          </div>
        ))}
      </div>

      {/* ------------------------- Villes à configurer ------------------------ */}
      {villesSansZone.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
          <h3 className="flex items-center gap-2 text-[15px] font-bold text-slate-900"><CircleAlert className="h-4 w-4 text-amber-600" />{villesSansZone.length} ville(s) proposée(s) par un service mais sans zone</h3>
          <p className="mb-3 text-[12.5px] text-slate-600">Les clients ne peuvent pas encore les choisir au panier. Créez leur zone pour fixer le tarif et le délai.</p>
          <div className="flex flex-wrap gap-2">
            {villesSansZone.map((v) => (
              <button key={v} onClick={() => ouvrir({ ville: v })} className="group inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[13px] font-medium text-slate-700 ring-1 ring-amber-200 transition hover:bg-emerald-700 hover:text-white hover:ring-emerald-700">
                <MapPin className="h-3.5 w-3.5 text-amber-600 group-hover:text-white" />{v}<Plus className="h-3.5 w-3.5 opacity-60" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ------------------------------ Simulateur ----------------------------- */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-[15px] font-bold text-slate-900"><Calculator className="h-4 w-4 text-emerald-700" />Simulateur de prix</h3>
            <p className="text-[12.5px] text-slate-500">Ce que paierait un client dans chaque ville ouverte, du moins cher au plus cher (hors supplément de service).</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Select
            value={simEmballage}
            onChange={(v) => setSimEmballage(v)}
            style={{ minWidth: 220 }}
            options={[{ value: "kg" as const, label: "Au poids (sans emballage)" }, ...emballages.map((e) => ({ value: e.id, label: `${e.nom} · ${e.capacite_kg} kg` }))]}
          />
          {embSim ? (
            <InputNumber min={0} value={simSacs} onChange={(v) => setSimSacs(Number(v) || 0)} addonAfter={embSim.type === "sac" ? "sacs" : "unités"} style={{ width: 150 }} />
          ) : (
            <InputNumber min={0} value={simPoids} onChange={(v) => setSimPoids(Number(v) || 0)} addonAfter="kg" style={{ width: 150 }} />
          )}
          <Segmented value={simModalite} onChange={(v) => setSimModalite(v as Modalite)} options={(Object.keys(LIBELLES) as Modalite[]).map((m) => ({ value: m, label: LIBELLES[m] }))} />
          {embSim && <span className="text-[12px] text-slate-500">≈ {fmt(poidsSim)} kg</span>}
        </div>
        {simulations.length === 0 ? (
          <p className="mt-4 text-[13px] text-slate-400">Aucune zone ouverte.</p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {simulations.map(({ z, r }, i) => (
              <li key={z.id} className="grid grid-cols-[minmax(0,7rem),minmax(0,1fr),auto] items-center gap-3 sm:grid-cols-[minmax(0,10rem),minmax(0,1fr),auto]">
                <span className="flex min-w-0 items-center gap-1.5 truncate text-[13px] font-semibold text-slate-800">
                  {r && i === 0 && simulations.filter((s) => s.r).length > 1 ? <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-500" /> : <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
                  <span className="truncate">{z.ville}</span>
                </span>
                {r ? (
                  <Tooltip title={`Acheminement ${cdf(r.acheminement)} + ${LIBELLES[simModalite].toLowerCase()} ${r.forfait ? cdf(r.forfait) : "gratuit"}${r.auKg ? " · pas de tarif par sac : calculé au kg" : ""}`}>
                    <div className="flex h-6 min-w-0 cursor-help overflow-hidden rounded-md bg-slate-100">
                      <div className="h-full bg-emerald-600" style={{ width: `${(r.acheminement / maxSim) * 100}%` }} />
                      <div className="h-full border-l-2 border-white bg-amber-400" style={{ width: `${(r.forfait / maxSim) * 100}%` }} />
                    </div>
                  </Tooltip>
                ) : (
                  <div className="flex h-6 items-center rounded-md border border-dashed border-slate-200 px-2 text-[11.5px] text-slate-400">{LIBELLES[simModalite]} non proposé dans cette ville</div>
                )}
                <span className="text-right">
                  <span className={`block text-[13.5px] font-extrabold ${r ? "text-slate-900" : "text-slate-300"}`}>{r ? cdf(r.total) : "—"}</span>
                  {r && poidsSim > 0 && <span className="block text-[10.5px] text-slate-500">{fmt(r.total / poidsSim)} CDF/kg{r.auKg ? " · au kg" : ""}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap gap-4 text-[11.5px] text-slate-500">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />Acheminement</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />Forfait de remise</span>
        </div>
      </section>

      {/* -------------------------------- Zones -------------------------------- */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-[15px] font-bold text-slate-900"><MapPinned className="h-4 w-4 text-emerald-700" />Villes desservies</h3>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="flex flex-wrap gap-1.5" role="tablist">
              {(Object.keys(FILTRES) as (typeof filtre)[]).map((k) => {
                const n = rows.filter(FILTRES[k].garde).length;
                return (
                  <button key={k} role="tab" aria-selected={filtre === k} onClick={() => setFiltre(k)}
                    className={`rounded-full px-3 py-1 text-[12.5px] font-medium ring-1 transition ${filtre === k ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
                    {FILTRES[k].libelle} <span className={filtre === k ? "text-emerald-100" : "text-slate-400"}>{n}</span>
                  </button>
                );
              })}
            </div>
            <Input allowClear prefix={<Search className="h-3.5 w-3.5 text-slate-400" />} placeholder="Ville, province, service…" value={recherche} onChange={(e) => setRecherche(e.target.value)} className="sm:!w-56" aria-label="Rechercher une zone" />
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-12"><Spin /></div>
        ) : visibles.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-[13px] text-slate-400">Aucune zone ne correspond.</div>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {visibles.map((z) => {
              const t = z.tarifs_emballage ?? {};
              return (
                <article key={z.id} className={`min-w-0 rounded-2xl border bg-white p-4 ${z.actif ? "border-slate-200/80" : "border-dashed border-slate-300 opacity-80"}`}>
                  {/* En-tête */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${z.est_entrepot ? "bg-emerald-700 text-white" : "bg-slate-100 text-slate-500"}`}>
                        {z.est_entrepot ? <Warehouse className="h-5 w-5" /> : <MapPin className="h-5 w-5" />}
                      </div>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-1.5 text-[16px] font-bold text-slate-900">
                          {z.ville}
                          {z.est_entrepot && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 ring-1 ring-emerald-200">Entrepôt</span>}
                          {!z.actif && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-500">Fermée aux clients</span>}
                        </p>
                        <p className="truncate text-[12px] text-slate-500">{z.province || "Province non renseignée"}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <span className="mr-1 inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-[12px] font-semibold text-sky-700"><Clock3 className="h-3.5 w-3.5" />{z.delai_min_jours === z.delai_max_jours ? `${z.delai_min_jours} j` : `${z.delai_min_jours}–${z.delai_max_jours} j`}</span>
                      <button onClick={() => ouvrir(z)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Modifier la zone"><Pencil className="h-4 w-4" /></button>
                      <Popconfirm title={`Supprimer la zone ${z.ville} ?`} description="Les commandes passées gardent leur tarif." onConfirm={() => supprimer.mutateAsync(z.id).catch(() => undefined)} okText="Supprimer" cancelText="Annuler">
                        <button className="rounded-lg p-1.5 text-red-600 hover:bg-red-50" aria-label="Supprimer la zone"><Trash2 className="h-4 w-4" /></button>
                      </Popconfirm>
                    </div>
                  </div>

                  {/* Entrepôt */}
                  {z.est_entrepot && (z.nom_entrepot || z.adresse_entrepot || z.telephone) && (
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-emerald-50/50 px-3 py-2 text-[12px] text-slate-600">
                      {z.nom_entrepot && <span className="flex items-center gap-1 font-medium text-slate-800"><Warehouse className="h-3.5 w-3.5 text-emerald-700" />{z.nom_entrepot}</span>}
                      {z.adresse_entrepot && <span className="flex min-w-0 items-center gap-1"><MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" /><span className="truncate">{z.adresse_entrepot}</span></span>}
                      {z.telephone && <a href={`tel:${z.telephone}`} className="flex items-center gap-1 hover:text-emerald-700"><Phone className="h-3.5 w-3.5 text-slate-400" />{z.telephone}</a>}
                    </div>
                  )}

                  {/* Remise */}
                  <p className="mb-1.5 mt-4 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Remise au client</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(Object.keys(LIBELLES) as Modalite[]).map((m) => <Remise key={m} z={z} m={m} />)}
                  </div>

                  {/* Acheminement */}
                  <p className="mb-1.5 mt-4 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Acheminement jusqu&apos;à {z.ville}</p>
                  <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
                    {emballages.map((e) => {
                      const prix = Number(t[String(e.id)]) || 0;
                      return (
                        <li key={e.id} className="flex items-center justify-between gap-3 px-3 py-2">
                          <span className="flex min-w-0 items-center gap-2 text-[12.5px] text-slate-700">
                            <SacBande couleur={e.couleur} type={e.type} className="h-5 w-5 shrink-0" />
                            <span className="truncate">{e.nom}</span>
                            <span className="shrink-0 text-[11px] text-slate-400">{e.capacite_kg} kg</span>
                          </span>
                          {prix ? (
                            <Tooltip title={e.produits?.length ? e.produits.map((p) => `${p.produit} (${p.kg} kg/sac) : ≈ ${fmt(prix / (p.kg || 1))} CDF/kg`).join(" · ") : undefined}>
                              <span className="shrink-0 cursor-help text-right">
                                <span className="block text-[13px] font-bold text-slate-900">{cdf(prix)}<span className="font-normal text-slate-400"> / {e.type === "sac" ? "sac" : "unité"}</span></span>
                                {e.capacite_kg > 0 && <span className="block text-[10.5px] text-slate-500">≈ {fmt(prix / e.capacite_kg)} CDF/kg</span>}
                              </span>
                            </Tooltip>
                          ) : (
                            <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">au kg · {cdf(Math.round(e.capacite_kg * (Number(z.prix_kg) || 0)))}</span>
                          )}
                        </li>
                      );
                    })}
                    <li className="flex items-center justify-between gap-3 bg-slate-50/70 px-3 py-2">
                      <span className="flex items-center gap-2 text-[12.5px] text-slate-700"><Scale className="h-4 w-4 text-slate-400" />Au poids (sans emballage)</span>
                      <span className="text-[13px] font-bold text-slate-900">{cdf(z.prix_kg)}<span className="font-normal text-slate-400"> / kg</span></span>
                    </li>
                  </ul>

                  {/* Services */}
                  <p className="mb-1.5 mt-4 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Services proposés ({z.services.length})</p>
                  {z.services.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {z.services.map((sv) => <span key={sv} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11.5px] text-slate-700">{String(sv).trim()}</span>)}
                    </div>
                  ) : (
                    <p className="text-[12px] text-red-600">Aucun service ne dessert cette ville : ajoutez-la aux lieux d&apos;un type de livraison.</p>
                  )}

                  {z.alertes.length > 0 && (
                    <div className="mt-3 flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800 ring-1 ring-amber-200">
                      <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>{z.alertes.join(" ")}</span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
        {(alertes > 0 || sansTarifSac > 0) && (
          <p className="mt-3 text-[12px] text-slate-500">
            {sansTarifSac > 0 && <>{sansTarifSac} zone(s) n&apos;ont pas de tarif pour tous les emballages : ces sacs sont alors facturés au kg. </>}
            {alertes > 0 && <>{alertes} point(s) d&apos;attention signalé(s) sur les cartes.</>}
          </p>
        )}
      </section>

      <Modal
        open={edition !== null}
        title={edition === "nouvelle" ? "Nouvelle zone de livraison" : `Modifier — ${edition ? edition.ville : ""}`}
        onCancel={() => setEdition(null)}
        onOk={valider}
        okText="Enregistrer"
        cancelText="Annuler"
        confirmLoading={enregistrer.isLoading}
        width={640}
      >
        <Form form={form} layout="vertical" requiredMark="optional">
          <div className="grid grid-cols-2 gap-x-4">
            <Form.Item name="ville" label="Ville" rules={[{ required: true, message: "Ville obligatoire" }]}><Input placeholder="Ex. Goma" /></Form.Item>
            <Form.Item name="province" label="Province"><Input placeholder="Ex. Nord-Kivu" /></Form.Item>
          </div>
          <div className="flex items-center gap-6">
            <Form.Item name="est_entrepot" label="Entrepôt HewAgri dans cette ville" valuePropName="checked"><Switch /></Form.Item>
            <Form.Item name="actif" label="Zone ouverte aux clients" valuePropName="checked"><Switch /></Form.Item>
          </div>
          {estEntrepot && (
            <div className="grid grid-cols-2 gap-x-4">
              <Form.Item name="nom_entrepot" label="Nom de l'entrepôt"><Input placeholder="Entrepôt de Goma" /></Form.Item>
              <Form.Item name="telephone" label="Téléphone de l'entrepôt"><Input /></Form.Item>
              <Form.Item name="adresse_entrepot" label="Adresse de retrait" className="col-span-2"><Input placeholder="Quartier, avenue, repère" /></Form.Item>
            </div>
          )}
          <div className="rounded-lg border bg-gray-50 p-3">
            <div className="mb-2 text-xs font-semibold uppercase text-gray-500">Tarifs (CDF) — laisser un forfait vide = modalité non proposée</div>
            <div className="grid grid-cols-2 gap-x-4">
              <Form.Item name="prix_kg" label="Acheminement au poids : prix par kg" tooltip="Pour les produits sans emballage, ou un emballage sans tarif par sac dans cette ville" rules={[{ required: true }]}><InputNumber min={0} style={{ width: "100%" }} addonAfter="CDF/kg" /></Form.Item>
              <Form.Item name="forfait_entrepot" label="Forfait retrait entrepôt" tooltip="Uniquement si la ville a un entrepôt"><InputNumber min={0} disabled={!estEntrepot} style={{ width: "100%" }} addonAfter="CDF" /></Form.Item>
              <Form.Item name="forfait_proximite" label="Forfait point de proximité"><InputNumber min={0} style={{ width: "100%" }} addonAfter="CDF" /></Form.Item>
              <Form.Item name="forfait_domicile" label="Forfait livraison à domicile"><InputNumber min={0} style={{ width: "100%" }} addonAfter="CDF" /></Form.Item>
            </div>
          </div>
          <div className="mt-3 rounded-lg border bg-amber-50/50 p-3">
            <div className="mb-1 text-xs font-semibold uppercase text-gray-500">Acheminement payé par sac (CDF / emballage)</div>
            <div className="mb-2 text-[11px] text-gray-500">Prix du transport d&apos;un emballage jusqu&apos;à cette ville. Vide = acheminé au poids (prix par kg ci-dessus).</div>
            {emballages.length === 0 ? (
              <div className="text-xs text-gray-400">Aucun emballage dans le catalogue (onglet Emballages).</div>
            ) : (
              <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
                {emballages.map((e) => (
                  <Form.Item key={e.id} name={["tarifs", String(e.id)]} label={<span className="inline-flex items-center gap-1.5"><SacBande couleur={e.couleur} type={e.type} className="h-4 w-4" />{e.nom} <span className="text-gray-400">({e.capacite_kg} kg)</span></span>} className="!mb-2">
                    <InputNumber min={0} style={{ width: "100%" }} addonAfter={`CDF / ${e.type === "sac" ? "sac" : "unité"}`} placeholder="au kg" />
                  </Form.Item>
                ))}
              </div>
            )}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-x-4">
            <Form.Item name="delai_min_jours" label="Délai min. (jours)" rules={[{ required: true }]}><InputNumber min={0} style={{ width: "100%" }} /></Form.Item>
            <Form.Item name="delai_max_jours" label="Délai max. (jours)" rules={[{ required: true }]}><InputNumber min={0} style={{ width: "100%" }} /></Form.Item>
            <Form.Item name="ordre" label="Ordre d'affichage"><InputNumber style={{ width: "100%" }} /></Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default ZonesLivraisonPage;
