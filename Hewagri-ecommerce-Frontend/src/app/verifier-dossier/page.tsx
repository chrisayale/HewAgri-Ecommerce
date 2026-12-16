"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckBadgeIcon, ExclamationTriangleIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";
import { baseUrl } from "@/constants";

type Resultat = { valide: boolean; type?: string; score?: number | null; classe?: string | null; date_generation?: string };

/**
 * Page publique ouverte par le QR code d'un dossier de crédit PDF.
 * Elle confirme que le document a bien été émis par la plateforme
 * (référence + empreinte), sans montrer aucune donnée personnelle ou financière.
 */
function Verification() {
  const q = useSearchParams();
  const ref = q.get("ref") || "";
  const h = q.get("h") || "";
  const [etat, setEtat] = useState<"chargement" | "ok" | "erreur">("chargement");
  const [r, setR] = useState<Resultat | null>(null);

  useEffect(() => {
    if (!ref || !h) { setEtat("erreur"); return; }
    // fetch sans en-tête d'authentification : la vérification est publique.
    fetch(`${baseUrl}/api/credits/dossier/verifier?ref=${encodeURIComponent(ref)}&h=${encodeURIComponent(h)}`)
      .then((x) => x.json())
      .then((j) => { setR(j?.data || { valide: false }); setEtat("ok"); })
      .catch(() => setEtat("erreur"));
  }, [ref, h]);

  const date = r?.date_generation ? new Date(r.date_generation).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" }) : null;
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg flex-col justify-center px-4 py-12">
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <div className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-wide text-slate-500">
          <ShieldCheckIcon className="h-5 w-5 text-primary-green" /> Vérification d’un dossier de crédit
        </div>
        {etat === "chargement" ? (
          <p className="mt-6 text-slate-600">Vérification en cours…</p>
        ) : etat === "erreur" ? (
          <div className="mt-6 flex gap-3 rounded-xl bg-amber-50 p-4 text-amber-900">
            <ExclamationTriangleIcon className="h-6 w-6 shrink-0" />
            <p>Lien de vérification incomplet ou service momentanément indisponible. Scannez à nouveau le QR code du dossier.</p>
          </div>
        ) : r?.valide ? (
          <div className="mt-6 space-y-4">
            <div className="flex gap-3 rounded-xl bg-emerald-50 p-4 text-emerald-900">
              <CheckBadgeIcon className="h-7 w-7 shrink-0" />
              <div>
                <p className="text-lg font-bold">Dossier authentique</p>
                <p className="text-[14px]">Ce dossier a bien été émis par la plateforme HewAgri Kivugreen.</p>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-[14px]">
              <div><dt className="text-slate-500">Référence</dt><dd className="font-semibold notranslate">{ref}</dd></div>
              <div><dt className="text-slate-500">Demandeur</dt><dd className="font-semibold">{r.type === "cooperative" ? "Coopérative" : "Membre agriculteur"}</dd></div>
              <div><dt className="text-slate-500">Score à l’émission</dt><dd className="font-semibold">{r.score != null ? `${r.score} / 100` : "—"}{r.classe ? ` · classe ${r.classe}` : ""}</dd></div>
              <div><dt className="text-slate-500">Émis le</dt><dd className="font-semibold">{date || "—"}</dd></div>
            </dl>
            <p className="text-[12.5px] text-slate-500">Comparez la référence et le score avec ceux imprimés sur le document. S’ils diffèrent, le document a été modifié. Aucune donnée personnelle n’est affichée ici.</p>
          </div>
        ) : (
          <div className="mt-6 flex gap-3 rounded-xl bg-rose-50 p-4 text-rose-900">
            <ExclamationTriangleIcon className="h-7 w-7 shrink-0" />
            <div>
              <p className="text-lg font-bold">Dossier non reconnu</p>
              <p className="text-[14px]">Aucun dossier ne correspond à cette référence et à cette empreinte. Le document n’a pas été émis par la plateforme ou il a été altéré.</p>
            </div>
          </div>
        )}
        <Link href="/" className="mt-6 inline-block text-[13px] font-medium text-primary-green hover:underline">Retour à l’accueil</Link>
      </div>
    </main>
  );
}

export default function VerifierDossierPage() {
  return <Suspense fallback={null}><Verification /></Suspense>;
}
