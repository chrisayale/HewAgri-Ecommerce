"use client";
import React, { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "react-query";
import { Breadcrumb, Tabs, Tag, Avatar, Empty, Spin, DatePicker, Popconfirm, Table, Progress } from "antd";
import useAuth from "@/controller/hooks/useAuth";
import { _codeAccesCooperative, _cooperativeDashboard, _rejeterCooperative } from "@/controller/tanstack/cooperative/getCooperative.service";
import { _recapitulatifReversements, _reversementManuel, _reversementAutomatique } from "@/controller/tanstack/reversements/getReversements.service";
import { _listerFraisTransfert, _configurerFraisTransfert } from "@/controller/tanstack/fraistransfert/getFraisTransfert.service";
import useValiderCooperative from "@/controller/tanstack/cooperative/useValiderCooperative";
import useRejeterCooperative from "@/controller/tanstack/cooperative/useRejeterCooperative";
import useDesactiverCooperative from "@/controller/tanstack/cooperative/useDesactiverCooperative";
import usePosAccessCooperative from "@/controller/tanstack/cooperative/usePosAccessCooperative";
import { baseURL } from "@/controller/api/config/baseUrl";
import { Button } from "@/components/ui/button";
import dayjs from "dayjs";
import axios from "axios";
import { toast } from "@/components/ui/use-toast";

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
  // Ajout progressif d'un document (voir helper.formalisation.ts) - un à la
  // fois, jamais un lot imposé d'un coup.
  const [docCategorie, setDocCategorie] = useState("");
  const [docType, setDocType] = useState("additionnel");
  const [docFichier, setDocFichier] = useState<File | null>(null);
  const [docLoading, setDocLoading] = useState(false);

  // Règlement KivuGreen-HewAgri -> Coopérative (voir controller.reversements.ts).
  const OPERATEURS_REVERSEMENT = ["M-Pesa", "Airtel Money", "Orange Money", "Afrimoney", "Banque"];
  const [manuelForm, setManuelForm] = useState({ montant: "", currency: "CDF", operateur: "", numero_transaction: "" });
  const [manuelFichier, setManuelFichier] = useState<File | null>(null);
  const [manuelLoading, setManuelLoading] = useState(false);
  const [autoLoading, setAutoLoading] = useState(false);

  const {
    data: recapReversements,
    isLoading: recapLoading,
    refetch: refetchRecap,
  } = useQuery(
    ["reversements-recap", id],
    () => _recapitulatifReversements(id, token!),
    { enabled: Boolean(token) && Boolean(id) && isSuperAdmin }
  );

  const handleReversementManuel = async () => {
    if (!manuelForm.montant || !manuelForm.operateur || !manuelForm.numero_transaction || !manuelFichier) {
      toast({ description: "Montant, opérateur, numéro de transaction et capture d'écran sont obligatoires." });
      return;
    }
    setManuelLoading(true);
    try {
      const formData = new FormData();
      formData.append("id_cooperative", String(id));
      formData.append("montant", manuelForm.montant);
      formData.append("currency", manuelForm.currency);
      formData.append("operateur", manuelForm.operateur);
      formData.append("numero_transaction", manuelForm.numero_transaction);
      formData.append("capture_ecran", manuelFichier);
      await _reversementManuel(formData, token!);
      toast({ description: "Reversement manuel enregistré avec succès." });
      setManuelForm({ montant: "", currency: "CDF", operateur: "", numero_transaction: "" });
      setManuelFichier(null);
      refetchRecap();
    } catch (error: any) {
      toast({ description: error?.message || "Erreur lors de l'enregistrement du reversement manuel." });
    } finally {
      setManuelLoading(false);
    }
  };

  const handleReversementAutomatique = async (montant: number, currency: string) => {
    setAutoLoading(true);
    try {
      await _reversementAutomatique({ id_cooperative: id, montant, currency }, token!);
      toast({ description: "Paiement automatique lancé vers la coopérative." });
      refetchRecap();
    } catch (error: any) {
      toast({ description: error?.message || "Erreur lors du paiement automatique à la coopérative." });
    } finally {
      setAutoLoading(false);
    }
  };

  const {
    data: fraisTransfertData,
    isLoading: fraisTransfertLoading,
    refetch: refetchFraisTransfert,
  } = useQuery(
    ["fraistransfert", id],
    () => _listerFraisTransfert(id, token!),
    { enabled: Boolean(token) && Boolean(id) && isSuperAdmin }
  );
  const [fraisEnEdition, setFraisEnEdition] = useState<Record<number, string>>({});
  const [fraisLoadingId, setFraisLoadingId] = useState<number | null>(null);

  const handleConfigurerFraisTransfert = async (idproduit: number) => {
    const montant = parseFloat(fraisEnEdition[idproduit]);
    if (isNaN(montant) || montant < 0) {
      toast({ description: "Montant invalide." });
      return;
    }
    setFraisLoadingId(idproduit);
    try {
      await _configurerFraisTransfert(id, idproduit, montant, token!);
      toast({ description: "Frais de transfert enregistré avec succès." });
      refetchFraisTransfert();
    } catch (error: any) {
      toast({ description: error?.message || "Erreur lors de l'enregistrement du frais de transfert." });
    } finally {
      setFraisLoadingId(null);
    }
  };

  const handleAjouterDocument = async () => {
    if (!docCategorie || !docFichier) {
      toast({ description: "Précisez la catégorie et choisissez un fichier." });
      return;
    }
    setDocLoading(true);
    try {
      const formData = new FormData();
      formData.append("categorie", docCategorie);
      formData.append("type", docType);
      formData.append("fichier", docFichier);
      await axios.post(`${baseURL}/api/cooperatives/cooperative/${id}/documents`, formData, {
        headers: { "Content-Type": "multipart/form-data", "x-ecommerce-kgreen-api": "Bearer " + token },
      });
      toast({ description: "Document ajouté avec succès." });
      setDocCategorie("");
      setDocFichier(null);
      refetch();
    } catch (error: any) {
      toast({ description: error?.response?.data?.message || "Erreur lors de l'ajout du document." });
    } finally {
      setDocLoading(false);
    }
  };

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
    if (result?.data?.url) window.open(result.data.url, "_blank");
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
                  <>
                  <div className="bg-white shadow-md rounded-md p-4 mb-4">
                    <div className="flex justify-between items-center mb-2">
                      <p className="text-sm font-semibold">Niveau de digitalisation</p>
                      <p className="text-2xl font-bold">{data.profil?.taux_digitalisation_membres ?? 0}%</p>
                    </div>
                    <Progress
                      percent={data.profil?.taux_digitalisation_membres ?? 0}
                      status={(data.profil?.taux_digitalisation_membres ?? 0) >= 70 ? "success" : "active"}
                      strokeColor={(data.profil?.taux_digitalisation_membres ?? 0) >= 40 ? undefined : "#ff4d4f"}
                    />
                    <p className="text-xs text-gray-400 mt-2">
                      60% du score = membres réellement enregistrés / membres déclarés
                      {" "}({data.profil?.membres_digitalises ?? 0} / {data.profil?.nombre_membres_declares ?? "—"}
                      {data.profil?.digitalisation?.ratio_membres_pct != null ? ` = ${data.profil.digitalisation.ratio_membres_pct}%` : ""}).
                      {" "}20% complétude du profil ({data.profil?.digitalisation?.score_completude ?? 0}/20) + 20% activité/traçabilité ({data.profil?.digitalisation?.score_activite ?? 0}/20).
                    </p>
                  </div>
                  <div className="bg-white shadow-md rounded-md p-4 mb-4">
                    <div className="flex justify-between items-center mb-2">
                      <p className="text-sm font-semibold">
                        Niveau de formalisation
                        {" — "}
                        <Tag color={data.profil?.isformel ? "green" : "orange"}>{data.profil?.isformel ? "Formelle" : "Informelle"}</Tag>
                      </p>
                      <p className="text-2xl font-bold">{data.profil?.formalisation?.score_total ?? 0}%</p>
                    </div>
                    <Progress
                      percent={data.profil?.formalisation?.score_total ?? 0}
                      status={(data.profil?.formalisation?.score_total ?? 0) >= 75 ? "success" : "active"}
                      strokeColor={(data.profil?.formalisation?.score_total ?? 0) >= 50 ? undefined : "#ff4d4f"}
                    />
                    <p className="text-xs text-gray-400 mt-2">
                      Palier : <strong>{data.profil?.formalisation?.palier ?? "Informel"}</strong>
                      {data.profil?.forme_juridique ? ` · Forme juridique : ${data.profil.forme_juridique}` : ""}
                      {" "}· Documents additionnels : {data.profil?.formalisation?.nb_documents_additionnels ?? 0}
                      {" "}· Import-export : {data.profil?.formalisation?.nb_documents_import_export ?? 0}
                    </p>
                    {!!data.profil?.formalisation?.documents_obligatoires?.length && (
                      <div className="flex flex-wrap gap-2 mt-3">
                        {data.profil.formalisation.documents_obligatoires.map((d: any) => (
                          <Tag key={d.categorie} color={d.satisfait ? "green" : "red"}>
                            {d.satisfait ? "✓" : "✗"} {d.libelle}
                          </Tag>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Kpi title="Membres digitalisés" value={`${data.profil?.membres_digitalises ?? 0} / ${data.profil?.nombre_membres_declares ?? '—'}`}
                      sub={data.profil?.taux_digitalisation_membres !== null ? `${data.profil?.taux_digitalisation_membres}% digitalisation globale` : "Effectif déclaré manquant"} />
                    <Kpi title="Ventes" value={Object.entries(data.kpis?.ventes?.valorisation || {}).map(([cur, v]: any) => `${v} ${cur}`).join(' / ') || '0'}
                      sub={`${data.kpis?.ventes?.count ?? 0} commande(s) payée(s)`} />
                    <Kpi title="Commission coopérative" value={Object.entries(data.kpis?.ventes?.commission_cooperative || {}).map(([cur, v]: any) => `${v} ${cur}`).join(' / ') || '0'}
                      sub={`Taux appliqué : ${data.profil?.taux_commission_vente ?? 0}%`} />
                    <Kpi title="Net producteurs" value={Object.entries(data.kpis?.ventes?.net_producteurs || {}).map(([cur, v]: any) => `${v} ${cur}`).join(' / ') || '0'}
                      sub="Montant reversé après commission" />
                    <Kpi title="Approvisionnements" value={data.kpis?.approvisionnements?.quantite_totale ?? 0}
                      sub={`${data.kpis?.approvisionnements?.count ?? 0} livraison(s)`} />
                    <Kpi title="Crédits" value={`${data.kpis?.credits?.cooperative?.count ?? 0} coop / ${data.kpis?.credits?.membre?.count ?? 0} membres`}
                      sub={data.kpis?.credits?.membre?.taux_remboursement_interne_pct !== null ? `${data.kpis.credits.membre.taux_remboursement_interne_pct}% remboursement interne` : "Aucun crédit membre clôturé"} />
                    <Kpi title="Stocks" value={data.kpis?.stocks?.count ?? 0} sub="transactions de stock" />
                    <Kpi title="Dossier de crédit" value={data.dossier_credit ? `${data.dossier_credit.score}/100 (${data.dossier_credit.classe})` : "Aucun"}
                      sub={data.dossier_credit?.reference} />
                  </div>
                  </>
                ),
              },
              {
                key: "membres",
                label: "Membres & gouvernance",
                children: (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <Kpi title="Membres actifs (digitalisés)" value={data.membres?.membres_actifs ?? 0} />
                    <Kpi title="Hommes" value={`${data.membres?.hommes ?? 0}${data.membres?.pourcentage_hommes != null ? ` (${data.membres.pourcentage_hommes}%)` : ''}`} />
                    <Kpi title="Femmes" value={`${data.membres?.femmes ?? 0}${data.membres?.pourcentage_femmes != null ? ` (${data.membres.pourcentage_femmes}%)` : ''}`}
                      sub={data.membres?.non_renseigne ? `${data.membres.non_renseigne} genre non renseigné` : undefined} />
                    <Kpi title="Effectif déclaré" value={data.profil?.nombre_membres_declares ?? "Non déclaré"} />
                    <Kpi title="Date de création" value={data.profil?.date_creation || "Non renseignée"} />
                    <Kpi title="Taux remboursement interne" value={data.kpis?.credits?.membre?.taux_remboursement_interne_pct !== null ? `${data.kpis.credits.membre.taux_remboursement_interne_pct}%` : "N/A"} />
                    <Kpi title="Frais d'adhésion" value={`${data.profil?.frais_adhesion_montant ?? 0}`}
                      sub={`Périodicité : ${data.profil?.frais_adhesion_periodicite ?? '—'}`} />
                    <Kpi title="Période active" value={data.kpis?.adhesions?.periode_actuelle || "Non configurée"} />
                    <Kpi title="Membres à jour" value={`${data.kpis?.adhesions?.membres_a_jour ?? 0} / ${data.kpis?.adhesions?.total_membres ?? 0}`}
                      sub={`${data.kpis?.adhesions?.membres_en_attente ?? 0} en attente`} />
                    <Kpi title="Total encaissé (période)" value={data.kpis?.adhesions?.total_encaisse_periode ?? 0} />
                    <Kpi title="Avec téléphone personnel" value={`${data.statistiques_telephone?.avec_telephone ?? 0}${data.statistiques_telephone?.pourcentage_avec_telephone != null ? ` (${data.statistiques_telephone.pourcentage_avec_telephone}%)` : ''}`} />
                    <Kpi title="Sans téléphone personnel" value={`${data.statistiques_telephone?.sans_telephone ?? 0}${data.statistiques_telephone?.pourcentage_sans_telephone != null ? ` (${data.statistiques_telephone.pourcentage_sans_telephone}%)` : ''}`} />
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
                    {data.profil?.statut === "active" && (
                      <Popconfirm
                        title="Envoyer un nouveau code d'accès ?" okText="Envoyer" cancelText="Annuler"
                        description={`Le code partira au ${data.profil?.phone || "numéro de la coopérative"}. L'ancien ne marchera plus.`}
                        onConfirm={() => _codeAccesCooperative(id, token!).then((m) => { toast({ description: m }); }).catch((e) => { toast({ variant: "destructive", description: e.message }); })}
                      >
                        <Button variant="outline">Envoyer un code d&apos;accès</Button>
                      </Popconfirm>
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

                    <div className="w-full mt-4 border-t pt-4">
                      <p className="font-semibold text-sm mb-2">Ajouter un document (progressif - un à la fois)</p>
                      {!!data.profil?.formalisation?.documents_obligatoires?.length && (
                        <p className="text-xs text-gray-400 mb-2">
                          Catégories obligatoires ({data.profil.forme_juridique}) :{" "}
                          {data.profil.formalisation.documents_obligatoires.map((d: any) => d.categorie).join(", ")}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 items-center">
                        <input
                          className="border rounded px-2 py-1"
                          placeholder="Catégorie (ex. statuts, rccm, id_nat)"
                          value={docCategorie}
                          onChange={(e) => setDocCategorie(e.target.value)}
                        />
                        <select className="border rounded px-2 py-1" value={docType} onChange={(e) => setDocType(e.target.value)}>
                          <option value="obligatoire">Obligatoire</option>
                          <option value="additionnel">Additionnel</option>
                          <option value="import_export">Import-export</option>
                          <option value="bancaire">Bancaire</option>
                        </select>
                        <input type="file" onChange={(e) => setDocFichier(e.target.files?.[0] || null)} />
                        <Button onClick={handleAjouterDocument} disabled={docLoading}>
                          {docLoading ? "Ajout..." : "Ajouter"}
                        </Button>
                      </div>
                    </div>
                  </div>
                ),
              },
              {
                key: "reversements",
                label: "Règlement coopérative",
                children: recapLoading ? (
                  <div className="flex justify-center py-10"><Spin /></div>
                ) : (
                  <div className="flex flex-col gap-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {(["CDF", "USD"] as const).map((devise) => {
                        const r = recapReversements?.recapitulatif?.[devise];
                        if (!r || (!r.total_ventes_encaissees && !r.total_deja_paye)) return null;
                        return (
                          <div key={devise} className="bg-white shadow-md rounded-md p-4">
                            <p className="font-semibold mb-2">Récapitulatif {devise}</p>
                            <div className="grid grid-cols-2 gap-2 text-sm">
                              <span className="text-gray-500">Ventes encaissées</span><span>{r.total_ventes_encaissees} {devise}</span>
                              <span className="text-gray-500">Commission KivuGreen</span><span>{r.total_commission_kivugreen} {devise}</span>
                              <span className="text-gray-500">Net dû coopérative</span><span>{r.total_net_cooperative} {devise}</span>
                              <span className="text-gray-500">Déjà payé</span><span>{r.total_deja_paye} {devise}</span>
                              <span className="font-semibold">Solde restant dû</span>
                              <span className={`font-semibold ${r.solde_restant > 0 ? "text-red-600" : "text-green-600"}`}>{r.solde_restant} {devise}</span>
                            </div>
                            {r.solde_restant > 0 && (
                              <Popconfirm
                                title="Lancer le paiement automatique à la coopérative ?"
                                description={recapReversements?.reversement_api_actif ? undefined : "API de paiement non active - le paiement échouera."}
                                okText="Lancer"
                                cancelText="Annuler"
                                onConfirm={() => handleReversementAutomatique(r.solde_restant, devise)}
                              >
                                <Button className="mt-3" disabled={autoLoading || !recapReversements?.reversement_api_actif}>
                                  {autoLoading ? "Envoi..." : "Lancer le paiement à la coopérative"}
                                </Button>
                              </Popconfirm>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="bg-white shadow-md rounded-md p-4">
                      <p className="font-semibold mb-2">Reversement manuel (Mobile Money / Banque)</p>
                      <div className="flex flex-wrap gap-2 items-center">
                        <input
                          className="border rounded px-2 py-1 w-32"
                          placeholder="Montant à payer"
                          type="number"
                          value={manuelForm.montant}
                          onChange={(e) => setManuelForm((f) => ({ ...f, montant: e.target.value }))}
                        />
                        <select
                          className="border rounded px-2 py-1"
                          value={manuelForm.currency}
                          onChange={(e) => setManuelForm((f) => ({ ...f, currency: e.target.value }))}
                        >
                          <option value="CDF">CDF</option>
                          <option value="USD">USD</option>
                        </select>
                        <select
                          className="border rounded px-2 py-1"
                          value={manuelForm.operateur}
                          onChange={(e) => setManuelForm((f) => ({ ...f, operateur: e.target.value }))}
                        >
                          <option value="">Opérateur</option>
                          {OPERATEURS_REVERSEMENT.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                        <input
                          className="border rounded px-2 py-1 w-48"
                          placeholder="Numéro de transaction"
                          value={manuelForm.numero_transaction}
                          onChange={(e) => setManuelForm((f) => ({ ...f, numero_transaction: e.target.value }))}
                        />
                        <input type="file" accept="image/*" onChange={(e) => setManuelFichier(e.target.files?.[0] || null)} />
                        <Button onClick={handleReversementManuel} disabled={manuelLoading}>
                          {manuelLoading ? "Enregistrement..." : "Enregistrer le reversement"}
                        </Button>
                      </div>
                      <p className="text-xs text-gray-400 mt-2">La capture d&apos;écran du paiement Mobile Money est obligatoire.</p>
                    </div>

                    <Table
                      rowKey="id"
                      dataSource={recapReversements?.historique || []}
                      locale={{ emptyText: <Empty description="Aucun reversement enregistré" /> }}
                      pagination={false}
                      columns={[
                        { title: "Date", dataIndex: "createdAt", render: (d: string) => d ? dayjs(d).format("DD/MM/YYYY HH:mm") : "-" },
                        { title: "Montant", key: "montant", render: (_, r: any) => `${r.montant} ${r.currency}` },
                        { title: "Mode", dataIndex: "mode", render: (m: string) => m === "automatique_api" ? "Automatique (API)" : "Manuel" },
                        { title: "Opérateur", dataIndex: "operateur" },
                        { title: "N° transaction", dataIndex: "numero_transaction" },
                        {
                          title: "Statut", dataIndex: "statut", render: (s: string) => (
                            <Tag color={s === "reussi" ? "green" : s === "echoue" ? "red" : "orange"}>{s}</Tag>
                          ),
                        },
                      ]}
                    />
                  </div>
                ),
              },
              {
                key: "fraistransfert",
                label: "Frais de transfert",
                children: fraisTransfertLoading ? (
                  <div className="flex justify-center py-10"><Spin /></div>
                ) : (
                  <div className="flex flex-col gap-4">
                    {!!fraisTransfertData?.nombre_non_configures && (
                      <div className="bg-orange-50 border border-orange-300 text-orange-700 rounded-md p-3 text-sm">
                        ⚠ {fraisTransfertData.nombre_non_configures} produit(s) sans frais de transfert configuré - leur prix e-commerce n&apos;inclut encore que le prix coopérative.
                      </div>
                    )}
                    <p className="text-xs text-gray-400">
                      Trajet coopérative → entrepôt KivuGreen, par produit, selon son unité de mesure principale. Prix e-commerce = Prix coopérative + Frais de transfert.
                    </p>
                    <Table
                      rowKey="id_produit"
                      dataSource={fraisTransfertData?.produits || []}
                      locale={{ emptyText: <Empty description="Cette coopérative n'a encore aucun produit mis en ligne" /> }}
                      pagination={false}
                      columns={[
                        { title: "Produit", dataIndex: "produit" },
                        { title: "Unité de mesure principale", dataIndex: "unite_mesure" },
                        {
                          title: "Frais de transfert (CDF / unité)", key: "montant_cdf", render: (_, p: any) => (
                            <input
                              className="border rounded px-2 py-1 w-32"
                              type="number"
                              placeholder={p.montant_cdf ?? "Non configuré"}
                              defaultValue={p.montant_cdf ?? ""}
                              onChange={(e) => setFraisEnEdition((f) => ({ ...f, [p.id_produit]: e.target.value }))}
                            />
                          ),
                        },
                        {
                          title: "Statut", key: "configure", render: (_, p: any) => (
                            <Tag color={p.configure ? "green" : "orange"}>{p.configure ? "Configuré" : "Non configuré"}</Tag>
                          ),
                        },
                        {
                          title: "Action", key: "action", render: (_, p: any) => (
                            <Button size="sm" disabled={fraisLoadingId === p.id_produit} onClick={() => handleConfigurerFraisTransfert(p.id_produit)}>
                              {fraisLoadingId === p.id_produit ? "..." : "Enregistrer"}
                            </Button>
                          ),
                        },
                      ]}
                    />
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
