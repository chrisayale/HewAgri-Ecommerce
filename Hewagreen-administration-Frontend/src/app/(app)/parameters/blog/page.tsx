"use client";
import { urlImage } from "@/lib/utils";
import useAuth from "@/controller/hooks/useAuth";
import {
  _articlesAdmin,
  _enregistrerArticle,
  _supprimerArticle,
  ArticleBlog,
} from "@/controller/tanstack/blog/blog.service";
import { baseURL } from "@/controller/api/config/baseUrl";
import { useToast } from "@/components/ui/use-toast";
import { Checkbox, Form, Input, Modal, Popconfirm, Segmented, Select, Table, Tag } from "antd";
import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";

const QUERY_KEY = "blog-admin";
const SITE = "https://kivugreen.cd";
const dateFr = (d?: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "");

const AIDE_MISE_EN_FORME = [
  ["## Titre de partie", "intertitre"],
  ["**texte**", "gras"],
  ["*texte*", "italique"],
  ["- élément", "liste à puces"],
  ["1. élément", "liste numérotée"],
  ["> phrase", "citation"],
  ["[texte](https://…)", "lien"],
];

/**
 * Blog de l'e-commerce (kivugreen.cd/blog) : conseils agricoles, actualités
 * HewAgri et guides. Un article en brouillon n'est visible qu'ici ; publié,
 * il apparaît sur le site avec sa date de première publication.
 */
const BlogPage = () => {
  const { token } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [form] = Form.useForm();
  const [edition, setEdition] = useState<ArticleBlog | "nouveau" | null>(null);
  const [fichier, setFichier] = useState<File | null>(null);
  const [retirerImage, setRetirerImage] = useState(false);
  const [filtre, setFiltre] = useState<string>("tous");

  const { data, isLoading } = useQuery([QUERY_KEY], () => _articlesAdmin(token!), { enabled: Boolean(token) });
  const categories = data?.categories ?? {};
  const rows = (data?.rows ?? []).filter((a) => filtre === "tous" || a.statut === filtre);
  const nb = (s: string) => (data?.rows ?? []).filter((a) => a.statut === s).length;

  const enregistrer = useMutation((v: { fd: FormData; id?: number }) => _enregistrerArticle(v.fd, token!, v.id), {
    onSuccess: () => { toast({ description: "Article enregistré." }); qc.invalidateQueries(QUERY_KEY); setEdition(null); },
    onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
  });
  const supprimer = useMutation((id: number) => _supprimerArticle(id, token!), {
    onSuccess: () => { toast({ description: "Article supprimé." }); qc.invalidateQueries(QUERY_KEY); },
    onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
  });

  const ouvrir = (a: ArticleBlog | "nouveau") => {
    setEdition(a);
    setFichier(null);
    setRetirerImage(false);
    form.resetFields();
    form.setFieldsValue(a === "nouveau" ? { categorie: "conseils", statut: "brouillon" } : { ...a });
  };

  const valider = async (statut: "brouillon" | "publie") => {
    const v = await form.validateFields();
    const fd = new FormData();
    Object.entries({ ...v, statut }).forEach(([k, val]) => fd.append(k, val === null || val === undefined ? "" : String(val)));
    if (fichier) fd.append("image", fichier);
    if (retirerImage && !fichier) fd.append("retirer_image", "true");
    enregistrer.mutate({ fd, id: edition && edition !== "nouveau" ? edition.id : undefined });
  };

  const enCours = edition && edition !== "nouveau" ? edition : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">Blog de l&apos;e-commerce</h3>
          <p className="text-xs text-gray-500">
            Conseils agricoles, actualités HewAgri et guides publiés sur <a href={`${SITE}/blog`} target="_blank" rel="noreferrer" className="text-green-700 underline">kivugreen.cd/blog</a>. Un brouillon n&apos;est visible qu&apos;ici.
          </p>
        </div>
        <button onClick={() => ouvrir("nouveau")} className="inline-flex items-center gap-1.5 rounded-md bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-800">
          <Plus className="h-4 w-4" /> Nouvel article
        </button>
      </div>

      <Segmented
        value={filtre}
        onChange={(v) => setFiltre(String(v))}
        options={[
          { value: "tous", label: `Tous (${data?.rows?.length ?? 0})` },
          { value: "publie", label: `Publiés (${nb("publie")})` },
          { value: "brouillon", label: `Brouillons (${nb("brouillon")})` },
        ]}
      />

      <Table
        loading={isLoading}
        dataSource={rows}
        rowKey="id"
        size="middle"
        pagination={{ pageSize: 15, hideOnSinglePage: true }}
        scroll={{ x: 900 }}
        locale={{ emptyText: "Aucun article pour l'instant : cliquez sur « Nouvel article »." }}
        columns={[
          {
            title: "Article",
            render: (_, a: ArticleBlog) => (
              <div className="flex items-center gap-3">
                {a.image ? (
                  <img src={`${urlImage(a.image, baseURL)}`} alt="" className="h-12 w-16 shrink-0 rounded object-cover" />
                ) : (
                  <div className="h-12 w-16 shrink-0 rounded bg-green-50" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold">{a.titre}</div>
                  <div className="line-clamp-1 max-w-md text-xs text-gray-500">{a.resume}</div>
                </div>
              </div>
            ),
          },
          { title: "Catégorie", width: 170, render: (_, a: ArticleBlog) => <Tag color="green">{a.categorie_libelle ?? categories[a.categorie]}</Tag> },
          {
            title: "Statut",
            width: 170,
            render: (_, a: ArticleBlog) =>
              a.statut === "publie" ? (
                <div><Tag color="success">Publié</Tag><div className="text-xs text-gray-500">{dateFr(a.publie_le)}</div></div>
              ) : <Tag>Brouillon</Tag>,
          },
          { title: "Lecture", width: 90, render: (_, a: ArticleBlog) => (a.temps_lecture ? `${a.temps_lecture} min` : "") },
          {
            title: "",
            width: 120,
            render: (_, a: ArticleBlog) => (
              <div className="flex items-center gap-2">
                {a.statut === "publie" && (
                  <a href={`${SITE}/blog/${a.slug}`} target="_blank" rel="noreferrer" className="rounded p-1 hover:bg-gray-100" aria-label="Voir sur le site"><ExternalLink className="h-4 w-4" /></a>
                )}
                <button onClick={() => ouvrir(a)} className="rounded p-1 hover:bg-gray-100" aria-label="Modifier"><Pencil className="h-4 w-4" /></button>
                <Popconfirm title={`Supprimer « ${a.titre} » ?`} description="L'article disparaît du site." onConfirm={() => supprimer.mutate(a.id)} okText="Supprimer" cancelText="Annuler">
                  <button className="rounded p-1 text-red-600 hover:bg-red-50" aria-label="Supprimer"><Trash2 className="h-4 w-4" /></button>
                </Popconfirm>
              </div>
            ),
          },
        ]}
      />

      <Modal
        open={edition !== null}
        title={edition === "nouveau" ? "Nouvel article" : `Modifier — ${enCours?.titre ?? ""}`}
        onCancel={() => setEdition(null)}
        width={860}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <button onClick={() => setEdition(null)} className="rounded-md border px-3 py-2 text-sm">Annuler</button>
            <button disabled={enregistrer.isLoading} onClick={() => valider("brouillon")} className="rounded-md border border-green-700 px-3 py-2 text-sm font-medium text-green-800 disabled:opacity-50">
              {enCours?.statut === "publie" ? "Retirer du site (brouillon)" : "Enregistrer le brouillon"}
            </button>
            <button disabled={enregistrer.isLoading} onClick={() => valider("publie")} className="rounded-md bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-800 disabled:opacity-50">
              {enCours?.statut === "publie" ? "Enregistrer (reste publié)" : "Publier sur le site"}
            </button>
          </div>
        }
      >
        <Form form={form} layout="vertical" requiredMark="optional">
          <Form.Item name="titre" label="Titre" rules={[{ required: true, message: "Obligatoire" }, { max: 200 }]}>
            <Input placeholder="Bien conserver la pomme de terre après la récolte" />
          </Form.Item>
          <div className="grid grid-cols-2 gap-x-4">
            <Form.Item name="categorie" label="Catégorie" rules={[{ required: true }]}>
              <Select options={Object.entries(categories).map(([value, label]) => ({ value, label }))} />
            </Form.Item>
            <Form.Item name="auteur" label="Auteur" tooltip="Affiché sous le titre. Laissez vide pour « Équipe HewAgri ».">
              <Input placeholder="Équipe HewAgri" maxLength={120} />
            </Form.Item>
          </div>
          <Form.Item name="resume" label="Résumé" tooltip="Affiché dans la liste des articles. Laissez vide pour reprendre le début du texte.">
            <Input.TextArea rows={2} maxLength={400} showCount placeholder="Deux phrases qui donnent envie de lire l'article." />
          </Form.Item>
          <Form.Item
            name="contenu"
            label="Texte de l'article"
            rules={[{ required: true, message: "Obligatoire" }]}
            extra={
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-500">
                <span>Mise en forme :</span>
                {AIDE_MISE_EN_FORME.map(([code, effet]) => (
                  <span key={code}><code className="rounded bg-gray-100 px-1">{code}</code> {effet}</span>
                ))}
                <span>· une ligne vide sépare les paragraphes</span>
              </div>
            }
          >
            <Input.TextArea rows={14} maxLength={60000} className="font-mono text-[13px]" />
          </Form.Item>
          <Form.Item label="Image de couverture" tooltip="JPG, PNG ou WEBP, 5 Mo maximum. Format paysage conseillé.">
            <div className="flex flex-wrap items-center gap-4">
              {enCours?.image && !retirerImage && !fichier && (
                <img src={`${urlImage(enCours.image, baseURL)}`} alt="" className="h-16 w-24 rounded object-cover" />
              )}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFichier(e.target.files?.[0] ?? null)} className="text-xs" />
              {enCours?.image && !fichier && (
                <Checkbox checked={retirerImage} onChange={(e) => setRetirerImage(e.target.checked)}>Retirer l&apos;image</Checkbox>
              )}
            </div>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default BlogPage;
