"use client";

import { useEffect, useRef, useState } from "react";
import { CameraIcon, PhotoIcon, VideoCameraIcon, XMarkIcon } from "@heroicons/react/24/outline";
import ConnexionTelephonePin from "@/components/Login/ConnexionTelephonePin";
import { Alerte, Bouton } from "@/components/Banque/ui";
import { Champ, champ } from "@/components/Annonces/champs";
import { reduirePhoto } from "@/lib/annonces";
import { Analyse, apercuVideo, Domaine, ESPECES, lancerAnalyse, Service } from "@/lib/hewagriai";

const DOMAINES: [Domaine, string][] = [["auto", "Je ne sais pas"], ["plante", "Plante"], ["volaille", "Volaille"]];
const source = "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-2 py-5 text-center text-[14px] font-semibold text-slate-800 transition hover:border-primary-green hover:bg-emerald-50 focus-within:border-primary-green focus-within:ring-4 focus-within:ring-emerald-100";

/** Choix de la photo ou de la vidéo, précisions, envoi. La photo choisie est gardée pendant la connexion. */
export default function Capture({ service, connecte, onLancee, onErreur }: { service: Service | null; connecte: boolean; onLancee: (a: Analyse) => void; onErreur: (e: any) => void }) {
  const [fichier, setFichier] = useState<{ blob: File; url: string; video: boolean } | null>(null);
  const [domaine, setDomaine] = useState<Domaine>("auto");
  const [espece, setEspece] = useState("");
  const [notes, setNotes] = useState("");
  const [progres, setProgres] = useState<number | null>(null);
  const [erreur, setErreur] = useState("");
  const [demandeConnexion, setDemandeConnexion] = useState(false);
  const url = useRef("");
  useEffect(() => () => { if (url.current) URL.revokeObjectURL(url.current); }, []);

  const retirer = () => { if (url.current) URL.revokeObjectURL(url.current); url.current = ""; setFichier(null); setErreur(""); };
  const choisir = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const video = f.type.startsWith("video/"), max = service?.max_video_mo ?? 40;
    if (!video && !f.type.startsWith("image/")) return setErreur("Choisissez une photo ou une vidéo.");
    if (video && f.size > max * 1024 * 1024) return setErreur(`Cette vidéo dépasse ${max} Mo. Filmez 5 à 15 secondes, ou baissez la qualité vidéo du téléphone.`);
    retirer();
    url.current = URL.createObjectURL(f);
    setFichier({ blob: f, url: url.current, video });
  };
  const envoyer = async () => {
    if (!fichier || progres !== null) return;
    if (!connecte) return setDemandeConnexion(true);
    setErreur(""); setProgres(0);
    try {
      const media = fichier.video ? fichier.blob : await reduirePhoto(fichier.blob);
      const apercu = fichier.video ? await apercuVideo(fichier.url) : null;
      onLancee(await lancerAnalyse({ media, nom: fichier.video ? fichier.blob.name || "video.mp4" : "photo.jpg", apercu, domaine, espece: espece.trim(), notes: notes.trim() }, setProgres));
    } catch (e: any) {
      if (e.code === 401) { setDemandeConnexion(true); onErreur(e); } else setErreur(e.message);
      setProgres(null);
    }
  };
  const especes = domaine === "auto" ? [...ESPECES.plante, ...ESPECES.volaille] : ESPECES[domaine];

  return (
    <div className="space-y-6">
      {fichier ? (
        <div className="relative overflow-hidden rounded-xl bg-slate-900">
          {fichier.video ? <video src={fichier.url} controls playsInline className="max-h-[380px] w-full object-contain" />
            // eslint-disable-next-line @next/next/no-img-element
            : <img src={fichier.url} alt="Photo à analyser" className="max-h-[380px] w-full object-contain" />}
          {progres === null ? <button type="button" onClick={retirer} className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-[13px] font-semibold text-slate-800 shadow"><XMarkIcon className="h-4 w-4" />Changer</button> : null}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <label className={source}><CameraIcon className="h-8 w-8 text-primary-green" />Prendre une photo<input type="file" accept="image/*" capture="environment" className="sr-only" onChange={choisir} /></label>
          <label className={source}><VideoCameraIcon className="h-8 w-8 text-primary-green" />Filmer<input type="file" accept="video/*" capture="environment" className="sr-only" onChange={choisir} /></label>
          <label className={source}><PhotoIcon className="h-8 w-8 text-primary-green" />Choisir un fichier<input type="file" accept="image/*,video/*" className="sr-only" onChange={choisir} /></label>
        </div>
      )}

      <fieldset>
        <legend className="mb-1.5 text-[14px] font-semibold text-slate-800">Que montrez-vous ?</legend>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
          {DOMAINES.map(([k, l]) => (
            <label key={k} className={`cursor-pointer rounded-lg px-1 py-2.5 text-center text-[14px] font-semibold transition focus-within:ring-2 focus-within:ring-primary-green ${domaine === k ? "bg-white text-primary-green shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>
              <input type="radio" name="domaine" className="sr-only" checked={domaine === k} onChange={() => { setDomaine(k); setEspece(""); }} />{l}
            </label>
          ))}
        </div>
      </fieldset>
      <Champ label="Espèce (facultatif)">
        <input className={champ} list="especes-ia" maxLength={120} value={espece} onChange={(e) => setEspece(e.target.value)} placeholder={domaine === "volaille" ? "Ex. poule pondeuse" : "Ex. tomate"} />
        <datalist id="especes-ia">{especes.map((x) => <option key={x} value={x} />)}</datalist>
      </Champ>
      <Champ label="Ce que vous avez remarqué (facultatif)">
        <textarea className={`${champ} min-h-20`} maxLength={600} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex. taches apparues il y a trois jours, après la pluie" />
      </Champ>

      {erreur ? <div role="alert"><Alerte ton="rouge">{erreur}</Alerte></div> : null}
      {service && !service.disponible ? <Alerte titre="Bientôt disponible">L&apos;analyse n&apos;est pas encore ouverte. Vous pouvez déjà consulter le guide et l&apos;annuaire.</Alerte> : null}
      {demandeConnexion && !connecte ? (
        <div className="rounded-xl border border-slate-200 p-5">
          <h3 className="text-[16px] font-bold text-slate-900">Connectez-vous pour lancer l&apos;analyse</h3>
          <p className="mb-5 mt-1 text-[14px] text-slate-600">Votre photo reste ici. Le résultat sera gardé dans votre compte.</p>
          <ConnexionTelephonePin />
        </div>
      ) : (
        <div>
          <Bouton variante="primaire" className="w-full py-3.5 text-[15px]" disabled={!fichier || progres !== null || !service?.disponible} onClick={envoyer}>
            {progres === null ? "Analyser" : progres < 100 ? `Envoi… ${progres} %` : "Envoi terminé…"}
          </Bouton>
          <p className="mt-2 text-[13px] text-slate-500">Votre image est analysée par un service d&apos;intelligence artificielle de Google. Évitez d&apos;y montrer des personnes.</p>
        </div>
      )}
    </div>
  );
}
