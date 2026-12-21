"use client";

import React from "react";
import { AdjustmentsHorizontalIcon } from "@heroicons/react/24/outline";
import CategoriesFilter from "./CategoriesFilter";
import CooperativesFilter from "./CooperativesFilter";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { clearFilters } from "@/lib/redux/slices/filterSlice";

/** Filtres de la boutique : catégories et coopératives (aperçu au survol). */
const Filter = () => {
  const dispatch = useAppDispatch();
  const categories = useAppSelector((state) => state.filter.categoryIds);
  const cooperatives = useAppSelector((state) => state.filter.cooperativeIds);
  const actifs = categories.length + cooperatives.length;

  return (
    <aside className="w-full overflow-visible rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/80">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-primary-green"><AdjustmentsHorizontalIcon className="h-5 w-5" /></span>
          <div>
            <p className="text-[15px] font-bold leading-tight text-slate-900">Filtrer</p>
            <p className="text-[12px] text-slate-500">{actifs ? `${actifs} filtre${actifs > 1 ? "s" : ""} actif${actifs > 1 ? "s" : ""}` : "Affinez votre recherche"}</p>
          </div>
        </div>
        {actifs > 0 && (
          <button type="button" onClick={() => dispatch(clearFilters())} className="rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold text-rose-600 transition hover:bg-rose-50">
            Effacer
          </button>
        )}
      </div>
      <div className="divide-y divide-slate-100">
        <CategoriesFilter />
        <CooperativesFilter />
      </div>
    </aside>
  );
};

export default Filter;
