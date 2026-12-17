"use client";
import { urlImage } from "@/lib/utils";
import useAuth from "@/controller/hooks/useAuth";
import { _agriculteurById } from "@/controller/tanstack/agriculteurs/getAgriculteur.service";
import { _commandes } from "@/controller/tanstack/commande/getCommande.service";
import { _cooperative } from "@/controller/tanstack/cooperative/getCooperative.service";
import LayoutCompWithTable from "@/view/model/LayoutCompWithTable";
import { Tabs, TabsProps } from "antd";
import React, { useState } from "react";
import { useQuery } from "react-query";
import { Avatar, Input, List, Table, Tag, Select } from "antd";
import { _loadStatistiqueByCoop } from "@/controller/tanstack/statistiquebanque/statistiquebanque.service";
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from "@/components/ui/sheet";
import SpinLoader from "@/components/global/lazy/SpinLoader";
import { formatDate, geDateFormat } from "@/controller/api/config/config";
import { ListCollapse } from "lucide-react";
import { baseURL } from "@/controller/api/config/baseUrl";
import { Button } from "@/components/ui/button";
import { FiPrinter } from "react-icons/fi";
import { generateHistoriqueCommandePdf } from "@/components/docs/historiquecommande";
const { Option } = Select;
interface Produit {
    produit: string;
    image: string;
    description: string;
    [key: string]: any; // Ajout d'une index signature
}

interface Commande {
    id: number;
    qte: number;
    state: number;
    payament_phone: string;
    transaction: string;
    createdAt: string;
    prix_unit: number;
    prix_total: number;
    is_pending: number;
    currency: string;

    __tbl_ecom_unitesmesure: {
        unity: string;
    };
    __tbl_ecom_typelivraison: {
        type: string;
        description: string;
        quantite: number;
    };
    id_cooperative: number;
    __tbl_ecom_produit: Produit;
    __tbl_ecom_user: {
        id: number;
        nom: string;
        postnom: string;
        phone: string;
    };
}

const VenteParCooperative = () => {
    const { token } = useAuth();
    const [activeCooperative1, setActiveCooperative1] = useState<string | null>(null);
    const [coopName, setCoopName] = useState<string | null>(null);
    // const [activeMember1, setActiveMember1] = useState<string | null>(null);
    const [startDate, setStartDate] = useState<string | null>(null);
    const [endDate, setEndDate] = useState<string | null>(null);


    const { data: dataCooperativeSelect, isLoading: isLoadingCooperative } = useQuery(
        "auth-2",
        () => _cooperative(token!),
        {
            enabled: Boolean(token),
            retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
            onSuccess: (data) => {

                if (activeCooperative1 === null && data?.data?.rows?.length) {
                    setActiveCooperative1(String(data.data.rows[0].id));
                    setCoopName(String(data.data.rows[0].cooperative))
                }
            }
        }
    );

    const { data: dataApprovisionnement, isLoading: dataCreditsLoad } = useQuery(
        ["auth-credits-status8", activeCooperative1],
        () => {
            if (activeCooperative1) {
                return _loadStatistiqueByCoop(token!, activeCooperative1);
            }
            return Promise.resolve(null); // Gérer le cas où activeMember1 est nul
        },
        {
            enabled: Boolean(token) && !!activeCooperative1,
            retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
        }
    );

    const [searchedText, setSearchedText] = useState<string>("");

    // Regroupement des données par produit
    const groupedData: { [key: string]: Commande[] } = dataApprovisionnement?.data?.rows?.reduce(
        (acc: { [key: string]: Commande[] }, item: Commande) => {
            const produitName = item.__tbl_ecom_produit.produit || "Inconnu";
            if (!acc[produitName]) {
                acc[produitName] = [];
            }
            acc[produitName].push(item);
            return acc;
        },
        {}
    ) || {};


    // const filteredData = Object.entries(groupedData)
    //     .map(([produit, commandes]) => ({
    //         produit,
    //         commandes,
    //         createdAt: commandes[0].createdAt,
    //         state: commandes[0].state,
    //     }))
    //     .filter((item) => {
    //         return (
    //             item.produit.toLowerCase().includes(searchedText.toLowerCase()) ||
    //             item.commandes.some((commande) =>
    //                 Object.keys(commande.__tbl_ecom_produit).some((key) =>
    //                     commande.__tbl_ecom_produit[key]?.toString().toLowerCase().includes(searchedText.toLowerCase())
    //                 )
    //             )
    //         );
    //     });

    const filteredData = Object.entries(groupedData)
        .map(([produit, commandes]) => ({
            produit,
            commandes,
            createdAt: commandes[0]?.createdAt?.split("T")?.[0] || '', // Extraction de la date YYYY-MM-DD
            state: commandes[0]?.state,
        }))
        .filter((item) => {
            const matchesSearch =
                item.produit.toLowerCase().includes(searchedText.toLowerCase()) ||
                item.commandes.some((commande) =>
                    Object.keys(commande.__tbl_ecom_produit).some((key) =>
                        commande.__tbl_ecom_produit[key]
                            ?.toString()
                            .toLowerCase()
                            .includes(searchedText.toLowerCase())
                    )
                );

            // Condition : le filtrage s'applique UNIQUEMENT si les deux dates sont sélectionnées
            if (startDate && endDate) {
                return matchesSearch && item.createdAt >= startDate && item.createdAt <= endDate;
            }

            // Si une seule des deux dates est sélectionnée, afficher toutes les données (pas de filtrage)
            return matchesSearch;
        });



    const handleCoopChange = (value: string) => {
        setActiveCooperative1(value)
    };


    return <div>
        <div>
            <main>
                {/* <h2 className="font-semibold text-xl">Hsitorique de vente par coopérative</h2> */}
                <div
                    className="mt-3"

                >
                    <LayoutCompWithTable
                        title={<></>}
                        btn={
                            <div className="w-full md:w-auto md:mr-4 flex gap-4 items-center">

                                <div className="w-full md:w-auto md:mr-4 flex-grow gap-4 items-center">
                                    <label>Filtrer par coopérative</label><br />
                                    <Select
                                        showSearch
                                        style={{ width: "100%" }}
                                        placeholder="Listes des Cooperatives"
                                        optionFilterProp="children"
                                        filterOption={(input: string, option: any) =>
                                            option.children
                                                .toLowerCase()
                                                .indexOf(input.toLowerCase()) >= 0
                                        }
                                        onChange={handleCoopChange}
                                        loading={isLoadingCooperative}
                                    >
                                        <Option value="">Listes...</Option>
                                        {dataCooperativeSelect?.data?.rows.map((item) => (
                                            <Option key={item.id} value={item.id}>
                                                {item.cooperative}
                                            </Option>
                                        ))}
                                    </Select>
                                </div>
                                <div className="w-full md:w-auto md:mr-4 flex flex-col gap-2">
                                    <label>Filtrer par date (de - à)</label>
                                    <div className="flex gap-2">
                                        <Input type="date" onChange={(e) => setStartDate(e.target.value)} />
                                        <Input type="date" onChange={(e) => setEndDate(e.target.value)} />
                                    </div>
                                </div>

                                <div className="w-full md:w-auto md:mr-4 flex-row gap-4 items-center">
                                    <label>Rechercher</label><br />
                                    <Input.Search
                                        placeholder="Rechercher un produit"
                                        className="placeholder:!text-xs"
                                        onSearch={(v) => setSearchedText(v)}
                                        onChange={(e) => setSearchedText(e.target.value)}
                                    />
                                </div>
                                <div className="mt-5">
                                    <Button
                                        onClick={() => {
                                            const rows = dataApprovisionnement?.data?.rows || [];

                                            generateHistoriqueCommandePdf(
                                                "liste_historique_des_ventes", `${coopName}`,
                                                rows
                                            );
                                        }}
                                    >
                                        <FiPrinter /> Imprimer
                                    </Button>
                                </div>
                            </div>
                        }
                        content={
                            <>
                                {dataCreditsLoad ? (
                                    <SpinLoader />
                                ) : (
                                    <div>

                                        <div className="card p-4 shadow-lg rounded-lg">
                                            <h3 className="text-xl font-semibold mb-4">Valorisation pour {coopName}</h3>
                                            <div className="flex justify-between">
                                                <div className="flex-1 pr-4">
                                                    <p className="text-gray-700 text-xl">Total en Dollar : <strong>{dataApprovisionnement?.data.valorisation?.USD} {'USD'}</strong></p>
                                                </div>
                                                <div className="flex-1 pl-4 border-l border-gray-300">
                                                    {/* <p className="text-gray-700">Numéro de Téléphone : <strong>{uniqueUser.phone}</strong></p> */}
                                                    <p className="text-gray-700 text-xl">Total en Franc : <strong>{dataApprovisionnement?.data.valorisation?.CDF} {'CDF'}</strong></p>
                                                </div>
                                            </div>
                                        </div>

                                        <p className="p-2 "><strong className="text-2xl text-[#3D843C]">Détails vente</strong></p>
                                        <Table
                                            dataSource={filteredData}
                                            loading={dataCreditsLoad}
                                            rowKey={(record) => record.produit}
                                            className="h-[70vh] overflow-auto"
                                            expandable={{
                                                expandedRowRender: (record) => (
                                                    <Table
                                                        dataSource={record.commandes}
                                                        pagination={false} // Désactiver la pagination pour l'affichage des commandes
                                                        rowKey={(commande) => commande.id} // Remplacez par une clé unique appropriée
                                                        columns={[
                                                            {
                                                                title: "Date Commande",
                                                                dataIndex: "date",
                                                                key: "date",

                                                                render: (_, item) => (
                                                                    <div>{formatDate(item?.createdAt)} <br />
                                                                        {geDateFormat(item?.createdAt)}

                                                                    </div>
                                                                ),
                                                            },
                                                            {
                                                                title: "Quantité",
                                                                dataIndex: "qte",
                                                                key: "qte",
                                                                render: (_, commande) => (
                                                                    <div>
                                                                        <strong>{commande.qte}</strong> <span>{commande.__tbl_ecom_unitesmesure.unity}</span>
                                                                    </div>
                                                                ),
                                                            },
                                                            {
                                                                title: "Prix",
                                                                dataIndex: "prix",
                                                                key: "prix",
                                                                render: (_, prix) => (
                                                                    <div>
                                                                        <strong>{prix.prix_total}</strong> <span>{prix.currency}</span>
                                                                    </div>
                                                                ),
                                                            },
                                                            {
                                                                title: "Mode de Paiement",
                                                                dataIndex: "payament_phone",
                                                                key: "payament_phone",
                                                                render: (_, commande) => <div>{commande.payament_phone}</div>,
                                                            },

                                                            {
                                                                title: "Type de Livraison",
                                                                dataIndex: "typeLivraison",
                                                                key: "typeLivraison",
                                                                render: (_, commande) => (
                                                                    <div>{commande.__tbl_ecom_typelivraison?.type}</div>
                                                                ),
                                                            },
                                                            {
                                                                title: "Mode payement",
                                                                dataIndex: "name",
                                                                key: "name",
                                                                render: (_, item, _index) => (
                                                                    <>
                                                                        <List.Item.Meta
                                                                            className=" flex items-center gap-4"
                                                                            avatar={''}
                                                                            title={
                                                                                <span >
                                                                                    {`${item?.payament_phone}`}
                                                                                </span>
                                                                            }
                                                                            description={<div>
                                                                                <span style={{ color: '#F3766B' }}>Ref. {item?.transaction}</span>
                                                                            </div>}
                                                                        />
                                                                    </>
                                                                ),
                                                            },

                                                            {
                                                                title: "Status",
                                                                key: "update",
                                                                dataIndex: "update",
                                                                align: "center",
                                                                render: (_, item) => {
                                                                    let statusText = "";
                                                                    let statusColor = "";

                                                                    switch (item?.state) {
                                                                        case 0:
                                                                            statusText = "Non payée";
                                                                            statusColor = "red"; // Couleur pour non payée
                                                                            break;
                                                                        case 1:
                                                                            statusText = "Annulée";
                                                                            statusColor = "grey"; // Couleur pour annulée
                                                                            break;
                                                                        case 2:
                                                                            statusText = "En cours de livraison";
                                                                            statusColor = "orange"; // Couleur pour en cours de livraison
                                                                            break;
                                                                        case 3:
                                                                            statusText = "Possibilité de livraison";
                                                                            statusColor = "cyan"; // Couleur pour possibilité de livraison
                                                                            break;
                                                                        case 4:
                                                                            statusText = "Livrée";
                                                                            statusColor = "green"; // Couleur pour livrée
                                                                            break;
                                                                        default:
                                                                            statusText = "État inconnu";
                                                                            statusColor = "default"; // Couleur par défaut
                                                                    }

                                                                    return (
                                                                        <Tag color={statusColor} className="p-2">
                                                                            {statusText}
                                                                        </Tag>
                                                                    );
                                                                },
                                                            },
                                                            {
                                                                title: "Détail",
                                                                key: "datail",
                                                                align: "center",
                                                                render: (_, item) => (
                                                                    <>
                                                                        <Sheet>
                                                                            <SheetTrigger>
                                                                                <Tag color="green" className=" p-2">
                                                                                    <ListCollapse size={16} />
                                                                                </Tag>
                                                                            </SheetTrigger>
                                                                            <SheetContent className="w-[900px] md:w-full md:max-w-2xl lg:max-w-3xl">
                                                                                <SheetHeader>
                                                                                    <SheetTitle>Détail Commande</SheetTitle>
                                                                                    <SheetDescription asChild>
                                                                                        <div className=" w-full py-6 px-2 flex flex-col gap-8">
                                                                                            <div className=" w-full flex justify-center">
                                                                                                <Avatar
                                                                                                    src={`${urlImage(item?.__tbl_ecom_produit?.image, baseURL)}`}
                                                                                                    className=" w-20 h-20"
                                                                                                />
                                                                                            </div>
                                                                                            <div>
                                                                                                <div className="overflow h-10">
                                                                                                    <div className="border-t border-gray-200  py-5 sm:p-0">
                                                                                                        <dl className="sm:divide-y sm:divide-gray-200">
                                                                                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                                                                                <dt className="text-sm font-medium text-gray-500">
                                                                                                                    Produit
                                                                                                                </dt>
                                                                                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                                                                                    <strong>
                                                                                                                        {`${item?.__tbl_ecom_produit?.produit}`}
                                                                                                                    </strong>
                                                                                                                </dd>
                                                                                                            </div>
                                                                                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                                                                                <dt className="text-sm font-medium text-gray-500">
                                                                                                                    Qte Commander
                                                                                                                </dt>
                                                                                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                                                                                    {item?.qte}
                                                                                                                </dd>
                                                                                                            </div>
                                                                                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                                                                                <dt className="text-sm font-medium text-gray-500">
                                                                                                                    P.U
                                                                                                                </dt>
                                                                                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                                                                                    {item?.prix_unit} {item?.currency}
                                                                                                                </dd>
                                                                                                            </div>
                                                                                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                                                                                <dt className="text-sm font-medium text-gray-500">
                                                                                                                    P.T
                                                                                                                </dt>
                                                                                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                                                                                    {item?.prix_total} {item?.currency}
                                                                                                                </dd>
                                                                                                            </div>
                                                                                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                                                                                <dt className="text-sm font-medium text-gray-500">
                                                                                                                    Date de création
                                                                                                                </dt>
                                                                                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                                                                                    {item?.createdAt}
                                                                                                                </dd>
                                                                                                            </div>
                                                                                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                                                                                <dt className="text-sm font-medium text-gray-500">
                                                                                                                    Mode Payement
                                                                                                                </dt>
                                                                                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                                                                                    {item?.payament_phone}
                                                                                                                </dd>
                                                                                                            </div>
                                                                                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                                                                                <dt className="text-sm font-medium text-gray-500">
                                                                                                                    Status
                                                                                                                </dt>
                                                                                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                                                                                    {(() => {
                                                                                                                        let statusText = "";
                                                                                                                        let statusColor = "";

                                                                                                                        switch (item?.state) {
                                                                                                                            case 0:
                                                                                                                                statusText = "Non payée";
                                                                                                                                statusColor = "red"; // Couleur pour non payée
                                                                                                                                break;
                                                                                                                            case 1:
                                                                                                                                statusText = "Annulée";
                                                                                                                                statusColor = "grey"; // Couleur pour annulée
                                                                                                                                break;
                                                                                                                            case 2:
                                                                                                                                statusText = "En cours de livraison";
                                                                                                                                statusColor = "orange"; // Couleur pour en cours de livraison
                                                                                                                                break;
                                                                                                                            case 3:
                                                                                                                                statusText = "Possibilité de livraison";
                                                                                                                                statusColor = "cyan"; // Couleur pour possibilité de livraison
                                                                                                                                break;
                                                                                                                            case 4:
                                                                                                                                statusText = "Livrée";
                                                                                                                                statusColor = "green"; // Couleur pour livrée
                                                                                                                                break;
                                                                                                                            default:
                                                                                                                                statusText = "État inconnu";
                                                                                                                                statusColor = "default"; // Couleur par défaut
                                                                                                                        }

                                                                                                                        return (
                                                                                                                            <Tag color={statusColor} className="p-2">
                                                                                                                                {statusText}
                                                                                                                            </Tag>
                                                                                                                        );
                                                                                                                    })()}
                                                                                                                </dd>
                                                                                                            </div>

                                                                                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                                                                                <dt className="text-sm font-medium text-gray-500">
                                                                                                                    Type Livraison
                                                                                                                </dt>
                                                                                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                                                                                    {item?.__tbl_ecom_typelivraison?.type}
                                                                                                                </dd>
                                                                                                            </div>
                                                                                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                                                                                <dt className="text-sm font-medium text-gray-500">
                                                                                                                    Description
                                                                                                                </dt>
                                                                                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                                                                                    {item?.__tbl_ecom_typelivraison?.description}
                                                                                                                </dd>
                                                                                                            </div>
                                                                                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                                                                                <dt className="text-sm font-medium text-gray-500">
                                                                                                                    Qte Livraison
                                                                                                                </dt>
                                                                                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                                                                                    {item?.__tbl_ecom_typelivraison?.quantite}
                                                                                                                </dd>
                                                                                                            </div>
                                                                                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                                                                                <dt className="text-sm font-medium text-gray-500">
                                                                                                                    Commandée par
                                                                                                                </dt>
                                                                                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                                                                                    {
                                                                                                                        `${item?.__tbl_ecom_user?.nom} ${item?.__tbl_ecom_user?.postnom}`
                                                                                                                    }<br />
                                                                                                                    {
                                                                                                                        `${item?.__tbl_ecom_user?.phone}`
                                                                                                                    }
                                                                                                                </dd>
                                                                                                            </div>

                                                                                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                                                                                <dt className="text-sm font-medium text-gray-500">
                                                                                                                    Cooperative
                                                                                                                </dt>
                                                                                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                                                                                    {
                                                                                                                        dataCooperativeSelect?.data?.rows?.find(
                                                                                                                            (el) => (el.id = item?.id_cooperative)
                                                                                                                        )?.cooperative
                                                                                                                    }<br />
                                                                                                                    {
                                                                                                                        dataCooperativeSelect?.data?.rows?.find(
                                                                                                                            (el) => (el.id = item?.id_cooperative)
                                                                                                                        )?.phone
                                                                                                                    }
                                                                                                                </dd>
                                                                                                            </div>

                                                                                                        </dl>
                                                                                                    </div>
                                                                                                </div>
                                                                                            </div>
                                                                                        </div>
                                                                                    </SheetDescription>
                                                                                </SheetHeader>
                                                                            </SheetContent>
                                                                        </Sheet>
                                                                    </>
                                                                ),
                                                            },
                                                        ]}
                                                    />
                                                ),
                                                defaultExpandAllRows: true,
                                            }}
                                            columns={[
                                                {
                                                    title: "",
                                                    dataIndex: "produit",
                                                    key: "produit",
                                                    render: (produit, record) => (
                                                        <div style={{ display: 'flex', alignItems: 'center' }}>
                                                            <Avatar src={`${urlImage(record.commandes[0].__tbl_ecom_produit.image, baseURL)}`} />
                                                            <strong style={{ marginLeft: 10 }}>{produit}</strong>
                                                        </div>
                                                    ),
                                                },
                                            ]}
                                        />
                                    </div>

                                )}
                            </>
                        }
                    />
                </div>
            </main>
        </div>

    </div>;
};

export default VenteParCooperative;
