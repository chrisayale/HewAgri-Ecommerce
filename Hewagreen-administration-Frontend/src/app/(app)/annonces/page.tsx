"use client";

import { Button, Drawer, Empty, Input, InputNumber, Modal, Popconfirm, Select, Spin, Switch, message } from "antd";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";
import { CalendarClock, LandPlot, MapPin, Megaphone, Phone, Plus, Search, Tractor, Users } from "lucide-react";
import useAuth from "@/controller/hooks/useAuth";
import { baseURL } from "@/controller/api/config/baseUrl";
import {
  _annonces, _annonceurs, _basculerAnnonceur, _enregistrerTarif, _modererAnnonce, _rejeterAnnonceur, _supprimerTarif, _tarifs, _validerAnnonceur,
  Annonce, Annonceur, Devise, StatutAnnonce, StatutAnnonceur, TarifVisibilite,
} from "@/controller/tanstack/annonces/annonces.service";

/* Espace annonceur : demandes à valider, modération des annonces, prix de la visibilité. */

const norm = (s?: string | null) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const prix = (n: number, d: string) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: d === "USD" ? 2 : 0 })} ${d}`;
const photo = (f: string) => (/^https?:/.test(f) ? f : `${baseURL}/${f.replace(/^\/+/, "")}`);

const STATUTS_ANNONCEUR: Record<StatutAnnonceur, { l: string; c: string }> = {
  en_attente: { l: "À valider", c: "bg-amber-50 text-amber-700 ring-amber-200" },
  active: { l: "Actif", c: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  inactive: { l: "Suspendu", c: "bg-slate-100 text-slate-600 ring-slate-200" },
  rejetee: { l: "Rejeté", c: "bg-rose-50 text-rose-700 ring-rose-200" },
};
const STATUTS_ANNONCE: Record<StatutAnnonce, { l: string; c: string }> = {
  publiee: { l: "En ligne", c: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  en_attente_paiement: { l: "Paiement en attente", c: "bg-amber-50 text-amber-700 ring-amber-200" },
  brouillon: { l: "Non publiée", c: "bg-slate-100 text-slate-600 ring-slate-200" },
  expiree: { l: "Expirée", c: "bg-slate-100 text-slate-600 ring-slate-200" },
  conclue: { l: "Vendue ou louée", c: "bg-sky-50 text-sky-700 ring-sky-200" },
  suspendue: { l: "Suspendue", c: "bg-rose-50 text-rose-700 ring-rose-200" },
};
const Pastille = ({ s }: { s: { l: string; c: string } }) => <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset ${s.c}`}>{s.l}</span>;
const th = "px-4 py-2.5 text-left text-[12px] font-semibold text-slate-500";
const td = "px-4 py-3 align-top text-[13px] text-slate-700";
const Etat = ({ chargement, erreur, vide }: { chargement: boolean; erreur: any; vide: string }) => (
  <div className="grid min-h-[180px] place-items-center rounded-xl border border-slate-200 bg-white p-6 text-center text-[13px]">
    {chargement ? <Spin /> : erreur ? <p className="font-semibold text-rose-700">{erreur.message}</p> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={vide} />}
  </div>
);

/** Lance une action, affiche le message du serveur et recharge les listes. */
function useAction() {
  const qc = useQueryClient();
  return useMutation((f: () => Promise<any>) => f(), {
    onSuccess: (r) => { message.success(typeof r === "string" ? r : "Enregistré."); qc.invalidateQueries("annonces-admin"); },
    onError: (e: any) => { message.error(e.message); },
  });
}

/** Demande un motif avant un rejet ou une suspension. */
function DemanderMotif({ titre, aide, bouton, ouvert, onFermer, onValider }: { titre: string; aide: string; bouton: string; ouvert: boolean; onFermer: () => void; onValider: (motif: string) => void }) {
  const [motif, setMotif] = useState("");
  return (
    <Modal title={titre} open={ouvert} onCancel={onFermer} afterClose={() => setMotif("")} okText={bouton} cancelText="Annuler" okButtonProps={{ danger: true, disabled: motif.trim().length < 3 }} onOk={() => { onValider(motif.trim()); onFermer(); }}>
      <p className="mb-2 text-[13px] text-slate-600">{aide}</p>
      <Input.TextArea rows={3} maxLength={500} value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Motif" />
    </Modal>
  );
}

/* ------------------------------------------------------------------ */

function OngletAnnonceurs({ token, isSuperAdmin }: { token: string; isSuperAdmin: boolean }) {
  const { data, isLoading, error } = useQuery(["annonces-admin", "annonceurs"], () => _annonceurs(token));
  const action = useAction();
  const [q, setQ] = useState("");
  const [rejet, setRejet] = useState<Annonceur | null>(null);
  const rows = useMemo(() => {
    const m = norm(q);
    return (data || []).filter((a) => !m || norm([a.nom, a.phone, a.email, a.adresse, a.activite].join(" ")).includes(m)).sort((a, b) => Number(b.statut === "en_attente") - Number(a.statut === "en_attente"));
  }, [data, q]);

  return (
    <div className="space-y-3">
      <Input allowClear prefix={<Search className="h-4 w-4 text-slate-400" />} placeholder="Nom, téléphone…" className="max-w-sm" value={q} onChange={(e) => setQ(e.target.value)} />
      {!rows.length ? <Etat chargement={isLoading} erreur={error} vide={q ? "Aucun annonceur ne correspond." : "Aucune demande pour le moment."} /> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-slate-200 bg-slate-50"><tr><th className={th}>Annonceur</th><th className={th}>Veut publier</th><th className={th}>Demande</th><th className={th}>Annonces</th><th className={th}>Statut</th><th className={th} /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((a) => (
                <tr key={a.id}>
                  <td className={td}><p className="font-semibold text-slate-900">{a.nom}</p><p className="tabular-nums">{a.phone}</p>{a.email || a.adresse ? <p className="text-slate-500">{[a.email, a.adresse].filter(Boolean).join(" · ")}</p> : null}</td>
                  <td className={`${td} max-w-[320px]`}>{a.activite}{a.statut === "rejetee" ? <p className="mt-1 text-rose-700">Motif : {a.motif_rejet}</p> : null}</td>
                  <td className={`${td} whitespace-nowrap`}>{date(a.createdAt)}</td>
                  <td className={`${td} tabular-nums`}>{a.annonces}</td>
                  <td className={td}><Pastille s={STATUTS_ANNONCEUR[a.statut]} /></td>
                  <td className={`${td} text-right`}>
                    <div className="flex justify-end gap-2">
                      {a.statut === "en_attente" ? (
                        <>
                          <Button size="small" danger onClick={() => setRejet(a)}>Rejeter</Button>
                          <Popconfirm title={`Valider ${a.nom} ?`} description={`Un SMS sera envoyé au ${a.phone}.`} okText="Valider" cancelText="Annuler" disabled={!isSuperAdmin} onConfirm={() => action.mutate(() => _validerAnnonceur(a.id, token))}>
                            <Button size="small" type="primary" disabled={!isSuperAdmin || action.isLoading} title={isSuperAdmin ? undefined : "Réservé au super-administrateur"}>Valider</Button>
                          </Popconfirm>
                        </>
                      ) : a.statut === "active" || a.statut === "inactive" ? (
                        <Popconfirm title={a.statut === "active" ? "Suspendre cet annonceur ?" : "Réactiver cet annonceur ?"} description={a.statut === "active" ? "Toutes ses annonces seront masquées." : "Ses annonces encore payées reviennent en ligne."} okText={a.statut === "active" ? "Suspendre" : "Réactiver"} cancelText="Annuler" onConfirm={() => action.mutate(() => _basculerAnnonceur(a.id, token))}>
                          <Button size="small" danger={a.statut === "active"} disabled={action.isLoading}>{a.statut === "active" ? "Suspendre" : "Réactiver"}</Button>
                        </Popconfirm>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <DemanderMotif titre={`Rejeter la demande de ${rejet?.nom ?? ""}`} aide="Le motif est envoyé par SMS à cette personne." bouton="Rejeter" ouvert={!!rejet} onFermer={() => setRejet(null)} onValider={(m) => { const id = rejet!.id; action.mutate(() => _rejeterAnnonceur(id, m, token)); }} />
    </div>
  );
}

/* ------------------------------------------------------------------ */

function OngletAnnonces({ token }: { token: string }) {
  const { data, isLoading, error } = useQuery(["annonces-admin", "annonces"], () => _annonces(token));
  const action = useAction();
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [operation, setOperation] = useState("");
  const [statut, setStatut] = useState("");
  const [ouverte, setOuverte] = useState<number | null>(null);
  const [aSuspendre, setASuspendre] = useState<Annonce | null>(null);

  const rows = useMemo(() => {
    const m = norm(q);
    return (data || []).filter((a) => (!type || a.type === type) && (!operation || a.operation === operation) && (!statut || a.statut === statut) && (!m || norm([a.titre, a.reference, a.adresse, a.province, a.annonceur?.nom, a.phone_contact].join(" ")).includes(m)));
  }, [data, q, type, operation, statut]);
  const recettes = useMemo(() => {
    const t: Record<string, number> = {};
    (data || []).forEach((a) => a.paiements.filter((p) => p.statut === "paye").forEach((p) => { t[p.devise] = (t[p.devise] || 0) + p.prix; }));
    return Object.entries(t).map(([d, n]) => prix(n, d)).join(" + ") || "0 USD";
  }, [data]);
  const a = data?.find((x) => x.id === ouverte);

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-slate-600"><b className="text-slate-900">{(data || []).filter((x) => x.statut === "publiee").length}</b> en ligne sur {(data || []).length} · visibilité encaissée : <b className="tabular-nums text-slate-900">{recettes}</b></p>
      <div className="flex flex-wrap gap-2">
        <Input allowClear prefix={<Search className="h-4 w-4 text-slate-400" />} placeholder="Titre, référence, annonceur…" className="max-w-sm" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select value={operation} onChange={setOperation} className="w-36" options={[{ value: "", label: "Vente et location" }, { value: "vente", label: "À vendre" }, { value: "location", label: "À louer" }]} />
        <Select value={type} onChange={setType} className="w-44" options={[{ value: "", label: "Parcelles et matériel" }, { value: "parcelle", label: "Parcelles" }, { value: "materiel", label: "Matériel agricole" }]} />
        <Select value={statut} onChange={setStatut} className="w-48" options={[{ value: "", label: "Tous les statuts" }, ...Object.entries(STATUTS_ANNONCE).map(([value, s]) => ({ value, label: s.l }))]} />
      </div>
      {!rows.length ? <Etat chargement={isLoading} erreur={error} vide={data?.length ? "Aucune annonce ne correspond à ces filtres." : "Aucune annonce pour le moment."} /> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[860px]">
            <thead className="border-b border-slate-200 bg-slate-50"><tr><th className={th}>Annonce</th><th className={th}>Prix</th><th className={th}>Annonceur</th><th className={th}>Visible jusqu&apos;au</th><th className={th}>Vues</th><th className={th}>Statut</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((x) => (
                <tr key={x.id} onClick={() => setOuverte(x.id)} className="cursor-pointer hover:bg-slate-50">
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      <span className="grid h-12 w-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100 text-slate-400">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {x.images[0] ? <img src={photo(x.images[0])} alt="" loading="lazy" className="h-full w-full object-cover" /> : x.type === "parcelle" ? <LandPlot className="h-5 w-5" /> : <Tractor className="h-5 w-5" />}
                      </span>
                      <div><button type="button" className="text-left font-semibold text-slate-900 hover:underline">{x.titre}</button><p className="text-slate-500">{x.operation === "vente" ? "À vendre" : "À louer"} · {x.type === "parcelle" ? `${x.superficie_ha?.toLocaleString("fr-FR")} ha` : x.libelle_categorie} · {x.reference}</p></div>
                    </div>
                  </td>
                  <td className={`${td} whitespace-nowrap font-semibold tabular-nums`}>{x.tarifs_location.length ? `${prix(x.prix, x.devise)} / ${x.tarifs_location.reduce((m, t) => (t.prix < m.prix ? t : m)).libelle}` : prix(x.prix, x.devise)}</td>
                  <td className={td}>{x.annonceur?.nom || "—"}</td>
                  <td className={`${td} whitespace-nowrap`}>{date(x.date_expiration)}</td>
                  <td className={`${td} tabular-nums`}>{x.vues}</td>
                  <td className={td}><Pastille s={STATUTS_ANNONCE[x.statut]} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Drawer open={!!a} onClose={() => setOuverte(null)} width={560} title={a?.titre} extra={a ? (a.statut === "suspendue"
        ? <Button type="primary" disabled={action.isLoading} onClick={() => action.mutate(() => _modererAnnonce(a.id, false, "", token))}>Rétablir</Button>
        : <Button danger disabled={action.isLoading} onClick={() => setASuspendre(a)}>Suspendre</Button>) : null}>
        {a ? (
          <div className="space-y-5 text-[13.5px] text-slate-700">
            <div className="flex flex-wrap items-center gap-2"><Pastille s={STATUTS_ANNONCE[a.statut]} /><span className="text-slate-500">{a.reference} · créée le {date(a.createdAt)}</span></div>
            {a.motif_suspension ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-rose-800">Motif : {a.motif_suspension}</p> : null}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {a.images.length ? <div className="grid grid-cols-3 gap-2">{a.images.map((i) => <a key={i} href={photo(i)} target="_blank" rel="noreferrer"><img src={photo(i)} alt="Photo de l'annonce" className="aspect-[4/3] w-full rounded-lg object-cover" /></a>)}</div> : <p className="text-slate-500">Aucune photo.</p>}
            {a.description ? <p className="whitespace-pre-line">{a.description}</p> : null}
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {(a.tarifs_location.length ? a.tarifs_location : [{ libelle: "Prix de vente", prix: a.prix }]).map((t) => <li key={t.libelle} className="flex justify-between px-3 py-2"><span>{t.libelle}</span><b className="tabular-nums">{prix(t.prix, a.devise)}</b></li>)}
            </ul>
            <div className="space-y-1.5">
              <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-slate-400" />{[a.adresse, a.territoire, a.province].filter(Boolean).join(", ")}{a.gps_latitude !== null ? <a className="font-semibold text-emerald-700 hover:underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${a.gps_latitude},${a.gps_longitude}&t=k`}>Voir sur la carte</a> : null}</p>
              <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-slate-400" />{a.phone_contact}</p>
              {a.type === "parcelle" ? <p className="flex items-center gap-2"><LandPlot className="h-4 w-4 text-slate-400" />{a.superficie_ha?.toLocaleString("fr-FR")} ha, {a.superficie_mesuree ? "mesurés au GPS" : "déclarés"}</p> : null}
              {a.cultures.length || a.culture_autre ? <p>Cultures : {[...a.cultures.map((c) => (c.reussie ? `${c.libelle} (déjà réussie)` : c.libelle)), a.culture_autre].filter(Boolean).join(", ")}</p> : null}
            </div>
            <div>
              <h3 className="mb-2 font-semibold text-slate-900">Paiements de la visibilité</h3>
              {!a.paiements.length ? <p className="text-slate-500">Aucun paiement.</p> : (
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {a.paiements.map((p) => <li key={p.id} className="flex items-start justify-between gap-3 px-3 py-2"><span>{p.mois} mois, {date(p.createdAt)}<br /><span className="text-[12px] text-slate-500">{p.reference}{p.fin ? ` · du ${date(p.debut)} au ${date(p.fin)}` : ""}</span></span><span className="text-right"><b className="tabular-nums">{prix(p.prix, p.devise)}</b><br /><span className={`text-[12px] font-semibold ${p.statut === "paye" ? "text-emerald-700" : p.statut === "echoue" ? "text-rose-700" : "text-amber-700"}`}>{p.statut === "paye" ? "Payé" : p.statut === "echoue" ? "Échoué" : "En attente"}</span></span></li>)}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Drawer>
      <DemanderMotif titre="Suspendre l'annonce" aide="L'annonce disparaît du site. Le motif est montré à la personne qui l'a publiée." bouton="Suspendre" ouvert={!!aSuspendre} onFermer={() => setASuspendre(null)} onValider={(m) => { const id = aSuspendre!.id; action.mutate(() => _modererAnnonce(id, true, m, token)); }} />
    </div>
  );
}

/* ------------------------------------------------------------------ */

type Brouillon = { id?: number; mois: number | null; prix: number | null; devise: Devise; actif: boolean };

function LigneTarif({ t, token, lectureSeule }: { t: TarifVisibilite; token: string; lectureSeule: boolean }) {
  const [v, setV] = useState<Brouillon>(t);
  const action = useAction();
  const modifie = v.prix !== t.prix || v.devise !== t.devise || v.actif !== t.actif;
  return (
    <tr>
      <td className={`${td} align-middle font-semibold text-slate-900`}>{t.mois} mois</td>
      <td className={td}><div className="flex gap-2"><InputNumber min={0} value={v.prix} disabled={lectureSeule} onChange={(prix) => setV({ ...v, prix })} className="w-32" aria-label={`Prix pour ${t.mois} mois`} /><Select value={v.devise} disabled={lectureSeule} onChange={(devise) => setV({ ...v, devise })} className="w-20" options={[{ value: "USD" }, { value: "CDF" }]} /></div></td>
      <td className={`${td} align-middle`}><label className="inline-flex items-center gap-2"><Switch size="small" checked={v.actif} disabled={lectureSeule} onChange={(actif) => setV({ ...v, actif })} />{v.actif ? "Proposée" : "Masquée"}</label></td>
      <td className={`${td} text-right`}>
        {lectureSeule ? null : (
          <div className="flex justify-end gap-2">
            <Popconfirm title={`Supprimer la durée ${t.mois} mois ?`} description="Les annonces déjà payées ne changent pas." okText="Supprimer" cancelText="Annuler" onConfirm={() => action.mutate(() => _supprimerTarif(t.id, token))}><Button danger>Supprimer</Button></Popconfirm>
            <Button type="primary" disabled={!modifie} loading={action.isLoading} onClick={() => action.mutate(() => _enregistrerTarif({ id: t.id, mois: t.mois, prix: v.prix ?? 0, devise: v.devise, actif: v.actif }, token))}>Enregistrer</Button>
          </div>
        )}
      </td>
    </tr>
  );
}

function OngletTarifs({ token, isSuperAdmin }: { token: string; isSuperAdmin: boolean }) {
  const { data, isLoading, error } = useQuery(["annonces-admin", "tarifs"], () => _tarifs(token));
  const action = useAction();
  const vide: Brouillon = { mois: null, prix: null, devise: "USD", actif: true };
  const [n, setN] = useState<Brouillon>(vide);
  return (
    <div className="max-w-3xl space-y-4">
      <p className="text-[13px] text-slate-600">Prix payé par mobile money pour qu&apos;une annonce reste en ligne. Un changement s&apos;applique aux prochains paiements ; les annonces déjà payées gardent leur échéance.</p>
      {data?.length && !data.some((t) => t.actif) ? <p className="rounded-xl bg-amber-50 px-4 py-3 text-[13px] font-medium text-amber-900 ring-1 ring-amber-200">Aucune durée n&apos;est proposée : personne ne peut publier. Fixez un prix, activez la durée, puis enregistrez.</p> : null}
      {!data?.length ? <Etat chargement={isLoading} erreur={error} vide="Aucune durée. Ajoutez la première ci-dessous." /> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[620px]"><thead className="border-b border-slate-200 bg-slate-50"><tr><th className={th}>Durée</th><th className={th}>Prix</th><th className={th}>Sur le site</th><th className={th} /></tr></thead>
            <tbody className="divide-y divide-slate-100">{data.map((t) => <LigneTarif key={`${t.id}-${t.prix}-${t.devise}-${t.actif}`} t={t} token={token} lectureSeule={!isSuperAdmin} />)}</tbody></table>
        </div>
      )}
      {isSuperAdmin ? (
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <label className="text-[12.5px] font-semibold text-slate-600">Durée en mois<br /><InputNumber min={1} max={24} precision={0} value={n.mois} onChange={(mois) => setN({ ...n, mois })} className="mt-1 w-28" /></label>
          <label className="text-[12.5px] font-semibold text-slate-600">Prix<br /><InputNumber min={0} value={n.prix} onChange={(p) => setN({ ...n, prix: p })} className="mt-1 w-32" /></label>
          <Select value={n.devise} onChange={(devise) => setN({ ...n, devise })} className="w-20" options={[{ value: "USD" }, { value: "CDF" }]} aria-label="Devise" />
          <Button icon={<Plus className="inline h-4 w-4" />} disabled={!n.mois || !n.prix} loading={action.isLoading} onClick={() => action.mutate(() => _enregistrerTarif({ mois: n.mois!, prix: n.prix!, devise: n.devise, actif: true }, token), { onSuccess: () => setN(vide) })}>Ajouter la durée</Button>
        </div>
      ) : <p className="text-[12.5px] text-slate-500">Seul le super-administrateur peut modifier les prix.</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */

export default function PageAnnonces() {
  const { token, isSuperAdmin } = useAuth();
  const [onglet, setOnglet] = useState<"annonceurs" | "annonces" | "tarifs">("annonceurs");
  const onglets = [
    { cle: "annonceurs", libelle: "Annonceurs", Icone: Users },
    { cle: "annonces", libelle: "Annonces", Icone: Megaphone },
    { cle: "tarifs", libelle: "Tarifs de visibilité", Icone: CalendarClock },
  ] as const;
  return (
    <div className="space-y-5 p-1">
      <div>
        <h1 className="text-[22px] font-extrabold text-slate-900">Annonces</h1>
        <p className="text-[13px] text-slate-500">Parcelles et matériel agricole à vendre ou à louer sur kivugreen.cd.</p>
      </div>
      <div className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
        {onglets.map((o) => (
          <button key={o.cle} onClick={() => setOnglet(o.cle)} aria-pressed={onglet === o.cle} className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition ${onglet === o.cle ? "bg-white text-emerald-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}><o.Icone className="h-4 w-4" />{o.libelle}</button>
        ))}
      </div>
      {!token ? <div className="grid h-48 place-items-center"><Spin /></div>
        : onglet === "annonceurs" ? <OngletAnnonceurs token={token} isSuperAdmin={!!isSuperAdmin} />
        : onglet === "annonces" ? <OngletAnnonces token={token} />
        : <OngletTarifs token={token} isSuperAdmin={!!isSuperAdmin} />}
    </div>
  );
}
