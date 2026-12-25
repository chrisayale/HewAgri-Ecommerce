"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TrashIcon } from "@heroicons/react/24/outline";
import { nomComplet, PhotoProduit } from "@/components/Semences/CarteProduit";
import Quantite from "@/components/Semences/Quantite";
import { Case, Champ, champ } from "@/components/Annonces/champs";
import { Alerte, Bouton } from "@/components/Banque/ui";
import { prixFr } from "@/lib/annonces";
import { useAppSelector } from "@/lib/hook";
import { commander, lieuVendeur, OffrePanier, usePanierSemences, verifierPanier } from "@/lib/semences";

type Client = { nom: string; phone: string; remise: string; adresse: string };

/** Une commande par vendeur et par devise : chaque groupe se paie séparément. */
function Groupe({ offres, qtes, client, setClient, fixer, onCommande, onPerime }: {
  offres: OffrePanier[]; qtes: Map<number, number>; client: Client; setClient: (c: Client) => void; fixer: (id: number, n: number) => void; onCommande: (reference: string, ids: number[]) => void; onPerime: () => void;
}) {
  const connecte = useAppSelector((s) => s.auth.isAuthenticated);
  const [phyto, setPhyto] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const v = offres[0].semencier, devise = offres[0].devise;
  const quantite = (o: OffrePanier) => Math.min(qtes.get(o.id) || 1, o.stock);
  const total = offres.reduce((t, o) => t + o.prix * quantite(o), 0);
  const avecPhyto = offres.some((o) => o.produit.famille === "phyto");
  const maj = (k: keyof Client) => (e: React.ChangeEvent<HTMLInputElement>) => setClient({ ...client, [k]: e.target.value });
  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (envoi) return;
    setEnvoi(true); setErreur("");
    try {
      const { reference } = await commander({ ...client, phyto_accepte: phyto, lignes: offres.map((o) => ({ id_offre: o.id, qte: quantite(o) })) }, connecte);
      onCommande(reference, offres.map((o) => o.id));
    } catch (x: any) { setErreur(x.message); if (x.code === 409) onPerime(); setEnvoi(false); }
  };
  return (
    <section className="grid overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 lg:grid-cols-[minmax(0,1fr)_400px]">
      <div className="p-5 md:p-7">
        <h2 className="text-[18px] font-bold text-slate-900">{v.nom}</h2>
        <p className="text-[13.5px] text-slate-500">{lieuVendeur(v)}</p>
        <ul className="mt-4 divide-y divide-slate-100">
          {offres.map((o) => (
            <li key={o.id} className="flex gap-4 py-4">
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100"><PhotoProduit p={o.produit} image={o.produit.images[0]} sizes="80px" /></div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-x-4"><Link href={`/semences/${o.produit.slug}`} className="text-[15px] font-semibold text-slate-900 hover:text-primary-green">{nomComplet(o.produit)}</Link><span className="notranslate text-[15px] font-bold tabular-nums text-slate-900">{prixFr(o.prix * quantite(o), devise)}</span></div>
                <p className="text-[13px] text-slate-500">{[o.conditionnement, o.libelle_classe].filter(Boolean).join(", ")}</p>
                {(qtes.get(o.id) || 0) > o.stock ? <p className="text-[13px] font-medium text-amber-700">Il n&apos;en reste que {o.stock}.</p> : null}
                <div className="mt-2 flex items-center gap-3"><Quantite qte={quantite(o)} max={o.stock} onChange={(n) => fixer(o.id, n)} /><button type="button" onClick={() => fixer(o.id, 0)} aria-label={`Retirer ${nomComplet(o.produit)}`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-rose-600"><TrashIcon className="h-5 w-5" /></button></div>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <form onSubmit={envoyer} className="space-y-4 border-t border-slate-200 bg-slate-50/70 p-5 md:p-7 lg:border-l lg:border-t-0">
        <p className="flex items-baseline justify-between"><span className="text-[15px] font-semibold text-slate-700">Total</span><span className="notranslate text-[24px] font-bold tabular-nums text-slate-900">{prixFr(total, devise)}</span></p>
        <Champ label="Votre nom"><input className={champ} required minLength={2} maxLength={120} autoComplete="name" value={client.nom} onChange={maj("nom")} /></Champ>
        <Champ label="Téléphone" aide="Le vendeur vous appelle à ce numéro."><input className={champ} type="tel" required autoComplete="tel" value={client.phone} onChange={maj("phone")} placeholder="0991234567" /></Champ>
        <fieldset>
          <legend className="mb-1.5 text-[14px] font-semibold text-slate-800">Comment recevoir la commande ?</legend>
          <div className="grid grid-cols-2 gap-2.5">{[["retrait", "Chez le vendeur"], ["livraison", "Livraison"]].map(([k, l]) => (
            <label key={k} className={`cursor-pointer rounded-xl bg-white px-3 py-3 text-center text-[14px] font-semibold ring-inset focus-within:ring-2 focus-within:ring-primary-green ${client.remise === k ? "text-emerald-900 ring-2 ring-primary-green" : "text-slate-700 ring-1 ring-slate-300"}`}><input type="radio" className="sr-only" name={`remise-${v.id}-${devise}`} checked={client.remise === k} onChange={() => setClient({ ...client, remise: k })} />{l}</label>
          ))}</div>
        </fieldset>
        {client.remise === "livraison" ? <Champ label="Adresse de livraison" aide="Les frais de livraison se règlent avec le vendeur."><input className={champ} required minLength={5} maxLength={300} value={client.adresse} onChange={maj("adresse")} /></Champ> : null}
        {avecPhyto ? <Case coche={phyto} onChange={setPhyto}>J&apos;ai 18 ans ou plus et je respecterai l&apos;étiquette et l&apos;équipement de protection des produits phytosanitaires.</Case> : null}
        {erreur ? <Alerte ton="rouge">{erreur}</Alerte> : null}
        <Bouton type="submit" variante="primaire" className="w-full py-3.5 text-[15px]" disabled={envoi || (avecPhyto && !phyto)}>{envoi ? "Envoi…" : "Commander et payer"}</Bouton>
      </form>
    </section>
  );
}

export default function Page() {
  const router = useRouter();
  const user: any = useAppSelector((s) => s.auth.user);
  const { lignes, fixer, retirer } = usePanierSemences();
  const [offres, setOffres] = useState<OffrePanier[] | null>(null);
  const [erreur, setErreur] = useState("");
  const [essai, setEssai] = useState(0);
  const [client, setClient] = useState<Client>({ nom: "", phone: "", remise: "retrait", adresse: "" });
  const ids = lignes.map((l) => l.id_offre).sort((a, b) => a - b).join(",");

  useEffect(() => { document.title = "Panier de semences | HewAgri"; }, []);
  useEffect(() => { if (user?.phone) setClient((c) => ({ ...c, nom: c.nom || [user.nom, user.postnom].filter((x: any) => x && x !== "---").join(" "), phone: c.phone || user.phone })); }, [user]);
  useEffect(() => {
    if (!ids) { setOffres([]); return; }
    let actif = true;
    setErreur("");
    verifierPanier(ids.split(",").map(Number)).then((o) => { if (actif) setOffres(o); }).catch((e) => { if (actif) setErreur(e.message); });
    return () => { actif = false; };
  }, [ids, essai]);

  const qtes = useMemo(() => new Map(lignes.map((l) => [l.id_offre, l.qte])), [lignes]);
  const presentes = (offres || []).filter((o) => qtes.has(o.id));
  const groupes = Object.entries(presentes.reduce<Record<string, OffrePanier[]>>((g, o) => { const k = `${o.semencier.id}-${o.devise}`; (g[k] = g[k] || []).push(o); return g; }, {}));
  const perdues = offres ? lignes.filter((l) => !offres.some((o) => o.id === l.id_offre)).map((l) => l.id_offre) : [];

  return (
    <main className="w-full bg-slate-50 pb-16">
      <div className="section-container space-y-5 px-5 pt-8 md:px-10 lg:px-20">
        <div className="flex flex-wrap items-end justify-between gap-3"><h1 className="text-[27px] font-bold text-slate-900 md:text-[32px]">Mon panier</h1><Link href="/semences" className="text-[14.5px] font-semibold text-primary-green hover:underline">Continuer mes achats</Link></div>
        {groupes.length > 1 ? <p className="text-[14.5px] text-slate-600">Vos produits viennent de plusieurs vendeurs ou ont deux devises : passez une commande par bloc.</p> : null}
        {erreur ? <Alerte ton="rouge">{erreur} <button className="ml-2 font-semibold underline" onClick={() => setEssai((x) => x + 1)}>Réessayer</button></Alerte> : null}
        {ids && perdues.length && offres?.length !== lignes.length ? <Alerte titre={perdues.length > 1 ? `${perdues.length} produits ne sont plus disponibles` : "Un produit n'est plus disponible"}><button className="font-semibold underline" onClick={() => retirer(perdues)}>Retirer du panier</button></Alerte> : null}
        {!offres ? (erreur ? null : <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />) : groupes.map(([k, o]) => (
          <Groupe key={k} offres={o} qtes={qtes} client={client} setClient={setClient} fixer={fixer} onPerime={() => setEssai((x) => x + 1)} onCommande={(reference, faits) => { retirer(faits); router.push(`/semences/commande/${reference}`); }} />
        ))}
        {!ids ? <div className="rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-slate-200"><p className="text-[17px] font-semibold text-slate-900">Votre panier est vide</p><Link href="/semences" className="mt-4 inline-block rounded-xl bg-primary-green px-4 py-2.5 text-[14px] font-semibold text-white">Voir les semences</Link></div> : null}
      </div>
    </main>
  );
}
