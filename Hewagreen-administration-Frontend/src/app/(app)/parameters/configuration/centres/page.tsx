"use client";
import useAuth from "@/controller/hooks/useAuth";
import { useToast } from "@/components/ui/use-toast";
import {
  _enregistrerCentre,
  _enregistrerTrajet,
  _reseau,
  _supprimerCentre,
  _supprimerTrajet,
  Centre,
  TrajetReseau,
  TypeCentre,
} from "@/controller/tanstack/centres/centres.service";
import { _zonesLivraison, ZoneLivraison } from "@/controller/tanstack/zonesLivraison/zonesLivraison.service";
import { Alert, Form, Input, InputNumber, Modal, Popconfirm, Select, Switch } from "antd";
import { ArrowRight, Boxes, Building2, CircleAlert, Clock3, MapPin, Package, Pencil, Phone, Plus, Route, Search, Trash2, Trophy, Truck, Warehouse } from "lucide-react";
import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";

const QUERY_KEY = "reseau-centres-admin";
const TYPES: Record<TypeCentre, { libelle: string; pluriel: string; Icone: any; classe: string }> = {
  collecte: { libelle: "Collecte", pluriel: "Collecte", Icone: Package, classe: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  recuperation: { libelle: "Récupération", pluriel: "Récupération", Icone: Boxes, classe: "bg-sky-50 text-sky-700 ring-sky-200" },
  dechargement: { libelle: "Déchargement", pluriel: "Déchargement", Icone: Warehouse, classe: "bg-amber-50 text-amber-800 ring-amber-200" },
};
const UNITES = [
  { value: "heure", label: "heure(s)" },
  { value: "jour", label: "jour(s)" },
  { value: "semaine", label: "semaine(s)" },
  { value: "mois", label: "mois" },
];

/**
 * Réseau logistique défini par l'administrateur :
 * - les CENTRES (collecte, récupération de la production, déchargement) avec
 *   leur ville ou cité et leur adresse exacte : chaque coopérative choisit le
 *   sien dans le POS ;
 * - les TRAJETS d'un centre vers une ville avec entrepôt : les transporteurs
 *   choisissent ces trajets et fixent seulement leur prix.
 */
const CentresTrajetsPage = () => {
  const { token } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [formCentre] = Form.useForm();
  const [formTrajet] = Form.useForm();
  const [centreEdite, setCentreEdite] = useState<Centre | "nouveau" | null>(null);
  const [trajetEdite, setTrajetEdite] = useState<TrajetReseau | "nouveau" | null>(null);
  const [filtreType, setFiltreType] = useState<"tous" | TypeCentre>("tous");
  const [rechercheCentre, setRechercheCentre] = useState("");
  const [filtreTrajet, setFiltreTrajet] = useState("tous");

  const { data, isLoading } = useQuery([QUERY_KEY], () => _reseau(token!), { enabled: Boolean(token) });
  const { data: dataZones } = useQuery("zones-livraison-admin", () => _zonesLivraison(token!), { enabled: Boolean(token) });
  const centres = data?.centres ?? [];
  const trajets = data?.trajets ?? [];
  const zones: ZoneLivraison[] = dataZones?.rows ?? [];

  const succes = (msg: string, fermer: () => void) => () => {
    toast({ description: msg });
    qc.invalidateQueries(QUERY_KEY);
    fermer();
  };
  const echec = (e: any) => { toast({ variant: "destructive", description: e?.message }); };

  const enregistrerCentre = useMutation((v: { centre: any; id?: number }) => _enregistrerCentre(v.centre, token!, v.id), {
    onSuccess: succes("Centre enregistré.", () => setCentreEdite(null)),
    onError: echec,
  });
  const supprimerCentre = useMutation((id: number) => _supprimerCentre(id, token!), { onSuccess: succes("Centre supprimé.", () => {}), onError: echec });
  const enregistrerTrajet = useMutation((v: { trajet: any; id?: number }) => _enregistrerTrajet(v.trajet, token!, v.id), {
    onSuccess: succes("Trajet enregistré.", () => setTrajetEdite(null)),
    onError: echec,
  });
  const supprimerTrajet = useMutation((id: number) => _supprimerTrajet(id, token!), { onSuccess: succes("Trajet supprimé.", () => {}), onError: echec });

  const ouvrirCentre = (c: Centre | "nouveau") => {
    setCentreEdite(c);
    formCentre.resetFields();
    formCentre.setFieldsValue(c === "nouveau" ? { type: "collecte", actif: true } : c);
  };
  const ouvrirTrajet = (t: TrajetReseau | "nouveau") => {
    setTrajetEdite(t);
    formTrajet.resetFields();
    formTrajet.setFieldsValue(t === "nouveau" ? { delai: 1, delai_unite: "jour", actif: true } : t);
  };

  const libelleCentre = (c: Centre) => `${c.nom} — ${c.ville}`;
  const optionsCentres = (types?: TypeCentre[]) =>
    centres
      .filter((c) => !types || types.includes(c.type))
      .map((c) => ({ value: c.id, label: `${libelleCentre(c)}${c.actif ? "" : " (inactif)"}` }));
  const villesEntrepot = zones.filter((z) => z.actif);

  const statsReseau = (() => {
    const actifs = centres.filter((c) => c.actif);
    const parType = (t: TypeCentre) => centres.filter((c) => c.type === t).length;
    const trajetsActifs = trajets.filter((t) => t.actif);
    const couverts = trajetsActifs.filter((t) => t.offres.some((o) => o.statut === "active" && o.actif !== false));
    const coops = new Set(centres.flatMap((c) => c.cooperatives));
    return {
      actifs: actifs.length, collecte: parType("collecte"), recuperation: parType("recuperation"), dechargement: parType("dechargement"),
      trajetsActifs: trajetsActifs.length, couverts: couverts.length, coops: coops.size,
      villes: Array.from(new Set(trajetsActifs.map((t) => t.arrivee))),
      departsSansTrajet: centres.filter((c) => c.actif && c.type !== "dechargement" && !trajets.some((t) => t.id_centre_depart === c.id)).length,
    };
  })();
  const trajetsAuDepart = (c: Centre) => trajets.filter((t) => t.id_centre_depart === c.id);
  const centresFiltres = centres.filter((c) => (filtreType === "tous" || c.type === filtreType)
    && (!rechercheCentre.trim() || [c.nom, c.ville, c.province, c.adresse, ...c.cooperatives].some((v) => v && v.toLowerCase().includes(rechercheCentre.trim().toLowerCase()))));
  const offresTriees = (t: TrajetReseau) => t.offres.slice().sort((a, b) => Number(a.statut !== "active") - Number(b.statut !== "active") || Number(a.actif === false) - Number(b.actif === false) || a.prix - b.prix);
  const disponible = (o: any) => o.statut === "active" && o.actif !== false;
  const trajetsFiltres = trajets.filter((t) => filtreTrajet === "tous" ? true : filtreTrajet === "sans" ? t.actif && !t.offres.some(disponible) : !t.actif);
  const parVille = statsReseau.villes.map((v) => ({ ville: v, trajets: trajets.filter((t) => t.actif && t.arrivee === v) })).sort((a, b) => b.trajets.length - a.trajets.length);
  const fmt = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n);

  return (
    <div className="space-y-7">
      <div>
        <h2 className="text-[20px] font-bold text-slate-900">Centres &amp; trajets</h2>
        <p className="text-[13px] text-slate-500">Le réseau logistique : où les coopératives déposent la production, et par quels trajets elle rejoint les villes de livraison.</p>
      </div>

      {/* ---------------------------- Chiffres ---------------------------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: MapPin, l: "Centres actifs", v: `${statsReseau.actifs} / ${centres.length}`, aide: `${statsReseau.collecte} collecte · ${statsReseau.recuperation} récupération · ${statsReseau.dechargement} déchargement` },
          { Icone: Building2, l: "Coopératives rattachées", v: String(statsReseau.coops), aide: "ont choisi leur centre dans le POS" },
          { Icone: Route, l: "Trajets couverts", v: `${statsReseau.couverts} / ${statsReseau.trajetsActifs}`, aide: statsReseau.trajetsActifs - statsReseau.couverts ? `${statsReseau.trajetsActifs - statsReseau.couverts} sans transporteur (tarif HewAgri)` : "tous ont un transporteur", alerte: statsReseau.trajetsActifs - statsReseau.couverts > 0 },
          { Icone: Warehouse, l: "Villes de livraison", v: String(statsReseau.villes.length), aide: statsReseau.villes.join(", ") || "aucune" },
        ].map(({ Icone, l, v, aide, alerte }) => (
          <div key={l} className={`rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className={`h-3.5 w-3.5 ${alerte ? "text-amber-600" : "text-emerald-700"}`} />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]">{v}</p>
            <p className="truncate text-[11.5px] text-slate-500" title={aide}>{aide}</p>
          </div>
        ))}
      </div>

      {/* ------------------------ Réseau par ville ------------------------ */}
      {parVille.length > 0 && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <h3 className="flex items-center gap-2 text-[15px] font-bold text-slate-900"><Warehouse className="h-4 w-4 text-emerald-700" />Réseau par ville de livraison</h3>
          <p className="mb-3 text-[12.5px] text-slate-500">D’où arrive la production de chaque ville, en combien de temps, et au meilleur prix proposé.</p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {parVille.map(({ ville, trajets: ts }) => (
              <div key={ville} className="min-w-0 rounded-xl bg-slate-50/80 p-3 ring-1 ring-slate-200">
                <p className="flex items-center justify-between gap-2"><span className="flex items-center gap-1.5 text-[14px] font-bold text-slate-900"><MapPin className="h-4 w-4 text-emerald-700" />{ville}</span><span className="text-[11.5px] text-slate-500">{ts.length} trajet(s) entrant(s)</span></p>
                <ul className="mt-2 space-y-1.5">
                  {ts.map((t) => {
                    const meilleur = offresTriees(t).find(disponible);
                    return (
                      <li key={t.id} className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[12px] ring-1 ring-slate-100">
                        <span className="min-w-0 flex-1 truncate text-slate-700" title={t.depart}>{t.depart}</span>
                        <span className="shrink-0 text-slate-400">{t.delai_libelle}</span>
                        <span className={`shrink-0 font-semibold ${meilleur ? "text-slate-900" : "text-amber-700"}`}>{meilleur ? `${fmt(meilleur.prix)} ${meilleur.devise}/${meilleur.unite}` : "tarif HewAgri"}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ---------------------------- Centres ---------------------------- */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-[15px] font-bold text-slate-900"><MapPin className="h-4 w-4 text-emerald-700" />Centres de collecte, de récupération et de déchargement</h3>
            <p className="text-[12.5px] text-slate-500">Chaque centre a un nom, une ville ou cité et son adresse exacte. Les coopératives <strong>choisissent</strong> leur centre dans le POS.</p>
          </div>
          <button onClick={() => ouvrirCentre("nouveau")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-emerald-800">
            <Plus className="h-4 w-4" /> Nouveau centre
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrer par type de centre">
            {(["tous", "collecte", "recuperation", "dechargement"] as const).map((v) => {
              const n = v === "tous" ? centres.length : centres.filter((c) => c.type === v).length;
              const actif = filtreType === v; const T = v === "tous" ? null : TYPES[v];
              return (
                <button key={v} type="button" role="tab" aria-selected={actif} onClick={() => setFiltreType(v)}
                  className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-medium ring-1 transition ${actif ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
                  {T && <T.Icone className="h-3.5 w-3.5" />}{T ? T.pluriel : "Tous"}
                  <span className={`rounded-md px-1.5 text-[11.5px] font-semibold ${actif ? "bg-white/20" : "bg-slate-100 text-slate-500"}`}>{n}</span>
                </button>
              );
            })}
          </div>
          <label className="relative ml-auto w-full sm:w-[280px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input type="search" value={rechercheCentre} onChange={(e) => setRechercheCentre(e.target.value)} placeholder="Nom, ville, adresse, coopérative…" aria-label="Rechercher un centre"
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2 text-[13px] text-slate-700 outline-none focus:border-emerald-500" />
          </label>
        </div>
        {isLoading ? <div className="h-40 animate-pulse rounded-2xl bg-slate-100" /> : centresFiltres.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-12 text-center text-[13.5px] text-slate-500">{centres.length ? "Aucun centre ne correspond à ces critères." : "Aucun centre. Créez d'abord les centres, puis les trajets."}</div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {centresFiltres.map((c) => {
              const T = TYPES[c.type]; const ts = trajetsAuDepart(c);
              const arrivees = trajets.filter((t) => t.id_centre_arrivee === c.id);
              return (
                <article key={c.id} className={`flex min-w-0 flex-col rounded-2xl border bg-white p-4 ${c.actif ? "border-slate-200/80" : "border-dashed border-slate-300 opacity-75"}`}>
                  <div className="flex items-start gap-3">
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${T?.classe}`}>{T && <T.Icone className="h-5 w-5" />}</div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-[14px] font-bold leading-snug text-slate-900">{c.nom}</h4>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ${T?.classe}`}>{T?.libelle ?? c.type}</span>
                        {!c.actif && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">Inactif</span>}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button onClick={() => ouvrirCentre(c)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label={`Modifier ${c.nom}`}><Pencil className="h-4 w-4" /></button>
                      <Popconfirm title={`Supprimer le centre ${c.nom} ?`} description="Un centre utilisé ne peut pas être supprimé : désactivez-le." onConfirm={() => supprimerCentre.mutate(c.id)} okText="Supprimer" okButtonProps={{ danger: true }} cancelText="Annuler">
                        <button className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50" aria-label={`Supprimer ${c.nom}`}><Trash2 className="h-4 w-4" /></button>
                      </Popconfirm>
                    </div>
                  </div>
                  <div className="mt-3 space-y-1 text-[12.5px] text-slate-600">
                    <p className="flex items-start gap-1.5"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" /><span><span className="font-semibold text-slate-800">{c.ville}</span>{c.province ? `, ${c.province}` : ""} · {c.adresse}</span></p>
                    {c.telephone && <p className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" /><a href={`tel:${c.telephone}`} className="hover:text-emerald-700">{c.telephone}</a></p>}
                  </div>
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">Coopératives ({c.cooperatives.length})</p>
                    {c.cooperatives.length ? (
                      <div className="flex flex-wrap gap-1">{c.cooperatives.map((n) => <span key={n} className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11.5px] font-medium text-emerald-800 ring-1 ring-emerald-100">{n}</span>)}</div>
                    ) : <p className="text-[12px] text-slate-400">{c.type === "dechargement" ? "Point d’arrivée : pas de coopérative rattachée." : "Aucune coopérative n’a encore choisi ce centre."}</p>}
                  </div>
                  <div className="mt-auto pt-3 text-[12px]">
                    {c.type === "dechargement" ? (
                      <p className="flex items-center gap-1.5 text-slate-600"><Route className="h-3.5 w-3.5 text-slate-400" />{arrivees.length ? `Arrivée de ${arrivees.length} trajet(s)` : "Aucun trajet n’y décharge"}</p>
                    ) : ts.length ? (
                      <p className="flex flex-wrap items-center gap-1.5 text-slate-600"><Route className="h-3.5 w-3.5 text-slate-400" />{ts.length} trajet(s) au départ : {ts.map((t) => t.arrivee).join(", ")}</p>
                    ) : c.actif ? <p className="flex items-center gap-1.5 font-medium text-amber-700"><CircleAlert className="h-3.5 w-3.5" />Aucun trajet au départ de ce centre</p> : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* ---------------------------- Trajets ---------------------------- */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-[15px] font-bold text-slate-900"><Route className="h-4 w-4 text-emerald-700" />Trajets vers les entrepôts</h3>
            <p className="text-[12.5px] text-slate-500">Du centre de départ vers la ville de livraison, avec le délai prévu. Les transporteurs <strong>choisissent</strong> ces trajets et fixent leur prix (au kg ou au sac) ; le moins cher est présélectionné au panier.</p>
          </div>
          <button onClick={() => ouvrirTrajet("nouveau")} disabled={!centres.length}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">
            <Plus className="h-4 w-4" /> Nouveau trajet
          </button>
        </div>
        {!centres.length && <Alert type="info" showIcon message="Créez d'abord au moins un centre pour pouvoir définir des trajets." />}
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrer les trajets">
          {([["tous", "Tous", trajets.length], ["sans", "Sans transporteur", trajets.filter((t) => t.actif && !t.offres.some(disponible)).length], ["inactifs", "Inactifs", trajets.filter((t) => !t.actif).length]] as [string, string, number][]).map(([v, l, n]) => {
            if (v !== "tous" && !n) return null;
            const actif = filtreTrajet === v;
            return (
              <button key={v} type="button" role="tab" aria-selected={actif} onClick={() => setFiltreTrajet(v)}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-medium ring-1 transition ${actif ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
                {l}<span className={`rounded-md px-1.5 text-[11.5px] font-semibold ${actif ? "bg-white/20" : "bg-slate-100 text-slate-500"}`}>{n}</span>
              </button>
            );
          })}
        </div>
        {isLoading ? <div className="h-40 animate-pulse rounded-2xl bg-slate-100" /> : trajetsFiltres.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-12 text-center text-[13.5px] text-slate-500">{trajets.length ? "Aucun trajet ne correspond à ce filtre." : "Aucun trajet : tant qu'il n'y en a pas, le tarif HewAgri de la ville s'applique."}</div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
            <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.5fr)_minmax(0,0.7fr)_minmax(0,2fr)_auto] gap-4 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-slate-400 xl:grid">
              <span>Trajet</span><span>Déchargement</span><span>Délai</span><span>Prix des transporteurs</span><span className="w-[72px]" />
            </div>
            <ul className="divide-y divide-slate-100">
              {trajetsFiltres.map((t) => {
                const offres = offresTriees(t); const dispo = offres.filter(disponible);
                return (
                  <li key={t.id} className={`grid grid-cols-1 gap-3 px-4 py-3.5 sm:grid-cols-2 xl:grid-cols-[minmax(0,2.2fr)_minmax(0,1.5fr)_minmax(0,0.7fr)_minmax(0,2fr)_auto] xl:items-center xl:gap-4 ${t.actif ? "" : "bg-slate-50/70"}`}>
                    <div className="min-w-0 sm:col-span-2 xl:col-span-1">
                      <p className="flex flex-wrap items-center gap-1.5 text-[13.5px] text-slate-900">
                        <span className="font-semibold">{t.depart}</span><ArrowRight className="h-4 w-4 shrink-0 text-emerald-600" /><span className="font-bold">{t.arrivee}</span>
                        {!t.actif && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">Inactif</span>}
                      </p>
                      <p className="truncate text-[12px] text-slate-500" title={t.adresse_depart}>Départ : {t.adresse_depart}</p>
                    </div>
                    <div className="min-w-0 text-[12.5px]">
                      <p className="flex items-center gap-1.5 font-medium text-slate-800"><Warehouse className="h-3.5 w-3.5 shrink-0 text-emerald-700" /><span className="truncate">{t.lieu_arrivee}</span></p>
                      {t.adresse_arrivee && <p className="truncate text-slate-500" title={t.adresse_arrivee}>{t.adresse_arrivee}</p>}
                    </div>
                    <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-slate-700"><Clock3 className="h-3.5 w-3.5 text-slate-400" />{t.delai_libelle}</p>
                    <div className="min-w-0">
                      {offres.length === 0 ? (
                        <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-amber-700"><CircleAlert className="h-3.5 w-3.5" />Aucun transporteur : tarif HewAgri</p>
                      ) : (
                        <ul className="space-y-1">
                          {offres.map((o, i) => (
                            <li key={i} className={`flex items-center gap-1.5 text-[12px] ${disponible(o) ? "text-slate-700" : "text-slate-400"}`}>
                              {disponible(o) && o === dispo[0] ? <Trophy className="h-3.5 w-3.5 shrink-0 text-emerald-600" /> : <Truck className="h-3.5 w-3.5 shrink-0 text-slate-300" />}
                              <span className="min-w-0 truncate">{o.transporteur}</span>
                              <span className={`ml-auto shrink-0 font-semibold ${disponible(o) ? "text-slate-900" : "line-through"}`}>{fmt(o.prix)} {o.devise}/{o.unite}</span>
                              {o.statut !== "active" && <span className="shrink-0 rounded bg-slate-100 px-1 text-[10.5px] font-semibold text-slate-500">en attente</span>}
                              {o.actif === false && <span className="shrink-0 rounded bg-amber-50 px-1 text-[10.5px] font-semibold text-amber-700">en pause</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="flex items-center justify-end gap-1 sm:col-span-2 xl:col-span-1">
                      <button onClick={() => ouvrirTrajet(t)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Modifier le trajet"><Pencil className="h-4 w-4" /></button>
                      <Popconfirm title="Supprimer ce trajet ?" description="Les prix des transporteurs sur ce trajet ne seront plus proposés." onConfirm={() => supprimerTrajet.mutate(t.id)} okText="Supprimer" okButtonProps={{ danger: true }} cancelText="Annuler">
                        <button className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50" aria-label="Supprimer le trajet"><Trash2 className="h-4 w-4" /></button>
                      </Popconfirm>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {statsReseau.departsSansTrajet > 0 && <p className="flex items-center gap-1.5 text-[12.5px] text-amber-700"><CircleAlert className="h-3.5 w-3.5" />{statsReseau.departsSansTrajet} centre(s) de départ actif(s) sans aucun trajet : leurs coopératives paient le tarif HewAgri de la ville.</p>}
      </section>

      <Modal
        open={centreEdite !== null}
        title={centreEdite === "nouveau" ? "Nouveau centre" : `Modifier — ${centreEdite ? centreEdite.nom : ""}`}
        onCancel={() => setCentreEdite(null)}
        onOk={async () => enregistrerCentre.mutate({ centre: await formCentre.validateFields(), id: centreEdite && centreEdite !== "nouveau" ? centreEdite.id : undefined })}
        okText="Enregistrer"
        cancelText="Annuler"
        confirmLoading={enregistrerCentre.isLoading}
        width={600}
      >
        <Form form={formCentre} layout="vertical" requiredMark="optional">
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            <Form.Item name="nom" label="Nom du centre" rules={[{ required: true, message: "Nom obligatoire" }]}><Input placeholder="Ex. Centre de collecte de Mutwanga" /></Form.Item>
            <Form.Item name="type" label="Type de centre" rules={[{ required: true }]}>
              <Select options={(Object.keys(TYPES) as TypeCentre[]).map((k) => ({ value: k, label: data?.types?.[k] ?? TYPES[k].libelle }))} />
            </Form.Item>
            <Form.Item name="ville" label="Ville ou cité" rules={[{ required: true, message: "Ville ou cité obligatoire" }]}><Input placeholder="Ex. Beni" /></Form.Item>
            <Form.Item name="province" label="Province"><Input placeholder="Ex. Nord-Kivu" /></Form.Item>
            <Form.Item name="adresse" label="Adresse exacte" className="sm:col-span-2" rules={[{ required: true, min: 5, message: "Quartier, avenue, numéro, repère" }]}>
              <Input.TextArea rows={2} placeholder="Quartier, avenue, numéro, repère visible" />
            </Form.Item>
            <Form.Item name="telephone" label="Téléphone du centre"><Input placeholder="+243…" /></Form.Item>
            <Form.Item name="actif" label="Centre actif" valuePropName="checked"><Switch /></Form.Item>
          </div>
        </Form>
      </Modal>

      <Modal
        open={trajetEdite !== null}
        title={trajetEdite === "nouveau" ? "Nouveau trajet" : "Modifier le trajet"}
        onCancel={() => setTrajetEdite(null)}
        onOk={async () => {
          const v = await formTrajet.validateFields();
          enregistrerTrajet.mutate({ trajet: { ...v, id_centre_arrivee: v.id_centre_arrivee ?? null }, id: trajetEdite && trajetEdite !== "nouveau" ? trajetEdite.id : undefined });
        }}
        okText="Enregistrer"
        cancelText="Annuler"
        confirmLoading={enregistrerTrajet.isLoading}
        width={600}
      >
        <Form form={formTrajet} layout="vertical" requiredMark="optional">
          <Form.Item name="id_centre_depart" label="Centre de départ (collecte / récupération)" rules={[{ required: true, message: "Choisissez le centre de départ" }]}>
            <Select showSearch optionFilterProp="label" placeholder="Choisir un centre" options={optionsCentres(["collecte", "recuperation"])} />
          </Form.Item>
          <Form.Item name="id_zone_arrivee" label="Ville d'arrivée (entrepôt)" rules={[{ required: true, message: "Choisissez la ville d'arrivée" }]}>
            <Select
              placeholder="Choisir une ville"
              options={villesEntrepot.map((z) => ({ value: z.id, label: `${z.ville}${z.est_entrepot ? ` — ${z.nom_entrepot || "entrepôt"}` : " (sans entrepôt)"}` }))}
            />
          </Form.Item>
          <Form.Item name="id_centre_arrivee" label="Point de déchargement" tooltip="Facultatif : sinon l'entrepôt de la ville">
            <Select allowClear showSearch optionFilterProp="label" placeholder="Entrepôt de la ville" options={optionsCentres(["dechargement"])} />
          </Form.Item>
          <div className="grid grid-cols-3 gap-x-4">
            <Form.Item name="delai" label="Délai prévu" rules={[{ required: true }]}><InputNumber min={1} max={999} precision={0} style={{ width: "100%" }} /></Form.Item>
            <Form.Item name="delai_unite" label="Unité" rules={[{ required: true }]}><Select options={UNITES} /></Form.Item>
            <Form.Item name="actif" label="Trajet actif" valuePropName="checked"><Switch /></Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default CentresTrajetsPage;
