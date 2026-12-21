"use client";

import { useRouter } from "next/navigation";
import React from "react";
import {
  ArrowLeftIcon,
  BuildingLibraryIcon,
  ShoppingBagIcon,
  TruckIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import { CustomImage, SocialIcons } from "../shared";
import { images } from "@/data";
import LoginForm from "./LoginForm";

const AVANTAGES = [
  { Icone: ShoppingBagIcon, texte: "Suivez vos commandes et vos livraisons" },
  { Icone: UserGroupIcon, texte: "Espace agriculteur : connexion par carte et code PIN" },
  { Icone: TruckIcon, texte: "Espace transporteur : vos trajets et vos transports" },
  { Icone: BuildingLibraryIcon, texte: "Banques partenaires : dossiers de crédit agricole" },
];

const Page = () => {
  const router = useRouter();

  return (
    <section className="relative min-h-screen w-full bg-slate-50">
      <div className="section-container px-5 pt-5 md:px-10 lg:px-20">
        <button
          onClick={() => router.back()}
          className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-[14px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200 transition hover:bg-white hover:text-primary-green"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Retour
        </button>
      </div>

      <div className="section-container px-5 py-6 md:px-10 md:py-8 lg:px-20">
        <div className="grid w-full grid-cols-1 overflow-hidden rounded-3xl bg-white shadow-xl shadow-slate-200/60 ring-1 ring-slate-200 lg:grid-cols-2">
          {/* Présentation (grand écran) */}
          <div className="relative hidden overflow-hidden bg-primary-green p-12 text-white lg:flex lg:flex-col lg:justify-between">
            <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/5" />
            <div className="pointer-events-none absolute -bottom-28 -left-16 h-72 w-72 rounded-full bg-white/5" />

            <div className="relative">
              <div className="h-[90px] w-[180px]">
                <CustomImage
                  src={images.logos.logo4}
                  alt="HewAgri"
                  className="h-full w-full object-contain object-left"
                  width={1000}
                  height={1000}
                />
              </div>
              <h1 className="mt-10 text-[34px] font-bold leading-tight">Bienvenue sur HewAgri</h1>
              <p className="mt-3 max-w-md text-[15.5px] leading-relaxed text-emerald-50">
                Un seul compte pour acheter les récoltes des coopératives, suivre vos commandes et accéder à votre espace.
              </p>

              <ul className="mt-8 space-y-4">
                {AVANTAGES.map(({ Icone, texte }) => (
                  <li key={texte} className="flex items-center gap-3 text-[15px]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-inset ring-white/20">
                      <Icone className="h-5 w-5" />
                    </span>
                    {texte}
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative mt-10 flex items-end justify-between gap-6 border-t border-white/15 pt-6">
              <div className="flex gap-8">
                <div>
                  <p className="notranslate text-[24px] font-bold leading-none">43 000+</p>
                  <p className="mt-1 text-[12.5px] text-emerald-100">ménages agricoles</p>
                </div>
                <div>
                  <p className="notranslate text-[24px] font-bold leading-none">56</p>
                  <p className="mt-1 text-[12.5px] text-emerald-100">coopératives</p>
                </div>
              </div>
              <SocialIcons color="white" />
            </div>
          </div>

          {/* Formulaire */}
          <div className="flex items-center justify-center px-6 py-10 sm:px-12 md:py-14">
            <LoginForm />
          </div>
        </div>
      </div>
    </section>
  );
};

export default Page;
