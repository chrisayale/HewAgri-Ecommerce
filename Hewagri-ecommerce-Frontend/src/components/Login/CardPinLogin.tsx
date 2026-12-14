"use client";

import { useEffect, useRef, useState } from "react";
import { QrCodeIcon } from "@heroicons/react/24/solid";

/**
 * Connexion agriculteur par scan de carte (QR Hasmembers.carte) + code PIN -
 * voir controller.users.ts loginparcarte(). Saisie manuelle du code carte
 * toujours disponible en secours (caméra indisponible/refusée).
 */
export default function CardPinLogin({
  onSubmit,
  loading,
}: {
  onSubmit: (values: { carte: string; pin: string }) => void;
  loading: boolean;
}) {
  const [carte, setCarte] = useState("");
  const [pin, setPin] = useState("");
  const [scanning, setScanning] = useState(false);
  const scannerRef = useRef<any>(null);

  useEffect(() => {
    if (!scanning) return;
    let actif = true;

    import("html5-qrcode").then(({ Html5Qrcode }) => {
      if (!actif) return;
      const scanner = new Html5Qrcode("carte-qr-reader");
      scannerRef.current = scanner;
      scanner
        .start(
          { facingMode: "environment" },
          { fps: 10, qrbox: 220 },
          (decodedText: string) => {
            setCarte(decodedText.trim());
            setScanning(false);
          },
          () => {}
        )
        .catch(() => setScanning(false));
    });

    return () => {
      actif = false;
      scannerRef.current
        ?.stop()
        .then(() => scannerRef.current?.clear())
        .catch(() => {});
    };
  }, [scanning]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({ carte: carte.trim(), pin });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label
          htmlFor="carte"
          className="block text-[14px] font-medium leading-6 text-dark"
        >
          Code de la carte
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="carte"
            name="carte"
            type="text"
            required
            placeholder="Saisir le code de la carte"
            value={carte}
            onChange={(e) => setCarte(e.target.value)}
            className="outline-none block w-full rounded-md border-0 py-1.5 text-dark shadow-sm ring-1 ring-inset ring-gray-300 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-primary-green text-[14px] px-4"
          />
          <button
            type="button"
            onClick={() => setScanning((s) => !s)}
            className="shrink-0 flex items-center gap-1 rounded-md bg-secondary-green px-3 py-1.5 text-white text-[13px] font-semibold hover:bg-primary-green"
          >
            <QrCodeIcon className="w-5 h-5" />
            {scanning ? "Arrêter" : "Scanner"}
          </button>
        </div>
        <p className="mt-1 text-[12px] text-black/50">
          Pas de caméra ? Saisissez le code inscrit sur la carte.
        </p>
      </div>

      {scanning && (
        <div id="carte-qr-reader" className="w-full rounded-md overflow-hidden" />
      )}

      <div>
        <label
          htmlFor="pin"
          className="block text-[14px] font-medium leading-6 text-dark"
        >
          Code PIN
        </label>
        <div className="mt-2">
          <input
            id="pin"
            name="pin"
            type="password"
            inputMode="numeric"
            required
            minLength={4}
            maxLength={4}
            placeholder="****"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            className="outline-none block w-full rounded-md border-0 py-1.5 text-dark shadow-sm ring-1 ring-inset ring-gray-300 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-primary-green text-[14px] px-4"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={!carte.trim() || pin.length !== 4}
        className="flex w-full justify-center rounded-md bg-primary-green px-3 py-1.5 text-[14px] font-semibold text-white shadow-sm hover:bg-secondary-green disabled:opacity-50"
      >
        {loading ? "Chargement ..." : "Se connecter avec ma carte"}
      </button>
    </form>
  );
}
