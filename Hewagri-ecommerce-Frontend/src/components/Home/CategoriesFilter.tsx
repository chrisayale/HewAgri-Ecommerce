"use client";

import React, { useEffect, useState } from "react";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { fetchCategories } from "@/lib/redux/slices/categoriesSlice";
import { setCategoryIds } from "@/lib/redux/slices/filterSlice";
import SectionFiltre, { Case } from "./SectionFiltre";

/** Pictogramme d'une catégorie, déduit de son nom. */
const picto = (nom: string) => {
  const n = nom.toLowerCase();
  if (/farine|transform/.test(n)) return "🥖";
  if (/[ée]pice|condiment/.test(n)) return "🌶️";
  if (/caf[ée]|cacao|rente/.test(n)) return "☕";
  if (/l[ée]gumineu|ol[ée]agin/.test(n)) return "🫘";
  if (/l[ée]gume|mara[iî]ch/.test(n)) return "🥬";
  if (/fruit/.test(n)) return "🍌";
  if (/tubercule|racine/.test(n)) return "🥔";
  if (/c[ée]r[ée]ale/.test(n)) return "🌾";
  if (/[ée]levage|viande|lait/.test(n)) return "🐄";
  if (/poisson|p[eê]che/.test(n)) return "🐟";
  return "🌱";
};

const CategoriesFilter = () => {
  const dispatch = useAppDispatch();
  const { categories } = useAppSelector((state) => state.categories);
  const categoryIds = useAppSelector((state) => state.filter.categoryIds);
  const [ouvert, setOuvert] = useState(true);

  useEffect(() => { dispatch(fetchCategories()); }, [dispatch]);

  const basculer = (id: number) =>
    dispatch(setCategoryIds(categoryIds.includes(id) ? categoryIds.filter((c) => c !== id) : [...categoryIds, id]));

  const rows: any[] = (categories as { data: { rows: any[] } })?.data?.rows || [];

  return (
    <SectionFiltre titre="Catégories" actifs={categoryIds.length} ouvert={ouvert} onBasculer={() => setOuvert(!ouvert)}>
      {!rows.length ? (
        <div className="space-y-2 px-2 pb-1">{[0, 1, 2, 3].map((i) => <div key={i} className="h-8 animate-pulse rounded-lg bg-slate-100" />)}</div>
      ) : (
        <ul className="space-y-0.5">
          {rows.map((item) => {
            const cochee = categoryIds.includes(item.id);
            const nom = String(item.category || "").trim();
            return (
              <li key={item.id}>
                <label className={`group flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 transition ${cochee ? "bg-emerald-50/80" : "hover:bg-slate-50"}`}>
                  <input type="checkbox" className="sr-only" checked={cochee} onChange={() => basculer(item.id)} />
                  <Case cochee={cochee} />
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-[15px] ring-1 ring-slate-100" aria-hidden>{picto(nom)}</span>
                  <span className={`min-w-0 flex-1 text-[13.5px] capitalize leading-snug ${cochee ? "font-semibold text-emerald-800" : "font-medium text-slate-700 group-hover:text-slate-900"}`}>{nom.toLowerCase()}</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </SectionFiltre>
  );
};

export default CategoriesFilter;
