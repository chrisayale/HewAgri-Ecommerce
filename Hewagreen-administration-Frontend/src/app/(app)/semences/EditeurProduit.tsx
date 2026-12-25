"use client";

import { Button, Drawer, Input, Popconfirm, Select, Spin, message } from "antd";
import { ReactNode, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "react-query";
import { ImagePlus, Plus, Trash2, X } from "lucide-react";
import { _ajouterImage, _enregistrerProduit, _produit, _references, _retirerImage, _supprimerProduit, Categorie, ProduitDetail, SectionFiche } from "@/controller/tanstack/intrants/intrants.service";
import { CLE, photo, useAction } from "./commun";

const Champ = ({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) => <label className={`block text-[12.5px] font-semibold text-slate-600 ${className}`}><span className="mb-1 block">{label}</span>{children}</label>;
const VIDE = { nom: "", id_categorie: undefined as number | undefined, code: "", type_variete: "", resume: "", source: "", matiere_active: "", classe_toxicite: undefined as string | undefined, numero_homologation: "", homologation_expire_le: "", fiche: [] as SectionFiche[] };
type Brouillon = typeof VIDE;
const versBrouillon = (p: ProduitDetail): Brouillon => ({ nom: p.nom, id_categorie: p.id_categorie, code: p.code || "", type_variete: p.type_variete || "", resume: p.resume || "", source: p.source || "", matiere_active: p.matiere_active || "", classe_toxicite: p.classe_toxicite || undefined, numero_homologation: p.numero_homologation || "", homologation_expire_le: p.homologation_expire_le || "", fiche: p.fiche });

/** Fiche d'un produit : identité, photos et fiche technique par sections. */
export default function EditeurProduit({ token, id, categories, onFermer, onCree }: { token: string; id: number | "nouveau" | null; categories: Categorie[]; onFermer: () => void; onCree: (id: number) => void }) {
  const qc = useQueryClient();
  const existant = typeof id === "number" ? id : null;
  const { data: p, error } = useQuery([CLE, "produit", existant], () => _produit(existant!, token), { enabled: !!existant });
  const { data: refs } = useQuery("semences-references", () => _references(token), { staleTime: 600000 });
  const [f, setF] = useState<Brouillon>(VIDE);
  const [modifie, setModifie] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const action = useAction();
  const fichier = useRef<HTMLInputElement>(null);
  const charge = useRef<number | "nouveau" | null>(null);

  // Le brouillon n'est remplacé qu'à l'ouverture : ajouter une photo ne doit pas effacer une saisie en cours.
  useEffect(() => {
    if (id === null) { charge.current = null; setF(VIDE); setModifie(false); return; }
    if (charge.current === id) return;
    if (id === "nouveau") { charge.current = id; setF(VIDE); setModifie(false); }
    else if (p?.id === id) { charge.current = id; setF(versBrouillon(p)); setModifie(false); }
  }, [id, p]);

  const famille = categories.find((c) => c.id === f.id_categorie)?.famille || p?.famille;
  const maj = (v: Partial<Brouillon>) => { setF((x) => ({ ...x, ...v })); setModifie(true); };
  const majSection = (i: number, v: Partial<SectionFiche>) => maj({ fiche: f.fiche.map((s, k) => (k === i ? { ...s, ...v } : s)) });
  const majLigne = (i: number, j: number, v: { label?: string; valeur?: string }) => majSection(i, { lignes: f.fiche[i].lignes.map((l, k) => (k === j ? { ...l, ...v } : l)) });
  /** Ajoute les sections et lignes du modèle qui manquent, sans toucher à ce qui est rempli. */
  const completer = (fam: "semence" | "phyto", fiche: SectionFiche[]) => {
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
  const fermer = () => { if (!modifie || window.confirm("Fermer sans enregistrer vos modifications ?")) onFermer(); };
  const enregistrer = async () => {
    setEnvoi(true);
    try {
      const x = await _enregistrerProduit({ ...f, id: existant || undefined, homologation_expire_le: f.homologation_expire_le || null }, token);
      message.success(x.blocage ? `Enregistré. Pas encore vendable : ${x.blocage}` : "Fiche enregistrée.", 5);
      if (existant) setF(versBrouillon(x)); else charge.current = null;
      setModifie(false);
      await qc.invalidateQueries(CLE);
      if (!existant) onCree(x.id);
    } catch (e: any) { message.error(e.message); } finally { setEnvoi(false); }
  };
  const obligatoires = new Set((refs?.lignes_phyto_obligatoires || []).map((l) => l.toLowerCase()));
  const pret = id === "nouveau" || charge.current === id;

  return (
    <Drawer open={id !== null} onClose={fermer} width={820} title={existant ? p?.nom || "Fiche" : "Nouveau produit"} extra={
      <div className="flex gap-2">
        {existant && p && !p.en_vente ? <Popconfirm title={`Supprimer ${p.nom} ?`} description="La fiche ne sera plus proposée." okText="Supprimer" cancelText="Annuler" onConfirm={() => action.mutate(() => _supprimerProduit(existant, token), { onSuccess: onFermer })}><Button danger>Supprimer</Button></Popconfirm> : null}
        <Button type="primary" loading={envoi} disabled={!modifie || !f.id_categorie || f.nom.trim().length < 2} onClick={enregistrer}>Enregistrer</Button>
      </div>}>
      {error ? <p className="font-semibold text-rose-700">{(error as Error).message}</p> : !pret ? <div className="grid h-48 place-items-center"><Spin /></div> : (
        <div className="space-y-6">
          {p?.blocage && existant ? <p className="rounded-xl bg-amber-50 px-4 py-3 text-[13px] font-medium text-amber-900 ring-1 ring-amber-200">Pas encore vendable. {p.blocage}</p> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Champ label="Nom"><Input value={f.nom} maxLength={140} onChange={(e) => maj({ nom: e.target.value })} /></Champ>
            <Champ label="Catégorie"><Select className="w-full" placeholder="Choisir" value={f.id_categorie} onChange={(id_categorie) => { const c = categories.find((x) => x.id === id_categorie)!; maj({ id_categorie, ...(existant || f.fiche.length ? {} : { fiche: completer(c.famille, []) }) }); }}
              options={(["semence", "phyto"] as const).filter((x) => !existant || x === p?.famille).map((x) => ({ label: x === "semence" ? "Semences" : "Produits phytosanitaires", options: categories.filter((c) => c.famille === x).map((c) => ({ value: c.id, label: c.nom })) }))} /></Champ>
            {famille === "phyto" ? (
              <>
                <Champ label="Matière active"><Input value={f.matiere_active} maxLength={200} onChange={(e) => maj({ matiere_active: e.target.value })} /></Champ>
                <Champ label="Classe de danger (OMS)"><Select className="w-full" placeholder="Choisir" value={f.classe_toxicite} onChange={(classe_toxicite) => maj({ classe_toxicite })} options={Object.entries(refs?.classes_toxicite || {}).map(([value, label]) => ({ value, label }))} /></Champ>
                <Champ label="Numéro d'homologation en RDC"><Input value={f.numero_homologation} maxLength={80} onChange={(e) => maj({ numero_homologation: e.target.value })} /></Champ>
                <Champ label="Homologation valable jusqu'au"><Input type="date" value={f.homologation_expire_le} onChange={(e) => maj({ homologation_expire_le: e.target.value })} /></Champ>
              </>
            ) : (
              <>
                <Champ label="Code de la variété"><Input value={f.code} maxLength={80} onChange={(e) => maj({ code: e.target.value })} /></Champ>
                <Champ label="Type de variété"><Input value={f.type_variete} maxLength={120} onChange={(e) => maj({ type_variete: e.target.value })} /></Champ>
              </>
            )}
            <Champ label="Résumé affiché dans le catalogue" className="sm:col-span-2"><Input.TextArea autoSize={{ minRows: 1, maxRows: 4 }} value={f.resume} maxLength={400} onChange={(e) => maj({ resume: e.target.value })} /></Champ>
            <Champ label="Source de la fiche" className="sm:col-span-2"><Input value={f.source} maxLength={200} onChange={(e) => maj({ source: e.target.value })} /></Champ>
          </div>

          <div>
            <h3 className="mb-2 text-[14px] font-bold text-slate-900">Photos</h3>
            {!existant ? <p className="text-[13px] text-slate-500">Enregistrez le produit pour ajouter ses photos.</p> : (
              <div className="flex flex-wrap gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p?.images.map((i) => <span key={i} className="relative"><img src={photo(i)} alt="" className="h-28 w-28 rounded-xl object-cover" /><Popconfirm title="Retirer cette photo ?" okText="Retirer" cancelText="Annuler" onConfirm={() => action.mutate(() => _retirerImage(existant, i, token))}><button type="button" aria-label="Retirer la photo" className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-white text-rose-600 shadow ring-1 ring-slate-200"><X className="h-3.5 w-3.5" /></button></Popconfirm></span>)}
                {(p?.images.length || 0) < (refs?.max_images || 3) ? <button type="button" disabled={action.isLoading} onClick={() => fichier.current?.click()} className="grid h-28 w-28 place-items-center rounded-xl border-2 border-dashed border-slate-300 text-[12.5px] font-semibold text-slate-600 hover:border-emerald-500 hover:text-emerald-700"><span className="grid place-items-center gap-1"><ImagePlus className="h-5 w-5" />{action.isLoading ? "Envoi…" : "Ajouter"}</span></button> : null}
                <input ref={fichier} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ""; if (x) action.mutate(() => _ajouterImage(existant, x, token)); }} />
              </div>
            )}
          </div>

          {famille ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-[14px] font-bold text-slate-900">Fiche technique</h3><Button size="small" onClick={() => maj({ fiche: completer(famille, f.fiche) })}>Ajouter les lignes du modèle</Button></div>
              {famille === "phyto" ? <p className="text-[13px] text-slate-600">Recopiez l&apos;étiquette du produit homologué. Les lignes marquées d&apos;un astérisque sont obligatoires pour vendre.</p> : null}
              {f.fiche.map((s, i) => (
                <div key={i} className="rounded-xl border border-slate-200 p-3">
                  <div className="mb-2 flex gap-2"><Input value={s.titre} maxLength={80} placeholder="Titre de la section" aria-label="Titre de la section" className="font-semibold" onChange={(e) => majSection(i, { titre: e.target.value })} /><Popconfirm title="Supprimer cette section ?" okText="Supprimer" cancelText="Annuler" onConfirm={() => maj({ fiche: f.fiche.filter((_, k) => k !== i) })}><Button type="text" danger aria-label="Supprimer la section" icon={<Trash2 className="inline h-4 w-4" />} /></Popconfirm></div>
                  <div className="space-y-2">{s.lignes.map((l, j) => {
                    const requis = famille === "phyto" && obligatoires.has(l.label.trim().toLowerCase());
                    return (
                      <div key={j} className="flex items-start gap-2">
                        <Input value={l.label} maxLength={120} placeholder="Sans titre" aria-label="Libellé" className="!w-[310px] shrink-0" suffix={requis ? <span className="text-rose-600" title="Obligatoire pour vendre">*</span> : <span />} onChange={(e) => majLigne(i, j, { label: e.target.value })} />
                        <Input.TextArea autoSize={{ minRows: 1, maxRows: 8 }} value={l.valeur} maxLength={1500} aria-label={l.label || "Texte"} status={requis && !l.valeur.trim() ? "warning" : undefined} onChange={(e) => majLigne(i, j, { valeur: e.target.value })} />
                        <Button type="text" aria-label="Retirer la ligne" icon={<X className="inline h-4 w-4 text-slate-400" />} onClick={() => majSection(i, { lignes: s.lignes.filter((_, k) => k !== j) })} />
                      </div>
                    );
                  })}</div>
                  <Button type="link" size="small" className="mt-1 !px-0" onClick={() => majSection(i, { lignes: [...s.lignes, { label: "", valeur: "" }] })}>Ajouter une ligne</Button>
                </div>
              ))}
              <Button icon={<Plus className="inline h-4 w-4" />} onClick={() => maj({ fiche: [...f.fiche, { titre: "", lignes: [{ label: "", valeur: "" }] }] })}>Ajouter une section</Button>
            </div>
          ) : null}
        </div>
      )}
    </Drawer>
  );
}
