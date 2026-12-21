"use client";
import { Button, Result, Skeleton } from "antd";
import useAuth from "@/controller/hooks/useAuth";
import { usePilotage } from "@/controller/tanstack/pilotage/pilotage.service";
import TableauPilotage from "@/components/pilotage/TableauPilotage";

/** Tableau de bord de l'admin plateforme (données : /statistiques/stat/pilotage). */
const Home = () => {
  const { nameUser } = useAuth();
  const { data, isLoading, isError, refetch, isFetching } = usePilotage();

  if (isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton active title={{ width: 260 }} paragraph={{ rows: 1 }} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-[136px] animate-pulse rounded-2xl bg-slate-100" />)}
        </div>
        <div className="h-[340px] animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }
  if (isError || !data) {
    return (
      <Result status="warning" title="Le tableau de bord n'a pas pu être chargé"
        subTitle="Vérifiez votre connexion puis réessayez." extra={<Button type="primary" onClick={() => refetch()}>Réessayer</Button>} />
    );
  }
  return <TableauPilotage data={data} nom={nameUser ? String(nameUser).split(" ")[0] : undefined} onRafraichir={() => refetch()} rafraichit={isFetching} />;
};

export default Home;
