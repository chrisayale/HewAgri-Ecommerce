import React from "react";

/** Sac stylisé avec sa bande de couleur (repère du marché) - même dessin que l'e-commerce. */
const SacBande = ({ couleur, className = "h-6 w-6", type = "sac" }: { couleur?: string | null; className?: string; type?: string }) => {
  const c = couleur || "#64748b";
  if (type !== "sac") {
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden>
        <rect x="6" y="14" width="36" height="26" rx="3" fill="#e7dcc4" stroke="#a8946b" strokeWidth="1.5" />
        <rect x="6" y="22" width="36" height="6" fill={c} />
        <path d="M6 14l6-6h24l6 6" fill="#f1e8d4" stroke="#a8946b" strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path d="M14 7c2 2 18 2 20 0l1.5 4C40 15 42 23 41 33c-.7 6-5 9-17 9S7.7 39 7 33C6 23 8 15 12.5 11z" fill="#efe6d2" stroke="#b5a37e" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M14 7c2 2 18 2 20 0" fill="none" stroke="#8c7a55" strokeWidth="2" strokeLinecap="round" />
      <path d="M7.6 21.5c10.5 2.5 22.3 2.5 32.8 0l.3 6c-10.8 2.6-22.6 2.6-33.4 0z" fill={c} />
      <path d="M12 16c0 8 1 18 3 23M36 16c0 8-1 18-3 23" stroke="#d8cbaa" strokeWidth="1" fill="none" />
    </svg>
  );
};

export default SacBande;
