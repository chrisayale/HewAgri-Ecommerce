"use client";

import { Drawer, Empty, Form, Input, Modal, Spin, Tooltip, message } from "antd";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "react-query";
import {
  AlertTriangle, BadgeCheck, Building2, CheckCircle2, Clock, ExternalLink, FileCheck2, FileText, FileX2,
  Landmark, Search, ShieldCheck, UserPlus, Users, XCircle,
} from "lucide-react";
import useAuth from "@/controller/hooks/useAuth";
import { baseURL } from "@/controller/api/config/baseUrl";
import {
  _agentsGuichet, _creerAgentGuichet, _demandesFormalisation, _documentsAVerifier, _statutAgentGuichet, _verifierDocument,
  AgentGuichet, Demande, LigneDocument, StatutDemande, StatutDocument,
} from "@/controller/tanstack/formalisation/formalisation.service";

/* ------------------------------------------------------------------ */
/*  Formalisation des coopératives : vérification des documents légaux, */
/*  suivi des demandes au Guichet unique, comptes des agents du Guichet. */
/* ------------------------------------------------------------------ */

const nf = (n?: number | null) => (n ?? 0).toLocaleString("fr-FR");
const norm = (s?: string | null) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const date = (iso?: string | null, heure = false) =>
  iso ? new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "short", year: "numeric", ...(heure ? { hour: "2-digit", minute: "2-digit" } : {}) }) : "—";
const lienFichier = (f?: string | null) => (f ? (/^https?:/.test(f) ? f : `${baseURL}/${String(f).replace(/^\/+/, "")}`) : "#");
const estImage = (f?: string | null) => /\.(png|jpe?g|webp|gif)$/i.test(String(f || ""));

const STATUTS_DOC: Record<StatutDocument, { libelle: string; classe: string; Icone: typeof Clock }> = {
  en_attente: { libelle: "En attente", classe: "bg-amber-50 text-amber-700 ring-amber-200", Icone: Clock },
  valide: { libelle: "Validé", classe: "bg-emerald-50 text-emerald-700 ring-emerald-200", Icone: CheckCircle2 },
  rejete: { libelle: "Rejeté", classe: "bg-rose-50 text-rose-700 ring-rose-200", Icone: XCircle },
};
const STATUTS_DEMANDE: Record<StatutDemande, { libelle: string; classe: string }> = {
  soumise: { libelle: "Soumise", classe: "bg-sky-50 text-sky-700 ring-sky-200" },
  en_cours: { libelle: "En cours", classe: "bg-indigo-50 text-indigo-700 ring-indigo-200" },
  complement_demande: { libelle: "Complément demandé", classe: "bg-amber-50 text-amber-700 ring-amber-200" },
  completee: { libelle: "Terminée", classe: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  rejetee: { libelle: "Rejetée", classe: "bg-rose-50 text-rose-700 ring-rose-200" },
  annulee: { libelle: "Annulée", classe: "bg-slate-100 text-slate-600 ring-slate-200" },
};
const ACTIONS: Record<string, string> = {
  soumettre: "Demande envoyée", prendre_en_charge: "Prise en charge", demander_complement: "Complément demandé", repondre: "Réponse de la coopérative",
  delivrer: "Document délivré", terminer: "Demande terminée", rejeter: "Demande rejetée", annuler: "Demande annulée",
};

const Pastille = ({ classe, children }: { classe: string; children: React.ReactNode }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset ${classe}`}>{children}</span>
);

const Chiffre = ({ icone, label, valeur, detail, alerte }: { icone: React.ReactNode; label: string; valeur: React.ReactNode; detail?: React.ReactNode; alerte?: boolean }) => (
  <div className={`min-w-0 rounded-xl border px-4 py-3 ${alerte ? "border-amber-200 bg-amber-50/60" : "border-slate-200/80 bg-white"}`}>
    <p className={`flex items-center gap-1.5 truncate text-[12px] ${alerte ? "text-amber-700" : "text-slate-500"}`}>{icone}{label}</p>
    <p className="mt-0.5 text-[21px] font-extrabold tabular-nums text-slate-900">{valeur}</p>
    {detail && <p className="truncate text-[11.5px] text-slate-500">{detail}</p>}
  </div>
);

const Coop = ({ c }: { c: LigneDocument["cooperative"] | Demande["cooperative"] }) => (
  <div className="flex min-w-0 items-center gap-2.5">
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-50 text-[12px] font-bold text-emerald-800 ring-1 ring-emerald-100">
      {(c?.sigle || c?.cooperative || "?").slice(0, 3).toUpperCase()}
    </span>
    <div className="min-w-0">
      <p className="truncate text-[13.5px] font-semibold text-slate-900">{c?.cooperative || "Coopérative supprimée"}</p>
      <p className="truncate text-[11.5px] text-slate-500">{[c?.sigle, c?.territoire, c?.province].filter(Boolean).join(" · ") || "—"}</p>
    </div>
  </div>
);

/* ------------------------------------------------------------------ */
/*  Onglet 1 : documents                                               */
/* ------------------------------------------------------------------ */

function OngletDocuments({ token }: { token: string }) {
  const [statut, setStatut] = useState<StatutDocument | "tous">("en_attente");
  const [q, setQ] = useState("");
  const [rejet, setRejet] = useState<LigneDocument | null>(null);
  const [form] = Form.useForm();
  const { data, isLoading, refetch, error } = useQuery(["formalisation-documents", statut], () => _documentsAVerifier(statut, token), { enabled: Boolean(token), retry: 1 });
  const verifier = useMutation(
    ({ l, decision, motif }: { l: LigneDocument; decision: "valide" | "rejete"; motif?: string }) => _verifierDocument(l.cooperative.id, l.document.id, decision, motif, token),
    {
      onSuccess: (_r, v) => { message.success(v.decision === "valide" ? "Document validé : il compte désormais dans l'indice de formalisation." : "Document rejeté : la coopérative voit le motif sur son POS."); setRejet(null); form.resetFields(); refetch(); },
      onError: (e: any) => { message.error(e?.message); },
    }
  );
  const lignes = useMemo(() => (data?.rows || []).filter((l) => !q || [l.cooperative?.cooperative, l.cooperative?.sigle, l.document.libelle].some((x) => norm(x).includes(norm(q)))), [data, q]);
  const c = data?.compteurs || { en_attente: 0, valide: 0, rejete: 0 };
  const total = c.en_attente + c.valide + c.rejete;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Chiffre icone={<Clock className="h-3.5 w-3.5" />} label="À vérifier" valeur={nf(c.en_attente)} detail={c.en_attente ? `${nf(data?.cooperatives_concernees)} coopérative(s) concernée(s)` : "Aucun document en attente"} alerte={c.en_attente > 0} />
        <Chiffre icone={<CheckCircle2 className="h-3.5 w-3.5" />} label="Validés" valeur={nf(c.valide)} detail={total ? `${Math.round((c.valide / total) * 100)} % des documents` : "—"} />
        <Chiffre icone={<XCircle className="h-3.5 w-3.5" />} label="Rejetés" valeur={nf(c.rejete)} detail="La coopérative peut en déposer un nouveau" />
        <Chiffre icone={<FileText className="h-3.5 w-3.5" />} label="Documents reçus" valeur={nf(total)} detail="Depuis le POS et le Guichet unique" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(["en_attente", "valide", "rejete", "tous"] as const).map((s) => (
          <button key={s} onClick={() => setStatut(s)} className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ring-1 ring-inset transition ${statut === s ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
            {s === "tous" ? `Tous (${nf(total)})` : `${STATUTS_DOC[s].libelle} (${nf(c[s])})`}
          </button>
        ))}
        <div className="relative ml-auto w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Coopérative ou document…" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-500" />
        </div>
      </div>

      {isLoading ? <div className="grid h-48 place-items-center"><Spin /></div>
        : error ? <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{(error as any)?.message}</div>
        : !lignes.length ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-white py-12">
            <Empty description={statut === "en_attente" ? "Aucun document à vérifier pour le moment." : "Aucun document."} />
          </div>
        ) : (
          <div className="grid gap-3 xl:grid-cols-2">
            {lignes.map((l) => {
              const d = l.document, s = STATUTS_DOC[d.statut];
              return (
                <div key={`${l.cooperative.id}-${d.id}`} className="flex gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-sm">
                  <a href={lienFichier(d.fichier)} target="_blank" rel="noreferrer" className="group relative grid h-24 w-20 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                    {estImage(d.fichier)
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={lienFichier(d.fichier)} alt={d.libelle} className="h-full w-full object-cover" />
                      : <div className="text-center"><FileText className="mx-auto h-7 w-7 text-rose-500" /><span className="mt-1 block text-[10px] font-bold text-slate-500">PDF</span></div>}
                    <span className="absolute inset-0 hidden place-items-center bg-slate-900/50 text-white group-hover:grid"><ExternalLink className="h-5 w-5" /></span>
                  </a>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[14px] font-bold leading-snug text-slate-900">{d.libelle}</p>
                      <Pastille classe={s.classe}><s.Icone className="h-3 w-3" />{s.libelle}</Pastille>
                    </div>
                    <div className="mt-1.5"><Coop c={l.cooperative} /></div>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-slate-500">
                      <span>Déposé le {date(d.date_ajout)}</span>
                      {d.source === "guichet" && <span className="inline-flex items-center gap-1 font-semibold text-indigo-700"><Landmark className="h-3 w-3" />Délivré par le Guichet unique{d.demande_reference ? ` (${d.demande_reference})` : ""}</span>}
                      {d.numero && <span>N° {d.numero}</span>}
                      {d.type && d.type !== "additionnel" && <span className="capitalize">{d.type.replace("_", "-")}</span>}
                    </p>
                    {d.statut === "rejete" && d.motif_rejet && <p className="mt-1.5 rounded-md bg-rose-50 px-2 py-1 text-[12px] text-rose-700">Motif : {d.motif_rejet}</p>}
                    {d.statut !== "en_attente" && d.date_verification && <p className="mt-1 text-[11.5px] text-slate-400">{d.statut === "valide" ? "Validé" : "Rejeté"} le {date(d.date_verification, true)}{d.verifie_par_nom ? ` par ${d.verifie_par_nom}` : ""}</p>}
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <a href={lienFichier(d.fichier)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"><ExternalLink className="h-3.5 w-3.5" />Ouvrir</a>
                      {d.statut !== "valide" && (
                        <button disabled={verifier.isLoading} onClick={() => verifier.mutate({ l, decision: "valide" })} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"><CheckCircle2 className="h-3.5 w-3.5" />Valider</button>
                      )}
                      {d.statut !== "rejete" && d.source !== "guichet" && (
                        <button disabled={verifier.isLoading} onClick={() => setRejet(l)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-[12px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><FileX2 className="h-3.5 w-3.5" />Rejeter</button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

      <Modal open={!!rejet} title="Rejeter le document" okText="Rejeter" okButtonProps={{ danger: true, loading: verifier.isLoading }} cancelText="Annuler"
        onCancel={() => { setRejet(null); form.resetFields(); }} onOk={() => form.validateFields().then((v) => rejet && verifier.mutate({ l: rejet, decision: "rejete", motif: v.motif }))}>
        {rejet && <p className="mb-3 text-[13px] text-slate-600"><b>{rejet.document.libelle}</b> — {rejet.cooperative.cooperative}. La coopérative verra ce motif sur son POS et pourra déposer un nouveau document.</p>}
        <Form form={form} layout="vertical">
          <Form.Item name="motif" label="Motif du rejet" rules={[{ required: true, min: 3, message: "Précisez le motif (3 caractères au moins)." }]}>
            <Input.TextArea rows={3} maxLength={500} showCount placeholder="Ex. : document illisible, signature manquante, document expiré…" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Onglet 2 : demandes au Guichet unique (suivi)                      */
/* ------------------------------------------------------------------ */

function OngletDemandes({ token }: { token: string }) {
  const [statut, setStatut] = useState("tous");
  const [ouverte, setOuverte] = useState<Demande | null>(null);
  const { data, isLoading, error } = useQuery(["formalisation-demandes", statut], () => _demandesFormalisation(statut, token), { enabled: Boolean(token), retry: 1 });
  const c = data?.compteurs || ({} as Record<string, number>);
  const actives = (c.soumise || 0) + (c.en_cours || 0) + (c.complement_demande || 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Chiffre icone={<Clock className="h-3.5 w-3.5" />} label="En attente du Guichet" valeur={nf(c.soumise)} detail="Pas encore prises en charge" alerte={(c.soumise || 0) > 0} />
        <Chiffre icone={<FileCheck2 className="h-3.5 w-3.5" />} label="En traitement" valeur={nf((c.en_cours || 0) + (c.complement_demande || 0))} detail={`${nf(c.complement_demande)} en attente d'un complément`} />
        <Chiffre icone={<BadgeCheck className="h-3.5 w-3.5" />} label="Terminées" valeur={nf(c.completee)} detail={`${nf(c.rejetee)} rejetée(s) · ${nf(c.annulee)} annulée(s)`} />
        <Chiffre icone={<Building2 className="h-3.5 w-3.5" />} label="Demandes reçues" valeur={nf(data?.total)} detail={`${nf(actives)} en cours`} />
      </div>
      <div className="flex flex-wrap gap-2">
        {[["tous", "Toutes"], ["actives", "En cours"], ["soumise", "Soumises"], ["complement_demande", "Complément demandé"], ["completee", "Terminées"], ["rejetee", "Rejetées"]].map(([k, l]) => (
          <button key={k} onClick={() => setStatut(k)} className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ring-1 ring-inset ${statut === k ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>{l}</button>
        ))}
      </div>
      {isLoading ? <div className="grid h-48 place-items-center"><Spin /></div>
        : error ? <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{(error as any)?.message}</div>
        : !data?.rows?.length ? <div className="rounded-xl border border-dashed border-slate-200 bg-white py-12"><Empty description="Aucune demande de formalisation. Les coopératives les lancent depuis leur POS." /></div>
        : (
          <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white">
            {data.rows.map((d) => (
              <button key={d.id} onClick={() => setOuverte(d)} className="flex w-full items-center gap-4 border-b border-slate-100 px-4 py-3 text-left last:border-0 hover:bg-slate-50">
                <div className="w-64 min-w-0"><Coop c={d.cooperative} /></div>
                <div className="hidden min-w-0 flex-1 md:block">
                  <p className="text-[12.5px] font-semibold text-slate-800">{d.reference}</p>
                  <p className="truncate text-[11.5px] text-slate-500">{d.avancement.pieces.map((p) => p.libelle.split(" (")[0]).join(" · ")}</p>
                </div>
                <div className="hidden w-36 sm:block">
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${d.avancement.pourcentage}%` }} /></div>
                  <p className="mt-1 text-[11px] text-slate-500">{d.avancement.delivres}/{d.avancement.total} document(s) délivré(s)</p>
                </div>
                <div className="w-40 text-right">
                  <Pastille classe={STATUTS_DEMANDE[d.statut]?.classe || ""}>{STATUTS_DEMANDE[d.statut]?.libelle || d.statut}</Pastille>
                  <p className="mt-1 text-[11px] text-slate-400">{date(d.createdAt)}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      <Drawer open={!!ouverte} onClose={() => setOuverte(null)} width={520} title={ouverte ? `Demande ${ouverte.reference}` : ""}>
        {ouverte && (
          <div className="space-y-5">
            <Coop c={ouverte.cooperative} />
            <div className="flex flex-wrap items-center gap-2">
              <Pastille classe={STATUTS_DEMANDE[ouverte.statut]?.classe || ""}>{STATUTS_DEMANDE[ouverte.statut]?.libelle}</Pastille>
              {ouverte.libelle_forme_visee && <span className="text-[12px] text-slate-600">Forme visée : <b>{ouverte.libelle_forme_visee}</b></span>}
            </div>
            {ouverte.agent && <p className="text-[12.5px] text-slate-600">Traitée par <b>{ouverte.agent.nom}</b> — {ouverte.agent.service}</p>}
            {ouverte.message && <p className="rounded-lg bg-slate-50 p-3 text-[13px] text-slate-700">« {ouverte.message} »</p>}
            <div>
              <p className="mb-2 text-[12px] font-bold uppercase tracking-wide text-slate-500">Documents demandés</p>
              <div className="space-y-1.5">
                {ouverte.avancement.pieces.map((p) => (
                  <div key={p.categorie} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2">
                    <span className="text-[13px] text-slate-800">{p.libelle}</span>
                    {p.delivre && p.document
                      ? <a href={lienFichier(p.document.fichier)} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />Délivré{p.document.numero ? ` · ${p.document.numero}` : ""}</a>
                      : <span className="shrink-0 text-[12px] text-slate-400">En attente</span>}
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-[12px] font-bold uppercase tracking-wide text-slate-500">Historique</p>
              <ol className="relative ml-2 border-l border-slate-200">
                {[...ouverte.historique].reverse().map((h, i) => (
                  <li key={i} className="mb-3 ml-4">
                    <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-emerald-600 ring-2 ring-white" />
                    <p className="text-[13px] font-semibold text-slate-800">{ACTIONS[h.action] || h.action}</p>
                    <p className="text-[11.5px] text-slate-500">{date(h.date, true)}{h.nom ? ` · ${h.nom}` : ""}</p>
                    {h.message && <p className="mt-0.5 text-[12.5px] text-slate-600">{h.message}</p>}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Onglet 3 : comptes du Guichet unique                               */
/* ------------------------------------------------------------------ */

function OngletAgents({ token, isSuperAdmin }: { token: string; isSuperAdmin: boolean }) {
  const [creation, setCreation] = useState(false);
  const [form] = Form.useForm();
  const { data, isLoading, refetch, error } = useQuery(["formalisation-agents"], () => _agentsGuichet(token), { enabled: Boolean(token), retry: 1 });
  const creer = useMutation((v: Record<string, string>) => _creerAgentGuichet(v, token), {
    onSuccess: (r: any) => { message.success(r?.message || "Compte créé."); setCreation(false); form.resetFields(); refetch(); },
    onError: (e: any) => { message.error(e?.message); },
  });
  const changer = useMutation(({ a, statut }: { a: AgentGuichet; statut: "actif" | "suspendu" }) => _statutAgentGuichet(a.id, statut, token), {
    onSuccess: (r: any) => { message.success(r?.message || "Compte mis à jour."); refetch(); },
    onError: (e: any) => { message.error(e?.message); },
  });
  const agents = data?.rows || [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3">
        <p className="max-w-2xl text-[13px] text-indigo-900">
          Les agents du Guichet unique se connectent à l&apos;<b>espace formalisation</b> du site HewAgri avec leur numéro et le code PIN reçu par SMS. Ils y voient les demandes des coopératives et y déposent les documents délivrés, validés d&apos;office.
        </p>
        <Tooltip title={isSuperAdmin ? "" : "Réservé au super-administrateur"}>
          <button disabled={!isSuperAdmin} onClick={() => setCreation(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"><UserPlus className="h-4 w-4" />Nouveau compte</button>
        </Tooltip>
      </div>
      {isLoading ? <div className="grid h-40 place-items-center"><Spin /></div>
        : error ? <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{(error as any)?.message}</div>
        : !agents.length ? <div className="rounded-xl border border-dashed border-slate-200 bg-white py-12"><Empty description="Aucun compte du Guichet unique pour le moment." /></div>
        : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {agents.map((a) => (
              <div key={a.id} className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-indigo-50 text-indigo-700"><Landmark className="h-5 w-5" /></span>
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-bold text-slate-900">{a.nom || "—"}</p>
                      <p className="truncate text-[12px] text-slate-500">{a.fonction || "Agent"}</p>
                    </div>
                  </div>
                  <Pastille classe={a.statut === "actif" ? STATUTS_DOC.valide.classe : STATUTS_DOC.rejete.classe}>{a.statut === "actif" ? "Actif" : "Suspendu"}</Pastille>
                </div>
                <p className="mt-3 text-[12.5px] font-semibold text-slate-700">{a.service}</p>
                <p className="text-[12px] text-slate-500">{[a.phone, a.email].filter(Boolean).join(" · ")}</p>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-[12px] text-slate-500">
                  <span>{nf(a.demandes_traitees)} demande(s) traitée(s) · {nf(a.demandes_terminees)} terminée(s)</span>
                  {isSuperAdmin && (
                    <button disabled={changer.isLoading} onClick={() => changer.mutate({ a, statut: a.statut === "actif" ? "suspendu" : "actif" })} className={`font-semibold ${a.statut === "actif" ? "text-rose-600" : "text-emerald-700"}`}>
                      {a.statut === "actif" ? "Suspendre" : "Réactiver"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      <Modal open={creation} title="Nouveau compte du Guichet unique" okText="Créer et envoyer le code PIN" cancelText="Annuler" okButtonProps={{ loading: creer.isLoading }}
        onCancel={() => setCreation(false)} onOk={() => form.validateFields().then((v) => creer.mutate(v))}>
        <p className="mb-3 text-[12.5px] text-slate-500">Un code PIN à 6 chiffres est envoyé par SMS au numéro saisi.</p>
        <Form form={form} layout="vertical" requiredMark={false}>
          <div className="grid grid-cols-2 gap-x-3">
            <Form.Item name="nom" label="Nom" rules={[{ required: true, message: "Le nom est obligatoire." }]}><Input /></Form.Item>
            <Form.Item name="postnom" label="Post-nom"><Input /></Form.Item>
            <Form.Item name="prenom" label="Prénom"><Input /></Form.Item>
            <Form.Item name="phone" label="Téléphone" rules={[{ required: true, message: "Le téléphone est obligatoire." }]}><Input placeholder="+243…" /></Form.Item>
          </div>
          <Form.Item name="email" label="E-mail" rules={[{ type: "email", message: "E-mail invalide." }]}><Input /></Form.Item>
          <Form.Item name="service" label="Service" rules={[{ required: true, message: "Le service est obligatoire." }]}><Input placeholder="Ex. : Guichet unique de création d'entreprise – Goma" /></Form.Item>
          <Form.Item name="fonction" label="Fonction"><Input placeholder="Ex. : Chargé des immatriculations" /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ */

export default function PageFormalisation() {
  const { token, isSuperAdmin } = useAuth();
  const [onglet, setOnglet] = useState<"documents" | "demandes" | "agents">("documents");
  const onglets = [
    { cle: "documents", libelle: "Documents à vérifier", Icone: FileCheck2 },
    { cle: "demandes", libelle: "Demandes au Guichet unique", Icone: Landmark },
    { cle: "agents", libelle: "Comptes du Guichet unique", Icone: Users },
  ] as const;

  return (
    <div className="space-y-5 p-1">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-emerald-700"><ShieldCheck className="h-4 w-4" />Acteurs</p>
          <h1 className="text-[22px] font-extrabold text-slate-900">Formalisation des coopératives</h1>
          <p className="text-[13px] text-slate-500">Chaque document joint depuis le POS est vérifié ici avant de compter dans l&apos;indice de formalisation.</p>
        </div>
      </div>
      <div className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
        {onglets.map((o) => (
          <button key={o.cle} onClick={() => setOnglet(o.cle)} className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition ${onglet === o.cle ? "bg-white text-emerald-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>
            <o.Icone className="h-4 w-4" />{o.libelle}
          </button>
        ))}
      </div>
      {!token ? <div className="grid h-48 place-items-center"><Spin /></div>
        : onglet === "documents" ? <OngletDocuments token={token} />
        : onglet === "demandes" ? <OngletDemandes token={token} />
        : <OngletAgents token={token} isSuperAdmin={!!isSuperAdmin} />}
      <p className="flex items-center gap-1.5 text-[11.5px] text-slate-400"><AlertTriangle className="h-3.5 w-3.5" />Un document rejeté n&apos;est jamais transmis aux banques ; un document délivré par le Guichet unique est validé d&apos;office.</p>
    </div>
  );
}
