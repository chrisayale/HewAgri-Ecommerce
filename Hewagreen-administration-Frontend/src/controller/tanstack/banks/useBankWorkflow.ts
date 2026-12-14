import { useToast } from "@/components/ui/use-toast";
import { useMutation, useQueryClient } from "react-query";
import { _rejeterBank, _toggleStatutBank, _creerCompteBank } from "./getBanks.service";
import axios from "axios";

function erreurMessage(error: any, fallback: string): string {
  if (axios.isAxiosError(error)) {
    if (error.response?.data) return (error.response.data as any).message || fallback;
    if (error.message) return error.message;
  } else if (typeof error === "object" && error !== null && "message" in error) {
    return error.message;
  }
  return fallback;
}

// Demande/validation/activation d'une banque partenaire - voir
// controller.banks.ts rejeter()/activerDesactiver()/creerCompte().
export const useRejeterBank = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { bankid: number; motif_rejet: string; token: string }) =>
      _rejeterBank(data.bankid, data.motif_rejet, data.token),
    {
      onSuccess: () => {
        toast({ description: "Demande rejetée." });
        queryClient.invalidateQueries("auth-bank");
      },
      onError: (error: any) => {
        toast({ variant: "destructive", description: erreurMessage(error, "Erreur lors du rejet.") });
      },
    }
  );
};

export const useToggleStatutBank = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { bankid: number; token: string }) => _toggleStatutBank(data.bankid, data.token),
    {
      onSuccess: () => {
        toast({ description: "Statut mis à jour." });
        queryClient.invalidateQueries("auth-bank");
      },
      onError: (error: any) => {
        toast({ variant: "destructive", description: erreurMessage(error, "Erreur lors du changement de statut.") });
      },
    }
  );
};

export const useCreerCompteBank = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { bankid: number; token: string }) => _creerCompteBank(data.bankid, data.token),
    {
      onSuccess: (data: any) => {
        toast({ description: data?.data?.message || "Compte créé et PIN envoyé par SMS." });
        queryClient.invalidateQueries("auth-bank");
      },
      onError: (error: any) => {
        toast({ variant: "destructive", description: erreurMessage(error, "Erreur lors de la création du compte.") });
      },
    }
  );
};
