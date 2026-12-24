"use client";

import { Button, Drawer, Form, Input, InputNumber, Spin, Switch, message } from "antd";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "react-query";
import { ArrowRight, ExternalLink, Globe, Handshake, ImagePlus, Landmark, Mail, MapPin, Pencil, Phone, Search } from "lucide-react";
import useAuth from "@/controller/hooks/useAuth";
import { baseURL } from "@/controller/api/config/baseUrl";
import { _changerVisibilite, _enregistrerVitrine, _vitrine, FicheVitrine } from "@/controller/tanstack/partenaires/vitrine.service";

/* Choix des banques et partenaires visibles sur l'e-commerce, et de ce qui est montré. */

const SITE = "https://kivugreen.cd/partenaires";
const image = (f: string) => `${baseURL}/${f.replace(/^\/+/, "")}`;
const norm = (s?: string | null) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const nomDe = (f: FicheVitrine) => f.nom_affiche || f.nom;
const CHAMPS = ["nom_affiche", "presentation", "site_web", "phone_public", "email_public", "adresse", "position"] as const;
const MAX_LOGO = 5 * 1024 * 1024;
const SUR_ACCUEIL = 10; // limite du bandeau de l'e-commerce (BandeauPartenaires.tsx)
const anneau = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600";

/** Fichier accepté, ou null après avoir dit pourquoi. */
const verifierLogo = (f?: File | null): File | null => {
  if (!f) return null;
  if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) { message.error("Choisissez une image PNG, JPG ou WebP."); return null; }
  if (f.size > MAX_LOGO) { message.error("Le logo dépasse 5 Mo."); return null; }
  return f;
};

/** Emplacement du logo : clic ou dépôt d'un fichier. */
function ZoneLogo({ src, nom, onFichier, className }: { src: string | null; nom: string; onFichier: (f: File) => void; className: string }) {
  const champ = useRef<HTMLInputElement>(null);
  const [survol, setSurvol] = useState(false);
  const recevoir = (f?: File | null) => { const ok = verifierLogo(f); if (ok) onFichier(ok); };
  return (
    <>
      {/* style et non classe : antd force display:block sur les champs fichier d'un formulaire. */}
      <input ref={champ} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: "none" }} aria-label={`Fichier du logo de ${nom}`} onChange={(e) => { recevoir(e.target.files?.[0]); e.target.value = ""; }} />
      <button type="button" onClick={() => champ.current?.click()} aria-label={`${src ? "Changer" : "Ajouter"} le logo de ${nom}`}
        onDragOver={(e) => { e.preventDefault(); setSurvol(true); }} onDragLeave={() => setSurvol(false)} onDrop={(e) => { e.preventDefault(); setSurvol(false); recevoir(e.dataTransfer.files?.[0]); }}
        className={`group relative flex w-full items-center justify-center overflow-hidden transition-colors ${anneau} ${className} ${survol ? "bg-emerald-50 ring-2 ring-inset ring-emerald-500" : src ? "bg-white" : "bg-slate-50 hover:bg-emerald-50"}`}>
        {src ? (
          <>
            <img src={src} alt={`Logo ${nom}`} className="max-h-full max-w-full object-contain" />
            <span className="absolute inset-x-0 bottom-0 bg-slate-900/75 py-1 text-[12px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">Changer le logo</span>
          </>
        ) : (
          <span className="flex flex-col items-center gap-1.5 text-slate-500 group-hover:text-emerald-700">
            <ImagePlus className="h-6 w-6" strokeWidth={1.6} />
            <span className="text-[13px] font-semibold">Ajouter le logo</span>
          </span>
        )}
      </button>
    </>
  );
}

/** La fiche telle que la voient les visiteurs (app/partenaires de l'e-commerce). */
function ApercuPublic({ v, type, src }: { v: any; type: string; src: string | null }) {
  const contacts: [any, string][] = ([[MapPin, v.adresse], [Phone, v.phone_public], [Mail, v.email_public], [Globe, String(v.site_web || "").replace(/^https?:\/\//i, "").replace(/^www\./, "").split("/")[0]]] as [any, string][]).filter(([, t]) => t);
  return (
    <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
      <div className="flex h-16 items-center">{src ? <img src={src} alt="" className="max-h-full max-w-[180px] object-contain" /> : <span className="flex h-full w-32 items-center justify-center rounded-lg bg-slate-100 text-[12px] text-slate-500">Logo</span>}</div>
      <p className="mt-4 break-words text-[16px] font-bold leading-snug text-slate-900">{v.nom_affiche || "Nom du partenaire"}</p>
      <p className="text-[12.5px] text-slate-500">{type}</p>
      {v.presentation ? <p className="mt-2.5 whitespace-pre-line break-words text-[13px] leading-relaxed text-slate-600">{v.presentation}</p> : null}
      {contacts.length ? <ul className="mt-3.5 space-y-1.5 border-t border-slate-100 pt-3.5 text-[13px] text-slate-700">{contacts.map(([Icone, t]) => <li key={t} className="flex items-start gap-2"><Icone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" /><span className="min-w-0 break-all">{t}</span></li>)}</ul> : null}
    </div>
  );
}

function FormulaireVitrine({ fiche, logoDepose, token, onFini }: { fiche: FicheVitrine; logoDepose: File | null; token: string; onFini: () => void }) {
  const [form] = Form.useForm();
  const initiales = { ...fiche, nom_affiche: nomDe(fiche), presentation: fiche.nom_affiche ? fiche.presentation : fiche.description };
  const [valeurs, setValeurs] = useState<any>(initiales);
  const [logo, setLogo] = useState<File | null>(logoDepose);
  const [apercu, setApercu] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  useEffect(() => {
    if (!logo) { setApercu(null); return; }
    const u = URL.createObjectURL(logo);
    setApercu(u);
    return () => URL.revokeObjectURL(u);
  }, [logo]);
  const src = apercu || (fiche.logo ? image(fiche.logo) : null);
  const actif = fiche.statut === "active";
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
  return (
    <Form form={form} layout="vertical" requiredMark={false} onFinish={enregistrer} initialValues={initiales} onValuesChange={(_, v) => setValeurs(v)} className="grid gap-x-8 gap-y-6 md:grid-cols-[minmax(0,1fr),270px]">
      <div className="min-w-0">
        <p className="mb-2 text-[14px]">Logo</p>
        <ZoneLogo src={src} nom={nomDe(fiche)} onFichier={setLogo} className="h-32 rounded-xl border border-dashed border-slate-300 p-4" />
        <p className="mb-5 mt-1.5 text-[12.5px] text-slate-500">Cliquez ou déposez une image PNG, JPG ou WebP, 5 Mo au plus. Un PNG à fond transparent rend le mieux.</p>
        <Form.Item name="nom_affiche" label="Nom affiché" rules={[{ required: true, whitespace: true, message: "Indiquez le nom." }]}><Input maxLength={120} /></Form.Item>
        <Form.Item name="presentation" label="Présentation (facultatif)"><Input.TextArea rows={4} maxLength={600} showCount /></Form.Item>
        <Form.Item name="site_web" label="Site web (facultatif)"><Input maxLength={300} placeholder="www.exemple.cd" /></Form.Item>
        <div className="grid gap-x-3 sm:grid-cols-2">
          <Form.Item name="phone_public" label="Téléphone public (facultatif)"><Input maxLength={20} /></Form.Item>
          <Form.Item name="email_public" label="Email public (facultatif)" rules={[{ type: "email", message: "Email invalide." }]}><Input maxLength={160} /></Form.Item>
        </div>
        <Form.Item name="adresse" label="Adresse ou ville (facultatif)"><Input maxLength={200} /></Form.Item>
        <Form.Item name="position" label="Position (facultatif)" extra="1 s'affiche en premier. Sans position : ordre alphabétique, à la suite." className="!mb-0"><InputNumber min={0} max={999} precision={0} /></Form.Item>
      </div>
      <div className="min-w-0 space-y-4 md:sticky md:top-0 md:self-start">
        <div className="rounded-2xl bg-slate-100 p-3">
          <p className="mb-2 px-1 text-[12.5px] font-semibold text-slate-600">Aperçu sur le site</p>
          <ApercuPublic v={valeurs} type={fiche.type} src={src} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[14px] font-semibold text-slate-900" id="libelle-visible">Visible sur le site</span>
          <Form.Item name="en_ligne" valuePropName="checked" noStyle><Switch aria-labelledby="libelle-visible" disabled={!actif && !fiche.en_ligne} /></Form.Item>
        </div>
        {actif ? null : <p className="text-[12.5px] text-amber-700">Ce partenaire n&apos;est pas actif : validez-le ou réactivez-le d&apos;abord.</p>}
        <Button type="primary" size="large" htmlType="submit" block loading={envoi}>Enregistrer</Button>
      </div>
    </Form>
  );
}

const etatDe = (f: FicheVitrine) =>
  f.visible ? { l: "En ligne", c: "text-emerald-700", p: "bg-emerald-500" }
    : f.logo ? { l: "Prêt à publier", c: "text-sky-700", p: "bg-sky-500" }
      : { l: "Logo manquant", c: "text-slate-500", p: "bg-slate-300" };

function Carte({ f, enCours, onModifier, onBasculer }: { f: FicheVitrine; enCours: boolean; onModifier: (logo?: File) => void; onBasculer: (v: boolean) => void }) {
  const e = etatDe(f);
  const manque = [!f.presentation && "présentation", !(f.site_web || f.phone_public || f.email_public) && "contact"].filter(Boolean).join(" et ");
  return (
    <li className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-white transition-shadow hover:shadow-md ${f.visible ? "border-emerald-300" : "border-slate-200"}`}>
      <ZoneLogo src={f.logo ? image(f.logo) : null} nom={nomDe(f)} onFichier={onModifier} className="h-32 border-b border-slate-100 p-5" />
      <div className="flex flex-1 flex-col p-4">
        <h3 className="break-words text-[15px] font-bold leading-snug text-slate-900">{nomDe(f)}</h3>
        <p className="text-[12.5px] text-slate-500">{f.type}</p>
        {f.logo && manque ? <p className="mt-2 text-[12.5px] text-slate-500">À compléter : {manque}</p> : null}
        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold ${e.c}`}><span className={`h-2 w-2 rounded-full ${e.p}`} />{e.l}</span>
          <span className="flex items-center gap-2">
            <button type="button" onClick={() => onModifier()} aria-label={`Modifier ${nomDe(f)}`} title="Modifier" className={`rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 ${anneau}`}><Pencil className="h-4 w-4" /></button>
            {f.logo ? <Switch aria-label={`Afficher ${nomDe(f)} sur le site`} checked={f.en_ligne} loading={enCours} onChange={onBasculer} /> : null}
          </span>
        </div>
      </div>
    </li>
  );
}

export default function PagePartenairesEnLigne() {
  const { token } = useAuth();
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery<FicheVitrine[], Error>("partenaires-vitrine", () => _vitrine(token!), { enabled: Boolean(token) });
  const [genre, setGenre] = useState("tous");
  const [recherche, setRecherche] = useState("");
  const [ouverte, setOuverte] = useState<{ fiche: FicheVitrine; logo: File | null } | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);

  const { enLigne, affichables, bloques, total } = useMemo(() => {
    const q = norm(recherche.trim());
    const toutes = (data || []).filter((f) => f.statut !== "rejetee" || f.en_ligne);
    const l = toutes.filter((f) => (genre === "tous" || f.genre === genre) && (!q || norm(`${f.nom} ${f.nom_affiche} ${f.type}`).includes(q)));
    const rang = (f: FicheVitrine) => (f.visible ? 0 : f.logo ? 1 : 2);
    return {
      total: { tous: toutes.length, banque: toutes.filter((f) => f.genre === "banque").length, partenaire: toutes.filter((f) => f.genre === "partenaire").length } as Record<string, number>,
      // Même ordre que l'e-commerce (helper.vitrine.ts trier).
      enLigne: toutes.filter((f) => f.visible).sort((a, b) => (a.position ?? 1000) - (b.position ?? 1000) || nomDe(a).localeCompare(nomDe(b), "fr")),
      affichables: l.filter((f) => f.statut === "active").sort((a, b) => rang(a) - rang(b)),
      bloques: l.filter((f) => f.statut !== "active"),
    };
  }, [data, genre, recherche]);

  const basculer = async (f: FicheVitrine, oui: boolean) => {
    setEnCours(f.cle);
    try { await _changerVisibilite(f, oui, token!); message.success(oui ? `${nomDe(f)} est visible sur le site.` : `${nomDe(f)} n'est plus visible sur le site.`); await qc.invalidateQueries("partenaires-vitrine"); }
    catch (e: any) { message.error(e.message, 6); } finally { setEnCours(null); }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold text-slate-900">Partenaires sur le site</h1>
          <p className="max-w-2xl text-[13.5px] text-slate-500">Choisissez les banques et les organisations présentées aux visiteurs de l&apos;e-commerce.</p>
        </div>
        <a href={SITE} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] font-semibold text-slate-700 hover:bg-slate-50 ${anneau}`}><ExternalLink className="h-4 w-4" />Voir la page publique</a>
      </div>

      {!data ? (
        <div className="grid min-h-[260px] place-items-center rounded-2xl border border-slate-200 bg-white p-6 text-center text-[13.5px]">
          {error && !isLoading ? <div><p className="font-semibold text-rose-700">{error.message}</p><Button className="mt-3" onClick={() => refetch()}>Réessayer</Button></div> : <Spin />}
        </div>
      ) : (
        <>
          <section aria-labelledby="titre-apercu" className="rounded-2xl bg-emerald-900 p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 id="titre-apercu" className="text-[15px] font-bold text-white">Ce que voient les visiteurs</h2>
              <p className="text-[13px] text-emerald-100">{enLigne.length ? `${enLigne.length} partenaire${enLigne.length > 1 ? "s" : ""} en ligne${enLigne.length > SUR_ACCUEIL ? `, les ${SUR_ACCUEIL} premiers sur l'accueil` : ""}` : "Section masquée sur l'accueil"}</p>
            </div>
            {enLigne.length ? (
              <ul className="mt-4 flex gap-3 overflow-x-auto pb-1">
                {enLigne.map((f) => (
                  <li key={f.cle} className="w-36 shrink-0">
                    <button type="button" onClick={() => setOuverte({ fiche: f, logo: null })} aria-label={`Modifier la fiche en ligne de ${nomDe(f)}`} className="flex h-full w-full flex-col items-center rounded-xl bg-white p-3 text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-emerald-600">
                      <span className="flex h-12 w-full items-center justify-center"><img src={image(f.logo!)} alt="" className="max-h-full max-w-full object-contain" /></span>
                      <span className="mt-2 line-clamp-2 text-[12.5px] font-semibold leading-snug text-slate-900">{nomDe(f)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 max-w-xl text-[13.5px] leading-relaxed text-emerald-50">Aucun partenaire en ligne. Ajoutez un logo ci-dessous, puis rendez la fiche visible : la section « Nos partenaires » apparaîtra sur le site.</p>}
          </section>

          <div className="flex flex-wrap items-center gap-3">
            <div role="group" aria-label="Type de partenaire" className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
              {[["tous", "Tous"], ["banque", "Banques"], ["partenaire", "Autres partenaires"]].map(([k, l]) => (
                <button key={k} type="button" aria-pressed={genre === k} onClick={() => setGenre(k)} className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-colors ${anneau} ${genre === k ? "bg-white text-emerald-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>{l} <span className="font-normal text-slate-500">{total[k]}</span></button>
              ))}
            </div>
            <Input allowClear size="large" prefix={<Search className="h-4 w-4 text-slate-400" />} placeholder="Rechercher" aria-label="Rechercher un partenaire" value={recherche} onChange={(e) => setRecherche(e.target.value)} className="!w-full sm:!ml-auto sm:!w-72" />
          </div>

          <section aria-labelledby="titre-actifs">
            <h2 id="titre-actifs" className="text-[16px] font-bold text-slate-900">Partenaires actifs</h2>
            {affichables.length ? (
              <ul className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {affichables.map((f) => <Carte key={f.cle} f={f} enCours={enCours === f.cle} onModifier={(logo) => setOuverte({ fiche: f, logo: logo ?? null })} onBasculer={(v) => basculer(f, v)} />)}
              </ul>
            ) : (
              <div className="mt-3 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-8 text-center text-[13.5px] text-slate-600">
                {recherche.trim() ? "Aucun partenaire actif ne correspond à votre recherche." : genre === "partenaire" ? <>Aucun autre partenaire actif. <Link href="/partenaires" className="font-semibold text-emerald-700 hover:underline">Ajouter une organisation</Link></> : <>Aucun partenaire actif. <Link href="/banques" className="font-semibold text-emerald-700 hover:underline">Voir les banques</Link></>}
              </div>
            )}
          </section>

          {bloques.length ? (
            <section aria-labelledby="titre-bloques">
              <h2 id="titre-bloques" className="text-[16px] font-bold text-slate-900">Pas encore affichables <span className="font-normal text-slate-500">{bloques.length}</span></h2>
              <p className="text-[13px] text-slate-500">Leur partenariat doit d&apos;abord être validé ou réactivé.</p>
              <ul className="mt-3 grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {bloques.map((f) => (
                  <li key={f.cle} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">{f.genre === "banque" ? <Landmark className="h-4 w-4" /> : <Handshake className="h-4 w-4" />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[13.5px] font-semibold text-slate-900">{nomDe(f)}</span>
                      <span className="block text-[12.5px] text-slate-500">{f.statut === "en_attente" ? "Demande en attente" : f.statut === "inactive" ? "Désactivé" : "Rejeté"}{f.en_ligne ? ", retiré du site" : ""}</span>
                    </span>
                    <Link href={f.genre === "banque" ? "/banques" : "/partenaires"} aria-label={`Traiter ${nomDe(f)}`} className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-emerald-700 hover:bg-emerald-50 ${anneau}`}>Traiter <ArrowRight className="h-3.5 w-3.5" /></Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}

      <Drawer open={!!ouverte} onClose={() => setOuverte(null)} width={820} styles={{ wrapper: { maxWidth: "100vw" } }} title={ouverte ? nomDe(ouverte.fiche) : ""} destroyOnClose>
        {ouverte ? <FormulaireVitrine key={ouverte.fiche.cle} fiche={ouverte.fiche} logoDepose={ouverte.logo} token={token!} onFini={() => { setOuverte(null); qc.invalidateQueries("partenaires-vitrine"); }} /> : null}
      </Drawer>
    </div>
  );
}
