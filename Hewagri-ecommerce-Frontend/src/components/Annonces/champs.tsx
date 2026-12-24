import type { ReactNode } from "react";

/* Éléments de formulaire de l'espace annonceur. */
export const champ = "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-[15px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-green focus:ring-4 focus:ring-emerald-100";

export const Champ = ({ label, aide, children, className = "" }: { label: string; aide?: string; children: ReactNode; className?: string }) => (
  <label className={`block text-[14px] font-semibold text-slate-800 ${className}`}>
    <span className="mb-1.5 block">{label}</span>
    {children}
    {aide ? <span className="mt-1 block text-[13px] font-normal text-slate-500">{aide}</span> : null}
  </label>
);

export const Choix = ({ valeur, options, onChange, vide = "Non précisé" }: { valeur: string; options: Record<string, string>; onChange: (v: string) => void; vide?: string }) => (
  <select className={champ} value={valeur} onChange={(e) => onChange(e.target.value)}>
    <option value="">{vide}</option>
    {Object.entries(options).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
  </select>
);

export const Case = ({ coche, onChange, children }: { coche: boolean; onChange: (v: boolean) => void; children: ReactNode }) => (
  <label className="flex cursor-pointer items-center gap-2.5 text-[14.5px] text-slate-700">
    <input type="checkbox" checked={coche} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 rounded border-slate-300 text-primary-green focus:ring-primary-green" />
    {children}
  </label>
);

export const Section = ({ titre, aide, children }: { titre: string; aide?: string; children: ReactNode }) => (
  <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 md:p-7">
    <h2 className="text-[18px] font-bold text-slate-900">{titre}</h2>
    {aide ? <p className="mt-1 text-[14px] text-slate-500">{aide}</p> : null}
    <div className="mt-5 space-y-5">{children}</div>
  </section>
);
