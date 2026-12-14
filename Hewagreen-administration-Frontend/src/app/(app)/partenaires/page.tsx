"use client";
import useAuth from "@/controller/hooks/useAuth";
import { _partenaires } from "@/controller/tanstack/partenaires/getPartenaires.service";
import {
  useAddPartenaire,
  useDeletePartenaire,
  useRejeterPartenaire,
  useToggleStatutPartenaire,
  useValiderPartenaire,
} from "@/controller/tanstack/partenaires/usePartenaireWorkflow";
import { frenchFormattedDate } from "@/lib/dates";
import LayoutCompWithTable from "@/view/model/LayoutCompWithTable";
import { Drawer, Form, Input, Popconfirm, Row, Col, Space, Table, Tag } from "antd";
import { Trash2 } from "lucide-react";
import React, { useState } from "react";
import { useQuery } from "react-query";
import { Button } from "@/components/ui/button";
import SpinLoader from "@/components/global/lazy/SpinLoader";
import Loader from "@/components/global/loader/Loader";

const LIBELLE_STATUT: Record<string, { label: string; color: string }> = {
  en_attente: { label: "En attente", color: "orange" },
  active: { label: "Active", color: "green" },
  rejetee: { label: "Rejetée", color: "red" },
  inactive: { label: "Inactive", color: "default" },
};

/**
 * Gestion des "autres partenaires" (ONG, fournisseurs, institutions, etc.) -
 * distinct des banques (voir /banques) : compte de connexion (PIN + SMS)
 * optionnel, voir controller.partenaires.ts validerEtCreerCompte().
 */
const Home = () => {
  const { token } = useAuth();
  const [filtreStatut, setFiltreStatut] = useState<string | undefined>(undefined);
  const { data, isLoading, refetch } = useQuery(
    ["auth-partenaires", filtreStatut],
    () => _partenaires(token!, filtreStatut),
    { enabled: Boolean(token), retry: (count, error: any) => error?.response?.status !== 401 && count < 2 }
  );

  const { mutateAsync: addPartenaire, isLoading: isSaving } = useAddPartenaire();
  const { mutateAsync: deletePartenaire } = useDeletePartenaire();
  const { mutateAsync: rejeterPartenaire } = useRejeterPartenaire();
  const { mutateAsync: toggleStatut } = useToggleStatutPartenaire();
  const { mutateAsync: validerPartenaire } = useValiderPartenaire();

  const [open, setOpen] = useState(false);
  const [credentials, setCredentials] = useState({ nom: "", type: "", email: "", phone: "", description: "" });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCredentials({ ...credentials, [e.target.name]: e.target.value });
  };

  const handleSubmit = async () => {
    await addPartenaire({ credentials, token: token! });
    setOpen(false);
    setCredentials({ nom: "", type: "", email: "", phone: "", description: "" });
    refetch();
  };

  const handleRejeter = (id: number) => {
    const motif = window.prompt("Motif du rejet de cette demande de partenariat :");
    if (!motif) return;
    rejeterPartenaire({ id, motif_rejet: motif, token: token! });
  };

  const rows = data?.data?.rows || [];

  return (
    <div>
      <LayoutCompWithTable
        title="Autres partenaires"
        btn={
          <>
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
              <Button onClick={() => setOpen(true)}>Ajouter un partenaire</Button>
            </div>

            <Drawer
              title="Ajouter un partenaire"
              width={600}
              onClose={() => setOpen(false)}
              open={open}
              extra={
                <Space>
                  <Button onClick={handleSubmit}>{isSaving ? <Loader /> : "Enregistrer"}</Button>
                </Space>
              }
            >
              <Form layout="vertical">
                <Row gutter={16}>
                  <Col span={12}>
                    <Form.Item label="Nom" required>
                      <Input name="nom" value={credentials.nom} onChange={handleChange} placeholder="Nom du partenaire" />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item label="Type">
                      <Input name="type" value={credentials.type} onChange={handleChange} placeholder="ONG, fournisseur, ..." />
                    </Form.Item>
                  </Col>
                </Row>
                <Row gutter={16}>
                  <Col span={12}>
                    <Form.Item label="Téléphone">
                      <Input name="phone" value={credentials.phone} onChange={handleChange} placeholder="+243..." />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item label="Email">
                      <Input name="email" value={credentials.email} onChange={handleChange} placeholder="email@partenaire.cd" />
                    </Form.Item>
                  </Col>
                </Row>
                <Row gutter={16}>
                  <Col span={24}>
                    <Form.Item label="Description">
                      <Input.TextArea name="description" value={credentials.description} onChange={handleChange as any} rows={3} />
                    </Form.Item>
                  </Col>
                </Row>
              </Form>
            </Drawer>
          </>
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
                { title: "Type", dataIndex: "type", render: (_, item: any) => item.type || "—" },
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
                      {item.statut === "en_attente" && (
                        <>
                          <Popconfirm
                            title="Valider cette demande"
                            description={item.phone ? "Un compte sera créé et un PIN envoyé par SMS." : "Aucun téléphone : validation sans compte de connexion."}
                            okText="Valider"
                            cancelText="Annuler"
                            onConfirm={() => validerPartenaire({ id: item.id, token: token! })}
                          >
                            <Button size="sm">Valider</Button>
                          </Popconfirm>
                          <Button size="sm" variant="destructive" onClick={() => handleRejeter(item.id)}>
                            Rejeter
                          </Button>
                        </>
                      )}
                      {(item.statut === "active" || item.statut === "inactive") && (
                        <Popconfirm
                          title={item.statut === "active" ? "Désactiver ce partenaire ?" : "Réactiver ce partenaire ?"}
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
                      title="Suppression partenaire"
                      description="Voulez-vous vraiment supprimer ce partenaire ?"
                      okText="OUI"
                      cancelText="NON"
                      onConfirm={() => deletePartenaire({ id: item.id, token: token! })}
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
