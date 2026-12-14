import { useToast } from "@/components/ui/use-toast";
import { useMutation, useQueryClient } from "react-query";
import { _validerPreparation, _refuserPreparation } from "./getPreparationsCommande.service";

const QUERY_KEY = "auth-preparationscommande";

export const useValiderPreparation = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { id: number; token: string }) => _validerPreparation(data.id, data.token),
    {
      onSuccess: () => {
        toast({ description: "Créneau de préparation validé." });
        queryClient.invalidateQueries(QUERY_KEY);
      },
      onError: (error: any) => {
        toast({ variant: "destructive", description: error?.message || "Erreur lors de la validation." });
      },
    }
  );
};

export const useRefuserPreparation = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { id: number; motif_refus_preparation: string; token: string }) => _refuserPreparation(data.id, data.motif_refus_preparation, data.token),
    {
      onSuccess: () => {
        toast({ description: "Créneau refusé, la coopérative doit en reproposer un." });
        queryClient.invalidateQueries(QUERY_KEY);
      },
      onError: (error: any) => {
        toast({ variant: "destructive", description: error?.message || "Erreur lors du refus." });
      },
    }
  );
};
