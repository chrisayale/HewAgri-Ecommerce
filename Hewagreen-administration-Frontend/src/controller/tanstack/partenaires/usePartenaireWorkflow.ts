import { useToast } from "@/components/ui/use-toast";
import { useMutation, useQueryClient } from "react-query";
import {
  _addPartenaire,
  _deletePartenaire,
  _rejeterPartenaire,
  _toggleStatutPartenaire,
  _validerPartenaire,
} from "./getPartenaires.service";

const QUERY_KEY = "auth-partenaires";

export const useAddPartenaire = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { credentials: { nom: string; type?: string; email?: string; phone?: string; description?: string }; token: string }) =>
      _addPartenaire(data.credentials, data.token),
    {
      onSuccess: () => {
        toast({ description: "Partenaire ajouté." });
        queryClient.invalidateQueries(QUERY_KEY);
      },
      onError: (error: any) => {
        toast({ variant: "destructive", description: error?.message || "Erreur lors de l'ajout." });
      },
    }
  );
};

export const useDeletePartenaire = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { id: number; token: string }) => _deletePartenaire(data.id, data.token),
    {
      onSuccess: () => {
        toast({ description: "Partenaire supprimé." });
        queryClient.invalidateQueries(QUERY_KEY);
      },
      onError: (error: any) => {
        toast({ variant: "destructive", description: error?.message || "Erreur lors de la suppression." });
      },
    }
  );
};

export const useRejeterPartenaire = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { id: number; motif_rejet: string; token: string }) =>
      _rejeterPartenaire(data.id, data.motif_rejet, data.token),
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

export const useToggleStatutPartenaire = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { id: number; token: string }) => _toggleStatutPartenaire(data.id, data.token),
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

export const useValiderPartenaire = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { id: number; token: string }) => _validerPartenaire(data.id, data.token),
    {
      onSuccess: (data: any) => {
        toast({ description: data?.data?.message || "Partenaire validé." });
        queryClient.invalidateQueries(QUERY_KEY);
      },
      onError: (error: any) => {
        toast({ variant: "destructive", description: error?.message || "Erreur lors de la validation." });
      },
    }
  );
};
