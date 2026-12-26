"use client";

import type { ReactNode } from "react";

// Éléments visuels et formats partagés par l'espace banque partenaire.

export const STATUTS: Record<number, { label: string; classe: string; point: string }> = {
  0: { label: "En attente", classe: "bg-amber-50 text-amber-700 ring-amber-600/20", point: "bg-amber-500" },
  2: { label: "En examen", classe: "bg-sky-50 text-sky-700 ring-sky-600/20", point: "bg-sky-500" },
  1: { label: "Validée", classe: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", point: "bg-emerald-500" },
  3: { label: "Rejetée", classe: "bg-rose-50 text-rose-700 ring-rose-600/20", point: "bg-rose-500" },
};
export const ORDRE_STATUTS = [0, 2, 1, 3];

export const NIVEAUX_DSCR: Record<string, { label: string; classe: string; aide: string }> = {
  solide: { label: "Solide", classe: "text-emerald-700 bg-emerald-50", aide: "Le cash flow couvre largement les échéances (≥ 1,5)." },
  modere: { label: "Modéré", classe: "text-amber-700 bg-amber-50", aide: "Couverture correcte mais sans grande marge (1,1 à 1,5)." },
  tendu: { label: "Tendu", classe: "text-rose-700 bg-rose-50", aide: "Le cash flow couvre mal les échéances (< 1,1)." },
};
export const niveauDscr = (v: any) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v) >= 1.5 ? "solide" : Number(v) >= 1.1 ? "modere" : "tendu");

export const REMBOURSEMENT: Record<string, string> = { en_cours: "En cours", solde: "Soldé", defaut: "En défaut" };

export const nombre = (n: any, dec = 0) => Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: dec });
export const montant = (n: any, devise = "CDF") => `${nombre(n, devise === "USD" ? 2 : 0)} ${devise === "USD" ? "USD" : "CDF"}`;
export const dateFr = (d: any, heure = false) => {
  if (!d) return "—";
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return "—";
  return x.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric", ...(heure ? { hour: "2-digit", minute: "2-digit" } : {}) });
};
export const dateCredit = (c: any) => c?.createdat || c?.created_at || null;
export const nomMembre = (c: any) => [c?.__tbl_ecom_user?.nom, c?.__tbl_ecom_user?.postnom, c?.__tbl_ecom_user?.prenom].filter(Boolean).join(" ");
export const nomCoop = (c: any) => c?.__tbl_ecom_cooperative?.cooperative || "";
export const demandeur = (c: any) => (c?.type_credit === "cooperative" ? nomCoop(c) || "Coopérative" : nomMembre(c) || `Membre #${c?.id_user ?? "?"}`);
/** Motif lisible : la référence interne « CRD-XXXX | » ajoutée par le POS est retirée. */
export const motifLisible = (c: any) => [String(c?.motif || "").split("|").pop()?.trim(), c?.motif_autre].filter(Boolean).join(" - ");
export const reference = (c: any) => `CRD-${String(c?.id ?? 0).padStart(5, "0")}`;
export const lireJSON = (v: any) => {
  if (v == null || typeof v === "object") return v ?? null;
  try { return JSON.parse(v); } catch { return null; }
};

export function Carte({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>{children}</section>;
}

export function EnTeteCarte({ titre, sousTitre, droite, icone }: { titre: string; sousTitre?: string; droite?: ReactNode; icone?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start gap-3 border-b border-slate-100 px-5 py-4">
      {icone ? <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-primary-green">{icone}</div> : null}
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] font-semibold text-slate-900">{titre}</h2>
        {sousTitre ? <p className="mt-0.5 text-[12.5px] text-slate-500">{sousTitre}</p> : null}
      </div>
      {droite}
    </div>
  );
}

export function Badge({ status }: { status: number }) {
  const s = STATUTS[status] || STATUTS[0];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-medium ring-1 ring-inset ${s.classe}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.point}`} />
      {s.label}
    </span>
  );
}

export function PastilleDscr({ valeur }: { valeur: any }) {
  // Un DSCR à 0 signifie « aucun revenu valorisé », pas une capacité nulle mesurée.
  const n = Number(valeur) > 0 ? niveauDscr(valeur) : null;
  if (!n) return <span className="text-[12px] text-slate-400">—</span>;
  const d = NIVEAUX_DSCR[n];
  return <span title={d.aide} className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold tabular-nums ${d.classe}`}>{nombre(valeur, 2)} · {d.label}</span>;
}

export function Kpi({ label, valeur, detail, ton = "neutre", icone }: { label: string; valeur: ReactNode; detail?: ReactNode; ton?: "neutre" | "vert" | "ambre" | "rouge" | "bleu"; icone?: ReactNode }) {
  const tons = { neutre: "text-slate-900", vert: "text-emerald-700", ambre: "text-amber-700", rouge: "text-rose-700", bleu: "text-sky-700" };
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2 text-[12.5px] font-medium text-slate-500">{icone}{label}</div>
      <div className={`mt-2 text-[22px] font-bold leading-tight tabular-nums notranslate ${tons[ton]}`}>{valeur}</div>
      {detail ? <div className="mt-1 text-[12px] text-slate-500">{detail}</div> : null}
    </div>
  );
}

export function Bouton({ children, onClick, variante = "secondaire", disabled, type = "button", className = "" }: {
  children: ReactNode; onClick?: () => void; variante?: "primaire" | "secondaire" | "danger" | "fantome"; disabled?: boolean; type?: "button" | "submit"; className?: string;
}) {
  const v = {
    primaire: "bg-primary-green text-white hover:bg-emerald-800 shadow-sm",
    secondaire: "bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50",
    danger: "bg-rose-600 text-white hover:bg-rose-700 shadow-sm",
    fantome: "text-slate-600 hover:bg-slate-100",
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${v[variante]} ${className}`}>
      {children}
    </button>
  );
}

export function Alerte({ ton = "ambre", titre, children }: { ton?: "ambre" | "rouge" | "bleu" | "vert"; titre?: string; children: ReactNode }) {
  const t = { ambre: "border-amber-200 bg-amber-50 text-amber-900", rouge: "border-rose-200 bg-rose-50 text-rose-900", bleu: "border-sky-200 bg-sky-50 text-sky-900", vert: "border-emerald-200 bg-emerald-50 text-emerald-900" };
  return (
    <div className={`rounded-xl border px-4 py-3 text-[13px] ${t[ton]}`}>
      {titre ? <p className="font-semibold">{titre}</p> : null}
      <div className={titre ? "mt-0.5" : ""}>{children}</div>
    </div>
  );
}

/** Crédits marqués « en défaut » : à voir avant toute décision. */
export function AlerteDefaut({ defaut }: { defaut?: { nombre: number; montant_cdf: number; credits: any[] } | null }) {
  if (!defaut?.nombre) return null;
  return (
    <Alerte ton="rouge" titre={`${nombre(defaut.nombre)} crédit${defaut.nombre > 1 ? "s" : ""} en défaut de remboursement`}>
      <ul className="space-y-0.5">
        {defaut.credits.map((c, i) => (
          <li key={i}>
            <b className="tabular-nums notranslate">{montant(c.montant, c.currency)}</b>
            {c.date_validation ? <> accordé le {dateFr(c.date_validation)}</> : null}
            {c.date_echeance ? <>, à rembourser avant le {dateFr(c.date_echeance)}</> : null}
          </li>
        ))}
      </ul>
      {defaut.nombre > 1 ? <p className="mt-1">Total : <b className="tabular-nums notranslate">{montant(defaut.montant_cdf)}</b></p> : null}
      <p className="mt-1 text-[12px]">Montant emprunté au départ : la part déjà remboursée n&apos;est pas enregistrée. Il n&apos;est pas compté dans le cash flow ci-dessous.</p>
    </Alerte>
  );
}

export function Vide({ titre, texte }: { titre: string; texte?: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-3 h-10 w-10 rounded-full bg-slate-100" />
      <p className="text-[14px] font-semibold text-slate-700">{titre}</p>
      {texte ? <p className="mt-1 max-w-sm text-[12.5px] text-slate-500">{texte}</p> : null}
    </div>
  );
}

/** Tableau cash flow bancable par saison (snapshot de la demande ou scan). */
export function TableauCashFlow({ cashflow, dscr }: { cashflow: any; dscr?: { valeur?: number; dscr?: number; niveau?: string } | null }) {
  if (!cashflow) return <p className="text-[12.5px] text-slate-500">Aucun cash flow bancable enregistré pour ce dossier.</p>;
  const saisons: any[] = cashflow.par_saison || [];
  const postes: string[] = Array.from(new Set(saisons.flatMap((s) => Object.keys(s.decaissements_detail_cdf || {}))));
  const v = dscr?.valeur ?? dscr?.dscr;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["Encaissements", montant(cashflow.total_encaissements_cdf ?? saisons.reduce((s, x) => s + (x.encaissements_cdf || 0), 0))],
          ["Cash flow net cumulé", montant(cashflow.cash_flow_net_cumule_cdf)],
          ["Net moyen / saison", montant(cashflow.cash_flow_net_moyen_par_saison_cdf)],
          ["DSCR", v != null ? `${nombre(v, 2)}` : "—"],
        ].map(([l, val]) => (
          <div key={l} className="rounded-xl bg-slate-50 px-3 py-2">
            <p className="text-[11.5px] text-slate-500">{l}</p>
            <p className={`text-[14px] font-semibold tabular-nums notranslate ${l === "Cash flow net cumulé" && Number(cashflow.cash_flow_net_cumule_cdf) < 0 ? "text-rose-700" : "text-slate-900"}`}>{val}</p>
          </div>
        ))}
      </div>
      {v != null ? <PastilleDscr valeur={v} /> : null}
      {cashflow.dette?.total_cdf > 0 ? (
        <div className="rounded-xl border border-slate-200 px-3 py-2.5 text-[12.5px]">
          <p className="font-semibold text-slate-800">Crédits en cours</p>
          <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
            {[
              ["Capital emprunté", montant(cashflow.dette.total_cdf)],
              ["Échéances passées", montant(cashflow.dette.echu_cdf)],
              ["Échéances à venir", montant(cashflow.dette.a_venir_cdf)],
              ["Prochaine mensualité", cashflow.dette.prochaine_echeance_cdf > 0 ? montant(cashflow.dette.prochaine_echeance_cdf) : "Aucune"],
            ].map(([l, val]) => (
              <div key={l}><dt className="text-[11.5px] text-slate-500">{l}</dt><dd className="font-semibold tabular-nums text-slate-900 notranslate">{val}</dd></div>
            ))}
          </dl>
          <p className="mt-2 text-[11.5px] text-slate-500">
            Estimation : capital en parts égales chaque mois, sans les intérêts{cashflow.dette.derniere_echeance ? `, jusqu'au ${dateFr(cashflow.dette.derniere_echeance)}` : ""}. Une échéance passée n&apos;est pas forcément payée. Le tableau par saison ne compte que les échéances passées.
          </p>
        </div>
      ) : null}
      {saisons.length ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[560px] text-[12px]">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">Saison</th>
                <th className="px-3 py-2 text-right font-medium">Encaissements</th>
                {postes.map((p) => <th key={p} className="px-3 py-2 text-right font-medium capitalize">{p.replace(/_/g, " ")}</th>)}
                <th className="px-3 py-2 text-right font-medium">Net</th>
                <th className="px-3 py-2 text-right font-medium">Marge</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums notranslate">
              {saisons.map((s) => (
                <tr key={s.saison}>
                  <td className="px-3 py-2 font-medium text-slate-800">{s.saison}</td>
                  <td className="px-3 py-2 text-right">{nombre(s.encaissements_cdf)}</td>
                  {postes.map((p) => <td key={p} className="px-3 py-2 text-right text-slate-600">{nombre(s.decaissements_detail_cdf?.[p] ?? 0)}</td>)}
                  <td className={`px-3 py-2 text-right font-semibold ${s.cash_flow_net_cdf < 0 ? "text-rose-700" : "text-emerald-700"}`}>{nombre(s.cash_flow_net_cdf)}</td>
                  <td className="px-3 py-2 text-right">{nombre(s.marge_saisonniere_pct, 1)} %</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-slate-100 px-3 py-1.5 text-[11px] text-slate-400">Montants en CDF. Encaissements = revenu net des livraisons ; décaissements = dépenses de production et échéances de crédits actifs.</p>
        </div>
      ) : null}
    </div>
  );
}
