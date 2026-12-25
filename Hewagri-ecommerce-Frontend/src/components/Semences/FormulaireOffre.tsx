"use client";

import { useMemo, useState } from "react";
import { Champ, champ, Choix, Case } from "@/components/Annonces/champs";
import { Alerte, Bouton } from "@/components/Banque/ui";
import { enregistrerOffre, MonOffre, Produit, References } from "@/lib/semences";
import { nomComplet } from "./CarteProduit";

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Mise en vente d'un produit choisi par HewAgri : emballage, prix, lot et stock. */
export default function FormulaireOffre({ refs, catalogue, offre, onEnregistree, onAnnuler }: { refs: References; catalogue: Produit[]; offre: MonOffre | null; onEnregistree: () => void; onAnnuler: () => void }) {
  const [produit, setProduit] = useState<Produit | null>(offre?.produit || null);
  const [q, setQ] = useState("");
  const [f, setF] = useState({
    contenance: String(offre?.contenance ?? ""), unite: offre?.unite || "kg", prix: String(offre?.prix ?? ""), devise: offre?.devise || "USD", stock: String(offre?.stock ?? ""), classe_semence: offre?.classe_semence || "",
    taux_germination: String(offre?.taux_germination ?? ""), numero_certificat: offre?.numero_certificat || "", numero_lot: offre?.numero_lot || "", date_production: offre?.date_production || "", date_expiration: offre?.date_expiration || "", en_ligne: offre?.en_ligne ?? true,
  });
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const maj = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const trouves = useMemo(() => { const m = norm(q).split(" ").filter(Boolean); return catalogue.filter((p) => m.every((x) => norm([p.categorie, p.nom, p.code, p.matiere_active].join(" ")).includes(x))); }, [catalogue, q]);

  if (!produit) return (
    <div className="space-y-4">
      <Champ label="Quel produit vendez-vous ?" aide="Seuls les produits autorisés par HewAgri sont proposés."><input className={champ} type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex. maïs, manioc, mancozèbe" /></Champ>
      <ul className="max-h-[45vh] divide-y divide-slate-100 overflow-y-auto rounded-xl ring-1 ring-slate-200">
        {trouves.slice(0, 80).map((p) => <li key={p.id}><button type="button" onClick={() => { setProduit(p); setF((x) => ({ ...x, unite: p.famille === "phyto" ? "l" : ["Manioc", "Patate douce"].includes(p.categorie || "") ? "bouture" : p.categorie === "Bananier" ? "plant" : "kg" })); }} className="w-full px-4 py-3 text-left hover:bg-emerald-50"><span className="block text-[14.5px] font-semibold text-slate-900">{nomComplet(p)}</span>{p.resume ? <span className="block truncate text-[13px] text-slate-500">{p.resume}</span> : null}</button></li>)}
        {!trouves.length ? <li className="px-4 py-6 text-center text-[14px] text-slate-500">{catalogue.length ? "Aucun produit ne correspond." : "HewAgri n'a pas encore ouvert de produit à la vente."}</li> : null}
      </ul>
      {trouves.length > 80 ? <p className="text-[13px] text-slate-500">{trouves.length} produits : précisez la recherche.</p> : null}
    </div>
  );
  const semence = produit.famille === "semence", certifiee = ["prebase", "base", "r1", "r2"].includes(f.classe_semence);
  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (envoi) return;
    setEnvoi(true); setErreur("");
    try { await enregistrerOffre({ ...f, id_intrant: produit.id }, offre?.id); onEnregistree(); } catch (x: any) { setErreur(x.message); setEnvoi(false); }
  };
  return (
    <form onSubmit={envoyer} className="space-y-4">
      <p className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-[15px] font-semibold text-emerald-950">{nomComplet(produit)}{offre ? null : <button type="button" className="text-[13.5px] font-semibold text-primary-green underline" onClick={() => setProduit(null)}>Changer</button>}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Champ label="Contenu d'un emballage"><span className="flex gap-2"><input className={champ} required inputMode="decimal" value={f.contenance} onChange={maj("contenance")} placeholder="25" /><select aria-label="Unité" className={`${champ} max-w-[125px]`} value={f.unite} onChange={(e) => setF({ ...f, unite: e.target.value })}>{Object.entries(refs.unites).map(([k, u]) => <option key={k} value={k}>{u[1]}</option>)}</select></span></Champ>
        <Champ label="Prix d'un emballage"><span className="flex gap-2"><input className={champ} required inputMode="decimal" value={f.prix} onChange={maj("prix")} /><select aria-label="Devise" className={`${champ} max-w-[100px]`} value={f.devise} onChange={(e) => setF({ ...f, devise: e.target.value as any })}><option>USD</option><option>CDF</option></select></span></Champ>
        <Champ label="Emballages en stock"><input className={champ} required type="number" min={0} step={1} value={f.stock} onChange={maj("stock")} /></Champ>
        <Champ label="Numéro du lot"><input className={champ} required maxLength={80} value={f.numero_lot} onChange={maj("numero_lot")} /></Champ>
        {semence ? <>
          <Champ label="Classe de la semence"><Choix valeur={f.classe_semence} options={refs.classes_semence} vide="Choisir" onChange={(v) => setF({ ...f, classe_semence: v })} /></Champ>
          <Champ label={certifiee ? "Numéro de certificat SENASEM" : "Numéro de certificat (facultatif)"}><input className={champ} required={certifiee} maxLength={80} value={f.numero_certificat} onChange={maj("numero_certificat")} /></Champ>
          <Champ label="Germination en % (facultatif)"><input className={champ} type="number" min={1} max={100} step="any" value={f.taux_germination} onChange={maj("taux_germination")} /></Champ>
        </> : null}
        <Champ label="Date de production (facultatif)"><input className={champ} type="date" value={f.date_production} onChange={maj("date_production")} /></Champ>
        <Champ label={semence ? "À utiliser avant le (facultatif)" : "Date de péremption"} aide="Le lot quitte le site tout seul à cette date."><input className={champ} type="date" required={!semence} value={f.date_expiration} onChange={maj("date_expiration")} /></Champ>
      </div>
      <Case coche={f.en_ligne} onChange={(v) => setF({ ...f, en_ligne: v })}>Visible sur le site</Case>
      {erreur ? <Alerte ton="rouge">{erreur}</Alerte> : null}
      <div className="flex justify-end gap-3"><Bouton onClick={onAnnuler}>Annuler</Bouton><Bouton type="submit" variante="primaire" className="px-5 py-3 text-[15px]" disabled={envoi}>{envoi ? "Enregistrement…" : offre ? "Enregistrer" : "Mettre en vente"}</Bouton></div>
    </form>
  );
}
