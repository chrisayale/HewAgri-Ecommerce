"use client";
import useAuth from "@/controller/hooks/useAuth";
import { _commandes } from "@/controller/tanstack/commande/getCommande.service";
import LayoutCompWithTable from "@/view/model/LayoutCompWithTable";
import { Input } from "antd";
import ListeCommandes from "@/components/commandes/ListeCommandes";
import React, { useState } from "react";
import { useQuery } from "react-query";
import useDeleteCommande from "@/controller/tanstack/commande/useDeleteCommande";
import { generateCommandePdf } from "@/components/docs/commandepdf";
import { FiPrinter } from "react-icons/fi";
import { Button } from "@/components/ui/button";
import SpinLoader from "@/components/global/lazy/SpinLoader";
import { _cooperative } from '@/controller/tanstack/cooperative/getCooperative.service';

// Définir l'interface Commande
interface Produit {
  produit: string;
  image: string;
  description: string;
  [key: string]: any; // Ajout d'une index signature
}

interface Commande {
  id: number;
  qte: number;
  state: number;
  payament_phone: string;
  transaction: string;
  createdAt: string;
  prix_unit: number;
  prix_total: number;
  is_pending: number;
  currency: string;

  __tbl_ecom_unitesmesure: {
    unity: string;
  };
  __tbl_ecom_typelivraison: {
    type: string;
    description: string;
    quantite: number;
  };
  id_cooperative: number;
  __tbl_ecom_produit: Produit;
  __tbl_ecom_user: {
    id: number;
    nom: string;
    postnom: string;
    phone: string;
  };
}

const ToutleCommannde = () => {
  const { token } = useAuth();

  const { data: dataCooperative } = useQuery(
    "auth-toutcomman",
    () => _cooperative(token!),
    {
      enabled: Boolean(token),
      retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
    }
  );

  const { data: dataCommande, isLoading: dataCommandeLoad } = useQuery(
    "auth-profilcommande1",
    () => _commandes(token!),
    {
      enabled: Boolean(token),
      retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
    }
  );

  const { mutateAsync: _deleteCommande } = useDeleteCommande();

  const handleDelete = async (CommandeId: number) => {
    await _deleteCommande({
      useid: CommandeId,
      token: token!,
    });
  };

  const [searchedText, setSearchedText] = useState<string>("");
  const cooperatives: any[] = dataCooperative?.data?.rows || [];

  // Recherche : produit, client, téléphone, référence ou coopérative.
  const lignesFiltrees: Commande[] = (dataCommande?.data?.rows || []).filter((c: any) => {
    const q = searchedText.trim().toLowerCase();
    if (!q) return true;
    const coop = cooperatives.find((x: any) => Number(x?.id) === Number(c?.id_cooperative));
    return [c?.__tbl_ecom_produit?.produit, c?.__tbl_ecom_user?.nom, c?.__tbl_ecom_user?.postnom, c?.__tbl_ecom_user?.phone, c?.payament_phone, c?.transaction, coop?.cooperative, String(c?.id)]
      .some((v) => v && String(v).toLowerCase().includes(q));
  });

  return (
    <div>
      <LayoutCompWithTable
        title="Toutes les commandes"
        btn={
          <div className="w-full md:w-auto flex flex-wrap gap-3 items-center">
            <Input.Search
              placeholder="Produit, client, téléphone, référence…"
              className="placeholder:!text-xs"
              onSearch={(v) => setSearchedText(v)}
              onChange={(e) => setSearchedText(e.target.value)}
            />
            <Button
              onClick={() => generateCommandePdf("Liste de toutes les commandes", lignesFiltrees)}
            >
              <FiPrinter />
              Imprimer
            </Button>
          </div>
        }
        content={
          <>
            {dataCommandeLoad ? (
              <SpinLoader />
            ) : (
              <ListeCommandes lignes={lignesFiltrees} cooperatives={cooperatives} />
            )}
          </>
        }
      />
    </div>
  );
};

export default ToutleCommannde;