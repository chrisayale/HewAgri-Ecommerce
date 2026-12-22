"use client";
import useAuth from "@/controller/hooks/useAuth";
import { _stocks } from "@/controller/tanstack/stocks/getStocks.service";
import React from "react";
import { useQuery } from "react-query";
import StocksConsolides from "./StocksConsolides";

/**
 * Tous les stocks (super_admin : toutes les coopératives ; sinon la sienne,
 * voir cooperativeIsolation.listFilter sur GET /stocks/list). L'entrée de
 * stock se fait depuis le POS de la coopérative, pas depuis cette page.
 */
const HomeAllStock = () => {
  const { token } = useAuth();
  const { data: dataStock, isLoading } = useQuery("auth-stocks", () => _stocks(token!), {
    enabled: Boolean(token),
    retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
  });
  return <StocksConsolides rows={dataStock?.data?.rows ?? []} chargement={isLoading} />;
};

export default HomeAllStock;
