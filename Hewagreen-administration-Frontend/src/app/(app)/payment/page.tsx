"use client";
import SpinLoader from '@/components/global/lazy/SpinLoader';
import useAuth from '@/controller/hooks/useAuth';
import { _payement } from '@/controller/tanstack/payement/getPayment.service';
import LayoutCompWithTable from '@/view/model/LayoutCompWithTable';
import { Input } from 'antd';
import React, { useState } from 'react'
import { useQuery } from 'react-query';
import { Button } from "@/components/ui/button";
import { _produit } from '@/controller/tanstack/produit/getProduit.service';
import { _cooperative } from '@/controller/tanstack/cooperative/getCooperative.service';
import { FiPrinter } from 'react-icons/fi';
import { generateFichePaimentPdf } from '@/components/docs/fichePaiementpdf';
import ListePaiements from '@/components/paiements/ListePaiements';

const retry = (failureCount: number, error: any) => error?.response?.status !== 401 && failureCount < 2;

const Home = () => {
  const { token } = useAuth();
  // Clé propre à cette page (l'ancienne « auth-taux » était partagée avec la page des taux).
  const { data: dataPayement, isLoading: dataPayementLoad } = useQuery("auth-paiements", () => _payement(token!), { enabled: Boolean(token), retry });
  const { data: dataProduit } = useQuery("auth-produits", () => _produit(token!), { enabled: Boolean(token), retry });
  const { data: dataCooperative } = useQuery("auth-coop", () => _cooperative(token!), { enabled: Boolean(token), retry });
  const [searchedText, setSearchedText] = useState<string>("");

  const paiements: any[] = Array.isArray(dataPayement?.data) ? dataPayement.data : [];
  const produits: any[] = dataProduit?.data?.rows || [];
  const q = searchedText.trim().toLowerCase();
  const filteredData = !q ? paiements : paiements.filter((p: any) => {
    const u = p?.__tbl_ecom_user || {};
    const noms = (p?.__tbl_ecom_commandes || []).map((c: any) => produits.find((x: any) => x.id === c?.id_produit)?.produit);
    return [p?.realref, p?.reference, p?.provider_reference, p?.customer_phone, p?.amount, u.nom, u.postnom, u.prenom, u.phone, u.email, ...noms]
      .some((v) => v != null && String(v).toLowerCase().includes(q));
  });

  return (
    <div>
      <LayoutCompWithTable
        title='Paiements'
        btn={
          <div className="w-full md:w-auto flex flex-wrap gap-3 items-center">
            <Input.Search
              placeholder="Référence, numéro, payeur, produit…"
              className="placeholder:!text-xs md:!w-[300px]"
              allowClear
              onSearch={(v) => setSearchedText(v)}
              onChange={(e) => setSearchedText(e.target.value)}
            />
            <Button onClick={() => generateFichePaimentPdf('Liste des paiements', filteredData)}><FiPrinter />Imprimer</Button>
          </div>
        }
        content={dataPayementLoad ? <SpinLoader /> : (
          <ListePaiements paiements={filteredData} produits={produits} cooperatives={dataCooperative?.data?.rows || []} />
        )}
      />
    </div>
  )
}

export default Home
