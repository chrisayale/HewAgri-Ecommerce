"use client";

import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { fetchCooperatives } from "@/lib/redux/slices/cooperativesSlice";
import { setCooperativeIds } from "@/lib/redux/slices/filterSlice";
import { PlusIcon } from "@heroicons/react/24/solid";
import { InformationCircleIcon } from "@heroicons/react/24/outline";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import React, { useCallback, useEffect, useState } from "react";

const CooperativesFilter = () => {
  const dispatch = useAppDispatch();
  const { cooperatives, loading, error } = useAppSelector(
    (state) => state.cooperatives
  );
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const cooperativeIds = useAppSelector((state) => state.filter.cooperativeIds);

  const [selectedCooperatives, setSelectedCooperatives] = useState<number[]>([
    ...cooperativeIds,
  ]);

  const handleCooperativeChange = (id: number) => {
    // Calculé depuis l'état courant puis appliqué hors de l'updater : un dispatch
    // Redux dans la fonction passée à setState s'exécute pendant le rendu
    // ("Cannot update a component while rendering a different component").
    const updatedCooperatives = selectedCooperatives.includes(id)
      ? selectedCooperatives.filter((cooperativeId) => cooperativeId !== id)
      : [...selectedCooperatives, id];
    setSelectedCooperatives(updatedCooperatives);
    dispatch(setCooperativeIds(updatedCooperatives));
  };

  useEffect(() => {
    dispatch(fetchCooperatives());
    if (cooperativeIds.length === 0) {
      setSelectedCooperatives([]);
    } else {
      setSelectedCooperatives([...cooperativeIds]);
    }
  }, [dispatch, cooperativeIds]);

  // if (loading)
  //   return (
  //     <div className="w-full mx-auto bg-light/50 animate-ping p-1">...</div>
  //   );

  return (
    <div aria-labelledby="all categories" className="py-5 space-y-2">
      <button
        aria-label="categories"
        type="button"
        className="w-full inline-flex items-center justify-between group"
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className="uppercase font-semibold text-[14px] group-hover:text-secondary-green transition-all duration-200 ease-linear">
          Cooperatives
        </span>
        <PlusIcon className="text-black w-5 h-5 group-hover:text-primary-green transition-all duration-200 ease-linear" />
      </button>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <ul className="pl-5 space-y-2 text-[14px]">
              {(cooperatives as { data: { rows: any[] } })?.data?.rows?.map(
                (item, index) => (
                  <li
                    key={index}
                    className="group notranslate cursor-pointer capitalize flex items-center justify-start"
                  >
                    <input
                      id={`cooperative_${item.id}`}
                      type="checkbox"
                      checked={selectedCooperatives.includes(item.id)}
                      onChange={() => handleCooperativeChange(item.id)}
                      className="w-5 h-5 bg-primary-green border-gray-300 rounded-md peer"
                    />
                    <label
                      htmlFor={`cooperative_${item.id}`}
                      className="ms-2 text-sm font-medium text-black/70 group-hover:text-secondary-green group-hover:font-semibold transition duration-300 ease-in-out peer-checked:text-secondary-green peer-checked:font-semibold"
                    >
                      {item.cooperative.trim()}
                    </label>
                    <Link
                      href={`/cooperatives/${item.id}`}
                      aria-label={`Voir le profil de ${item.cooperative}`}
                      className="ms-2 text-black/40 hover:text-secondary-green"
                    >
                      <InformationCircleIcon className="w-4 h-4" />
                    </Link>
                  </li>
                )
              )}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CooperativesFilter;
