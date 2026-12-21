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

// Trajets proposés par le transporteur dans sa demande (prix par kg ou par sac).
const prixLisible = (t: any) =>
  `${Number(t.prix).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} ${t.devise} / ${t.unite === "kg" ? "kg" : "sac"}`;
const trajetsDe = (item: any): any[] => (Array.isArray(item?.trajets) ? item.trajets : []);
const UNITES_DELAI: Record<string, [string, string]> = { heure: ["heure", "heures"], jour: ["jour", "jours"], semaine: ["semaine", "semaines"], mois: ["mois", "mois"] };
const delaiLisible = (t: any) => {
  const u = UNITES_DELAI[t?.delai_unite];
  const n = Number(t?.delai);
  return u && n >= 1 ? `${n} ${n > 1 ? u[1] : u[0]}` : "—";
};

const LIBELLE_STATUT: Record<string, { label: string; color: string }> = {
  en_attente: { label: "En attente", color: "orange" },
  active: { label: "Active", color: "green" },
  rejetee: { label: "Rejetée", color: "red" },
  inactive: { label: "Inactive", color: "default" },
};

/**
 * Gestion des transporteurs partenaires - demandes "Devenir transporteur"
 * (espace transporteur de l'e-commerce : contact, trajets et prix par kg ou
 * par sac, visibles en dépliant la ligne) à valider : création de compte (PIN + SMS, voir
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
              scroll={{ x: 1000 }}
              expandable={{
                rowExpandable: (item: any) => trajetsDe(item).length > 0 || Boolean(item.description) || Boolean(item.motif_rejet),
                expandedRowRender: (item: any) => (
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <p className="mb-2 text-xs font-semibold uppercase text-gray-500">Trajets, délais et prix</p>
                      {trajetsDe(item).length === 0 ? (
                        <p className="text-sm text-gray-500">Aucun trajet indiqué.</p>
                      ) : (
                        <table className="w-full text-sm">
                          <tbody>
                            {trajetsDe(item).map((t: any, i: number) => (
                              <tr key={i} className="border-b last:border-0">
                                <td className="py-1.5 pr-3">{t.depart} → {t.arrivee}</td>
                                <td className="py-1.5 pr-3 text-gray-500">Livraison : {delaiLisible(t)}</td>
                                <td className="py-1.5 text-right font-semibold">{prixLisible(t)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                    <div className="space-y-3 text-sm">
                      {item.description && (
                        <div>
                          <p className="mb-1 text-xs font-semibold uppercase text-gray-500">Informations complémentaires</p>
                          <p className="whitespace-pre-wrap text-gray-700">{item.description}</p>
                        </div>
                      )}
                      {item.motif_rejet && (
                        <div>
                          <p className="mb-1 text-xs font-semibold uppercase text-gray-500">Motif du rejet</p>
                          <p className="text-red-700">{item.motif_rejet}</p>
                        </div>
                      )}
                    </div>
                  </div>
                ),
              }}
              columns={[
                { title: "N°", render: (_, __, i) => i + 1, width: "3rem" },
                { title: "Nom", dataIndex: "nom", render: (_, item: any) => <strong>{item.nom}</strong> },
                {
                  title: "Contact",
                  render: (_, item: any) => (
                    <div className="text-sm">
                      {item.contact_nom && <div className="font-medium">{item.contact_nom}</div>}
                      <div className="text-gray-600">{item.phone}{item.email ? ` · ${item.email}` : ""}</div>
                    </div>
                  ),
                },
                {
                  title: "Trajets et prix",
                  render: (_, item: any) => {
                    const ts = trajetsDe(item);
                    if (!ts.length) return <span className="text-xs text-gray-400">—</span>;
                    return (
                      <div className="text-xs">
                        <div>{ts[0].depart} → {ts[0].arrivee} : <strong>{prixLisible(ts[0])}</strong> · {delaiLisible(ts[0])}</div>
                        {ts.length > 1 && <div className="text-gray-500">+ {ts.length - 1} autre(s) trajet(s), voir le détail</div>}
                      </div>
                    );
                  },
                },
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
