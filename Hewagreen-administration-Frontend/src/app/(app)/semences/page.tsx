"use client";

import { Button, Checkbox, Input, InputNumber, Popconfirm, Select, Spin } from "antd";
import { useMemo, useState } from "react";
import { useQuery } from "react-query";
import { PackageSearch, Search, ShoppingBag, Sprout, Store } from "lucide-react";
import useAuth from "@/controller/hooks/useAuth";
import {
  _annulerCommande, _commandes, _modererOffre, _noterVersement, _offres, _reglerSemencier, _rejeterSemencier, _semenciers, _validerSemencier, Commande, Offre, Semencier, StatutCommande,
} from "@/controller/tanstack/intrants/intrants.service";
import OngletCatalogue from "./OngletCatalogue";
import { AMBRE, BLEU, CLE, date, DemanderTexte, Etat, GRIS, norm, Pastille, prix, ROUGE, Tableau, td, useAction, VERT } from "./commun";

/* Semences et produits phytosanitaires : semenciers, catalogue proposé à la vente, offres, commandes. */

const STATUTS: Record<Semencier["statut"], { l: string; c: string }> = { en_attente: { l: "À valider", c: AMBRE }, active: { l: "Actif", c: VERT }, inactive: { l: "Suspendu", c: GRIS }, rejetee: { l: "Rejeté", c: ROUGE } };

function Commission({ s, action, token }: { s: Semencier; action: ReturnType<typeof useAction>; token: string }) {
  const [v, setV] = useState<number | null>(s.taux_commission);
  return <div className="flex items-center gap-1.5"><InputNumber size="small" min={0} max={50} step={0.5} value={v} onChange={setV} className="w-20" addonAfter="%" aria-label={`Commission de ${s.nom}`} />{v !== null && v !== s.taux_commission ? <Button size="small" type="primary" disabled={action.isLoading} onClick={() => action.mutate(() => _reglerSemencier(s.id, { taux_commission: v }, token))}>OK</Button> : null}</div>;
}

function OngletSemenciers({ token, isSuperAdmin }: { token: string; isSuperAdmin: boolean }) {
  const { data, isLoading, error } = useQuery([CLE, "semenciers"], () => _semenciers(token));
  const action = useAction();
  const [q, setQ] = useState("");
  const [rejet, setRejet] = useState<Semencier | null>(null);
  const rows = useMemo(() => { const m = norm(q); return (data || []).filter((s) => !m || norm([s.nom, s.phone, s.province, s.numero_agrement].join(" ")).includes(m)).sort((a, b) => Number(b.statut === "en_attente") - Number(a.statut === "en_attente")); }, [data, q]);
  return (
    <div className="space-y-3">
      <Input allowClear prefix={<Search className="h-4 w-4 text-slate-400" />} placeholder="Nom, téléphone, agrément…" className="max-w-sm" value={q} onChange={(e) => setQ(e.target.value)} />
      {!rows.length ? <Etat chargement={isLoading} erreur={error} vide={q ? "Aucun semencier ne correspond." : "Aucune demande pour le moment. Les semenciers s'inscrivent sur kivugreen.cd/espace-semencier."} /> : (
        <Tableau min={980} colonnes={["Semencier", "Agrément déclaré", "Peut vendre", "Commission", "Offres", "Statut", ""]}>
          {rows.map((s) => (
            <tr key={s.id}>
              <td className={td}><p className="font-semibold text-slate-900">{s.nom}</p><p>{s.libelle_structure}</p><p className="tabular-nums">{[s.phone, s.contact_nom].filter(Boolean).join(" · ")}</p><p className="text-slate-500">{[s.adresse, s.province].filter(Boolean).join(", ")}</p>{s.presentation ? <p className="mt-1 max-w-[320px] text-slate-500">{s.presentation}</p> : null}{s.statut === "rejetee" ? <p className="mt-1 text-rose-700">Motif : {s.motif_rejet}</p> : null}</td>
              <td className={td}>{s.numero_agrement}<br /><span className="text-slate-500">Demande du {date(s.createdAt)}</span></td>
              <td className={td}><div className="flex flex-col gap-1">{([["vend_semences", "Semences"], ["vend_phyto", "Phytosanitaires"]] as const).map(([k, l]) => <Checkbox key={k} checked={s[k]} disabled={!isSuperAdmin || action.isLoading || s.statut === "rejetee"} onChange={(e) => action.mutate(() => _reglerSemencier(s.id, { [k]: e.target.checked }, token))}>{l}</Checkbox>)}</div></td>
              <td className={td}>{isSuperAdmin && s.statut !== "rejetee" ? <Commission key={s.taux_commission} s={s} action={action} token={token} /> : `${s.taux_commission} %`}</td>
              <td className={`${td} tabular-nums`}>{s.offres}</td>
              <td className={td}><Pastille {...STATUTS[s.statut]} /></td>
              <td className={`${td} text-right`}><div className="flex justify-end gap-2">
                {s.statut === "en_attente" ? <>
                  <Button size="small" danger onClick={() => setRejet(s)}>Rejeter</Button>
                  <Popconfirm title={`Agrément de ${s.nom} vérifié ?`} description={`Un SMS sera envoyé au ${s.phone}.`} okText="Valider" cancelText="Annuler" disabled={!isSuperAdmin} onConfirm={() => action.mutate(() => _validerSemencier(s.id, token))}><Button size="small" type="primary" disabled={!isSuperAdmin || action.isLoading} title={isSuperAdmin ? undefined : "Réservé au super-administrateur"}>Valider</Button></Popconfirm>
                </> : s.statut !== "rejetee" && isSuperAdmin ? <Popconfirm title={s.statut === "active" ? "Suspendre ce semencier ?" : "Réactiver ce semencier ?"} description={s.statut === "active" ? "Ses offres quittent le site. Il ne peut plus ouvrir son espace." : "Ses offres reviennent sur le site."} okText={s.statut === "active" ? "Suspendre" : "Réactiver"} cancelText="Annuler" onConfirm={() => action.mutate(() => _reglerSemencier(s.id, { actif: s.statut !== "active" }, token))}><Button size="small" danger={s.statut === "active"} disabled={action.isLoading}>{s.statut === "active" ? "Suspendre" : "Réactiver"}</Button></Popconfirm> : null}
              </div></td>
            </tr>
          ))}
        </Tableau>
      )}
      <DemanderTexte titre={`Rejeter la demande de ${rejet?.nom ?? ""}`} aide="Le motif est envoyé par SMS." champ="Motif" bouton="Rejeter" ouvert={!!rejet} onFermer={() => setRejet(null)} onValider={(m) => { const id = rejet!.id; action.mutate(() => _rejeterSemencier(id, m, token)); }} />
    </div>
  );
}

function OngletOffres({ token }: { token: string }) {
  const { data, isLoading, error } = useQuery([CLE, "offres"], () => _offres(token));
  const action = useAction();
  const [q, setQ] = useState("");
  const [cible, setCible] = useState<Offre | null>(null);
  const rows = useMemo(() => { const m = norm(q); return (data || []).filter((o) => !m || norm([o.produit.nom, o.produit.categorie, o.semencier.nom, o.numero_lot].join(" ")).includes(m)); }, [data, q]);
  const etat = (o: Offre) => o.suspendue ? <Pastille l="Suspendue" c={ROUGE} /> : o.semencier.statut !== "active" ? <Pastille l="Semencier suspendu" c={GRIS} /> : !o.produit.en_vente ? <Pastille l="Produit hors vente" c={GRIS} /> : o.disponible ? <Pastille l="En ligne" c={VERT} /> : <Pastille l={!o.en_ligne ? "Masquée" : o.stock < 1 ? "Stock épuisé" : "Lot périmé"} c={AMBRE} />;
  return (
    <div className="space-y-3">
      <Input allowClear prefix={<Search className="h-4 w-4 text-slate-400" />} placeholder="Produit, semencier, lot…" className="max-w-sm" value={q} onChange={(e) => setQ(e.target.value)} />
      {!rows.length ? <Etat chargement={isLoading} erreur={error} vide={q ? "Aucune offre ne correspond." : "Aucune offre : les semenciers validés les ajoutent depuis leur espace."} /> : (
        <Tableau min={940} colonnes={["Produit", "Semencier", "Prix", "Stock", "Lot", "État", ""]}>
          {rows.map((o) => (
            <tr key={o.id}>
              <td className={td}><p className="font-semibold text-slate-900">{o.produit.nom}</p><p className="text-slate-500">{[o.produit.categorie, o.libelle_classe].filter(Boolean).join(" · ")}</p></td>
              <td className={td}>{o.semencier.nom}</td>
              <td className={`${td} whitespace-nowrap`}><b className="tabular-nums text-slate-900">{prix(o.prix, o.devise)}</b><br />pour {o.conditionnement}</td>
              <td className={`${td} tabular-nums`}>{o.stock}</td>
              <td className={td}>{o.numero_lot}<br /><span className="text-slate-500">{[o.numero_certificat && `Certificat ${o.numero_certificat}`, o.date_expiration && `jusqu'au ${date(o.date_expiration)}`].filter(Boolean).join(", ")}</span></td>
              <td className={td}>{etat(o)}{o.motif_suspension ? <p className="mt-1 text-[12px] text-rose-700">{o.motif_suspension}</p> : null}</td>
              <td className={`${td} text-right`}>{o.suspendue ? <Button size="small" disabled={action.isLoading} onClick={() => action.mutate(() => _modererOffre(o.id, false, "", token))}>Rétablir</Button> : <Button size="small" danger onClick={() => setCible(o)}>Suspendre</Button>}</td>
            </tr>
          ))}
        </Tableau>
      )}
      <DemanderTexte titre="Suspendre l'offre" aide="L'offre disparaît du site. Le motif est montré au semencier." champ="Motif" bouton="Suspendre" ouvert={!!cible} onFermer={() => setCible(null)} onValider={(m) => { const id = cible!.id; action.mutate(() => _modererOffre(id, true, m, token)); }} />
    </div>
  );
}

const COULEURS: Record<StatutCommande, string> = { a_payer: GRIS, payee: AMBRE, prete: BLEU, expediee: BLEU, livree: VERT, annulee: ROUGE };
const FILTRES: Record<string, (c: Commande) => boolean> = {
  payees: (c) => c.statut !== "a_payer", encours: (c) => ["payee", "prete", "expediee"].includes(c.statut), averser: (c) => c.statut === "livree" && !c.verse_le, rembourser: (c) => c.a_rembourser > 0, apayer: (c) => c.statut === "a_payer", toutes: () => true,
};
const somme = (rows: Commande[], f: (c: Commande) => number) => Object.entries(rows.reduce<Record<string, number>>((t, c) => ({ ...t, [c.devise]: (t[c.devise] || 0) + f(c) }), {})).filter(([, n]) => n).map(([d, n]) => prix(n, d)).join(" + ") || "0";

function OngletCommandes({ token, isSuperAdmin }: { token: string; isSuperAdmin: boolean }) {
  const { data, isLoading, error } = useQuery([CLE, "commandes"], () => _commandes(token));
  const action = useAction();
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState("payees");
  const [annuler, setAnnuler] = useState<Commande | null>(null);
  const [verser, setVerser] = useState<Commande | null>(null);
  const toutes = data || [];
  const rows = toutes.filter((c) => FILTRES[filtre](c) && norm([c.reference, c.acheteur_nom, c.acheteur_phone, c.semencier?.nom].join(" ")).includes(norm(q)));
  const vendues = toutes.filter((c) => !["a_payer", "annulee"].includes(c.statut));
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-slate-600">Ventes : <b className="tabular-nums text-slate-900">{somme(vendues, (c) => c.total)}</b> · commissions : <b className="tabular-nums text-slate-900">{somme(vendues, (c) => c.commission)}</b> · à verser aux semenciers : <b className="tabular-nums text-slate-900">{somme(toutes.filter(FILTRES.averser), (c) => c.net)}</b> · à rembourser : <b className="tabular-nums text-slate-900">{somme(toutes, (c) => c.a_rembourser)}</b></p>
      <div className="flex flex-wrap gap-2">
        <Input allowClear prefix={<Search className="h-4 w-4 text-slate-400" />} placeholder="Référence, client, semencier…" className="max-w-sm" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select value={filtre} onChange={setFiltre} className="w-56" options={[{ value: "payees", label: "Commandes payées" }, { value: "encours", label: "À livrer" }, { value: "averser", label: "À verser au semencier" }, { value: "rembourser", label: "À rembourser" }, { value: "apayer", label: "Non payées" }, { value: "toutes", label: "Toutes" }]} />
      </div>
      {!rows.length ? <Etat chargement={isLoading} erreur={error} vide="Aucune commande ici." /> : (
        <Tableau min={1020} colonnes={["Commande", "Client", "Produits", "Semencier", "Montant", "Statut", ""]}>
          {rows.map((c) => (
            <tr key={c.id}>
              <td className={`${td} whitespace-nowrap`}><b className="text-slate-900">{c.reference}</b><br />{date(c.createdAt)}</td>
              <td className={td}><b className="text-slate-900">{c.acheteur_nom}</b><br /><span className="tabular-nums">{c.acheteur_phone}</span><br /><span className="text-slate-500">{c.remise === "livraison" ? c.adresse : "Retrait chez le vendeur"}</span></td>
              <td className={td}>{c.lignes.map((l) => <p key={l.id}>{l.qte} × {l.nom}, {l.conditionnement}<span className="text-slate-500">{l.numero_lot ? ` (lot ${l.numero_lot})` : ""}</span></p>)}</td>
              <td className={td}>{c.semencier?.nom}<br /><span className="tabular-nums">{c.semencier?.phone}</span></td>
              <td className={`${td} whitespace-nowrap tabular-nums`}><b className="text-slate-900">{prix(c.total, c.devise)}</b><br /><span className="text-slate-500">Commission {prix(c.commission, c.devise)}<br />Au semencier {prix(c.net, c.devise)}</span></td>
              <td className={td}><Pastille l={c.libelle_statut} c={COULEURS[c.statut]} />{c.stock_insuffisant && c.statut !== "annulee" ? <p className="mt-1 text-[12px] font-semibold text-amber-700">Stock insuffisant au paiement</p> : null}{c.a_rembourser ? <p className="mt-1 text-[12px] font-semibold text-rose-700">À rembourser : {prix(c.a_rembourser, c.devise)}</p> : null}{c.motif_annulation ? <p className="mt-1 text-[12px] text-slate-500">{c.motif_annulation}</p> : null}{c.verse_le ? <p className="mt-1 text-[12px] text-slate-500">Versé le {date(c.verse_le)}, {c.versement_reference}</p> : null}</td>
              <td className={`${td} text-right`}>{!isSuperAdmin ? null : c.statut === "livree" && !c.verse_le ? <Button size="small" type="primary" onClick={() => setVerser(c)}>Noter le versement</Button> : !["livree", "annulee"].includes(c.statut) ? <Button size="small" danger onClick={() => setAnnuler(c)}>Annuler</Button> : null}</td>
            </tr>
          ))}
        </Tableau>
      )}
      <DemanderTexte titre={`Annuler la commande ${annuler?.reference ?? ""}`} aide={annuler?.date_paiement ? `Le client a payé ${prix(annuler.total, annuler.devise)} : vous devrez le rembourser vous-même. Le motif lui est envoyé par SMS.` : "Le motif est envoyé au client par SMS."} champ="Motif" bouton="Annuler la commande" ouvert={!!annuler} onFermer={() => setAnnuler(null)} onValider={(m) => { const id = annuler!.id; action.mutate(() => _annulerCommande(id, m, token)); }} />
      <DemanderTexte danger={false} titre="Noter le versement au semencier" aide={verser ? `Indiquez la référence du versement de ${prix(verser.net, verser.devise)} déjà fait à ${verser.semencier?.nom}. Aucun argent n'est envoyé d'ici.` : ""} champ="Référence du versement" bouton="Enregistrer" ouvert={!!verser} onFermer={() => setVerser(null)} onValider={(m) => { const id = verser!.id; action.mutate(() => _noterVersement(id, m, token)); }} />
    </div>
  );
}

export default function PageSemences() {
  const { token, isSuperAdmin } = useAuth();
  const [onglet, setOnglet] = useState<"semenciers" | "catalogue" | "offres" | "commandes">("semenciers");
  const onglets = [{ cle: "semenciers", libelle: "Semenciers", Icone: Store }, { cle: "catalogue", libelle: "Catalogue", Icone: Sprout }, { cle: "offres", libelle: "Offres", Icone: PackageSearch }, { cle: "commandes", libelle: "Commandes", Icone: ShoppingBag }] as const;
  return (
    <div className="space-y-5 p-1">
      <div><h1 className="text-[22px] font-extrabold text-slate-900">Semences &amp; phytosanitaires</h1><p className="text-[13px] text-slate-500">Choisissez ce qui peut être vendu sur kivugreen.cd/semences, et par qui.</p></div>
      <div className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
        {onglets.map((o) => <button key={o.cle} onClick={() => setOnglet(o.cle)} aria-pressed={onglet === o.cle} className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition ${onglet === o.cle ? "bg-white text-emerald-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}><o.Icone className="h-4 w-4" />{o.libelle}</button>)}
      </div>
      {!token ? <div className="grid h-48 place-items-center"><Spin /></div>
        : onglet === "semenciers" ? <OngletSemenciers token={token} isSuperAdmin={!!isSuperAdmin} />
        : onglet === "catalogue" ? <OngletCatalogue token={token} />
        : onglet === "offres" ? <OngletOffres token={token} />
        : <OngletCommandes token={token} isSuperAdmin={!!isSuperAdmin} />}
    </div>
  );
}
