"use client";
import React, { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "react-query";
import { Breadcrumb, Tabs, Tag, Avatar, Empty, Spin, DatePicker, Popconfirm, Table } from "antd";
import useAuth from "@/controller/hooks/useAuth";
import { _cooperativeDashboard, _rejeterCooperative } from "@/controller/tanstack/cooperative/getCooperative.service";
import useValiderCooperative from "@/controller/tanstack/cooperative/useValiderCooperative";
import useRejeterCooperative from "@/controller/tanstack/cooperative/useRejeterCooperative";
import useDesactiverCooperative from "@/controller/tanstack/cooperative/useDesactiverCooperative";
import usePosAccessCooperative from "@/controller/tanstack/cooperative/usePosAccessCooperative";
import { baseURL } from "@/controller/api/config/baseUrl";
import { Button } from "@/components/ui/button";
import dayjs from "dayjs";

const { RangePicker } = DatePicker;

const StatutTag = ({ statut }: { statut?: string }) => {
  const s = statut || "active";
  const color = s === "active" ? "green" : s === "rejetee" ? "red" : s === "inactive" ? "default" : "orange";
  const label = s === "active" ? "Active" : s === "rejetee" ? "Rejetée" : s === "inactive" ? "Inactive" : "En attente";
  return <Tag color={color}>{label}</Tag>;
};

const Kpi = ({ title, value, sub }: { title: string; value: React.ReactNode; sub?: string }) => (
  <div className="bg-white shadow-md rounded-md p-4 flex flex-col gap-1">
    <p className="text-xs text-gray-500">{title}</p>
    <p className="text-2xl font-bold">{value}</p>
    {sub && <p className="text-xs text-gray-400">{sub}</p>}
  </div>
);

export default function CooperativeDashboardPage() {
  const params = useParams();
  const id = Number(params?.id);
  const router = useRouter();
  const { token, isSuperAdmin } = useAuth();
  const [periode, setPeriode] = useState<[string, string] | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [motifRejet, setMotifRejet] = useState("");

  const { data, isLoading, isError, refetch } = useQuery(
    ["coop-dashboard", id, periode],
    () => _cooperativeDashboard(id, token!, periode ? { date_debut: periode[0], date_fin: periode[1] } : undefined),
    { enabled: Boolean(token) && Boolean(id) && isSuperAdmin }
  );

  const { mutateAsync: valider } = useValiderCooperative();
  const { mutateAsync: desactiver } = useDesactiverCooperative();
  const { mutateAsync: posAccess } = usePosAccessCooperative();

  const handleRejeter = async () => {
    await _rejeterCooperative(id, motifRejet, token!);
    setRejectOpen(false);
    setMotifRejet("");
    refetch();
  };

  const handlePosAccess = async () => {
    const result = await posAccess({ useid: id, token: token! });
    if (result?.url) window.open(result.url, "_blank");
  };

  if (!isSuperAdmin) {
    return <Empty description="Réservé au super_admin" className="mt-20" />;
  }

  return (
    <div className="p-4">
      <Breadcrumb
        items={[
          { title: <a onClick={() => router.push("/cooperative")}>Coopératives</a> },
          { title: data?.profil?.cooperative || "Mini-dashboard" },
        ]}
      />
      <div className="flex justify-between items-center my-4">
        <Button onClick={() => router.push("/cooperative")}>&larr; Retour à la liste</Button>
        <RangePicker
          onChange={(vals) => setPeriode(vals ? [vals[0]!.toISOString(), vals[1]!.toISOString()] : null)}
          placeholder={["Date début", "Date fin"]}
        />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20"><Spin size="large" /></div>
      ) : isError || !data ? (
        <Empty description="Impossible de charger ce dashboard">
          <Button onClick={() => refetch()}>Réessayer</Button>
        </Empty>
      ) : (
        <>
          <div className="flex items-center gap-4 mb-4 bg-white shadow-md rounded-md p-4">
            <Avatar src={`${baseURL}/${data.profil?.logo}`} size={64} />
            <div className="flex-1">
              <p className="text-xl font-bold">{data.profil?.cooperative} ({data.profil?.sigle})</p>
              <p className="text-sm text-gray-500">{data.profil?.adresse} · {data.profil?.phone}</p>
            </div>
            <StatutTag statut={data.profil?.statut} />
          </div>

          <Tabs
            items={[
              {
                key: "overview",
                label: "Vue d'ensemble",
                children: (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Kpi title="Membres digitalisés" value={`${data.profil?.membres_digitalises ?? 0} / ${data.profil?.nombre_membres_declares ?? '—'}`}
                      sub={data.profil?.taux_digitalisation_membres !== null ? `${data.profil?.taux_digitalisation_membres}% digitalisés` : "Effectif déclaré manquant"} />
                    <Kpi title="Ventes" value={Object.entries(data.kpis?.ventes?.valorisation || {}).map(([cur, v]: any) => `${v} ${cur}`).join(' / ') || '0'}
                      sub={`${data.kpis?.ventes?.count ?? 0} commande(s) payée(s)`} />
                    <Kpi title="Approvisionnements" value={data.kpis?.approvisionnements?.quantite_totale ?? 0}
                      sub={`${data.kpis?.approvisionnements?.count ?? 0} livraison(s)`} />
                    <Kpi title="Crédits" value={`${data.kpis?.credits?.cooperative?.count ?? 0} coop / ${data.kpis?.credits?.membre?.count ?? 0} membres`}
                      sub={data.kpis?.credits?.membre?.taux_remboursement_interne_pct !== null ? `${data.kpis.credits.membre.taux_remboursement_interne_pct}% remboursement interne` : "Aucun crédit membre clôturé"} />
                    <Kpi title="Stocks" value={data.kpis?.stocks?.count ?? 0} sub="transactions de stock" />
                    <Kpi title="Dossier de crédit" value={data.dossier_credit ? `${data.dossier_credit.score}/100 (${data.dossier_credit.classe})` : "Aucun"}
                      sub={data.dossier_credit?.reference} />
                  </div>
                ),
              },
              {
                key: "membres",
                label: "Membres & gouvernance",
                children: (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <Kpi title="Membres actifs (digitalisés)" value={data.membres?.membres_actifs ?? 0} />
                    <Kpi title="Femmes" value={data.membres?.femmes ?? 0} />
                    <Kpi title="Effectif déclaré" value={data.profil?.nombre_membres_declares ?? "Non déclaré"} />
                    <Kpi title="Date de création" value={data.profil?.date_creation || "Non renseignée"} />
                    <Kpi title="Taux remboursement interne" value={data.kpis?.credits?.membre?.taux_remboursement_interne_pct !== null ? `${data.kpis.credits.membre.taux_remboursement_interne_pct}%` : "N/A"} />
                  </div>
                ),
              },
              {
                key: "activites",
                label: "Activités & transactions",
                children: (
                  <Table
                    rowKey={(r: any, i) => `${r.type}-${i}`}
                    dataSource={data.activites_recentes || []}
                    locale={{ emptyText: <Empty description="Aucune activité récente" /> }}
                    pagination={false}
                    columns={[
                      { title: "Date", dataIndex: "date", render: (d: string) => d ? dayjs(d).format("DD/MM/YYYY HH:mm") : "-" },
                      { title: "Type", dataIndex: "type" },
                      { title: "Libellé", dataIndex: "libelle" },
                      { title: "Référence", dataIndex: "reference" },
                      { title: "Statut", dataIndex: "statut", render: (s: any) => s !== undefined && s !== null ? <Tag>{String(s)}</Tag> : null },
                    ]}
                  />
                ),
              },
              {
                key: "actions",
                label: "Actions de gestion",
                children: (
                  <div className="flex flex-wrap gap-3">
                    {data.profil?.statut === "en_attente" && (
                      <>
                        <Popconfirm title="Valider cette coopérative ?" onConfirm={() => valider({ useid: id, token: token! }).then(() => refetch())}>
                          <Button>Valider</Button>
                        </Popconfirm>
                        <Button variant="destructive" onClick={() => setRejectOpen(true)}>Rejeter</Button>
                      </>
                    )}
                    {data.profil?.statut === "active" && (
                      <Popconfirm title="Désactiver cette coopérative ?" onConfirm={() => desactiver({ useid: id, token: token! }).then(() => refetch())}>
                        <Button variant="outline">Désactiver</Button>
                      </Popconfirm>
                    )}
                    {(data.profil?.statut === "inactive" || data.profil?.statut === "rejetee") && (
                      <Popconfirm title="Activer cette coopérative ?" onConfirm={() => valider({ useid: id, token: token! }).then(() => refetch())}>
                        <Button>Activer</Button>
                      </Popconfirm>
                    )}
                    {data.profil?.statut === "active" && (
                      <Button onClick={handlePosAccess}>Se connecter (POS mobile)</Button>
                    )}
                    <Button variant="outline" onClick={() => router.push("/cooperative")}>Modifier (depuis la liste)</Button>
                    {rejectOpen && (
                      <div className="w-full flex gap-2 items-center mt-2">
                        <input
                          className="border rounded px-2 py-1 flex-1"
                          placeholder="Motif du rejet"
                          value={motifRejet}
                          onChange={(e) => setMotifRejet(e.target.value)}
                        />
                        <Button onClick={handleRejeter}>Confirmer le rejet</Button>
                      </div>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </>
      )}
    </div>
  );
}
