"use client";

import { useEffect, useRef, useState } from "react";
import { QrCodeIcon } from "@heroicons/react/24/solid";
import { CreditCardIcon } from "@heroicons/react/24/outline";
import PinInput from "../shared/PinInput";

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
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label htmlFor="carte" className="mb-1.5 block text-[14px] font-semibold text-slate-800">
          Code de la carte
        </label>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <CreditCardIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              id="carte"
              name="carte"
              type="text"
              required
              autoComplete="off"
              placeholder="Code inscrit sur la carte"
              value={carte}
              onChange={(e) => setCarte(e.target.value)}
              className="block w-full rounded-xl border border-slate-300 bg-white py-3 pl-11 pr-3 text-[15px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-primary-green focus:ring-4 focus:ring-emerald-100"
            />
          </div>
          <button
            type="button"
            onClick={() => setScanning((s) => !s)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-[14px] font-semibold text-primary-green ring-1 ring-inset ring-primary-green/40 transition hover:bg-emerald-50"
          >
            <QrCodeIcon className="h-5 w-5" />
            {scanning ? "Arrêter" : "Scanner"}
          </button>
        </div>
        <p className="mt-1.5 text-[12.5px] text-slate-500">Pas de caméra ? Saisissez le code inscrit sur la carte.</p>
      </div>

      {scanning && <div id="carte-qr-reader" className="w-full overflow-hidden rounded-xl ring-1 ring-slate-200" />}

      <PinInput id="pin-carte" label="Code PIN" value={pin} onChange={setPin} />

      <button
        type="submit"
        disabled={loading || !carte.trim() || pin.length !== 4}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary-green px-4 py-3.5 text-[15px] font-semibold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
      >
        {loading ? "Connexion…" : "Se connecter avec ma carte"}
      </button>
    </form>
  );
}
