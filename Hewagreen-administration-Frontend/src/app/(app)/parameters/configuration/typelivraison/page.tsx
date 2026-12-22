"use client";
import useAuth from "@/controller/hooks/useAuth";
import { useToast } from "@/components/ui/use-toast";
import { generateTypeLivraisonPdf } from "@/components/docs/typelivraison";
import {
  _addTypeLivraison,
  _deleteTypeLivraison,
  _typeLivraison,
  _updateTypeLivraison,
} from "@/controller/tanstack/typeLivraison/getTypeLivraison.service";
import { _zonesLivraison } from "@/controller/tanstack/zonesLivraison/zonesLivraison.service";
import { RowTypeLivraison, TypeLivraisonCredentials } from "@/types";
import { Form, Input, InputNumber, Modal, Popconfirm, Segmented, Select, Spin, Tooltip } from "antd";
import {
  Calculator,
  Check,
  CircleAlert,
  Globe2,
  MapPin,
  Package,
  Pencil,
  Plus,
  Printer,
  Scale,
  Search,
  Sparkles,
  Tags,
  Trash2,
  Trophy,
  Truck,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import { useMutation, useQuery } from "react-query";

type Unite = "forfait" | "kg" | "sac";
const UNITES: Record<Unite, { libelle: string; court: string; aide: string }> = {
  forfait: { libelle: "Forfait", court: "forfait", aide: "Prix fixe par commande, quel que soit le poids." },
  kg: { libelle: "Par kg", court: "/ kg", aide: "Multiplié par le poids total de la commande." },
  sac: { libelle: "Par sac", court: "/ sac", aide: "Multiplié par le nombre de sacs (le reste au poids compte par sac de 100 kg)." },
};

const cdf = (n: number) => `${new Intl.NumberFormat("fr-FR").format(Math.round(n))} CDF`;
const fmt = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n);
const sansAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Même lecture que lieuxLivraison() côté backend (tableau, JSON ou liste séparée par des virgules). */
const lireLieux = (v: unknown): string[] => {
  let l: unknown = v;
  if (typeof v === "string") {
    try { l = JSON.parse(v); } catch { l = v; }
  }
  const liste = Array.isArray(l) ? l : typeof l === "string" ? l.split(",") : [];
  return Array.from(new Set(liste.map((x) => String(x ?? "").trim()).filter(Boolean)));
};
/** « Goma - Entrepôt Central » → Goma (règle de serviceDessertZone côté backend). */
const villeDe = (lieu: string) => lieu.split(" - ")[0].trim();

/** Montant d'un service pour une commande - même calcul que montantService() (helper.transport.ts). */
const montant = (s: RowTypeLivraison, poids: number, sacs: number) => {
  const prix = Number(s.frais_livraison) || 0;
  if (s.unite_tarif === "kg") return prix * poids;
  if (s.unite_tarif === "sac") return prix * sacs;
  return prix;
};

/**
 * Types de livraison = niveaux de service (Standard, Express, Retrait…) que le
 * client choisit au panier. Leur prix s'AJOUTE au transport de la zone
 * (acheminement + forfait de remise, page Zones de livraison). Un service
 * n'est proposé que dans les villes de ses lieux (aucun lieu = partout).
 */
const TypesLivraisonPage = () => {
  const { token } = useAuth();
  const { toast } = useToast();
  const [form] = Form.useForm();
  const [edition, setEdition] = useState<RowTypeLivraison | "nouveau" | null>(null);
  const [recherche, setRecherche] = useState("");
  const [simPoids, setSimPoids] = useState(500);
  const uniteSaisie: Unite = Form.useWatch("unite_tarif", form) ?? "forfait";
  const prixSaisi: number = Form.useWatch("frais_livraison", form) ?? 0;

  const { data, isLoading, refetch } = useQuery("types-livraison-admin", () => _typeLivraison(token!), { enabled: Boolean(token) });
  const { data: dataZones } = useQuery("zones-livraison-admin", () => _zonesLivraison(token!), { enabled: Boolean(token) });

  const services: RowTypeLivraison[] = useMemo(() => data?.data?.rows ?? [], [data]);
  const zones = useMemo(() => dataZones?.rows ?? [], [dataZones]);
  const villesZones = useMemo(() => new Set(zones.map((z) => sansAccents(z.ville))), [zones]);
  const aUneZone = (ville: string) => villesZones.has(sansAccents(ville));

  /* ------------------------------ Couverture ----------------------------- */
  const couverture = useMemo(() => {
    const villes = new Map<string, string>(); // clé sans accents → libellé
    zones.forEach((z) => villes.set(sansAccents(z.ville), z.ville));
    services.forEach((s) => lireLieux(s.lieux).forEach((l) => { const v = villeDe(l); if (!villes.has(sansAccents(v))) villes.set(sansAccents(v), v); }));
    const dessert = (s: RowTypeLivraison, ville: string) => {
      const lieux = lireLieux(s.lieux);
      if (!lieux.length) return true;
      const v = sansAccents(ville);
      return lieux.some((l) => { const x = sansAccents(l); return x === v || x.startsWith(`${v} `) || x.startsWith(`${v}-`); });
    };
    const liste = Array.from(villes.values())
      .map((ville) => ({ ville, zone: villesZones.has(sansAccents(ville)), nb: services.filter((s) => dessert(s, ville)).length }))
      .sort((a, b) => Number(b.zone) - Number(a.zone) || b.nb - a.nb || a.ville.localeCompare(b.ville));
    return { liste, dessert };
  }, [services, zones, villesZones]);

  /* ------------------------------ Chiffres ------------------------------ */
  const gratuits = services.filter((s) => !Number(s.frais_livraison));
  const payants = services.filter((s) => Number(s.frais_livraison) > 0);
  const prixPayants = payants.map((s) => Number(s.frais_livraison));
  const villesSansZone = couverture.liste.filter((v) => !v.zone);
  const zonesSansService = couverture.liste.filter((v) => v.zone && v.nb === 0);

  /* ----------------------------- Simulation ----------------------------- */
  const simSacs = Math.ceil(simPoids / 100);
  const simulation = services
    .map((s) => ({ s, m: montant(s, simPoids, simSacs) }))
    .sort((a, b) => a.m - b.m);
  const maxSim = Math.max(1, ...simulation.map((x) => x.m));

  const q = sansAccents(recherche);
  const visibles = services.filter((s) => !q || [s.type, s.description, ...lireLieux(s.lieux)].some((v) => sansAccents(String(v || "")).includes(q)));

  /* ------------------------------- Écriture ------------------------------ */
  const enregistrer = useMutation(
    (v: { donnees: TypeLivraisonCredentials; id?: number }) => (v.id ? _updateTypeLivraison(v.donnees, v.id, token!) : _addTypeLivraison(v.donnees, token!)),
    {
      onSuccess: (_, v) => { toast({ description: v.id ? "Service modifié." : "Service ajouté." }); setEdition(null); refetch(); },
      onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
    }
  );
  const supprimer = useMutation((id: number) => _deleteTypeLivraison(id, token!), {
    onSuccess: () => { toast({ description: "Service supprimé." }); refetch(); },
    onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
  });

  const ouvrir = (s: RowTypeLivraison | "nouveau") => {
    setEdition(s);
    form.resetFields();
    form.setFieldsValue(
      s === "nouveau"
        ? { unite_tarif: "forfait", frais_livraison: 0, quantite: 1, lieux: [] }
        : { type: s.type, description: s.description, frais_livraison: Number(s.frais_livraison) || 0, unite_tarif: s.unite_tarif || "forfait", quantite: s.quantite || 1, lieux: lireLieux(s.lieux) }
    );
  };
  const valider = async () => {
    const v = await form.validateFields();
    enregistrer.mutate({
      donnees: { type: String(v.type).trim(), description: String(v.description ?? "").trim(), frais_livraison: Number(v.frais_livraison) || 0, unite_tarif: v.unite_tarif, quantite: Number(v.quantite) || 1, lieux: v.lieux ?? [] },
      id: edition && edition !== "nouveau" ? edition.id : undefined,
    });
  };
  const optionsLieux = couverture.liste.map((v) => ({ value: v.ville, label: v.zone ? v.ville : `${v.ville} (sans zone)` }));

  const Prix = ({ s }: { s: RowTypeLivraison }) => {
    const p = Number(s.frais_livraison) || 0;
    const u = (s.unite_tarif || "forfait") as Unite;
    return p === 0 ? (
      <span className="text-[22px] font-extrabold text-emerald-700">Gratuit</span>
    ) : (
      <span className="text-[22px] font-extrabold text-slate-900">
        {cdf(p)}{u !== "forfait" && <span className="text-[13px] font-medium text-slate-400"> {UNITES[u].court}</span>}
      </span>
    );
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Types de livraison</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">
            Les niveaux de service que le client choisit au panier (Standard, Express, Retrait…). Leur prix <b>s&apos;ajoute</b> au transport de la ville (acheminement + forfait de remise, page Zones de livraison). Un service n&apos;est proposé que dans les villes de sa liste.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => generateTypeLivraisonPdf("Listes des types de livraison", services)} disabled={!services.length}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <Printer className="h-4 w-4" /> Imprimer
          </button>
          <button onClick={() => ouvrir("nouveau")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
            <Plus className="h-4 w-4" /> Nouveau service
          </button>
        </div>
      </div>

      {/* ---------------------------- Chiffres ---------------------------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Truck, l: "Services proposés", v: String(services.length), aide: gratuits.length ? `${payants.length} payant(s) · ${gratuits.length} gratuit(s)` : `${payants.length} payant(s)` },
          { Icone: Tags, l: "Fourchette de prix", v: prixPayants.length ? (Math.min(...prixPayants) === Math.max(...prixPayants) ? cdf(prixPayants[0]) : `${fmt(Math.min(...prixPayants) / 1000)}–${fmt(Math.max(...prixPayants) / 1000)} k`) : "—", aide: prixPayants.length ? "CDF, services payants (hors gratuits)" : "aucun service payant" },
          { Icone: MapPin, l: "Villes couvertes", v: String(couverture.liste.filter((v) => v.nb > 0).length), aide: `dont ${couverture.liste.filter((v) => v.nb > 0 && v.zone).length} avec une zone de livraison` },
          {
            Icone: CircleAlert, l: "À régulariser", v: String(villesSansZone.length + zonesSansService.length),
            aide: villesSansZone.length + zonesSansService.length ? [villesSansZone.length && `${villesSansZone.length} ville(s) sans zone`, zonesSansService.length && `${zonesSansService.length} zone(s) sans service`].filter(Boolean).join(" · ") : "couverture cohérente",
            alerte: villesSansZone.length + zonesSansService.length > 0,
          },
        ].map(({ Icone, l, v, aide, alerte }) => (
          <div key={l} className={`rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className={`h-3.5 w-3.5 ${alerte ? "text-amber-600" : "text-emerald-700"}`} />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]">{v}</p>
            <p className="truncate text-[11.5px] text-slate-500" title={aide}>{aide}</p>
          </div>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spin /></div>
      ) : services.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 py-14 text-center">
          <Truck className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-[14px] font-semibold text-slate-700">Aucun type de livraison</p>
          <p className="text-[12.5px] text-slate-500">Sans service, les clients ne peuvent choisir aucune ville au panier.</p>
          <button onClick={() => ouvrir("nouveau")} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-800"><Plus className="h-4 w-4" />Créer le premier service</button>
        </div>
      ) : (
        <>
          {/* ------------------------------ Services ------------------------------ */}
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-[15px] font-bold text-slate-900"><Truck className="h-4 w-4 text-emerald-700" />Services ({visibles.length})</h3>
              <Input allowClear prefix={<Search className="h-3.5 w-3.5 text-slate-400" />} placeholder="Service, description, ville…" value={recherche} onChange={(e) => setRecherche(e.target.value)} className="sm:!w-64" aria-label="Rechercher un service" />
            </div>
            {visibles.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-[13px] text-slate-400">Aucun service ne correspond.</div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
                {visibles.map((s) => {
                  const lieux = lireLieux(s.lieux);
                  const villes = Array.from(new Set(lieux.map(villeDe)));
                  const sansZone = villes.filter((v) => !aUneZone(v));
                  const u = (s.unite_tarif || "forfait") as Unite;
                  return (
                    <article key={s.id} className="flex min-w-0 flex-col rounded-2xl border border-slate-200/80 bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${Number(s.frais_livraison) ? "bg-emerald-700 text-white" : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"}`}>
                            {Number(s.frais_livraison) ? <Truck className="h-5 w-5" /> : <Package className="h-5 w-5" />}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-[16px] font-bold text-slate-900">{String(s.type).trim()}</p>
                            <p className="line-clamp-2 text-[12px] text-slate-500">{s.description || "Pas de description"}</p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center">
                          <button onClick={() => ouvrir(s)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label={`Modifier ${s.type}`}><Pencil className="h-4 w-4" /></button>
                          <Popconfirm title={`Supprimer « ${String(s.type).trim()} » ?`} description="Il ne sera plus proposé au panier." onConfirm={() => supprimer.mutateAsync(s.id).catch(() => undefined)} okText="Supprimer" cancelText="Annuler">
                            <button className="rounded-lg p-1.5 text-red-600 hover:bg-red-50" aria-label={`Supprimer ${s.type}`}><Trash2 className="h-4 w-4" /></button>
                          </Popconfirm>
                        </div>
                      </div>

                      <div className="mt-4 flex items-end justify-between gap-3 rounded-xl bg-slate-50/80 px-3 py-2.5 ring-1 ring-slate-200">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Supplément</p>
                          <Prix s={s} />
                        </div>
                        <Tooltip title={UNITES[u].aide}>
                          <span className="inline-flex shrink-0 cursor-help items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11.5px] font-medium text-slate-600 ring-1 ring-slate-200">
                            {u === "kg" ? <Scale className="h-3.5 w-3.5" /> : u === "sac" ? <Package className="h-3.5 w-3.5" /> : <Tags className="h-3.5 w-3.5" />}{UNITES[u].libelle}
                          </span>
                        </Tooltip>
                      </div>
                      {u !== "forfait" && Number(s.frais_livraison) > 0 && (
                        <p className="mt-1.5 text-[11.5px] text-slate-500">Ex. {fmt(simPoids)} kg ({simSacs} sac{simSacs > 1 ? "s" : ""}) : <b className="text-slate-700">{cdf(montant(s, simPoids, simSacs))}</b></p>
                      )}

                      <p className="mb-1.5 mt-4 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        <span>Villes desservies</span><span className="normal-case tracking-normal">{lieux.length ? `${villes.length} ville(s)` : ""}</span>
                      </p>
                      {lieux.length === 0 ? (
                        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-[12px] font-medium text-sky-700 ring-1 ring-sky-200"><Globe2 className="h-3.5 w-3.5" />Partout (toutes les zones)</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {lieux.map((l) => {
                            const ok = aUneZone(villeDe(l));
                            return (
                              <Tooltip key={l} title={ok ? "Zone de livraison configurée" : "Pas de zone pour cette ville : les clients ne peuvent pas la choisir"}>
                                <span className={`inline-flex cursor-help items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] ring-1 ${ok ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-amber-50 text-amber-800 ring-amber-200"}`}>
                                  {ok ? <Check className="h-3 w-3" /> : <CircleAlert className="h-3 w-3" />}{l}
                                </span>
                              </Tooltip>
                            );
                          })}
                        </div>
                      )}

                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4 text-[11.5px] text-slate-500">
                        <span>Quantité de référence : <b className="text-slate-700">{s.quantite ?? 1}</b></span>
                        {sansZone.length > 0 && <span className="font-medium text-amber-700">{sansZone.length} ville(s) sans zone</span>}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* ------------------------------ Simulateur ----------------------------- */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="flex items-center gap-2 text-[15px] font-bold text-slate-900"><Calculator className="h-4 w-4 text-emerald-700" />Coût de chaque service pour une commande</h3>
                <p className="text-[12.5px] text-slate-500">Supplément seul, à ajouter au transport de la ville. Du moins cher au plus cher.</p>
              </div>
              <div className="flex items-center gap-2">
                <InputNumber min={0} step={50} value={simPoids} onChange={(v) => setSimPoids(Number(v) || 0)} addonAfter="kg" style={{ width: 150 }} aria-label="Poids de la commande" />
                <span className="text-[12px] text-slate-500">≈ {simSacs} sac{simSacs > 1 ? "s" : ""}</span>
              </div>
            </div>
            <ul className="mt-4 space-y-2.5">
              {simulation.map(({ s, m }, i) => (
                <li key={s.id} className="grid grid-cols-[minmax(0,8rem),minmax(0,1fr),auto] items-center gap-3 sm:grid-cols-[minmax(0,12rem),minmax(0,1fr),auto]">
                  <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-slate-800">
                    {i === 0 && simulation.length > 1 ? <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-500" /> : <Truck className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
                    <span className="truncate">{String(s.type).trim()}</span>
                  </span>
                  <Tooltip title={`${UNITES[(s.unite_tarif || "forfait") as Unite].libelle} : ${s.unite_tarif === "kg" ? `${fmt(simPoids)} kg × ${cdf(Number(s.frais_livraison))}` : s.unite_tarif === "sac" ? `${simSacs} sac(s) × ${cdf(Number(s.frais_livraison))}` : "prix fixe"}`}>
                    <div className="h-6 min-w-0 cursor-help overflow-hidden rounded-md bg-slate-100">
                      <div className={`h-full rounded-md ${m ? "bg-emerald-600" : ""}`} style={{ width: `${(m / maxSim) * 100}%` }} />
                    </div>
                  </Tooltip>
                  <span className="text-right">
                    <span className={`block text-[13.5px] font-extrabold ${m ? "text-slate-900" : "text-emerald-700"}`}>{m ? cdf(m) : "Gratuit"}</span>
                    {m > 0 && simPoids > 0 && <span className="block text-[10.5px] text-slate-500">{fmt(m / simPoids)} CDF/kg</span>}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* ------------------------------ Couverture ----------------------------- */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <h3 className="flex items-center gap-2 text-[15px] font-bold text-slate-900"><MapPin className="h-4 w-4 text-emerald-700" />Couverture par ville</h3>
            <p className="mb-3 text-[12.5px] text-slate-500">Quels services le client voit au panier selon sa ville. Une ville sans zone de livraison n&apos;est pas proposée, même si des services la citent.</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-separate border-spacing-0 text-[12.5px]">
                <thead>
                  <tr>
                    <th className="sticky left-0 z-10 bg-white py-2 pr-3 text-left font-semibold text-slate-500">Ville</th>
                    {services.map((s) => (
                      <th key={s.id} className="px-1.5 py-2 text-center align-bottom font-medium text-slate-500">
                        <span className="block max-w-[6.5rem] truncate" title={s.type}>{String(s.type).replace(/^Livraison\s+/i, "").trim()}</span>
                      </th>
                    ))}
                    <th className="py-2 pl-2 text-right font-semibold text-slate-500">Services</th>
                  </tr>
                </thead>
                <tbody>
                  {couverture.liste.map(({ ville, zone, nb }) => (
                    <tr key={ville} className="group">
                      <td className="sticky left-0 z-10 border-t border-slate-100 bg-white py-2 pr-3 group-hover:bg-slate-50">
                        <span className="flex items-center gap-1.5 whitespace-nowrap font-semibold text-slate-800">
                          {zone ? <MapPin className="h-3.5 w-3.5 text-emerald-700" /> : <CircleAlert className="h-3.5 w-3.5 text-amber-500" />}
                          {ville}
                          {!zone && <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200">sans zone</span>}
                        </span>
                      </td>
                      {services.map((s) => {
                        const ok = couverture.dessert(s, ville);
                        return (
                          <td key={s.id} className="border-t border-slate-100 px-1.5 py-2 text-center group-hover:bg-slate-50">
                            {ok ? (
                              <span className={`inline-flex h-6 w-6 items-center justify-center rounded-md ${zone ? "bg-emerald-600 text-white" : "bg-amber-100 text-amber-700"}`} aria-label={`${s.type} à ${ville}`}><Check className="h-3.5 w-3.5" /></span>
                            ) : (
                              <span className="inline-block h-1 w-3 rounded bg-slate-200" aria-label="non proposé" />
                            )}
                          </td>
                        );
                      })}
                      <td className="border-t border-slate-100 py-2 pl-2 text-right group-hover:bg-slate-50">
                        <span className={`font-bold ${nb === 0 ? "text-red-600" : "text-slate-900"}`}>{nb}</span><span className="text-slate-400"> / {services.length}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex flex-wrap gap-4 text-[11.5px] text-slate-500">
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-emerald-600" />Proposé au panier</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-amber-100 ring-1 ring-amber-200" />Cité, mais ville sans zone</span>
              <span className="flex items-center gap-1.5"><span className="h-1 w-3 rounded bg-slate-200" />Non proposé</span>
            </div>
          </section>
        </>
      )}

      <Modal
        open={edition !== null}
        title={edition === "nouveau" ? "Nouveau type de livraison" : `Modifier : ${edition ? String(edition.type).trim() : ""}`}
        onCancel={() => setEdition(null)}
        onOk={valider}
        okText="Enregistrer"
        cancelText="Annuler"
        confirmLoading={enregistrer.isLoading}
        width={620}
        forceRender
      >
        <Form form={form} layout="vertical" requiredMark="optional">
          <Form.Item name="type" label="Nom du service" rules={[{ required: true, whitespace: true, message: "Nom obligatoire" }]}>
            <Input placeholder="Ex. Livraison Express" maxLength={100} />
          </Form.Item>
          <Form.Item name="description" label="Description (vue par le client)">
            <Input.TextArea rows={2} maxLength={255} showCount placeholder="Ex. Livrée sous 24 h dans les grandes villes" />
          </Form.Item>
          <div className="rounded-lg border bg-slate-50 p-3">
            <Form.Item name="unite_tarif" label="Mode de calcul du prix" className="!mb-2">
              <Segmented block options={(Object.keys(UNITES) as Unite[]).map((u) => ({ value: u, label: UNITES[u].libelle }))} />
            </Form.Item>
            <p className="mb-2 text-[11.5px] text-slate-500">{UNITES[uniteSaisie]?.aide}</p>
            <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
              <Form.Item name="frais_livraison" label="Prix" tooltip="0 = gratuit" rules={[{ required: true, message: "Prix obligatoire (0 = gratuit)" }]} className="!mb-1">
                <InputNumber min={0} style={{ width: "100%" }} addonAfter={uniteSaisie === "kg" ? "CDF / kg" : uniteSaisie === "sac" ? "CDF / sac" : "CDF"} />
              </Form.Item>
              <Form.Item name="quantite" label="Quantité de référence" tooltip="Information de catalogue : n'entre pas dans le calcul du prix." className="!mb-1">
                <InputNumber min={1} style={{ width: "100%" }} />
              </Form.Item>
            </div>
            {uniteSaisie !== "forfait" && Number(prixSaisi) > 0 && (
              <p className="mt-1 flex items-center gap-1 text-[11.5px] text-slate-600"><Sparkles className="h-3.5 w-3.5 text-emerald-700" />Pour {fmt(simPoids)} kg : {cdf(uniteSaisie === "kg" ? Number(prixSaisi) * simPoids : Number(prixSaisi) * simSacs)}</p>
            )}
          </div>
          <Form.Item name="lieux" label="Villes desservies" className="!mb-0 !mt-3" extra="Laisser vide = proposé dans toutes les zones. Une ville sans zone de livraison n'apparaîtra pas au panier.">
            <Select mode="tags" allowClear placeholder="Toutes les zones" options={optionsLieux} tokenSeparators={[","]} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default TypesLivraisonPage;
