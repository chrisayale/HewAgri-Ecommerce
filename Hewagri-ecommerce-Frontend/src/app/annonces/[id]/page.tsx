"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeftIcon, CheckBadgeIcon, MapPinIcon, PhoneIcon } from "@heroicons/react/24/outline";
import { FaWhatsapp } from "react-icons/fa6";
import CarteTerrain from "@/components/Annonces/CarteTerrainDynamique";
import { Prix } from "@/components/Annonces/CarteAnnonce";
import { CustomImage } from "@/components/shared";
import { AnnonceDetail, chargerAnnonce, chargerReferences, hectares, lieuDe, OPERATION, prixFr, References } from "@/lib/annonces";
import { resolveImageUrl } from "@/utils/resolveImageUrl";

const international = (t: string) => { const c = t.replace(/\D/g, ""); return c.startsWith("243") ? c : `243${c.replace(/^0/, "")}`; };

export default function Page() {
  const { id } = useParams() as { id: string };
  const [a, setA] = useState<AnnonceDetail | null>(null);
  const [refs, setRefs] = useState<References | null>(null);
  const [erreur, setErreur] = useState("");
  const [photo, setPhoto] = useState(0);

  useEffect(() => {
    chargerAnnonce(id).then((x) => { setA(x); document.title = `${x.titre} | HewAgri`; }).catch((e) => setErreur(e.message));
    chargerReferences().then(setRefs).catch(() => {});
  }, [id]);

  if (erreur || !a) {
    return (
      <main className="section-container flex min-h-[50vh] flex-col items-center justify-center gap-4 p-5 text-center">
        {erreur ? <><p className="text-[18px] font-semibold text-slate-900">{erreur}</p><Link href="/annonces" className="rounded-xl bg-primary-green px-4 py-2.5 text-[14px] font-semibold text-white">Voir les annonces en ligne</Link></>
          : <span className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-100 border-t-primary-green" aria-label="Chargement" />}
      </main>
    );
  }

  const d = a.details, r = refs;
  const lignes: [string, any][] = a.type === "parcelle"
    ? [["Surface", `${hectares(a.superficie_ha)} ${a.superficie_mesuree ? "(mesurée au GPS)" : "(déclarée)"}`], ["Périmètre", a.perimetre_m ? `${Math.round(a.perimetre_m).toLocaleString("fr-FR")} m` : null], ["Accès à l'eau", r?.acces_eau[d.acces_eau]], ["Accès", r?.acces_route[d.acces_route]], ["Type de sol", d.type_sol === "inconnu" ? null : r?.types_sol[d.type_sol]], ["Document de propriété", r?.titres_parcelle[d.titre_parcelle]]]
    : [["Catégorie", a.libelle_categorie], ["Marque", d.marque], ["Modèle", d.modele], ["Année", d.annee], ["État", r?.etats_materiel[d.etat]], ["Quantité", d.quantite > 1 ? d.quantite : null], ["Conducteur", a.operation === "location" ? (d.avec_operateur ? "Compris" : "Non compris") : null], ["Carburant", a.operation === "location" ? (d.carburant_inclus ? "Compris" : "Non compris") : null], ["Livraison", d.livraison_possible ? "Possible" : null]];
  const reussies = a.cultures.filter((c) => c.reussie), possibles = a.cultures.filter((c) => !c.reussie);
  const position = a.gps_latitude !== null && a.gps_longitude !== null ? ([a.gps_latitude, a.gps_longitude] as [number, number]) : null;
  const message = encodeURIComponent(`Bonjour, je suis intéressé(e) par votre annonce HewAgri « ${a.titre} » (${a.reference}).`);

  return (
    <main className="w-full bg-slate-50 pb-16">
      <div className="section-container px-5 pt-6 md:px-10 lg:px-20">
        <Link href="/annonces" className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-slate-600 hover:text-primary-green"><ArrowLeftIcon className="h-4 w-4" /> Toutes les annonces</Link>
        <div className="mt-4 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 space-y-6">
            <div>
              <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-slate-200">
                {a.images[photo] ? <CustomImage src={resolveImageUrl(a.images[photo])} alt={`${a.titre}, photo ${photo + 1}`} fill priority sizes="(max-width: 1024px) 100vw, 800px" className="object-cover" /> : null}
                <span className={`absolute left-4 top-4 rounded-lg px-3 py-1.5 text-[13px] font-bold shadow-sm ${OPERATION[a.operation].classe}`}>{OPERATION[a.operation].libelle}</span>
              </div>
              {a.images.length > 1 ? (
                <div className="mt-3 flex gap-3">
                  {a.images.map((im, i) => (
                    <button key={im} onClick={() => setPhoto(i)} aria-label={`Photo ${i + 1}`} aria-current={i === photo} className={`relative h-20 w-28 overflow-hidden rounded-xl bg-slate-200 ring-2 ${i === photo ? "ring-primary-green" : "ring-transparent hover:ring-slate-300"}`}>
                      <CustomImage src={resolveImageUrl(im)} alt="" fill sizes="112px" className="object-cover" />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div>
              <h1 className="text-[26px] font-bold leading-tight text-slate-900 md:text-[32px]">{a.titre}</h1>
              <p className="mt-2 flex items-start gap-1.5 text-[15px] text-slate-600"><MapPinIcon className="mt-0.5 h-5 w-5 shrink-0" />{lieuDe(a)}</p>
            </div>
            {a.description ? <p className="whitespace-pre-line text-[15.5px] leading-relaxed text-slate-700">{a.description}</p> : null}

            <dl className="grid gap-x-8 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:grid-cols-2">
              {lignes.filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-slate-100 py-2.5 text-[14.5px] last:border-0"><dt className="text-slate-500">{k}</dt><dd className="text-right font-semibold text-slate-900">{v}</dd></div>
              ))}
            </dl>

            {a.type === "parcelle" ? (
              <section>
                <h2 className="text-[19px] font-bold text-slate-900">Cultures</h2>
                {reussies.length ? <p className="mt-2 text-[14px] text-slate-600">Déjà cultivées avec succès sur cette parcelle :</p> : null}
                <div className="mt-2 flex flex-wrap gap-2">{reussies.map((c) => <span key={c.id} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 px-3 py-1.5 text-[14px] font-semibold text-emerald-900"><CheckBadgeIcon className="h-4 w-4" />{c.libelle}</span>)}</div>
                {possibles.length || a.culture_autre ? <p className="mt-3 text-[14px] text-slate-600">{reussies.length ? "Aussi possibles :" : "Cultures possibles :"}</p> : null}
                <div className="mt-2 flex flex-wrap gap-2">{[...possibles.map((c) => c.libelle), a.culture_autre].filter(Boolean).map((l) => <span key={l} className="rounded-lg bg-white px-3 py-1.5 text-[14px] font-medium text-slate-700 ring-1 ring-slate-200">{l}</span>)}</div>
              </section>
            ) : null}

            {a.gps_polygone.length || position ? (
              <section>
                <h2 className="mb-3 text-[19px] font-bold text-slate-900">Localisation</h2>
                <CarteTerrain points={a.gps_polygone} position={a.gps_polygone.length ? null : position} />
                {position ? <a className="mt-2 inline-block text-[14px] font-semibold text-primary-green hover:underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${position[0]},${position[1]}`}>Ouvrir l&apos;itinéraire dans Google Maps</a> : null}
              </section>
            ) : null}
          </div>

          <aside className="space-y-5 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 lg:sticky lg:top-28">
            <div><Prix a={a} grand />{a.negociable ? <p className="text-[13.5px] font-medium text-emerald-700">Prix à discuter</p> : null}</div>
            {a.tarifs_location.length > 1 ? (
              <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
                {a.tarifs_location.map((t) => <li key={t.libelle} className="flex justify-between px-4 py-2.5 text-[14.5px]"><span className="text-slate-600">{t.libelle}</span><span className="notranslate font-semibold tabular-nums text-slate-900">{prixFr(t.prix, a.devise)}</span></li>)}
              </ul>
            ) : null}
            <div className="space-y-2.5">
              <a href={`tel:+${international(a.phone_contact)}`} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary-green px-4 py-3 text-[15px] font-semibold text-white hover:opacity-90"><PhoneIcon className="h-5 w-5" /><span className="notranslate">{a.phone_contact}</span></a>
              {a.whatsapp ? <a href={`https://wa.me/${international(a.phone_contact)}?text=${message}`} target="_blank" rel="noreferrer" className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-[15px] font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-300 hover:bg-emerald-50"><FaWhatsapp className="h-5 w-5" />Écrire sur WhatsApp</a> : null}
            </div>
            <p className="border-t border-slate-100 pt-4 text-[13.5px] text-slate-600">Publié par <span className="font-semibold text-slate-900">{a.annonceur?.nom}</span><br /><span className="notranslate text-slate-400">{a.reference}</span></p>
            <p className="rounded-xl bg-amber-50 p-3 text-[13px] leading-relaxed text-amber-900">Visitez et vérifiez les documents avant tout versement. HewAgri publie l&apos;annonce mais n&apos;intervient pas dans la vente ou la location.</p>
          </aside>
        </div>
      </div>
    </main>
  );
}
