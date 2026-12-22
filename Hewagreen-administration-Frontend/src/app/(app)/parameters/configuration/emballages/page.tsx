"use client";
import { urlImage } from "@/lib/utils";
import useAuth from "@/controller/hooks/useAuth";
import {
  _emballagesAdmin,
  _enregistrerEmballage,
  _supprimerEmballage,
  Emballage,
} from "@/controller/tanstack/emballages/emballages.service";
import { baseURL } from "@/controller/api/config/baseUrl";
import SacBande from "@/components/emballage/SacBande";
import { useToast } from "@/components/ui/use-toast";
import { ColorPicker, Form, Input, InputNumber, Modal, Popconfirm, Select, Spin, Switch, Tooltip } from "antd";
import { Box, Boxes, MapPin, Package, Pencil, Plus, Ruler, Scale, Search, Trash2, Truck } from "lucide-react";
import { _zonesLivraison } from "@/controller/tanstack/zonesLivraison/zonesLivraison.service";
import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";

const QUERY_KEY = "emballages-admin";
const fmt = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n);
const cdf = (n: number) => `${new Intl.NumberFormat("fr-FR").format(Math.round(n))} CDF`;
const kg = (n: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n)} kg`;

const COULEURS_REPERE = ["#d62828", "#1d4ed8", "#eab308", "#16a34a", "#f97316", "#7c3aed", "#111827", "#ffffff"];

/**
 * Catalogue des emballages de vente en gros (sac bande rouge, bande bleue,
 * bande jaune, caisse…) : dimensions et capacité. Chaque produit choisit son
 * emballage dans sa fiche (Produits › Conditionnement de vente) ; l'e-commerce
 * affiche alors prix et quantités par emballage avec l'équivalence en kg.
 */
const EmballagesPage = () => {
  const { token } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [form] = Form.useForm();
  const [edition, setEdition] = useState<Emballage | "nouveau" | null>(null);
  const [fichier, setFichier] = useState<File | null>(null);
  const couleur = Form.useWatch("couleur", form);
  const type = Form.useWatch("type", form);
  const repere = Form.useWatch("repere", form);
  const capacite = Form.useWatch("capacite_kg", form);

  const [filtre, setFiltre] = useState<"tous" | "actifs" | "inactifs">("tous");
  const [recherche, setRecherche] = useState("");
  const { data, isLoading } = useQuery([QUERY_KEY], () => _emballagesAdmin(token!), { enabled: Boolean(token) });
  const { data: dataZones } = useQuery("zones-livraison-admin", () => _zonesLivraison(token!), { enabled: Boolean(token) });
  const types = data?.types ?? { sac: "Sac" };

  const invalider = () => { qc.invalidateQueries(QUERY_KEY); qc.invalidateQueries("emballages-actifs"); };

  const enregistrer = useMutation((v: { fd: FormData; id?: number }) => _enregistrerEmballage(v.fd, token!, v.id), {
    onSuccess: () => { toast({ description: "Emballage enregistré." }); invalider(); setEdition(null); },
    onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
  });
  const supprimer = useMutation((id: number) => _supprimerEmballage(id, token!), {
    onSuccess: () => { toast({ description: "Emballage supprimé." }); invalider(); },
    onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
  });

  const ouvrir = (e: Emballage | "nouveau") => {
    setEdition(e);
    setFichier(null);
    form.resetFields();
    form.setFieldsValue(e === "nouveau" ? { type: "sac", actif: true, ordre: 0, couleur: "#d62828" } : { ...e });
  };

  const valider = async () => {
    const v = await form.validateFields();
    const fd = new FormData();
    const c = typeof v.couleur === "string" ? v.couleur : v.couleur?.toHexString?.();
    Object.entries({ ...v, couleur: c }).forEach(([k, val]) => fd.append(k, val === null || val === undefined ? "" : String(val)));
    if (fichier) fd.append("image", fichier);
    enregistrer.mutate({ fd, id: edition && edition !== "nouveau" ? edition.id : undefined });
  };

  const couleurApercu = typeof couleur === "string" ? couleur : couleur?.toHexString?.();
  const nomSuggere = repere ? `${types[type] ?? "Sac"} ${String(repere).toLowerCase()}` : "";

  const rows: Emballage[] = data?.rows ?? [];
  const zones = dataZones?.rows ?? [];
  const actifs = rows.filter((e) => e.actif);
  const produitsLies = rows.reduce((n, e) => n + (e.produits?.length ?? e.nb_produits ?? 0), 0);
  const sansProduit = actifs.filter((e) => !(e.produits?.length ?? e.nb_produits));
  const tarifsManquants = actifs.reduce((n, e) => n + zones.filter((z) => z.actif && !Number(z.tarifs_emballage?.[String(e.id)])).length, 0);
  const q = recherche.trim().toLowerCase();
  const visibles = rows.filter((e) => (filtre === "tous" || (filtre === "actifs" ? e.actif : !e.actif)) && (!q || [e.nom, e.repere, e.materiau, e.type_libelle, ...(e.produits ?? []).map((p) => p.produit)].some((v) => String(v || "").toLowerCase().includes(q))));
  const volume = (e: Emballage) => (e.longueur_cm && e.largeur_cm && e.hauteur_cm ? (e.longueur_cm * e.largeur_cm * e.hauteur_cm) / 1000 : null);

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Emballages de vente en gros</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">
            Sacs à bande, caisses, bidons… Un produit vendu par emballage est tarifé, transporté et commandé <b>par emballage</b>. La contenance réelle en kg dépend du produit (un sac bande rouge = 170 kg de pommes de terre ou 200 kg de haricots) et se règle dans la fiche produit.
          </p>
        </div>
        <button onClick={() => ouvrir("nouveau")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
          <Plus className="h-4 w-4" /> Nouvel emballage
        </button>
      </div>

      {/* ---------------------------- Chiffres ---------------------------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Package, l: "Emballages actifs", v: `${actifs.length} / ${rows.length}`, aide: rows.length - actifs.length ? `${rows.length - actifs.length} désactivé(s)` : "tous proposés dans les fiches produit" },
          { Icone: Boxes, l: "Produits rattachés", v: String(produitsLies), aide: sansProduit.length ? `${sansProduit.length} emballage(s) sans produit` : "chaque emballage est utilisé", alerte: sansProduit.length > 0 },
          { Icone: Scale, l: "Capacités", v: actifs.length ? (Math.min(...actifs.map((e) => e.capacite_kg)) === Math.max(...actifs.map((e) => e.capacite_kg)) ? kg(actifs[0].capacite_kg) : `${fmt(Math.min(...actifs.map((e) => e.capacite_kg)))}–${kg(Math.max(...actifs.map((e) => e.capacite_kg)))}`) : "—", aide: "capacité de référence par emballage" },
          { Icone: Truck, l: "Tarifs transport manquants", v: String(tarifsManquants), aide: tarifsManquants ? "emballage × ville : facturé au kg" : "toutes les villes ont un prix par sac", alerte: tarifsManquants > 0 },
        ].map(({ Icone, l, v, aide, alerte }) => (
          <div key={l} className={`rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className={`h-3.5 w-3.5 ${alerte ? "text-amber-600" : "text-emerald-700"}`} />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]">{v}</p>
            <p className="truncate text-[11.5px] text-slate-500" title={aide}>{aide}</p>
          </div>
        ))}
      </div>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-[15px] font-bold text-slate-900"><Package className="h-4 w-4 text-emerald-700" />Catalogue</h3>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="flex flex-wrap gap-1.5" role="tablist">
              {([["tous", "Tous", rows.length], ["actifs", "Actifs", actifs.length], ["inactifs", "Désactivés", rows.length - actifs.length]] as const).map(([k, l, n]) => (
                <button key={k} role="tab" aria-selected={filtre === k} onClick={() => setFiltre(k)}
                  className={`rounded-full px-3 py-1 text-[12.5px] font-medium ring-1 transition ${filtre === k ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
                  {l} <span className={filtre === k ? "text-emerald-100" : "text-slate-400"}>{n}</span>
                </button>
              ))}
            </div>
            <Input allowClear prefix={<Search className="h-3.5 w-3.5 text-slate-400" />} placeholder="Emballage, repère, produit…" value={recherche} onChange={(e) => setRecherche(e.target.value)} className="sm:!w-56" aria-label="Rechercher un emballage" />
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16"><Spin /></div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-14 text-center">
            <Package className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-[14px] font-semibold text-slate-700">Aucun emballage</p>
            <p className="text-[12.5px] text-slate-500">Créez le sac bande rouge, bande bleue… pour vendre au sac.</p>
          </div>
        ) : visibles.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-[13px] text-slate-400">Aucun emballage ne correspond.</div>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {visibles.map((e) => {
              const vol = volume(e);
              const prods = e.produits ?? [];
              const maxKg = Math.max(e.capacite_kg, ...prods.map((p) => p.kg));
              return (
                <article key={e.id} className={`min-w-0 rounded-2xl border bg-white p-4 ${e.actif ? "border-slate-200/80" : "border-dashed border-slate-300 opacity-80"}`}>
                  {/* En-tête */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-amber-50/70 ring-1 ring-amber-100">
                        <SacBande couleur={e.couleur} type={e.type} className="h-12 w-12" />
                        {e.image && (
                          <Tooltip title="Photo de l'emballage">
                            <img src={`${urlImage(e.image, baseURL)}`} alt={e.nom} className="absolute -bottom-1.5 -right-1.5 h-8 w-8 rounded-lg object-cover ring-2 ring-white" />
                          </Tooltip>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-1.5 text-[16px] font-bold text-slate-900">
                          {e.nom}
                          {!e.actif && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-500">Désactivé</span>}
                        </p>
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-slate-500">
                          <span>{e.type_libelle || types[e.type] || e.type}</span>
                          {e.repere && <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full ring-1 ring-slate-300" style={{ background: e.couleur || "#64748b" }} />{e.repere}</span>}
                          {e.materiau && <span>· {e.materiau}</span>}
                        </p>
                        {e.description && <p className="mt-0.5 line-clamp-2 text-[12px] text-slate-500">{e.description}</p>}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center">
                      <button onClick={() => ouvrir(e)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label={`Modifier ${e.nom}`}><Pencil className="h-4 w-4" /></button>
                      {e.nb_produits ? (
                        <Tooltip title="Utilisé par des produits : désactivez-le plutôt.">
                          <span className="rounded-lg p-1.5 text-slate-300"><Trash2 className="h-4 w-4" /></span>
                        </Tooltip>
                      ) : (
                        <Popconfirm title={`Supprimer « ${e.nom} » ?`} onConfirm={() => supprimer.mutateAsync(e.id).catch(() => undefined)} okText="Supprimer" cancelText="Annuler">
                          <button className="rounded-lg p-1.5 text-red-600 hover:bg-red-50" aria-label={`Supprimer ${e.nom}`}><Trash2 className="h-4 w-4" /></button>
                        </Popconfirm>
                      )}
                    </div>
                  </div>

                  {/* Caractéristiques */}
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {[
                      { Icone: Scale, l: "Capacité", v: kg(e.capacite_kg) },
                      { Icone: Ruler, l: "Dimensions", v: e.dimensions || ([e.longueur_cm, e.largeur_cm, e.hauteur_cm].filter(Boolean).length ? [e.longueur_cm, e.largeur_cm, e.hauteur_cm].filter(Boolean).join(" × ") + " cm" : "—") },
                      { Icone: Box, l: "Volume", v: vol ? `${fmt(vol)} L` : "—" },
                    ].map(({ Icone, l, v }) => (
                      <div key={l} className="min-w-0 rounded-lg bg-slate-50/80 px-2.5 py-2 ring-1 ring-slate-200">
                        <p className="flex items-center gap-1 truncate text-[11px] text-slate-500"><Icone className="h-3 w-3 shrink-0" />{l}</p>
                        <p className={`truncate text-[13.5px] font-bold ${v === "—" ? "text-slate-300" : "text-slate-900"}`} title={v}>{v}</p>
                      </div>
                    ))}
                  </div>

                  {/* Contenance par produit */}
                  <p className="mb-1.5 mt-4 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    <span>Contenance par produit</span><span className="normal-case tracking-normal">{prods.length ? `${prods.length} produit(s)` : ""}</span>
                  </p>
                  {prods.length ? (
                    <ul className="space-y-1.5">
                      {prods.map((p) => (
                        <li key={p.id} className="grid grid-cols-[minmax(0,9rem),minmax(0,1fr),auto] items-center gap-2 text-[12.5px]">
                          <span className="truncate font-medium text-slate-700" title={p.produit}>{p.produit}</span>
                          <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${(p.kg / maxKg) * 100}%` }} /></div>
                          <span className="text-right font-bold text-slate-900">{kg(p.kg)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-lg bg-slate-50 px-3 py-2 text-[12px] text-slate-500">Aucun produit ne l&apos;utilise. Choisissez-le dans une fiche produit (Conditionnement de vente).</p>
                  )}

                  {/* Transport par ville */}
                  <p className="mb-1.5 mt-4 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Acheminement par ville</p>
                  {zones.length === 0 ? (
                    <p className="text-[12px] text-slate-400">Aucune zone de livraison.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {zones.map((z) => {
                        const prix = Number(z.tarifs_emballage?.[String(e.id)]) || 0;
                        const auKg = Math.round(e.capacite_kg * (Number(z.prix_kg) || 0));
                        return (
                          <Tooltip key={z.id} title={prix ? `≈ ${fmt(prix / (e.capacite_kg || 1))} CDF/kg pour ${kg(e.capacite_kg)}` : `Pas de prix par sac : facturé au kg (${kg(e.capacite_kg)} × ${fmt(Number(z.prix_kg) || 0)} CDF)`}>
                            <span className={`inline-flex cursor-help items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] ring-1 ${prix ? "bg-white text-slate-700 ring-slate-200" : "bg-amber-50 text-amber-800 ring-amber-200"} ${z.actif ? "" : "opacity-60"}`}>
                              <MapPin className={`h-3 w-3 ${prix ? "text-emerald-700" : "text-amber-600"}`} />{z.ville}
                              <b className="text-slate-900">{prix ? cdf(prix) : `au kg · ${cdf(auKg)}`}</b>
                            </span>
                          </Tooltip>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <Modal
        open={edition !== null}
        title={edition === "nouveau" ? "Nouvel emballage" : `Modifier — ${edition ? edition.nom : ""}`}
        onCancel={() => setEdition(null)}
        onOk={valider}
        okText="Enregistrer"
        cancelText="Annuler"
        confirmLoading={enregistrer.isLoading}
        width={660}
      >
        <div className="mb-4 flex items-center gap-4 rounded-lg bg-amber-50/60 p-3">
          <SacBande couleur={couleurApercu} type={type} className="h-16 w-16" />
          <div className="text-sm">
            <div className="font-semibold">{form.getFieldValue("nom") || nomSuggere || "Aperçu"}</div>
            <div className="text-gray-500">{capacite ? `Capacité ${kg(Number(capacite))}` : "Capacité à renseigner"}</div>
          </div>
        </div>
        <Form form={form} layout="vertical" requiredMark="optional">
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-3">
            <Form.Item name="type" label="Type" rules={[{ required: true }]}>
              <Select options={Object.entries(types).map(([value, label]) => ({ value, label }))} />
            </Form.Item>
            <Form.Item name="repere" label="Repère" tooltip="Ce qui distingue l'emballage au marché">
              <Input placeholder="Bande rouge" />
            </Form.Item>
            <Form.Item name="couleur" label="Couleur du repère" getValueFromEvent={(c) => c?.toHexString?.() ?? c}>
              <ColorPicker presets={[{ label: "Bandes", colors: COULEURS_REPERE }]} showText />
            </Form.Item>
          </div>
          <Form.Item name="nom" label="Nom affiché aux clients" tooltip="Laissez vide pour « Type + repère »">
            <Input placeholder={nomSuggere || "Sac bande rouge"} />
          </Form.Item>
          <div className="rounded-lg border bg-gray-50 p-3">
            <div className="mb-2 text-xs font-semibold uppercase text-gray-500">Dimensions et capacité</div>
            <div className="grid grid-cols-2 gap-x-3 sm:grid-cols-4">
              <Form.Item name="longueur_cm" label="Longueur"><InputNumber min={0} style={{ width: "100%" }} addonAfter="cm" /></Form.Item>
              <Form.Item name="largeur_cm" label="Largeur"><InputNumber min={0} style={{ width: "100%" }} addonAfter="cm" /></Form.Item>
              <Form.Item name="hauteur_cm" label="Hauteur" tooltip="Pour les caisses / cartons"><InputNumber min={0} style={{ width: "100%" }} addonAfter="cm" /></Form.Item>
              <Form.Item name="capacite_kg" label="Capacité de référence" tooltip="Valeur proposée par défaut. La contenance réelle se règle dans chaque produit (ex. 170 kg de pommes de terre, 200 kg de haricots)." rules={[{ required: true, message: "Obligatoire" }]}><InputNumber min={0.01} style={{ width: "100%" }} addonAfter="kg" /></Form.Item>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            <Form.Item name="materiau" label="Matériau"><Input placeholder="Polypropylène tissé, jute…" /></Form.Item>
            <Form.Item label="Photo de l'emballage" tooltip="Affichée sur la fiche produit si le produit n'a pas sa photo « dans son emballage »">
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFichier(e.target.files?.[0] ?? null)} className="text-xs" />
            </Form.Item>
          </div>
          <Form.Item name="description" label="Description"><Input.TextArea rows={2} maxLength={500} placeholder="Usage au marché, denrées habituelles…" /></Form.Item>
          <div className="flex items-center gap-6">
            <Form.Item name="actif" label="Proposé dans les fiches produit" valuePropName="checked"><Switch /></Form.Item>
            <Form.Item name="ordre" label="Ordre d'affichage"><InputNumber /></Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default EmballagesPage;
