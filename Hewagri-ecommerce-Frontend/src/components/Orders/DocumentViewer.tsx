"use client";

import { chargerDocument, DocumentCommande as Doc } from "@/lib/commandes";
import { ArrowDownTrayIcon, ArrowLeftIcon, DocumentTextIcon, PrinterIcon, TruckIcon } from "@heroicons/react/24/solid";
import Link from "next/link";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useReactToPrint } from "react-to-print";
import DocumentCommande, { TypeDocument } from "./DocumentCommande";

const LARGEUR_A4 = 794;

/** Affichage, impression et téléchargement PDF d'une facture ou d'un bon de livraison. */
const DocumentViewer = ({ transaction, type }: { transaction: string; type: TypeDocument }) => {
  const [doc, setDoc] = useState<Doc | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pdfEnCours, setPdfEnCours] = useState(false);
  const [echelle, setEchelle] = useState(1);
  const [hauteur, setHauteur] = useState(1123);
  const [capture, setCapture] = useState(false);
  const zoneRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chargerDocument(transaction)
      .then(setDoc)
      .catch((e) => setErreur(e?.response?.status === 404 ? "Commande introuvable." : "Impossible de charger le document."));
  }, [transaction]);

  // Le document garde sa taille A4 ; il est simplement réduit à l'écran sur mobile.
  useLayoutEffect(() => {
    const ajuster = () => {
      setEchelle(Math.min(1, ((zoneRef.current?.clientWidth ?? LARGEUR_A4) - 8) / LARGEUR_A4));
      setHauteur(docRef.current?.offsetHeight ?? 1123);
    };
    ajuster();
    window.addEventListener("resize", ajuster);
    return () => window.removeEventListener("resize", ajuster);
  }, [doc]);

  const nomFichier = doc ? `${type === "facture" ? doc.numero_facture : doc.numero_bon}.pdf` : "document.pdf";

  const imprimer = useReactToPrint({
    content: () => docRef.current,
    documentTitle: nomFichier.replace(".pdf", ""),
    pageStyle: "@page { size: A4; margin: 0 } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }",
  });

  const telecharger = async () => {
    if (!docRef.current) return;
    setPdfEnCours(true);
    // Capture à l'échelle 1 (la réduction écran fausserait le rendu).
    setCapture(true);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
      const canvas = await html2canvas(docRef.current, { scale: 2, useCORS: true, backgroundColor: "#ffffff", windowWidth: LARGEUR_A4 });
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const largeur = 210, hauteurPage = 297;
      const hauteurImage = (canvas.height * largeur) / canvas.width;
      const image = canvas.toDataURL("image/jpeg", 0.95);
      let reste = hauteurImage, position = 0;
      pdf.addImage(image, "JPEG", 0, position, largeur, hauteurImage);
      reste -= hauteurPage;
      while (reste > 0.5) {
        position -= hauteurPage;
        pdf.addPage();
        pdf.addImage(image, "JPEG", 0, position, largeur, hauteurImage);
        reste -= hauteurPage;
      }
      pdf.setProperties({ title: nomFichier.replace(".pdf", ""), creator: "HewAgri" });
      pdf.save(nomFichier);
    } catch {
      setErreur("La génération du PDF a échoué. Utilisez « Imprimer » puis « Enregistrer en PDF ».");
    } finally {
      setCapture(false);
      setPdfEnCours(false);
    }
  };

  const url = typeof window !== "undefined" ? `${window.location.origin}/orders/${transaction}` : `/orders/${transaction}`;
  const autre: TypeDocument = type === "facture" ? "bon-livraison" : "facture";

  return (
    <section className="w-full bg-gray-100/70 min-h-screen">
      <div className="section-container space-y-5 p-4 md:px-10 lg:px-20 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={`/orders/${transaction}`} className="inline-flex items-center gap-1.5 text-[13px] text-black/60 hover:text-primary-green">
            <ArrowLeftIcon className="h-4 w-4" /> Retour à la commande
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/orders/${transaction}/${autre}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-black/10 bg-white px-3 py-2 text-[13px] font-medium hover:bg-gray-50"
            >
              {autre === "facture" ? <DocumentTextIcon className="h-4 w-4" /> : <TruckIcon className="h-4 w-4" />}
              {autre === "facture" ? "Voir la facture" : "Voir le bon de livraison"}
            </Link>
            <button onClick={() => imprimer()} disabled={!doc} className="inline-flex items-center gap-1.5 rounded-lg border border-black/10 bg-white px-3 py-2 text-[13px] font-medium hover:bg-gray-50 disabled:opacity-40">
              <PrinterIcon className="h-4 w-4" /> Imprimer
            </button>
            <button onClick={telecharger} disabled={!doc || pdfEnCours} className="inline-flex items-center gap-1.5 rounded-lg bg-primary-green px-4 py-2 text-[13px] font-semibold text-white hover:bg-secondary-green disabled:opacity-50">
              {pdfEnCours ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <ArrowDownTrayIcon className="h-4 w-4" />}
              Télécharger PDF
            </button>
          </div>
        </div>

        {erreur && <p className="rounded-lg bg-red-50 p-3 text-[13px] text-red-700">{erreur}</p>}

        <div ref={zoneRef} className="w-full">
          {!doc && !erreur ? (
            <div className="mx-auto h-[600px] max-w-[794px] animate-pulse rounded-lg bg-white" />
          ) : doc ? (
            <div className="mx-auto overflow-hidden" style={{ width: LARGEUR_A4 * (capture ? 1 : echelle), height: hauteur * (capture ? 1 : echelle) }}>
              <div style={{ transform: capture ? "none" : `scale(${echelle})`, transformOrigin: "top left", width: LARGEUR_A4 }} className="shadow-xl">
                <DocumentCommande ref={docRef} doc={doc} type={type} urlVerification={url} />
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
};

export default DocumentViewer;
