"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { fetchMonCompteTransporteur, fetchMesTrajets } from "@/lib/redux/slices/transporteurSlice";

const LIBELLE_ETAPE: Record<string, { label: string; color: string }> = {
  nouvelle: { label: "Nouvelle", color: "bg-amber-100 text-amber-700" },
  acceptee: { label: "En préparation", color: "bg-blue-100 text-blue-700" },
  refusee: { label: "Refusée", color: "bg-red-100 text-red-700" },
  prete_transfert: { label: "Prête pour transfert", color: "bg-green-100 text-green-700" },
  transfert_prepare: { label: "Transfert préparé", color: "bg-green-100 text-green-700" },
  en_route: { label: "En route", color: "bg-green-100 text-green-700" },
};

/**
 * Espace transporteur partenaire - suivi des transferts/trajets qui lui
 * sont assignés (voir controller.transporteurs.ts mesTrajets()).
 */
const Page = () => {
  const dispatch = useAppDispatch();
  const { isAuthenticated } = useAppSelector((state) => state.auth);
  const { moncompte, trajets, loading } = useAppSelector((state) => state.transporteur);

  useEffect(() => {
    if (!isAuthenticated) return;
    dispatch(fetchMonCompteTransporteur());
    dispatch(fetchMesTrajets());
  }, [isAuthenticated, dispatch]);

  if (!isAuthenticated) {
    return (
      <main className="section-container p-5 md:px-10 lg:px-20">
        <p className="text-dark">
          Veuillez vous{" "}
          <Link href="/login" className="text-primary-green font-semibold">
            connecter
          </Link>{" "}
          pour accéder à l&apos;espace transporteur.
        </p>
      </main>
    );
  }

  return (
    <main className="section-container p-5 md:p-10 lg:px-20 space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Espace transporteur</h1>
        <p className="text-black/60 mt-1">{moncompte?.nom || "Chargement..."}</p>
      </div>

      <div>
        <h2 className="font-semibold text-lg mb-3">Mes trajets / transferts</h2>
        {loading ? (
          <p>Chargement...</p>
        ) : trajets.length === 0 ? (
          <p className="text-black/60">Aucun trajet assigné pour le moment.</p>
        ) : (
          <div className="space-y-3">
            {trajets.map((t: any) => {
              const etapeInfo = LIBELLE_ETAPE[t.etape] || LIBELLE_ETAPE.nouvelle;
              return (
                <div key={t.id} className="border border-black/10 rounded-lg p-4 flex items-center justify-between">
                  <div>
                    <p className="font-semibold notranslate">Transaction : {t.transaction}</p>
                    <p className="text-[13px] text-black/60">
                      Chauffeur : {t.chauffeur_nom || "—"} · Plaque : {t.vehicule_plaque || "—"}
                    </p>
                    {t.date_depart && (
                      <p className="text-[13px] text-black/60">
                        Départ : {new Date(t.date_depart).toLocaleString("fr-FR")}
                      </p>
                    )}
                  </div>
                  <span className={`text-[11px] px-2 py-0.5 rounded-full ${etapeInfo.color}`}>{etapeInfo.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
};

export default Page;
