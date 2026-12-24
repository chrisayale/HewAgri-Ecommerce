"use client";

import { Button, Drawer, Empty, Form, Input, InputNumber, Select, Spin, Switch, message } from "antd";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "react-query";
import { ExternalLink, ImagePlus, Search } from "lucide-react";
import useAuth from "@/controller/hooks/useAuth";
import { baseURL } from "@/controller/api/config/baseUrl";
import { _changerVisibilite, _enregistrerVitrine, _vitrine, FicheVitrine } from "@/controller/tanstack/partenaires/vitrine.service";

/* Choix des banques et partenaires visibles sur l'e-commerce, et de ce qui est montré. */

const image = (f: string) => `${baseURL}/${f.replace(/^\/+/, "")}`;
const norm = (s?: string | null) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const STATUTS: Record<string, string> = { en_attente: "Demande à valider", active: "Actif", inactive: "Désactivé", rejetee: "Rejeté" };
const CHAMPS = ["nom_affiche", "presentation", "site_web", "phone_public", "email_public", "adresse", "position"] as const;
const MAX_LOGO = 5 * 1024 * 1024;

function FormulaireVitrine({ fiche, token, onFini }: { fiche: FicheVitrine; token: string; onFini: () => void }) {
  const [form] = Form.useForm();
  const [logo, setLogo] = useState<File | null>(null);
  const [apercu, setApercu] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const champ = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!logo) { setApercu(null); return; }
    const u = URL.createObjectURL(logo);
    setApercu(u);
    return () => URL.revokeObjectURL(u);
  }, [logo]);
  const src = apercu || (fiche.logo ? image(fiche.logo) : null);
  const choisir = (f?: File) => {
    if (!f) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) return message.error("Choisissez une image PNG, JPG ou WebP.");
    if (f.size > MAX_LOGO) return message.error("Le logo dépasse 5 Mo.");
    setLogo(f);
  };
  const enregistrer = async ({ en_ligne, ...v }: any) => {
    if (en_ligne && !src) return message.error("Ajoutez le logo pour mettre ce partenaire en ligne.");
    const corps = new FormData();
    CHAMPS.forEach((c) => corps.append(c, v[c] ?? ""));
    if (logo) corps.append("logo", logo);
    setEnvoi(true);
    try {
      await _enregistrerVitrine(fiche, corps, token);
      if (Boolean(en_ligne) !== fiche.en_ligne) await _changerVisibilite(fiche, Boolean(en_ligne), token);
      message.success(en_ligne ? "Enregistré : le partenaire est visible sur le site." : "Enregistré : le partenaire n'est pas visible sur le site.");
      onFini();
    } catch (e: any) { message.error(e.message, 6); } finally { setEnvoi(false); }
  };
  const actif = fiche.statut === "active";
  return (
    <Form form={form} layout="vertical" requiredMark={false} onFinish={enregistrer}
      initialValues={{ ...fiche, nom_affiche: fiche.nom_affiche || fiche.nom, presentation: fiche.nom_affiche ? fiche.presentation : fiche.description }}>
      <p className="mb-2 text-[14px]">Logo</p>
      <div className="mb-5 flex items-center gap-4">
        <span className="flex h-24 w-44 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white p-3">
          {src ? <img src={src} alt="Logo du partenaire" className="max-h-full max-w-full object-contain" /> : <ImagePlus className="h-6 w-6 text-slate-400" />}
        </span>
        <div>
          <input ref={champ} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label="Fichier du logo" onChange={(e) => { choisir(e.target.files?.[0]); e.target.value = ""; }} />
          <Button onClick={() => champ.current?.click()}>{src ? "Changer le logo" : "Choisir le logo"}</Button>
          <p className="mt-1.5 text-[12.5px] text-slate-500">PNG, JPG ou WebP, 5 Mo au plus. Un PNG à fond transparent rend le mieux.</p>
        </div>
      </div>
      <Form.Item name="nom_affiche" label="Nom affiché" rules={[{ required: true, whitespace: true, message: "Indiquez le nom." }]}><Input maxLength={120} /></Form.Item>
      <Form.Item name="presentation" label="Présentation (facultatif)" extra="Texte lu par tous les visiteurs."><Input.TextArea rows={4} maxLength={600} showCount /></Form.Item>
      <Form.Item name="site_web" label="Site web (facultatif)"><Input maxLength={300} placeholder="www.exemple.cd" /></Form.Item>
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Form.Item name="phone_public" label="Téléphone public (facultatif)"><Input maxLength={20} /></Form.Item>
        <Form.Item name="email_public" label="Email public (facultatif)" rules={[{ type: "email", message: "Email invalide." }]}><Input maxLength={160} /></Form.Item>
      </div>
      <Form.Item name="adresse" label="Adresse ou ville (facultatif)"><Input maxLength={200} /></Form.Item>
      <Form.Item name="position" label="Position (facultatif)" extra="1 s'affiche en premier. Sans position : ordre alphabétique, à la suite."><InputNumber min={0} max={999} precision={0} /></Form.Item>
      <Form.Item name="en_ligne" label="Visible sur le site" valuePropName="checked" extra={actif ? undefined : "Ce partenaire n'est pas actif : validez-le ou réactivez-le dans sa liste pour le montrer."}><Switch disabled={!actif && !fiche.en_ligne} /></Form.Item>
      <Button type="primary" htmlType="submit" block loading={envoi}>Enregistrer</Button>
    </Form>
  );
}

export default function PagePartenairesEnLigne() {
  const { token } = useAuth();
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery<FicheVitrine[], Error>("partenaires-vitrine", () => _vitrine(token!), { enabled: Boolean(token) });
  const [genre, setGenre] = useState("tous");
  const [recherche, setRecherche] = useState("");
  const [ouverte, setOuverte] = useState<FicheVitrine | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);

  const visibles = useMemo(() => {
    const q = norm(recherche.trim());
    // Les fiches qu'on peut montrer d'abord ; les rejetées n'encombrent pas la liste.
    return (data || []).filter((f) => (f.statut !== "rejetee" || f.en_ligne) && (genre === "tous" || f.genre === genre) && (!q || norm(`${f.nom} ${f.nom_affiche} ${f.type}`).includes(q)))
      .sort((a, b) => Number(b.visible) - Number(a.visible) || Number(b.statut === "active") - Number(a.statut === "active"));
  }, [data, genre, recherche]);
  const enLigne = (data || []).filter((f) => f.visible).length;

  const basculer = async (f: FicheVitrine, oui: boolean) => {
    if (oui && !f.logo) { setOuverte(f); message.info("Ajoutez le logo, puis activez « Visible sur le site »."); return; }
    setEnCours(f.cle);
    try { await _changerVisibilite(f, oui, token!); message.success(oui ? `${f.nom_affiche || f.nom} est visible sur le site.` : `${f.nom_affiche || f.nom} n'est plus visible sur le site.`); await qc.invalidateQueries("partenaires-vitrine"); }
    catch (e: any) { message.error(e.message, 6); } finally { setEnCours(null); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-bold text-slate-900">Partenaires sur le site</h1>
          <p className="max-w-2xl text-[13px] text-slate-500">Choisissez les banques et les partenaires montrés sur l&apos;e-commerce. {data ? `${enLigne} en ligne.` : ""}</p>
        </div>
        <a href="https://kivugreen.cd/partenaires" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-700 hover:underline"><ExternalLink className="h-4 w-4" />Voir la page publique</a>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input allowClear prefix={<Search className="h-3.5 w-3.5 text-slate-400" />} placeholder="Rechercher" aria-label="Rechercher un partenaire" value={recherche} onChange={(e) => setRecherche(e.target.value)} className="!w-full sm:!w-72" />
        <Select aria-label="Type de partenaire" value={genre} onChange={setGenre} className="w-48" options={[{ value: "tous", label: "Tous" }, { value: "banque", label: "Banques" }, { value: "partenaire", label: "Autres partenaires" }]} />
      </div>
      {!data || !visibles.length ? (
        <div className="grid min-h-[180px] place-items-center rounded-xl border border-slate-200 bg-white p-6 text-center text-[13px]">
          {isLoading || (!data && !error) ? <Spin /> : error ? <p className="font-semibold text-rose-700">{error.message}</p> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Aucun partenaire. Ajoutez-les dans Finance, sous Banques ou Autres partenaires." />}
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {visibles.map((f) => (
            <li key={f.cle} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
              <span className="flex h-12 w-20 shrink-0 items-center justify-center rounded-lg border border-slate-200 p-1.5">
                {f.logo ? <img src={image(f.logo)} alt="" loading="lazy" className="max-h-full max-w-full object-contain" /> : <span className="text-center text-[11px] leading-tight text-slate-500">Pas de logo</span>}
              </span>
              <div className="min-w-[160px] flex-1">
                <p className="text-[14px] font-semibold text-slate-900">{f.nom_affiche || f.nom}</p>
                <p className="text-[12.5px] text-slate-500">{f.type} · {STATUTS[f.statut] || f.statut}</p>
                {f.en_ligne && !f.visible ? <p className="text-[12.5px] text-amber-700">Non visible pour l&apos;instant. {f.blocage}</p> : null}
              </div>
              <Button size="small" onClick={() => setOuverte(f)}>Modifier</Button>
              <label className="flex w-[132px] items-center whitespace-nowrap gap-2 text-[13px] text-slate-700">
                <Switch aria-label={`Afficher ${f.nom_affiche || f.nom} sur le site`} checked={f.en_ligne} loading={enCours === f.cle} disabled={f.statut !== "active" && !f.en_ligne} onChange={(v) => basculer(f, v)} />
                {f.visible ? "En ligne" : "Hors ligne"}
              </label>
            </li>
          ))}
        </ul>
      )}
      <Drawer open={!!ouverte} onClose={() => setOuverte(null)} width={520} title={ouverte?.nom} destroyOnClose>
        {ouverte ? <FormulaireVitrine key={ouverte.cle} fiche={ouverte} token={token!} onFini={() => { setOuverte(null); qc.invalidateQueries("partenaires-vitrine"); }} /> : null}
      </Drawer>
    </div>
  );
}
