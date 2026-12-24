"use client";

import { Drawer, Empty, Form, Input, Modal, Popconfirm, Spin, Tooltip, message } from "antd";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "react-query";
import {
  AlertTriangle, Building2, Clock, Crown, Handshake, Lock, Pencil, Plus, Printer, Search, ShieldCheck, ShoppingBag, Sparkles, Trash2, UserCog, UserX, Users,
} from "lucide-react";
import useAuth from "@/controller/hooks/useAuth";
import { _enregistrerRole, _rolesAvecStats, _supprimerRole, RoleAvecStats } from "@/controller/tanstack/role/getRole.service";
import { generateRolePdf } from "@/components/docs/rolepdf";

/* ------------------------------------------------------------------ */
/*  Référentiel : ce que chaque rôle système permet (voir le code API)  */
/* ------------------------------------------------------------------ */

type Groupe = "admin" | "coop" | "client" | "partenaire" | "perso";
const GROUPES: { cle: Groupe; titre: string; aide: string; Icone: typeof Crown; couleur: string }[] = [
  { cle: "admin", titre: "Administration de la plateforme", aide: "Accès à l'ensemble de l'administration HewAgri.", Icone: Crown, couleur: "#047857" },
  { cle: "coop", titre: "Coopératives et terrain", aide: "Gestion d'une coopérative et opérations de terrain.", Icone: Building2, couleur: "#0F766E" },
  { cle: "client", titre: "Clients", aide: "Acheteurs du marketplace.", Icone: ShoppingBag, couleur: "#1D4ED8" },
  { cle: "partenaire", titre: "Partenaires", aide: "Banques, transporteurs et autres partenaires, chacun dans son espace.", Icone: Handshake, couleur: "#7C3AED" },
  { cle: "perso", titre: "Rôles personnalisés", aide: "Créés depuis cette page, sans droit particulier dans l'application.", Icone: Sparkles, couleur: "#B45309" },
];

const ACCES: Record<number, { groupe: Groupe; acces: string[] }> = {
  1: { groupe: "admin", acces: ["Tout l'espace d'administration", "Seul à gérer les rôles", "Seul à nommer un admin ou un super-admin"] },
  2: { groupe: "admin", acces: ["Paramètres, catalogue et coopératives", "Toutes les coopératives", "Pas de gestion des rôles"] },
  3: { groupe: "coop", acces: ["Gestion de sa coopérative", "Membres, stocks et finances de la coopérative"] },
  4: { groupe: "coop", acces: ["Connexion à l'administration et au POS", "Collecte et livraisons"] },
  5: { groupe: "client", acces: ["Achats sur le marketplace", "Connexion par numéro et code PIN"] },
  6: { groupe: "partenaire", acces: ["Espace banque", "Dossiers et suivi des crédits"] },
  7: { groupe: "partenaire", acces: ["Espace partenaire (ONG, fournisseur…)"] },
  8: { groupe: "partenaire", acces: ["Espace transporteur", "Prise en charge des livraisons"] },
  9: { groupe: "partenaire", acces: ["Espace formalisation (Guichet unique)", "Demandes de formalisation des coopératives"] },
  10: { groupe: "partenaire", acces: ["Espace annonceur", "Publie des parcelles et du matériel agricole, à vendre ou à louer"] },
};

const nf = (n?: number | null) => (n ?? 0).toLocaleString("fr-FR");
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const norm = (s?: string) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const normNom = (s?: string) => norm(s).replace(/[\s-]+/g, "_").replace(/[^a-z0-9_]/g, "").replace(/_+/g, "_").replace(/^_|_$/g, "");
const libelle = (r: string) => r.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const initiales = (nom: string) => nom.split(" ").filter(Boolean).slice(0, 2).map((m) => m[0]?.toUpperCase()).join("") || "?";
const depuis = (iso: string | null) => {
  if (!iso) return null;
  const j = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (j <= 0) return "aujourd'hui";
  if (j === 1) return "hier";
  if (j < 30) return `il y a ${j} jours`;
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
};

/* ------------------------------------------------------------------ */
/*  Petits composants                                                  */
/* ------------------------------------------------------------------ */

const Chiffre = ({ icone, label, valeur, detail, alerte }: { icone: React.ReactNode; label: string; valeur: React.ReactNode; detail?: React.ReactNode; alerte?: boolean }) => (
  <div className={`min-w-0 rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
    <p className={`flex items-center gap-1.5 truncate text-[12px] ${alerte ? "text-amber-700" : "text-slate-500"}`}>{icone}{label}</p>
    <p className="mt-0.5 text-[21px] font-extrabold tabular-nums text-slate-900">{valeur}</p>
    {detail && <p className="truncate text-[11.5px] text-slate-500">{detail}</p>}
  </div>
);

const Pastilles = ({ apercu, total, couleur }: { apercu: RoleAvecStats["apercu"]; total: number; couleur: string }) => (
  <div className="flex items-center">
    {apercu.slice(0, 4).map((u, i) => (
      <Tooltip key={u.id} title={u.nom}>
        <span className={`flex h-7 w-7 items-center justify-center rounded-full text-[10.5px] font-bold text-white ring-2 ring-white ${i ? "-ml-2" : ""}`} style={{ background: couleur, opacity: 1 - i * 0.15 }}>
          {initiales(u.nom)}
        </span>
      </Tooltip>
    ))}
    {total > 4 && <span className="-ml-2 flex h-7 min-w-7 items-center justify-center rounded-full bg-slate-100 px-1.5 text-[10.5px] font-bold text-slate-600 ring-2 ring-white">+{nf(total - 4)}</span>}
  </div>
);

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */

type Valeurs = { role: string; description: string };

const PageRoles = () => {
  const { token, isSuperAdmin } = useAuth();
  const { data, isLoading, refetch, error } = useQuery(["roles-stats"], () => _rolesAvecStats(token!), { enabled: Boolean(token), retry: 1 });

  const [recherche, setRecherche] = useState("");
  const [detail, setDetail] = useState<RoleAvecStats | null>(null);
  const [edition, setEdition] = useState<RoleAvecStats | "nouveau" | null>(null);
  const [form] = Form.useForm<Valeurs>();
  const saisie = Form.useWatch([], form) as Partial<Valeurs> | undefined;

  const enCours = edition && edition !== "nouveau" ? edition : null;
  const enregistrer = useMutation((v: Valeurs) => _enregistrerRole(v, enCours?.id ?? null, token!), {
    onSuccess: () => { message.success(enCours ? "Rôle modifié." : "Rôle ajouté."); setEdition(null); refetch(); },
    onError: (e: Error) => { message.error(e.message); },
  });
  const supprimer = useMutation((id: number) => _supprimerRole(id, token!), {
    onSuccess: () => { message.success("Rôle supprimé."); refetch(); },
    onError: (e: Error) => { message.error(e.message); },
  });

  const roles = useMemo(() => (data?.rows ?? []).map((r) => ({ ...r, groupe: (ACCES[r.id]?.groupe ?? "perso") as Groupe })), [data]);
  const comptes = data?.comptes ?? { total: 0, avec_role: 0, sans_role: 0, multi_roles: 0 };
  const filtres = useMemo(() => {
    const q = norm(recherche);
    return q ? roles.filter((r) => norm(`${r.role} ${r.description}`).includes(q)) : roles;
  }, [roles, recherche]);

  const totalAttributions = roles.reduce((s, r) => s + (r.stats?.titulaires ?? 0), 0);
  const nouveaux = roles.reduce((s, r) => s + (r.stats?.nouveaux_30j ?? 0), 0);
  const maxTitulaires = Math.max(1, ...roles.map((r) => r.stats?.titulaires ?? 0));
  const sansTitulaire = roles.filter((r) => !r.stats?.titulaires).length;
  const parGroupe = GROUPES.map((g) => ({ ...g, n: roles.filter((r) => r.groupe === g.cle).reduce((s, r) => s + (r.stats?.titulaires ?? 0), 0) })).filter((g) => g.n > 0);

  const doublon = saisie?.role ? roles.find((r) => r.role === normNom(saisie.role) && r.id !== enCours?.id) : undefined;
  const ouvrir = (r?: RoleAvecStats) => {
    form.setFieldsValue(r ? { role: r.role, description: r.description } : { role: "", description: "" });
    setEdition(r ?? "nouveau");
  };

  if (isLoading) return <div className="flex justify-center py-16"><Spin /></div>;

  return (
    <div className="space-y-6">
      {/* ------------------------------ En-tête ------------------------------ */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Rôles et accès</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">
            Chaque compte reçoit un ou plusieurs rôles qui déterminent ce qu&apos;il peut faire. Les rôles système sont utilisés par l&apos;application : leur nom ne peut pas changer.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => generateRolePdf("Rôles et accès", roles)} disabled={!roles.length} className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50 disabled:opacity-50">
            <Printer className="h-4 w-4" />Imprimer
          </button>
          <Tooltip title={isSuperAdmin ? "" : "Réservé au super-administrateur"}>
            <button onClick={() => ouvrir()} disabled={!isSuperAdmin} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">
              <Plus className="h-4 w-4" />Nouveau rôle
            </button>
          </Tooltip>
        </div>
      </div>

      {error ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-700">
          <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4" />{(error as Error).message}</span>
          <button onClick={() => refetch()} className="font-semibold underline">Réessayer</button>
        </div>
      ) : null}

      {/* ------------------------------ Chiffres ------------------------------ */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Chiffre icone={<ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />} label="Rôles" valeur={nf(roles.length)} detail={`${roles.filter((r) => r.systeme).length} système · ${roles.filter((r) => !r.systeme).length} personnalisé${roles.filter((r) => !r.systeme).length > 1 ? "s" : ""}`} />
        <Chiffre icone={<Users className="h-3.5 w-3.5 text-emerald-700" />} label="Comptes avec un rôle" valeur={<>{nf(comptes.avec_role)}<span className="text-[13px] font-semibold text-slate-400"> / {nf(comptes.total)}</span></>} detail={`${nf(totalAttributions)} attribution${totalAttributions > 1 ? "s" : ""} au total`} />
        <Chiffre icone={<Clock className="h-3.5 w-3.5 text-emerald-700" />} label="Attributions sur 30 jours" valeur={nf(nouveaux)} detail="rôles donnés récemment" />
        <Chiffre icone={<UserCog className="h-3.5 w-3.5 text-emerald-700" />} label="Comptes multi-rôles" valeur={nf(comptes.multi_roles)} detail="plusieurs rôles cumulés" />
        <Chiffre icone={<UserX className="h-3.5 w-3.5" />} label="Comptes sans rôle" valeur={nf(comptes.sans_role)} detail={comptes.sans_role ? "aucun accès attribué" : "tous les comptes ont un rôle"} alerte={comptes.sans_role > 0} />
      </div>

      {/* ------------------------------ Répartition ------------------------------ */}
      {totalAttributions > 0 && (
        <div className="rounded-xl border border-slate-200/80 bg-white px-5 py-4">
          <p className="text-[13.5px] font-semibold text-slate-800">Répartition des attributions</p>
          <div className="mt-3 flex h-3 w-full gap-[2px] overflow-hidden rounded-full bg-slate-100">
            {parGroupe.map((g) => (
              <Tooltip key={g.cle} title={`${g.titre} : ${nf(g.n)} (${pct(g.n, totalAttributions)} %)`}>
                <div className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(g.n / totalAttributions) * 100}%`, background: g.couleur }} />
              </Tooltip>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
            {parGroupe.map((g) => (
              <span key={g.cle} className="flex items-center gap-1.5 text-[12.5px] text-slate-600">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: g.couleur }} />
                {g.titre} <span className="font-semibold tabular-nums text-slate-900">{nf(g.n)}</span> <span className="text-slate-400">({pct(g.n, totalAttributions)} %)</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ------------------------------ Liste ------------------------------ */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] font-bold text-slate-900">
          Les rôles <span className="font-semibold text-slate-400">({nf(filtres.length)})</span>
          {sansTitulaire > 0 && <span className="ml-2 text-[12.5px] font-medium text-slate-500">· {sansTitulaire} sans titulaire</span>}
        </p>
        <Input allowClear prefix={<Search className="h-4 w-4 text-slate-400" />} placeholder="Rechercher un rôle" value={recherche} onChange={(e) => setRecherche(e.target.value)} className="max-w-xs" />
      </div>

      {!filtres.length ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white py-12"><Empty description={recherche ? "Aucun rôle ne correspond à la recherche." : "Aucun rôle pour l'instant."} /></div>
      ) : (
        GROUPES.map((g) => {
          const liste = filtres.filter((r) => r.groupe === g.cle).sort((a, b) => a.id - b.id);
          if (!liste.length) return null;
          return (
            <section key={g.cle} className="space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg text-white" style={{ background: g.couleur }}><g.Icone className="h-4 w-4" /></span>
                <div>
                  <p className="text-[14px] font-bold text-slate-900">{g.titre}</p>
                  <p className="text-[12px] text-slate-500">{g.aide}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {liste.map((r) => {
                  const s = r.stats ?? { titulaires: 0, nouveaux_30j: 0, derniere_attribution: null, multi_roles: 0 };
                  const acces = ACCES[r.id]?.acces ?? [];
                  return (
                    <div key={r.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
                      <div className="h-1" style={{ background: g.couleur }} />
                      <div className="flex flex-1 flex-col gap-3 px-4 py-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[15px] font-bold text-slate-900">{libelle(r.role)}</p>
                            <p className="truncate font-mono text-[11.5px] text-slate-400">{r.role}</p>
                          </div>
                          {r.systeme ? (
                            <Tooltip title="Rôle utilisé par l'application : son nom ne peut pas changer et il ne peut pas être supprimé.">
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600"><Lock className="h-3 w-3" />Système</span>
                            </Tooltip>
                          ) : (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700"><Sparkles className="h-3 w-3" />Personnalisé</span>
                          )}
                        </div>
                        <p className="text-[13px] text-slate-600">{r.description}</p>

                        {acces.length > 0 && (
                          <ul className="space-y-1">
                            {acces.map((a) => (
                              <li key={a} className="flex items-start gap-1.5 text-[12px] text-slate-600">
                                <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: g.couleur }} />{a}
                              </li>
                            ))}
                          </ul>
                        )}

                        <div className="mt-auto space-y-2 rounded-xl bg-slate-50 px-3 py-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-[20px] font-extrabold leading-none tabular-nums text-slate-900">{nf(s.titulaires)}</p>
                              <p className="mt-0.5 text-[11.5px] text-slate-500">compte{s.titulaires > 1 ? "s" : ""} titulaire{s.titulaires > 1 ? "s" : ""}</p>
                            </div>
                            {r.apercu?.length ? <Pastilles apercu={r.apercu} total={s.titulaires} couleur={g.couleur} /> : null}
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                            <div className="h-full rounded-full" style={{ width: `${(s.titulaires / maxTitulaires) * 100}%`, background: g.couleur }} />
                          </div>
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-slate-500">
                            {s.titulaires ? (
                              <>
                                <span>Dernière attribution : <span className="font-semibold text-slate-700">{depuis(s.derniere_attribution)}</span></span>
                                {s.nouveaux_30j > 0 && <span className="font-semibold text-emerald-700">+{nf(s.nouveaux_30j)} sur 30 j</span>}
                                {s.multi_roles > 0 && <span>{nf(s.multi_roles)} avec d&apos;autres rôles</span>}
                              </>
                            ) : (
                              <span>Aucun compte n&apos;a ce rôle.</span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                          <button onClick={() => setDetail(r)} disabled={!s.titulaires} className="text-[12.5px] font-semibold text-emerald-700 hover:underline disabled:cursor-default disabled:text-slate-300 disabled:no-underline">
                            Voir les derniers titulaires
                          </button>
                          <div className="flex gap-1">
                            <Tooltip title={isSuperAdmin ? (r.systeme ? "Modifier la description" : "Modifier") : "Réservé au super-administrateur"}>
                              <button onClick={() => ouvrir(r)} disabled={!isSuperAdmin} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-700 disabled:cursor-not-allowed disabled:text-slate-300"><Pencil className="h-4 w-4" /></button>
                            </Tooltip>
                            {r.systeme || s.titulaires > 0 || !isSuperAdmin ? (
                              <Tooltip title={!isSuperAdmin ? "Réservé au super-administrateur" : r.systeme ? "Rôle système : suppression impossible" : `${nf(s.titulaires)} compte(s) ont ce rôle : suppression impossible`}>
                                <span className="cursor-not-allowed rounded-lg p-1.5 text-slate-300"><Trash2 className="h-4 w-4" /></span>
                              </Tooltip>
                            ) : (
                              <Popconfirm title={`Supprimer le rôle « ${r.role} » ?`} description="Aucun compte ne l'utilise." okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true }} onConfirm={() => supprimer.mutateAsync(r.id).catch(() => undefined)}>
                                <button className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
                              </Popconfirm>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })
      )}

      {/* ------------------------------ Titulaires ------------------------------ */}
      <Drawer open={!!detail} onClose={() => setDetail(null)} width={420} title={detail ? `Rôle « ${libelle(detail.role)} »` : ""}>
        {detail && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-[24px] font-extrabold tabular-nums text-slate-900">{nf(detail.stats.titulaires)}</p>
              <p className="text-[12.5px] text-slate-500">compte{detail.stats.titulaires > 1 ? "s" : ""} titulaire{detail.stats.titulaires > 1 ? "s" : ""} · {nf(detail.stats.nouveaux_30j)} sur les 30 derniers jours</p>
            </div>
            <p className="text-[12.5px] font-semibold uppercase tracking-wide text-slate-500">Dernières attributions</p>
            <ul className="divide-y divide-slate-100">
              {detail.apercu.map((u) => (
                <li key={u.id} className="flex items-center gap-3 py-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-700 text-[11px] font-bold text-white">{initiales(u.nom)}</span>
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-slate-900">{u.nom}</p>
                    <p className="text-[11.5px] text-slate-400">Compte n° {u.id}</p>
                  </div>
                </li>
              ))}
            </ul>
            {detail.stats.titulaires > detail.apercu.length && (
              <p className="text-[12px] text-slate-500">Seules les {detail.apercu.length} dernières attributions sont affichées. La liste complète des comptes se trouve dans « Acteurs ».</p>
            )}
          </div>
        )}
      </Drawer>

      {/* ------------------------------ Ajout / modification ------------------------------ */}
      <Modal
        open={!!edition}
        onCancel={() => setEdition(null)}
        title={enCours ? `Modifier le rôle « ${enCours.role} »` : "Nouveau rôle"}
        okText={enCours ? "Enregistrer" : "Ajouter"}
        cancelText="Annuler"
        confirmLoading={enregistrer.isLoading}
        okButtonProps={{ className: "!bg-emerald-700", disabled: !!doublon }}
        onOk={async () => { const v = await form.validateFields(); await enregistrer.mutateAsync(v).catch(() => undefined); }}
        forceRender
      >
        <Form form={form} layout="vertical" requiredMark={false} className="pt-2">
          <Form.Item
            name="role"
            label="Nom du rôle"
            rules={[{ required: true, whitespace: true, message: "Indiquez un nom." }, { validator: async (_, v) => { const n = normNom(v); if (v && (n.length < 3 || n.length > 40)) throw new Error("Entre 3 et 40 caractères (lettres, chiffres, « _ »)."); } }]}
            validateStatus={doublon ? "error" : undefined}
            help={doublon ? "Ce rôle existe déjà." : undefined}
            extra={enCours?.systeme ? "Rôle système : le nom est utilisé par l'application et ne peut pas changer." : saisie?.role && normNom(saisie.role) !== saisie.role ? <>Sera enregistré sous la forme <span className="font-mono font-semibold text-slate-700">{normNom(saisie.role) || "…"}</span>.</> : "Minuscules, sans accents, mots séparés par « _ »."}
          >
            <Input placeholder="controleur_qualite" disabled={!!enCours?.systeme} className="font-mono" />
          </Form.Item>
          <Form.Item name="description" label="Description" rules={[{ required: true, whitespace: true, message: "Décrivez le rôle." }, { max: 255, message: "255 caractères au maximum." }]}>
            <Input.TextArea rows={3} placeholder="Ce que fait une personne avec ce rôle" showCount maxLength={255} />
          </Form.Item>
          {!enCours && (
            <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              Un nouveau rôle ne donne aucun droit à lui seul : les accès sont définis dans l&apos;application. Il sert à classer les comptes.
            </div>
          )}
        </Form>
      </Modal>
    </div>
  );
};

export default PageRoles;
