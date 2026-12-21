"use client";

import { useEffect, useRef, useState } from "react";
import { EyeIcon, EyeSlashIcon } from "@heroicons/react/24/outline";

/**
 * Saisie d'un code chiffre par chiffre, une case par chiffre : code PIN à
 * 4 chiffres (masqué, avec bouton pour l'afficher) ou code SMS à 6 chiffres.
 * Clavier numérique sur téléphone, passage automatique à la case suivante,
 * retour arrière vers la case précédente, collage d'un code entier.
 */
export default function PinInput({
  id,
  label,
  value,
  onChange,
  longueur = 4,
  masque = true,
  autoFocus = false,
  invalide = false,
  disabled = false,
  onComplete,
  aide,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (valeur: string) => void;
  longueur?: number;
  masque?: boolean;
  autoFocus?: boolean;
  invalide?: boolean;
  disabled?: boolean;
  onComplete?: (valeur: string) => void;
  aide?: string;
}) {
  const cases = useRef<(HTMLInputElement | null)[]>([]);
  const [visible, setVisible] = useState(false);
  const chiffres = Array.from({ length: longueur }, (_, i) => value[i] || "");

  useEffect(() => {
    if (autoFocus) cases.current[0]?.focus();
  }, [autoFocus]);

  const focusCase = (i: number) => {
    const c = cases.current[Math.max(0, Math.min(longueur - 1, i))];
    c?.focus();
    c?.select();
  };

  const ecrire = (depuis: number, saisie: string) => {
    const nouveaux = saisie.replace(/\D/g, "");
    if (!nouveaux) return;
    const tab = [...chiffres];
    let i = depuis;
    for (const ch of nouveaux) {
      if (i >= longueur) break;
      tab[i] = ch;
      i++;
    }
    const valeur = tab.join("").slice(0, longueur);
    // Remet chaque case à sa valeur : si le chiffre tapé est identique à
    // l'ancien, React ne voit aucun changement et ne corrigerait pas l'affichage.
    tab.forEach((c, j) => {
      const el = cases.current[j];
      if (el && el.value !== c) el.value = c;
    });
    onChange(valeur);
    focusCase(i);
    if (valeur.length === longueur && !tab.includes("")) onComplete?.(valeur);
  };

  const effacer = (i: number) => {
    const tab = [...chiffres];
    if (tab[i]) {
      tab[i] = "";
      onChange(tab.join(""));
    } else if (i > 0) {
      tab[i - 1] = "";
      onChange(tab.join(""));
      focusCase(i - 1);
    }
  };

  const montrer = masque && !visible;

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor={`${id}-0`} className="block text-[14px] font-semibold text-slate-800">
          {label}
        </label>
        {masque && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="inline-flex items-center gap-1 text-[12.5px] font-medium text-slate-500 hover:text-primary-green"
            aria-label={visible ? "Masquer le code" : "Afficher le code"}
          >
            {visible ? <EyeSlashIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
            {visible ? "Masquer" : "Afficher"}
          </button>
        )}
      </div>
      <div className="flex gap-2 sm:gap-3" role="group" aria-label={label}>
        {chiffres.map((ch, i) => (
          <input
            key={i}
            id={`${id}-${i}`}
            ref={(el) => {
              cases.current[i] = el;
            }}
            type={montrer ? "password" : "text"}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={masque ? "off" : "one-time-code"}
            maxLength={longueur}
            size={1}
            value={ch}
            disabled={disabled}
            aria-label={`${label}, chiffre ${i + 1} sur ${longueur}`}
            aria-invalid={invalide || undefined}
            onFocus={(e) => e.target.select()}
            // Clavier physique : chaque chiffre est traité ici, même s'il est
            // identique à celui déjà présent dans la case.
            onChange={() => {}}
            // Claviers de téléphone (touche souvent « Unidentified ») : on lit la case.
            onInput={(e) => {
              const saisie = e.currentTarget.value;
              if (!saisie) return effacer(i);
              const nouveau = saisie.length > 1 && ch ? (saisie.startsWith(ch) ? saisie.slice(ch.length) : saisie.slice(0, 1)) : saisie;
              ecrire(i, nouveau);
            }}
            onKeyDown={(e) => {
              if (/^\d$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
                e.preventDefault();
                ecrire(i, e.key);
              } else if (e.key === "Backspace") {
                e.preventDefault();
                effacer(i);
              } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                focusCase(i - 1);
              } else if (e.key === "ArrowRight") {
                e.preventDefault();
                focusCase(i + 1);
              }
            }}
            onPaste={(e) => {
              e.preventDefault();
              ecrire(i, e.clipboardData.getData("text"));
            }}
            className={`h-14 min-w-0 max-w-[3.5rem] flex-1 rounded-xl border bg-white p-0 text-center text-[22px] font-bold text-slate-900 outline-none transition sm:h-[60px] ${
              invalide
                ? "border-red-400 focus:ring-4 focus:ring-red-100"
                : ch
                  ? "border-primary-green/60 focus:border-primary-green focus:ring-4 focus:ring-emerald-100"
                  : "border-slate-300 focus:border-primary-green focus:ring-4 focus:ring-emerald-100"
            } disabled:opacity-60`}
          />
        ))}
      </div>
      {aide && <p className="mt-2 text-[12.5px] text-slate-500">{aide}</p>}
    </div>
  );
}
