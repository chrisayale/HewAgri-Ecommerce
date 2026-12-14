import { useToast } from "@/components/ui/use-toast";
import { useMutation, useQueryClient } from "react-query";
import {
  _deleteTransporteur,
  _rejeterTransporteur,
  _toggleStatutTransporteur,
  _creerCompteTransporteur,
} from "./getTransporteurs.service";

const QUERY_KEY = "auth-transporteurs";

export const useDeleteTransporteur = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { id: number; token: string }) => _deleteTransporteur(data.id, data.token),
    {
      onSuccess: () => {
        toast({ description: "Transporteur supprimé." });
        queryClient.invalidateQueries(QUERY_KEY);
      },
      onError: (error: any) => {
        toast({ variant: "destructive", description: error?.message || "Erreur lors de la suppression." });
      },
    }
  );
};

export const useRejeterTransporteur = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { id: number; motif_rejet: string; token: string }) => _rejeterTransporteur(data.id, data.motif_rejet, data.token),
    {
      onSuccess: () => {
        toast({ description: "Demande rejetée." });
        queryClient.invalidateQueries(QUERY_KEY);
      },
      onError: (error: any) => {
        toast({ variant: "destructive", description: error?.message || "Erreur lors du rejet." });
      },
    }
  );
};

export const useToggleStatutTransporteur = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { id: number; token: string }) => _toggleStatutTransporteur(data.id, data.token),
    {
      onSuccess: () => {
        toast({ description: "Statut mis à jour." });
        queryClient.invalidateQueries(QUERY_KEY);
      },
      onError: (error: any) => {
        toast({ variant: "destructive", description: error?.message || "Erreur lors du changement de statut." });
      },
    }
  );
};

export const useCreerCompteTransporteur = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { id: number; token: string }) => _creerCompteTransporteur(data.id, data.token),
    {
      onSuccess: (data: any) => {
        toast({ description: data?.data?.message || "Compte créé, PIN envoyé par SMS." });
        queryClient.invalidateQueries(QUERY_KEY);
      },
      onError: (error: any) => {
        toast({ variant: "destructive", description: error?.message || "Erreur lors de la création du compte." });
      },
    }
  );
};
