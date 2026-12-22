"use client";
import useAuth from "@/controller/hooks/useAuth";
import { _preparationsEnAttente } from "@/controller/tanstack/preparationscommande/getPreparationsCommande.service";
import { useValiderPreparation, useRefuserPreparation } from "@/controller/tanstack/preparationscommande/usePreparationWorkflow";
import LayoutCompWithTable from "@/view/model/LayoutCompWithTable";
import React from "react";
import { useQuery } from "react-query";
import SpinLoader from "@/components/global/lazy/SpinLoader";
import SuiviPreparations from "@/components/logistique/SuiviPreparations";

/**
 * Suivi de la préparation des commandes et validation KivuGreen/Admin des
 * créneaux de fin de préparation proposés par les coopératives (POS) - voir
 * controller.preparationscommande.ts listPourAdmin()/validerPreparation()/refuserPreparation().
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

  return (
    <div>
      <LayoutCompWithTable
        title="Préparation des commandes"
        btn={<></>}
        content={isLoading ? <SpinLoader /> : (
          <SuiviPreparations
            rows={data?.data?.rows || []}
            onValider={(id) => valider({ id, token: token! }).catch(() => undefined /* toast déjà affiché */)}
            onRefuser={(id, motif) => refuser({ id, motif_refus_preparation: motif, token: token! })}
          />
        )}
      />
    </div>
  );
};

export default Home;
