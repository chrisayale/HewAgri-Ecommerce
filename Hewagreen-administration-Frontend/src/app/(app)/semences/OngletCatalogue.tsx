"use client";

import { Button, Checkbox, Input, Modal, Popconfirm, Select, Switch } from "antd";
import { useMemo, useState } from "react";
import { useQuery } from "react-query";
import { FlaskConical, FolderCog, Plus, Search, Sprout, Trash2 } from "lucide-react";
import { _basculerVente, _categories, _enregistrerCategorie, _produits, _references, _supprimerCategorie, Categorie, Famille } from "@/controller/tanstack/intrants/intrants.service";
import EditeurProduit from "./EditeurProduit";
import { CLE, Etat, norm, photo, Pastille, Tableau, td, useAction, AMBRE, GRIS, VERT } from "./commun";

const PAR_PAGE = 50;

function Categories({ token, categories, ouvert, onFermer }: { token: string; categories: Categorie[]; ouvert: boolean; onFermer: () => void }) {
  const action = useAction();
  const [n, setN] = useState<{ famille: Famille; nom: string }>({ famille: "phyto", nom: "" });
  return (
    <Modal title="Catégories" open={ouvert} onCancel={onFermer} footer={null} width={640}>
      <p className="mb-3 text-[13px] text-slate-600">Une catégorie masquée cache tous ses produits sur le site.</p>
      <ul className="max-h-[50vh] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
        {categories.map((c) => (
          <li key={c.id} className="flex items-center gap-3 px-3 py-2">
            <Input key={c.nom} defaultValue={c.nom} aria-label={`Nom de la catégorie ${c.nom}`} variant="borderless" className="flex-1 font-semibold" onPressEnter={(e) => e.currentTarget.blur()} onBlur={(e) => { const nom = e.target.value.trim(); if (nom && nom !== c.nom) action.mutate(() => _enregistrerCategorie({ ...c, nom }, token)); }} />
            <span className="w-24 text-right text-[12.5px] text-slate-500">{c.produits} produit{c.produits > 1 ? "s" : ""}</span>
            <Switch size="small" checked={c.actif} aria-label={`Afficher ${c.nom}`} disabled={action.isLoading} onChange={(actif) => action.mutate(() => _enregistrerCategorie({ ...c, actif }, token))} />
            <Popconfirm title={`Supprimer ${c.nom} ?`} okText="Supprimer" cancelText="Annuler" onConfirm={() => action.mutate(() => _supprimerCategorie(c.id, token))}><Button size="small" type="text" danger disabled={c.produits > 0} aria-label={`Supprimer ${c.nom}`} icon={<Trash2 className="inline h-4 w-4" />} /></Popconfirm>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex gap-2">
        <Select value={n.famille} onChange={(famille) => setN({ ...n, famille })} className="w-44" options={[{ value: "semence", label: "Semences" }, { value: "phyto", label: "Phytosanitaires" }]} />
        <Input value={n.nom} maxLength={80} onChange={(e) => setN({ ...n, nom: e.target.value })} placeholder="Nouvelle catégorie" />
        <Button type="primary" disabled={n.nom.trim().length < 2} loading={action.isLoading} onClick={() => action.mutate(() => _enregistrerCategorie({ ...n, ordre: 50, actif: true }, token), { onSuccess: () => setN({ ...n, nom: "" }) })}>Ajouter</Button>
      </div>
    </Modal>
  );
}

/** L'administration choisit ici ce qui peut être vendu ; tout produit importé est hors vente au départ. */
export default function OngletCatalogue({ token }: { token: string }) {
  const { data, isLoading, error } = useQuery([CLE, "produits"], () => _produits(token));
  const { data: categories = [] } = useQuery([CLE, "categories"], () => _categories(token));
  const { data: refs } = useQuery("semences-references", () => _references(token), { staleTime: 600000 });
  const action = useAction();
  const [q, setQ] = useState("");
  const [aire, setAire] = useState("");
  const [altitude, setAltitude] = useState("");
  const [cat, setCat] = useState<string>("");
  const [etat, setEtat] = useState("");
  const [choisis, setChoisis] = useState<Set<number>>(new Set());
  const [montres, setMontres] = useState(PAR_PAGE);
  const [edition, setEdition] = useState<number | "nouveau" | null>(null);
  const [gerer, setGerer] = useState(false);

  const rows = useMemo(() => {
    const m = norm(q).split(" ").filter(Boolean);
    return (data || []).filter((p) => (!cat || cat === p.famille || cat === String(p.id_categorie)) && (!etat || (etat === "vente" ? p.en_vente : etat === "pret" ? !p.en_vente && !p.blocage : Boolean(p.blocage))) && (!aire || p.aires.provinces.includes(aire)) && (!altitude || p.aires.altitudes.includes(altitude)) && m.every((x) => norm([p.nom, p.code, p.categorie, p.matiere_active].join(" ")).includes(x)));
  }, [data, q, cat, etat, aire, altitude]);
  const n = (f: (p: NonNullable<typeof data>[number]) => boolean) => (data || []).filter(f).length;
  const selection = rows.filter((p) => choisis.has(p.id));
  const basculer = (ids: number[], v: boolean) => action.mutate(() => _basculerVente(ids, v, token), { onSuccess: () => setChoisis(new Set()) });
  const filtrer = (f: () => void) => { f(); setMontres(PAR_PAGE); setChoisis(new Set()); };

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-slate-600"><b className="text-slate-900">{n((p) => p.en_vente)}</b> proposés à la vente sur {data?.length ?? 0} · {n((p) => Boolean(p.blocage))} fiches à compléter. Les semenciers ne peuvent vendre que les produits proposés à la vente.</p>
      <div className="flex flex-wrap gap-2">
        <Input allowClear prefix={<Search className="h-4 w-4 text-slate-400" />} placeholder="Nom, code, matière active…" className="max-w-xs" value={q} onChange={(e) => filtrer(() => setQ(e.target.value))} />
        <Select value={cat} onChange={(v) => filtrer(() => setCat(v))} className="w-60" options={[{ value: "", label: "Toutes les catégories" }, { value: "semence", label: "Toutes les semences" }, { value: "phyto", label: "Tous les phytosanitaires" }, ...categories.map((c) => ({ value: String(c.id), label: c.nom }))]} />
        <Select value={etat} onChange={(v) => filtrer(() => setEtat(v))} className="w-44" options={[{ value: "", label: "Tous les états" }, { value: "vente", label: "En vente" }, { value: "pret", label: "Prêts, hors vente" }, { value: "incomplet", label: "À compléter" }]} />
        <Select showSearch optionFilterProp="label" value={aire} onChange={(v) => filtrer(() => setAire(v))} className="w-56" aria-label="Aire de culture" options={[{ value: "", label: "Toutes les aires de culture" }, ...Object.entries(refs?.provinces_culture || {}).map(([value, label]) => ({ value, label }))]} />
        <Select value={altitude} onChange={(v) => filtrer(() => setAltitude(v))} className="w-56" aria-label="Altitude" options={[{ value: "", label: "Toutes les altitudes" }, ...Object.entries(refs?.altitudes || {}).map(([value, label]) => ({ value, label }))]} />
        <span className="flex-1" />
        <Button icon={<FolderCog className="inline h-4 w-4" />} onClick={() => setGerer(true)}>Catégories</Button>
        <Button type="primary" icon={<Plus className="inline h-4 w-4" />} onClick={() => setEdition("nouveau")}>Nouveau produit</Button>
      </div>
      {selection.length ? (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-3 rounded-xl bg-emerald-900 px-4 py-2.5 text-[13px] font-semibold text-white shadow-lg">
          {selection.length} choisi{selection.length > 1 ? "s" : ""}<span className="flex-1" />
          <Button size="small" disabled={action.isLoading} onClick={() => setChoisis(new Set())}>Annuler</Button>
          <Button size="small" disabled={action.isLoading} onClick={() => basculer(selection.map((p) => p.id), false)}>Retirer de la vente</Button>
          <Button size="small" type="primary" loading={action.isLoading} onClick={() => basculer(selection.map((p) => p.id), true)}>Proposer à la vente</Button>
        </div>
      ) : null}
      {!rows.length ? <Etat chargement={isLoading} erreur={error} vide={data?.length ? "Aucun produit ne correspond à ces filtres." : "Le catalogue est vide."} /> : (
        <>
          <Tableau min={860} colonnes={[<Checkbox key="t" aria-label="Tout choisir" checked={selection.length === rows.length} indeterminate={selection.length > 0 && selection.length < rows.length} onChange={(e) => setChoisis(new Set(e.target.checked ? rows.map((p) => p.id) : []))} />, "Produit", "Catégorie", "Offres", "État", "En vente"]}>
            {rows.slice(0, montres).map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className={`${td} w-10`}><Checkbox aria-label={`Choisir ${p.nom}`} checked={choisis.has(p.id)} onChange={(e) => { const s = new Set(choisis); if (e.target.checked) s.add(p.id); else s.delete(p.id); setChoisis(s); }} /></td>
                <td className={td}>
                  <button type="button" onClick={() => setEdition(p.id)} className="flex items-center gap-3 text-left">
                    <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100 text-slate-400">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.images[0] ? <img src={photo(p.images[0])} alt="" loading="lazy" className="h-full w-full object-cover" /> : p.famille === "phyto" ? <FlaskConical className="h-5 w-5" /> : <Sprout className="h-5 w-5" />}
                    </span>
                    <span><span className="font-semibold text-slate-900 hover:underline">{p.nom}</span>{p.code ? <span className="text-slate-500"> · {p.code}</span> : null}<span className="line-clamp-1 max-w-[420px] text-[12.5px] text-slate-500">{p.resume}</span></span>
                  </button>
                </td>
                <td className={td}>{p.categorie}</td>
                <td className={`${td} tabular-nums`}>{p.offres}</td>
                <td className={`${td} max-w-[260px]`}>{p.blocage ? <><Pastille l="À compléter" c={AMBRE} /><p className="mt-1 text-[12px] text-slate-500">{p.blocage}</p></> : p.en_vente ? <Pastille l="En vente" c={VERT} /> : <Pastille l="Prêt" c={GRIS} />}</td>
                <td className={td}><Switch checked={p.en_vente} aria-label={`Proposer ${p.nom} à la vente`} disabled={action.isLoading || (!p.en_vente && Boolean(p.blocage))} onChange={(v) => basculer([p.id], v)} /></td>
              </tr>
            ))}
          </Tableau>
          {rows.length > montres ? <div className="text-center"><Button onClick={() => setMontres(montres + PAR_PAGE)}>Afficher plus ({rows.length - montres} restants)</Button></div> : null}
        </>
      )}
      <Categories token={token} categories={categories} ouvert={gerer} onFermer={() => setGerer(false)} />
      <EditeurProduit token={token} id={edition} categories={categories} onFermer={() => setEdition(null)} onCree={(id) => setEdition(id)} />
    </div>
  );
}
