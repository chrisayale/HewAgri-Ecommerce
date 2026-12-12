import { useToast } from "@/components/ui/use-toast";
import { useMutation, useQueryClient } from "react-query";
import { _rejeterCooperative } from "./getCooperative.service";
import axios from "axios";

const useRejeterCooperative = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { useid: number; motif_rejet: string; token: string }) =>
      _rejeterCooperative(data.useid, data.motif_rejet, data.token),
    {
      onSuccess: (data) => {
        toast({
          description: data?.message || "Demande rejetée",
        });
        queryClient.invalidateQueries("auth-profil");
      },
      onError: (error: any) => {
        let errorMessage = "Erreur lors du rejet !!";

        if (axios.isAxiosError(error)) {
          if (error.response && error.response.data) {
            const responseData = error.response.data as { message?: string };
            errorMessage = responseData.message || errorMessage;
          } else if (error.message) {
            errorMessage = error.message;
          }
        } else if (typeof error === 'object' && error !== null && 'message' in error) {
          errorMessage = error.message;
        }

        toast({
          variant: "destructive",
          description: errorMessage
        });
      },
    }
  );
};

export default useRejeterCooperative;
