import apiRequest from "@/controller/api/config/config";
import { fraistransfert } from "@/controller/api/constant/apiLink";

export const _listerFraisTransfert = async (
  idcooperative: number,
  itemToke: string
): Promise<any> => {
  const response = await apiRequest<any>({
    method: "GET",
    endpoint: `${fraistransfert.lister(idcooperative)}`,
    token: itemToke,
  });
  return response?.data?.data;
};

export const _configurerFraisTransfert = async (
  idcooperative: number,
  idproduit: number,
  montant_cdf: number,
  itemToke: string
): Promise<any> => {
  const response = await apiRequest<any>({
    method: "PUT",
    endpoint: `${fraistransfert.configurer(idcooperative, idproduit)}`,
    data: { montant_cdf },
    token: itemToke,
  });
  return response?.data;
};
