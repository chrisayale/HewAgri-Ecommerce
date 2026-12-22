"use client";
import useAuth from "@/controller/hooks/useAuth";
import { _commandes } from "@/controller/tanstack/commande/getCommande.service";
import LayoutCompWithTable from "@/view/model/LayoutCompWithTable";
import { Input } from "antd";
import React, { useState } from "react";
import ListePaniers from "@/components/commandes/ListePaniers";
import { useQuery } from "react-query";
import { FiPrinter } from "react-icons/fi";
import { Button } from "@/components/ui/button";
import SpinLoader from "@/components/global/lazy/SpinLoader";
import { generateCommandePdf } from "@/components/docs/commandepdf";
import { _cooperative } from "@/controller/tanstack/cooperative/getCooperative.service";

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

const CmdReference: React.FC = () => {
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
        "auth-profilcommande",
        () => _commandes(token!),
        {
          enabled: Boolean(token),
          retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
        }
    );

    const [searchedText, setSearchedText] = useState<string>("");

    const lignesCommandes: any[] = dataCommande?.data?.rows || [];
    // Impression : lignes des références qui correspondent à la recherche.
    const lignesImprimees = lignesCommandes.filter((c: any) => !searchedText.trim() || String(c?.transaction || "").toLowerCase().includes(searchedText.trim().toLowerCase()));

    return (
        <div>
            <LayoutCompWithTable
                title="Recherche par référence"
                btn={
                    <div className="w-full md:w-auto flex flex-wrap gap-3 items-center">
                        <Input.Search
                            placeholder="Référence, téléphone, client, produit…"
                            className="placeholder:!text-xs"
                            onSearch={(v) => setSearchedText(v)}
                            onChange={(e) => setSearchedText(e.target.value)}
                        />
                        <Button
                            onClick={() => generateCommandePdf("Commandes par référence", lignesImprimees)}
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
                            <ListePaniers lignes={lignesCommandes} cooperatives={dataCooperative?.data?.rows || []} recherche={searchedText} />
                        )}
                    </>
                }
            />
        </div>
    );
};

export default CmdReference;