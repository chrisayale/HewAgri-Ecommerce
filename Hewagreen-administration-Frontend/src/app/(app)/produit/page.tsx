"use client";
import { urlImage } from "@/lib/utils";
import useAuth from "@/controller/hooks/useAuth";
import LayoutCompWithTable from "@/view/model/LayoutCompWithTable";
import React, { useEffect, useState } from "react";
import { useQuery } from "react-query";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { baseURL } from "@/controller/api/config/baseUrl";
import { Button } from "@/components/ui/button";
import { Avatar, Col, Divider, Drawer, Input, Form, List, Popconfirm, Row, Select, Space, Table, Tag, Image } from "antd";
import { EditIcon, ListCollapse, Trash2 } from "lucide-react";
import { _deleteProduit, _produit } from "@/controller/tanstack/produit/getProduit.service";
import { ProduitCredentials } from "@/types";
import useProduit from "@/controller/tanstack/produit/useProduit";
import Loader from "@/components/global/loader/Loader";
import { _categorieProduit } from "@/controller/tanstack/categorieProduit/getCategProduit.service";
import { _sousCategorieProduit } from "@/controller/tanstack/sousCategProd/getSousCategProduit.service";
import { _uniteMesure } from "@/controller/tanstack/uniteMesure/getUniteMesure.service";
import useDeleteProduit from "@/controller/tanstack/produit/useDeleteProduit";
import { toast } from "@/components/ui/use-toast";
import { produit } from "@/controller/api/constant/apiLink";
import axios from "axios";
import { useForm } from "antd/lib/form/Form";
import { FiPrinter } from "react-icons/fi";
import { generateProduitPdf } from "@/components/docs/produitpdf";
import SpinLoader from "@/components/global/lazy/SpinLoader";
import ConditionnementVente, { ValeurConditionnement } from "./ConditionnementVente";
import { _emballagesActifs } from "@/controller/tanstack/emballages/emballages.service";
import { _zonesLivraison } from "@/controller/tanstack/zonesLivraison/zonesLivraison.service";
const { Option } = Select;

// Fiche technique déclarative (voir model.produits.ts caracteristiques) -
// champs fixes + paires clé/valeur libres, max 10 (même limite que le
// contrôleur backend).
type Caracteristique = {
  variete?: string;
  origine?: string;
  qualite?: string;
  conditionnement?: string;
  conservation?: string;
  libres: { cle: string; valeur: string }[];
};
const CARACTERISTIQUES_VIDE: Caracteristique = {
  variete: "",
  origine: "",
  qualite: "",
  conditionnement: "",
  conservation: "",
  libres: [],
};
const serializeCaracteristiques = (c: Caracteristique): string => {
  const obj: any = {};
  if (c.variete) obj.variete = c.variete;
  if (c.origine) obj.origine = c.origine;
  if (c.qualite) obj.qualite = c.qualite;
  if (c.conditionnement) obj.conditionnement = c.conditionnement;
  if (c.conservation) obj.conservation = c.conservation;
  const libres = c.libres.filter((l) => l.cle.trim() && l.valeur.trim());
  if (libres.length) obj.libres = libres;
  return JSON.stringify(obj);
};

const CaracteristiquesFields = ({
  value,
  onChange,
}: {
  value: Caracteristique;
  onChange: (v: Caracteristique) => void;
}) => {
  const addLibre = () =>
    onChange({ ...value, libres: [...value.libres, { cle: "", valeur: "" }] });
  const updateLibre = (i: number, field: "cle" | "valeur", v: string) => {
    const libres = [...value.libres];
    libres[i] = { ...libres[i], [field]: v };
    onChange({ ...value, libres });
  };
  const removeLibre = (i: number) =>
    onChange({ ...value, libres: value.libres.filter((_, idx) => idx !== i) });

  return (
    <>
      <Row gutter={16}>
        <Col span={12}>
          <Form.Item label="Variété">
            <Input placeholder="ex. Arabica" value={value.variete} onChange={(e) => onChange({ ...value, variete: e.target.value })} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item label="Origine / Zone">
            <Input placeholder="ex. Kivu" value={value.origine} onChange={(e) => onChange({ ...value, origine: e.target.value })} />
          </Form.Item>
        </Col>
      </Row>
      <Row gutter={16}>
        <Col span={8}>
          <Form.Item label="Qualité / Grade">
            <Input placeholder="ex. Grade A" value={value.qualite} onChange={(e) => onChange({ ...value, qualite: e.target.value })} />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item label="Conditionnement">
            <Input placeholder="ex. Sac jute 50kg" value={value.conditionnement} onChange={(e) => onChange({ ...value, conditionnement: e.target.value })} />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item label="Conservation">
            <Input placeholder="ex. Lieu sec et ventilé" value={value.conservation} onChange={(e) => onChange({ ...value, conservation: e.target.value })} />
          </Form.Item>
        </Col>
      </Row>
      <Row gutter={16}>
        <Col span={24}>
          <Form.Item label="Caractéristiques personnalisées">
            {value.libres.map((l, i) => (
              <Space key={i} style={{ display: "flex", marginBottom: 8 }}>
                <Input placeholder="Nom (ex. Humidité)" value={l.cle} onChange={(e) => updateLibre(i, "cle", e.target.value)} />
                <Input placeholder="Valeur (ex. 12%)" value={l.valeur} onChange={(e) => updateLibre(i, "valeur", e.target.value)} />
                <Tag color="volcano" className="p-2 cursor-pointer" onClick={() => removeLibre(i)}>Retirer</Tag>
              </Space>
            ))}
            {value.libres.length < 10 && (
              <Button onClick={addLibre}>+ Ajouter une caractéristique</Button>
            )}
          </Form.Item>
        </Col>
      </Row>
    </>
  );
};

const Home = () => {
  const { token, isSuperAdmin } = useAuth();
  const [form] = useForm();
  const [loading, setLoading] = useState(false)
  const { data: dataProduit, isLoading: dataProduitLoad, refetch } = useQuery("auth-produits", () =>
    _produit(token!),
    {
      enabled: Boolean(token),
      retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
    }
  );

  const { data: dataCategProduit } = useQuery("auth-categ", () =>
    _categorieProduit(token!),
    {
      enabled: Boolean(token),
      retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
    }
  );
  const { data: dataSousCategProduit } = useQuery("auth-sous", () =>
    _sousCategorieProduit(token!),
    {
      enabled: Boolean(token),
      retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
    }
  );

  const { data: dataUnite } = useQuery("auth-unite", () =>
    _uniteMesure(token!),
    {
      enabled: Boolean(token),
      retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
    }
  );
  const { data: dataEmballages } = useQuery("emballages-actifs", () => _emballagesActifs(token!), { enabled: Boolean(token) })
  const emballagesActifs = dataEmballages?.rows ?? []
  const { data: dataZones } = useQuery("zones-livraison-admin", () => _zonesLivraison(token!), { enabled: Boolean(token) })
  const zonesLivraison = dataZones?.rows ?? []

  const [image_default_name, setImageDefaultName] = useState('')
  const [saveFile, setSaveFile] = useState('')
  const [produit1, setProduit1] = useState('')
  const [categ, setCateg] = useState('')
  const [sousCateg, setSousCateg] = useState('')
  const [description, setDescription] = useState('')
  const [unitemesue, setUnitemesue] = useState('')
  const [image_default, setImageDefault] = useState('')
  const [idProd, setIdProd] = useState(Number);
  const [tvap, setTvap] = useState('')

  const {
    mutateAsync: _deleteProduit
  } = useDeleteProduit();

  const [credentials, setCredentials] = useState<ProduitCredentials>({
    produit: "",
    image: null,
    description: "",
    id_unity: "",
    id_category: 0,
    id_souscategory: 0,
    tva: "",
    actif_marketplace: true,
    actif_production: true,
    methode_gestion_stock: "FIFO",
    unite_mesure: "kg",
    equivalence_kg: 1,
    qte_min_commande: 1,
  })
  // Jusqu'à 3 images par produit : image (principale, obligatoire,
  // credentials/saveFile existants) + 2 images additionnelles facultatives.
  const [saveFile2, setSaveFile2] = useState<any>('')
  const [saveFile3, setSaveFile3] = useState<any>('')
  const [imageDefault2, setImageDefault2] = useState('')
  const [imageDefault3, setImageDefault3] = useState('')
  const [caracteristiques, setCaracteristiques] = useState<Caracteristique>(CARACTERISTIQUES_VIDE)
  const [filtreCategorie, setFiltreCategorie] = useState<number | undefined>(undefined)
  // Modifier (voir handleUpdate) - formulaire séparé de credentials.
  const [methodeGestionStockModif, setMethodeGestionStockModif] = useState<"FIFO" | "FEFO">("FIFO");
  const [actifMarketplaceModif, setActifMarketplaceModif] = useState(true);
  const [actifProductionModif, setActifProductionModif] = useState(true);
  const [uniteMesureModif, setUniteMesureModif] = useState("kg");
  const [equivalenceKgModif, setEquivalenceKgModif] = useState(1);
  // Conditionnement de vente en gros (emballage du catalogue) - ajout / modification.
  const [condAjout, setCondAjout] = useState<ValeurConditionnement>({ id_emballage: null, unite_mesure: "kg", equivalence_kg: 1 });
  const [idEmballageModif, setIdEmballageModif] = useState<number | null>(null);
  const [qteMinCommandeModif, setQteMinCommandeModif] = useState(1);
  const [saveFile2Modif, setSaveFile2Modif] = useState<any>('')
  const [saveFile3Modif, setSaveFile3Modif] = useState<any>('')
  const [imageDefault2Modif, setImageDefault2Modif] = useState('')
  const [imageDefault3Modif, setImageDefault3Modif] = useState('')
  const [caracteristiquesModif, setCaracteristiquesModif] = useState<Caracteristique>(CARACTERISTIQUES_VIDE)

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      [name]: value,
    }));
  };

  const { mutateAsync: _addProduits } = useProduit()

  // const handleSubmit = async () => {
  //   await _addProduits({ credentials: credentials, token: token! });
  // };

  const handleSubmit = async () => {
    const formData = new FormData();

    formData.append('produit', credentials?.produit);
    formData.append('image', saveFile);
    if (saveFile2) formData.append('image2', saveFile2);
    if (saveFile3) formData.append('image3', saveFile3);
    formData.append('description', credentials?.description);
    formData.append('id_unity', credentials?.id_unity);
    formData.append('id_category', credentials?.id_category.toString() || '');
    formData.append('id_souscategory', credentials?.id_souscategory.toString() || '');
    formData.append('actif_marketplace', credentials?.actif_marketplace === false ? 'false' : 'true');
    formData.append('actif_production', credentials?.actif_production === false ? 'false' : 'true');
    formData.append('methode_gestion_stock', credentials?.methode_gestion_stock || 'FIFO');
    formData.append('id_emballage', condAjout.id_emballage ? String(condAjout.id_emballage) : '');
    formData.append('unite_mesure', condAjout.unite_mesure || 'kg');
    formData.append('equivalence_kg', String(condAjout.equivalence_kg || 1));
    formData.append('qte_min_commande', String(credentials?.qte_min_commande || 1));
    formData.append('caracteristiques', serializeCaracteristiques(caracteristiques));

    setLoading(true);

    if (credentials?.produit === '') {
      toast({
        description: `Assurer vous d'avoir completez tout les champs requis !`,
      });
    } else {
      try {
        const response = await axios.post(
          baseURL + `${produit?.addProduit}`,
          formData,
          {
            headers: {

              "Content-Type": "multipart/form-data",
              'x-ecommerce-kgreen-api': 'Bearer ' + token,

            },
          }
        );

        const json = response.data;
        if (json.status == 200) {
          toast({
            description: `enregistré avec succes`,
          });
          setCredentials({
            ...credentials,
            produit: "",
            image: null,
            description: "",
            id_unity: "",
            id_category: 0,
            id_souscategory: 0,
            tva: "",
            actif_marketplace: true,
            actif_production: true,
            methode_gestion_stock: "FIFO",
            unite_mesure: "kg",
            equivalence_kg: 1,
            qte_min_commande: 1,
          });
          setSaveFile2('');
          setCondAjout({ id_emballage: null, unite_mesure: 'kg', equivalence_kg: 1 });
          setSaveFile3('');
          setImageDefault2('');
          setImageDefault3('');
          setCaracteristiques(CARACTERISTIQUES_VIDE);
          refetch();
        } else {
          setLoading(false)
          toast({
            description: `${json.message}`,
          });
        }
       
      } catch (error: any) {
        if (axios.isAxiosError(error)) {
          if (error.response) {
            throw new Error(
              error.response.data.message || "Erreur lors de l'enregistrement"
            );
          } else if (error.request) {
            throw new Error(
              "Le serveur n'a pas répondu. Veuillez réessayer plus tard."
            );
          }
        }
        throw new Error("Une erreur est survenue. Veuillez réessayer.");
      }
    }



    setTimeout(() => {
      setLoading(false);
    }, 3000);

  };

  const handleUpdate = async () => {
    // multipart : controller.produits.ts update() accepte désormais
    // fileUploadMiddlewares.product (voir routes.produits.ts) - permet de
    // remplacer image/image2/image3 à l'édition. Les champs non-fichier
    // restent lisibles côté backend (express-fileupload les parse dans
    // req.body comme des chaînes, normalisées par toBool/parseFloat/parseInt
    // côté contrôleur, exactement comme pour add()).
    const formData = new FormData();
    formData.append('produit', produit1);
    formData.append('description', description);
    formData.append('id_unity', unitemesue);
    formData.append('id_category', String(categ || ''));
    formData.append('id_souscategory', String(credentials?.id_souscategory || ''));
    formData.append('actif_marketplace', actifMarketplaceModif ? 'true' : 'false');
    formData.append('actif_production', actifProductionModif ? 'true' : 'false');
    formData.append('methode_gestion_stock', methodeGestionStockModif);
    formData.append('id_emballage', idEmballageModif ? String(idEmballageModif) : '');
    formData.append('unite_mesure', uniteMesureModif || 'kg');
    formData.append('equivalence_kg', String(equivalenceKgModif || 1));
    formData.append('qte_min_commande', String(qteMinCommandeModif || 1));
    formData.append('caracteristiques', serializeCaracteristiques(caracteristiquesModif));
    if (saveFile && typeof saveFile !== 'string') formData.append('image', saveFile);
    if (saveFile2Modif) formData.append('image2', saveFile2Modif);
    if (saveFile3Modif) formData.append('image3', saveFile3Modif);

    setLoading(true);

    if (produit1 === '') {
      toast({
        description: `Assurer vous d'avoir completez tout les champs requis !`,
      });
    } else {
      try {
        const envoyer = () => axios.put(
          baseURL + `${produit?.updateProduit(idProd)}`,
          formData,
          {
            headers: {

              "Content-Type": "multipart/form-data",
              'x-ecommerce-kgreen-api': 'Bearer ' + token,

            },
          }
        );
        let response;
        try {
          response = await envoyer();
        } catch (e: any) {
          // Changement d'unité de vente alors que du stock existe : confirmation explicite.
          const d = e?.response?.data?.data;
          if (e?.response?.status === 409 && d?.code === 'UNITE_AVEC_STOCK') {
            if (!window.confirm(`${d.message}\n\nConfirmer le changement d'unité de vente ?`)) { setLoading(false); return; }
            formData.append('forcer_unite', 'true');
            response = await envoyer();
          } else throw e;
        }

        const json = response.data;
        if (json.status == 200) {
          toast({
            description: `enregistré avec succes`,
          });
          setCredentials({
            ...credentials,
            produit: "",
            image: null,
            description: "",
            id_unity: "",
            id_category: 0,
            id_souscategory: 0,
            tva: ""
          });
          setSaveFile2Modif('');
          setSaveFile3Modif('');
          setImageDefault2Modif('');
          setImageDefault3Modif('');
          refetch();
        } else {
          setLoading(false)
          toast({
            description: `${json.message}`,
          });
        }
      } catch (error: any) {
        if (axios.isAxiosError(error)) {
          if (error.response) {
            throw new Error(
              error.response.data.message || "Erreur lors de l'enregistrement"
            );
          } else if (error.request) {
            throw new Error(
              "Le serveur n'a pas répondu. Veuillez réessayer plus tard."
            );
          }
        }
        throw new Error("Une erreur est survenue. Veuillez réessayer.");
      }
    }



    setTimeout(() => {
      setLoading(false);
    }, 3000);

  };

  const handleDelete = async (prodId: number) => {
    await _deleteProduit({
      useid: prodId,
      token: token!,
    });
  };

  // Actions rapides (liste) - "mettre en ligne/hors ligne" = visibilité
  // marketplace, "activer/désactiver" = disponibilité pour l'enregistrement
  // de production (POS) ; mêmes champs/validation que le formulaire complet
  // (voir controller.produits.ts update()), juste en JSON, sans passer par
  // le drawer "Modifier".
  const handleToggleActifMarketplace = async (item: any) => {
    try {
      await axios.put(
        baseURL + `${produit?.updateProduit(item.id)}`,
        { actif_marketplace: !item.actif_marketplace },
        { headers: { "Content-Type": "application/json", 'x-ecommerce-kgreen-api': 'Bearer ' + token } }
      );
      toast({ description: item.actif_marketplace ? "Produit retiré de la ligne" : "Produit mis en ligne" });
      refetch();
    } catch (error) {
      toast({ description: "Erreur lors du changement de visibilité marketplace" });
    }
  };

  const handleToggleActifProduction = async (item: any) => {
    try {
      await axios.put(
        baseURL + `${produit?.updateProduit(item.id)}`,
        { actif_production: !item.actif_production },
        { headers: { "Content-Type": "application/json", 'x-ecommerce-kgreen-api': 'Bearer ' + token } }
      );
      toast({ description: item.actif_production ? "Produit désactivé" : "Produit activé" });
      refetch();
    } catch (error) {
      toast({ description: "Erreur lors du changement d'activation" });
    }
  };

  const [selectedCategId, setSelectedCategId] = useState<
    number | undefined
  >();

  const handleCategChange = (value: number) => {
    setSelectedCategId(value);
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      id_category: value,
    }));
  };
  console.log(selectedCategId)
  const handleSousCategChange = (value: number) => {
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      id_souscategory: value,
    }));
  };

  const handleUniteChange = (value: string) => {
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      id_unity: value,
    }));
  };

  const [open, setOpen] = useState(false);
  const [openUpdate, setOpenUpdate] = useState(false)
  const showDrawer = () => {
    setOpen(true);
  };

  const onClose = () => {
    setOpen(false);
    setOpenUpdate(false)
  };

  const [searchedText, setSearchedText] = useState<string>("");
  const filteredData = dataProduit?.data?.rows?.filter(
    (item: any): boolean => {
      const matchesText = Object.keys(item).some((key: string) =>
        item[key]?.toString().toLowerCase().includes(searchedText.toLowerCase())
      );
      const matchesCategorie = !filtreCategorie || item.id_category === filtreCategorie;
      return matchesText && matchesCategorie;
    }
  );

  const handleImageUpload = (event: any) => {
    const file = event.target.files[0];
    setImageDefault(URL.createObjectURL(file));
    setSaveFile(event.target.files[0]);
  };
  // Galerie (jusqu'à 3 images, voir model.produits.ts image/image2/image3) -
  // image2/image3 sont facultatives, pour l'ajout et pour la modification.
  const handleImage2Upload = (event: any) => {
    const file = event.target.files[0];
    setImageDefault2(URL.createObjectURL(file));
    setSaveFile2(file);
  };
  const handleImage3Upload = (event: any) => {
    const file = event.target.files[0];
    setImageDefault3(URL.createObjectURL(file));
    setSaveFile3(file);
  };
  const handleImage2ModifUpload = (event: any) => {
    const file = event.target.files[0];
    setImageDefault2Modif(URL.createObjectURL(file));
    setSaveFile2Modif(file);
  };
  const handleImage3ModifUpload = (event: any) => {
    const file = event.target.files[0];
    setImageDefault3Modif(URL.createObjectURL(file));
    setSaveFile3Modif(file);
  };
  const [formProduit] = useForm<ProduitCredentials>()
  const showElement = (element: any) => {
    setOpenUpdate(true)
    setProduit1(element.produit)
    setCateg(element.id_category)
    setSelectedCategId(element.id_category)

    setDescription(element.description)
    setUnitemesue(element.__tbl_ecom_unitesmesure.id)
    setImageDefault(element.image)
    setSaveFile(element.image)
    setIdProd(element.id);
    setImageDefaultName(baseURL + '/' + element?.image)
    setTvap(element.tva)
    setMethodeGestionStockModif(element.methode_gestion_stock === "FEFO" ? "FEFO" : "FIFO");
    setActifMarketplaceModif(element.actif_marketplace !== false);
    setActifProductionModif(element.actif_production !== false);
    setUniteMesureModif(element.unite_mesure || "kg");
    setEquivalenceKgModif(element.equivalence_kg || 1);
    setIdEmballageModif(element.id_emballage ?? null);
    setQteMinCommandeModif(element.qte_min_commande || 1);
    setSaveFile2Modif('');
    setSaveFile3Modif('');
    setImageDefault2Modif(element.image2 ? baseURL + '/' + element.image2 : '');
    setImageDefault3Modif(element.image3 ? baseURL + '/' + element.image3 : '');
    setCaracteristiquesModif({
      variete: element.caracteristiques?.variete || "",
      origine: element.caracteristiques?.origine || "",
      qualite: element.caracteristiques?.qualite || "",
      conditionnement: element.caracteristiques?.conditionnement || "",
      conservation: element.caracteristiques?.conservation || "",
      libres: element.caracteristiques?.libres || [],
    });
    formProduit.setFieldsValue(element);
  }

  return <div>
    <LayoutCompWithTable
      title="Listes des utilisateurs"
      btn={
        <>

          <div className="w-full md:w-auto md:mr-4 flex gap-4 items-center">
            <Input.Search
              placeholder="Rechercher un produit"
              className="placeholder:!text-xs"
              onSearch={(v) => setSearchedText(v)}
              onChange={(e) => setSearchedText(e.target.value)}
            />
            <Select
              placeholder="Filtrer par catégorie"
              allowClear
              style={{ width: 200 }}
              value={filtreCategorie}
              onChange={(v) => setFiltreCategorie(v)}
            >
              {dataCategProduit?.data?.rows?.map((item, i) => (
                <Option key={i} value={item.id}>{item.category}</Option>
              ))}
            </Select>
            {/* Catalogue de référence réservé au super_admin - les
                coopératives sélectionnent parmi les produits existants,
                elles n'en créent jamais (voir routes.produits.ts). */}
            {isSuperAdmin && <Button onClick={showDrawer}>Ajouter un produit</Button>}
            <Button onClick={() => generateProduitPdf('Liste des Produits', filteredData)}><FiPrinter />Imprimer</Button>
          </div>
          <Drawer
            title="Ajouter un produit"
            width={720}
            onClose={onClose}
            open={open}
            styles={{
              body: {
                paddingBottom: 80,
              },
            }}
            extra={
              <Space>
                {/* <Button onClick={onClose}>Cancel</Button> */}
                <Button
                  className="w-[100%]"
                  onClick={handleSubmit}
                >
                  {loading ? (
                    <Loader />
                  ) : (
                    "Enregistrer"
                  )}
                </Button>
              </Space>
            }
          >
            <Form layout="vertical" hideRequiredMark >
              <Divider orientation="left" plain>Informations générales</Divider>
              <Row gutter={16}>
                <Col span={12}>
                  <Form.Item
                    name="produit"
                    label="Designation Produit"
                    rules={[
                      {
                        required: true,
                        message: "Designation produit",
                      },
                    ]}
                  >
                    <Input
                      type="text"
                      name="produit"
                      value={credentials.produit}
                      onChange={handleChange}
                      id="produit"
                      placeholder="Designation produit"
                    />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item
                    name="id_category"
                    label="Catégories"
                    rules={[{ required: true, message: "En sigle" }]}
                  >
                    <Select showSearch style={{ width: "100%" }} dropdownStyle={{ height: 200 }}

                      placeholder="Selectionner categorie" optionFilterProp="children"

                      filterOption={(input: string, option: any) =>
                        option.children.toLowerCase().indexOf(input.toLowerCase()) >= 0
                      }
                      onChange={handleCategChange}
                    >
                      <Option selected value="">Listes...
                      </Option>
                      {
                        dataCategProduit?.data?.rows?.map((item, i) => (
                          <Option key={i} value={item.id}>{item.category}</Option>
                        ))}
                    </Select>
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={16}>
                <Col span={12}>
                  <Form.Item
                    name="id_souscategory"
                    label="Sous Catégories"
                    rules={[
                      {
                        required: true,
                        message: "Entrez la sous categorie",
                      },
                    ]}
                  >
                    <Select
                      style={{ width: "100%" }}
                      placeholder="Selectionnez"
                      onChange={handleSousCategChange}
                    >
                      <Option selected value="">Liste...</Option>

                      {selectedCategId &&
                        dataSousCategProduit?.data?.rows
                          .filter(
                            (item) => item.id_category === selectedCategId
                          )
                          .map((item, index) => (
                            <Option key={index} value={item.id}>
                              {item.souscategory}
                            </Option>
                          ))}
                    </Select>
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item
                    name="id_unity"
                    label="Unité de mesure"
                    rules={[
                      {
                        required: true,
                        message: "Entrez l'unite de mesure",
                      },
                    ]}
                  >
                    <Select
                      style={{ width: "100%" }}
                      placeholder="Selectionnez"
                      onChange={handleUniteChange}
                    >
                      <Option selected value="">Liste...</Option>
                      {
                        dataUnite &&
                          dataUnite !== undefined ?
                          dataUnite?.data?.rows?.map((item, i) => (
                            <Option key={i} value={item.id}>{item.unity}</Option>
                          ))
                          : ""
                      }
                    </Select>
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={16}>
                <Col span={24}>
                  <Form.Item
                    name="tva"
                    label="Tva"
                    rules={[
                      {
                        required: true,
                        message: "Entrez le tva",
                      },
                    ]}
                  >
                    <Input
                      style={{ width: "100%" }}
                      placeholder="Entrez le tva"
                      name="tva"
                      onChange={handleChange}
                    />
                  </Form.Item>
                </Col>

              </Row>

              <Row gutter={16}>
                <Col span={24}>
                  <Form.Item
                    name="description"
                    label="Description"
                    rules={[
                      {
                        required: true,
                        message: "Entrez la description",
                      },
                    ]}
                  >
                    <Input
                      style={{ width: "100%" }}
                      placeholder="Entrez la description"
                      name="description"
                      onChange={handleChange}
                    />
                  </Form.Item>
                </Col>

              </Row>

              <Divider orientation="left" plain>Images (maximum 3)</Divider>
              <Row gutter={16}>
                <Col span={8}>
                  <Form.Item
                    name="image"
                    label="Photo 1 · Couverture (obligatoire)"
                    rules={[
                      {
                        required: true,
                        message: "Image Produit",
                      },
                    ]}
                  >
                    <div className="col" style={{ marginTop: 15 }}>
                      <Image
                        className='form-control'
                        src={image_default || image_default_name}
                        style={{ width: 120 }}
                        alt=""
                      />
                      <br />
                      <label className={'badge bg-primary'} style={{ color: 'white' }}>
                        Attacher Image
                        <input type='file' style={{ display: 'none' }} onChange={handleImageUpload} />
                      </label>
                    </div>
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="Photo 2 · Produit dans son emballage" tooltip="Ex. les sacs bande rouge remplis. À défaut, la photo de l’emballage du catalogue est affichée.">
                    <div className="col" style={{ marginTop: 15 }}>
                      {imageDefault2 && <><Image className='form-control' src={imageDefault2} style={{ width: 120 }} alt="" /><br /></>}
                      <label className={'badge bg-primary'} style={{ color: 'white' }}>
                        Attacher Image
                        <input type='file' style={{ display: 'none' }} onChange={handleImage2Upload} />
                      </label>
                    </div>
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="Photo 3 · Autre vue utile" tooltip="Gros plan, calibre, champ, entrepôt…">
                    <div className="col" style={{ marginTop: 15 }}>
                      {imageDefault3 && <><Image className='form-control' src={imageDefault3} style={{ width: 120 }} alt="" /><br /></>}
                      <label className={'badge bg-primary'} style={{ color: 'white' }}>
                        Attacher Image
                        <input type='file' style={{ display: 'none' }} onChange={handleImage3Upload} />
                      </label>
                    </div>
                  </Form.Item>
                </Col>
              </Row>

              <Divider orientation="left" plain>Logistique & vente</Divider>
              <Row gutter={16}>
                <Col span={24}>
                  <Form.Item label="Conditionnement de vente">
                    <ConditionnementVente valeur={condAjout} onChange={setCondAjout} emballages={emballagesActifs} zones={zonesLivraison} produit={credentials.produit} />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="Quantité minimum à commander">
                    <Input
                      type="number"
                      min={1}
                      step="1"
                      style={{ width: "100%" }}
                      value={credentials.qte_min_commande}
                      onChange={(e) => setCredentials((p) => ({ ...p, qte_min_commande: parseInt(e.target.value) || 1 }))}
                    />
                  </Form.Item>
                </Col>
              </Row>

              <Divider orientation="left" plain>Visibilité & méthode de stock</Divider>
              <Row gutter={16}>
                <Col span={8}>
                  <Form.Item label="Visible sur le marketplace (vente)">
                    <Select
                      style={{ width: "100%" }}
                      value={credentials.actif_marketplace ? "oui" : "non"}
                      onChange={(v) => setCredentials((p) => ({ ...p, actif_marketplace: v === "oui" }))}
                    >
                      <Option value="oui">Oui</Option>
                      <Option value="non">Non</Option>
                    </Select>
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="Disponible pour l'enregistrement de production">
                    <Select
                      style={{ width: "100%" }}
                      value={credentials.actif_production ? "oui" : "non"}
                      onChange={(v) => setCredentials((p) => ({ ...p, actif_production: v === "oui" }))}
                    >
                      <Option value="oui">Oui</Option>
                      <Option value="non">Non</Option>
                    </Select>
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="Méthode de gestion de stock">
                    <Select
                      style={{ width: "100%" }}
                      value={credentials.methode_gestion_stock || "FIFO"}
                      onChange={(v) => setCredentials((p) => ({ ...p, methode_gestion_stock: v }))}
                    >
                      <Option value="FIFO">FIFO (premier entré, premier sorti)</Option>
                      <Option value="FEFO">FEFO (expiration la plus proche en premier)</Option>
                    </Select>
                  </Form.Item>
                </Col>
              </Row>

              <Divider orientation="left" plain>Caractéristiques</Divider>
              <CaracteristiquesFields value={caracteristiques} onChange={setCaracteristiques} />

            </Form>
          </Drawer>
        </>
      }
      content={
        <div>
          {
            dataProduitLoad ? (
              <SpinLoader />
            ) : (
              <>
                <Table
                  dataSource={filteredData}
                  loading={dataProduitLoad}
                  rowKey="id"
                  className=" h-[70vh] overflow-auto"
                  columns={[
                    {
                      title: "N°",
                      dataIndex: "index",
                      key: "index",
                      render: (_, __, index) => index + 1,
                      width: "3rem",
                    },
                    {
                      title: "Designation",
                      dataIndex: "prod",
                      key: "prod",
                      render: (_, item) => (
                        <>
                          <List.Item.Meta
                            className=" flex items-center gap-4"
                            avatar={<Avatar src={`${urlImage(item?.image, baseURL)}`} />}
                            title={
                              <strong>
                                {`${item?.produit}`}
                              </strong>
                            }
                            description={item?.description}
                          />
                        </>
                      ),
                    },

                    {
                      title: "Categories",
                      dataIndex: "categ",
                      key: "categ",
                      render: (_, item) => (
                        <>
                          <List.Item.Meta
                            className=" flex items-center gap-4"
                            title={
                              <h6 >
                                {item?.__tbl_ecom_category && item.__tbl_ecom_category.category
                                  ? item.__tbl_ecom_category.category
                                  : ""}
                              </h6>
                            }
                          // description={item?.__tbl_ecom_category?.description}
                          />
                        </>
                      ),
                    },

                    {
                      title: "Sous Categories",
                      dataIndex: "categ",
                      key: "categ",
                      render: (_, item) => (
                        <>
                          <List.Item.Meta
                            className=" flex items-center gap-4"
                            title={
                              <h6 >
                                {item?.__tbl_ecom_souscategory && item.__tbl_ecom_souscategory.souscategory
                                  ? item.__tbl_ecom_souscategory.souscategory
                                  : ""}
                              </h6>
                            }
                          // description={item?.__tbl_ecom_souscategory?.description}
                          />
                        </>
                      ),
                    },
                    {
                      title: "Méthode",
                      key: "methode_gestion_stock",
                      align: "center" as const,
                      render: (_, item: any) => (
                        <Tag color={item.methode_gestion_stock === "FEFO" ? "orange" : "purple"}>
                          {item.methode_gestion_stock || "FIFO"}
                        </Tag>
                      ),
                    },

                    //  {
                    //    title: "Date de création",
                    //    dataIndex: "date",
                    //    key: "date",

                    //    render: (_, item, index) => (
                    //      <a>{frenchFormattedDate(item?.createdAt)}</a>
                    //    ),
                    //  },
                    // Actions réservées au super_admin (superAdminOnly côté
                    // backend sur ces routes).
                    ...(isSuperAdmin
                      ? [{
                        title: "En ligne",
                        key: "actif_marketplace",
                        align: "center" as const,
                        render: (_: any, item: any) => (
                          <Tag
                            onClick={() => handleToggleActifMarketplace(item)}
                            color={item.actif_marketplace !== false ? "green" : "default"}
                            className="p-2 cursor-pointer"
                          >
                            {item.actif_marketplace !== false ? "En ligne" : "Hors ligne"}
                          </Tag>
                        ),
                      },
                      {
                        title: "Statut",
                        key: "actif_production",
                        align: "center" as const,
                        render: (_: any, item: any) => (
                          <Tag
                            onClick={() => handleToggleActifProduction(item)}
                            color={item.actif_production !== false ? "blue" : "default"}
                            className="p-2 cursor-pointer"
                          >
                            {item.actif_production !== false ? "Actif" : "Inactif"}
                          </Tag>
                        ),
                      },
                      {
                        title: "Modifier",
                        key: "update",
                        dataIndex: "update",
                        align: "center" as const,
                        render: (_: any, item: any) => (
                          <>
                            <Tag onClick={() => showElement(item)} color="green" className=" p-2 cursor-pointer">
                              <EditIcon size={16} />
                            </Tag>
                          </>
                        ),
                      },
                      {
                        title: "Supprimer",
                        key: "delete",
                        align: "center" as const,
                        render: (_: any, item: any) => (
                          <>
                            <Popconfirm
                              placement="bottom"
                              title="Supprimer le produit"
                              description="Voulez-vous vraiment supprimer cet produit?"
                              okText="OUI"
                              cancelText="NON"
                              onConfirm={() => handleDelete(item?.id)}
                            >
                              <Tag color="volcano" className=" p-2 cursor-pointer">
                                <Trash2 size={16} />
                              </Tag>
                            </Popconfirm>
                          </>
                        ),
                      }]
                      : []),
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
                                <SheetTitle>Détail Produit</SheetTitle>
                                <SheetDescription asChild>
                                  <div className=" w-full py-6 px-2 flex flex-col gap-8">
                                    <div className=" w-full flex justify-center">
                                      <Avatar
                                        src={`${urlImage(item?.image, baseURL)}`}
                                        className=" w-20 h-20"
                                      />
                                    </div>
                                    <div>
                                      <div className="overflow h-10">
                                        <div className="border-t border-gray-200  py-5 sm:p-0">
                                          <dl className="sm:divide-y sm:divide-gray-200">
                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                              <dt className="text-sm font-medium text-gray-500">
                                                Designation
                                              </dt>
                                              <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                <strong>
                                                  {`${item?.produit}`}
                                                </strong>
                                              </dd>
                                            </div>
                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                              <dt className="text-sm font-medium text-gray-500">
                                                Description
                                              </dt>
                                              <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                {item?.description}
                                              </dd>
                                            </div>
                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                              <dt className="text-sm font-medium text-gray-500">
                                                Catécogorie
                                              </dt>
                                              <dd className="mt-1  text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                {`${item?.__tbl_ecom_category?.category ?? ""}`}<br />
                                                <small>{`${item?.__tbl_ecom_category?.description ?? ""}`}</small>
                                              </dd>
                                            </div>
                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                              <dt className="text-sm font-medium text-gray-500">
                                                Sous Catégorie
                                              </dt>
                                              <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                {item?.__tbl_ecom_souscategory?.souscategory ?? ""}<br />
                                                <small>{`${item?.__tbl_ecom_souscategory?.description ?? ""}`}</small>
                                                
                                              </dd>
                                            </div>
                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                              <dt className="text-sm font-medium text-gray-500">
                                                Unité de mesure
                                              </dt>
                                              <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                {item?.__tbl_ecom_unitesmesure?.unity}
                                              </dd>
                                            </div>
                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                              <dt className="text-sm font-medium text-gray-500">
                                                Tva
                                              </dt>
                                              <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                {item?.tva}
                                              </dd>
                                            </div>
                                            {item?.caracteristiques && (
                                              <>
                                                {[
                                                  ["Variété", item.caracteristiques.variete],
                                                  ["Origine / Zone", item.caracteristiques.origine],
                                                  ["Qualité / Grade", item.caracteristiques.qualite],
                                                  ["Conditionnement", item.caracteristiques.conditionnement],
                                                  ["Conservation", item.caracteristiques.conservation],
                                                ].filter(([, v]) => v).map(([label, v]) => (
                                                  <div key={label} className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                    <dt className="text-sm font-medium text-gray-500">{label}</dt>
                                                    <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">{v}</dd>
                                                  </div>
                                                ))}
                                                {(item.caracteristiques.libres || []).map((l: any) => (
                                                  <div key={l.cle} className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                    <dt className="text-sm font-medium text-gray-500">{l.cle}</dt>
                                                    <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">{l.valeur}</dd>
                                                  </div>
                                                ))}
                                              </>
                                            )}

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
              </>
            )
          }
        </div>

      }
    />

    <Drawer
      title="Modifier le produit"
      width={720}
      onClose={onClose}
      open={openUpdate}
      styles={{
        body: {
          paddingBottom: 80,
        },
      }}
      extra={
        <Space>
          {/* <Button onClick={onClose}>Cancel</Button> */}
          <Button
            className="w-[100%]"
            onClick={handleUpdate}
          >
            {loading ? (
              <Loader />
            ) : (
              "Modifier"
            )}
          </Button>
        </Space>
      }
    >
      <Form layout="vertical" hideRequiredMark form={formProduit}
        initialValues={{
          produit: produit1,
          image: image_default_name,
          description: description,
          id_unity: unitemesue,
          id_category: categ,
          id_souscategory: sousCateg,
          tva: tvap
        }}
      >
        <Divider orientation="left" plain>Informations générales</Divider>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item
              name="produit"
              label="Designation Produit"
              rules={[
                {
                  required: true,
                  message: "Designation produit",
                },
              ]}
              initialValue={produit1}
            >
              <Input
                type="text"
                name="produit"
                value={produit1}
                onChange={handleChange}
                id="produit"
                placeholder="Designation produit"
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="id_category"
              label="Catégories"
              rules={[{ required: true, message: "En sigle" }]}
            >
              <Select showSearch style={{ width: "100%" }} dropdownStyle={{ height: 200 }}

                placeholder="Selectionner categorie" optionFilterProp="children"

                filterOption={(input: string, option: any) =>
                  option.children.toLowerCase().indexOf(input.toLowerCase()) >= 0
                }

              >
                <Option selected value="">Listes...
                </Option>
                {
                  dataCategProduit?.data?.rows?.map((item, i) => (
                    <Option key={i} value={item.id}>{item.category}</Option>
                  ))}
              </Select>
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item
              name="id_souscategory"
              label="Sous Catégories"
              rules={[
                {
                  required: true,
                  message: "Entrez la sous categorie",
                },
              ]}
            >
              <Select
                style={{ width: "100%" }}
                placeholder="Selectionnez"
                onChange={handleSousCategChange}

              >
                <Option selected value="">Liste...</Option>

                {selectedCategId &&
                  dataSousCategProduit?.data?.rows
                    .filter(
                      (item) => item.id_category === selectedCategId
                    )
                    .map((item, index) => (
                      <Option key={index} value={item.id}>
                        {item.souscategory}
                      </Option>
                    ))}
              </Select>
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="id_unity"
              label="Unité de mesure"
              rules={[
                {
                  required: true,
                  message: "Entrez l'unite de mesure",
                },
              ]}
            >
              <Select
                style={{ width: "100%" }}
                placeholder="Selectionnez"
                onChange={handleUniteChange}
              >
                <Option selected value="">Liste...</Option>
                {
                  dataUnite &&
                    dataUnite !== undefined ?
                    dataUnite?.data?.rows?.map((item, i) => (
                      <Option key={i} value={item.id}>{item.unity}</Option>
                    ))
                    : ""
                }
              </Select>
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={16}>
          <Col span={24}>
            <Form.Item
              name="tva"
              label="Tva"
              rules={[
                {
                  required: true,
                  message: "Entrez le tva",
                },
              ]}
            >
              <Input
                style={{ width: "100%" }}
                placeholder="Entrez le tva"
                name="tva"
                onChange={handleChange}
              />
            </Form.Item>
          </Col>

        </Row>

        <Row gutter={16}>
          <Col span={24}>
            <Form.Item
              name="description"
              label="Description"
              rules={[
                {
                  required: true,
                  message: "Entrez la description",
                },
              ]}
            >
              <Input
                style={{ width: "100%" }}
                placeholder="Entrez la description"
                name="description"
                onChange={handleChange}
              />
            </Form.Item>
          </Col>

        </Row>

        <Divider orientation="left" plain>Images (maximum 3)</Divider>
        <Row gutter={16}>
          <Col span={8}>
            <Form.Item
              name="image"
              label="Photo 1 · Couverture (obligatoire)"
              rules={[
                {
                  required: true,
                  message: "Image produit",
                },
              ]}
            >
              <div className="col" style={{ marginTop: 15 }}>
                <Image
                  className='form-control'
                  src={image_default || image_default_name}
                  style={{ width: 120 }}
                  alt=""
                />
                <br />
                <label className={'badge bg-primary'} style={{ color: 'white' }}>
                  Attacher Image
                  <input type='file' style={{ display: 'none' }} onChange={handleImageUpload} />
                </label>
              </div>
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="Photo 2 · Produit dans son emballage" tooltip="Ex. les sacs bande rouge remplis. À défaut, la photo de l’emballage du catalogue est affichée.">
              <div className="col" style={{ marginTop: 15 }}>
                {imageDefault2Modif && <><Image className='form-control' src={imageDefault2Modif} style={{ width: 120 }} alt="" /><br /></>}
                <label className={'badge bg-primary'} style={{ color: 'white' }}>
                  Attacher Image
                  <input type='file' style={{ display: 'none' }} onChange={handleImage2ModifUpload} />
                </label>
              </div>
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="Photo 3 · Autre vue utile" tooltip="Gros plan, calibre, champ, entrepôt…">
              <div className="col" style={{ marginTop: 15 }}>
                {imageDefault3Modif && <><Image className='form-control' src={imageDefault3Modif} style={{ width: 120 }} alt="" /><br /></>}
                <label className={'badge bg-primary'} style={{ color: 'white' }}>
                  Attacher Image
                  <input type='file' style={{ display: 'none' }} onChange={handleImage3ModifUpload} />
                </label>
              </div>
            </Form.Item>
          </Col>
        </Row>

        <Divider orientation="left" plain>Logistique & vente</Divider>
        <Row gutter={16}>
          <Col span={24}>
            <Form.Item label="Conditionnement de vente">
              <ConditionnementVente
                valeur={{ id_emballage: idEmballageModif, unite_mesure: uniteMesureModif, equivalence_kg: equivalenceKgModif }}
                onChange={(v) => { setIdEmballageModif(v.id_emballage); setUniteMesureModif(v.unite_mesure); setEquivalenceKgModif(v.equivalence_kg); }}
                emballages={emballagesActifs} zones={zonesLivraison}
                produit={produit1}
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="Quantité minimum à commander">
              <Input
                type="number"
                min={1}
                step="1"
                style={{ width: "100%" }}
                value={qteMinCommandeModif}
                onChange={(e) => setQteMinCommandeModif(parseInt(e.target.value) || 1)}
              />
            </Form.Item>
          </Col>
        </Row>

        <Divider orientation="left" plain>Visibilité & méthode de stock</Divider>
        <Row gutter={16}>
          <Col span={8}>
            <Form.Item label="Visible sur le marketplace (vente)">
              <Select
                style={{ width: "100%" }}
                value={actifMarketplaceModif ? "oui" : "non"}
                onChange={(v) => setActifMarketplaceModif(v === "oui")}
              >
                <Option value="oui">Oui</Option>
                <Option value="non">Non</Option>
              </Select>
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="Disponible pour l'enregistrement de production">
              <Select
                style={{ width: "100%" }}
                value={actifProductionModif ? "oui" : "non"}
                onChange={(v) => setActifProductionModif(v === "oui")}
              >
                <Option value="oui">Oui</Option>
                <Option value="non">Non</Option>
              </Select>
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="Méthode de gestion de stock">
              <Select
                style={{ width: "100%" }}
                value={methodeGestionStockModif}
                onChange={(v) => setMethodeGestionStockModif(v)}
              >
                <Option value="FIFO">FIFO (premier entré, premier sorti)</Option>
                <Option value="FEFO">FEFO (expiration la plus proche en premier)</Option>
              </Select>
            </Form.Item>
          </Col>
        </Row>

        <Divider orientation="left" plain>Caractéristiques</Divider>
        <CaracteristiquesFields value={caracteristiquesModif} onChange={setCaracteristiquesModif} />

      </Form>
    </Drawer>
  </div>;
};

export default Home;
