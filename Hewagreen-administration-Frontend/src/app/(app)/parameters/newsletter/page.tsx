"use client";
import useAuth from "@/controller/hooks/useAuth";
import { _abonnesNewsletter, _supprimerAbonne, AbonneNewsletter } from "@/controller/tanstack/contact/contact.service";
import { useToast } from "@/components/ui/use-toast";
import { Input, Popconfirm, Spin, Tooltip } from "antd";
import { AtSign, CalendarDays, Copy, Download, Mail, Newspaper, Search, Send, Trash2, TrendingUp, Users } from "lucide-react";
import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "react-query";

const QUERY_KEY = "abonnes-newsletter";
const JOUR = 86400000;
const date = (d?: string) => (d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—");
const domaine = (e: string) => e.split("@")[1]?.toLowerCase() ?? "";
const SOURCES: Record<string, string> = { "pied-de-page": "Pied de page du site" };
const libelleSource = (s?: string | null) => (s ? SOURCES[s] ?? s : "Site");
const depuis = (d?: string) => {
  if (!d) return "";
  const j = Math.floor((Date.now() - new Date(d).getTime()) / JOUR);
  return j <= 0 ? "aujourd'hui" : j === 1 ? "hier" : j < 30 ? `il y a ${j} jours` : j < 365 ? `il y a ${Math.floor(j / 30)} mois` : `il y a ${Math.floor(j / 365)} an(s)`;
};

/**
 * Abonnés à la newsletter de kivugreen.cd (inscription au pied de page) :
 * évolution des inscriptions, provenance, recherche, export CSV / copie des
 * adresses pour un outil d'e-mailing, retrait à la demande d'un abonné.
 */
const AbonnesNewsletterPage = () => {
  const { token } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [dom, setDom] = useState("tous");
  const [retires, setRetires] = useState<number[]>([]);

  const { data = [], isLoading } = useQuery([QUERY_KEY], () => _abonnesNewsletter(token!), { enabled: Boolean(token) });
  const tous = useMemo(() => data.filter((a) => !retires.includes(a.id)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))), [data, retires]);
  const recherche = q.trim().toLowerCase();
  const rows = tous.filter((a) => (dom === "tous" || domaine(a.email) === dom) && (!recherche || a.email.toLowerCase().includes(recherche)));

  const supprimer = useMutation((id: number) => _supprimerAbonne(id, token!), {
    onSuccess: (_, id) => { setRetires((r) => [...r, id]); toast({ description: "Abonné retiré." }); qc.invalidateQueries(QUERY_KEY); },
    onError: (e: any) => { toast({ variant: "destructive", description: e?.message }); },
  });

  /* ------------------------------ Chiffres ------------------------------ */
  const maintenant = Date.now();
  const depuisJours = (n: number) => tous.filter((a) => a.createdAt && maintenant - new Date(a.createdAt).getTime() < n * JOUR).length;
  const mois = useMemo(() => {
    const out: { cle: string; l: string; n: number }[] = [];
    const d = new Date(); d.setDate(1);
    for (let i = 5; i >= 0; i--) {
      const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
      const cle = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`;
      out.push({ cle, l: m.toLocaleDateString("fr-FR", { month: "short" }).replace(".", ""), n: tous.filter((a) => String(a.createdAt).slice(0, 7) === cle).length });
    }
    return out;
  }, [tous]);
  const maxMois = Math.max(1, ...mois.map((m) => m.n));
  const domaines = useMemo(() => {
    const c = new Map<string, number>();
    tous.forEach((a) => c.set(domaine(a.email), (c.get(domaine(a.email)) ?? 0) + 1));
    return Array.from(c.entries()).sort((a, b) => b[1] - a[1]);
  }, [tous]);
  const sources = useMemo(() => {
    const c = new Map<string, number>();
    tous.forEach((a) => c.set(libelleSource(a.description), (c.get(libelleSource(a.description)) ?? 0) + 1));
    return Array.from(c.entries()).sort((a, b) => b[1] - a[1]);
  }, [tous]);

  /* ------------------------------ Actions ------------------------------- */
  const exporter = () => {
    const lignes = [["email", "inscrit_le", "source"], ...rows.map((a) => [a.email, a.createdAt?.slice(0, 10) ?? "", a.description ?? ""])];
    const csv = lignes.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `abonnes-newsletter-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(rows.map((a) => a.email).join(", "));
      toast({ description: `${rows.length} adresse(s) copiée(s).` });
    } catch {
      toast({ variant: "destructive", description: "Copie impossible dans ce navigateur." });
    }
  };
  /* Adresses en copie cachée : aucun abonné ne voit les autres. */
  const ecrire = `mailto:?bcc=${encodeURIComponent(rows.map((a) => a.email).join(","))}&subject=${encodeURIComponent("Les nouvelles de HewAgri")}`;

  if (isLoading) return <div className="flex justify-center py-16"><Spin /></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-slate-900">Abonnés newsletter</h2>
          <p className="max-w-3xl text-[13px] text-slate-500">Les personnes inscrites aux nouvelles de HewAgri depuis kivugreen.cd. Exportez la liste vers votre outil d&apos;e-mailing ou écrivez-leur directement.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Tooltip title="Ouvre votre messagerie, adresses en copie cachée">
            <a href={rows.length ? ecrire : undefined} aria-disabled={!rows.length} className={`inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800 ${rows.length ? "" : "pointer-events-none opacity-40"}`}><Send className="h-4 w-4" />Écrire aux abonnés</a>
          </Tooltip>
          <button onClick={exporter} disabled={!rows.length} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-40"><Download className="h-4 w-4" />Exporter CSV</button>
          <button onClick={copier} disabled={!rows.length} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-40"><Copy className="h-4 w-4" />Copier</button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { Icone: Users, l: "Abonnés", v: String(tous.length), aide: tous.length ? `depuis le ${date(tous[tous.length - 1]?.createdAt)}` : "aucune inscription" },
          { Icone: TrendingUp, l: "Nouveaux (30 jours)", v: String(depuisJours(30)), aide: `${depuisJours(7)} cette semaine` },
          { Icone: CalendarDays, l: "Dernière inscription", v: tous[0] ? depuis(tous[0].createdAt) : "—", aide: tous[0] ? date(tous[0].createdAt) : "en attente du premier abonné" },
          { Icone: AtSign, l: "Fournisseur principal", v: domaines[0]?.[0] ?? "—", aide: domaines[0] ? `${Math.round((domaines[0][1] / tous.length) * 100)} % des adresses` : "—" },
        ].map(({ Icone, l, v, aide }) => (
          <div key={l} className="min-w-0 rounded-xl border border-slate-200/80 bg-white px-4 py-3">
            <p className="flex items-center gap-1.5 text-[12px] text-slate-500"><Icone className="h-3.5 w-3.5 text-emerald-700" />{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold text-slate-900 sm:text-[21px]" title={v}>{v}</p>
            <p className="truncate text-[11.5px] text-slate-500">{aide}</p>
          </div>
        ))}
      </div>

      {!tous.length ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"><Newspaper className="h-6 w-6" /></span>
          <p className="mt-3 text-[16px] font-bold text-slate-900">Aucun abonné pour l&apos;instant</p>
          <p className="mx-auto mt-1 max-w-lg text-[13px] text-slate-500">Les visiteurs s&apos;inscrivent avec le champ « Newsletter » en bas de chaque page de kivugreen.cd. Leurs adresses apparaîtront ici.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr),20rem]">
          {/* ------------------------------ Liste ------------------------------ */}
          <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h3 className="mr-auto text-[15px] font-bold text-slate-900">Adresses <span className="font-normal text-slate-400">{rows.length}{rows.length !== tous.length ? ` sur ${tous.length}` : ""}</span></h3>
              <Input allowClear prefix={<Search className="h-3.5 w-3.5 text-slate-400" />} placeholder="Rechercher une adresse…" value={q} onChange={(e) => setQ(e.target.value)} className="w-full sm:!w-64" aria-label="Rechercher une adresse" />
            </div>
            {domaines.length > 1 && (
              <div className="mb-3 flex flex-wrap gap-1.5">
                {[["tous", tous.length] as [string, number], ...domaines.slice(0, 6)].map(([d, n]) => (
                  <button key={d} onClick={() => setDom(d)} className={`rounded-full px-3 py-1 text-[12.5px] ring-1 ${dom === d ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
                    {d === "tous" ? "Tous" : d} <span className={dom === d ? "text-emerald-100" : "text-slate-400"}>{n}</span>
                  </button>
                ))}
              </div>
            )}
            {!rows.length ? (
              <p className="py-10 text-center text-[13px] text-slate-400">Aucune adresse ne correspond à la recherche.</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
                {rows.map((a: AbonneNewsletter) => (
                  <li key={a.id} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[13px] font-bold uppercase text-emerald-800 ring-1 ring-emerald-200">{a.email.charAt(0)}</span>
                    <span className="min-w-0 flex-1">
                      <a href={`mailto:${a.email}`} className="block truncate text-[13.5px] font-semibold text-slate-900 hover:text-emerald-800">{a.email}</a>
                      <span className="text-[11.5px] text-slate-500">{libelleSource(a.description)} · inscrit {depuis(a.createdAt)}</span>
                    </span>
                    <span className="hidden whitespace-nowrap text-[12px] text-slate-500 sm:block">{date(a.createdAt)}</span>
                    <Tooltip title="Écrire"><a href={`mailto:${a.email}`} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label={`Écrire à ${a.email}`}><Mail className="h-4 w-4" /></a></Tooltip>
                    <Popconfirm title="Retirer cet abonné ?" description="Il ne recevra plus la newsletter." onConfirm={() => supprimer.mutate(a.id)} okText="Retirer" cancelText="Annuler" okButtonProps={{ danger: true }}>
                      <button className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700" aria-label={`Retirer ${a.email}`}><Trash2 className="h-4 w-4" /></button>
                    </Popconfirm>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* --------------------------- Tendances --------------------------- */}
          <aside className="space-y-4">
            <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
              <h3 className="text-[14px] font-bold text-slate-900">Inscriptions par mois</h3>
              <p className="text-[11.5px] text-slate-500">6 derniers mois</p>
              <div className="mt-3 flex h-32 items-end gap-2" role="img" aria-label={`Inscriptions : ${mois.map((m) => `${m.l} ${m.n}`).join(", ")}`}>
                {mois.map((m) => (
                  <Tooltip key={m.cle} title={`${m.n} inscription(s)`}>
                    <div className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                      <span className="text-[11px] font-semibold tabular-nums text-slate-700">{m.n || ""}</span>
                      <div className={`w-full max-w-[2rem] rounded-t ${m.n ? "bg-emerald-600" : "bg-slate-100"}`} style={{ height: `${m.n ? Math.max(8, (m.n / maxMois) * 88) : 4}px` }} />
                      <span className="text-[11px] capitalize text-slate-500">{m.l}</span>
                    </div>
                  </Tooltip>
                ))}
              </div>
            </section>
            <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
              <h3 className="mb-2 text-[14px] font-bold text-slate-900">Provenance</h3>
              <ul className="space-y-2">
                {sources.map(([s, n]) => (
                  <li key={s}>
                    <div className="flex justify-between text-[12.5px]"><span className="text-slate-700">{s}</span><b className="tabular-nums text-slate-900">{n}</b></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${(n / tous.length) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
              <h3 className="mb-2 mt-4 text-[14px] font-bold text-slate-900">Fournisseurs d&apos;e-mail</h3>
              <ul className="space-y-2">
                {domaines.slice(0, 5).map(([d, n]) => (
                  <li key={d}>
                    <div className="flex justify-between text-[12.5px]"><span className="truncate text-slate-700">{d}</span><b className="tabular-nums text-slate-900">{n}</b></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${(n / tous.length) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
};

export default AbonnesNewsletterPage;
