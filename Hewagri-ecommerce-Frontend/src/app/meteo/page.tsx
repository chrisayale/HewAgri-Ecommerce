"use client";

import { Suspense } from "react";
import EspaceMeteo from "@/components/Meteo/EspaceMeteo";

/** Météo agricole : prévisions et conseils par lieu ou par parcelle (voir backend controller.meteo.ts). */
export default function Page() {
  return <Suspense fallback={<main className="min-h-[60vh] w-full bg-slate-50" />}><EspaceMeteo /></Suspense>;
}
