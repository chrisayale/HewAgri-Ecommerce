import { MinusIcon, PlusIcon } from "@heroicons/react/24/outline";

export default function Quantite({ qte, max, onChange }: { qte: number; max: number; onChange: (n: number) => void }) {
  const b = "grid h-10 w-10 place-items-center text-slate-600 hover:bg-slate-100 disabled:opacity-30";
  return (
    <div className="inline-flex items-center overflow-hidden rounded-xl ring-1 ring-inset ring-slate-300">
      <button type="button" className={b} aria-label="Diminuer la quantité" disabled={qte <= 1} onClick={() => onChange(qte - 1)}><MinusIcon className="h-4 w-4" /></button>
      <span className="w-9 text-center text-[15px] font-semibold tabular-nums" aria-live="polite">{qte}</span>
      <button type="button" className={b} aria-label="Augmenter la quantité" disabled={qte >= max} onClick={() => onChange(qte + 1)}><PlusIcon className="h-4 w-4" /></button>
    </div>
  );
}
