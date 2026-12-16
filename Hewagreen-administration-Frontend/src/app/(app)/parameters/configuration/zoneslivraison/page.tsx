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
import { Alert, Form, Input, InputNumber, Modal, Popconfirm, Segmented, Switch, Table, Tag, Tooltip } from "antd";
import { Pencil, Plus, Trash2, Warehouse, MapPin, Calculator } from "lucide-react";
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

  const ouvrir = (z: ZoneLivraison | "nouvelle") => {
    setEdition(z);
    form.resetFields();
    form.setFieldsValue(
      z === "nouvelle"
        ? { est_entrepot: false, actif: true, prix_kg: 0, delai_min_jours: 1, delai_max_jours: 3, ordre: 0 }
        : { ...z, tarifs: Object.fromEntries(Object.entries(z.tarifs_emballage ?? {}).map(([k, v]) => [k, v])) }
    );
  };

  const valider = async () => {
    const { tarifs, ...v } = await form.validateFields();
    const tarifs_emballage = Object.fromEntries(Object.entries(tarifs ?? {}).filter(([, p]) => p !== null && p !== undefined && p !== ""));
    enregistrer.mutate({ zone: { ...v, tarifs_emballage } as any, id: edition && edition !== "nouvelle" ? edition.id : undefined });
  };

  const rows = data?.rows ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">Zones de livraison & tarifs transport</h3>
          <p className="text-xs text-gray-500">
            Transport facturé = <strong>acheminement payé par sac</strong> (prix de la ville pour chaque type d&apos;emballage ; au kg pour les produits sans emballage ou sans tarif) + <strong>forfait de la modalité</strong> + <strong>supplément du service</strong> (onglet Type Livraison).
          </p>
        </div>
        <button onClick={() => ouvrir("nouvelle")} className="inline-flex items-center gap-1.5 rounded-md bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-800">
          <Plus className="h-4 w-4" /> Nouvelle zone
        </button>
      </div>

      {(data?.villes_sans_zone?.length ?? 0) > 0 && (
        <Alert
          type="info"
          showIcon
          message={`Villes citées dans les services de livraison mais sans zone configurée : ${data!.villes_sans_zone.join(", ")}`}
          description="Les clients ne peuvent pas encore choisir ces villes au panier."
        />
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-gray-50 px-4 py-3 text-sm">
        <Calculator className="h-4 w-4 text-green-700" />
        <span className="font-medium">Simulateur :</span>
        <select value={String(simEmballage)} onChange={(e) => setSimEmballage(e.target.value === "kg" ? "kg" : Number(e.target.value))} className="rounded border px-2 py-1 text-sm">
          <option value="kg">Au poids (sans emballage)</option>
          {emballages.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
        </select>
        {embSim ? (
          <InputNumber min={0} value={simSacs} onChange={(v) => setSimSacs(Number(v) || 0)} addonAfter="sacs" style={{ width: 140 }} />
        ) : (
          <InputNumber min={0} value={simPoids} onChange={(v) => setSimPoids(Number(v) || 0)} addonAfter="kg" style={{ width: 140 }} />
        )}
        <Segmented value={simModalite} onChange={(v) => setSimModalite(v as Modalite)} options={(Object.keys(LIBELLES) as Modalite[]).map((m) => ({ value: m, label: LIBELLES[m] }))} />
        <span className="text-xs text-gray-500">(hors supplément de service)</span>
      </div>

      <Table
        loading={isLoading}
        dataSource={rows}
        rowKey="id"
        size="middle"
        pagination={false}
        scroll={{ x: 1100 }}
        columns={[
          {
            title: "Ville",
            render: (_, z) => (
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 font-semibold">
                  {z.est_entrepot ? <Warehouse className="h-4 w-4 text-green-700" /> : <MapPin className="h-4 w-4 text-gray-400" />}
                  {z.ville}
                  {!z.actif && <Tag>Inactive</Tag>}
                </div>
                <div className="text-xs text-gray-500">{z.province || "—"}{z.est_entrepot && z.nom_entrepot ? ` · ${z.nom_entrepot}` : ""}</div>
              </div>
            ),
          },
          {
            title: "Acheminement par sac",
            render: (_, z) => {
              const t = z.tarifs_emballage ?? {};
              return emballages.length ? (
                <div className="space-y-0.5">
                  {emballages.map((e) => (
                    <div key={e.id} className="flex items-center gap-1.5 text-xs">
                      <SacBande couleur={e.couleur} type={e.type} className="h-4 w-4" />
                      <span className="text-gray-500">{e.repere || e.nom}</span>
                      {t[String(e.id)] ? (
                        <Tooltip title={e.produits?.length ? e.produits.map((p) => `${p.produit} (${p.kg} kg/sac) : ≈ ${(t[String(e.id)] / (p.kg || 1)).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} CDF/kg`).join(" · ") : "Aucun produit rattaché"}>
                          <strong className="cursor-help underline decoration-dotted">{cdf(t[String(e.id)])}</strong>
                        </Tooltip>
                      ) : <span className="text-amber-600">au kg</span>}
                    </div>
                  ))}
                </div>
              ) : <span className="text-gray-300">—</span>;
            },
          },
          { title: "Au poids", align: "right", render: (_, z) => `${cdf(z.prix_kg)}/kg` },
          ...(Object.keys(LIBELLES) as Modalite[]).map((m) => ({
            title: LIBELLES[m],
            align: "right" as const,
            render: (_: any, z: ZoneLivraison) => (forfait(z, m) === null ? <span className="text-gray-300">Non proposé</span> : forfait(z, m) === 0 ? <Tag color="green">Gratuit</Tag> : cdf(forfait(z, m))),
          })),
          { title: "Délai", render: (_, z) => `${z.delai_min_jours}–${z.delai_max_jours} j` },
          {
            title: "Services",
            render: (_, z) => (z.services.length ? <div className="flex flex-wrap gap-1">{z.services.map((s) => <Tag key={s}>{String(s).trim()}</Tag>)}</div> : <Tag color="red">Aucun</Tag>),
          },
          {
            title: embSim ? `Simulation ${simSacs} × ${embSim.repere || embSim.nom}` : `Simulation ${simPoids} kg`,
            align: "right",
            render: (_, z) => {
              const f = forfait(z, simModalite);
              if (f === null || (simModalite === "entrepot" && !z.est_entrepot)) return <span className="text-gray-300">—</span>;
              const parSac = embSim ? Number(z.tarifs_emballage?.[String(embSim.id)]) || 0 : 0;
              const acheminement = embSim ? (parSac > 0 ? simSacs * parSac : simSacs * embSim.capacite_kg * (Number(z.prix_kg) || 0)) : simPoids * (Number(z.prix_kg) || 0);
              return (
                <div>
                  <strong>{cdf(Math.round(acheminement + f))}</strong>
                  {embSim && !parSac && <div className="text-[10px] text-amber-600">sans tarif par sac : au kg</div>}
                </div>
              );
            },
          },
          {
            title: "",
            width: 96,
            render: (_, z) => (
              <div className="flex items-center gap-2">
                {z.alertes.length > 0 && (
                  <Tooltip title={z.alertes.join(" ")}><span className="cursor-help text-amber-500">⚠</span></Tooltip>
                )}
                <button onClick={() => ouvrir(z)} className="rounded p-1 hover:bg-gray-100" aria-label="Modifier"><Pencil className="h-4 w-4" /></button>
                <Popconfirm title={`Supprimer la zone ${z.ville} ?`} description="Les commandes passées gardent leur tarif." onConfirm={() => supprimer.mutate(z.id)} okText="Supprimer" cancelText="Annuler">
                  <button className="rounded p-1 text-red-600 hover:bg-red-50" aria-label="Supprimer"><Trash2 className="h-4 w-4" /></button>
                </Popconfirm>
              </div>
            ),
          },
        ]}
      />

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
