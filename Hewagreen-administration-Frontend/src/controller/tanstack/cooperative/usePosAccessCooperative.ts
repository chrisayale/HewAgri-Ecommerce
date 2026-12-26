import { useToast } from "@/components/ui/use-toast";
import { useMutation } from "react-query";
import { _posAccessCooperative } from "./getCooperative.service";
import axios from "axios";

const usePosAccessCooperative = () => {
  const { toast } = useToast();
  return useMutation(
    (data: { useid: number; token: string }) =>
      _posAccessCooperative(data.useid, data.token),
    {
      onError: (error: any) => {
        let errorMessage = "Erreur lors de l'ouverture du POS mobile !!";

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

/**
 * Ouvre le POS d'une coopérative dans un nouvel onglet. L'onglet est ouvert dès le clic :
 * ouvert après la réponse du serveur, il serait bloqué par certains navigateurs.
 * En cas d'échec, il se referme et le message de useMutation (onError) s'affiche.
 */
export const useOuvrirPos = () => {
  const { mutateAsync } = usePosAccessCooperative();
  return async (id: number, token: string) => {
    const onglet = window.open("", "_blank");
    if (onglet) onglet.opener = null;
    try {
      const url = (await mutateAsync({ useid: id, token }))?.data?.url;
      if (!url) onglet?.close();
      else if (onglet) onglet.location.href = url;
      else window.location.href = url;
    } catch {
      onglet?.close();
    }
  };
};

export default usePosAccessCooperative;
