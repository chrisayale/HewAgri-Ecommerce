"use client";
import useAuth from "@/controller/hooks/useAuth";
import { _partenaires } from "@/controller/tanstack/partenaires/getPartenaires.service";
import {
  useAddPartenaire, useDeletePartenaire, useRejeterPartenaire, useToggleStatutPartenaire, useValiderPartenaire,
} from "@/controller/tanstack/partenaires/usePartenaireWorkflow";
import { frenchFormattedDate } from "@/lib/dates";
import { AutoComplete, Drawer, Form, Input, Modal, Popconfirm, Spin, Tooltip } from "antd";
import {
  Ban, CheckCircle2, Clock, Handshake, HeartHandshake, Landmark, Mail, Phone, Plus, Power, Search, ShieldCheck, Sprout, Tag, Trash2, Truck, User, XCircle,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import { useQuery } from "react-query";

/* statut : model.partenaires.ts (même cycle que les banques). */
const STATUTS: Record<string, { l: string; cls: string; Icone: any }> = {
  en_attente: { l: "En attente", cls: "bg-amber-50 text-amber-800 ring-amber-200", Icone: Clock },
  active: { l: "Actif", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", Icone: CheckCircle2 },
  inactive: { l: "Inactif", cls: "bg-slate-100 text-slate-600 ring-slate-200", Icone: Power },
  rejetee: { l: "Rejeté", cls: "bg-rose-50 text-rose-700 ring-rose-200", Icone: XCircle },
};
const ORDRE = ["en_attente", "active", "inactive", "rejetee"];
/* Types suggérés (champ libre côté serveur). */
const TYPES = [
  { v: "ONG", Icone: HeartHandshake, aide: "Accompagnement, formation, projets de développement" },
  { v: "Fournisseur d'intrants", Icone: Sprout, aide: "Semences, engrais, matériel agricole" },
  { v: "Institution publique", Icone: Landmark, aide: "Ministères, services agricoles, collectivités" },
  { v: "Transporteur", Icone: Truck, aide: "Collecte et acheminement des récoltes" },
  { v: "Assureur", Icone: ShieldCheck, aide: "Assurance récolte, bétail, crédit" },
  { v: "Bailleur de fonds", Icone: Handshake, aide: "Subventions et programmes de financement" },
];
const iconeType = (t?: string) => TYPES.find((x) => x.v.toLowerCase() === String(t ?? "").toLowerCase())?.Icone ?? Tag;
const nom = (u: any) => [u?.prenom, u?.nom, u?.postnom].filter(Boolean).join(" ").trim();

/**
 * Autres partenaires (ONG, fournisseurs, institutions…) - distincts des
 * banques. Compte de connexion (PIN) optionnel, voir
 * controller.partenaires.ts validerEtCreerCompte().
 */
const Home = () => {
  const { token } = useAuth();
  const { data, isLoading } = useQuery(["auth-partenaires", undefined], () => _partenaires(token!), {
    enabled: Boolean(token), retry: (n, e: any) => e?.response?.status !== 401 && n < 2,
  });
  const { mutateAsync: ajouter, isLoading: ajoutEnCours } = useAddPartenaire();
  const { mutateAsync: supprimer } = useDeletePartenaire();
  const { mutateAsync: rejeter, isLoading: rejetEnCours } = useRejeterPartenaire();
  const { mutateAsync: basculer } = useToggleStatutPartenaire();
  const { mutateAsync: valider } = useValiderPartenaire();

  const [statut, setStatut] = useState("tous");
  const [type, setType] = useState("tous");
  const [recherche, setRecherche] = useState("");
  const [detail, setDetail] = useState<any | null>(null);
  const [aRejeter, setARejeter] = useState<any | null>(null);
  const [motif, setMotif] = useState("");
  const [ajout, setAjout] = useState(false);
  const [form] = Form.useForm();

  const rows: any[] = useMemo(() => (data?.data?.rows ?? []) as any[], [data]);
  const types = useMemo(() => Array.from(new Set(rows.map((p) => p.type || "Non précisé"))).sort(), [rows]);
  const q = recherche.trim().toLowerCase();
  const base = rows.filter((p) => (type === "tous" || (p.type || "Non précisé") === type)
    && (!q || [p.nom, p.type, p.email, p.phone, p.description].some((v) => String(v ?? "").toLowerCase().includes(q))));
  const visibles = base.filter((p) => statut === "tous" || p.statut === statut);
  const compte = (s: string) => rows.filter((p) => p.statut === s).length;
  const avecCompte = rows.filter((p) => p.id_responsable).length;

  const enregistrer = async () => {
    const v = await form.validateFields();
    try { await ajouter({ credentials: v, token: token! }); setAjout(false); form.resetFields(); } catch (e) { console.error(e); }
  };
  const confirmerRejet = async () => {
    if (!motif.trim() || !aRejeter) return;
    try { await rejeter({ id: aRejeter.id, motif_rejet: motif.trim(), token: token! }); setARejeter(null); setMotif(""); setDetail(null); } catch (e) { console.error(e); }
  };

  const Statut = ({ s }: { s: string }) => { const x = STATUTS[s] ?? STATUTS.en_attente; return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${x.cls}`}><x.Icone className="h-3 w-3" />{x.l}</span>; };
  const Actions = ({ p }: { p: any }) => (
    <div className="flex flex-wrap gap-1.5">
      {p.statut === "en_attente" && (
        <>
          <Popconfirm title="Valider ce partenaire ?" description={p.phone ? "Un compte de connexion sera créé et un code PIN envoyé à son numéro." : "Sans téléphone : validé sans compte de connexion."} okText="Valider" cancelText="Annuler" onConfirm={() => valider({ id: p.id, token: token! })}>
            <button className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-emerald-800"><CheckCircle2 className="h-3.5 w-3.5" />Valider</button>
          </Popconfirm>
          <button onClick={() => { setARejeter(p); setMotif(""); }} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50"><Ban className="h-3.5 w-3.5" />Rejeter</button>
        </>
      )}
      {(p.statut === "active" || p.statut === "inactive") && (
        <Popconfirm title={p.statut === "active" ? "Désactiver ce partenaire ?" : "Réactiver ce partenaire ?"} okText="Confirmer" cancelText="Annuler" onConfirm={() => basculer({ id: p.id, token: token! })}>
          <button className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] font-semibold ring-1 ${p.statut === "active" ? "text-slate-700 ring-slate-200 hover:bg-slate-50" : "text-emerald-700 ring-emerald-200 hover:bg-emerald-50"}`}><Power className="h-3.5 w-3.5" />{p.statut === "active" ? "Désactiver" : "Réactiver"}</button>
        </Popconfirm>
      )}
    </div>
  );
  const Supprimer = ({ p }: { p: any }) => (
    <Popconfirm title="Supprimer ce partenaire ?" description="Il sera retiré de la liste des partenaires." okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true }} onConfirm={() => { supprimer({ id: p.id, token: token! }); setDetail(null); }}>
      <Tooltip title="Supprimer"><button aria-label={`Supprimer ${p.nom}`} className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button></Tooltip>
    </Popconfirm>
  );

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Autres partenaires</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">Les organisations qui travaillent avec HewAgri en dehors des banques : ONG, fournisseurs d&apos;intrants, institutions, transporteurs, assureurs, bailleurs.</p>
        </div>
        <button onClick={() => { form.resetFields(); setAjout(true); }} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800"><Plus className="h-4 w-4" />Ajouter un partenaire</button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Handshake, l: "Partenaires", v: String(rows.length), aide: rows.length ? `${types.length} type(s) d'organisation` : "aucun partenaire enregistré" },
          { Icone: CheckCircle2, l: "Actifs", v: String(compte("active")), aide: `${compte("inactive")} inactif(s) · ${compte("rejetee")} rejeté(s)` },
          { Icone: Clock, l: "Demandes à traiter", v: String(compte("en_attente")), aide: compte("en_attente") ? "en attente de validation" : "aucune demande en attente", alerte: compte("en_attente") > 0 },
          { Icone: User, l: "Avec compte de connexion", v: String(avecCompte), aide: "peuvent se connecter avec leur PIN" },
        ].map(({ Icone, l, v, aide, alerte }) => (
          <div key={l} className={`rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className={`h-3.5 w-3.5 ${alerte ? "text-amber-600" : "text-emerald-700"}`} />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]">{v}</p>
            <p className="truncate text-[11.5px] text-slate-500" title={aide}>{aide}</p>
          </div>
        ))}
      </div>

      {rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {["tous", ...ORDRE].map((k) => (
            <button key={k} onClick={() => setStatut(k)} className={`rounded-full px-3 py-1 text-[12.5px] ring-1 ${statut === k ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
              {k === "tous" ? "Tous" : STATUTS[k].l} <span className={statut === k ? "text-emerald-100" : "text-slate-400"}>{k === "tous" ? base.length : base.filter((p) => p.statut === k).length}</span>
            </button>
          ))}
          {types.length > 1 && (
            <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Type de partenaire" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[12.5px] text-slate-700">
              <option value="tous">Tous les types</option>{types.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          )}
          <Input allowClear prefix={<Search className="h-3.5 w-3.5 text-slate-400" />} placeholder="Nom, type, contact…" value={recherche} onChange={(e) => setRecherche(e.target.value)} className="ml-auto w-full sm:!w-60" aria-label="Rechercher un partenaire" />
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-16"><Spin /></div>
      ) : !rows.length ? (
        /* ------------------------------ Liste vide ------------------------------ */
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10">
          <div className="mx-auto max-w-2xl text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"><Handshake className="h-6 w-6" /></span>
            <p className="mt-3 text-[16px] font-bold text-slate-900">Aucun partenaire pour l&apos;instant</p>
            <p className="mt-1 text-[13px] text-slate-500">Ajoutez les organisations qui accompagnent les coopératives. Un partenaire ajouté ici est actif tout de suite ; avec un numéro de téléphone, il peut recevoir un compte de connexion.</p>
            <button onClick={() => { form.resetFields(); setAjout(true); }} className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"><Plus className="h-4 w-4" />Ajouter le premier partenaire</button>
          </div>
          <div className="mx-auto mt-8 grid max-w-4xl grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {TYPES.map(({ v, Icone, aide }) => (
              <button key={v} onClick={() => { form.resetFields(); form.setFieldsValue({ type: v }); setAjout(true); }} className="flex items-start gap-2.5 rounded-xl bg-slate-50/80 px-3 py-2.5 text-left ring-1 ring-slate-200 transition hover:bg-emerald-50/60 hover:ring-emerald-200">
                <Icone className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span><b className="block text-[13px] text-slate-800">{v}</b><span className="text-[11.5px] text-slate-500">{aide}</span></span>
              </button>
            ))}
          </div>
        </div>
      ) : !visibles.length ? (
        <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-[13px] text-slate-400">Aucun partenaire ne correspond aux filtres.</div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {visibles.map((p) => {
            const Icone = iconeType(p.type);
            return (
              <article key={p.id} className={`flex min-w-0 flex-col rounded-2xl border bg-white p-4 ${p.statut === "en_attente" ? "border-amber-200" : "border-slate-200/80"}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${p.statut === "active" ? "bg-emerald-700 text-white" : "bg-slate-100 text-slate-600"}`}><Icone className="h-5 w-5" /></span>
                    <div className="min-w-0">
                      <button onClick={() => setDetail(p)} className="block max-w-full truncate text-left text-[15px] font-bold text-slate-900 hover:text-emerald-800">{p.nom}</button>
                      <p className="text-[12px] text-slate-500">{p.type || "Type non précisé"}</p>
                    </div>
                  </div>
                  <Statut s={p.statut} />
                </div>
                {p.description && <p className="mt-2 line-clamp-2 text-[12.5px] text-slate-600">{p.description}</p>}
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-slate-500">
                  {p.phone && <span className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{p.phone}</span>}
                  {p.email && <span className="flex items-center gap-1"><Mail className="h-3.5 w-3.5" />{p.email}</span>}
                  <span className="flex items-center gap-1"><User className="h-3.5 w-3.5" />{p.__tbl_ecom_user ? nom(p.__tbl_ecom_user) : "Pas de compte de connexion"}</span>
                  <span>Depuis le {frenchFormattedDate(p.createdAt)}</span>
                </div>
                {p.statut === "rejetee" && p.motif_rejet && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-1.5 text-[12px] text-rose-800">Motif du rejet : {p.motif_rejet}</p>}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 [margin-top:0.85rem]">
                  <Actions p={p} />
                  <div className="ml-auto flex items-center gap-1">
                    <button onClick={() => setDetail(p)} className="rounded-lg px-2 py-1 text-[12.5px] font-semibold text-emerald-700 hover:bg-emerald-50">Détail</button>
                    <Supprimer p={p} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Drawer open={!!detail} onClose={() => setDetail(null)} width={560} title={detail?.nom} extra={detail ? <Statut s={detail.statut} /> : null}>
        {detail && (
          <div className="space-y-5 text-[13px]">
            <dl className="grid grid-cols-2 gap-2">
              {[
                ["Type", detail.type || "Non précisé"], ["Depuis le", frenchFormattedDate(detail.createdAt)],
                ["Téléphone", detail.phone || "—"], ["E-mail", detail.email || "—"],
                ["Compte de connexion", detail.__tbl_ecom_user ? nom(detail.__tbl_ecom_user) : "Aucun"], ["Tél. du compte", detail.__tbl_ecom_user?.phone || "—"],
              ].map(([l, v]) => (
                <div key={l} className="min-w-0 rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200"><dt className="text-[11px] text-slate-500">{l}</dt><dd className="truncate font-semibold text-slate-900" title={String(v)}>{v}</dd></div>
              ))}
            </dl>
            <section>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Description</p>
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-slate-700 ring-1 ring-slate-200">{detail.description || "Aucune description."}</p>
            </section>
            {detail.motif_rejet && <p className="rounded-lg bg-rose-50 px-3 py-2 text-rose-800">Motif du rejet : {detail.motif_rejet}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2"><Actions p={detail} /><Supprimer p={detail} /></div>
          </div>
        )}
      </Drawer>

      <Modal open={!!aRejeter} onCancel={() => setARejeter(null)} onOk={confirmerRejet} okText="Rejeter la demande" okButtonProps={{ danger: true, disabled: !motif.trim() }} confirmLoading={rejetEnCours} cancelText="Annuler" title={`Rejeter la demande de ${aRejeter?.nom ?? ""}`}>
        <p className="mb-2 text-[13px] text-slate-500">Le motif sera conservé avec la demande.</p>
        <Input.TextArea rows={3} value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Ex. Organisation non enregistrée" maxLength={250} aria-label="Motif du rejet" />
      </Modal>

      <Modal open={ajout} onCancel={() => setAjout(false)} onOk={enregistrer} okText="Ajouter le partenaire" cancelText="Annuler" confirmLoading={ajoutEnCours} title="Nouveau partenaire" destroyOnClose={false}>
        <Form form={form} layout="vertical" requiredMark={false} className="pt-2">
          <Form.Item name="nom" label="Nom de l'organisation" rules={[{ required: true, whitespace: true, message: "Le nom est obligatoire." }]}><Input placeholder="Ex. Fondation Kivu Vert" /></Form.Item>
          <Form.Item name="type" label="Type" extra="Choisissez dans la liste ou saisissez un autre type.">
            <AutoComplete options={TYPES.map((t) => ({ value: t.v }))} placeholder="ONG, fournisseur d'intrants…" filterOption={(i, o) => String(o?.value ?? "").toLowerCase().includes(i.toLowerCase())} />
          </Form.Item>
          <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
            <Form.Item name="phone" label="Téléphone" extra="Nécessaire pour un compte de connexion."><Input placeholder="08… ou +243…" /></Form.Item>
            <Form.Item name="email" label="E-mail" rules={[{ type: "email", message: "E-mail invalide." }]}><Input placeholder="contact@organisation.org" /></Form.Item>
          </div>
          <Form.Item name="description" label="Description"><Input.TextArea rows={3} placeholder="Ce que fait ce partenaire avec les coopératives" maxLength={250} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default Home;
