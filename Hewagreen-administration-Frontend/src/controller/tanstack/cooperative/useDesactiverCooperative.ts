import { useToast } from "@/components/ui/use-toast";
import { useMutation, useQueryClient } from "react-query";
import { _desactiverCooperative } from "./getCooperative.service";
import axios from "axios";

const useDesactiverCooperative = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { useid: number; token: string }) =>
      _desactiverCooperative(data.useid, data.token),
    {
      onSuccess: (data) => {
        toast({
          description: data?.message || "Coopérative désactivée",
        });
        queryClient.invalidateQueries("auth-profil");
      },
      onError: (error: any) => {
        let errorMessage = "Erreur lors de la désactivation !!";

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

export default useDesactiverCooperative;
