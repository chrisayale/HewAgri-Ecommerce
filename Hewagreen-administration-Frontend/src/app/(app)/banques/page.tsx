"use client";
import { generateBanquePdf } from "@/components/docs/banquepdf";
import useAuth from "@/controller/hooks/useAuth";
import { _banks } from "@/controller/tanstack/banks/getBanks.service";
import useBank from "@/controller/tanstack/banks/useBank";
import { useCreerCompteBank, useRejeterBank, useToggleStatutBank } from "@/controller/tanstack/banks/useBankWorkflow";
import useDeleteBank from "@/controller/tanstack/banks/useDeleteBank";
import { _credits } from "@/controller/tanstack/credits/getCredits.service";
import { _identification } from "@/controller/tanstack/identification/getIdentification.service";
import { frenchFormattedDate } from "@/lib/dates";
import { Drawer, Form, Input, Modal, Popconfirm, Select, Spin, Tooltip } from "antd";
import { AlertTriangle, Ban, CheckCircle2, Clock, Landmark, Mail, Phone, Plus, Power, Printer, Search, Trash2, User, UserPlus, XCircle } from "lucide-react";
import React, { useMemo, useState } from "react";
import { useQuery } from "react-query";

/* statut : model.banks.ts. */
const STATUTS: Record<string, { l: string; cls: string; Icone: any }> = {
  en_attente: { l: "En attente", cls: "bg-amber-50 text-amber-800 ring-amber-200", Icone: Clock },
  active: { l: "Active", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", Icone: CheckCircle2 },
  inactive: { l: "Inactive", cls: "bg-slate-100 text-slate-600 ring-slate-200", Icone: Power },
  rejetee: { l: "Rejetée", cls: "bg-rose-50 text-rose-700 ring-rose-200", Icone: XCircle },
};
const ORDRE = ["en_attente", "active", "inactive", "rejetee"];
const CREDIT: Record<number, string> = { 0: "En attente", 2: "En examen", 1: "Validé", 3: "Rejeté" };

const json = (v: any) => { if (Array.isArray(v)) return v; if (typeof v === "string") { try { const x = JSON.parse(v); return Array.isArray(x) ? x : []; } catch { return []; } } return []; };
const montant = (n: number, d = "CDF") => `${new Intl.NumberFormat("fr-FR").format(Math.round(Number(n) || 0))} ${d || "CDF"}`;
const parDevise = (cs: any[]) => {
  const m: Record<string, number> = {};
  cs.forEach((c) => { const d = c.currency || "CDF"; m[d] = (m[d] ?? 0) + (Number(c.montant) || 0); });
  return Object.entries(m).sort((a) => (a[0] === "CDF" ? -1 : 1)).map(([d, v]) => montant(v, d)).join(" + ");
};
const nom = (u: any) => [u?.prenom, u?.nom, u?.postnom].filter(Boolean).join(" ").trim();
const initiales = (s: string) => s.replace(/\(.*?\)/g, "").split(/\s+/).filter((w) => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/**
 * Banques partenaires : demandes de partenariat (en attente → compte créé /
 * rejet), activation, et activité de crédit de chaque banque (crédits
 * validés par elle, demandes qui la ciblent - GET credits/list).
 */
const Home = () => {
  const { token } = useAuth();
  const opts = { enabled: Boolean(token), retry: (n: number, e: any) => e?.response?.status !== 401 && n < 2 };
  const { data: dataBank, isLoading, refetch } = useQuery("auth-bank", () => _banks(token!), opts);
  const { data: dataCredits } = useQuery("auth-credits", () => _credits(token!), opts);
  const { data: dataIdent } = useQuery("auth-profil3", () => _identification(token!), opts);

  const { mutateAsync: ajouter, isLoading: ajoutEnCours } = useBank();
  const { mutateAsync: supprimer } = useDeleteBank();
  const { mutateAsync: rejeter, isLoading: rejetEnCours } = useRejeterBank();
  const { mutateAsync: basculer } = useToggleStatutBank();
  const { mutateAsync: creerCompte } = useCreerCompteBank();

  const [filtre, setFiltre] = useState<string>("toutes");
  const [recherche, setRecherche] = useState("");
  const [detail, setDetail] = useState<any | null>(null);
  const [aRejeter, setARejeter] = useState<any | null>(null);
  const [motif, setMotif] = useState("");
  const [ajout, setAjout] = useState(false);
  const [supprimees, setSupprimees] = useState<number[]>([]);
  const [form] = Form.useForm();

  const banques: any[] = useMemo(() => (((dataBank as any)?.data?.rows ?? []) as any[]).filter((b) => !supprimees.includes(b.id)), [dataBank, supprimees]);
  const credits: any[] = useMemo(() => ((dataCredits as any)?.data?.rows ?? []) as any[], [dataCredits]);
  const responsables: any[] = useMemo(() => (((dataIdent as any)?.data?.rows ?? []) as any[]).filter((u) => (u.__tbl_ecom_roles ?? []).some((r: any) => r.role === "Responsable Bank")), [dataIdent]);

  const activite = (b: any) => {
    const valides = credits.filter((c) => Number(c.validated_by_bank) === Number(b.id));
    const cibles = credits.filter((c) => json(c.banques_cibles).map(Number).includes(Number(b.id)));
    return {
      valides, cibles,
      ouvertes: cibles.filter((c) => [0, 2].includes(Number(c.status))),
      defaut: valides.filter((c) => c.statut_remboursement === "defaut").length,
      soldes: valides.filter((c) => c.statut_remboursement === "solde").length,
    };
  };

  const q = recherche.trim().toLowerCase();
  const recherchees = banques.filter((b) => !q || [b.bank, b.email, b.phone, nom(b.__tbl_ecom_user)].some((v) => String(v ?? "").toLowerCase().includes(q)));
  const visibles = recherchees.filter((b) => filtre === "toutes" || (b.statut || "en_attente") === filtre);
  const compte = (s: string) => banques.filter((b) => (b.statut || "en_attente") === s).length;
  const finances = credits.filter((c) => Number(c.validated_by_bank) > 0 && Number(c.status) === 1);
  const pourToutes = credits.filter((c) => [0, 2].includes(Number(c.status)) && !json(c.banques_cibles).length).length;

  const enregistrer = async () => {
    const v = await form.validateFields();
    try { await ajouter({ credentials: v, token: token! }); setAjout(false); form.resetFields(); refetch(); } catch (e) { console.error(e); }
  };
  const confirmerRejet = async () => {
    if (!motif.trim() || !aRejeter) return;
    try { await rejeter({ bankid: aRejeter.id, motif_rejet: motif.trim(), token: token! }); setARejeter(null); setMotif(""); } catch (e) { console.error(e); }
  };
  const effacer = async (id: number) => {
    try { await supprimer({ bankid: id, token: token! }); setSupprimees((s) => [...s, id]); setDetail(null); } catch (e) { console.error(e); }
  };

  const Statut = ({ s }: { s: string }) => { const x = STATUTS[s] ?? STATUTS.en_attente; return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${x.cls}`}><x.Icone className="h-3 w-3" />{x.l}</span>; };
  const Actions = ({ b }: { b: any }) => {
    const s = b.statut || "en_attente";
    return (
      <div className="flex flex-wrap gap-1.5">
        {s === "en_attente" && !b.id_responsable && (
          <Popconfirm title="Créer le compte de connexion ?" description="Un code PIN sera généré et envoyé au numéro de la banque." okText="Créer" cancelText="Annuler" onConfirm={() => creerCompte({ bankid: b.id, token: token! })}>
            <button className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-emerald-800"><UserPlus className="h-3.5 w-3.5" />Créer le compte</button>
          </Popconfirm>
        )}
        {s === "en_attente" && (
          <button onClick={() => { setARejeter(b); setMotif(""); }} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50"><Ban className="h-3.5 w-3.5" />Rejeter</button>
        )}
        {(s === "active" || s === "inactive") && (
          <Popconfirm title={s === "active" ? "Désactiver cette banque ?" : "Réactiver cette banque ?"} description={s === "active" ? "Elle ne verra plus les nouvelles demandes de crédit." : "Elle verra de nouveau les demandes de crédit."} okText="Confirmer" cancelText="Annuler" onConfirm={() => basculer({ bankid: b.id, token: token! })}>
            <button className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] font-semibold ring-1 ${s === "active" ? "text-slate-700 ring-slate-200 hover:bg-slate-50" : "text-emerald-700 ring-emerald-200 hover:bg-emerald-50"}`}><Power className="h-3.5 w-3.5" />{s === "active" ? "Désactiver" : "Réactiver"}</button>
          </Popconfirm>
        )}
      </div>
    );
  };

  const dA = detail ? activite(detail) : null;

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Banques partenaires</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">Les banques qui financent les membres et les coopératives : leurs demandes de partenariat, leur statut et leur activité de crédit sur la plateforme.</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <button onClick={() => generateBanquePdf("Liste des banques", visibles)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Printer className="h-4 w-4" />Imprimer</button>
          <button onClick={() => { form.resetFields(); setAjout(true); }} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800"><Plus className="h-4 w-4" />Ajouter une banque</button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Landmark, l: "Banques", v: String(banques.length), aide: `${compte("active")} active(s) · ${compte("inactive")} inactive(s) · ${compte("rejetee")} rejetée(s)` },
          { Icone: Clock, l: "Partenariats à traiter", v: String(compte("en_attente")), aide: compte("en_attente") ? "demandes en attente de décision" : "aucune demande en attente", alerte: compte("en_attente") > 0 },
          { Icone: CheckCircle2, l: "Crédits financés", v: String(finances.length), aide: finances.length ? parDevise(finances) : "aucun crédit validé" },
          { Icone: AlertTriangle, l: "Demandes ouvertes à toutes", v: String(pourToutes), aide: "en attente ou en examen, sans banque ciblée" },
        ].map(({ Icone, l, v, aide, alerte }) => (
          <div key={l} className={`rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className={`h-3.5 w-3.5 ${alerte ? "text-amber-600" : "text-emerald-700"}`} />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]" title={v}>{v}</p>
            <p className="truncate text-[11.5px] text-slate-500" title={aide}>{aide}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {["toutes", ...ORDRE].map((k) => (
          <button key={k} onClick={() => setFiltre(k)} className={`rounded-full px-3 py-1 text-[12.5px] ring-1 ${filtre === k ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
            {k === "toutes" ? "Toutes" : STATUTS[k].l} <span className={filtre === k ? "text-emerald-100" : "text-slate-400"}>{k === "toutes" ? recherchees.length : recherchees.filter((b) => (b.statut || "en_attente") === k).length}</span>
          </button>
        ))}
        <Input allowClear prefix={<Search className="h-3.5 w-3.5 text-slate-400" />} placeholder="Banque, e-mail, responsable…" value={recherche} onChange={(e) => setRecherche(e.target.value)} className="ml-auto w-full sm:!w-64" aria-label="Rechercher une banque" />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spin /></div>
      ) : !banques.length ? (
        <div className="rounded-2xl border border-dashed border-slate-200 py-14 text-center"><Landmark className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-2 text-[14px] font-semibold text-slate-700">Aucune banque partenaire</p></div>
      ) : !visibles.length ? (
        <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-[13px] text-slate-400">Aucune banque ne correspond aux filtres.</div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {visibles.map((b) => {
            const a = activite(b); const s = b.statut || "en_attente";
            return (
              <article key={b.id} className={`flex min-w-0 flex-col rounded-2xl border bg-white p-4 ${s === "en_attente" ? "border-amber-200" : "border-slate-200/80"}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[13px] font-bold ${s === "active" ? "bg-emerald-700 text-white" : "bg-slate-100 text-slate-600"}`}>{initiales(b.bank || "B") || <Landmark className="h-5 w-5" />}</span>
                    <div className="min-w-0">
                      <button onClick={() => setDetail(b)} className="block max-w-full truncate text-left text-[15px] font-bold text-slate-900 hover:text-emerald-800">{b.bank}</button>
                      <p className="flex flex-wrap gap-x-3 text-[12px] text-slate-500"><span className="flex items-center gap-1"><Mail className="h-3 w-3" />{b.email}</span><span className="flex items-center gap-1"><Phone className="h-3 w-3" />{b.phone}</span></p>
                    </div>
                  </div>
                  <Statut s={s} />
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[
                    ["Crédits validés", String(a.valides.length), a.valides.length ? parDevise(a.valides) : "aucun"],
                    ["Demandes", String(a.cibles.length), a.ouvertes.length ? `${a.ouvertes.length} à étudier` : "aucune en cours"],
                    ["Remboursement", a.valides.length ? `${a.soldes} soldé(s)` : "—", a.defaut ? `${a.defaut} en défaut` : a.valides.length ? "aucun défaut" : ""],
                  ].map(([l, v, aide]) => (
                    <div key={l} className="min-w-0 rounded-lg bg-slate-50/80 px-2.5 py-2 ring-1 ring-slate-200">
                      <p className="truncate text-[11px] text-slate-500">{l}</p>
                      <p className="truncate text-[14px] font-bold text-slate-900">{v}</p>
                      <p className={`truncate text-[10.5px] ${String(aide).includes("défaut") && !String(aide).startsWith("aucun") ? "font-semibold text-rose-700" : "text-slate-400"}`} title={aide}>{aide || " "}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-500">
                  <span className="flex min-w-0 items-center gap-1"><User className="h-3.5 w-3.5 shrink-0" />{b.__tbl_ecom_user ? <span className="truncate"><b className="text-slate-700">{nom(b.__tbl_ecom_user)}</b> · {b.__tbl_ecom_user.email}</span> : <span className="text-amber-700">Pas encore de compte de connexion</span>}</span>
                  <span>Inscrite le {frenchFormattedDate(b.createdAt || b.date)}</span>
                </div>
                {s === "rejetee" && b.motif_rejet && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-1.5 text-[12px] text-rose-800">Motif du rejet : {b.motif_rejet}</p>}

                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 [margin-top:0.85rem]">
                  <Actions b={b} />
                  <div className="ml-auto flex items-center gap-1">
                    <button onClick={() => setDetail(b)} className="rounded-lg px-2 py-1 text-[12.5px] font-semibold text-emerald-700 hover:bg-emerald-50">Détail</button>
                    <Popconfirm title="Supprimer cette banque ?" description="Son compte et son partenariat seront supprimés." okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true }} onConfirm={() => effacer(b.id)}>
                      <Tooltip title="Supprimer"><button aria-label={`Supprimer ${b.bank}`} className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button></Tooltip>
                    </Popconfirm>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ------------------------------- Détail ------------------------------- */}
      <Drawer open={!!detail} onClose={() => setDetail(null)} width={620} title={detail?.bank} extra={detail ? <Statut s={detail.statut || "en_attente"} /> : null}>
        {detail && dA && (
          <div className="space-y-5 text-[13px]">
            <dl className="grid grid-cols-2 gap-2">
              {[
                ["E-mail", detail.email], ["Téléphone", detail.phone],
                ["Responsable", detail.__tbl_ecom_user ? nom(detail.__tbl_ecom_user) : "Pas de compte"], ["Tél. responsable", detail.__tbl_ecom_user?.phone || "—"],
                ["Inscrite le", frenchFormattedDate(detail.createdAt || detail.date)], ["Description", detail.description || "—"],
              ].map(([l, v]) => (
                <div key={l} className="min-w-0 rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200"><dt className="text-[11px] text-slate-500">{l}</dt><dd className="truncate font-semibold text-slate-900" title={String(v)}>{v}</dd></div>
              ))}
            </dl>
            {detail.motif_rejet && <p className="rounded-lg bg-rose-50 px-3 py-2 text-rose-800">Motif du rejet : {detail.motif_rejet}</p>}
            <div className="flex flex-wrap gap-2"><Actions b={detail} /></div>
            <section>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Crédits validés par cette banque ({dA.valides.length})</p>
              {dA.valides.length ? (
                <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
                  {dA.valides.map((c) => (
                    <li key={c.id} className="grid grid-cols-[minmax(0,1fr),auto] gap-3 px-3 py-2">
                      <span className="min-w-0"><b className="block truncate text-slate-800">{c.type_credit === "cooperative" ? c.__tbl_ecom_cooperative?.cooperative : nom(c.__tbl_ecom_user)}</b>
                        <span className="text-[11px] text-slate-400">{c.periode_remboursement} mois{c.date_echeance ? ` · échéance ${frenchFormattedDate(c.date_echeance)}` : ""}{c.statut_remboursement === "solde" ? " · soldé" : c.statut_remboursement === "defaut" ? " · en défaut" : ""}</span></span>
                      <b className="whitespace-nowrap text-slate-900">{montant(c.montant, c.currency)}</b>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-slate-400">Aucun crédit validé pour l&apos;instant.</p>}
            </section>
            <section>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Demandes qui la ciblent ({dA.cibles.length})</p>
              {dA.cibles.length ? (
                <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
                  {dA.cibles.slice(0, 10).map((c) => (
                    <li key={c.id} className="grid grid-cols-[minmax(0,1fr),auto,auto] items-center gap-3 px-3 py-2">
                      <span className="truncate text-slate-700">{c.type_credit === "cooperative" ? c.__tbl_ecom_cooperative?.cooperative : nom(c.__tbl_ecom_user)}</span>
                      <span className="text-[11px] text-slate-500">{CREDIT[Number(c.status)] ?? ""}</span>
                      <b className="whitespace-nowrap text-slate-900">{montant(c.montant, c.currency)}</b>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-slate-400">Aucune demande ne la cible directement ({pourToutes} demande(s) ouvertes sont visibles par toutes les banques).</p>}
            </section>
          </div>
        )}
      </Drawer>

      {/* ------------------------------- Rejet ------------------------------- */}
      <Modal open={!!aRejeter} onCancel={() => setARejeter(null)} onOk={confirmerRejet} okText="Rejeter la demande" okButtonProps={{ danger: true, disabled: !motif.trim() }} confirmLoading={rejetEnCours} cancelText="Annuler" title={`Rejeter la demande de ${aRejeter?.bank ?? ""}`}>
        <p className="mb-2 text-[13px] text-slate-500">Le motif sera communiqué à la banque.</p>
        <Input.TextArea rows={3} value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Ex. Documents d'agrément manquants" maxLength={250} aria-label="Motif du rejet" />
      </Modal>

      {/* ------------------------------- Ajout ------------------------------- */}
      <Modal open={ajout} onCancel={() => setAjout(false)} onOk={enregistrer} okText="Ajouter la banque" cancelText="Annuler" confirmLoading={ajoutEnCours} title="Nouvelle banque partenaire" destroyOnClose>
        <Form form={form} layout="vertical" requiredMark={false} className="pt-2">
          <Form.Item name="bank" label="Nom de la banque" rules={[{ required: true, whitespace: true, message: "Le nom est obligatoire." }]}><Input placeholder="Ex. Equity Bank Congo" /></Form.Item>
          <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
            <Form.Item name="phone" label="Téléphone" rules={[{ required: true, message: "Le téléphone est obligatoire." }]}><Input placeholder="08…" /></Form.Item>
            <Form.Item name="email" label="E-mail" rules={[{ required: true, type: "email", message: "E-mail invalide." }]}><Input placeholder="contact@banque.cd" /></Form.Item>
          </div>
          <Form.Item name="id_responsable" label="Responsable" rules={[{ required: true, message: "Choisissez le responsable de la banque." }]} extra="Utilisateur ayant le rôle « Responsable Bank ». Les banques qui s'inscrivent elles-mêmes arrivent « En attente » sans responsable.">
            <Select showSearch optionFilterProp="label" placeholder="Choisir un utilisateur « Responsable Bank »" options={responsables.map((u) => ({ value: u.id, label: `${nom(u)} · ${u.phone ?? ""}` }))} />
          </Form.Item>
          <Form.Item name="adresse" label="Adresse"><Input placeholder="Avenue, commune, ville" /></Form.Item>
          <Form.Item name="description" label="Description" rules={[{ required: true, message: "La description est obligatoire." }]}><Input.TextArea rows={2} placeholder="Offre de crédit agricole, zones couvertes…" /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default Home;
