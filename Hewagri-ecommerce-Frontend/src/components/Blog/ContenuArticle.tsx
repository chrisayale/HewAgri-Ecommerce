import React from "react";

/**
 * Affiche le texte d'un article du blog, saisi dans l'admin avec une mise en
 * forme simple : « ## intertitre », « ### sous-titre », « - liste »,
 * « 1. liste numérotée », « > citation », **gras**, *italique* et
 * [lien](https://…). Construit des éléments React (jamais de HTML brut) :
 * le texte d'un article ne peut pas injecter de code dans la page.
 */

const lienSur = (url: string) => /^(https?:\/\/|\/)/i.test(url.trim());

/** Gras, italique et liens à l'intérieur d'une ligne. */
const enLigne = (texte: string, cle: string): React.ReactNode[] => {
  const morceaux: React.ReactNode[] = [];
  const motif = /\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let dernier = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = motif.exec(texte))) {
    if (m.index > dernier) morceaux.push(texte.slice(dernier, m.index));
    const k = `${cle}-${n++}`;
    if (m[1] !== undefined) morceaux.push(<strong key={k} className="font-semibold text-slate-900">{m[1]}</strong>);
    else if (m[2] !== undefined) morceaux.push(<em key={k}>{m[2]}</em>);
    else if (lienSur(m[4])) {
      const externe = /^https?:/i.test(m[4]);
      morceaux.push(
        <a key={k} href={m[4]} className="font-medium text-primary-green underline underline-offset-2 hover:opacity-80" {...(externe ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
          {m[3]}
        </a>
      );
    } else morceaux.push(m[3]);
    dernier = m.index + m[0].length;
  }
  if (dernier < texte.length) morceaux.push(texte.slice(dernier));
  return morceaux;
};

type Bloc =
  | { type: "h2" | "h3" | "p" | "citation"; texte: string }
  | { type: "liste" | "numeros"; items: string[] };

export const decouperArticle = (source: string): Bloc[] => {
  const blocs: Bloc[] = [];
  let paragraphe: string[] = [];
  const finirParagraphe = () => {
    if (paragraphe.length) blocs.push({ type: "p", texte: paragraphe.join(" ") });
    paragraphe = [];
  };
  // Dernier bloc APRÈS la clôture du paragraphe en cours : une liste qui
  // suit un paragraphe en commence une nouvelle.
  const dernier = () => blocs[blocs.length - 1];
  for (const brute of source.replace(/\r\n?/g, "\n").split("\n")) {
    const ligne = brute.trim();
    let m: RegExpMatchArray | null;
    if (!ligne) { finirParagraphe(); continue; }
    if ((m = ligne.match(/^(#{2,3})\s+(.+)$/))) {
      finirParagraphe();
      blocs.push({ type: m[1].length === 2 ? "h2" : "h3", texte: m[2] });
      continue;
    }
    if ((m = ligne.match(/^[-*]\s+(.+)$/)) || (m = ligne.match(/^\d+[.)]\s+(.+)$/))) {
      const type = /^[-*]/.test(ligne) ? "liste" : "numeros";
      finirParagraphe();
      const d = dernier();
      if (d && d.type === type) d.items.push(m[1]);
      else blocs.push({ type, items: [m[1]] });
      continue;
    }
    if ((m = ligne.match(/^>\s?(.*)$/))) {
      finirParagraphe();
      const d = dernier();
      if (d && d.type === "citation") d.texte += ` ${m[1]}`;
      else blocs.push({ type: "citation", texte: m[1] });
      continue;
    }
    paragraphe.push(ligne);
  }
  finirParagraphe();
  return blocs;
};

export default function ContenuArticle({ texte }: { texte: string }) {
  return (
    <div className="space-y-5 text-[16.5px] leading-[1.75] text-slate-700">
      {decouperArticle(texte || "").map((b, i) => {
        const k = `b${i}`;
        switch (b.type) {
          case "h2":
            return <h2 key={k} className="pt-4 text-[22px] font-bold leading-snug text-slate-900">{enLigne(b.texte, k)}</h2>;
          case "h3":
            return <h3 key={k} className="pt-2 text-[18px] font-semibold leading-snug text-slate-900">{enLigne(b.texte, k)}</h3>;
          case "citation":
            return <blockquote key={k} className="border-l-4 border-primary-green bg-emerald-50/60 px-5 py-3 italic text-slate-700">{enLigne(b.texte, k)}</blockquote>;
          case "liste":
            return <ul key={k} className="list-disc space-y-1.5 pl-6 marker:text-primary-green">{b.items.map((t, j) => <li key={j}>{enLigne(t, `${k}-${j}`)}</li>)}</ul>;
          case "numeros":
            return <ol key={k} className="list-decimal space-y-1.5 pl-6 marker:font-semibold marker:text-primary-green">{b.items.map((t, j) => <li key={j}>{enLigne(t, `${k}-${j}`)}</li>)}</ol>;
          default:
            return <p key={k}>{enLigne(b.texte, k)}</p>;
        }
      })}
    </div>
  );
}
