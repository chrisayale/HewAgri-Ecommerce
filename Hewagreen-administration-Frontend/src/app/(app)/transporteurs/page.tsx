"use client";
import useAuth from "@/controller/hooks/useAuth";
import { _transporteurs } from "@/controller/tanstack/transporteurs/getTransporteurs.service";
import { _reseau } from "@/controller/tanstack/centres/centres.service";
import {
  useDeleteTransporteur,
  useRejeterTransporteur,
  useToggleStatutTransporteur,
  useCreerCompteTransporteur,
} from "@/controller/tanstack/transporteurs/useTransporteurWorkflow";
import LayoutCompWithTable from "@/view/model/LayoutCompWithTable";
import React from "react";
import { useQuery } from "react-query";
import SpinLoader from "@/components/global/lazy/SpinLoader";
import ListeTransporteurs from "@/components/logistique/ListeTransporteurs";

// L'erreur est déjà affichée par le toast de la mutation.
const ignorer = () => undefined;
const retry = (count: number, error: any) => error?.response?.status !== 401 && count < 2;

/**
 * Gestion des transporteurs partenaires - demandes "Devenir transporteur"
 * (espace transporteur de l'e-commerce : contact, trajets et prix par kg ou
 * par sac) à valider : création de compte (PIN + SMS, voir
 * controller.transporteurs.ts creerCompte()) ou rejet. Activation/
 * désactivation des transporteurs déjà actifs. Couverture du réseau
 * (Centres & trajets) par les offres des transporteurs.
 */
const Home = () => {
  const { token } = useAuth();
  // Le filtre par statut se fait côté page : la clé garde la forme invalidée par les mutations.
  const { data, isLoading } = useQuery(["auth-transporteurs", undefined], () => _transporteurs(token!), { enabled: Boolean(token), retry });
  const { data: reseau } = useQuery(["reseau-centres-admin"], () => _reseau(token!), { enabled: Boolean(token), retry });

  const { mutateAsync: deleteTransporteur } = useDeleteTransporteur();
  const { mutateAsync: rejeterTransporteur } = useRejeterTransporteur();
  const { mutateAsync: toggleStatut } = useToggleStatutTransporteur();
  const { mutateAsync: creerCompte } = useCreerCompteTransporteur();

  return (
    <div>
      <LayoutCompWithTable
        title="Transporteurs partenaires"
        btn={<></>}
        content={isLoading ? <SpinLoader /> : (
          <ListeTransporteurs
            transporteurs={data?.data?.rows || []}
            reseau={reseau?.trajets || []}
            onCreerCompte={(id) => creerCompte({ id, token: token! }).catch(ignorer)}
            onRejeter={(id, motif) => rejeterTransporteur({ id, motif_rejet: motif, token: token! })}
            onBasculer={(id) => toggleStatut({ id, token: token! }).catch(ignorer)}
            onSupprimer={(id) => deleteTransporteur({ id, token: token! }).catch(ignorer)}
          />
        )}
      />
    </div>
  );
};

export default Home;
