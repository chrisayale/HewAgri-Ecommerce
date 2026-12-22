"use client";

import React, { useState } from "react";
import { Input } from "antd";
import { useQuery } from "react-query";
import { FiPrinter } from "react-icons/fi";
import useAuth from "@/controller/hooks/useAuth";
import LayoutCompWithTable from "@/view/model/LayoutCompWithTable";
import SpinLoader from "@/components/global/lazy/SpinLoader";
import { Button } from "@/components/ui/button";
import { generateCommandePdf } from "@/components/docs/commandepdf";
import { _cooperative } from "@/controller/tanstack/cooperative/getCooperative.service";
import {
  _commandesAnnuler, _commandesLivrer, _commandesNonpayer, _commandesParState, _commandesParState1,
} from "@/controller/tanstack/commande/getCommande.service";
import ListeCommandes from "./ListeCommandes";

/**
 * Page des commandes d'un seul état (GET /commandes/list/bystate/:etat).
 * Chaque état a sa propre clé de cache : avant, « Payées, à livrer » et
 * « En livraison » (comme « Non payées » et « Annulées ») partageaient la
 * même clé et pouvaient afficher la liste de l'autre page.
 */
const PAGES: Record<number, { titre: string; charger: (token: string) => Promise<any> }> = {
  0: { titre: "Commandes non payées", charger: _commandesNonpayer },
  1: { titre: "Commandes annulées", charger: _commandesAnnuler },
  2: { titre: "Commandes en livraison", charger: _commandesParState },
  3: { titre: "Commandes payées, à livrer", charger: _commandesParState1 },
  4: { titre: "Commandes livrées", charger: _commandesLivrer },
};

export default function PageCommandesEtat({ etat }: { etat: number }) {
  const { token } = useAuth();
  const page = PAGES[etat];
  const retry = (n: number, e: any) => e?.response?.status !== 401 && n < 2;

  const { data: dataCooperative } = useQuery("auth-toutcomman", () => _cooperative(token!), { enabled: Boolean(token), retry });
  const { data, isLoading } = useQuery(["commandes-par-etat", etat], () => page.charger(token!), { enabled: Boolean(token), retry });

  const [recherche, setRecherche] = useState("");
  const cooperatives: any[] = dataCooperative?.data?.rows || [];
  const lignes: any[] = (data?.data?.rows || []).filter((c: any) => {
    const q = recherche.trim().toLowerCase();
    if (!q) return true;
    const coop = cooperatives.find((x: any) => Number(x?.id) === Number(c?.id_cooperative));
    return [c?.__tbl_ecom_produit?.produit, c?.__tbl_ecom_user?.nom, c?.__tbl_ecom_user?.postnom, c?.__tbl_ecom_user?.phone, c?.payament_phone, c?.transaction, coop?.cooperative, String(c?.id)]
      .some((v) => v && String(v).toLowerCase().includes(q));
  });

  return (
    <div>
      <LayoutCompWithTable
        title={page.titre}
        btn={
          <div className="w-full md:w-auto flex flex-wrap gap-3 items-center">
            <Input.Search
              placeholder="Produit, client, téléphone, référence…"
              className="placeholder:!text-xs"
              onSearch={(v) => setRecherche(v)}
              onChange={(e) => setRecherche(e.target.value)}
            />
            <Button onClick={() => generateCommandePdf(page.titre, lignes)}>
              <FiPrinter />
              Imprimer
            </Button>
          </div>
        }
        content={isLoading ? <SpinLoader /> : <ListeCommandes lignes={lignes} cooperatives={cooperatives} etatFixe={etat} />}
      />
    </div>
  );
}
