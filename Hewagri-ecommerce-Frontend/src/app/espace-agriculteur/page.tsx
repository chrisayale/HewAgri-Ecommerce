"use client";

import { useAppSelector } from "@/lib/hook";
import { baseUrl } from "@/constants";
import { resolveImageUrl } from "@/utils";
import axios from "axios";
import Link from "next/link";
import React, { useEffect, useState } from "react";

interface Adhesion {
  id: number;
  est_principale: boolean;
  statut: string;
  __tbl_ecom_cooperative?: { id: number; cooperative: string; sigle?: string; logo?: string; adresse?: string };
}

const Page = () => {
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);
  const [adhesions, setAdhesions] = useState<Adhesion[]>([]);
  const [loading, setLoading] = useState(true);
  const userId = (user as any)?.id;

  useEffect(() => {
    if (!isAuthenticated || !userId) {
      setLoading(false);
      return;
    }
    axios
      .get(`${baseUrl}/api/members/mescooperatives/${userId}`)
      .then((res) => setAdhesions(res.data?.data?.rows || []))
      .catch(() => setAdhesions([]))
      .finally(() => setLoading(false));
  }, [isAuthenticated, userId]);

  if (!isAuthenticated) {
    return (
      <main className="section-container p-5 md:px-10 lg:px-20">
        <p className="text-dark">
          Veuillez vous{" "}
          <Link href="/login" className="text-primary-green font-semibold">
            connecter
          </Link>{" "}
          pour accéder à votre espace agriculteur.
        </p>
      </main>
    );
  }

  return (
    <main className="section-container p-5 md:p-10 lg:px-20 space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Mon espace agriculteur</h1>
        <p className="text-black/60 mt-1">
          {(user as any)?.nom} {(user as any)?.postnom} {(user as any)?.prenom}
          {(user as any)?.phone ? ` · ${(user as any).phone}` : ""}
          {(user as any)?.email ? ` · ${(user as any).email}` : ""}
        </p>
      </div>

      <div>
        <h2 className="font-semibold text-lg mb-3">Mes coopératives</h2>
        {loading ? (
          <p>Chargement...</p>
        ) : adhesions.length === 0 ? (
          <p className="text-black/60">Aucune coopérative trouvée.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {adhesions.map((a) => {
              const coop = a.__tbl_ecom_cooperative;
              if (!coop) return null;
              return (
                <Link
                  key={a.id}
                  href={`/espace-agriculteur/${coop.id}`}
                  className="border border-black/10 rounded-lg p-4 flex items-center gap-3 hover:border-secondary-green transition"
                >
                  {coop.logo && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={resolveImageUrl(coop.logo)} alt={coop.cooperative} className="w-12 h-12 rounded-full object-cover" />
                  )}
                  <div className="flex-1">
                    <p className="font-semibold">
                      {coop.cooperative} {coop.sigle ? `(${coop.sigle})` : ""}
                    </p>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${
                        a.est_principale ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"
                      }`}
                    >
                      {a.est_principale ? "Coopérative principale" : "Coopérative secondaire"}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
};

export default Page;
