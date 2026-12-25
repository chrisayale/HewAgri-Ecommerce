import Link from "next/link";
import { BeakerIcon } from "@heroicons/react/24/outline";
import { PiPlant } from "react-icons/pi";
import { CustomImage } from "@/components/shared";
import { prixFr } from "@/lib/annonces";
import { Famille, Produit, ProduitCarte } from "@/lib/semences";
import { resolveImageUrl } from "@/utils/resolveImageUrl";

/** Photo du produit ; à défaut, un repère de la famille (le catalogue national n'a pas de photo pour toutes les variétés). */
export function PhotoProduit({ p, image, sizes, priority }: { p: { famille: Famille; nom: string }; image?: string; sizes: string; priority?: boolean }) {
  if (image) return <CustomImage src={resolveImageUrl(image)} alt={p.nom} fill priority={priority} sizes={sizes} className="object-cover" />;
  const Icone = p.famille === "phyto" ? BeakerIcon : PiPlant;
  return <span className={`flex h-full items-center justify-center ${p.famille === "phyto" ? "bg-sky-50 text-sky-300" : "bg-emerald-50 text-emerald-300"}`}><Icone className="h-1/3 w-1/3" aria-label="Sans photo" /></span>;
}

export const nomComplet = (p: Produit) => (p.famille === "semence" && p.categorie ? `${p.categorie} ${p.nom}` : p.nom);

export default function CarteProduit({ p }: { p: ProduitCarte }) {
  return (
    <Link href={`/semences/${p.slug}`} className="group flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 transition hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-green">
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100"><PhotoProduit p={p} image={p.images[0]} sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" /></div>
      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <p className="text-[12.5px] font-medium text-slate-500">{p.categorie}</p>
        <p className="notranslate mt-0.5 text-[15.5px] font-bold leading-snug text-slate-900 group-hover:text-primary-green">{p.nom}</p>
        {p.resume ? <p className="mt-1.5 line-clamp-3 text-[13px] leading-relaxed text-slate-600">{p.resume}</p> : null}
        <div className="mt-auto pt-3">
          {p.a_partir_de ? (
            <>
              <p className="notranslate text-[16px] font-bold tabular-nums text-slate-900">{prixFr(p.a_partir_de.prix, p.a_partir_de.devise)}</p>
              <p className="text-[12.5px] text-slate-500">pour {p.a_partir_de.conditionnement}{p.vendeurs > 1 ? `, ${p.vendeurs} vendeurs` : ""}</p>
            </>
          ) : <p className="text-[13px] font-medium text-slate-400">Pas encore en stock</p>}
        </div>
      </div>
    </Link>
  );
}
