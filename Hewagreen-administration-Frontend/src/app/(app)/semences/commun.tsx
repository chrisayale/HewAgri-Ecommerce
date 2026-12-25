"use client";

import { Empty, Input, Modal, Spin, message } from "antd";
import { ReactNode, useState } from "react";
import { useMutation, useQueryClient } from "react-query";
import { baseURL } from "@/controller/api/config/baseUrl";

/* Éléments partagés par les onglets de la page Semences & phyto. */

export const CLE = "semences-admin";
export const norm = (s?: string | null) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" }) : "—");
export const prix = (n: number, d: string) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: d === "USD" ? 2 : 0 })} ${d}`;
export const photo = (f: string) => (/^https?:/.test(f) ? f : `${baseURL}/${f.replace(/^\/+/, "")}`);
export const VERT = "bg-emerald-50 text-emerald-700 ring-emerald-200", AMBRE = "bg-amber-50 text-amber-700 ring-amber-200", GRIS = "bg-slate-100 text-slate-600 ring-slate-200", ROUGE = "bg-rose-50 text-rose-700 ring-rose-200", BLEU = "bg-sky-50 text-sky-700 ring-sky-200";
export const Pastille = ({ l, c }: { l: string; c: string }) => <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset ${c}`}>{l}</span>;
export const th = "px-4 py-2.5 text-left text-[12px] font-semibold text-slate-500";
export const td = "px-4 py-3 align-top text-[13px] text-slate-700";
export const Etat = ({ chargement, erreur, vide }: { chargement: boolean; erreur: any; vide: string }) => (
  <div className="grid min-h-[180px] place-items-center rounded-xl border border-slate-200 bg-white p-6 text-center text-[13px]">
    {chargement ? <Spin /> : erreur ? <p className="font-semibold text-rose-700">{erreur.message}</p> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={vide} />}
  </div>
);
export const Tableau = ({ colonnes, min, milieu, children }: { colonnes: ReactNode[]; min: number; milieu?: boolean; children: ReactNode }) => (
  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
    <table className="w-full" style={{ minWidth: min }}><thead className="border-b border-slate-200 bg-slate-50"><tr>{colonnes.map((c, i) => <th key={i} className={th}>{c}</th>)}</tr></thead><tbody className={`divide-y divide-slate-100 ${milieu ? "[&_td]:align-middle" : ""}`}>{children}</tbody></table>
  </div>
);

/** Lance une action, affiche le message du serveur et recharge les listes. */
export function useAction() {
  const qc = useQueryClient();
  return useMutation((f: () => Promise<any>) => f(), {
    onSuccess: (r) => { message.success(typeof r === "string" ? r : "Enregistré."); qc.invalidateQueries(CLE); },
    onError: (e: any) => { message.error(e.message); },
  });
}

/** Demande un texte (motif, référence) avant une action. */
export function DemanderTexte({ titre, aide, bouton, champ, danger = true, ouvert, onFermer, onValider }: { titre: string; aide: string; bouton: string; champ: string; danger?: boolean; ouvert: boolean; onFermer: () => void; onValider: (texte: string) => void }) {
  const [v, setV] = useState("");
  return (
    <Modal title={titre} open={ouvert} onCancel={onFermer} afterClose={() => setV("")} okText={bouton} cancelText="Annuler" okButtonProps={{ danger, disabled: v.trim().length < 3 }} onOk={() => { onValider(v.trim()); onFermer(); }}>
      <p className="mb-2 text-[13px] text-slate-600">{aide}</p>
      <Input.TextArea rows={danger ? 3 : 1} maxLength={danger ? 500 : 120} value={v} onChange={(e) => setV(e.target.value)} placeholder={champ} aria-label={champ} />
    </Modal>
  );
}
