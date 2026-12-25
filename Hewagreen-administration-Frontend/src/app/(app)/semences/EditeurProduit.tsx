"use client";

import { Button, Drawer, Input, Modal, Popconfirm, Select, Spin, message } from "antd";
import { ReactNode, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "react-query";
import { Check, FlaskConical, ImagePlus, Plus, Sprout, Trash2, X } from "lucide-react";
import { _ajouterImage, _basculerVente, _enregistrerProduit, _produit, _references, _retirerImage, _supprimerProduit, Categorie, Famille, Produit, ProduitDetail, SectionFiche } from "@/controller/tanstack/intrants/intrants.service";
import { CLE, norm, photo, useAction } from "./commun";

const anneau = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600";
const VIDE = { nom: "", id_categorie: undefined as number | undefined, code: "", type_variete: "", resume: "", source: "", matiere_active: "", classe_toxicite: undefined as string | undefined, numero_homologation: "", homologation_expire_le: "", fiche: [] as SectionFiche[] };
type Brouillon = typeof VIDE;
const versBrouillon = (p: ProduitDetail): Brouillon => ({ nom: p.nom, id_categorie: p.id_categorie, code: p.code || "", type_variete: p.type_variete || "", resume: p.resume || "", source: p.source || "", matiere_active: p.matiere_active || "", classe_toxicite: p.classe_toxicite || undefined, numero_homologation: p.numero_homologation || "", homologation_expire_le: p.homologation_expire_le || "", fiche: p.fiche });
const FAMILLES: { cle: Famille; nom: string; aide: string; Icone: any }[] = [
  { cle: "semence", nom: "Semence", aide: "Variété de maïs, riz, haricot, manioc…", Icone: Sprout },
  { cle: "phyto", nom: "Produit phytosanitaire", aide: "Fongicide, insecticide, herbicide…", Icone: FlaskConical },
];
const EXEMPLES: Record<string, string> = { "Milieu contrôlé": "Ex. 3.000-4.000 kg/ha", "Milieu réel": "Ex. 2.000-2.500 kg/ha", "Durée semis-floraison": "Ex. 55-60 jours", "Durée semis-maturité (cycle)": "Ex. 110-120 jours", "Poids de 1000 graines": "Ex. 290 grammes" };
const INTERDITES = ["Ia", "Ib"]; // comme TOXICITE_INTERDITE (helper.intrants.ts)
const estAires = (titre: string) => /^aires? /i.test(titre);

const lire = (fiche: SectionFiche[], ...labels: string[]) => {
  const noms = labels.map(norm);
  for (const s of fiche) for (const l of s.lignes) if (noms.includes(norm(l.label.trim())) && l.valeur.trim()) return l.valeur.trim();
  return "";
};
/** Résumé tiré de la fiche, écrit comme ceux du catalogue importé (migrate-intrants.js, phytosanitaires.js). */
const resumeDe = (fiche: SectionFiche[], famille?: Famille) => {
  if (famille === "phyto") {
    const mode = lire(fiche, "Mode d'action").split(" (")[0], cible = lire(fiche, "Maladies, ravageurs ou herbes visés");
    return [mode && `${mode}.`, cible && `Cible : ${cible.charAt(0).toLowerCase()}${cible.slice(1)}.`].filter(Boolean).join(" ").slice(0, 400);
  }
  const cycle = lire(fiche, "Durée semis-maturité (cycle)", "Durée à la maturité", "Cycle végétatif", "Cycle cultural"), rendement = lire(fiche, "Milieu contrôlé", "Rendement moyen"), regime = lire(fiche, "Poids du régime");
  return [cycle && `Cycle ${cycle}`, rendement ? `${rendement} en milieu contrôlé` : regime && `régime de ${regime}`].filter(Boolean).join(" · ").slice(0, 400);
};

const Bloc = ({ titre, aide, extra, children }: { titre: string; aide?: ReactNode; extra?: ReactNode; children: ReactNode }) => (
  <section>
    <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
      <div><h3 className="text-[15.5px] font-bold text-slate-900">{titre}</h3>{aide ? <p className="mt-0.5 max-w-xl text-[13px] text-slate-500">{aide}</p> : null}</div>
      {extra}
    </div>
    {children}
  </section>
);
const Champ = ({ label, aide, children, className = "" }: { label: string; aide?: ReactNode; children: ReactNode; className?: string }) => (
  <div className={className}><label className="block"><span className="mb-1.5 block text-[13px] font-semibold text-slate-700">{label}</span>{children}</label>{aide ? <div className="mt-1.5 text-[12.5px] text-slate-500">{aide}</div> : null}</div>
);

/** La carte telle que les clients la verront (CarteProduit.tsx de l'e-commerce). */
function Apercu({ f, famille, categorie, image }: { f: Brouillon; famille?: Famille; categorie?: string; image?: string }) {
  const Icone = famille === "phyto" ? FlaskConical : Sprout;
  return (
    <div className="mx-auto w-full max-w-[250px] overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
      <div className={`grid aspect-[4/3] place-items-center overflow-hidden ${famille === "phyto" ? "bg-sky-50 text-sky-300" : "bg-emerald-50 text-emerald-300"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {image ? <img src={image} alt="" className="h-full w-full object-cover" /> : <Icone className="h-14 w-14" strokeWidth={1.4} />}
      </div>
      <div className="p-4">
        <p className="text-[12.5px] font-medium text-slate-500">{categorie || "Catégorie"}</p>
        <p className={`mt-0.5 break-words text-[15.5px] font-bold leading-snug ${f.nom.trim() ? "text-slate-900" : "text-slate-400"}`}>{f.nom.trim() || "Nom du produit"}</p>
        {f.resume.trim() ? <p className="mt-1.5 line-clamp-3 break-words text-[13px] leading-relaxed text-slate-600">{f.resume}</p> : null}
        <p className="pt-3 text-[13px] font-medium text-slate-500">Pas encore en stock</p>
      </div>
    </div>
  );
}

/** Fiche d'un produit : type, identité, photos et fiche technique, avec l'aperçu du site et ce qui manque pour vendre. */
export default function EditeurProduit({ token, id, categories, produits, onFermer, onCree }: { token: string; id: number | "nouveau" | null; categories: Categorie[]; produits: Produit[]; onFermer: () => void; onCree: (id: number) => void }) {
  const qc = useQueryClient();
  const existant = typeof id === "number" ? id : null;
  const { data: p, error } = useQuery([CLE, "produit", existant], () => _produit(existant!, token), { enabled: !!existant });
  const { data: refs } = useQuery("semences-references", () => _references(token), { staleTime: 600000 });
  const [f, setF] = useState<Brouillon>(VIDE);
  const [type, setType] = useState<Famille | undefined>();
  const [attente, setAttente] = useState<{ fichier: File; url: string }[]>([]); // photos choisies avant le premier enregistrement
  const [modifie, setModifie] = useState(false);
  const [envoi, setEnvoi] = useState<"" | "simple" | "vente">("");
  const [survol, setSurvol] = useState(false);
  const action = useAction();
  const fichier = useRef<HTMLInputElement>(null);
  const charge = useRef<number | "nouveau" | null>(null);
  const urls = useRef<string[]>([]);

  const vider = () => { urls.current.forEach((u) => URL.revokeObjectURL(u)); urls.current = []; setAttente([]); };
  // Le brouillon n'est remplacé qu'à l'ouverture : ajouter une photo ne doit pas effacer une saisie en cours.
  useEffect(() => {
    if (id === null) { charge.current = null; setF(VIDE); setType(undefined); setModifie(false); vider(); return; }
    if (charge.current === id) return;
    if (id === "nouveau") { charge.current = id; setF(VIDE); setType(undefined); setModifie(false); vider(); }
    else if (p?.id === id) { charge.current = id; setF(versBrouillon(p)); setType(p.famille); setModifie(false); vider(); }
  }, [id, p]);

  const famille = type;
  const categorie = categories.find((c) => c.id === f.id_categorie);
  const modele = famille ? refs?.modeles_fiche[famille] || [] : [];
  const connus = new Set(modele.flatMap(([, l]) => l.filter(Boolean).map(norm)));
  const obligatoires = refs?.lignes_phyto_obligatoires || [];
  const estRequis = (label: string) => famille === "phyto" && obligatoires.some((l) => norm(l) === norm(label.trim()));
  const maxPhotos = refs?.max_images || 3;
  const photos = [...(existant ? (p?.images || []).map((i) => ({ cle: i, url: photo(i) })) : attente.map((a) => ({ cle: a.url, url: a.url })))];

  /** Tant que le résumé n'a pas été écrit à la main, il suit la fiche technique. */
  const maj = (v: Partial<Brouillon>) => {
    setF((x) => ({ ...x, ...v, ...(v.fiche && x.resume === resumeDe(x.fiche, famille) ? { resume: resumeDe(v.fiche, famille) } : {}) }));
    setModifie(true);
  };
  const majSection = (i: number, v: Partial<SectionFiche>) => maj({ fiche: f.fiche.map((s, k) => (k === i ? { ...s, ...v } : s)) });
  const majLigne = (i: number, j: number, v: { label?: string; valeur?: string }) => majSection(i, { lignes: f.fiche[i].lignes.map((l, k) => (k === j ? { ...l, ...v } : l)) });
  /** Ajoute les sections et lignes du modèle qui manquent, sans toucher à ce qui est rempli. */
  const completer = (fam: Famille, fiche: SectionFiche[]) => {
    const deja = new Set(fiche.flatMap((s) => s.lignes.map((l) => l.label.toLowerCase())));
    const r = fiche.map((s) => ({ ...s, lignes: [...s.lignes] }));
    (refs?.modeles_fiche[fam] || []).forEach(([titre, labels]) => {
      let s = r.find((x) => x.titre.toLowerCase() === titre.toLowerCase());
      const manque = labels.filter((l) => (l ? !deja.has(l.toLowerCase()) : !s));
      if (!manque.length) return;
      if (!s) { s = { titre, lignes: [] }; r.push(s); }
      s.lignes.push(...manque.map((label) => ({ label, valeur: "" })));
    });
    return r;
  };
  const choisirType = (t: Famille) => {
    if (t === type) return;
    const appliquer = () => { setType(t); setF((x) => ({ ...x, id_categorie: undefined, resume: "", fiche: completer(t, []) })); setModifie(true); };
    if (f.fiche.some((s) => s.lignes.some((l) => l.valeur.trim()))) Modal.confirm({ title: "Changer de type de produit ?", content: "La fiche technique déjà remplie sera effacée.", okText: "Changer", cancelText: "Garder", onOk: appliquer });
    else appliquer();
  };
  const recevoir = (liste: File[]) => {
    const images = liste.filter((x) => x.type.startsWith("image/"));
    if (images.length < liste.length) message.error("Choisissez des images JPG, PNG ou WebP.");
    const place = maxPhotos - photos.length, prises = images.slice(0, Math.max(0, place));
    if (images.length > place) message.warning(`${maxPhotos} photos au plus par produit.`);
    if (!prises.length) return;
    if (existant) action.mutate(async () => { for (const x of prises) await _ajouterImage(existant, x, token); return prises.length > 1 ? "Photos ajoutées." : "Photo ajoutée."; });
    else { const n = prises.map((x) => ({ fichier: x, url: URL.createObjectURL(x) })); urls.current.push(...n.map((x) => x.url)); setAttente((a) => [...a, ...n]); setModifie(true); }
  };

  /* Mêmes règles que normaliserIntrant et raisonNonVendable (helper.intrants.ts) ; le serveur reste le seul juge. */
  const remplie = f.fiche.some((s) => s.titre.trim() && s.lignes.some((l) => l.valeur.trim()));
  const aujourdhui = new Date().toLocaleDateString("en-CA");
  const etapes: { l: string; ok: boolean; cible: string; enregistrer?: boolean }[] = !famille ? [] : [
    { l: "Catégorie", ok: Boolean(f.id_categorie), cible: "categorie", enregistrer: true },
    { l: "Nom", ok: f.nom.trim().length >= 2, cible: "nom", enregistrer: true },
    ...(famille === "phyto" ? [
      { l: "Matière active", ok: Boolean(f.matiere_active.trim()), cible: "matiere", enregistrer: true },
      { l: INTERDITES.includes(f.classe_toxicite || "") ? `Classe ${f.classe_toxicite} : trop dangereux pour la vente en ligne` : "Classe de danger (OMS)", ok: Boolean(f.classe_toxicite) && !INTERDITES.includes(f.classe_toxicite!), cible: "classe" },
      { l: "Numéro d'homologation", ok: Boolean(f.numero_homologation.trim()), cible: "homologation" },
      ...(f.homologation_expire_le && f.homologation_expire_le < aujourdhui ? [{ l: "Homologation expirée", ok: false, cible: "expiration" }] : []),
      ...obligatoires.map((l) => ({ l, ok: Boolean(lire(f.fiche, l)), cible: `ligne-${norm(l)}` })),
    ] : [{ l: "Fiche technique", ok: remplie, cible: "fiche" }]),
  ];
  const manqueVente = etapes.filter((e) => !e.ok), manqueSaisie = etapes.filter((e) => !e.ok && e.enregistrer);
  const enregistrable = Boolean(famille) && !manqueSaisie.length;
  const conseils = !famille ? [] : [{ l: "Une photo", ok: photos.length > 0, cible: "photos" }, ...(famille === "semence" ? [{ l: "Les aires de culture", ok: f.fiche.some((s) => estAires(s.titre) && s.lignes.some((l) => l.valeur.trim())), cible: "aires" }] : [])];
  const allerA = (cible: string) => {
    const trouver = () => document.querySelector<HTMLElement>(`[data-cible="${CSS.escape(cible)}"]`);
    const montrer = () => { const e = trouver(); if (!e) return; e.scrollIntoView({ behavior: "smooth", block: "center" }); (e.matches("input,textarea,button") ? e : e.querySelector<HTMLElement>("input:not([type=file]),textarea,button"))?.focus({ preventScroll: true }); };
    if (!trouver() && famille) { maj({ fiche: completer(famille, f.fiche) }); setTimeout(montrer, 80); } else montrer();
  };
  const doublon = f.nom.trim().length >= 2 ? produits.find((x) => x.id !== existant && x.id_categorie === f.id_categorie && norm(x.nom).trim() === norm(f.nom).trim()) : undefined;

  const fermer = () => { if (envoi) return; if (!modifie) onFermer(); else Modal.confirm({ title: "Fermer sans enregistrer ?", content: "Vos modifications seront perdues.", okText: "Fermer sans enregistrer", okButtonProps: { danger: true }, cancelText: "Continuer la saisie", onOk: onFermer }); };
  const enregistrer = async (vendre: boolean) => {
    setEnvoi(vendre ? "vente" : "simple");
    try {
      const x = await _enregistrerProduit({ ...f, id: existant || undefined, homologation_expire_le: f.homologation_expire_le || null }, token);
      setModifie(false);
      // La fiche existe : une photo ou une mise en vente refusée ne doit pas faire croire à un échec complet, ni créer un doublon.
      const soucis: string[] = [];
      for (const a of attente) { try { await _ajouterImage(x.id, a.fichier, token); } catch (e: any) { soucis.push(`Photo « ${a.fichier.name} » : ${e.message}`); } }
      let enVente = x.en_vente;
      if (vendre) { try { await _basculerVente([x.id], true, token); enVente = true; } catch (e: any) { soucis.push(e.message); } }
      if (soucis.length) message.warning(`Fiche enregistrée, mais : ${soucis.join(" ")}`, 8);
      else message.success(enVente ? `${x.nom} est enregistré et en vente.` : x.blocage ? `Enregistré. Pas encore vendable : ${x.blocage}` : "Fiche enregistrée.", 5);
      if (existant) setF(versBrouillon(x)); else charge.current = null;
      await qc.invalidateQueries(CLE);
      if (vendre && !soucis.length) onFermer(); else if (!existant) onCree(x.id);
    } catch (e: any) { message.error(e.message, 6); } finally { setEnvoi(""); }
  };
  const pret = id === "nouveau" || charge.current === id;
  const phrase = !famille ? "Choisissez d'abord le type de produit." : manqueSaisie.length ? `Pour enregistrer : ${manqueSaisie.map((e) => e.l.toLowerCase()).join(", ")}.` : modifie ? "Modifications non enregistrées." : "Tout est enregistré.";

  return (
    <Drawer open={id !== null} onClose={fermer} width="min(1160px, 100vw)" styles={{ body: { padding: 0 }, footer: { padding: "12px 24px" } }}
      title={existant ? p?.nom || "Fiche" : "Nouveau produit"}
      extra={existant && p && !p.en_vente ? <Popconfirm title={`Supprimer ${p.nom} ?`} description="La fiche ne sera plus proposée." okText="Supprimer" cancelText="Annuler" onConfirm={() => action.mutate(() => _supprimerProduit(existant, token), { onSuccess: onFermer })}><Button danger type="text" icon={<Trash2 className="inline h-4 w-4" />}>Supprimer</Button></Popconfirm> : null}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
          <p className="mr-auto text-[13px] text-slate-600" aria-live="polite">{phrase}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="large" type={p?.en_vente && existant ? "primary" : "default"} loading={envoi === "simple"} disabled={!modifie || !enregistrable || Boolean(envoi)} onClick={() => enregistrer(false)}>Enregistrer</Button>
            {existant && p?.en_vente ? null : <Button size="large" type="primary" loading={envoi === "vente"} disabled={!enregistrable || manqueVente.length > 0 || Boolean(envoi)} onClick={() => enregistrer(true)}>Enregistrer et mettre en vente</Button>}
          </div>
        </div>}>
      {error ? <p className="p-6 font-semibold text-rose-700">{(error as Error).message}</p> : !pret || !refs ? <div className="grid h-64 place-items-center"><Spin /></div> : (
        <div className="lg:grid lg:min-h-full lg:grid-cols-[minmax(0,1fr),320px]">
          <div className="min-w-0 space-y-9 p-5 sm:p-7">
            {existant ? null : (
              <Bloc titre="Que voulez-vous ajouter ?">
                <div className="grid gap-3 sm:grid-cols-2">
                  {FAMILLES.map(({ cle, nom, aide, Icone }) => (
                    <button key={cle} type="button" aria-pressed={type === cle} onClick={() => choisirType(cle)} className={`flex items-center gap-4 rounded-2xl border p-4 text-left transition-colors ${anneau} ${type === cle ? "border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600" : "border-slate-200 hover:border-emerald-500 hover:bg-slate-50"}`}>
                      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${type === cle ? "bg-emerald-700 text-white" : "bg-slate-100 text-slate-600"}`}><Icone className="h-6 w-6" strokeWidth={1.7} /></span>
                      <span className="min-w-0"><span className="block text-[15px] font-bold text-slate-900">{nom}</span><span className="block text-[13px] text-slate-500">{aide}</span></span>
                    </button>
                  ))}
                </div>
              </Bloc>
            )}

            {famille ? (
              <>
                <Bloc titre={famille === "semence" ? "Culture" : "Catégorie"}>
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Catégorie du produit" data-cible="categorie">
                    {categories.filter((c) => c.famille === famille).map((c) => (
                      <button key={c.id} type="button" aria-pressed={f.id_categorie === c.id} onClick={() => maj({ id_categorie: c.id })} className={`rounded-full border px-3.5 py-1.5 text-[13.5px] font-semibold transition-colors ${anneau} ${f.id_categorie === c.id ? "border-emerald-700 bg-emerald-700 text-white" : "border-slate-200 text-slate-700 hover:border-emerald-600 hover:text-emerald-800"}`}>{c.nom}</button>
                    ))}
                  </div>
                </Bloc>

                <Bloc titre="Identité">
                  <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                    <Champ label="Nom" className="sm:col-span-2" aide={doublon ? <span className="font-medium text-amber-700">{doublon.nom} existe déjà dans {doublon.categorie}. Vérifiez avant de créer une deuxième fiche.</span> : null}><Input size="large" data-cible="nom" value={f.nom} maxLength={140} placeholder={famille === "semence" ? "Nom de la variété, sans la culture" : "Nom écrit sur l'étiquette"} onChange={(e) => maj({ nom: e.target.value })} /></Champ>
                    {famille === "phyto" ? (
                      <>
                        <Champ label="Matière active"><Input size="large" data-cible="matiere" value={f.matiere_active} maxLength={200} onChange={(e) => maj({ matiere_active: e.target.value })} /></Champ>
                        <Champ label="Classe de danger (OMS)"><div data-cible="classe"><Select size="large" className="w-full" aria-label="Classe de danger (OMS)" placeholder="Choisir" status={INTERDITES.includes(f.classe_toxicite || "") ? "error" : undefined} value={f.classe_toxicite} onChange={(classe_toxicite) => maj({ classe_toxicite })} options={Object.entries(refs.classes_toxicite).map(([value, label]) => ({ value, label }))} /></div></Champ>
                        <Champ label="Numéro d'homologation en RDC"><Input size="large" data-cible="homologation" value={f.numero_homologation} maxLength={80} onChange={(e) => maj({ numero_homologation: e.target.value })} /></Champ>
                        <Champ label="Homologation valable jusqu'au"><Input size="large" type="date" data-cible="expiration" value={f.homologation_expire_le} onChange={(e) => maj({ homologation_expire_le: e.target.value })} /></Champ>
                      </>
                    ) : (
                      <>
                        <Champ label="Code de la variété (facultatif)"><Input size="large" value={f.code} maxLength={80} onChange={(e) => maj({ code: e.target.value })} /></Champ>
                        <Champ label="Type de variété (facultatif)"><Input size="large" value={f.type_variete} maxLength={120} placeholder="Ex. Variété composite" onChange={(e) => maj({ type_variete: e.target.value })} /></Champ>
                      </>
                    )}
                  </div>
                </Bloc>

                <Bloc titre="Photos" aide={`${maxPhotos} au plus. La première est celle du catalogue.`}>
                  <div data-cible="photos" className="flex flex-wrap gap-3">
                    {photos.map((x, i) => (
                      <span key={x.cle} className="relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={x.url} alt={`Photo ${i + 1}`} className="h-32 w-40 rounded-xl object-cover ring-1 ring-slate-200" />
                        {existant ? <Popconfirm title="Retirer cette photo ?" okText="Retirer" cancelText="Annuler" onConfirm={() => action.mutate(() => _retirerImage(existant, x.cle, token).then(() => "Photo retirée."))}><button type="button" aria-label={`Retirer la photo ${i + 1}`} className={`absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-white text-rose-600 shadow ${anneau}`}><X className="h-4 w-4" /></button></Popconfirm>
                          : <button type="button" aria-label={`Retirer la photo ${i + 1}`} onClick={() => setAttente((a) => a.filter((y) => y.url !== x.cle))} className={`absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-white text-rose-600 shadow ${anneau}`}><X className="h-4 w-4" /></button>}
                      </span>
                    ))}
                    {photos.length < maxPhotos ? (
                      <button type="button" disabled={action.isLoading} onClick={() => fichier.current?.click()} onDragOver={(e) => { e.preventDefault(); setSurvol(true); }} onDragLeave={() => setSurvol(false)} onDrop={(e) => { e.preventDefault(); setSurvol(false); recevoir(Array.from(e.dataTransfer.files)); }}
                        className={`grid h-32 place-items-center rounded-xl border-2 border-dashed px-6 text-[13px] text-slate-600 transition-colors ${anneau} ${photos.length ? "w-40" : "w-full"} ${survol ? "border-emerald-600 bg-emerald-50" : "border-slate-300 hover:border-emerald-600 hover:bg-emerald-50"}`}>
                        <span className="grid place-items-center gap-1.5"><ImagePlus className="h-6 w-6 text-emerald-700" strokeWidth={1.7} /><b className="font-semibold text-slate-900">{action.isLoading ? "Envoi…" : "Ajouter une photo"}</b>{photos.length ? null : <span>Cliquez, ou déposez vos images ici</span>}</span>
                      </button>
                    ) : null}
                    <input ref={fichier} type="file" multiple accept="image/jpeg,image/png,image/webp" aria-label="Fichiers des photos" style={{ display: "none" }} onChange={(e) => { const x = Array.from(e.target.files || []); e.target.value = ""; if (x.length) recevoir(x); }} />
                  </div>
                </Bloc>

                <Bloc titre="Fiche technique" aide={famille === "phyto" ? "Recopiez l'étiquette du produit homologué. Les lignes marquées * sont obligatoires pour vendre." : "Remplissez ce que vous savez : une ligne laissée vide n'est pas affichée aux clients."}
                  extra={completer(famille, f.fiche).flatMap((s) => s.lignes).length > f.fiche.flatMap((s) => s.lignes).length ? <Button size="small" onClick={() => maj({ fiche: completer(famille, f.fiche) })}>Ajouter les lignes du modèle</Button> : null}>
                  <div className="space-y-4" data-cible="fiche">
                    {f.fiche.map((s, i) => (
                      <div key={i} className="group/section rounded-2xl border border-slate-200" data-cible={estAires(s.titre) ? "aires" : undefined}>
                        <div className="flex items-center gap-2 rounded-t-2xl border-b border-slate-200 bg-slate-50 px-3 py-1.5">
                          <Input variant="borderless" value={s.titre} maxLength={80} placeholder="Titre de la section" aria-label="Titre de la section" status={!s.titre.trim() && s.lignes.some((l) => l.valeur.trim()) ? "error" : undefined} className="!text-[14px] !font-bold !text-slate-900" onChange={(e) => majSection(i, { titre: e.target.value })} />
                          <Popconfirm title={`Supprimer la section${s.titre ? ` ${s.titre}` : ""} ?`} okText="Supprimer" cancelText="Annuler" onConfirm={() => maj({ fiche: f.fiche.filter((_, k) => k !== i) })}><Button type="text" aria-label={`Supprimer la section ${s.titre}`} icon={<Trash2 className="inline h-4 w-4 text-slate-400" />} /></Popconfirm>
                        </div>
                        {!s.titre.trim() && s.lignes.some((l) => l.valeur.trim()) ? <p className="px-4 pt-2 text-[12.5px] font-medium text-rose-700">Donnez un titre à cette section, sinon elle ne sera pas enregistrée.</p> : null}
                        <div className="divide-y divide-slate-100 px-4">
                          {s.lignes.map((l, j) => {
                            const requis = estRequis(l.label), seul = s.lignes.length === 1 && !l.label;
                            return (
                              <div key={j} className={`grid items-start gap-x-3 gap-y-1 py-2.5 ${seul ? "grid-cols-[minmax(0,1fr),32px]" : "grid-cols-[minmax(0,1fr),32px] sm:grid-cols-[210px,minmax(0,1fr),32px]"}`} data-cible={requis ? `ligne-${norm(l.label.trim())}` : undefined}>
                                {seul ? null : connus.has(norm(l.label)) ? <span className="col-span-2 pt-1 text-[13px] font-medium text-slate-700 sm:col-span-1">{l.label}{requis ? <span className="font-bold text-rose-600" title="Obligatoire pour vendre"> *</span> : null}</span>
                                  : <Input.TextArea variant="borderless" autoSize value={l.label} maxLength={120} placeholder="Libellé (facultatif)" aria-label="Libellé" className="col-span-2 !-ml-1 !px-1 !text-[13px] !font-medium !text-slate-700 hover:!bg-slate-50 sm:col-span-1" onChange={(e) => majLigne(i, j, { label: e.target.value })} />}
                                <Input.TextArea autoSize={{ minRows: seul ? 2 : 1, maxRows: 8 }} value={l.valeur} maxLength={1500} aria-label={l.label || s.titre || "Texte"} placeholder={EXEMPLES[l.label]} status={requis && !l.valeur.trim() ? "warning" : undefined} onChange={(e) => majLigne(i, j, { valeur: e.target.value })} />
                                <Button type="text" aria-label={`Retirer la ligne ${l.label}`} icon={<X className="inline h-4 w-4 text-slate-400" />} onClick={() => majSection(i, { lignes: s.lignes.filter((_, k) => k !== j) })} />
                              </div>
                            );
                          })}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 px-4 pb-3 pt-1">
                          {estAires(s.titre) ? (
                            <Select showSearch optionFilterProp="label" value={null} className="w-full max-w-[330px]" placeholder="Ajouter une province ou une altitude" aria-label="Ajouter une province ou une altitude"
                              onChange={(v: any) => { const lignes = s.lignes.length ? s.lignes : [{ label: "", valeur: "" }], t = lignes[0].valeur.trim().replace(/[\s.,;]+$/, ""); majSection(i, { lignes: lignes.map((l, k) => (k ? l : { ...l, valeur: t ? `${t}, ${v}` : v })) }); }}
                              options={[{ label: "Provinces", options: Object.values(refs.provinces_culture).map((l) => ({ value: l, label: l })) }, { label: "Altitude", options: Object.entries(refs.altitudes).map(([k, l]) => ({ value: `${k} altitude`, label: l })) }].map((g) => ({ ...g, options: g.options.filter((o) => !norm(`, ${s.lignes[0]?.valeur || ""},`).includes(norm(`, ${o.value},`))) }))} />
                          ) : null}
                          <Button type="link" size="small" className="!px-0 !font-semibold !text-emerald-700" onClick={() => majSection(i, { lignes: [...s.lignes, { label: "", valeur: "" }] })}>Ajouter une ligne</Button>
                        </div>
                      </div>
                    ))}
                    <Button icon={<Plus className="inline h-4 w-4" />} onClick={() => maj({ fiche: [...f.fiche, { titre: "", lignes: [{ label: "", valeur: "" }] }] })}>Ajouter une section</Button>
                  </div>
                </Bloc>

                <Bloc titre="Présentation">
                  <div className="space-y-5">
                    <Champ label="Résumé affiché dans le catalogue" aide={f.resume === resumeDe(f.fiche, famille) ? (famille === "phyto" ? "Se remplit seul avec le mode d'action et la cible de la fiche." : "Se remplit seul avec le cycle et le rendement de la fiche.") : <>Écrit à la main. <button type="button" onClick={() => maj({ resume: resumeDe(f.fiche, famille) })} className={`rounded font-semibold text-emerald-700 hover:underline ${anneau}`}>Reprendre celui de la fiche</button></>}><Input.TextArea autoSize={{ minRows: 2, maxRows: 4 }} value={f.resume} maxLength={400} onChange={(e) => maj({ resume: e.target.value })} /></Champ>
                    <Champ label="Source de la fiche (facultatif)"><Input size="large" value={f.source} maxLength={200} placeholder={famille === "phyto" ? "Ex. Étiquette du fabricant" : "Ex. Catalogue national SENASEM 2019, page 12"} onChange={(e) => maj({ source: e.target.value })} /></Champ>
                  </div>
                </Bloc>
              </>
            ) : null}
          </div>

          <aside className="border-t border-slate-200 bg-slate-50 p-5 sm:p-7 lg:border-l lg:border-t-0">
            <div className="space-y-7 lg:sticky lg:top-7">
              <div>
                <h3 className="mb-3 text-[13.5px] font-bold text-slate-900">Aperçu sur le site</h3>
                <Apercu f={f} famille={famille} categorie={categorie?.nom} image={photos[0]?.url} />
              </div>
              {famille ? (
                <div>
                  <div className="mb-2 flex items-baseline justify-between"><h3 className="text-[13.5px] font-bold text-slate-900">{manqueVente.length ? "Pour vendre" : "Prêt à vendre"}</h3><span className="text-[13px] tabular-nums text-slate-600">{etapes.length - manqueVente.length} sur {etapes.length}</span></div>
                  <ul>
                    {[...etapes, ...conseils.map((c) => ({ ...c, conseil: true }))].map((e: any) => (
                      <li key={e.l}><button type="button" onClick={() => allerA(e.cible)} className={`flex w-full items-start gap-2.5 rounded-lg px-1.5 py-1.5 text-left text-[13px] hover:bg-white ${anneau} ${e.ok ? "text-slate-500" : "font-medium text-slate-900"}`}>
                        <span className={`mt-px grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full ${e.ok ? "bg-emerald-600 text-white" : "border-2 border-slate-300 bg-white"}`}>{e.ok ? <Check className="h-3 w-3" strokeWidth={3} /> : null}</span>
                        <span>{e.l}{e.conseil ? <span className="font-normal text-slate-500"> (conseillé)</span> : null}<span className="sr-only">{e.ok ? " : fait" : " : à faire"}</span></span>
                      </button></li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </aside>
        </div>
      )}
    </Drawer>
  );
}
