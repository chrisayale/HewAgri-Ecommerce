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
import { Alert, Form, Input, InputNumber, Modal, Popconfirm, Select, Switch, Table, Tag, Tooltip } from "antd";
import { ArrowRight, MapPin, Pencil, Plus, Route, Trash2, Truck, Warehouse } from "lucide-react";
import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";

const QUERY_KEY = "reseau-centres-admin";
const TYPES: Record<TypeCentre, { libelle: string; couleur: string }> = {
  collecte: { libelle: "Collecte", couleur: "green" },
  recuperation: { libelle: "Récupération", couleur: "blue" },
  dechargement: { libelle: "Déchargement", couleur: "orange" },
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

  return (
    <div className="space-y-8">
      {/* ---------------------------- Centres ---------------------------- */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold"><MapPin className="h-4 w-4 text-green-700" /> Centres de collecte, de récupération et de déchargement</h3>
            <p className="text-xs text-gray-500">
              Chaque centre a un nom, une ville ou cité et son adresse exacte. Les coopératives <strong>choisissent</strong> leur centre dans le POS (elles ne l&apos;écrivent plus).
            </p>
          </div>
          <button onClick={() => ouvrirCentre("nouveau")} className="inline-flex items-center gap-1.5 rounded-md bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-800">
            <Plus className="h-4 w-4" /> Nouveau centre
          </button>
        </div>
        <Table
          loading={isLoading}
          dataSource={centres}
          rowKey="id"
          size="middle"
          pagination={false}
          scroll={{ x: 900 }}
          locale={{ emptyText: "Aucun centre. Créez d'abord les centres, puis les trajets." }}
          columns={[
            {
              title: "Centre",
              render: (_, c: Centre) => (
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 font-semibold">{c.nom} {!c.actif && <Tag>Inactif</Tag>}</div>
                  <Tag color={TYPES[c.type]?.couleur}>{TYPES[c.type]?.libelle ?? c.type}</Tag>
                </div>
              ),
            },
            { title: "Ville / cité", render: (_, c: Centre) => <div>{c.ville}<div className="text-xs text-gray-500">{c.province || ""}</div></div> },
            { title: "Adresse exacte", render: (_, c: Centre) => <div className="max-w-xs text-sm">{c.adresse}{c.telephone && <div className="text-xs text-gray-500">Tél. {c.telephone}</div>}</div> },
            {
              title: "Coopératives",
              render: (_, c: Centre) =>
                c.cooperatives.length ? (
                  <Tooltip title={c.cooperatives.join(", ")}><Tag color="green">{c.cooperatives.length} coopérative{c.cooperatives.length > 1 ? "s" : ""}</Tag></Tooltip>
                ) : <span className="text-xs text-gray-400">Aucune</span>,
            },
            {
              title: "",
              width: 90,
              render: (_, c: Centre) => (
                <div className="flex items-center gap-2">
                  <button onClick={() => ouvrirCentre(c)} className="rounded p-1 hover:bg-gray-100" aria-label="Modifier"><Pencil className="h-4 w-4" /></button>
                  <Popconfirm title={`Supprimer le centre ${c.nom} ?`} description="Un centre utilisé ne peut pas être supprimé : désactivez-le." onConfirm={() => supprimerCentre.mutate(c.id)} okText="Supprimer" cancelText="Annuler">
                    <button className="rounded p-1 text-red-600 hover:bg-red-50" aria-label="Supprimer"><Trash2 className="h-4 w-4" /></button>
                  </Popconfirm>
                </div>
              ),
            },
          ]}
        />
      </section>

      {/* ---------------------------- Trajets ---------------------------- */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold"><Route className="h-4 w-4 text-green-700" /> Trajets vers les entrepôts</h3>
            <p className="text-xs text-gray-500">
              Du centre de départ vers la ville de livraison (entrepôt), avec le délai prévu. Les transporteurs <strong>choisissent</strong> ces trajets et fixent seulement leur prix (au kg ou au sac).
            </p>
          </div>
          <button
            onClick={() => ouvrirTrajet("nouveau")}
            disabled={!centres.length}
            className="inline-flex items-center gap-1.5 rounded-md bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" /> Nouveau trajet
          </button>
        </div>
        {!centres.length && <Alert type="info" showIcon message="Créez d'abord au moins un centre pour pouvoir définir des trajets." />}
        <Table
          loading={isLoading}
          dataSource={trajets}
          rowKey="id"
          size="middle"
          pagination={false}
          scroll={{ x: 900 }}
          locale={{ emptyText: "Aucun trajet : tant qu'il n'y en a pas, le tarif KivuGreen de la ville s'applique." }}
          columns={[
            {
              title: "Trajet",
              render: (_, t: TrajetReseau) => (
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                    {t.depart} <ArrowRight className="h-4 w-4 text-gray-400" /> {t.arrivee} {!t.actif && <Tag>Inactif</Tag>}
                  </div>
                  <div className="text-xs text-gray-500">Départ : {t.adresse_depart}</div>
                </div>
              ),
            },
            {
              title: "Déchargement",
              render: (_, t: TrajetReseau) => (
                <div className="text-sm"><span className="inline-flex items-center gap-1"><Warehouse className="h-3.5 w-3.5 text-green-700" />{t.lieu_arrivee}</span>{t.adresse_arrivee && <div className="text-xs text-gray-500">{t.adresse_arrivee}</div>}</div>
              ),
            },
            { title: "Délai", render: (_, t: TrajetReseau) => t.delai_libelle },
            {
              title: "Prix des transporteurs",
              render: (_, t: TrajetReseau) =>
                t.offres.length ? (
                  <div className="space-y-0.5">
                    {t.offres.map((o, i) => (
                      <div key={i} className="flex items-center gap-1.5 text-xs">
                        <Truck className="h-3.5 w-3.5 text-gray-400" />
                        <span>{o.transporteur}</span>
                        <strong>{new Intl.NumberFormat("fr-FR").format(o.prix)} {o.devise}/{o.unite}</strong>
                        {o.statut !== "active" && <Tag className="!text-[10px]">en attente</Tag>}
                        {o.actif === false && <Tag color="orange" className="!text-[10px]">en pause</Tag>}
                      </div>
                    ))}
                  </div>
                ) : <span className="text-xs text-amber-600">Aucun transporteur : tarif KivuGreen</span>,
            },
            {
              title: "",
              width: 90,
              render: (_, t: TrajetReseau) => (
                <div className="flex items-center gap-2">
                  <button onClick={() => ouvrirTrajet(t)} className="rounded p-1 hover:bg-gray-100" aria-label="Modifier"><Pencil className="h-4 w-4" /></button>
                  <Popconfirm title="Supprimer ce trajet ?" description="Les prix des transporteurs sur ce trajet ne seront plus proposés." onConfirm={() => supprimerTrajet.mutate(t.id)} okText="Supprimer" cancelText="Annuler">
                    <button className="rounded p-1 text-red-600 hover:bg-red-50" aria-label="Supprimer"><Trash2 className="h-4 w-4" /></button>
                  </Popconfirm>
                </div>
              ),
            },
          ]}
        />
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
