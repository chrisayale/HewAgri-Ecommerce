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
import { ColorPicker, Form, Input, InputNumber, Modal, Popconfirm, Select, Switch, Table, Tag, Tooltip } from "antd";
import { Pencil, Plus, Trash2 } from "lucide-react";
import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";

const QUERY_KEY = "emballages-admin";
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

  const { data, isLoading } = useQuery([QUERY_KEY], () => _emballagesAdmin(token!), { enabled: Boolean(token) });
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">Emballages de vente en gros</h3>
          <p className="text-xs text-gray-500">
            Sacs à bande, caisses, bidons… avec dimensions et capacité. Un produit vendu par emballage est tarifé, transporté et commandé <strong>par emballage</strong>. La contenance en kg dépend du produit (un sac bande rouge = 170 kg de pommes de terre ou 200 kg de haricots) et se règle dans la fiche produit.
          </p>
        </div>
        <button onClick={() => ouvrir("nouveau")} className="inline-flex items-center gap-1.5 rounded-md bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-800">
          <Plus className="h-4 w-4" /> Nouvel emballage
        </button>
      </div>

      <Table
        loading={isLoading}
        dataSource={data?.rows ?? []}
        rowKey="id"
        size="middle"
        pagination={false}
        scroll={{ x: 900 }}
        columns={[
          {
            title: "Emballage",
            render: (_, e: Emballage) => (
              <div className="flex items-center gap-3">
                <SacBande couleur={e.couleur} type={e.type} className="h-10 w-10" />
                <div>
                  <div className="font-semibold">{e.nom} {!e.actif && <Tag>Inactif</Tag>}</div>
                  <div className="text-xs text-gray-500">{e.type_libelle}{e.repere ? ` · ${e.repere}` : ""}{e.materiau ? ` · ${e.materiau}` : ""}</div>
                </div>
              </div>
            ),
          },
          { title: "Dimensions", render: (_, e: Emballage) => e.dimensions || <span className="text-gray-300">—</span> },
          { title: "Capacité de référence", align: "right", render: (_, e: Emballage) => kg(e.capacite_kg) },
          {
            title: "Contenance par produit",
            render: (_, e: Emballage) =>
              e.produits?.length ? (
                <div className="flex flex-wrap gap-1">
                  {e.produits.map((p) => <Tag key={p.id} color="green">{p.produit} : <strong>{kg(p.kg)}</strong></Tag>)}
                </div>
              ) : <span className="text-xs text-gray-300">Aucun produit</span>,
          },
          {
            title: "Photo",
            render: (_, e: Emballage) => (e.image ? <img src={`${urlImage(e.image, baseURL)}`} alt={e.nom} className="h-10 w-10 rounded object-cover" /> : <span className="text-gray-300">—</span>),
          },
          {
            title: "",
            width: 90,
            render: (_, e: Emballage) => (
              <div className="flex items-center gap-2">
                <button onClick={() => ouvrir(e)} className="rounded p-1 hover:bg-gray-100" aria-label="Modifier"><Pencil className="h-4 w-4" /></button>
                {e.nb_produits ? (
                  <Tooltip title="Utilisé par des produits : désactivez-le plutôt.">
                    <span className="rounded p-1 text-gray-300"><Trash2 className="h-4 w-4" /></span>
                  </Tooltip>
                ) : (
                  <Popconfirm title={`Supprimer « ${e.nom} » ?`} onConfirm={() => supprimer.mutate(e.id)} okText="Supprimer" cancelText="Annuler">
                    <button className="rounded p-1 text-red-600 hover:bg-red-50" aria-label="Supprimer"><Trash2 className="h-4 w-4" /></button>
                  </Popconfirm>
                )}
              </div>
            ),
          },
        ]}
      />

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
          <div className="grid grid-cols-3 gap-x-4">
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
            <div className="grid grid-cols-4 gap-x-3">
              <Form.Item name="longueur_cm" label="Longueur"><InputNumber min={0} style={{ width: "100%" }} addonAfter="cm" /></Form.Item>
              <Form.Item name="largeur_cm" label="Largeur"><InputNumber min={0} style={{ width: "100%" }} addonAfter="cm" /></Form.Item>
              <Form.Item name="hauteur_cm" label="Hauteur" tooltip="Pour les caisses / cartons"><InputNumber min={0} style={{ width: "100%" }} addonAfter="cm" /></Form.Item>
              <Form.Item name="capacite_kg" label="Capacité de référence" tooltip="Valeur proposée par défaut. La contenance réelle se règle dans chaque produit (ex. 170 kg de pommes de terre, 200 kg de haricots)." rules={[{ required: true, message: "Obligatoire" }]}><InputNumber min={0.01} style={{ width: "100%" }} addonAfter="kg" /></Form.Item>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-x-4">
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
