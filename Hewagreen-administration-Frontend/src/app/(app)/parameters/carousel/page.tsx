"use client";
import { urlImage } from "@/lib/utils";
import { baseURL } from "@/controller/api/config/baseUrl";
import useAuth from "@/controller/hooks/useAuth";
import { _carousels, _enregistrerCarousel } from "@/controller/tanstack/carourels/getCarousel.service";
import useDeleteCarousel from "@/controller/tanstack/carourels/useDeleteCarousel";
import { useToast } from "@/components/ui/use-toast";
import { Form, Input, Modal, Popconfirm, Spin, Tooltip } from "antd";
import { CalendarDays, ChevronLeft, ChevronRight, ExternalLink, ImageIcon, Images, MonitorSmartphone, Pencil, Plus, Trash2, Upload } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "react-query";

const SITE = "https://kivugreen.cd";
const dateFr = (d?: string) => (d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—");
const DEFAUT = { title: "Un Fruit Offert avec Chaque Commande !", sub_title: "Régalez-vous avec un fruit juteux offert à chaque achat, pour une pause gourmande et saine." };
type Banniere = { id: number; title: string; sub_title?: string; description?: string; carousel?: string; createdAt?: string; updatedAt?: string };

/* Reproduit HeroCard.tsx du site (titre jaune, sous-titre clair, image assombrie). */
const Diapo = ({ titre, sousTitre, image, compact }: { titre: string; sousTitre?: string; image?: string | null; compact?: boolean }) => (
  <div className={`relative flex w-full items-center justify-center overflow-hidden rounded-xl bg-slate-800 ${compact ? "min-h-[140px]" : "min-h-[220px]"}`}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {image && <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover" />}
    <div className="absolute inset-0 bg-black/60" />
    <div className="relative z-10 space-y-2 p-5 text-center">
      <p className={`font-bold leading-tight text-yellow-200 ${compact ? "text-[18px]" : "text-[26px] lg:text-[32px]"}`}>{titre || "Titre de la bannière"}</p>
      {sousTitre && <p className={`text-white/90 ${compact ? "text-[12px]" : "text-[14px]"}`}>{sousTitre}</p>}
    </div>
  </div>
);

/**
 * Bannières (carrousel) en haut de la page d'accueil de kivugreen.cd -
 * voir Hero.tsx / HeroCard.tsx du site : titre et sous-titre sur l'image,
 * défilement toutes les 5 s. Sans bannière, le site affiche un message par
 * défaut.
 */
const Carousel = () => {
  const { token } = useAuth();
  const { toast } = useToast();
  const [form] = Form.useForm();
  const [edition, setEdition] = useState<Banniere | "nouveau" | null>(null);
  const [fichier, setFichier] = useState<File | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [retires, setRetires] = useState<number[]>([]);
  const [diapo, setDiapo] = useState(0);
  const { mutateAsync: supprimer } = useDeleteCarousel();

  const { data, isLoading, refetch } = useQuery(["carousels-admin"], () => _carousels(token!), { enabled: Boolean(token) });
  const rows: Banniere[] = useMemo(() => ((data?.data?.rows ?? []) as any[]).filter((r) => !retires.includes(r.id)), [data, retires]);
  const img = (b?: Banniere | null) => (b?.carousel ? urlImage(b.carousel, baseURL) : null);
  const derniere = rows.reduce<Banniere | null>((x, b) => (!x || String(b.updatedAt ?? b.createdAt) > String(x.updatedAt ?? x.createdAt) ? b : x), null);

  /* Défilement de l'aperçu comme sur le site. */
  useEffect(() => {
    if (rows.length < 2) return;
    const t = setInterval(() => setDiapo((i) => (i + 1) % rows.length), 5000);
    return () => clearInterval(t);
  }, [rows.length]);
  const courante = rows[diapo % Math.max(rows.length, 1)];

  const titre: string = Form.useWatch("title", form) ?? "";
  const sousTitre: string = Form.useWatch("sub_title", form) ?? "";
  const enCours = edition && edition !== "nouveau" ? edition : null;
  const apercuImage = useMemo(() => (fichier ? URL.createObjectURL(fichier) : img(enCours)), [fichier, enCours]); // eslint-disable-line react-hooks/exhaustive-deps

  const ouvrir = (b: Banniere | "nouveau") => {
    setEdition(b); setFichier(null); form.resetFields();
    if (b !== "nouveau") form.setFieldsValue({ title: b.title, sub_title: b.sub_title, description: b.description });
  };
  const enregistrer = async () => {
    const v = await form.validateFields();
    if (!enCours && !fichier) { toast({ variant: "destructive", description: "Choisissez une image pour la bannière." }); return; }
    const fd = new FormData();
    fd.append("title", v.title.trim());
    fd.append("sub_title", (v.sub_title ?? "").trim());
    fd.append("description", (v.description ?? "").trim() || v.title.trim());
    if (fichier) fd.append("carousel", fichier);
    setEnvoi(true);
    try {
      await _enregistrerCarousel(fd, token!, enCours?.id);
      toast({ description: enCours ? "Bannière modifiée." : "Bannière ajoutée : elle est en ligne sur la page d'accueil." });
      setEdition(null); refetch();
    } catch (e: any) {
      toast({ variant: "destructive", description: e?.message });
    } finally { setEnvoi(false); }
  };
  const retirer = async (b: Banniere) => {
    try { await supprimer({ useid: b.id, token: token! }); setRetires((r) => [...r, b.id]); refetch(); } catch (e) { console.error(e); }
  };

  if (isLoading) return <div className="flex justify-center py-16"><Spin /></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Bannières de la page d&apos;accueil</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">Les grandes images qui défilent en haut de <a href={SITE} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 hover:underline">kivugreen.cd</a>, une toutes les 5 secondes : promotions, récoltes, annonces. Chaque bannière ajoutée est en ligne aussitôt.</p>
        </div>
        <button onClick={() => ouvrir("nouveau")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800"><Plus className="h-4 w-4" />Nouvelle bannière</button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Images, l: "Bannières en ligne", v: String(rows.length), aide: rows.length ? `${rows.length * 5} s pour un tour complet` : "le message par défaut s'affiche", alerte: !rows.length },
          { Icone: ImageIcon, l: "Avec image", v: `${rows.filter((b) => b.carousel).length}/${rows.length}`, aide: "format paysage conseillé" },
          { Icone: CalendarDays, l: "Dernière modification", v: derniere ? dateFr(derniere.updatedAt ?? derniere.createdAt) : "—", aide: derniere?.title ?? "aucune bannière" },
          { Icone: MonitorSmartphone, l: "Emplacement", v: "Accueil", aide: "au-dessus des produits" },
        ].map(({ Icone, l, v, aide, alerte }) => (
          <div key={l} className={`min-w-0 rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className={`h-3.5 w-3.5 ${alerte ? "text-amber-600" : "text-emerald-700"}`} />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]">{v}</p>
            <p className="truncate text-[11.5px] text-slate-500" title={aide}>{aide}</p>
          </div>
        ))}
      </div>

      {/* --------------------------- Aperçu du site --------------------------- */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-bold text-slate-900">Ce que voient les visiteurs</h3>
            <p className="text-[12px] text-slate-500">{rows.length ? `Bannière ${(diapo % rows.length) + 1} sur ${rows.length}` : "Aucune bannière : le site affiche ce message par défaut."}</p>
          </div>
          <div className="flex items-center gap-1">
            {rows.length > 1 && <>
              <button onClick={() => setDiapo((i) => (i - 1 + rows.length) % rows.length)} className="rounded-lg p-1.5 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50" aria-label="Bannière précédente"><ChevronLeft className="h-4 w-4" /></button>
              <button onClick={() => setDiapo((i) => (i + 1) % rows.length)} className="rounded-lg p-1.5 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50" aria-label="Bannière suivante"><ChevronRight className="h-4 w-4" /></button>
            </>}
            <a href={SITE} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50"><ExternalLink className="h-3.5 w-3.5" />Voir le site</a>
          </div>
        </div>
        {courante ? <Diapo titre={courante.title} sousTitre={courante.sub_title} image={img(courante)} /> : <Diapo titre={DEFAUT.title} sousTitre={DEFAUT.sub_title} />}
        {!rows.length && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800 ring-1 ring-amber-200">Ce message promet un fruit offert à chaque commande. Si cette offre n&apos;existe pas, ajoutez une bannière : elle le remplacera.</p>}
        {rows.length > 1 && (
          <div className="mt-3 flex justify-center gap-1.5">
            {rows.map((b, i) => <button key={b.id} onClick={() => setDiapo(i)} aria-label={`Bannière ${i + 1}`} className={`h-1.5 rounded-full transition-all ${i === diapo % rows.length ? "w-6 bg-emerald-600" : "w-1.5 bg-slate-300"}`} />)}
          </div>
        )}
      </section>

      {/* ------------------------------ Bannières ------------------------------ */}
      {rows.length > 0 && (
        <section>
          <h3 className="mb-3 text-[15px] font-bold text-slate-900">Toutes les bannières <span className="font-normal text-slate-400">{rows.length}</span></h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {rows.map((b, i) => (
              <article key={b.id} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
                <button onClick={() => setDiapo(i)} className="block text-left" aria-label={`Afficher ${b.title} dans l'aperçu`}><Diapo titre={b.title} sousTitre={b.sub_title} image={img(b)} compact /></button>
                <div className="flex flex-1 flex-col p-4">
                  <p className="text-[11.5px] font-semibold uppercase tracking-wide text-emerald-700">Position {i + 1}</p>
                  <h4 className="mt-0.5 line-clamp-1 text-[14.5px] font-bold text-slate-900">{b.title}</h4>
                  {b.sub_title && <p className="line-clamp-2 text-[12.5px] text-slate-600">{b.sub_title}</p>}
                  <p className="mt-1.5 text-[11.5px] text-slate-500">Ajoutée le {dateFr(b.createdAt)}</p>
                  <div className="mt-auto flex items-center gap-1 border-t border-slate-100 pt-3 [margin-top:0.85rem]">
                    <button onClick={() => ouvrir(b)} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12.5px] font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50"><Pencil className="h-3.5 w-3.5" />Modifier</button>
                    <Popconfirm title="Retirer cette bannière ?" description="Elle disparaît de la page d'accueil." onConfirm={() => retirer(b)} okText="Retirer" cancelText="Annuler" okButtonProps={{ danger: true }}>
                      <Tooltip title="Retirer"><button className="ml-auto rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700" aria-label={`Retirer ${b.title}`}><Trash2 className="h-4 w-4" /></button></Tooltip>
                    </Popconfirm>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <p className="mt-2 text-[12px] text-slate-500">La plus récente s&apos;affiche en premier.</p>
        </section>
      )}

      {/* ------------------------------- Formulaire ------------------------------- */}
      <Modal open={edition !== null} onCancel={() => setEdition(null)} onOk={enregistrer} confirmLoading={envoi} okText={enCours ? "Enregistrer" : "Mettre en ligne"} cancelText="Annuler" title={enCours ? "Modifier la bannière" : "Nouvelle bannière"} width={720} forceRender>
        <div className="mb-4"><Diapo titre={titre} sousTitre={sousTitre} image={apercuImage} compact /></div>
        <Form form={form} layout="vertical" requiredMark={false}>
          <Form.Item name="title" label="Titre (en jaune)" rules={[{ required: true, whitespace: true, message: "Le titre est obligatoire." }, { max: 80, message: "80 caractères au plus." }]}>
            <Input placeholder="Ex. Les récoltes de saison sont arrivées" maxLength={80} />
          </Form.Item>
          <Form.Item name="sub_title" label="Sous-titre" rules={[{ max: 160, message: "160 caractères au plus." }]}>
            <Input placeholder="Ex. Fruits et légumes frais, directement des coopératives du Kivu" maxLength={160} />
          </Form.Item>
          <Form.Item name="description" label="Note interne" extra="Non affichée sur le site.">
            <Input.TextArea rows={2} maxLength={300} placeholder="Ex. Campagne de janvier, à retirer fin février" />
          </Form.Item>
          <Form.Item label={enCours ? "Image (laisser vide pour garder l'actuelle)" : "Image"} required={!enCours} extra="JPG, PNG ou WEBP, 5 Mo au plus, format paysage (ex. 1600 × 600).">
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 px-4 py-3 hover:border-emerald-400 hover:bg-emerald-50/40">
              <Upload className="h-5 w-5 text-emerald-700" />
              <span className="min-w-0 text-[13px] text-slate-700"><b>{fichier ? fichier.name : "Choisir une image"}</b>{fichier && <span className="text-slate-500"> · {fichier.size < 1048576 ? `${Math.max(1, Math.round(fichier.size / 1024))} Ko` : `${(fichier.size / 1048576).toFixed(1)} Mo`}</span>}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" style={{ display: "none" }} aria-label="Image de la bannière"
                onChange={(e) => { const f = e.target.files?.[0] ?? null; if (f && f.size > 5 * 1024 * 1024) { toast({ variant: "destructive", description: "Image trop lourde : 5 Mo au plus." }); return; } setFichier(f); }} />
            </label>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default Carousel;
