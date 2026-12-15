"use client";

import useAuth from "@/controller/hooks/useAuth";
import LayoutCompWithTable from "@/view/model/LayoutCompWithTable";
import { Button } from "@/components/ui/button";
import {
  Avatar,
  Col,
  Form,
  List,
  Popconfirm,
  Row,
  Space,
  Table,
  Tag,
  DatePicker,
  Upload,
  Modal,
  Alert,
  Tabs,
  Divider,
  Image,
  Tooltip,
  InputNumber,
  Select,
} from "antd";
import { useQuery } from "react-query";
import { EditIcon, ListCollapse, Trash2, Camera, Image as ImageIcon, X, Plus, MapPin, FileText, User, CreditCard, Settings } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { frenchFormattedDate } from "@/lib/dates";
import { baseURL } from "@/controller/api/config/baseUrl";

import { Input } from "antd";

import {
  _addIdentification,
  _identification,
  _updateIdentification,
} from "@/controller/tanstack/identification/getIdentification.service";
import { useEffect, useState, useRef } from "react";
import { IdentificationCredentials, ParcelleCredentials, TblEcomVillage } from "@/types";

import {
  useHierarchyProvinces,
  useHierarchyTerritoires,
  useHierarchyChefferies,
  useHierarchyGroupements,
  useHierarchyVillages
} from "@/controller/tanstack/localities/useHierarchyForForms";

import { _roles } from "@/controller/tanstack/role/getRole.service";
import useIdentification from "@/controller/tanstack/identification/useIdentification";
import useDeleteIdentification from "@/controller/tanstack/identification/useDeleteIdenty";
import "react-phone-input-2/lib/style.css";
import { Moment } from "moment";
import Loader from "@/components/global/loader/Loader";
import { generateIdentificationPdf } from "@/components/docs/identificationpdf";
import { FiPrinter } from "react-icons/fi";
import { useForm } from "antd/es/form/Form";
import LayoutComponentDrawer from "@/view/model/LayoutComponentDrawer";
import useUpdateIdentifer from "@/controller/tanstack/identification/useUpdateIdentiter";
import SpinLoader from "@/components/global/lazy/SpinLoader";
import 'dayjs/locale/fr';
import moment from "moment";
import { Collapse } from "antd";
import useAddRoleTouser from "@/controller/tanstack/identification/useAddRoleTouser";
import useDeleteRoleToUser from "@/controller/tanstack/identification/useDeleteRoleToUser";
const { Panel } = Collapse;

const { Dragger } = Upload;

type DateValueType = string | null;

// KYC Extended Fields Types
interface KYCExtendedFields {
  etat_civil?: string;
  taille_menage?: number;
  type_piece_identite?: string;
  numero_piece_identite?: string;
  telephone_mobile_money?: string;
  operateur_mobile_money?: string;
  anciennete_cooperative?: number;
  cotisations_cooperative?: number;
  statut_verification?: string;
  kyc_completion?: number;
}

// Plot/Parcelle Types
interface PlotFormData {
  code_parcelle: string;
  superficie_ha: number;
  adresse?: string;
  culture?: string;
  culture_libre?: string;
  gps_latitude?: number;
  gps_longitude?: number;
  type_agriculture?: string;
  rendement_observe?: number;
  unite_rendement?: string;
  tenure_fonciere?: string;
  campagne?: string;
  annee?: number;
  statut?: string;
  id_user?: number;
  id_cooperative?: number;
  idprovince?: number;
  idterritoire?: number;
  idchefferie?: number;
  idgroupement?: number;
  idvillage?: number;
  observations?: string;
}

interface KYCDocuments {
  photo_kyc?: string;
  piece_identite_recto?: string;
  piece_identite_verso?: string;
  selfie_avec_piece?: string;
  justificatif_domicile?: string;
}

const Home = () => {
  const { token } = useAuth();

  // State for hierarchical selectors
  const [selectedProvinceId, setSelectedProvinceId] = useState<number | undefined>();
  const [selectedTerritoireId, setSelectedTerritoireId] = useState<number | undefined>();
  const [selectedChefferieId, setSelectedChefferieId] = useState<number | undefined>();
  const [selectedGroupementId, setSelectedGroupementId] = useState<number | undefined>();
  const [selectedVillageId, setSelectedVillageId] = useState<number | undefined>();

  // New hierarchical queries
  const { data: provincesData, isLoading: provincesLoading } = useHierarchyProvinces(token!);
  const { data: territoiresData, isLoading: territoiresLoading } = useHierarchyTerritoires(token!, selectedProvinceId);
  const { data: chefferiesData, isLoading: chefferiesLoading } = useHierarchyChefferies(token!, selectedTerritoireId);
  const { data: groupementsData, isLoading: groupementsLoading } = useHierarchyGroupements(token!, selectedChefferieId);
  const { data: villagesData, isLoading: villagesLoading } = useHierarchyVillages(token!, {
    idgroupement: selectedGroupementId,
    idterritoire: selectedTerritoireId,
    idprovince: selectedProvinceId,
  });

  const { data: dataIdentification, isLoading: dataIdentificationLoad } =
    useQuery("data-identification", () => _identification(token!),
      {
        enabled: Boolean(token),
        retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
      }
    );

  const { data: dataRole } = useQuery(
    "data-role",
    () => _roles(token!),
    {
      enabled: Boolean(token),
      retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
    }
  );

  // State for KYC Extended Fields
  const [kycFields, setKycFields] = useState<KYCExtendedFields>({
    etat_civil: "",
    taille_menage: 1,
    type_piece_identite: "",
    numero_piece_identite: "",
    telephone_mobile_money: "",
    operateur_mobile_money: "",
    anciennete_cooperative: 0,
    cotisations_cooperative: 0,
    statut_verification: "en_attente",
    kyc_completion: 0,
  });

  // State for KYC Documents
  const [kycDocuments, setKycDocuments] = useState<KYCDocuments>({});

  // State for Camera Capture
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraFacing, setCameraFacing] = useState<"user" | "environment">("user");
  const videoRef = useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [capturingFor, setCapturingFor] = useState<keyof KYCDocuments | null>(null);

  // State for Multiple Plots
  const [plots, setPlots] = useState<PlotFormData[]>([]);
  const [showPlotModal, setShowPlotModal] = useState(false);
  const [editingPlotIndex, setEditingPlotIndex] = useState<number | null>(null);
  const [plotForm, setPlotForm] = useState<PlotFormData>({
    code_parcelle: "",
    superficie_ha: 0,
    adresse: "",
    culture: "",
    culture_libre: "",
    gps_latitude: undefined,
    gps_longitude: undefined,
    type_agriculture: "",
    rendement_observe: undefined,
    unite_rendement: "kg/ha",
    tenure_fonciere: "",
    campagne: "",
    annee: new Date().getFullYear(),
    statut: "active",
    observations: "",
  });

  const [credentials, setCredentials] = useState<IdentificationCredentials>({
    nom: "",
    postnom: "",
    phone: "",
    idroles: [],
    genre: "",
    password: "",
    date_naiss: "",
    email: "",
    idprovince: 0,
    idterritoire: 0,
    idchefferie: 0,
    idgroupement: 0,
    idvillage: 0,
    adresse: "",
    ...kycFields,
  });

  const initialFormValues: IdentificationCredentials = {
    nom: "",
    postnom: "",
    phone: "",
    idroles: [],
    genre: "",
    password: "",
    date_naiss: "",
    email: "",
    idprovince: 0,
    idterritoire: 0,
    idchefferie: 0,
    idgroupement: 0,
    idvillage: 0,
    adresse: "",
    etat_civil: "",
    taille_menage: 1,
    type_piece_identite: "",
    numero_piece_identite: "",
    telephone_mobile_money: "",
    operateur_mobile_money: "",
    anciennete_cooperative: 0,
    cotisations_cooperative: 0,
    statut_verification: "en_attente",
    kyc_completion: 0,
  };


  const [form] = Form.useForm<IdentificationCredentials>();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      [name]: value,
    }));
  };

  const {
    mutateAsync: _addIdentification,
    isLoading: loadAddIdentification,
  } = useIdentification();
  const {
    mutateAsync: _updateIdentification,
    isLoading: loadUpdate,
  } = useUpdateIdentifer();

  const {
    mutateAsync: _addRoleToUser,
    isLoading: loadroleuser,
  } = useAddRoleTouser();

  const {
    mutateAsync: _deleteRoleToUser,
    isLoading: loaddeleteroleuser,
  } = useDeleteRoleToUser();

  const {
    mutateAsync: _deleteIdentification,
  } = useDeleteIdentification();

  const [selectedRoles, setSelectedRoles] = useState<number[]>([]);
  const handleCheckboxChange = (
    event: React.ChangeEvent<HTMLInputElement>,
    roleId: number
  ) => {
    const isChecked = event.target.checked;
    if (isChecked) {
      setSelectedRoles([...selectedRoles, roleId]);
    } else {
      setSelectedRoles(selectedRoles.filter((id) => id !== roleId));
    }
  };

  const [phone, setPhone] = useState<string>("");


  const handleSubmit = async () => {
    await _addIdentification({
      credentials: {
        nom: credentials?.nom,
        postnom: credentials?.postnom,
        phone: credentials.phone,
        idroles: selectedRoles,
        genre: credentials?.genre,
        password: credentials?.password,
        date_naiss: credentials?.date_naiss,
        email: credentials?.email,
        idprovince: credentials?.idprovince,
        idterritoire: credentials?.idterritoire,
        idchefferie: credentials?.idchefferie,
        idgroupement: credentials?.idgroupement,
        idvillage: credentials?.idvillage,
        adresse: credentials?.adresse,
      },
      token: token!,
    });
  };


  const handleSubmitAddRole = async (idUser: number) => {
    await _addRoleToUser({
      credentials: {
        id_user: idUser,
        id_roles: selectedRoles
      },
      token: token!,
    });
  };

  const handleSubmitDeleteRole = async (idUser: number) => {
    await _deleteRoleToUser({
      credentials: {
        id_user: idUser,
        id_roles: selectedRoles
      },
      token: token!,
    });
  };

  const handleDelete = async (userId: number) => {
    await _deleteIdentification({
      useid: userId,
      token: token!,
    });
  };

  const handleGenreChange = (value: string) => {
    setGenreident(value)
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      genre: value,
    }));
  };

  const handleDateChange = (
    date: Moment | null,
    dateString: string | string[]
  ) => {
    if (date && dateString) {
      const formattedDate = Array.isArray(dateString)
        ? dateString[0]
        : dateString;
      setCredentials((prevCredentials) => ({
        ...prevCredentials,
        date_naiss: formattedDate,
      }));
    }
  };
  const [formattedDate, setFormattedDate] = useState<string>(moment().format("DD/MM/YYYY"));
  const formatReceivedDate = (dateString: string) => {
    return moment(dateString, ["DD/MM/YYYY", moment.ISO_8601]).format("DD/MM/YYYY");
  };

  const handleDateChange1 = (date: Moment | null, dateString: string) => {
    const formattedDateString = formatReceivedDate(dateString);
    // Mettre à jour la date formatée
    setFormattedDate(formattedDateString);
  };
  //add drawer
  useEffect(() => {
    form.setFieldsValue(credentials);
  }, [credentials]);

  const [open, setOpen] = useState(false);
  const [openUpdate, setOpenUpdate] = useState(false);

  const showDrawer = () => {
    setOpen(true);
    form.setFieldsValue(initialFormValues);
  };

  const onClose = () => {
    setOpen(false);
    setOpenUpdate(false)
    form.setFieldsValue(initialFormValues);
  };

  // Hierarchy change handlers
  const handleProvinceChange = (value: number) => {
    setSelectedProvinceId(value);
    setSelectedTerritoireId(undefined);
    setSelectedChefferieId(undefined);
    setSelectedGroupementId(undefined);
    setSelectedVillageId(undefined);
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      idprovince: value,
      idterritoire: 0,
      idchefferie: 0,
      idgroupement: 0,
      idvillage: 0,
    }));
  };

  const handleTerritoireChange = (value: number) => {
    setSelectedTerritoireId(value);
    setSelectedChefferieId(undefined);
    setSelectedGroupementId(undefined);
    setSelectedVillageId(undefined);
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      idterritoire: value,
      idchefferie: 0,
      idgroupement: 0,
      idvillage: 0,
    }));
  };

  const handleChefferieChange = (value: number) => {
    setSelectedChefferieId(value);
    setSelectedGroupementId(undefined);
    setSelectedVillageId(undefined);
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      idchefferie: value,
      idgroupement: 0,
      idvillage: 0,
    }));
  };

  const handleGroupementChange = (value: number) => {
    setSelectedGroupementId(value);
    setSelectedVillageId(undefined);
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      idgroupement: value,
      idvillage: 0,
    }));
  };

  const handleVillage = (value: number) => {
    setSelectedVillageId(value)
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      idvillage: value,
    }));
  };

  const genreOptions = [
    { label: "Genre", value: "" },
    { label: "Masculin", value: "M" },
    { label: "Féminin", value: "F" },
  ];
  const [searchedText, setSearchedText] = useState<string>("");
  const filteredData = dataIdentification?.data?.rows?.filter(
    (item: any): boolean => {
      return Object.keys(item).some((key: string) =>
        item[key]?.toString().toLowerCase().includes(searchedText.toLowerCase())
      );
    }
  );

  const [formIdentificationUpdate] = useForm<IdentificationCredentials>()
  const [name, setName] = useState("")
  const [postnom, setPostNom] = useState("")
  const [genreident, setGenreident] = useState("")
  const [password, setPassword] = useState("")
  const [email, setEmail] = useState("")
  const [_adresse, setAdresse] = useState("")
  const [id, setId] = useState(Number)

  const showDrawerUpdate = (element: any) => {
    setOpenUpdate(true);

    // Define values directly from the element object
    const formattedDate = element?.date_naiss;
    const rolesFromResponse = element?.__tbl_ecom_roles?.map((role: any) => role.id);

    setName(element?.nom);
    setPostNom(element?.postnom);
    setPhone(element?.phone);
    handleGenreChange(element?.sexe);
    setPassword(element?.password);
    setFormattedDate(formattedDate);
    setEmail(element?.email);

    // Set hierarchical values
    handleProvinceChange(element?.__tbl_ecom_province?.id);
    handleTerritoireChange(element?.__tbl_ecom_territoire?.id);

    // Handle chefferie if exists
    if (element?.__tbl_ecom_chefferie?.id) {
      handleChefferieChange(element?.__tbl_ecom_chefferie?.id);
    }

    // Handle groupement if exists
    if (element?.__tbl_ecom_groupement?.id) {
      handleGroupementChange(element?.__tbl_ecom_groupement?.id);
    }

    handleVillage(element?.__tbl_ecom_village?.id);
    setAdresse(element?.addresse);
    setId(element?.id);
    setSelectedRoles(rolesFromResponse);

    formIdentificationUpdate.setFieldsValue({
      nom: element?.nom,
      postnom: element?.postnom,
      phone: element?.phone,
      idroles: rolesFromResponse,
      email: element?.email,
      genre: element?.sexe,
      password: element?.password,
      date_naiss: formattedDate,
      idprovince: element?.__tbl_ecom_province?.id,
      idterritoire: element?.__tbl_ecom_territoire?.id,
      idchefferie: element?.__tbl_ecom_chefferie?.id || 0,
      idgroupement: element?.__tbl_ecom_groupement?.id || 0,
      idvillage: element?.__tbl_ecom_village?.id,
      adresse: element?.addresse
    });
  };

  const handleUpdateId = async (userId: number) => {
    // Valide les champs et obtient les valeurs du formulaire
    const values: IdentificationCredentials = await formIdentificationUpdate.validateFields();

    // Ajoute selectedRoles à values pour le champ idroles
    const updatedValues = {
      ...values,
      idroles: selectedRoles, // Associe idroles à selectedRoles
    };

    // Appelle la fonction _updateIdentification avec les valeurs mises à jour
    await _updateIdentification({
      credentials: updatedValues,
      useid: userId,
      token: token!,
    });
  };

  // ===== CAMERA CAPTURE FUNCTIONS =====
  const startCamera = async (documentType: keyof KYCDocuments) => {
    setCapturingFor(documentType);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: cameraFacing },
      });
      setCameraStream(stream);
      setShowCamera(true);
      // Play video after stream is set
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.play();
        }
      }, 100);
    } catch (error) {
      console.error("Error accessing camera:", error);
      alert("Impossible d'accéder à la caméra. Veuillez vérifier les permissions.");
    }
  };

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      setCameraStream(null);
    }
    setShowCamera(false);
    setCapturingFor(null);
  };

  const capturePhoto = () => {
    if (!videoRef.current || !capturingFor) return;

    const canvas = document.createElement("canvas");
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
      setKycDocuments((prev) => ({
        ...prev,
        [capturingFor]: dataUrl,
      }));
    }
    stopCamera();
  };

  const handleFileUpload = (documentType: keyof KYCDocuments) => (info: any) => {
    if (info.file.status === "done" && info.file.response) {
      // Handle server response
      setKycDocuments((prev) => ({
        ...prev,
        [documentType]: info.file.response.data?.url || info.file.response.url,
      }));
    } else if (info.file.originFileObj) {
      // Preview local file
      const reader = new FileReader();
      reader.onload = (e) => {
        setKycDocuments((prev) => ({
          ...prev,
          [documentType]: e.target?.result as string,
        }));
      };
      reader.readAsDataURL(info.file.originFileObj);
    }
  };

  const removeDocument = (documentType: keyof KYCDocuments) => {
    setKycDocuments((prev) => {
      const newState = { ...prev };
      delete newState[documentType];
      return newState;
    });
  };

  // ===== PLOT MANAGEMENT FUNCTIONS =====
  const openPlotModal = (index?: number) => {
    if (index !== undefined) {
      setEditingPlotIndex(index);
      setPlotForm(plots[index]);
    } else {
      setEditingPlotIndex(null);
      setPlotForm({
        code_parcelle: `PAR-${String(plots.length + 1).padStart(3, "0")}`,
        superficie_ha: 0,
        adresse: "",
        culture: "",
        culture_libre: "",
        gps_latitude: undefined,
        gps_longitude: undefined,
        type_agriculture: "",
        rendement_observe: undefined,
        unite_rendement: "kg/ha",
        tenure_fonciere: "",
        campagne: "",
        annee: new Date().getFullYear(),
        statut: "active",
        observations: "",
      });
    }
    setShowPlotModal(true);
  };

  const closePlotModal = () => {
    setShowPlotModal(false);
    setEditingPlotIndex(null);
  };

  const handlePlotFormChange = (field: string, value: any) => {
    setPlotForm((prev) => ({ ...prev, [field]: value }));
  };

  const savePlot = () => {
    if (!plotForm.code_parcelle || !plotForm.superficie_ha) {
      alert("Code parcelle et superficie sont requis");
      return;
    }

    if (editingPlotIndex !== null) {
      setPlots((prev) => {
        const newPlots = [...prev];
        newPlots[editingPlotIndex] = { ...plotForm };
        return newPlots;
      });
    } else {
      setPlots((prev) => [...prev, { ...plotForm }]);
    }
    closePlotModal();
  };

  const deletePlot = (index: number) => {
    if (window.confirm("Supprimer cette parcelle ?")) {
      setPlots((prev) => prev.filter((_, i) => i !== index));
    }
  };

  // KYC Field Handlers
  const handleKycFieldChange = (field: string, value: any) => {
    setKycFields((prev) => ({ ...prev, [field]: value }));
    setCredentials((prev) => ({ ...prev, [field]: value }));
  };

  const calculateKycCompletion = () => {
    let completed = 0;
    let total = 0;

    // Identity fields
    const identityFields = ["nom", "postnom", "prenom", "phone", "email", "date_naiss", "genre"];
    identityFields.forEach(f => { total++; if (credentials[f as keyof typeof credentials]) completed++; });

    // Address fields
    const addressFields = ["idprovince", "idterritoire", "idchefferie", "idgroupement", "idvillage", "adresse"];
    addressFields.forEach(f => { total++; if (credentials[f as keyof typeof credentials]) completed++; });

    // KYC Extended fields
    const kycExtFields = ["etat_civil", "taille_menage", "type_piece_identite", "numero_piece_identite",
                          "telephone_mobile_money", "operateur_mobile_money", "anciennete_cooperative",
                          "cotisations_cooperative"];
    kycExtFields.forEach(f => { total++; if (kycFields[f as keyof typeof kycFields]) completed++; });

    // KYC Documents
    const docFields = ["photo_kyc", "piece_identite_recto", "piece_identite_verso", "selfie_avec_piece", "justificatif_domicile"];
    docFields.forEach(f => { total++; if (kycDocuments[f as keyof typeof kycDocuments]) completed++; });

    // Plots
    total++; if (plots.length > 0) completed++;

    const completion = Math.round((completed / total) * 100);
    setKycFields((prev) => ({ ...prev, kyc_completion: completion }));
    setCredentials((prev) => ({ ...prev, kyc_completion: completion }));
    return completion;
  };

  // Handle submit for adding identification with KYC fields and plots
  const handleSubmitWithKyc = async () => {
    calculateKycCompletion();
    await _addIdentification({
      credentials: {
        nom: credentials?.nom,
        postnom: credentials?.postnom,
        phone: credentials.phone,
        idroles: selectedRoles,
        genre: credentials?.genre,
        password: credentials?.password,
        date_naiss: credentials?.date_naiss,
        email: credentials?.email,
        idprovince: credentials?.idprovince,
        idterritoire: credentials?.idterritoire,
        idchefferie: credentials?.idchefferie,
        idgroupement: credentials?.idgroupement,
        idvillage: credentials?.idvillage,
        adresse: credentials?.adresse,
        ...kycFields,
      },
      token: token!,
    });
  };


  return (
    <div>
      <LayoutCompWithTable
        title="Listes des utilisateurs"
        btn={
          <>
            <div className="w-full md:w-auto md:mr-4 flex gap-4 items-center">
              <Input.Search
                placeholder="Rechercher un utilisateur"
                className="placeholder:!text-xs"
                onSearch={(v) => setSearchedText(v)}
                onChange={(e) => setSearchedText(e.target.value)}
              />
              <Button onClick={showDrawer}>Ajouter L&apos; Utilisateur</Button>
              <Button onClick={() => generateIdentificationPdf('Liste des Utilisateur', filteredData)}><FiPrinter />Imprimer</Button>
            </div>


            <LayoutComponentDrawer
              onClose={onClose} open={open}
              btn=
              {<>
                <Space>
                  {/* <Button onClick={onClose}>Cancel</Button> */}
                  <Button onClick={handleSubmitWithKyc}>
                    {loadAddIdentification ? <Loader /> : "Enregistrer"}
                  </Button>
                </Space>
              </>} title="Nouvelle Identificatition"
              form={
                <Form layout="vertical" hideRequiredMark>
                  <Row gutter={16}>
                    <Col span={12}>
                      <Form.Item
                        name="nom"
                        label="Nom"
                        rules={[
                          {
                            required: true,
                            message: "Entrez le nom",
                          },
                        ]}
                      >
                        <Input
                          placeholder="Entrez le nom"
                          name="nom"
                          onChange={handleChange}
                        />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item
                        name="postnom"
                        label="Postnom"
                        rules={[{ required: true, message: "Entrez le postnom" }]}
                      >
                        <Input
                          style={{ width: "100%" }}
                          name="postnom"
                          onChange={handleChange}
                          placeholder="Entrez le postnom"
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  <Row gutter={16}>
                    <Col span={12}>
                      <Form.Item
                        name="phone"
                        label="Numéro de téléphone"
                        rules={[
                          {
                            required: true,
                            message: "Entrez le numéro de téléphone",
                          },
                        ]}
                      >

                        <Input
                          style={{ width: "100%" }}
                          placeholder="Numéro de téléphone"
                          name="phone"
                          onChange={handleChange}
                        />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item
                        name="email"
                        label="Adresse Email"
                        rules={[{ required: true, message: "Entrez l'adresse email" }]}
                      >
                        <Input
                          style={{ width: "100%" }}
                          placeholder="Entrez l'adresse email"
                          name="email"
                          onChange={handleChange}
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  <Row gutter={16}>
                    <Col span={12}>
                      <Form.Item
                        // onFinish={() => onFinish}

                        name="date_naiss"
                        label="Date de naissance"
                        rules={[
                          {
                            required: true,
                            message: "Entrez la date de naissance",
                          },
                        ]}
                      >
                        <DatePicker
                          style={{ width: "100%" }}
                          getPopupContainer={(trigger) => trigger.parentElement!}
                          format="DD/MM/YYYY"
                          onChange={handleDateChange}
                        />

                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item
                        name="genre"
                        label="Genre"
                        rules={[{ required: true, message: "Entrez le genre" }]}
                      >
                        <Select
                          style={{ width: "100%" }}
                          onChange={handleGenreChange}
                        >
                          {genreOptions.map((option) => (
                            <Select.Option key={option.value} value={option.value}>
                              {option.label}
                            </Select.Option>
                          ))}
                        </Select>
                      </Form.Item>
                    </Col>
                  </Row>

                  <Row gutter={16}>
                    <Col span={24}>
                      <Form.Item
                        // onFinish={() => onFinish}

                        name="idroles"
                        label="Roles"
                        rules={[
                          {
                            required: true,
                            message: "Entez le role",
                          },
                        ]}
                      >
                        <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                            {dataRole?.data?.rows.map((option) => (
                              <div key={option.id} className="mb-2 mr-2">
                                <label className="flex items-center">
                                  <input
                                    name="idroles"
                                    type="checkbox"
                                    className="form-checkbox h-5 w-5 text-blue-500"
                                    checked={selectedRoles.includes(option.id)}
                                    onChange={(event) => handleCheckboxChange(event, option.id)}
                                  />
                                  <span className="ml-2">{option.role}</span>
                                </label>
                              </div>
                            ))}
                          </div>
                        </dd>


                      </Form.Item>
                    </Col>
                  </Row>

                  <Row gutter={16}>
                    <Col span={8}>
                      <Form.Item
                        name="idprovince"
                        label="Province"
                        rules={[
                          {
                            required: true,
                            message: "Entrez le province ",
                          },
                        ]}
                      >
                        <Select
                          showSearch
                          placeholder="Sélectionnez une province"
                          onChange={handleProvinceChange}
                          filterOption={(input: string, option: any) =>
                            option.children
                              .toLowerCase()
                              .indexOf(input.toLowerCase()) >= 0
                          }
                        >
                          {provincesData?.map((item) => (
                            <Select.Option key={item.id} value={item.id}>
                              {item.province}
                            </Select.Option>
                          ))}
                        </Select>
                      </Form.Item>
                    </Col>

                    <Col span={8}>
                      <Form.Item
                        name="idterritoire"
                        label="Territoire"
                        rules={[
                          {
                            required: true,
                            message: "Entrez le territoire ",
                          },
                        ]}
                      >
                        <Select
                          placeholder="Sélectionnez un territoire"
                          onChange={handleTerritoireChange}
                          showSearch
                          filterOption={(input: string, option: any) =>
                            option.children
                              .toLowerCase()
                              .indexOf(input.toLowerCase()) >= 0
                          }
                          disabled={!selectedProvinceId || territoiresLoading}
                        >
                          {territoiresData?.map((item) => (
                            <Select.Option key={item.id} value={item.id}>
                              {item.territoire}
                            </Select.Option>
                          ))}
                          {territoiresLoading && <Select.Option disabled>Chargement...</Select.Option>}
                        </Select>
                      </Form.Item>
                    </Col>

                    <Col span={8}>
                      <Form.Item
                        name="idchefferie"
                        label="Chefferie / Secteur"
                        rules={[
                          {
                            required: false,
                            message: "Entrez la chefferie/secteur ",
                          },
                        ]}
                      >
                        <Select
                          placeholder="Sélectionnez une chefferie/secteur"
                          onChange={handleChefferieChange}
                          showSearch
                          filterOption={(input: string, option: any) =>
                            option.children
                              .toLowerCase()
                              .indexOf(input.toLowerCase()) >= 0
                          }
                          disabled={!selectedTerritoireId || chefferiesLoading}
                        >
                          {chefferiesData?.map((item) => (
                            <Select.Option key={item.id} value={item.id}>
                              {item.chefferie_secteur} ({item.type})
                            </Select.Option>
                          ))}
                          {chefferiesLoading && <Select.Option disabled>Chargement...</Select.Option>}
                        </Select>
                      </Form.Item>
                    </Col>
                  </Row>

                  <Row gutter={16}>
                    <Col span={8}>
                      <Form.Item
                        name="idgroupement"
                        label="Groupement"

                      >
                        <Select
                          placeholder="Sélectionnez un groupement"
                          onChange={handleGroupementChange}
                          showSearch
                          filterOption={(input: string, option: any) =>
                            option.children
                              .toLowerCase()
                              .indexOf(input.toLowerCase()) >= 0
                          }
                          disabled={!selectedChefferieId || groupementsLoading}
                        >
                          {groupementsData?.map((item) => (
                            <Select.Option key={item.id} value={item.id}>
                              {item.groupement}
                            </Select.Option>
                          ))}
                          {groupementsLoading && <Select.Option disabled>Chargement...</Select.Option>}
                        </Select>
                      </Form.Item>
                    </Col>

                    <Col span={8}>
                      <Form.Item
                        name="idvillage"
                        label="Village / Ville / Quartier"

                      >
                        <Select
                          placeholder="Sélectionnez un village"
                          onChange={handleVillage}
                          showSearch
                          filterOption={(input: string, option: any) =>
                            option.children
                              .toLowerCase()
                              .indexOf(input.toLowerCase()) >= 0
                          }
                          disabled={(!selectedGroupementId && !selectedTerritoireId && !selectedProvinceId) || villagesLoading}
                        >
                          {villagesData?.map((item) => (
                            <Select.Option key={item.id} value={item.id}>
                              {item.village} ({item.type_localite})
                            </Select.Option>
                          ))}
                          {villagesLoading && <Select.Option disabled>Chargement...</Select.Option>}
                        </Select>
                      </Form.Item>
                    </Col>

                    <Col span={8}>
                      <Form.Item
                        name="password"
                        label="Mot de passe par defaut"
                        rules={[
                          {
                            required: true,
                            message: "Entrez le mot de passe",
                          },
                        ]}
                      >
                        <Input
                          style={{ width: "100%" }}
                          placeholder="Mot de passe par defaut"
                          name="password"
                          onChange={handleChange}
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  <Row gutter={16}>
                    <Col span={24}>
                      <Form.Item
                        name="adresse"
                        label="Adresse"
                        rules={[
                          {
                            required: true,
                            message: "Entrez l'adresse",
                          },
                        ]}
                      >
                        <Input
                          style={{ width: "100%" }}
                          placeholder="Entrez l'adresse"
                          name="adresse"
                          onChange={handleChange}
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                </Form>

              }
            />

            <LayoutComponentDrawer
              onClose={onClose} open={openUpdate}
              btn=
              {<>
                <Space>
                  <Button onClick={() => handleUpdateId(id)}>
                    {loadUpdate ? <Loader /> : "Modifier"}
                  </Button>
                </Space>
              </>} title="Modifier L'identificatition"
              form={
                <>
                  <Form layout="vertical" form={formIdentificationUpdate}

                  >
                    <Row gutter={16}>
                      <Col span={12}>
                        <Form.Item
                          name="nom"
                          label="Nom"
                          rules={[
                            {
                              required: true,
                              message: "Entrez le nom",
                            },
                          ]}
                        >
                          <Input
                            placeholder="Entrez le nom"
                            onChange={handleChange}
                          />
                        </Form.Item>
                      </Col>
                      <Col span={12}>
                        <Form.Item
                          name="postnom"
                          label="Postnom"
                          rules={[{ required: true, message: "Entrez le postnom" }]}
                        >
                          <Input
                            style={{ width: "100%" }}
                            name="postnom"
                            onChange={handleChange}
                            placeholder="Entrez le postnom"
                          />
                        </Form.Item>
                      </Col>
                    </Row>

                    <Row gutter={16}>
                      <Col span={12}>
                        <Form.Item
                          name="phone"
                          label="Numéro de téléphone"
                          rules={[
                            {
                              required: true,
                              message: "Numéro de téléphone",
                            },
                          ]}
                        >
                          <Input
                            style={{ width: "100%" }}
                            placeholder="Numéro de téléphone"
                            name="phone"
                            onChange={handleChange}
                          />
                        </Form.Item>
                      </Col>
                      <Col span={12}>
                        <Form.Item
                          name="email"
                          label="Adresse email"
                          rules={[{ required: false, message: "Entrez l'adresse email" }]}
                        >
                          <Input
                            style={{ width: "100%" }}
                            placeholder="Entrez l'adresse email"
                            name="email"
                            onChange={handleChange}
                          />
                        </Form.Item>
                      </Col>
                    </Row>

                    <Row gutter={16}>
                      <Col span={12}>
                        <Form.Item
                          // onFinish={() => onFinish}
                          name="date_naiss"
                          label="Date de naissance"
                          rules={[
                            {
                              required: false,
                              message: "Entez la date de naissance",
                            },
                          ]}
                        >
                          <DatePicker
                            style={{ width: "100%" }}
                            value={formattedDate ? moment(formattedDate, "DD/MM/YYYY") : null}
                            format="DD/MM/YYYY"
                            onChange={(date, dateString) => handleDateChange1(date, dateString as string)}
                          /><span className="text-white">;</span>

                        </Form.Item>
                      </Col>
                      <Col span={12}>
                        <Form.Item
                          name="genre"
                          label="Genre"
                          rules={[{ required: false, message: "Entrez le genre" }]}
                        >
                          <Select
                            style={{ width: "100%" }}
                            onChange={handleGenreChange}
                          >
                            {genreOptions.map((option) => (
                              <Select.Option key={option.value} value={option.value}>
                                {option.label}
                              </Select.Option>
                            ))}
                          </Select>
                        </Form.Item>
                      </Col>
                    </Row>


                    <Row gutter={16}>
                      <Col span={6}>
                        <Form.Item
                          name="idprovince"
                          label="Province"
                          rules={[
                            {
                              required: false,
                              message: "Entrez le province ",
                            },
                          ]}
                        >
                          <Select
                            showSearch
                            placeholder="Sélectionnez une province"
                            onChange={handleProvinceChange}
                            filterOption={(input: string, option: any) =>
                              option.children
                                .toLowerCase()
                                .indexOf(input.toLowerCase()) >= 0
                            }
                          >
                            {provincesData?.map((item) => (
                              <Select.Option key={item.id} value={item.id}>
                                {item.province}
                              </Select.Option>
                            ))}
                          </Select>
                        </Form.Item>
                      </Col>

                      <Col span={6}>
                        <Form.Item
                          name="idterritoire"
                          label="Territoire"
                          rules={[
                            {
                              required: false,
                              message: "Entrez le territoire ",
                            },
                          ]}
                        >
                          <Select
                            placeholder="Sélectionnez un territoire"
                            onChange={handleTerritoireChange}
                            showSearch
                            filterOption={(input: string, option: any) =>
                              option.children
                                .toLowerCase()
                                .indexOf(input.toLowerCase()) >= 0
                            }
                            disabled={!selectedProvinceId || territoiresLoading}
                          >
                            {territoiresData?.map((item) => (
                              <Select.Option key={item.id} value={item.id}>
                                {item.territoire}
                              </Select.Option>
                            ))}
                            {territoiresLoading && <Select.Option disabled>Chargement...</Select.Option>}
                          </Select>
                        </Form.Item>
                      </Col>

                      <Col span={6}>
                        <Form.Item
                          name="idchefferie"
                          label="Chefferie / Secteur"
                          rules={[
                            {
                              required: false,
                              message: "Entrez la chefferie/secteur ",
                            },
                          ]}
                        >
                          <Select
                            placeholder="Sélectionnez une chefferie/secteur"
                            onChange={handleChefferieChange}
                            showSearch
                            filterOption={(input: string, option: any) =>
                              option.children
                                .toLowerCase()
                                .indexOf(input.toLowerCase()) >= 0
                            }
                            disabled={!selectedTerritoireId || chefferiesLoading}
                          >
                            {chefferiesData?.map((item) => (
                              <Select.Option key={item.id} value={item.id}>
                                {item.chefferie_secteur} ({item.type})
                              </Select.Option>
                            ))}
                            {chefferiesLoading && <Select.Option disabled>Chargement...</Select.Option>}
                          </Select>
                        </Form.Item>
                      </Col>

                      <Col span={6}>
                        <Form.Item
                          name="idgroupement"
                          label="Groupement"

                        >
                          <Select
                            placeholder="Sélectionnez un groupement"
                            onChange={handleGroupementChange}
                            showSearch
                            filterOption={(input: string, option: any) =>
                              option.children
                                .toLowerCase()
                                .indexOf(input.toLowerCase()) >= 0
                            }
                            disabled={!selectedChefferieId || groupementsLoading}
                          >
                            {groupementsData?.map((item) => (
                              <Select.Option key={item.id} value={item.id}>
                                {item.groupement}
                              </Select.Option>
                            ))}
                            {groupementsLoading && <Select.Option disabled>Chargement...</Select.Option>}
                          </Select>
                        </Form.Item>
                      </Col>

                      <Col span={6}>
                        <Form.Item
                          name="idvillage"
                          label="Village / Ville / Quartier"

                        >
                          <Select
                            placeholder="Sélectionnez un village"
                            showSearch
                            filterOption={(input: string, option: any) =>
                              option.children
                                .toLowerCase()
                                .indexOf(input.toLowerCase()) >= 0
                            }
                            onChange={handleVillage}
                            disabled={(!selectedGroupementId && !selectedTerritoireId && !selectedProvinceId) || villagesLoading}
                          >
                            {villagesData?.map((item) => (
                              <Select.Option key={item.id} value={item.id}>
                                {item.village} ({item.type_localite})
                              </Select.Option>
                            ))}
                            {villagesLoading && <Select.Option disabled>Chargement...</Select.Option>}
                          </Select>
                        </Form.Item>
                      </Col>
                    </Row>

                    <Row gutter={16}


                    >

                      {/* <Col span={12}>
                        <Form.Item
                          name="password"
                          label="Mot de passe par defaut"
                          rules={[
                            {
                              required: true,
                              message: "Entrez le mot de passe par defaut",
                            },
                          ]}
                        >
                          <Input
                            style={{ width: "100%" }}
                            placeholder="Mot de passe par defaut"
                            name="password"
                            onChange={handleChange}
                          />
                        </Form.Item>
                      </Col> */}
                    </Row>

                    <Row gutter={16}>
                      <Col span={24}>
                        <Form.Item
                          name="adresse"
                          label="Adresse"
                          rules={[
                            {
                              required: false,
                              message: "Entrez l'adresse",
                            },
                          ]}
                        >
                          <Input
                            style={{ width: "100%" }}
                            placeholder="Entrez l'adresse"
                            name="adresse"
                            onChange={handleChange}
                          />
                        </Form.Item>
                      </Col>

                      {/* <Col span={24}>
                        <Collapse defaultActiveKey={["1"]} accordion>
                          <Panel header="Modifier ou supprimer le role a l'utilisateur" key="1">
                            <Row gutter={16}>
                              <Col span={24}>
                                <Form.Item
                                  name="idroles"
                                  label="Roles"
                                  rules={[
                                    {
                                      required: true,
                                      message: "Entez le role",
                                    },
                                  ]}
                                >

                                  <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                      {dataRole?.data?.rows.map((option) => (
                                        <div key={option.id} className="mb-2 mr-2">
                                          <label className="flex items-center">
                                            <input
                                              name="idroles"
                                              type="checkbox"
                                              className="form-checkbox h-5 w-5 text-blue-500"
                                              checked={selectedRoles.includes(option.id)}
                                              onChange={(event) => handleCheckboxChange(event, option.id)}
                                            />
                                            <span className="ml-2">{option.role}</span>
                                          </label>
                                        </div>
                                      ))}
                                    </div>
                                  </dd>
                                </Form.Item>
                              </Col>
                            </Row>
                            <p className="flex">
                                <div className="mr-5"><Button onClick={() => handleSubmitAddRole(id)}>Attibuer Role</Button></div>
                                <div><Button  onClick={() => handleSubmitDeleteRole(id)}>Supprimer Role</Button></div>
                            </p>
                          </Panel>
                          <Panel header="Titre de l'élément 2" key="2">
                            <p>Contenu de l'élément 2</p>
                          </Panel>
                          <Panel header="Titre de l'élément 3" key="3">
                            <p>Contenu de l'élément 3</p>
                          </Panel>
                        </Collapse>
                      </Col> */}

                      <Col span={24}>
                        <Collapse defaultActiveKey={["1"]} accordion>
                          <Panel header="Modifier ou supprimer le rôle de l'utilisateur" key="1">
                            <Row gutter={16}>
                              <Col span={24}>
                                <Form.Item
                                  name="idroles"
                                  label="Rôles"
                                  rules={[
                                    {
                                      required: false,
                                      message: "Veuillez sélectionner au moins un rôle.",
                                    },
                                  ]}
                                >
                                  <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                      {dataRole?.data?.rows.map((option) => (
                                        <div key={option.id} className="mb-2 mr-2">
                                          <label className="flex items-center">
                                            <input
                                              name="idroles"
                                              type="checkbox"
                                              className="form-checkbox h-5 w-5 text-blue-500"
                                              checked={selectedRoles.includes(option.id)}
                                              onChange={(event) =>
                                                handleCheckboxChange(event, option.id)
                                              }
                                            />
                                            <span className="ml-2">{option.role}</span>
                                          </label>
                                        </div>
                                      ))}
                                    </div>
                                  </dd>
                                </Form.Item>
                              </Col>
                            </Row>

                            <Row gutter={16}>
                              <Col span={12}>
                                <Button
                                  variant={"default"}
                                  onClick={() => handleSubmitAddRole(id)}
                                  disabled={selectedRoles.length === 0}
                                >
                                  Update rôle
                                </Button>
                              </Col>
                              <Col span={12}>
                                <Button
                                  variant={"destructive"}
                                  onClick={() => handleSubmitDeleteRole(id)}
                                  disabled={selectedRoles.length === 0}
                                >
                                  Supprimer rôle
                                </Button>
                              </Col>
                            </Row>
                          </Panel>

                          {/* <Panel header="Titre de l'élément 2" key="2">
                            <p>Contenu de l'élément 2</p>
                          </Panel>
                          <Panel header="Titre de l'élément 3" key="3">
                            <p>Contenu de l'élément 3</p>
                          </Panel> */}
                        </Collapse>
                      </Col>
                    </Row>
                  </Form>
                </>
              }
            />
          </>
        }
        content={
          <div>
            {
              dataIdentificationLoad ? (
                <SpinLoader />
              ) : (
                <Table
                  dataSource={filteredData}
                  loading={dataIdentificationLoad}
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
                      title: "Nom complet",
                      dataIndex: "name",
                      key: "name",
                      render: (_, item, _index) => (
                        <>
                          <List.Item.Meta
                            className=" flex items-center gap-4"
                            avatar={<Avatar src={`${baseURL}/${item?.avatar}`} />}
                            title={
                              <strong>
                                {`${item?.nom} ${item?.postnom} ${item?.prenom}`}
                              </strong>
                            }
                            description={item?.email}
                          />
                        </>
                      ),
                    },
                    {
                      title: "Tel",
                      dataIndex: "tel",
                      key: "tel",
                      render: (_, item, _index) => <a>{item?.phone}</a>,
                    },
                    {
                      title: "Date de création",
                      dataIndex: "date",
                      key: "date",

                      render: (_, item, _index) => (
                        <a>{frenchFormattedDate(item?.createdAt)}</a>
                      ),
                    },
                    {
                      title: "Modifier",
                      key: "update",
                      dataIndex: "update",
                      align: "center",
                      render: (_, item, _index) => (
                        <>
                          <Tag onClick={() => showDrawerUpdate(item)} color="green" className="cursor-pointer p-2">
                            <EditIcon size={16} />
                          </Tag>
                        </>
                      ),
                    },
                    {
                      title: "Supprimer",
                      key: "delete",
                      align: "center",
                      render: (_, item, _index) => (
                        <>
                          <Popconfirm
                            placement="bottom"
                            title="Suppression utilisateur"
                            description="Voulez-vous vraiment supprimer cet utilisateur"
                            okText="Supprimer"
                            cancelText="NON"
                            onConfirm={() => handleDelete(item?.id)}
                          >
                            <Tag color="volcano" className=" p-2">
                              <Trash2 size={16} />
                            </Tag>
                          </Popconfirm>
                        </>
                      ),
                    },
                    {
                      title: "Détail",
                      key: "datail",
                      align: "center",
                      render: (_, item, _index) => (
                        <>
                          <Sheet>
                            <SheetTrigger>
                              <Tag color="green" className=" p-2">
                                <ListCollapse size={16} />
                              </Tag>
                            </SheetTrigger>
                            <SheetContent className="w-[900px] md:w-full md:max-w-2xl lg:max-w-3xl">
                              <SheetHeader className=" w-full">
                                <SheetTitle>Détail utilisateur</SheetTitle>
                                <SheetDescription asChild>
                                  <div className=" w-full py-6 px-2 flex flex-col gap-8">
                                    <div className=" w-full flex justify-center">
                                      <Avatar
                                        src={`${baseURL}/${item?.avatar}`}
                                        className=" w-20 h-20"
                                      />
                                    </div>
                                    <div>
                                      <div className="h-[60vh] overflow-auto">
                                        <div className="border-t border-gray-200  py-5 sm:p-0">
                                          <dl className="sm:divide-y sm:divide-gray-200">
                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                              <dt className="text-sm font-medium text-gray-500">
                                                Nom
                                              </dt>
                                              <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                <strong>
                                                  {`${item?.nom} ${item?.postnom} ${item?.prenom}`}
                                                </strong>
                                              </dd>
                                            </div>
                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                              <dt className="text-sm font-medium text-gray-500">
                                                Email
                                              </dt>
                                              <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                {item?.email}
                                              </dd>
                                            </div>
                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                              <dt className="text-sm font-medium text-gray-500">
                                                Tel
                                              </dt>
                                              <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                {item?.phone}
                                              </dd>
                                            </div>
                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                              <dt className="text-sm font-medium text-gray-500">
                                                Date de Naissance
                                              </dt>
                                              <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                {frenchFormattedDate(
                                                  item?.date_naiss
                                                )}
                                              </dd>
                                            </div>
                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                              <dt className="text-sm font-medium text-gray-500">
                                                Genre
                                              </dt>
                                              <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                {item?.sexe}
                                              </dd>
                                            </div>
                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                              <dt className="text-sm font-medium text-gray-500">
                                                Province
                                              </dt>
                                              <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                {item?.__tbl_ecom_province?.province}
                                              </dd>
                                            </div>
                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                              <dt className="text-sm font-medium text-gray-500">
                                                Territoire
                                              </dt>
                                              <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                {
                                                  item?.__tbl_ecom_territoire
                                                    ?.territoire
                                                }
                                              </dd>
                                            </div>

                                            <div className="py-3 sm:py-5 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                              <dt className="text-sm font-medium text-gray-500">
                                                Village
                                              </dt>
                                              <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                {item?.__tbl_ecom_village?.Village}
                                              </dd>
                                            </div>
                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                              <dt className="text-sm font-medium text-gray-500">
                                                Roles
                                              </dt>

                                              <dd className="mt-1 text-sm text-red-400 sm:mt-0 sm:col-span-2">
                                                <div className=" flex gap-2  ">
                                                  {item?.__tbl_ecom_roles?.map(
                                                    (role: any, i: number) => (
                                                      <>
                                                        <h5 key={i}>{role.role}</h5>
                                                      </>
                                                    )
                                                  )}
                                                </div>
                                              </dd>
                                            </div>
                                            <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                              <dt className="text-sm font-medium text-gray-500">
                                                Date Enregistrement
                                              </dt>
                                              <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                {frenchFormattedDate(item?.createdAt)}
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
              )
            }
          </div>

        }
      />
    </div>
  );
};

export default Home;