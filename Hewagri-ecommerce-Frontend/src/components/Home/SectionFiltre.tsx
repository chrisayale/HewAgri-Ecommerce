"use client";

import React from "react";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { motion, AnimatePresence } from "framer-motion";

/** Section repliable du filtre (titre, nombre de choix actifs, contenu animé). */
export default function SectionFiltre({ titre, actifs, ouvert, onBasculer, children }: { titre: string; actifs: number; ouvert: boolean; onBasculer: () => void; children: React.ReactNode }) {
  return (
    <section className="px-3 py-3">
      <button type="button" onClick={onBasculer} aria-expanded={ouvert}
        className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-2 text-left transition hover:bg-slate-50">
        <span className="flex items-center gap-2">
          <span className="text-[12.5px] font-bold uppercase tracking-wider text-slate-500">{titre}</span>
          {actifs > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-green px-1.5 text-[11px] font-bold text-white">{actifs}</span>}
        </span>
        <ChevronDownIcon className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${ouvert ? "rotate-180" : ""}`} />
      </button>
      <AnimatePresence initial={false}>
        {ouvert && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
            <div className="pt-1">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/** Case à cocher dessinée (accessible : vraie case masquée). */
export const Case = ({ cochee }: { cochee: boolean }) => (
  <span className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border-2 transition ${cochee ? "border-primary-green bg-primary-green" : "border-slate-300 bg-white group-hover:border-primary-green/60"}`}>
    {cochee && <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 text-white" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M2.5 6.2l2.3 2.3 4.7-5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
  </span>
);
