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

export default usePosAccessCooperative;
