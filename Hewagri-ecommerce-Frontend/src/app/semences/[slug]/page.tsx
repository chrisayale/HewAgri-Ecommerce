"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeftIcon, CheckIcon, MapPinIcon } from "@heroicons/react/24/outline";
import { nomComplet, PhotoProduit } from "@/components/Semences/CarteProduit";
import Quantite from "@/components/Semences/Quantite";
import { Alerte, Bouton, dateFr } from "@/components/Banque/ui";
import { prixFr } from "@/lib/annonces";
import { chargerProduit, chargerReferences, lieuVendeur, OffrePublique, ProduitDetail, usePanierSemences } from "@/lib/semences";

function BlocOffre({ o, auPanier, onAjouter }: { o: OffrePublique; auPanier: number; onAjouter: (n: number) => void }) {
  const [qte, setQte] = useState(1);
  const details = [o.libelle_classe && `Classe : ${o.libelle_classe}`, o.taux_germination && `Germination : ${o.taux_germination} %`, o.numero_certificat && `Certificat : ${o.numero_certificat}`, `Lot : ${o.numero_lot}`, o.date_expiration && `À utiliser avant le ${dateFr(o.date_expiration)}`].filter(Boolean);
  return (
    <li className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div><p className="text-[15px] font-semibold text-slate-900">{o.conditionnement}</p><p className="text-[13px] text-slate-500">{o.stock <= 5 ? `Plus que ${o.stock} en stock` : "En stock"}</p></div>
        <p className="notranslate text-[21px] font-bold tabular-nums text-slate-900">{prixFr(o.prix, o.devise)}</p>
      </div>
      <ul className="mt-2 space-y-0.5 text-[13px] text-slate-600">{details.map((d) => <li key={String(d)}>{d}</li>)}</ul>
      <p className="mt-3 text-[13.5px] font-semibold text-slate-800">{o.semencier.nom}</p>
      <p className="flex items-start gap-1 text-[13px] text-slate-500"><MapPinIcon className="mt-0.5 h-4 w-4 shrink-0" />{lieuVendeur(o.semencier)}</p>
      {auPanier ? <Link href="/semences/panier" className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-emerald-50 px-4 py-2.5 text-[14px] font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-100"><CheckIcon className="h-4 w-4" />{auPanier} au panier : commander</Link>
        : <div className="mt-3 flex gap-2.5"><Quantite qte={qte} max={o.stock} onChange={setQte} /><Bouton variante="primaire" className="flex-1 text-[14px]" onClick={() => onAjouter(qte)}>Ajouter au panier</Bouton></div>}
    </li>
  );
}

/** Fiche technique d'une semence ou d'un produit phytosanitaire, et offres des vendeurs. */
export default function Page() {
  const { slug } = useParams() as { slug: string };
  const [p, setP] = useState<ProduitDetail | null>(null);
  const [classes, setClasses] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState("");
  const [photo, setPhoto] = useState(0);
  const { lignes, fixer } = usePanierSemences();

  useEffect(() => {
    chargerProduit(slug).then((x) => { setP(x); document.title = `${nomComplet(x)} | HewAgri`; }).catch((e) => setErreur(e.message));
    chargerReferences().then((r) => setClasses(r.classes_toxicite)).catch(() => {});
  }, [slug]);

  if (erreur || !p) return (
    <main className="section-container flex min-h-[50vh] flex-col items-center justify-center gap-4 p-5 text-center">
      {erreur ? <><p className="text-[18px] font-semibold text-slate-900">{erreur}</p><Link href="/semences" className="rounded-xl bg-primary-green px-4 py-2.5 text-[14px] font-semibold text-white">Voir le catalogue</Link></>
        : <span className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-100 border-t-primary-green" aria-label="Chargement" />}
    </main>
  );

  const phyto = p.famille === "phyto";
  const reperes: [string, string | null][] = phyto
    ? [["Matière active", p.matiere_active], ["Homologation", p.numero_homologation], ["Classe de danger", p.classe_toxicite ? classes[p.classe_toxicite] || p.classe_toxicite : null]]
    : [["Code", p.code], ["Type de variété", p.type_variete], ["En bref", p.resume]];
  return (
    <main className="w-full bg-slate-50 pb-16">
      <div className="section-container px-5 pt-6 md:px-10 lg:px-20">
        <Link href={`/semences?categorie=${p.id_categorie}`} className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-slate-600 hover:text-primary-green"><ArrowLeftIcon className="h-4 w-4" />{p.categorie}</Link>
        <div className="mt-4 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="grid min-w-0 gap-6 md:grid-cols-[280px_minmax(0,1fr)]">
            <div>
              <div className="relative aspect-square overflow-hidden rounded-2xl bg-slate-200"><PhotoProduit p={p} image={p.images[photo]} priority sizes="(max-width: 768px) 100vw, 280px" /></div>
              {p.images.length > 1 ? <div className="mt-3 flex gap-2">{p.images.map((im, i) => <button key={im} onClick={() => setPhoto(i)} aria-label={`Photo ${i + 1}`} aria-current={i === photo} className={`relative h-16 w-16 overflow-hidden rounded-xl ring-2 ${i === photo ? "ring-primary-green" : "ring-transparent hover:ring-slate-300"}`}><PhotoProduit p={p} image={im} sizes="64px" /></button>)}</div> : null}
            </div>
            <div>
              <h1 className="text-[27px] font-bold leading-tight text-slate-900 md:text-[34px]">{nomComplet(p)}</h1>
              <dl className="mt-4 space-y-3">{reperes.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-[13px] text-slate-500">{k}</dt><dd className="text-[15.5px] font-semibold text-slate-900">{v}</dd></div>)}</dl>
            </div>
          </div>

          <aside className="row-span-2 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 lg:sticky lg:top-28">
            <h2 className="border-b border-slate-100 px-5 py-4 text-[17px] font-bold text-slate-900">{p.offres.length ? "Acheter" : "Pas encore en stock"}</h2>
            {p.offres.length ? <ul className="divide-y divide-slate-100">{p.offres.map((o) => <BlocOffre key={o.id} o={o} auPanier={lignes.find((l) => l.id_offre === o.id)?.qte || 0} onAjouter={(n) => fixer(o.id, n)} />)}</ul>
              : <p className="p-5 text-[14.5px] text-slate-600">Aucun semencier ne propose ce produit pour le moment. Vous en vendez ? <Link href="/espace-semencier" className="font-semibold text-primary-green underline">Ouvrez votre espace semencier</Link>.</p>}
          </aside>

          <section className="min-w-0 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 md:p-8">
            <h2 className="text-[21px] font-bold text-slate-900">Fiche technique</h2>
            {phyto ? <div className="mt-4"><Alerte ton="rouge" titre="Produit dangereux">Lisez l&apos;étiquette et portez l&apos;équipement de protection. En cas de différence, l&apos;étiquette du produit fait foi.</Alerte></div> : null}
            {p.fiche.map((s) => (
              <div key={s.titre} className="mt-7">
                <h3 className="border-b-2 border-emerald-100 pb-1.5 text-[16.5px] font-bold text-primary-green">{s.titre}</h3>
                <dl className="divide-y divide-slate-100">
                  {s.lignes.map((l, i) => l.label
                    ? <div key={i} className="grid gap-x-6 gap-y-0.5 py-2.5 text-[14.5px] sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"><dt className="text-slate-500">{l.label}</dt><dd className="font-medium text-slate-900">{l.valeur}</dd></div>
                    : <div key={i} className="py-2.5 text-[14.5px] leading-relaxed text-slate-800"><dt className="sr-only">Remarque</dt><dd>{l.valeur}</dd></div>)}
                </dl>
              </div>
            ))}
            {p.source ? <p className="mt-7 text-[13px] text-slate-500">Source : {p.source}.</p> : null}
          </section>
        </div>
      </div>
    </main>
  );
}
