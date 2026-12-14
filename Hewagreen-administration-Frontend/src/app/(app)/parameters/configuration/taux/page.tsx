"use client";
import useAuth from '@/controller/hooks/useAuth';
import { _taux } from '@/controller/tanstack/taux/getTaux.service';
import useUpdateTaux from '@/controller/tanstack/taux/useUpdateTaux';
import React from 'react'
import { useQuery } from 'react-query';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import LayoutCompWithTable from '@/view/model/LayoutCompWithTable';
import { Table } from 'antd';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import SpinLoader from '@/components/global/lazy/SpinLoader';
import Loader from '@/components/global/loader/Loader';

// Devise : plateforme limitée à CDF (principale) et USD (secondaire) - voir
// helper.cartemembre.ts côté backend, jamais une 3e devise.
const HomeTaux = () => {

  const { token } = useAuth();
  const { data: dataTaux, isLoading: dataTauxLoad } = useQuery(
    "auth-taux",
    () => _taux(token!),
    {
      enabled: Boolean(token),
      retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
    }
  );
  const dataSource = dataTaux?.data ? [dataTaux.data] : undefined;

  const { mutate: updateTaux, isLoading: isSaving } = useUpdateTaux();

  const [tauxChange, setTauxChange] = React.useState("");
  const [commissionPrice, setCommissionPrice] = React.useState("");
  const [prixCarteMembre, setPrixCarteMembre] = React.useState("");
  const [prixCarteCooperative, setPrixCarteCooperative] = React.useState("");
  const [prixLivraisonEntrepot, setPrixLivraisonEntrepot] = React.useState("");
  const [prixLivraisonProximite, setPrixLivraisonProximite] = React.useState("");
  const [prixLivraisonDomicile, setPrixLivraisonDomicile] = React.useState("");

  React.useEffect(() => {
    if (dataTaux?.data) {
      setTauxChange(String(dataTaux.data.taux_change ?? ""));
      setCommissionPrice(String(dataTaux.data.commission_price ?? ""));
      setPrixCarteMembre(String(dataTaux.data.prix_carte_membre ?? ""));
      setPrixCarteCooperative(String(dataTaux.data.prix_carte_cooperative ?? ""));
      setPrixLivraisonEntrepot(String(dataTaux.data.prix_livraison_entrepot ?? ""));
      setPrixLivraisonProximite(String(dataTaux.data.prix_livraison_proximite ?? ""));
      setPrixLivraisonDomicile(String(dataTaux.data.prix_livraison_domicile ?? ""));
    }
  }, [dataTaux]);

  const handleSubmit = () => {
    if (!token || !tauxChange || !commissionPrice) return;
    updateTaux({
      credentials: {
        taux_change: parseFloat(tauxChange),
        commission_price: parseFloat(commissionPrice),
        prix_carte_membre: prixCarteMembre ? parseFloat(prixCarteMembre) : undefined,
        prix_carte_cooperative: prixCarteCooperative ? parseFloat(prixCarteCooperative) : undefined,
        prix_livraison_entrepot: prixLivraisonEntrepot ? parseFloat(prixLivraisonEntrepot) : undefined,
        prix_livraison_proximite: prixLivraisonProximite ? parseFloat(prixLivraisonProximite) : undefined,
        prix_livraison_domicile: prixLivraisonDomicile ? parseFloat(prixLivraisonDomicile) : undefined,
      },
      token,
    });
  };

  return (
    <div>
      <LayoutCompWithTable
        title="Taux de change & commissions (CDF / USD)"
        btn={
          <>
            <Dialog>
              <DialogTrigger>
                <Button>Configurer</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Configuration plateforme</DialogTitle>
                  <DialogDescription>
                    <div className="w-full py-2 px-2 flex flex-col gap-5">
                      <div>
                        <dt className="text-sm font-medium text-gray-500">
                          Taux de change (1 USD en CDF)
                        </dt>
                        <dd className="mt-1">
                          <Input
                            type="number"
                            value={tauxChange}
                            onChange={(e) => setTauxChange(e.target.value)}
                            placeholder="ex: 2800"
                          />
                        </dd>
                      </div>

                      <div>
                        <dt className="text-sm font-medium text-gray-500">
                          Commission KivuGreen-HewAgri (%)
                        </dt>
                        <dd className="mt-1">
                          <Input
                            type="number"
                            value={commissionPrice}
                            onChange={(e) => setCommissionPrice(e.target.value)}
                            placeholder="ex: 2.5"
                          />
                        </dd>
                      </div>

                      <div>
                        <dt className="text-sm font-medium text-gray-500">
                          Prix de la carte membre (CDF)
                        </dt>
                        <dd className="mt-1">
                          <Input
                            type="number"
                            value={prixCarteMembre}
                            onChange={(e) => setPrixCarteMembre(e.target.value)}
                            placeholder="ex: 5000"
                          />
                        </dd>
                      </div>

                      <div>
                        <dt className="text-sm font-medium text-gray-500">
                          Prix de la carte coopérative (CDF)
                        </dt>
                        <dd className="mt-1">
                          <Input
                            type="number"
                            value={prixCarteCooperative}
                            onChange={(e) => setPrixCarteCooperative(e.target.value)}
                            placeholder="ex: 15000"
                          />
                        </dd>
                      </div>

                      <div>
                        <dt className="text-sm font-medium text-gray-500">
                          Prix de livraison - retrait entrepôt (CDF)
                        </dt>
                        <dd className="mt-1">
                          <Input
                            type="number"
                            value={prixLivraisonEntrepot}
                            onChange={(e) => setPrixLivraisonEntrepot(e.target.value)}
                            placeholder="ex: 0"
                          />
                        </dd>
                      </div>

                      <div>
                        <dt className="text-sm font-medium text-gray-500">
                          Prix de livraison - proximité (CDF)
                        </dt>
                        <dd className="mt-1">
                          <Input
                            type="number"
                            value={prixLivraisonProximite}
                            onChange={(e) => setPrixLivraisonProximite(e.target.value)}
                            placeholder="ex: 2000"
                          />
                        </dd>
                      </div>

                      <div>
                        <dt className="text-sm font-medium text-gray-500">
                          Prix de livraison - domicile (CDF)
                        </dt>
                        <dd className="mt-1">
                          <Input
                            type="number"
                            value={prixLivraisonDomicile}
                            onChange={(e) => setPrixLivraisonDomicile(e.target.value)}
                            placeholder="ex: 5000"
                          />
                        </dd>
                      </div>

                      <Button
                        className="w-full"
                        disabled={isSaving || !tauxChange || !commissionPrice}
                        onClick={handleSubmit}
                      >
                        {isSaving ? <Loader /> : "Enregistrer"}
                      </Button>
                    </div>
                  </DialogDescription>
                </DialogHeader>
              </DialogContent>
            </Dialog>
          </>
        }
        content={
          <>
            {dataTauxLoad ? (
              <SpinLoader />
            ) : (
              <Table
                dataSource={dataSource}
                loading={dataTauxLoad}
                rowKey="id"
                className=" h-[70vh] overflow-auto"
                columns={[
                  {
                    title: "N°",
                    dataIndex: "index",
                    key: "index",
                    render: (_, __, index) => index + 1,
                    width: "3rem",
                  },
                  {
                    title: "Taux d'echange (1 USD en CDF)",
                    dataIndex: "taux_change",
                    key: "taux_change",
                    render: (_, item) => <strong>{item?.taux_change}</strong>,
                  },
                  {
                    title: "Commission KivuGreen-HewAgri (%)",
                    dataIndex: "commission_price",
                    key: "commission_price",
                    render: (_, item) => <a>{item?.commission_price}</a>,
                  },
                  {
                    title: "Prix carte membre (CDF)",
                    dataIndex: "prix_carte_membre",
                    key: "prix_carte_membre",
                    render: (_, item) => <a>{item?.prix_carte_membre ?? "—"}</a>,
                  },
                  {
                    title: "Prix carte coopérative (CDF)",
                    dataIndex: "prix_carte_cooperative",
                    key: "prix_carte_cooperative",
                    render: (_, item) => <a>{item?.prix_carte_cooperative ?? "—"}</a>,
                  },
                  {
                    title: "Livraison entrepôt (CDF)",
                    dataIndex: "prix_livraison_entrepot",
                    key: "prix_livraison_entrepot",
                    render: (_, item) => <a>{item?.prix_livraison_entrepot ?? "—"}</a>,
                  },
                  {
                    title: "Livraison proximité (CDF)",
                    dataIndex: "prix_livraison_proximite",
                    key: "prix_livraison_proximite",
                    render: (_, item) => <a>{item?.prix_livraison_proximite ?? "—"}</a>,
                  },
                  {
                    title: "Livraison domicile (CDF)",
                    dataIndex: "prix_livraison_domicile",
                    key: "prix_livraison_domicile",
                    render: (_, item) => <a>{item?.prix_livraison_domicile ?? "—"}</a>,
                  },
                ]}
              />
            )}
          </>
        }
      />
    </div>
  )
}

export default HomeTaux
