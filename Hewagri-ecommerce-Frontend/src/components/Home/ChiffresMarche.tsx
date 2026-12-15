"use client";

import Link from "next/link";
import { CubeIcon, BuildingStorefrontIcon, TagIcon, MapPinIcon } from "@heroicons/react/24/outline";
import { useAppSelector } from "@/lib/hook";

// Chiffres clés du marché, calculés sur les données réelles déjà chargées
// (produits en ligne, coopératives, catégories).
export default function ChiffresMarche() {
  const produits: any[] = (useAppSelector((s) => s.products.products) as any)?.data?.rows || [];
  const coops: any[] = (useAppSelector((s) => s.cooperatives.cooperatives) as any)?.data?.rows || [];
  const categories: any[] = (useAppSelector((s) => s.categories.categories) as any)?.data?.rows || [];
  const coopsQuiVendent = new Set(produits.map((p) => p.TblEcomCooperativeId)).size;
  const lieux = new Set(coops.map((c) => c.__tbl_ecom_province?.province || c.adresse?.split(",").pop()?.trim()).filter(Boolean)).size;

  const chiffres = [
    { Icone: CubeIcon, valeur: produits.length, label: "Produits en ligne", detail: produits.length ? `${categories.length ? new Set(produits.map((p) => p.TblEcomCategoryId)).size : 0} catégorie(s) représentée(s)` : "Aucun pour le moment" },
    { Icone: BuildingStorefrontIcon, valeur: coops.length, label: "Coopératives", detail: coopsQuiVendent ? `${coopsQuiVendent} vendent en ce moment` : "Inscrites sur HewAgri" },
    { Icone: TagIcon, valeur: categories.length, label: "Catégories", detail: "Fruits, céréales, cultures de rente…" },
    { Icone: MapPinIcon, valeur: lieux, label: "Localités", detail: "Où se trouvent les coopératives" },
  ];
  if (!coops.length && !categories.length && !produits.length) return null;

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {chiffres.map(({ Icone, valeur, label, detail }) => (
        <div key={label} className="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-[12.5px] font-medium text-black/50">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary-green/10 text-primary-green"><Icone className="h-4 w-4" /></span>
            {label}
          </div>
          <p className="mt-2 text-[24px] font-bold leading-none text-dark notranslate">{valeur}</p>
          <p className="mt-1 truncate text-[12px] text-black/50">{detail}</p>
        </div>
      ))}
    </div>
  );
}

/** Aucun produit en ligne : expliquer pourquoi et quoi faire, plutôt qu'un écran vide. */
export function AucunProduitEnLigne({ filtre, onEffacer }: { filtre: boolean; onEffacer: () => void }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-black/15 bg-white px-6 py-12 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-green/10 text-primary-green"><CubeIcon className="h-7 w-7" /></span>
      {filtre ? (
        <>
          <p className="mt-4 text-[17px] font-semibold text-dark">Aucun produit ne correspond à votre recherche</p>
          <p className="mt-1 max-w-md text-[13.5px] text-black/60">Essayez un autre mot, une autre catégorie ou une autre coopérative.</p>
          <button onClick={onEffacer} className="mt-5 rounded-lg bg-primary-green px-4 py-2 text-[13px] font-semibold text-white hover:bg-secondary-green">Effacer les filtres</button>
        </>
      ) : (
        <>
          <p className="mt-4 text-[17px] font-semibold text-dark">Aucun produit en ligne pour le moment</p>
          <p className="mt-1 max-w-md text-[13.5px] text-black/60">Les coopératives publient leurs récoltes dès qu’elles mettent leur stock en ligne. Revenez bientôt, ou contactez-nous pour une commande.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/contact" className="rounded-lg px-4 py-2 text-[13px] font-semibold text-dark ring-1 ring-inset ring-black/15 hover:bg-black/5">Nous contacter</Link>
            <Link href="/cooperative" className="rounded-lg bg-primary-green px-4 py-2 text-[13px] font-semibold text-white hover:bg-secondary-green">Vous êtes une coopérative ? Publier votre stock</Link>
          </div>
        </>
      )}
    </div>
  );
}
