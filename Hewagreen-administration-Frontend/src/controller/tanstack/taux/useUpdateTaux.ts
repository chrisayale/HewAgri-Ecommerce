import { useToast } from "@/components/ui/use-toast";
import { useMutation, useQueryClient } from "react-query";
import { _updateTaux } from "./getTaux.service";
import axios from "axios";

const useUpdateTaux = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { credentials: { taux_change: number; commission_price: number; prix_carte_membre?: number; prix_carte_cooperative?: number; prix_livraison_entrepot?: number; prix_livraison_proximite?: number; prix_livraison_domicile?: number }; token: string }) =>
      _updateTaux(data.credentials, data.token),
    {
      onSuccess: () => {
        toast({ description: `Configuration mise à jour avec succès` });
        queryClient.invalidateQueries("auth-taux");
      },
      onError: (error: any) => {
        let errorMessage = "Erreur lors de la mise à jour de la configuration.";
        if (axios.isAxiosError(error)) {
          if (error.response && error.response.data) {
            const responseData = error.response.data as { message?: string };
            errorMessage = responseData.message || errorMessage;
          } else if (error.message) {
            errorMessage = error.message;
          }
        } else if (typeof error === "object" && error !== null && "message" in error) {
          errorMessage = error.message;
        }
        toast({ variant: "destructive", description: errorMessage });
      },
    }
  );
};

export default useUpdateTaux;
