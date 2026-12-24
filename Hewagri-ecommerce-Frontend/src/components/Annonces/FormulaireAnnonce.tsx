"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRightIcon, CameraIcon, PlusIcon, TrashIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useAppDispatch, useAppSelector } from "@/lib/hook";
import { fetchProvinces } from "@/lib/redux/slices/provincesSlice";
import { fetchTerritoires } from "@/lib/redux/slices/territoireSlice";
import { Alerte, Bouton } from "@/components/Banque/ui";
import { enregistrerAnnonce, envoyerPhoto, MonAnnonce, Operation, Point, reduirePhoto, References, retirerPhoto, TypeAnnonce } from "@/lib/annonces";
import { resolveImageUrl } from "@/utils/resolveImageUrl";
import { Case, Champ, champ, Choix, Section } from "./champs";
import TraceTerrain from "./TraceTerrain";

type Tarif = { quantite: string; unite: string; prix: string };
const lignes = (s: any): any[] => { const x = s?.data?.rows ?? s?.data; return Array.isArray(x) ? x : []; };
const tarifInitial = (type: TypeAnnonce): Tarif => ({ quantite: "1", unite: type === "parcelle" ? "saison" : "jour", prix: "" });

/**
 * Création et modification d'une annonce. Le texte est enregistré d'abord,
 * puis les photos une à une : si l'une échoue, rien de ce qui est saisi n'est
 * perdu et un second essai reprend la même annonce.
 */
export default function FormulaireAnnonce({ refs, annonce, telephone, onEnregistree, onAnnuler }: {
  refs: References; annonce?: MonAnnonce | null; telephone: string; onEnregistree: (a: MonAnnonce, payer: boolean) => void; onAnnuler: () => void;
}) {
  const dispatch = useAppDispatch();
  const provinces = lignes(useAppSelector((s: any) => s.provinces?.provinces));
  const territoires = lignes(useAppSelector((s: any) => s.territoires?.territoires));
  useEffect(() => { dispatch(fetchProvinces()); dispatch(fetchTerritoires()); }, [dispatch]);

  const a = annonce;
  const [f, setF] = useState({
    type: (a?.type ?? "parcelle") as TypeAnnonce, operation: (a?.operation ?? "location") as Operation, titre: a?.titre ?? "", description: a?.description ?? "",
    devise: a?.devise ?? "USD", prix: a && a.operation === "vente" ? String(a.prix) : "", negociable: a?.negociable ?? false,
    id_province: a?.id_province ? String(a.id_province) : "", id_territoire: a?.id_territoire ? String(a.id_territoire) : "", adresse: a?.adresse ?? "",
    phone_contact: a?.phone_contact ?? telephone, whatsapp: a?.whatsapp ?? true, superficie_ha: a?.superficie_ha != null ? String(a.superficie_ha) : "",
    culture_autre: a?.culture_autre ?? "", categorie_materiel: a?.categorie_materiel ?? "",
  });
  const [d, setD] = useState<Record<string, any>>(a?.details ?? {});
  const [tarifs, setTarifs] = useState<Tarif[]>(a?.tarifs_location.length ? a.tarifs_location.map((t) => ({ quantite: String(t.quantite), unite: t.unite, prix: String(t.prix) })) : [tarifInitial("parcelle")]);
  const [cultures, setCultures] = useState<Record<string, boolean>>(Object.fromEntries((a?.cultures ?? []).map((c) => [c.id, c.reussie])));
  const [contour, setContour] = useState<Point[]>(a?.gps_polygone ?? []);
  const [position, setPosition] = useState<Point | null>(a && !a.gps_polygone.length && a.gps_latitude !== null && a.gps_longitude !== null ? [a.gps_latitude, a.gps_longitude] : null);
  const [enregistrees, setEnregistrees] = useState<string[]>(a?.images ?? []);
  const [nouvelles, setNouvelles] = useState<{ blob: Blob; url: string }[]>([]);
  const [id, setId] = useState(a?.id);
  const [envoi, setEnvoi] = useState("");
  const [erreur, setErreur] = useState("");
  const zoneErreur = useRef<HTMLDivElement>(null);
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const maj = (v: Partial<typeof f>) => setF((x) => ({ ...x, ...v }));
  const detail = (k: string, v: any) => setD((x) => ({ ...x, [k]: v }));
  const parcelle = f.type === "parcelle", location = f.operation === "location", fige = Boolean(a?.deja_payee);
  const total = enregistrees.length + nouvelles.length;
  const unites = refs.unites_location[f.type];
  const territoiresProvince = useMemo(() => territoires.filter((t) => String(t.idprovince) === f.id_province), [territoires, f.id_province]);
  const changerType = (type: TypeAnnonce) => { maj({ type }); setTarifs([tarifInitial(type)]); };

  const signaler = (m: string) => { setErreur(m); setEnvoi(""); setTimeout(() => zoneErreur.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50); };
  const choisirPhotos = async (fichiers: FileList | null) => {
    if (!fichiers?.length) return;
    const place = refs.max_images - total;
    const retenus = Array.from(fichiers).slice(0, place);
    if (fichiers.length > place) signaler(`${refs.max_images} photos au plus par annonce.`); else setErreur("");
    const prets = await Promise.all(retenus.map(reduirePhoto));
    setNouvelles((x) => [...x, ...prets.map((blob) => { const url = URL.createObjectURL(blob); urls.current.push(url); return { blob, url }; })]);
  };
  const retirer = async (chemin: string) => {
    try { setEnregistrees(await retirerPhoto(id!, chemin)); setErreur(""); } catch (e: any) { signaler(e.message); }
  };
  const localiser = () => {
    if (!navigator.geolocation) return signaler("Cet appareil ne donne pas sa position.");
    navigator.geolocation.getCurrentPosition((p) => setPosition([p.coords.latitude, p.coords.longitude]), () => signaler("Position introuvable : autorisez la localisation, ou indiquez seulement l'adresse."), { enableHighAccuracy: true, timeout: 20000 });
  };

  const enregistrer = async (payer: boolean) => {
    if (envoi) return;
    if (payer && !total) return signaler("Ajoutez au moins une photo : elle est obligatoire pour publier.");
    if (contour.length && contour.length < 3 && parcelle) return signaler("Le contour a moins de 3 points : complétez-le ou effacez-le.");
    setErreur(""); setEnvoi("Enregistrement…");
    try {
      let r = await enregistrerAnnonce({
        ...f, details: d, tarifs_location: location ? tarifs : [], cultures: Object.entries(cultures).map(([k, reussie]) => ({ id: k, reussie })),
        gps_polygone: parcelle ? contour : [], gps_latitude: position?.[0] ?? null, gps_longitude: position?.[1] ?? null,
      }, id);
      setId(r.id);
      let reste = nouvelles;
      for (let i = 0; i < nouvelles.length; i++) {
        setEnvoi(`Envoi de la photo ${i + 1} sur ${nouvelles.length}…`);
        const images = await envoyerPhoto(r.id, nouvelles[i].blob);
        r = { ...r, images }; setEnregistrees(images); reste = reste.slice(1); setNouvelles(reste);
      }
      onEnregistree(r, payer);
    } catch (e: any) { signaler(e.message); }
  };

  const bascule = <T extends string>(valeur: T, options: Record<string, string>, onChange: (v: T) => void) => (
    <div className="grid grid-cols-2 gap-3">
      {Object.entries(options).map(([k, l]) => (
        <button key={k} type="button" disabled={fige} aria-pressed={valeur === k} onClick={() => onChange(k as T)}
          className={`rounded-xl px-4 py-3.5 text-[15px] font-semibold transition disabled:cursor-not-allowed ${valeur === k ? "bg-primary-green text-white shadow-sm" : "bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 disabled:opacity-40"}`}>{l}</button>
      ))}
    </div>
  );

  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); enregistrer(!fige); }}>
      <Section titre="Que publiez-vous ?" aide={fige ? "Cette annonce a déjà été payée : son type ne change plus." : undefined}>
        {bascule(f.type, refs.types, changerType)}
        {bascule(f.operation, refs.operations, (operation: Operation) => maj({ operation }))}
        <Champ label="Titre de l'annonce"><input className={champ} maxLength={140} value={f.titre} onChange={(e) => maj({ titre: e.target.value })} placeholder={parcelle ? "Ex. 2 hectares près de la rivière à Kiwanja" : "Ex. Tracteur 75 CV avec conducteur"} /></Champ>
        <Champ label="Description (facultatif)"><textarea className={`${champ} min-h-28`} maxLength={3000} value={f.description} onChange={(e) => maj({ description: e.target.value })} placeholder={parcelle ? "Relief, clôture, voisinage, conditions de location…" : "État, puissance, équipements fournis, conditions…"} /></Champ>
      </Section>

      <Section titre="Photos" aide={`De 1 à ${refs.max_images} photos. La première sert de couverture.`}>
        <div className="grid grid-cols-3 gap-3">
          {[...enregistrees.map((c) => ({ cle: c, src: resolveImageUrl(c), retirer: () => retirer(c) })), ...nouvelles.map((n) => ({ cle: n.url, src: n.url, retirer: () => setNouvelles((x) => x.filter((y) => y !== n)) }))].map((p, i) => (
            <div key={p.cle} className="relative aspect-[4/3] overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
              <button type="button" onClick={p.retirer} disabled={Boolean(envoi)} aria-label={`Retirer la photo ${i + 1}`} className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"><XMarkIcon className="h-4 w-4" /></button>
            </div>
          ))}
          {total < refs.max_images ? (
            <label className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 text-center text-[13.5px] font-semibold text-slate-600 focus-within:border-primary-green hover:border-primary-green hover:text-primary-green">
              <CameraIcon className="h-7 w-7" />Ajouter
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => { choisirPhotos(e.target.files); e.target.value = ""; }} />
            </label>
          ) : null}
        </div>
      </Section>

      <Section titre={location ? "Prix de location" : "Prix de vente"} aide={location ? (parcelle ? "Un prix par saison ; ajoutez une ligne pour proposer plusieurs saisons." : "Une ligne par durée proposée : 1 heure, 2 heures, 1 jour, 1 semaine, 1 mois…") : undefined}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Champ label="Devise"><select className={champ} value={f.devise} onChange={(e) => maj({ devise: e.target.value as "USD" | "CDF" })}><option value="USD">Dollar américain (USD)</option><option value="CDF">Franc congolais (CDF)</option></select></Champ>
          {!location ? <Champ label={`Prix en ${f.devise}`}><input className={champ} inputMode="decimal" value={f.prix} onChange={(e) => maj({ prix: e.target.value })} /></Champ> : null}
        </div>
        {location ? (
          <div className="space-y-3">
            {tarifs.map((t, i) => {
              const m = (v: Partial<Tarif>) => setTarifs((x) => x.map((y, j) => (j === i ? { ...y, ...v } : y)));
              return (
                <div key={i} className="grid grid-cols-[72px_minmax(0,1fr)_40px] items-center gap-2 sm:grid-cols-[72px_minmax(0,1fr)_minmax(0,1fr)_40px]">
                  <input className={`${champ} px-3`} aria-label="Nombre" inputMode="numeric" value={t.quantite} onChange={(e) => m({ quantite: e.target.value.replace(/\D/g, "").slice(0, 2) })} />
                  <select className={`${champ} px-3`} aria-label="Durée" value={t.unite} onChange={(e) => m({ unite: e.target.value })}>{Object.entries(unites).map(([k, u]) => <option key={k} value={k}>{Number(t.quantite) > 1 ? u[1] : u[0]}</option>)}</select>
                  <input className={`${champ} order-last col-span-3 px-3 sm:order-none sm:col-span-1`} aria-label={`Prix en ${f.devise}`} inputMode="decimal" placeholder={`Prix (${f.devise})`} value={t.prix} onChange={(e) => m({ prix: e.target.value })} />
                  <button type="button" aria-label="Retirer cette durée" disabled={tarifs.length === 1} onClick={() => setTarifs((x) => x.filter((_, j) => j !== i))} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 disabled:opacity-30"><TrashIcon className="h-5 w-5" /></button>
                </div>
              );
            })}
            {tarifs.length < 12 ? <Bouton onClick={() => setTarifs((x) => [...x, parcelle ? { quantite: String(x.length + 1), unite: "saison", prix: "" } : { ...tarifInitial(f.type), unite: Object.keys(unites).find((u) => !x.some((t) => t.unite === u)) ?? "heure" }])}><PlusIcon className="h-4 w-4" />Ajouter une durée</Bouton> : null}
          </div>
        ) : null}
        <Case coche={f.negociable} onChange={(negociable) => maj({ negociable })}>Prix à discuter</Case>
      </Section>

      {parcelle ? (
        <Section titre="La parcelle" aide="Tracez le contour : la surface est calculée automatiquement et l'annonce inspire plus confiance.">
          <TraceTerrain points={contour} onChange={setContour} />
          {contour.length < 3 ? <Champ label="Surface en hectares" aide="Utilisée si vous ne tracez pas le contour."><input className={`${champ} sm:max-w-xs`} inputMode="decimal" value={f.superficie_ha} onChange={(e) => maj({ superficie_ha: e.target.value })} placeholder="Ex. 1,5" /></Champ> : null}
          <fieldset>
            <legend className="text-[14px] font-semibold text-slate-800">Cultures qui peuvent y pousser</legend>
            <p className="mb-3 text-[13px] text-slate-500">Choisissez dans la liste, puis indiquez celles qui ont déjà été cultivées ici avec succès.</p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(refs.cultures).map(([k, l]) => {
                const choisie = k in cultures;
                return <button key={k} type="button" aria-pressed={choisie} onClick={() => setCultures((x) => { const y = { ...x }; if (choisie) delete y[k]; else y[k] = false; return y; })} className={`rounded-lg px-3 py-2 text-[14px] font-medium ${choisie ? "bg-primary-green text-white" : "bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50"}`}>{l}</button>;
              })}
            </div>
          </fieldset>
          <Champ label="Autre culture, à préciser"><input className={champ} maxLength={160} value={f.culture_autre} onChange={(e) => maj({ culture_autre: e.target.value })} placeholder="Ex. moringa, vanille" /></Champ>
          {Object.keys(cultures).length ? (
            <fieldset className="rounded-xl bg-emerald-50 p-4">
              <legend className="sr-only">Cultures déjà réussies</legend>
              <p className="mb-3 text-[14px] font-semibold text-emerald-900">Déjà cultivées ici avec succès ?</p>
              <div className="grid gap-2.5 sm:grid-cols-2">{Object.entries(cultures).map(([k, ok]) => <Case key={k} coche={ok} onChange={(v) => setCultures((x) => ({ ...x, [k]: v }))}>{refs.cultures[k]}</Case>)}</div>
            </fieldset>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Champ label="Accès à l'eau"><Choix valeur={d.acces_eau ?? ""} options={refs.acces_eau} onChange={(v) => detail("acces_eau", v)} /></Champ>
            <Champ label="Accès à la parcelle"><Choix valeur={d.acces_route ?? ""} options={refs.acces_route} onChange={(v) => detail("acces_route", v)} /></Champ>
            <Champ label="Type de sol"><Choix valeur={d.type_sol ?? ""} options={refs.types_sol} onChange={(v) => detail("type_sol", v)} /></Champ>
            <Champ label="Document de propriété"><Choix valeur={d.titre_parcelle ?? ""} options={refs.titres_parcelle} onChange={(v) => detail("titre_parcelle", v)} /></Champ>
          </div>
        </Section>
      ) : (
        <Section titre="Le matériel">
          <div className="grid gap-4 sm:grid-cols-2">
            <Champ label="Catégorie"><Choix valeur={f.categorie_materiel} options={refs.categories_materiel} vide="Choisir…" onChange={(categorie_materiel) => maj({ categorie_materiel })} /></Champ>
            <Champ label="État"><Choix valeur={d.etat ?? ""} options={refs.etats_materiel} onChange={(v) => detail("etat", v)} /></Champ>
            <Champ label="Marque"><input className={champ} maxLength={80} value={d.marque ?? ""} onChange={(e) => detail("marque", e.target.value)} /></Champ>
            <Champ label="Modèle"><input className={champ} maxLength={80} value={d.modele ?? ""} onChange={(e) => detail("modele", e.target.value)} /></Champ>
            <Champ label="Année"><input className={champ} inputMode="numeric" maxLength={4} value={d.annee ?? ""} onChange={(e) => detail("annee", e.target.value.replace(/\D/g, ""))} /></Champ>
            <Champ label="Nombre disponible"><input className={champ} inputMode="numeric" maxLength={5} value={d.quantite ?? "1"} onChange={(e) => detail("quantite", e.target.value.replace(/\D/g, ""))} /></Champ>
          </div>
          <div className="space-y-3">
            {location ? <><Case coche={Boolean(d.avec_operateur)} onChange={(v) => detail("avec_operateur", v)}>Conducteur ou opérateur compris</Case><Case coche={Boolean(d.carburant_inclus)} onChange={(v) => detail("carburant_inclus", v)}>Carburant compris</Case></> : null}
            <Case coche={Boolean(d.livraison_possible)} onChange={(v) => detail("livraison_possible", v)}>Livraison possible</Case>
          </div>
        </Section>
      )}

      <Section titre="Adresse et contact">
        <div className="grid gap-4 sm:grid-cols-2">
          <Champ label="Province"><select className={champ} value={f.id_province} onChange={(e) => maj({ id_province: e.target.value, id_territoire: "" })}><option value="">Choisir…</option>{provinces.map((p) => <option key={p.id} value={p.id}>{p.province}</option>)}</select></Champ>
          <Champ label="Territoire ou ville"><select className={champ} value={f.id_territoire} disabled={!territoiresProvince.length} onChange={(e) => maj({ id_territoire: e.target.value })}><option value="">Non précisé</option>{territoiresProvince.map((t) => <option key={t.id} value={t.id}>{t.territoire}</option>)}</select></Champ>
        </div>
        <Champ label="Adresse ou lieu"><input className={champ} maxLength={200} value={f.adresse} onChange={(e) => maj({ adresse: e.target.value })} placeholder="Village, quartier, repère connu" /></Champ>
        {parcelle && contour.length >= 3 ? null : (
          <div className="flex flex-wrap items-center gap-3 text-[14px] text-slate-600">
            <Bouton onClick={localiser}>{position ? "Reprendre ma position" : "Ajouter la position GPS du lieu"}</Bouton>
            {position ? <span className="notranslate tabular-nums">{position[0].toFixed(5)}, {position[1].toFixed(5)} <button type="button" className="ml-1 font-semibold text-red-700 hover:underline" onClick={() => setPosition(null)}>retirer</button></span> : null}
          </div>
        )}
        <Champ label="Téléphone affiché sur l'annonce" aide="Tous les visiteurs du site le verront."><input className={`${champ} sm:max-w-xs`} type="tel" value={f.phone_contact} onChange={(e) => maj({ phone_contact: e.target.value })} /></Champ>
        <Case coche={f.whatsapp} onChange={(whatsapp) => maj({ whatsapp })}>Joignable sur WhatsApp à ce numéro</Case>
      </Section>

      <div ref={zoneErreur}>{erreur ? <Alerte ton="rouge">{erreur}</Alerte> : null}</div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Bouton variante="fantome" className="px-4 py-3 text-[15px]" disabled={Boolean(envoi)} onClick={onAnnuler}>Annuler</Bouton>
        {!fige ? <Bouton className="px-5 py-3 text-[15px]" disabled={Boolean(envoi)} onClick={() => enregistrer(false)}>Enregistrer sans publier</Bouton> : null}
        <Bouton type="submit" variante="primaire" className="px-5 py-3 text-[15px]" disabled={Boolean(envoi)}>{envoi || (fige ? "Enregistrer" : <>Choisir la durée et payer <ArrowRightIcon className="h-4 w-4" /></>)}</Bouton>
      </div>
    </form>
  );
}
