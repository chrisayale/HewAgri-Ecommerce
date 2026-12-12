"use client";
import Dashboard from "@/components/dashboard/Dashboard";
import SpinLoader from "@/components/global/lazy/SpinLoader";
import useAuth from "@/controller/hooks/useAuth";
import { _dashboard } from "@/controller/tanstack/dashboard/getDashboard.service";
import { useQuery } from "react-query";

const Home = () => {
  const { token } = useAuth();
  const { data: dataDashboard, isLoading: dataDashboradLoad, isError, refetch } = useQuery(
    "auth-dashbord",
    () => _dashboard(token!),
    {
      enabled: Boolean(token),
      retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
    }
  );
  return (
    <div>
      {dataDashboradLoad ? (
        <SpinLoader />
      ) : (
        <Dashboard data={dataDashboard} isError={isError} onRetry={refetch} />
      )}
    </div>
  );
};

export default Home;
