"use client";

import { Button, Checkbox, Input, Modal, Popconfirm, Select, Switch, Tooltip } from "antd";
import { useMemo, useState } from "react";
import { useQuery } from "react-query";
import { FlaskConical, FolderCog, MapPin, Mountain, Plus, Search, Sprout, Trash2, X } from "lucide-react";
import { _basculerVente, _categories, _enregistrerCategorie, _produits, _references, _supprimerCategorie, Categorie, Famille, Produit } from "@/controller/tanstack/intrants/intrants.service";
import EditeurProduit from "./EditeurProduit";
import { CLE, Etat, norm, photo, Tableau, td, useAction } from "./commun";

const PAR_PAGE = 50;
const anneau = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600";
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

interface Filtres { q: string; cat: string; etat: string; aire: string; altitude: string }
const AUCUN: Filtres = { q: "", cat: "", etat: "", aire: "", altitude: "" };
const etatDe = (p: Produit) => (p.en_vente ? "vente" : p.blocage ? "incomplet" : "pret");
const ETATS = [
  { cle: "", libelle: "Tous les états", point: "bg-slate-400" },
  { cle: "vente", libelle: "En vente", point: "bg-emerald-500" },
  { cle: "pret", libelle: "Prêts, hors vente", point: "bg-sky-500" },
  { cle: "incomplet", libelle: "Fiches à compléter", point: "bg-amber-500" },
];
const TESTS: Record<keyof Filtres, (p: Produit, v: string) => boolean> = {
  q: (p, v) => { const t = norm([p.nom, p.code, p.categorie, p.type_variete, p.matiere_active].join(" ")); return norm(v).split(" ").every((x) => t.includes(x)); },
  cat: (p, v) => v === p.famille || v === String(p.id_categorie),
  etat: (p, v) => (etatDe(p) === v),
  aire: (p, v) => p.aires.provinces.includes(v),
  altitude: (p, v) => p.aires.altitudes.includes(v),
};
/** `sauf` : compte ce que donnerait chaque choix d'un filtre, les autres filtres restant actifs. */
const passe = (p: Produit, f: Filtres, sauf?: keyof Filtres) => (Object.keys(TESTS) as (keyof Filtres)[]).every((k) => k === sauf || !f[k].trim() || TESTS[k](p, f[k]));

/** Le résumé d'une semence est « Cycle … · rendement » (migrate-intrants.js) ; tout autre texte est montré tel quel. */
const mesures = (resume: string | null) => {
  const net = (t?: string) => t?.replace(/(\d)\.(\d{3})(?!\d)/g, "$1\u00a0$2").replace(/(\d)\s*-\s*(\d)/g, "$1 à $2").replace(/\bjrs\b/g, "jours").replace(/ en milieu contrôlé$/, "");
  const parts = (resume || "").split(" · "), cycle = parts.find((x) => x.startsWith("Cycle "));
  return { cycle: net(cycle?.slice(6)), rendement: net(parts.filter((x) => x !== cycle).join(" · ")) };
};

function Aires({ p, provinces, choisie }: { p: Produit; provinces: Record<string, string>; choisie: string }) {
  const { aires } = p;
  if (!aires.provinces.length && !aires.altitudes.length) return <span className="text-slate-500">Non précisée au catalogue</span>;
  // La province filtrée passe en tête : on voit pourquoi la variété est dans la liste.
  const noms = [...aires.provinces].sort((a, b) => Number(b === choisie) - Number(a === choisie)).map((k) => provinces[k] || k);
  const reste = noms.length - 2;
  return (
    <div className="space-y-1">
      {aires.provinces.length ? (
        <p className="flex items-start gap-1.5"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
          <span>{aires.tout_le_pays ? <>{choisie ? <b className="font-semibold text-emerald-800">{provinces[choisie]}, </b> : null}{choisie ? "tout" : "Tout"} le pays</> : <>
            <span className={choisie ? "font-semibold text-emerald-800" : ""}>{noms[0]}</span>{noms[1] ? `, ${noms[1]}` : ""}
            {reste > 0 ? <Tooltip title={noms.join(", ")}><button type="button" className={`ml-1 rounded text-slate-500 underline decoration-dotted underline-offset-2 hover:text-slate-900 ${anneau}`} aria-label={`Toutes les provinces de ${p.nom} : ${noms.join(", ")}`}>et {pluriel(reste, "autre")}</button></Tooltip> : null}</>}
          </span>
        </p>
      ) : null}
      {aires.altitudes.length ? <p className="flex items-center gap-1.5 text-slate-600"><Mountain className="h-3.5 w-3.5 shrink-0 text-slate-400" />{aires.altitudes.length === 3 ? "Toutes altitudes" : `Altitude ${aires.altitudes.join(" et ")}`}</p> : null}
    </div>
  );
}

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
  const [f, setF] = useState<Filtres>(AUCUN);
  const [choisis, setChoisis] = useState<Set<number>>(new Set());
  const [montres, setMontres] = useState(PAR_PAGE);
  const [edition, setEdition] = useState<number | "nouveau" | null>(null);
  const [gerer, setGerer] = useState(false);

  const { rows, etats, cats, parAire, parAltitude } = useMemo(() => {
    const tous = data || [], compte = (sauf: keyof Filtres, cles: (p: Produit) => string[]) => {
      const n: Record<string, number> = {};
      tous.filter((p) => passe(p, f, sauf)).forEach((p) => ["", ...cles(p)].forEach((k) => { n[k] = (n[k] || 0) + 1; }));
      return n;
    };
    return {
      rows: tous.filter((p) => passe(p, f)), etats: compte("etat", (p) => [etatDe(p)]), cats: compte("cat", (p) => [p.famille, String(p.id_categorie)]),
      parAire: compte("aire", (p) => p.aires.provinces), parAltitude: compte("altitude", (p) => p.aires.altitudes),
    };
  }, [data, f]);
  const provinces = refs?.provinces_culture || {};
  const selection = rows.filter((p) => choisis.has(p.id));
  const basculer = (ids: number[], v: boolean) => action.mutate(() => _basculerVente(ids, v, token), { onSuccess: () => setChoisis(new Set()) });
  const filtrer = (v: Partial<Filtres>) => { setF({ ...f, ...v }); setMontres(PAR_PAGE); setChoisis(new Set()); };
  const filtre = Object.values(f).some((v) => v.trim());
  const famille = f.cat === "semence" || f.cat === "phyto" ? f.cat : categories.find((c) => String(c.id) === f.cat)?.famille;
  const puces = [{ cle: "", nom: "Tout" }, { cle: "semence", nom: "Semences" }, { cle: "phyto", nom: "Phytosanitaires" }, ...categories.filter((c) => !famille || c.famille === famille).map((c) => ({ cle: String(c.id), nom: c.nom }))].filter((c) => cats[c.cle] || c.cle === f.cat);
  const options = (liste: Record<string, string>, n: Record<string, number>, tous: string) => [{ value: "", label: tous }, ...Object.entries(liste).map(([value, label]) => ({ value, label: `${label} · ${n[value] || 0}`, disabled: !n[value] && value !== f.aire && value !== f.altitude }))];
  const bilan = [rows.length ? pluriel(rows.length, "produit") : "Aucun produit", f.cat && (puces.find((c) => c.cle === f.cat)?.nom), f.aire && `province ${provinces[f.aire]}`, f.altitude && `altitude ${f.altitude}`, f.etat && ETATS.find((e) => e.cle === f.etat)?.libelle.toLowerCase(), f.q.trim() && `« ${f.q.trim()} »`].filter(Boolean).join(" · ");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-[13.5px] text-slate-600">Les semenciers ne peuvent vendre que les produits que vous mettez en vente ici.</p>
        <div className="flex gap-2">
          <Button icon={<FolderCog className="inline h-4 w-4" />} onClick={() => setGerer(true)}>Catégories</Button>
          <Button type="primary" icon={<Plus className="inline h-4 w-4" />} onClick={() => setEdition("nouveau")}>Nouveau produit</Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="grid grid-cols-2 gap-px border-b border-slate-200 bg-slate-200 lg:grid-cols-4" role="group" aria-label="État">
          {ETATS.map((e) => (
            <button key={e.cle} type="button" aria-pressed={f.etat === e.cle} onClick={() => filtrer({ etat: e.cle })} className={`px-5 py-4 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-600 ${f.etat === e.cle ? "bg-emerald-50" : "bg-white hover:bg-slate-50"}`}>
              <span className={`block text-[26px] font-bold leading-none tabular-nums ${f.etat === e.cle ? "text-emerald-800" : "text-slate-900"}`}>{data ? etats[e.cle] || 0 : "–"}</span>
              <span className="mt-2 flex items-center gap-2 text-[13px] font-medium text-slate-600"><span className={`h-2 w-2 shrink-0 rounded-full ${e.point}`} />{e.libelle}</span>
            </button>
          ))}
        </div>
        <div className="space-y-4 p-4 sm:p-5">
          <div className="grid gap-3 md:grid-cols-[minmax(0,1.4fr),minmax(0,1fr),minmax(0,1fr)]">
            <Input size="large" allowClear prefix={<Search className="h-4 w-4 text-slate-400" />} placeholder="Nom, code, type, matière active…" aria-label="Rechercher un produit" value={f.q} onChange={(e) => filtrer({ q: e.target.value })} />
            <Select size="large" showSearch optionFilterProp="label" value={f.aire} onChange={(aire) => filtrer({ aire })} aria-label="Aire de culture" options={options(provinces, parAire, "Toutes les aires de culture")} />
            <Select size="large" value={f.altitude} onChange={(altitude) => filtrer({ altitude })} aria-label="Altitude" options={options(refs?.altitudes || {}, parAltitude, "Toutes les altitudes")} />
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Catégorie">
            {puces.map((c) => (
              <button key={c.cle} type="button" aria-pressed={f.cat === c.cle} onClick={() => filtrer({ cat: c.cle })} className={`rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors ${anneau} ${f.cat === c.cle ? "border-emerald-700 bg-emerald-700 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-emerald-600 hover:text-emerald-800"}`}>
                {c.nom} <span className={`font-medium tabular-nums ${f.cat === c.cle ? "text-emerald-100" : "text-slate-500"}`}>{cats[c.cle] || 0}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtre && data ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px]">
          <p className="font-semibold text-slate-900" aria-live="polite">{bilan}</p>
          <button type="button" onClick={() => filtrer(AUCUN)} className={`inline-flex items-center gap-1 rounded font-semibold text-emerald-700 hover:underline ${anneau}`}><X className="h-3.5 w-3.5" />Effacer les filtres</button>
        </div>
      ) : null}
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
          <Tableau min={1080} milieu colonnes={[<Checkbox key="t" aria-label="Tout choisir" checked={selection.length === rows.length} indeterminate={selection.length > 0 && selection.length < rows.length} onChange={(e) => setChoisis(new Set(e.target.checked ? rows.map((p) => p.id) : []))} />, "Produit", ...(rows.every((p) => p.famille === "phyto") ? ["Mode d'action et cible", "", ""] : ["Cycle", "Rendement en milieu contrôlé", "Aire de culture"]), "Offres", "En vente"]}>
            {rows.slice(0, montres).map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className={`${td} w-10`}><Checkbox aria-label={`Choisir ${p.nom}`} checked={choisis.has(p.id)} onChange={(e) => { const s = new Set(choisis); if (e.target.checked) s.add(p.id); else s.delete(p.id); setChoisis(s); }} /></td>
                <td className={`${td} w-[30%]`}>
                  <button type="button" onClick={() => setEdition(p.id)} className={`group flex items-center gap-4 rounded-lg text-left ${anneau}`}>
                    <span className="grid h-16 w-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-emerald-50 text-emerald-700">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.images[0] ? <img src={photo(p.images[0])} alt="" loading="lazy" className="h-full w-full object-cover" /> : p.famille === "phyto" ? <FlaskConical className="h-6 w-6" strokeWidth={1.6} /> : <Sprout className="h-6 w-6" strokeWidth={1.6} />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[14.5px] font-bold leading-snug text-slate-900 group-hover:text-emerald-800 group-hover:underline">{p.nom}</span>
                      <span className="mt-0.5 block text-[12.5px] text-slate-500">{[p.categorie, p.type_variete !== p.categorie && p.type_variete, p.code].filter(Boolean).join(" · ")}</span>
                    </span>
                  </button>
                </td>
                {p.famille === "phyto" ? <td className={td} colSpan={3}>{p.resume || "—"}{p.blocage ? <p className="mt-1 font-medium text-amber-700">{p.blocage}</p> : null}</td> : (
                  <>
                    <td className={`${td} tabular-nums`}>{mesures(p.resume).cycle || <span className="text-slate-500">Non précisé</span>}</td>
                    <td className={`${td} max-w-[240px] tabular-nums`}>{mesures(p.resume).rendement || <span className="text-slate-500">Non précisé</span>}{p.blocage ? <p className="mt-1 font-medium text-amber-700">{p.blocage}</p> : null}</td>
                    <td className={td}><Aires p={p} provinces={provinces} choisie={f.aire} /></td>
                  </>
                )}
                <td className={`${td} whitespace-nowrap tabular-nums`}>{p.offres ? <b className="font-semibold text-slate-900">{pluriel(p.offres, "offre")}</b> : <span className="text-slate-500">Aucune</span>}</td>
                <td className={`${td} whitespace-nowrap`}>
                  <span className="flex items-center gap-2.5">
                    <Switch checked={p.en_vente} aria-label={`Proposer ${p.nom} à la vente`} disabled={action.isLoading || (!p.en_vente && Boolean(p.blocage))} onChange={(v) => basculer([p.id], v)} />
                    <span className={`text-[12.5px] font-semibold ${p.en_vente ? "text-emerald-700" : p.blocage ? "text-amber-700" : "text-slate-600"}`}>{p.en_vente ? "En vente" : p.blocage ? "À compléter" : "Prêt"}</span>
                  </span>
                </td>
              </tr>
            ))}
          </Tableau>
          {rows.length > montres ? <div className="text-center"><Button onClick={() => setMontres(montres + PAR_PAGE)}>Afficher plus ({rows.length - montres} restants)</Button></div> : null}
        </>
      )}
      <Categories token={token} categories={categories} ouvert={gerer} onFermer={() => setGerer(false)} />
      <EditeurProduit token={token} id={edition} categories={categories} produits={data || []} onFermer={() => setEdition(null)} onCree={(id) => setEdition(id)} />
    </div>
  );
}
