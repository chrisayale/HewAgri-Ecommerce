"use client";

import { useEffect, useId, useState } from "react";
import { MagnifyingGlassIcon, MapPinIcon } from "@heroicons/react/24/outline";
import { chercherLieux, Lieu, maPosition } from "@/lib/meteo";

/** Recherche d'une ville, d'un territoire ou d'un village, au clavier comme au doigt. */
export default function Recherche({ onChoix }: { onChoix: (id: string) => void }) {
  const [saisie, setSaisie] = useState("");
  const [lieux, setLieux] = useState<Lieu[] | null>(null);
  const [actif, setActif] = useState(-1);
  const [message, setMessage] = useState("");
  const [position, setPosition] = useState(false);
  const base = useId();
  const q = saisie.trim();

  useEffect(() => {
    setLieux(null); setActif(-1); setMessage("");
    if (q.length < 2) return;
    const arret = new AbortController();
    const t = setTimeout(() => chercherLieux(q, arret.signal).then(setLieux).catch((e) => { if (e.name !== "AbortError") setMessage(e.message); }), 300);
    return () => { clearTimeout(t); arret.abort(); };
  }, [q]);

  const choisir = (l: Lieu) => { setSaisie(""); onChoix(l.id); };
  const localiser = () => { setPosition(true); setMessage(""); maPosition().then(onChoix).catch((e) => setMessage(e.message)).finally(() => setPosition(false)); };
  const touche = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return setSaisie("");
    if (!lieux?.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setActif((a) => (a + (e.key === "ArrowDown" ? 1 : a < 0 ? 0 : -1) + lieux.length) % lieux.length); }
  };
  return (
    <div className="max-w-2xl">
      <form className="flex flex-col gap-2 sm:flex-row" role="search" onSubmit={(e) => { e.preventDefault(); if (lieux?.length) choisir(lieux[Math.max(0, actif)]); }}>
        <div className="relative flex-1">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
          <input type="search" autoComplete="off" value={saisie} onChange={(e) => setSaisie(e.target.value)} onKeyDown={touche} placeholder="Ville, territoire ou village" aria-label="Chercher un lieu"
            role="combobox" aria-expanded={Boolean(lieux)} aria-controls={`${base}-l`} aria-autocomplete="list" aria-activedescendant={actif >= 0 ? `${base}-${actif}` : undefined}
            className="w-full rounded-xl border-0 bg-white py-3 pl-11 pr-3 text-[16px] text-slate-900 outline-none placeholder:text-slate-500 focus:ring-4 focus:ring-emerald-300" />
          {lieux ? (
            <ul id={`${base}-l`} role="listbox" aria-label="Lieux trouvés" className="absolute inset-x-0 top-full z-20 mt-2 max-h-80 overflow-y-auto rounded-xl bg-white py-1.5 shadow-lg ring-1 ring-slate-200">
              {lieux.map((l, i) => (
                <li key={l.id} id={`${base}-${i}`} role="option" aria-selected={i === actif} onMouseDown={(e) => e.preventDefault()} onClick={() => choisir(l)} onMouseEnter={() => setActif(i)} className={`cursor-pointer px-4 py-2.5 ${i === actif ? "bg-emerald-50" : ""}`}>
                  <span className="notranslate block text-[15.5px] font-semibold text-slate-900">{l.nom}</span><span className="notranslate block text-[14px] text-slate-600">{l.detail}</span>
                </li>
              ))}
              {!lieux.length ? <li role="option" aria-selected={false} aria-disabled className="px-4 py-2.5 text-[15px] text-slate-600">Aucun lieu à ce nom. Essayez le territoire ou la ville la plus proche.</li> : null}
            </ul>
          ) : null}
        </div>
        <button type="button" onClick={localiser} disabled={position} className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-[15px] font-semibold text-white ring-1 ring-inset ring-white/60 hover:bg-white/10 disabled:opacity-70"><MapPinIcon className="h-5 w-5" />{position ? "Recherche…" : "Ma position"}</button>
      </form>
      <p role="status" className="mt-2 min-h-[1.5rem] text-[14.5px] text-emerald-50">{message || "Plusieurs lieux portent le même nom ? Ajoutez le territoire : « Karambi, Masisi »."}</p>
    </div>
  );
}
