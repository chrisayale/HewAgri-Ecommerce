"use client";
import { CooperativeProfile } from "@/pagesComponents";
import React, { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { fetchCooperativeById } from "@/lib/redux/slices/cooperativesSlice";
import { ArrowLeftIcon } from "@heroicons/react/24/solid";
import { EmptyData, ErrorComponent } from "@/components/shared";

const CooperativePage = () => {
  const params = useParams();
  const router = useRouter();
  const { id } = params;
  const dispatch = useAppDispatch();
  const { details, detailsLoading, detailsError } = useAppSelector(
    (state) => state.cooperatives as { [key: string]: any }
  );

  useEffect(() => {
    if (id) {
      dispatch(fetchCooperativeById(id as string));
    }
  }, [id, dispatch]);

  const cooperative = details?.[id as string];

  if (detailsLoading && !cooperative)
    return (
      <div className="section-container p-5 md:p-10 lg:px-20 animate-pulse">
        <div className="h-24 bg-black/10 rounded-lg mb-6"></div>
        <div className="h-40 bg-black/10 rounded-lg"></div>
      </div>
    );
  if (detailsError)
    return (
      <div className="section-container p-5 md:px-10 lg:px-20">
        <ErrorComponent error={detailsError} />
      </div>
    );
  if (!cooperative)
    return (
      <EmptyData
        title="Cette coopérative n'est pas disponible"
        message="Retournez à la page précédente"
      />
    );

  return (
    <>
      <div className="w-full section-container px-5 pt-5 md:px-10 lg:px-20">
        <button
          type="button"
          onClick={() => router.back()}
          className="bg-secondary-green text-black px-3 py-2 rounded-lg"
        >
          <span className="sr-only">Retourner</span>
          <ArrowLeftIcon className="w-8 h-8" />
        </button>
      </div>
      <CooperativeProfile data={cooperative} />
    </>
  );
};

export default CooperativePage;
