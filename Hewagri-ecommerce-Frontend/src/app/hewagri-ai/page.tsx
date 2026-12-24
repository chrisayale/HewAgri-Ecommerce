"use client";

import { Suspense } from "react";
import EspaceHewagriAI from "@/components/HewagriAI/EspaceHewagriAI";

/**
 * HewAgri AI : maladie d'une plante ou d'une volaille à partir d'une photo ou
 * d'une vidéo, historique, annuaire d'experts (voir backend controller.hewagriai.ts).
 */
export default function Page() {
  return <Suspense fallback={<main className="min-h-[60vh] w-full bg-slate-50" />}><EspaceHewagriAI /></Suspense>;
}
