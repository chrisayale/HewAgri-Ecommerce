"use client";
import useAuth from "@/controller/hooks/useAuth";
import { _preparationsEnAttente } from "@/controller/tanstack/preparationscommande/getPreparationsCommande.service";
import { useValiderPreparation, useRefuserPreparation } from "@/controller/tanstack/preparationscommande/usePreparationWorkflow";
import LayoutCompWithTable from "@/view/model/LayoutCompWithTable";
import { Popconfirm, Table } from "antd";
import React from "react";
import { useQuery } from "react-query";
import { Button } from "@/components/ui/button";
import SpinLoader from "@/components/global/lazy/SpinLoader";

/**
 * Validation KivuGreen/Admin des créneaux de fin de préparation proposés
 * par les coopératives (POS) - voir controller.preparationscommande.ts
 * validerPreparation()/refuserPreparation().
 */
const Home = () => {
  const { token } = useAuth();
  const { data, isLoading } = useQuery(
    "auth-preparationscommande",
    () => _preparationsEnAttente(token!),
    { enabled: Boolean(token), retry: (count, error: any) => error?.response?.status !== 401 && count < 2 }
  );

  const { mutateAsync: valider } = useValiderPreparation();
  const { mutateAsync: refuser } = useRefuserPreparation();

  const handleRefuser = (id: number) => {
    const motif = window.prompt("Motif du refus de ce créneau de préparation :");
    if (!motif) return;
    refuser({ id, motif_refus_preparation: motif, token: token! });
  };

  const rows = data?.data?.rows || [];

  return (
    <div>
      <LayoutCompWithTable
        title="Validation des créneaux de préparation"
        btn={<></>}
        content={
          isLoading ? (
            <SpinLoader />
          ) : (
            <Table
              dataSource={rows}
              rowKey="id"
              columns={[
                { title: "N°", render: (_, __, i) => i + 1, width: "3rem" },
                { title: "Transaction", dataIndex: "transaction", render: (_, item: any) => <strong className="notranslate">{item.transaction}</strong> },
                { title: "Coopérative", dataIndex: "id_cooperative" },
                {
                  title: "Créneau proposé",
                  render: (_, item: any) =>
                    item.date_fin_preparation_proposee ? new Date(item.date_fin_preparation_proposee).toLocaleString("fr-FR") : "—",
                },
                {
                  title: "Actions",
                  align: "center",
                  render: (_, item: any) => (
                    <div className="flex gap-2 justify-center">
                      <Popconfirm
                        title="Valider ce créneau de préparation ?"
                        okText="Valider"
                        cancelText="Annuler"
                        onConfirm={() => valider({ id: item.id, token: token! })}
                      >
                        <Button size="sm">Valider</Button>
                      </Popconfirm>
                      <Button size="sm" variant="destructive" onClick={() => handleRefuser(item.id)}>
                        Refuser
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          )
        }
      />
    </div>
  );
};

export default Home;
