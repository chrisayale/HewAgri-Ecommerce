import Link from "next/link";
import { MapPinIcon, PhotoIcon, Square2StackIcon, WrenchScrewdriverIcon } from "@heroicons/react/24/outline";
import { CustomImage } from "@/components/shared";
import { AnnonceCarte, hectares, lieuDe, OPERATION, prixFr } from "@/lib/annonces";
import { resolveImageUrl } from "@/utils/resolveImageUrl";

export const Prix = ({ a, grand }: { a: AnnonceCarte; grand?: boolean }) => {
  const t = a.operation === "location" ? a.tarifs_location.reduce<AnnonceCarte["tarifs_location"][number] | null>((m, x) => (!m || x.prix < m.prix ? x : m), null) : null;
  return (
    <p className={`font-bold text-slate-900 ${grand ? "text-[28px]" : "text-[17px]"}`}>
      {t && a.tarifs_location.length > 1 ? <span className="text-[13px] font-medium text-slate-500">dès </span> : null}
      <span className="notranslate tabular-nums">{prixFr(t ? t.prix : a.prix, a.devise)}</span>
      {t ? <span className="text-[13px] font-medium text-slate-500"> / {t.libelle}</span> : null}
    </p>
  );
};

/** Vignette d'une annonce dans la liste publique. */
export default function CarteAnnonce({ a }: { a: AnnonceCarte }) {
  const cultures = [...a.cultures.map((c) => c.libelle), a.culture_autre].filter(Boolean);
  return (
    <Link href={`/annonces/${a.id}`} className="group flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 transition hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-green">
      <div className="relative aspect-[4/3] bg-slate-100">
        {a.images[0] ? (
          <CustomImage src={resolveImageUrl(a.images[0])} alt={a.titre} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover transition duration-300 group-hover:scale-[1.03]" />
        ) : null}
        <span className={`absolute left-3 top-3 rounded-lg px-2.5 py-1 text-[12px] font-bold shadow-sm ${OPERATION[a.operation].classe}`}>{OPERATION[a.operation].libelle}</span>
        {a.images.length > 1 ? <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[11.5px] font-semibold text-white"><PhotoIcon className="h-3.5 w-3.5" />{a.images.length}</span> : null}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <Prix a={a} />
        <p className="mt-1 line-clamp-2 text-[15px] font-semibold text-slate-800 group-hover:text-primary-green">{a.titre}</p>
        <p className="mt-1.5 flex items-start gap-1.5 text-[13px] text-slate-500"><MapPinIcon className="mt-0.5 h-4 w-4 shrink-0" /><span className="line-clamp-1">{lieuDe(a)}</span></p>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-3 text-[13px] text-slate-600">
          {a.type === "parcelle" ? (
            <>
              <span className="inline-flex items-center gap-1.5 font-semibold"><Square2StackIcon className="h-4 w-4 text-primary-green" />{hectares(a.superficie_ha)}</span>
              {cultures.length ? <span className="line-clamp-1">{cultures.slice(0, 3).join(", ")}{cultures.length > 3 ? ` +${cultures.length - 3}` : ""}</span> : null}
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-semibold"><WrenchScrewdriverIcon className="h-4 w-4 text-primary-green" />{a.libelle_categorie}</span>
          )}
        </div>
      </div>
    </Link>
  );
}
