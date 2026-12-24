"use client";

import dynamic from "next/dynamic";

/** Leaflet a besoin du navigateur : chargé à la demande, sans rendu serveur. */
export default dynamic(() => import("./CarteTerrain"), {
  ssr: false,
  loading: () => <div className="h-[320px] w-full animate-pulse rounded-2xl bg-slate-100" />,
});
