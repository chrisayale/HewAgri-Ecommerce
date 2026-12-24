"use client";

import { Alert, Button, Drawer, Empty, Form, Input, Modal, Popconfirm, Select, Spin, Switch, message } from "antd";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";
import { Activity, KeyRound, Pill, Plus, Search, Stethoscope } from "lucide-react";
import useAuth from "@/controller/hooks/useAuth";
import { _cle, _enregistrerCle, _enregistrerFiche, _fiches, _modererFiche, _retirerCle, _suivi, Expert, Genre, StatutFiche, Traitement } from "@/controller/tanstack/hewagriai/hewagriai.service";

/* HewAgri AI : annuaire d'experts, catalogue de traitements proposés au diagnostic, utilisation. */

const norm = (s?: string | null) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
const nb = (n: number) => n.toLocaleString("fr-FR");
const STATUTS: Record<StatutFiche, { l: string; c: string }> = {
  en_attente: { l: "À valider", c: "bg-amber-50 text-amber-700 ring-amber-200" },
  validee: { l: "En ligne", c: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  rejetee: { l: "Hors ligne", c: "bg-rose-50 text-rose-700 ring-rose-200" },
};
const ETATS: Record<string, string> = { sain: "Sain", surveillance: "À surveiller", malade: "Malade", critique: "Critique" };
const TYPES = [["agronome", "Agronome"], ["veterinaire", "Vétérinaire"], ["pharmacie", "Pharmacie agro-vétérinaire"]].map(([value, label]) => ({ value, label }));
const CATEGORIES = [["plante", "Plante"], ["volaille", "Volaille"], ["mixte", "Plante et volaille"]].map(([value, label]) => ({ value, label }));
const Pastille = ({ s }: { s: { l: string; c: string } }) => <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset ${s.c}`}>{s.l}</span>;
const th = "px-4 py-2.5 text-left text-[12px] font-semibold text-slate-500";
const td = "px-4 py-3 align-top text-[13px] text-slate-700";
const Etat = ({ chargement, erreur, vide }: { chargement: boolean; erreur: any; vide: string }) => (
  <div className="grid min-h-[180px] place-items-center rounded-xl border border-slate-200 bg-white p-6 text-center text-[13px]">
    {chargement ? <Spin /> : erreur ? <p className="font-semibold text-rose-700">{erreur.message}</p> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={vide} />}
  </div>
);

function FicheForm({ genre, fiche, experts, token, onFini }: { genre: Genre; fiche: any | null; experts: Expert[]; token: string; onFini: () => void }) {
  const [form] = Form.useForm();
  const [envoi, setEnvoi] = useState(false);
  const requis = (m: string) => [{ required: true, message: m }];
  const enregistrer = async (v: any) => {
    setEnvoi(true);
    try { await _enregistrerFiche(genre, v, token, fiche?.id); message.success("Fiche enregistrée."); onFini(); } catch (e: any) { message.error(e.message); } finally { setEnvoi(false); }
  };
  return (
    <Form form={form} layout="vertical" initialValues={fiche || { en_stock: true }} onFinish={enregistrer} requiredMark={false}>
      {genre === "experts" ? (
        <>
          <Form.Item name="type" label="Activité" rules={requis("Choisissez une activité.")}><Select options={TYPES} /></Form.Item>
          <Form.Item name="nom" label="Nom" rules={requis("Indiquez le nom.")}><Input maxLength={120} /></Form.Item>
          <Form.Item name="organisation" label="Organisation (facultatif)"><Input maxLength={160} /></Form.Item>
          <Form.Item name="phone" label="Téléphone (visible par tous)" rules={requis("Indiquez le téléphone.")}><Input maxLength={20} /></Form.Item>
          <Form.Item name="email" label="Email (facultatif)"><Input maxLength={160} /></Form.Item>
          <Form.Item name="adresse" label="Adresse ou ville" rules={requis("Indiquez l'adresse.")}><Input maxLength={200} /></Form.Item>
          <div className="grid grid-cols-2 gap-3"><Form.Item name="gps_latitude" label="Latitude (facultatif)"><Input placeholder="-1.6741" /></Form.Item><Form.Item name="gps_longitude" label="Longitude (facultatif)"><Input placeholder="29.2285" /></Form.Item></div>
          <Form.Item name="specialites" label="Spécialités (facultatif)"><Input maxLength={400} /></Form.Item>
          <Form.Item name="horaires" label="Horaires (facultatif)"><Input maxLength={120} /></Form.Item>
        </>
      ) : (
        <>
          <Form.Item name="nom" label="Nom du produit" rules={requis("Indiquez le nom.")}><Input maxLength={140} /></Form.Item>
          <Form.Item name="categorie" label="Pour" rules={requis("Choisissez.")}><Select options={CATEGORIES} /></Form.Item>
          <Form.Item name="matiere_active" label="Matière active" rules={requis("Indiquez la matière active.")}><Input maxLength={200} /></Form.Item>
          <Form.Item name="cibles" label="Maladies ou ravageurs visés" rules={requis("Indiquez les cibles.")}><Input maxLength={400} /></Form.Item>
          <Form.Item name="mode_emploi" label="Mode d'emploi et dose" extra="Ce texte est montré tel quel dans les diagnostics : vérifiez la dose." rules={requis("Indiquez la dose.")}><Input.TextArea rows={4} maxLength={1500} /></Form.Item>
          <Form.Item name="precautions" label="Précautions et délai avant récolte ou consommation" rules={requis("Indiquez les précautions.")}><Input.TextArea rows={3} maxLength={800} /></Form.Item>
          <div className="grid grid-cols-2 gap-3"><Form.Item name="fabricant" label="Fabricant (facultatif)"><Input maxLength={140} /></Form.Item><Form.Item name="homologation" label="N° d'homologation (facultatif)"><Input maxLength={80} /></Form.Item></div>
          <Form.Item name="conditionnement" label="Format et prix (facultatif)"><Input maxLength={120} /></Form.Item>
          <Form.Item name="conservation" label="Conservation (facultatif)"><Input maxLength={240} /></Form.Item>
          <Form.Item name="id_expert" label="Point de vente (facultatif)"><Select allowClear showSearch optionFilterProp="label" options={experts.filter((e) => e.statut === "validee" || e.id === fiche?.id_expert).map((e) => ({ value: e.id, label: `${e.nom}, ${e.adresse}` }))} /></Form.Item>
          <Form.Item name="en_stock" label="En stock" valuePropName="checked"><Switch /></Form.Item>
        </>
      )}
      <Button type="primary" htmlType="submit" block loading={envoi}>Enregistrer</Button>
    </Form>
  );
}

function OngletFiches({ genre, token }: { genre: Genre; token: string }) {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery(["hewagriai-admin", "fiches"], () => _fiches(token));
  const recharger = () => qc.invalidateQueries("hewagriai-admin");
  const action = useMutation((f: () => Promise<any>) => f(), { onSuccess: (r) => { message.success(typeof r === "string" ? r : "Enregistré."); recharger(); }, onError: (e: any) => { message.error(e.message); } });
  const [q, setQ] = useState("");
  const [ouverte, setOuverte] = useState<{ fiche: any | null } | null>(null);
  const [rejet, setRejet] = useState<{ id: number; nom: string } | null>(null);
  const [motif, setMotif] = useState("");
  const rows = useMemo(() => {
    const m = norm(q), l: any[] = data?.[genre] || [];
    return l.filter((x) => !m || norm(Object.values(x).join(" ")).includes(m)).sort((a, b) => Number(b.statut === "en_attente") - Number(a.statut === "en_attente"));
  }, [data, genre, q]);
  const vendeur = (id: number | null) => data?.experts.find((e) => e.id === id)?.nom;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap justify-between gap-2">
        <Input allowClear prefix={<Search className="h-4 w-4 text-slate-400" />} placeholder="Rechercher" className="max-w-sm" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button type="primary" icon={<Plus className="h-4 w-4" />} className="inline-flex items-center gap-1" onClick={() => setOuverte({ fiche: null })}>{genre === "experts" ? "Ajouter un expert" : "Ajouter un traitement"}</Button>
      </div>
      {!rows.length ? <Etat chargement={isLoading} erreur={error} vide={q ? "Aucune fiche ne correspond." : "Aucune fiche pour le moment."} /> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-slate-200 bg-slate-50"><tr>{(genre === "experts" ? ["Nom", "Contact", "Spécialités", "Statut", ""] : ["Produit", "Mode d'emploi et précautions", "Point de vente", "Statut", ""]).map((x, i) => <th key={i} className={th}>{x}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((x: Expert & Traitement) => (
                <tr key={x.id}>
                  {genre === "experts" ? (
                    <>
                      <td className={td}><p className="font-semibold text-slate-900">{x.nom}</p><p>{x.libelle_type}{x.organisation ? `, ${x.organisation}` : ""}</p></td>
                      <td className={td}><p className="tabular-nums">{x.phone}</p><p className="text-slate-500">{x.adresse}</p></td>
                      <td className={`${td} max-w-[280px]`}>{x.specialites || "—"}</td>
                    </>
                  ) : (
                    <>
                      <td className={`${td} max-w-[240px]`}><p className="font-semibold text-slate-900">{x.nom}</p><p>{x.matiere_active}</p><p className="text-slate-500">{x.libelle_categorie}, contre : {x.cibles}</p></td>
                      <td className={`${td} max-w-[340px] whitespace-pre-line`}>{x.mode_emploi}{x.precautions ? <p className="mt-1 text-slate-500">{x.precautions}</p> : null}</td>
                      <td className={td}>{vendeur(x.id_expert) || "—"}{x.en_stock ? "" : <p className="text-rose-700">Rupture de stock</p>}</td>
                    </>
                  )}
                  <td className={td}><Pastille s={STATUTS[x.statut]} />{x.propose ? <p className="mt-1 whitespace-nowrap text-[12px] text-slate-500">Proposée sur le site</p> : null}{x.statut === "rejetee" ? <p className="mt-1 text-[12px] text-rose-700">{x.motif_rejet}</p> : null}</td>
                  <td className={td}>
                    <div className="flex justify-end gap-2">
                      <Button size="small" onClick={() => setOuverte({ fiche: x })}>Modifier</Button>
                      {x.statut !== "rejetee" ? <Button size="small" danger onClick={() => { setMotif(""); setRejet({ id: x.id, nom: x.nom }); }}>{x.statut === "en_attente" ? "Refuser" : "Retirer"}</Button> : null}
                      {x.statut !== "validee" ? <Popconfirm title={`Mettre « ${x.nom} » en ligne ?`} description={genre === "traitements" ? "HewAgri AI pourra recommander ce produit avec cette dose." : "Son téléphone sera visible par tous."} okText="Valider" cancelText="Annuler" onConfirm={() => action.mutate(() => _modererFiche(genre, x.id, true, "", token))}><Button size="small" type="primary" disabled={action.isLoading}>Valider</Button></Popconfirm> : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Drawer title={ouverte?.fiche ? "Modifier la fiche" : genre === "experts" ? "Ajouter un expert ou une pharmacie" : "Ajouter un traitement"} open={!!ouverte} onClose={() => setOuverte(null)} width={520} destroyOnClose>
        {ouverte ? <FicheForm key={ouverte.fiche?.id ?? "neuve"} genre={genre} fiche={ouverte.fiche} experts={data?.experts || []} token={token} onFini={() => { setOuverte(null); recharger(); }} /> : null}
      </Drawer>
      <Modal title={`Retirer « ${rejet?.nom ?? ""} » ?`} open={!!rejet} onCancel={() => setRejet(null)} okText="Retirer" cancelText="Annuler" okButtonProps={{ danger: true, disabled: motif.trim().length < 3 }} onOk={() => { const id = rejet!.id; setRejet(null); action.mutate(() => _modererFiche(genre, id, false, motif.trim(), token)); }}>
        <p className="mb-2 text-[13px] text-slate-600">Le motif est montré à la personne qui a proposé la fiche.</p>
        <Input.TextArea rows={3} maxLength={500} value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Motif" />
      </Modal>
    </div>
  );
}

function OngletSuivi({ token }: { token: string }) {
  const { data: s, isLoading, error } = useQuery(["hewagriai-admin", "suivi"], () => _suivi(token));
  if (!s) return <Etat chargement={isLoading} erreur={error} vide="Aucune donnée." />;
  return (
    <div className="space-y-4">
      {!s.disponible ? <Alert type="warning" showIcon message="L'analyse n'est pas ouverte" description="Un super-administrateur doit renseigner la clé Gemini dans l'onglet « Clé Gemini »." /> : null}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 lg:grid-cols-4">
        {[["Analyses réussies", nb(s.termines), "30 derniers jours"], ["Analyses échouées", nb(s.echoues), "30 derniers jours"], ["Questions posées", nb(s.questions), "30 derniers jours"], ["Dernières 24 heures", `${nb(s.aujourdhui)} / ${nb(s.limites.analyses_total)}`, `${s.limites.analyses_compte} au plus par compte`]].map(([l, v, d]) => (
          <div key={l} className="bg-white p-4"><dt className="text-[13px] text-slate-600">{l}</dt><dd className="mt-1 text-[20px] font-bold tabular-nums text-slate-900">{v}</dd><dd className="text-[12px] text-slate-500">{d}</dd></div>
        ))}
      </dl>
      <p className="text-[13px] text-slate-600">Modèle <b className="text-slate-900">{s.modele}</b>. Jetons facturés sur 30 jours : <b className="tabular-nums text-slate-900">{nb(s.jetons_entree)}</b> en entrée, <b className="tabular-nums text-slate-900">{nb(s.jetons_sortie)}</b> en sortie.</p>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-[14px] font-bold text-slate-900">Maladies les plus vues</h2>
          {s.maladies.length ? <ol className="mt-2 divide-y divide-slate-100">{s.maladies.map((m) => <li key={`${m.categorie}-${m.diagnostic}`} className="flex justify-between gap-3 py-2 text-[13px] text-slate-700"><span>{m.diagnostic} <span className="text-slate-500">({m.categorie})</span></span><b className="tabular-nums text-slate-900">{m.nombre}</b></li>)}</ol> : <p className="mt-2 text-[13px] text-slate-500">Aucune maladie relevée.</p>}
        </section>
        <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[560px]">
            <thead className="border-b border-slate-200 bg-slate-50"><tr>{["Date", "Résultat", "État", "Durée"].map((x) => <th key={x} className={th}>{x}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{s.recentes.map((r) => (
              <tr key={r.id}><td className={`${td} whitespace-nowrap`}>{date(r.createdAt)}</td><td className={td}>{r.statut === "termine" ? (r.categorie === "inconnu" ? "Sujet non reconnu" : r.diagnostic) : r.statut === "en_cours" ? "En cours" : <span className="text-rose-700">Échec : {r.erreur || "interrompue"}</span>}{r.media === "video" ? <span className="text-slate-500"> (vidéo)</span> : null}</td><td className={td}>{r.categorie !== "inconnu" && r.etat ? ETATS[r.etat] : "—"}</td><td className={`${td} whitespace-nowrap tabular-nums`}>{r.duree_ms ? `${Math.round(r.duree_ms / 1000)} s` : "—"}</td></tr>
            ))}</tbody>
          </table>
          {!s.recentes.length ? <p className="p-6 text-center text-[13px] text-slate-500">Aucune analyse pour le moment.</p> : null}
        </section>
      </div>
    </div>
  );
}

function OngletCle({ token }: { token: string }) {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery(["hewagriai-admin", "cle"], () => _cle(token));
  const [cle, setCle] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const agir = async (f: () => Promise<any>, texte: string) => {
    setEnvoi(true);
    try { await f(); setCle(""); message.success(texte); qc.invalidateQueries("hewagriai-admin"); } catch (e: any) { message.error(e.message, 6); } finally { setEnvoi(false); }
  };
  if (!data) return <Etat chargement={isLoading} erreur={error} vide="Aucun réglage." />;
  return (
    <section className="max-w-2xl space-y-4 rounded-xl border border-slate-200 bg-white p-5 text-[13.5px] text-slate-700">
      {data.source ? <Alert type="success" showIcon message="L'analyse est ouverte" description={data.source === "administration" ? `Clé enregistrée le ${date(data.modifiee_le)}, terminée par « ${data.fin} ».` : "La clé vient du fichier de réglages du serveur. Une clé enregistrée ici la remplacera."} />
        : <Alert type="warning" showIcon message="L'analyse est fermée" description={data.illisible ? "La clé enregistrée ne peut plus être lue. Saisissez-la de nouveau." : "Enregistrez une clé Gemini pour l'ouvrir."} />}
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); agir(() => _enregistrerCle(cle.trim(), token), "Clé vérifiée et enregistrée."); }}>
        <label htmlFor="cle-gemini" className="block font-semibold text-slate-900">{data.source === "administration" ? "Remplacer la clé" : "Clé API Gemini"}</label>
        <div className="flex flex-wrap gap-2">
          <Input.Password id="cle-gemini" className="min-w-[240px] flex-1" autoComplete="new-password" value={cle} onChange={(e) => setCle(e.target.value)} />
          <Button type="primary" htmlType="submit" loading={envoi} disabled={cle.trim().length < 20}>Vérifier et enregistrer</Button>
        </div>
        <p className="text-[12.5px] text-slate-500">La clé est testée auprès de Google, puis chiffrée. Elle ne sera plus jamais affichée.</p>
      </form>
      <p>Créez la clé sur <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 underline">Google AI Studio</a>. Chaque analyse est facturée par Google : fixez-y un budget maximum.</p>
      {data.source === "administration" ? <Popconfirm title="Retirer la clé ?" description="Les analyses s'arrêtent, sauf si une clé est aussi réglée sur le serveur." okText="Retirer" cancelText="Annuler" onConfirm={() => agir(() => _retirerCle(token), "Clé retirée.")}><Button danger disabled={envoi}>Retirer la clé</Button></Popconfirm> : null}
    </section>
  );
}

export default function PageHewagriAI() {
  const { token, isSuperAdmin } = useAuth();
  const [onglet, setOnglet] = useState<Genre | "suivi" | "cle">("experts");
  const onglets = [{ cle: "experts", libelle: "Experts et pharmacies", Icone: Stethoscope }, { cle: "traitements", libelle: "Traitements", Icone: Pill }, { cle: "suivi", libelle: "Utilisation", Icone: Activity }, ...(isSuperAdmin ? [{ cle: "cle", libelle: "Clé Gemini", Icone: KeyRound } as const] : [])] as const;
  return (
    <div className="space-y-5 p-1">
      <div>
        <h1 className="text-[22px] font-extrabold text-slate-900">HewAgri AI</h1>
        <p className="text-[13px] text-slate-500">Contacts et produits proposés après un diagnostic sur kivugreen.cd/hewagri-ai.</p>
      </div>
      <div className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
        {onglets.map((o) => (
          <button key={o.cle} onClick={() => setOnglet(o.cle)} aria-pressed={onglet === o.cle} className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition ${onglet === o.cle ? "bg-white text-emerald-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}><o.Icone className="h-4 w-4" />{o.libelle}</button>
        ))}
      </div>
      {!token ? <div className="grid h-48 place-items-center"><Spin /></div> : onglet === "cle" ? <OngletCle token={token} /> : onglet === "suivi" ? <OngletSuivi token={token} /> : <OngletFiches key={onglet} genre={onglet} token={token} />}
    </div>
  );
}
