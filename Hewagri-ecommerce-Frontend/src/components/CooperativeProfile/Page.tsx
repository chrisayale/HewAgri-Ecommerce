"use client";

import React from "react";
import Link from "next/link";
import { resolveImageUrl } from "@/utils";
import { CustomImage } from "../shared";

// Barre de progression de digitalisation - même formule partagée que le POS
// mobile/Admin web (voir helper.digitalisation.ts côté backend,
// controller.cooperatives.ts getonebyid()). Jamais recalculée ici.
const BarreDigitalisation = ({ score }: { score: number }) => {
  const couleur =
    score >= 70 ? "bg-green-600" : score >= 40 ? "bg-amber-500" : "bg-red-500";
  return (
    <div className="w-full">
      <div className="w-full h-3.5 rounded-full bg-black/10 overflow-hidden">
        <div
          className={`h-full ${couleur} rounded-full transition-all`}
          style={{ width: `${Math.min(Math.max(score || 0, 0), 100)}%` }}
        />
      </div>
      <p className="text-sm font-semibold mt-1">{score ?? 0}%</p>
    </div>
  );
};

export const Page = ({ data }: { data: any }) => {
  const {
    cooperative,
    sigle,
    adresse,
    description,
    logo,
    cultures_cultivees,
    membres_digitalises,
    nombre_membres_declares,
    taux_digitalisation_membres,
    digitalisation,
    composition_genre,
    statistiques_telephone,
    isformel,
    forme_juridique,
    formalisation,
    id,
  } = data || {};

  return (
    <section className="w-full mx-auto section-container p-5 md:p-10 lg:px-20 space-y-8">
      <div className="flex flex-col md:flex-row items-start gap-6">
        {logo && (
          <CustomImage
            src={resolveImageUrl(logo)}
            alt={cooperative}
            width={96}
            height={96}
            className="w-24 h-24 object-cover rounded-full border border-black/10"
          />
        )}
        <div>
          <h1 className="text-2xl font-bold">
            {cooperative} {sigle ? `(${sigle})` : ""}
          </h1>
          {adresse && <p className="text-black/60 mt-1">{adresse}</p>}
          {description && <p className="text-black/70 mt-3">{description}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="border border-black/10 rounded-lg p-5">
          <p className="font-semibold text-[15px] mb-2">
            Niveau de digitalisation
          </p>
          <BarreDigitalisation score={taux_digitalisation_membres ?? 0} />
          <p className="text-xs text-black/50 mt-3">
            60% du score = membres réellement enregistrés / membres déclarés
            ({membres_digitalises ?? 0} / {nombre_membres_declares ?? "—"}
            {digitalisation?.ratio_membres_pct != null
              ? ` = ${digitalisation.ratio_membres_pct}%`
              : ""}
            ). 20% complétude du profil ({digitalisation?.score_completude ?? 0}/20) +
            20% activité/traçabilité ({digitalisation?.score_activite ?? 0}/20).
          </p>
        </div>

        <div className="border border-black/10 rounded-lg p-5">
          <p className="font-semibold text-[15px] mb-2">
            Niveau de formalisation — {isformel ? "Formelle" : "Informelle"}
            {forme_juridique ? ` (${forme_juridique})` : ""}
          </p>
          <BarreDigitalisation score={formalisation?.score_total ?? 0} />
          <p className="text-xs text-black/50 mt-3">
            Palier : <span className="font-semibold">{formalisation?.palier || "Informel"}</span>.
            Documents additionnels : {formalisation?.nb_documents_additionnels ?? 0} · Import-export :{" "}
            {formalisation?.nb_documents_import_export ?? 0}.
          </p>
        </div>

        <div className="border border-black/10 rounded-lg p-5">
          <p className="font-semibold text-[15px] mb-2">
            Répartition des membres enregistrés
          </p>
          <div className="flex gap-6">
            <p className="text-sm">
              <span className="font-bold">Hommes :</span>{" "}
              {composition_genre?.hommes ?? 0}
              {composition_genre?.pourcentage_hommes != null
                ? ` (${composition_genre.pourcentage_hommes}%)`
                : ""}
            </p>
            <p className="text-sm">
              <span className="font-bold">Femmes :</span>{" "}
              {composition_genre?.femmes ?? 0}
              {composition_genre?.pourcentage_femmes != null
                ? ` (${composition_genre.pourcentage_femmes}%)`
                : ""}
            </p>
          </div>
          {!!composition_genre?.non_renseigne && (
            <p className="text-xs text-black/50 mt-2">
              {composition_genre.non_renseigne} membre(s) sans genre renseigné
              (exclu(s) du calcul des %).
            </p>
          )}
          {statistiques_telephone && (
            <div className="flex gap-6 mt-4 pt-4 border-t border-black/10">
              <p className="text-sm">
                <span className="font-bold">Avec téléphone :</span>{" "}
                {statistiques_telephone.avec_telephone ?? 0}
                {statistiques_telephone.pourcentage_avec_telephone != null
                  ? ` (${statistiques_telephone.pourcentage_avec_telephone}%)`
                  : ""}
              </p>
              <p className="text-sm">
                <span className="font-bold">Sans téléphone :</span>{" "}
                {statistiques_telephone.sans_telephone ?? 0}
                {statistiques_telephone.pourcentage_sans_telephone != null
                  ? ` (${statistiques_telephone.pourcentage_sans_telephone}%)`
                  : ""}
              </p>
            </div>
          )}
        </div>
      </div>

      {Array.isArray(cultures_cultivees) && cultures_cultivees.length > 0 && (
        <div>
          <p className="font-semibold text-[15px] mb-3">Cultures cultivées</p>
          <div className="flex flex-wrap gap-2">
            {cultures_cultivees.map((culture: string, idx: number) => (
              <span
                key={idx}
                className="px-3 py-1.5 rounded-full bg-secondary-green/10 text-secondary-green text-sm notranslate"
              >
                {culture}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="pt-2">
        <Link
          href="/"
          className="inline-block bg-secondary-green text-white px-5 py-2.5 rounded-lg font-semibold hover:bg-primary-green transition-all"
        >
          Voir les produits sur le marketplace
        </Link>
      </div>
    </section>
  );
};

export default Page;
