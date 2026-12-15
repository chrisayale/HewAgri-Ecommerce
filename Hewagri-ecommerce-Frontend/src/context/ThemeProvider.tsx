"use client";

import React from "react";
import { ThemeProvider as Provider } from "next-themes";
import { Footer, Navbar } from "@/components/layout";
import { usePathname } from "next/navigation";

const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const pathName = usePathname();
  return (
    <main className="w-full mx-auto">
      {/* <Provider defaultTheme="light" enableSystem> */}
      {pathName === "/login" || pathName === "/register" ? null : <Navbar />}
      {children}
      {/* Pas de pied de page dans l'espace coopérative : le point de vente occupe la page. */}
      {pathName === "/login" || pathName === "/register" || pathName === "/cooperative" ? null : <Footer />}
      {/* </Provider> */}
    </main>
  );
};

export default ThemeProvider;
