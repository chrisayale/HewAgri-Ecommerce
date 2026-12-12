"use client";
import React from "react";
import PieBasicChart from "./PieBasicChart";
import BasicCard from "./model/BasicCard";
import BasicChart from "./BasicChart";
import { HiOutlineUserGroup } from "react-icons/hi";
import { IoWomanOutline } from "react-icons/io5";
import { BsPersonArmsUp } from "react-icons/bs";
import { ImManWoman } from "react-icons/im";
import { CgProductHunt } from "react-icons/cg";
import { ResponseDashboard } from "@/types";
import { BiCustomize } from "react-icons/bi";
import { Box, Button, Skeleton, Grid, Typography } from "@mui/material";

const Dashboard = ({
  data,
  isError,
  onRetry,
}: {
  data: ResponseDashboard | undefined;
  isError?: boolean;
  onRetry?: () => void;
}) => {
  if (isError) {
    return (
      <Box className="flex flex-col items-center justify-center gap-4 h-[400px] bg-white rounded-md shadow-md">
        <Typography variant="body1" color="text.secondary">
          Impossible de charger les données du tableau de bord.
        </Typography>
        {onRetry ? (
          <Button variant="outlined" onClick={onRetry}>
            Réessayer
          </Button>
        ) : null}
      </Box>
    );
  }

  // Afficher un squelette pendant le chargement
  if (!data) {
    return (
      <div className="flex-grow px-1 py-4 overflow-auto">
        <Grid container spacing={6} className="xl:grid xl:grid-cols-4 gap-6 flex flex-col">
          {/* Cartes de stats - Skeleton */}
          <Grid item xs={12} xl={4}>
            <Grid container spacing={6} className="xl:grid xl:grid-cols-4 gap-6 flex flex-col md:grid md:grid-cols-2">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Grid key={i} item xs={12} sm={6} xl={3}>
                  <Skeleton variant="rectangular" height={120} className="bg-white shadow-md rounded-md" />
                </Grid>
              ))}
            </Grid>
          </Grid>

          {/* Pie Chart - Skeleton */}
          <Grid item xs={12} xl={4} className="min-[1600px]:col-span-1">
            <Skeleton variant="rectangular" height={400} className="bg-white shadow-md rounded-md p-2" />
          </Grid>

          {/* Bar Chart - Skeleton */}
          <Grid item xs={12} xl={12} className="min-[1600px]:col-span-3">
            <Skeleton variant="rectangular" height={450} className="bg-white shadow-md rounded-md p-2" />
          </Grid>
        </Grid>
      </div>
    );
  }

  const stats = data.data?.stats;

  const cards = [
    {
      title: "Coopératives",
      color: "bg-cyan-600",
      icon: <HiOutlineUserGroup fontSize="24px" className="text-cyan-600" />,
      value: stats?.cooperatives ?? 0,
      tag: "au total",
      href: "/cooperative",
    },
    {
      title: "Produits",
      color: "bg-blue-500",
      icon: <CgProductHunt fontSize="24px" className="text-blue-500" />,
      value: stats?.products ?? 0,
      tag: "au catalogue",
      href: "/produit",
    },
    {
      title: "Utilisateurs",
      color: "bg-teal-500",
      icon: <IoWomanOutline fontSize="24px" className="text-teal-500" />,
      value: stats?.users ?? 0,
      tag: "comptes",
      href: "/identification",
    },
    {
      title: "Commandes",
      color: "bg-green-600",
      icon: <ImManWoman fontSize="24px" className="text-green-600" />,
      value: stats?.commandes ?? 0,
      tag: "au total",
      href: "/commande",
    },
    {
      title: "Banques",
      color: "bg-yellow-800",
      icon: <BsPersonArmsUp fontSize="24px" className="text-yellow-900" />,
      value: stats?.banks ?? 0,
      tag: "partenaires",
      href: "/banques",
    },
    {
      title: "Clients",
      color: "bg-yellow-600",
      icon: <BiCustomize fontSize="24px" className="text-yellow-600" />,
      value: stats?.customers ?? 0,
      tag: "enregistrés",
      href: "/identification",
    },
  ];

  return (
    <div>
      <div className="flex-grow px-1 py-4 overflow-auto ">
        <div className="xl:grid xl:grid-cols-4 gap-6 flex flex-col ">
          <div className=" p-0 xl:col-span-4 min-[1600px]:col-span-3 ">
            <div className="xl:grid xl:grid-cols-4 gap-6 flex flex-col md:grid md:grid-cols-2">
              {cards.map((card) => (
                <div key={card.title} className="col-span-1">
                  <BasicCard {...card} />
                </div>
              ))}
            </div>
          </div>
          <div className="p-2 min-[1600px]:col-span-1 col-span-2 bg-white shadow-md  rounded-md">
            <PieBasicChart
              _data={data}
            />
          </div>
          <div className="  col-span-4 ">
            <div className=" w-full">
              <BasicChart data={data} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
