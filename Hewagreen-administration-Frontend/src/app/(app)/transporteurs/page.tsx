"use client";
import useAuth from "@/controller/hooks/useAuth";
import { _transporteurs } from "@/controller/tanstack/transporteurs/getTransporteurs.service";
import {
  useDeleteTransporteur,
  useRejeterTransporteur,
  useToggleStatutTransporteur,
  useCreerCompteTransporteur,
} from "@/controller/tanstack/transporteurs/useTransporteurWorkflow";
import { frenchFormattedDate } from "@/lib/dates";
import LayoutCompWithTable from "@/view/model/LayoutCompWithTable";
import { Popconfirm, Table, Tag } from "antd";
import { Trash2 } from "lucide-react";
import React, { useState } from "react";
import { useQuery } from "react-query";
import { Button } from "@/components/ui/button";
import SpinLoader from "@/components/global/lazy/SpinLoader";

const LIBELLE_STATUT: Record<string, { label: string; color: string }> = {
  en_attente: { label: "En attente", color: "orange" },
  active: { label: "Active", color: "green" },
  rejetee: { label: "Rejetée", color: "red" },
  inactive: { label: "Inactive", color: "default" },
};

/**
 * Gestion des transporteurs partenaires - demandes "Devenir transporteur"
 * (e-commerce) à valider : création de compte (PIN + SMS, voir
 * controller.transporteurs.ts creerCompte()) ou rejet. Activation/
 * désactivation des transporteurs déjà actifs.
 */
const Home = () => {
  const { token } = useAuth();
  const [filtreStatut, setFiltreStatut] = useState<string | undefined>(undefined);
  const { data, isLoading } = useQuery(
    ["auth-transporteurs", filtreStatut],
    () => _transporteurs(token!, filtreStatut),
    { enabled: Boolean(token), retry: (count, error: any) => error?.response?.status !== 401 && count < 2 }
  );

  const { mutateAsync: deleteTransporteur } = useDeleteTransporteur();
  const { mutateAsync: rejeterTransporteur } = useRejeterTransporteur();
  const { mutateAsync: toggleStatut } = useToggleStatutTransporteur();
  const { mutateAsync: creerCompte } = useCreerCompteTransporteur();

  const handleRejeter = (id: number) => {
    const motif = window.prompt("Motif du rejet de cette demande de transporteur :");
    if (!motif) return;
    rejeterTransporteur({ id, motif_rejet: motif, token: token! });
  };

  const rows = data?.data?.rows || [];

  return (
    <div>
      <LayoutCompWithTable
        title="Transporteurs partenaires"
        btn={
          <div className="w-full md:w-auto md:mr-4 flex gap-4 items-center">
            <select
              value={filtreStatut || ""}
              onChange={(e) => setFiltreStatut(e.target.value || undefined)}
              className="border rounded-md px-3 py-1.5 text-sm"
            >
              <option value="">Tous les statuts</option>
              {Object.entries(LIBELLE_STATUT).map(([value, { label }]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
        }
        content={
          isLoading ? (
            <SpinLoader />
          ) : (
            <Table
              dataSource={rows}
              rowKey="id"
              columns={[
                { title: "N°", render: (_, __, i) => i + 1, width: "3rem" },
                { title: "Nom", dataIndex: "nom", render: (_, item: any) => <strong>{item.nom}</strong> },
                { title: "Contact", render: (_, item: any) => <span>{item.phone} {item.email ? `· ${item.email}` : ""}</span> },
                {
                  title: "Statut",
                  dataIndex: "statut",
                  render: (_, item: any) => {
                    const s = LIBELLE_STATUT[item.statut] || LIBELLE_STATUT.en_attente;
                    return <Tag color={s.color}>{s.label}</Tag>;
                  },
                },
                { title: "Créé le", render: (_, item: any) => frenchFormattedDate(item.createdAt) },
                {
                  title: "Partenariat",
                  align: "center",
                  render: (_, item: any) => (
                    <div className="flex gap-2 justify-center flex-wrap">
                      {item.statut === "en_attente" && !item.id_responsable && (
                        <>
                          <Popconfirm
                            title="Créer le compte de connexion"
                            description="Un code PIN sera généré et envoyé par SMS au numéro du transporteur."
                            okText="Créer"
                            cancelText="Annuler"
                            onConfirm={() => creerCompte({ id: item.id, token: token! })}
                          >
                            <Button size="sm">Créer le compte</Button>
                          </Popconfirm>
                          <Button size="sm" variant="destructive" onClick={() => handleRejeter(item.id)}>
                            Rejeter
                          </Button>
                        </>
                      )}
                      {(item.statut === "active" || item.statut === "inactive") && (
                        <Popconfirm
                          title={item.statut === "active" ? "Désactiver ce transporteur ?" : "Réactiver ce transporteur ?"}
                          okText="OUI"
                          cancelText="NON"
                          onConfirm={() => toggleStatut({ id: item.id, token: token! })}
                        >
                          <Button size="sm" variant="outline">
                            {item.statut === "active" ? "Désactiver" : "Activer"}
                          </Button>
                        </Popconfirm>
                      )}
                    </div>
                  ),
                },
                {
                  title: "Supprimer",
                  align: "center",
                  render: (_, item: any) => (
                    <Popconfirm
                      title="Suppression transporteur"
                      description="Voulez-vous vraiment supprimer ce transporteur ?"
                      okText="OUI"
                      cancelText="NON"
                      onConfirm={() => deleteTransporteur({ id: item.id, token: token! })}
                    >
                      <Tag color="volcano" className="p-2 cursor-pointer">
                        <Trash2 size={16} />
                      </Tag>
                    </Popconfirm>
                  ),
                },
              ]}
            />
          )
        }
      />
    </div>
  );
};

export default Home;
