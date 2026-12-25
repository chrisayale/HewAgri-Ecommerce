import { useToast } from "@/components/ui/use-toast";
import { useMutation, useQueryClient } from "react-query";
import { _validerCooperative } from "./getCooperative.service";
import axios from "axios";

const useValiderCooperative = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation(
    (data: { useid: number; token: string }) =>
      _validerCooperative(data.useid, data.token),
    {
      onSuccess: (data) => {
        toast({
          ...(data?.data?.code_envoye === false ? { variant: "destructive" as const } : {}),
          description: data?.data?.code_envoye === true
            ? `Coopérative validée. Son code d'accès a été envoyé au ${data.data.phone}.`
            : data?.data?.code_envoye === false
              ? `Coopérative validée, mais le code d'accès n'a pas pu être envoyé au ${data.data.phone}. Réessayez depuis sa fiche, avec « Envoyer un code d'accès ».`
              : "Coopérative validée.",
        });
        queryClient.invalidateQueries("auth-profil");
      },
      onError: (error: any) => {
        let errorMessage = "Erreur lors de la validation !!";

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

export default useValiderCooperative;
