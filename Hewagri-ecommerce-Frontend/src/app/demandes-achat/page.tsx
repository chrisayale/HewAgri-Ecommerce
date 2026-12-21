import type { Metadata } from "next";
import PageDemandesAchat from "@/components/DemandesAchat/PageDemandesAchat";

export const metadata: Metadata = {
  title: "Demandes d'achat | HewAgri",
  description: "Dites ce que vous voulez acheter : quantité, prix, livraison et paiement. Les coopératives agricoles vous envoient leurs offres.",
};

export default function Page() {
  return <PageDemandesAchat />;
}
