"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { ArrowDownTrayIcon, DocumentIcon, EyeIcon, PhotoIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { baseUrl } from "@/constants";
import { Bloc } from "./AnalyseDossier";
import { dateFr } from "./ui";

// Pièces jointes du dossier, servies par GET /credits/banque/credit/:id/piece/:code
// (contrôle d'accès banque côté serveur ; l'en-tête d'authentification est
// déjà posé sur axios.defaults). Le fichier est lu en blob, jamais par URL publique.

type Piece = { code: string; libelle: string; categorie: string; format: "image" | "pdf" | "autre"; date_ajout: string | null };

const lienPiece = (idCredit: number, code: string, telecharger = false) =>
  `${baseUrl}/api/credits/banque/credit/${idCredit}/piece/${code}${telecharger ? "?telecharger=1" : ""}`;

const EXTENSIONS: Record<string, string> = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

async function lireBlob(idCredit: number, piece: Piece, telecharger = false) {
  const r = await axios.get(lienPiece(idCredit, piece.code, telecharger), { responseType: "blob" });
  const blob = r.data as Blob;
  // Nom lisible construit ici : l'en-tête Content-Disposition n'est pas exposé au navigateur (CORS).
  const base = `CRD-${String(idCredit).padStart(5, "0")}-${piece.code}-${piece.libelle}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9-]+/g, "_").replace(/_+$/, "");
  return { blob, nom: `${base}.${EXTENSIONS[blob.type] || (piece.format === "pdf" ? "pdf" : "bin")}` };
}

export function PiecesJointes({ idCredit, pieces }: { idCredit: number; pieces: Piece[] }) {
  const [apercu, setApercu] = useState<{ piece: Piece; url: string } | null>(null);
  const [chargement, setChargement] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => () => { if (apercu) URL.revokeObjectURL(apercu.url); }, [apercu]);

  const ouvrir = async (p: Piece) => {
    setErreur(null); setChargement(p.code);
    try {
      const { blob } = await lireBlob(idCredit, p);
      setApercu({ piece: p, url: URL.createObjectURL(blob) });
    } catch { setErreur(`Impossible d’ouvrir la pièce ${p.code}.`); }
    finally { setChargement(null); }
  };

  const telecharger = async (p: Piece) => {
    setErreur(null); setChargement(`${p.code}-dl`);
    try {
      const { blob, nom } = await lireBlob(idCredit, p, true);
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement("a"), { href: url, download: nom });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch { setErreur(`Impossible de télécharger la pièce ${p.code}.`); }
    finally { setChargement(null); }
  };

  return (
    <Bloc id="pieces" titre={`Pièces jointes (${pieces?.length || 0})`} sousTitre="Documents déposés sur la plateforme. Aperçu dans la page ou téléchargement.">
      {pieces?.length ? (
        <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-inset ring-slate-200">
          {pieces.map((p) => {
            const Icone = p.format === "image" ? PhotoIcon : DocumentIcon;
            return (
              <li key={p.code} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700"><Icone className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-slate-800"><span className="mr-1.5 text-slate-400">{p.code}</span>{p.libelle}</p>
                  <p className="text-[11.5px] text-slate-500">{p.format === "pdf" ? "PDF" : p.format === "image" ? "Image" : "Fichier"}{p.date_ajout ? ` · ajouté le ${dateFr(p.date_ajout)}` : ""}</p>
                </div>
                <div className="flex gap-1.5">
                  {p.format !== "autre" ? (
                    <button onClick={() => ouvrir(p)} disabled={!!chargement} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 disabled:opacity-50">
                      <EyeIcon className="h-4 w-4" />{chargement === p.code ? "Ouverture…" : "Aperçu"}
                    </button>
                  ) : null}
                  <button onClick={() => telecharger(p)} disabled={!!chargement} className="inline-flex items-center gap-1.5 rounded-lg bg-primary-green px-2.5 py-1.5 text-[12.5px] font-medium text-white hover:opacity-90 disabled:opacity-50">
                    <ArrowDownTrayIcon className="h-4 w-4" />{chargement === `${p.code}-dl` ? "…" : "Télécharger"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : <p className="text-[12.5px] text-slate-500">Aucune pièce jointe déposée pour ce dossier.</p>}
      {erreur ? <p className="mt-2 text-[12.5px] text-rose-700">{erreur}</p> : null}

      {apercu ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={`Aperçu : ${apercu.piece.libelle}`}>
          <button aria-label="Fermer l’aperçu" className="absolute inset-0 bg-slate-900/70" onClick={() => setApercu(null)} />
          <div className="relative flex h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
              <p className="min-w-0 flex-1 truncate text-[14px] font-semibold text-slate-900"><span className="mr-1.5 text-slate-400">{apercu.piece.code}</span>{apercu.piece.libelle}</p>
              <button onClick={() => telecharger(apercu.piece)} className="inline-flex items-center gap-1.5 rounded-lg bg-primary-green px-3 py-1.5 text-[12.5px] font-medium text-white"><ArrowDownTrayIcon className="h-4 w-4" />Télécharger</button>
              <button onClick={() => setApercu(null)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Fermer"><XMarkIcon className="h-5 w-5" /></button>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-slate-100">
              {apercu.piece.format === "image"
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={apercu.url} alt={apercu.piece.libelle} className="max-h-full max-w-full object-contain" />
                : <iframe src={apercu.url} title={apercu.piece.libelle} className="h-full w-full" />}
            </div>
          </div>
        </div>
      ) : null}
    </Bloc>
  );
}
