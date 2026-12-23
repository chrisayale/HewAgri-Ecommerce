"use client";
import { urlImage } from "@/lib/utils";
import useAuth from "@/controller/hooks/useAuth";
import { _articlesAdmin, _enregistrerArticle, _supprimerArticle, ArticleBlog } from "@/controller/tanstack/blog/blog.service";
import { baseURL } from "@/controller/api/config/baseUrl";
import { useToast } from "@/components/ui/use-toast";
import { Checkbox, Form, Input, Modal, Popconfirm, Select, Spin, Tooltip } from "antd";
import {
  BookOpen, CalendarDays, Clock, ExternalLink, Eye, FileText, Heading2, ImageIcon, Italic, Link2, List, ListOrdered, Bold,
  Lightbulb, Megaphone, Newspaper, PenLine, Pencil, Plus, Quote, Search, Send, Trash2,
} from "lucide-react";
import React, { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";

const QUERY_KEY = "blog-admin";
const SITE = "https://kivugreen.cd";
const dateFr = (d?: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "");
/* Catégories : helper.blog.ts (CATEGORIES_BLOG). */
const ICONES: Record<string, any> = { conseils: Lightbulb, actualites: Megaphone, guides: BookOpen };
const AIDES: Record<string, string> = {
  conseils: "Techniques de culture, conservation, lutte contre les ravageurs",
  actualites: "Nouvelles coopératives, partenariats, événements HewAgri",
  guides: "Pas à pas : utiliser la plateforme, vendre, obtenir un crédit",
};
const motsParMinute = 200;
const tempsLecture = (t: string) => Math.max(1, Math.round((t.trim().split(/\s+/).filter(Boolean).length || 0) / motsParMinute));

/* ---------------- Aperçu : mêmes règles que ContenuArticle.tsx du site ---------------- */
const enLigne = (texte: string, cle: string): React.ReactNode[] => {
  const out: React.ReactNode[] = [];
  const motif = /\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let dernier = 0; let m: RegExpExecArray | null; let n = 0;
  while ((m = motif.exec(texte))) {
    if (m.index > dernier) out.push(texte.slice(dernier, m.index));
    const k = `${cle}-${n++}`;
    if (m[1] !== undefined) out.push(<strong key={k} className="font-semibold text-slate-900">{m[1]}</strong>);
    else if (m[2] !== undefined) out.push(<em key={k}>{m[2]}</em>);
    else out.push(<span key={k} className="font-medium text-emerald-700 underline underline-offset-2">{m[3]}</span>);
    dernier = m.index + m[0].length;
  }
  if (dernier < texte.length) out.push(texte.slice(dernier));
  return out;
};
type Bloc = { type: "h2" | "h3" | "p" | "citation"; texte: string } | { type: "liste" | "numeros"; items: string[] };
const decouper = (source: string): Bloc[] => {
  const blocs: Bloc[] = []; let para: string[] = [];
  const finir = () => { if (para.length) blocs.push({ type: "p", texte: para.join(" ") }); para = []; };
  const dernier = () => blocs[blocs.length - 1];
  for (const brute of source.replace(/\r\n?/g, "\n").split("\n")) {
    const l = brute.trim(); let m: RegExpMatchArray | null;
    if (!l) { finir(); continue; }
    if ((m = l.match(/^(#{2,3})\s+(.+)$/))) { finir(); blocs.push({ type: m[1].length === 2 ? "h2" : "h3", texte: m[2] }); continue; }
    if ((m = l.match(/^[-*]\s+(.+)$/)) || (m = l.match(/^\d+[.)]\s+(.+)$/))) {
      const type = /^[-*]/.test(l) ? "liste" : "numeros"; finir();
      const d = dernier(); if (d && d.type === type) d.items.push(m[1]); else blocs.push({ type, items: [m[1]] }); continue;
    }
    if ((m = l.match(/^>\s?(.*)$/))) { finir(); const d = dernier(); if (d && d.type === "citation") d.texte += ` ${m[1]}`; else blocs.push({ type: "citation", texte: m[1] }); continue; }
    para.push(l);
  }
  finir();
  return blocs;
};
const Apercu = ({ texte }: { texte: string }) => (
  <div className="space-y-4 text-[15px] leading-[1.7] text-slate-700">
    {decouper(texte).map((b, i) => {
      const k = `b${i}`;
      if (b.type === "h2") return <h2 key={k} className="pt-2 text-[20px] font-bold text-slate-900">{enLigne(b.texte, k)}</h2>;
      if (b.type === "h3") return <h3 key={k} className="text-[17px] font-semibold text-slate-900">{enLigne(b.texte, k)}</h3>;
      if (b.type === "citation") return <blockquote key={k} className="border-l-4 border-emerald-600 bg-emerald-50/60 px-4 py-2 italic">{enLigne(b.texte, k)}</blockquote>;
      if (b.type === "liste") return <ul key={k} className="list-disc space-y-1 pl-6 marker:text-emerald-600">{b.items.map((t, j) => <li key={j}>{enLigne(t, `${k}${j}`)}</li>)}</ul>;
      if (b.type === "numeros") return <ol key={k} className="list-decimal space-y-1 pl-6 marker:font-semibold marker:text-emerald-600">{b.items.map((t, j) => <li key={j}>{enLigne(t, `${k}${j}`)}</li>)}</ol>;
      return <p key={k}>{enLigne((b as { texte: string }).texte, k)}</p>;
    })}
  </div>
);

/**
 * Blog de l'e-commerce (kivugreen.cd/blog) : conseils agricoles, actualités
 * HewAgri et guides. Un brouillon n'est visible qu'ici ; publié, l'article
 * apparaît sur le site avec sa date de première publication.
 */
const BlogPage = () => {
  const { token } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [form] = Form.useForm();
  const [edition, setEdition] = useState<ArticleBlog | "nouveau" | null>(null);
  const [fichier, setFichier] = useState<File | null>(null);
  const [retirerImage, setRetirerImage] = useState(false);
  const [vue, setVue] = useState<"rediger" | "apercu">("rediger");
  const [statut, setStatut] = useState("tous");
  const [categorie, setCategorie] = useState("toutes");
  const [recherche, setRecherche] = useState("");
  const zone = useRef<any>(null);

  const { data, isLoading } = useQuery([QUERY_KEY], () => _articlesAdmin(token!), { enabled: Boolean(token) });
  const categories = data?.categories ?? {};
  const tous = useMemo(() => [...(data?.rows ?? [])].sort((a, b) => String(b.publie_le ?? b.updatedAt ?? "").localeCompare(String(a.publie_le ?? a.updatedAt ?? ""))), [data]);
  const q = recherche.trim().toLowerCase();
  const base = tous.filter((a) => (categorie === "toutes" || a.categorie === categorie) && (!q || [a.titre, a.resume, a.auteur].some((v) => String(v ?? "").toLowerCase().includes(q))));
  const rows = base.filter((a) => statut === "tous" || a.statut === statut);
  const publies = tous.filter((a) => a.statut === "publie");
  const dernier = publies.reduce<ArticleBlog | null>((x, a) => (!x || String(a.publie_le) > String(x.publie_le) ? a : x), null);
  const lectureMoy = publies.length ? Math.round(publies.reduce((s, a) => s + (a.temps_lecture ?? 0), 0) / publies.length) : 0;

  const enregistrer = useMutation((v: { fd: FormData; id?: number }) => _enregistrerArticle(v.fd, token!, v.id), {
    onSuccess: () => { toast({ description: "Article enregistré." }); qc.invalidateQueries(QUERY_KEY); setEdition(null); },
    onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
  });
  const supprimer = useMutation((id: number) => _supprimerArticle(id, token!), {
    onSuccess: () => { toast({ description: "Article supprimé." }); qc.invalidateQueries(QUERY_KEY); },
    onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
  });

  const ouvrir = (a: ArticleBlog | "nouveau", cat?: string) => {
    setEdition(a); setFichier(null); setRetirerImage(false); setVue("rediger");
    form.resetFields();
    form.setFieldsValue(a === "nouveau" ? { categorie: cat ?? "conseils", statut: "brouillon" } : { ...a });
  };
  const valider = async (s: "brouillon" | "publie") => {
    const v = await form.validateFields();
    const fd = new FormData();
    Object.entries({ ...v, statut: s }).forEach(([k, val]) => fd.append(k, val === null || val === undefined ? "" : String(val)));
    if (fichier) fd.append("image", fichier);
    if (retirerImage && !fichier) fd.append("retirer_image", "true");
    enregistrer.mutate({ fd, id: edition && edition !== "nouveau" ? edition.id : undefined });
  };
  /* Barre de mise en forme : entoure la sélection ou insère en début de ligne. */
  const inserer = (avant: string, apres = "", ligne = false) => {
    const el: HTMLTextAreaElement | undefined = zone.current?.resizableTextArea?.textArea;
    const texte: string = form.getFieldValue("contenu") ?? "";
    const [d, f] = el ? [el.selectionStart, el.selectionEnd] : [texte.length, texte.length];
    const choisi = texte.slice(d, f) || (ligne ? "" : "texte");
    const debutLigne = ligne && d > 0 && texte[d - 1] !== "\n" ? "\n" : "";
    const nouveau = texte.slice(0, d) + debutLigne + avant + choisi + apres + texte.slice(f);
    form.setFieldsValue({ contenu: nouveau });
    requestAnimationFrame(() => { if (el) { el.focus(); const p = d + debutLigne.length + avant.length; el.setSelectionRange(p, p + choisi.length); } });
  };

  const enCours = edition && edition !== "nouveau" ? edition : null;
  const contenu: string = Form.useWatch("contenu", form) ?? "";
  const titre: string = Form.useWatch("titre", form) ?? "";
  const imageApercu = useMemo(() => (fichier ? URL.createObjectURL(fichier) : enCours?.image && !retirerImage ? urlImage(enCours.image, baseURL) : null), [fichier, enCours, retirerImage]);

  if (isLoading) return <div className="flex justify-center py-16"><Spin /></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Blog</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">Conseils agricoles, actualités HewAgri et guides publiés sur <a href={`${SITE}/blog`} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 hover:underline">kivugreen.cd/blog</a>. Un brouillon n&apos;est visible qu&apos;ici.</p>
        </div>
        <button onClick={() => ouvrir("nouveau")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800"><Plus className="h-4 w-4" />Nouvel article</button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Newspaper, l: "Articles", v: String(tous.length), aide: tous.length ? `${Object.keys(categories).filter((c) => tous.some((a) => a.categorie === c)).length} catégorie(s) couvertes` : "aucun article" },
          { Icone: Send, l: "Publiés sur le site", v: String(publies.length), aide: `${tous.length - publies.length} brouillon(s)`, alerte: tous.length > publies.length },
          { Icone: CalendarDays, l: "Dernière publication", v: dernier ? dateFr(dernier.publie_le) : "—", aide: dernier ? dernier.titre : "rien de publié pour l'instant" },
          { Icone: Clock, l: "Lecture moyenne", v: lectureMoy ? `${lectureMoy} min` : "—", aide: "par article publié" },
        ].map(({ Icone, l, v, aide, alerte }) => (
          <div key={l} className={`min-w-0 rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className={`h-3.5 w-3.5 ${alerte ? "text-amber-600" : "text-emerald-700"}`} />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]">{v}</p>
            <p className="truncate text-[11.5px] text-slate-500" title={aide}>{aide}</p>
          </div>
        ))}
      </div>

      {!tous.length ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10">
          <div className="mx-auto max-w-2xl text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"><PenLine className="h-6 w-6" /></span>
            <p className="mt-3 text-[16px] font-bold text-slate-900">Le blog est encore vide</p>
            <p className="mt-1 text-[13px] text-slate-500">Un premier article aide les agriculteurs et les acheteurs à découvrir HewAgri. Choisissez un type d&apos;article pour commencer : il reste en brouillon tant que vous ne le publiez pas.</p>
          </div>
          <div className="mx-auto mt-6 grid max-w-3xl grid-cols-1 gap-2.5 sm:grid-cols-3">
            {Object.entries(categories).map(([k, l]) => {
              const Icone = ICONES[k] ?? FileText;
              return (
                <button key={k} onClick={() => ouvrir("nouveau", k)} className="flex items-start gap-2.5 rounded-xl bg-slate-50/80 px-3 py-3 text-left ring-1 ring-slate-200 transition hover:bg-emerald-50/60 hover:ring-emerald-200">
                  <Icone className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <span><b className="block text-[13px] text-slate-800">{l}</b><span className="text-[11.5px] text-slate-500">{AIDES[k] ?? ""}</span></span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {[["tous", "Tous"], ["publie", "Publiés"], ["brouillon", "Brouillons"]].map(([k, l]) => (
              <button key={k} onClick={() => setStatut(k)} className={`rounded-full px-3 py-1 text-[12.5px] ring-1 ${statut === k ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
                {l} <span className={statut === k ? "text-emerald-100" : "text-slate-400"}>{k === "tous" ? base.length : base.filter((a) => a.statut === k).length}</span>
              </button>
            ))}
            <select value={categorie} onChange={(e) => setCategorie(e.target.value)} aria-label="Catégorie" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[12.5px] text-slate-700">
              <option value="toutes">Toutes les catégories</option>
              {Object.entries(categories).map(([k, l]) => <option key={k} value={k}>{l} ({tous.filter((a) => a.categorie === k).length})</option>)}
            </select>
            <Input allowClear prefix={<Search className="h-3.5 w-3.5 text-slate-400" />} placeholder="Titre, résumé, auteur…" value={recherche} onChange={(e) => setRecherche(e.target.value)} className="ml-auto w-full sm:!w-60" aria-label="Rechercher un article" />
          </div>

          {!rows.length ? (
            <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-[13px] text-slate-400">Aucun article ne correspond aux filtres.</div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {rows.map((a) => {
                const Icone = ICONES[a.categorie] ?? FileText;
                return (
                  <article key={a.id} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
                    <button onClick={() => ouvrir(a)} className="relative block aspect-[16/8] w-full bg-gradient-to-br from-emerald-50 to-emerald-100" aria-label={`Modifier ${a.titre}`}>
                      {a.image
                        ? <img src={`${urlImage(a.image, baseURL)}`} alt="" className="h-full w-full object-cover" />
                        : <span className="flex h-full items-center justify-center text-emerald-700/40"><Icone className="h-10 w-10" /></span>}
                      <span className={`absolute left-3 top-3 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${a.statut === "publie" ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-white/90 text-slate-600 ring-slate-200"}`}>{a.statut === "publie" ? "Publié" : "Brouillon"}</span>
                    </button>
                    <div className="flex flex-1 flex-col p-4">
                      <p className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-emerald-700"><Icone className="h-3.5 w-3.5" />{a.categorie_libelle ?? categories[a.categorie]}</p>
                      <h3 className="mt-1 line-clamp-2 text-[15px] font-bold leading-snug text-slate-900">{a.titre}</h3>
                      {a.resume && <p className="mt-1 line-clamp-2 text-[12.5px] text-slate-600">{a.resume}</p>}
                      <p className="mt-2 flex flex-wrap gap-x-3 text-[11.5px] text-slate-500">
                        <span>{a.auteur || "Équipe HewAgri"}</span>
                        <span>{a.statut === "publie" ? `Publié le ${dateFr(a.publie_le)}` : `Modifié le ${dateFr(a.updatedAt)}`}</span>
                        {a.temps_lecture ? <span>{a.temps_lecture} min de lecture</span> : null}
                      </p>
                      <div className="mt-auto flex items-center gap-1 border-t border-slate-100 pt-3 [margin-top:0.85rem]">
                        <button onClick={() => ouvrir(a)} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12.5px] font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50"><Pencil className="h-3.5 w-3.5" />Modifier</button>
                        {a.statut === "publie" && <Tooltip title="Voir sur le site"><a href={`${SITE}/blog/${a.slug}`} target="_blank" rel="noreferrer" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Voir sur le site"><ExternalLink className="h-4 w-4" /></a></Tooltip>}
                        <Popconfirm title={`Supprimer « ${a.titre} » ?`} description="L'article disparaît du site." onConfirm={() => supprimer.mutate(a.id)} okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true }}>
                          <button className="ml-auto rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700" aria-label={`Supprimer ${a.titre}`}><Trash2 className="h-4 w-4" /></button>
                        </Popconfirm>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ------------------------------ Éditeur ------------------------------ */}
      <Modal
        open={edition !== null}
        title={edition === "nouveau" ? "Nouvel article" : "Modifier l'article"}
        onCancel={() => setEdition(null)}
        width={920}
        forceRender
        footer={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="mr-auto text-[12px] text-slate-500">{contenu ? `${contenu.trim().split(/\s+/).length} mots · ${tempsLecture(contenu)} min de lecture` : ""}</span>
            <button onClick={() => setEdition(null)} className="rounded-lg px-3 py-1.5 text-sm text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">Annuler</button>
            <button disabled={enregistrer.isLoading} onClick={() => valider("brouillon")} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-600 hover:bg-emerald-50 disabled:opacity-50">
              {enCours?.statut === "publie" ? "Retirer du site (brouillon)" : "Enregistrer le brouillon"}
            </button>
            <button disabled={enregistrer.isLoading} onClick={() => valider("publie")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
              <Send className="h-4 w-4" />{enCours?.statut === "publie" ? "Enregistrer (reste publié)" : "Publier sur le site"}
            </button>
          </div>
        }
      >
        <div className="mb-3 inline-flex rounded-lg bg-slate-100 p-0.5">
          {[["rediger", "Rédiger", PenLine], ["apercu", "Aperçu", Eye]].map(([k, l, I]: any) => (
            <button key={k} onClick={() => setVue(k)} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[12.5px] font-semibold ${vue === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}><I className="h-3.5 w-3.5" />{l}</button>
          ))}
        </div>

        <Form form={form} layout="vertical" requiredMark={false} className={vue === "apercu" ? "hidden" : ""}>
          <Form.Item name="titre" label="Titre" rules={[{ required: true, message: "Obligatoire" }, { max: 200 }]}>
            <Input placeholder="Bien conserver la pomme de terre après la récolte" />
          </Form.Item>
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            <Form.Item name="categorie" label="Catégorie" rules={[{ required: true }]}>
              <Select options={Object.entries(categories).map(([value, label]) => ({ value, label }))} />
            </Form.Item>
            <Form.Item name="auteur" label="Auteur" tooltip="Affiché sous le titre. Laissez vide pour « Équipe HewAgri ».">
              <Input placeholder="Équipe HewAgri" maxLength={120} />
            </Form.Item>
          </div>
          <Form.Item name="resume" label="Résumé" tooltip="Affiché dans la liste des articles. Laissez vide pour reprendre le début du texte.">
            <Input.TextArea rows={2} maxLength={400} placeholder="Deux phrases qui donnent envie de lire l'article." />
          </Form.Item>
          <div className="mb-1 flex flex-wrap items-center gap-1 rounded-t-lg border border-b-0 border-slate-200 bg-slate-50 px-2 py-1">
            {[
              { I: Heading2, t: "Intertitre", f: () => inserer("## ", "", true) },
              { I: Bold, t: "Gras", f: () => inserer("**", "**") },
              { I: Italic, t: "Italique", f: () => inserer("*", "*") },
              { I: List, t: "Liste à puces", f: () => inserer("- ", "", true) },
              { I: ListOrdered, t: "Liste numérotée", f: () => inserer("1. ", "", true) },
              { I: Quote, t: "Citation", f: () => inserer("> ", "", true) },
              { I: Link2, t: "Lien", f: () => inserer("[", "](https://)") },
            ].map(({ I, t, f }) => (
              <Tooltip key={t} title={t}><button type="button" onClick={f} className="rounded p-1.5 text-slate-600 hover:bg-white hover:text-slate-900" aria-label={t}><I className="h-4 w-4" /></button></Tooltip>
            ))}
            <span className="ml-auto hidden text-[11px] text-slate-400 sm:inline">Une ligne vide sépare les paragraphes</span>
          </div>
          <Form.Item name="contenu" rules={[{ required: true, message: "Le texte de l'article est obligatoire." }]} className="[&_textarea]:!rounded-t-none">
            <Input.TextArea ref={zone} rows={14} maxLength={60000} className="font-mono text-[13px]" placeholder="Écrivez l'article ici…" aria-label="Texte de l'article" />
          </Form.Item>
          <Form.Item label="Image de couverture" tooltip="JPG, PNG ou WEBP, 5 Mo maximum. Format paysage conseillé.">
            <div className="flex flex-wrap items-center gap-4">
              {imageApercu ? <img src={imageApercu} alt="" className="h-16 w-28 rounded-lg object-cover ring-1 ring-slate-200" /> : <span className="flex h-16 w-28 items-center justify-center rounded-lg bg-slate-50 text-slate-300 ring-1 ring-slate-200"><ImageIcon className="h-6 w-6" /></span>}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFichier(e.target.files?.[0] ?? null)} className="text-xs" aria-label="Image de couverture" />
              {enCours?.image && !fichier && <Checkbox checked={retirerImage} onChange={(e) => setRetirerImage(e.target.checked)}>Retirer l&apos;image</Checkbox>}
            </div>
          </Form.Item>
        </Form>

        {vue === "apercu" && (
          <div className="max-h-[65vh] overflow-y-auto rounded-xl ring-1 ring-slate-200">
            {imageApercu && <img src={imageApercu} alt="" className="aspect-[16/7] w-full object-cover" />}
            <div className="p-5">
              <p className="text-[11.5px] font-semibold uppercase tracking-wide text-emerald-700">{categories[form.getFieldValue("categorie")] ?? ""}</p>
              <h1 className="mt-1 text-[24px] font-bold leading-tight text-slate-900">{titre || "Titre de l'article"}</h1>
              <p className="mb-4 mt-1 text-[12.5px] text-slate-500">{form.getFieldValue("auteur") || "Équipe HewAgri"} · {tempsLecture(contenu)} min de lecture</p>
              {contenu ? <Apercu texte={contenu} /> : <p className="text-[13px] text-slate-400">Le texte apparaîtra ici.</p>}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default BlogPage;
