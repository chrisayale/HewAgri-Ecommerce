"use client";
import { Button } from "@/components/ui/button";
import useAuth from "@/controller/hooks/useAuth";
import {
  _addCooperative,
  _cooperative,
} from "@/controller/tanstack/cooperative/getCooperative.service";
import LayoutCompWithTable from "@/view/model/LayoutCompWithTable";
import React, { useState } from "react";
import { useQuery } from "react-query";
import { useRouter } from "next/navigation";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Avatar, List, Popconfirm, Table, Tag, Image, Modal } from "antd";
import { baseURL } from "@/controller/api/config/baseUrl";
import { EditIcon, ListCollapse, Trash2 } from "lucide-react";
import { _province } from "@/controller/tanstack/province/getProvince.service";
import { _territoire } from "@/controller/tanstack/territoire/getTerritoire.service";
import { _village } from "@/controller/tanstack/village/getVillage.service";
import { _identification } from "@/controller/tanstack/identification/getIdentification.service";
import { _categorieCooperative } from "@/controller/tanstack/categorieCooperative/getCategCooperative.service";
import { CooperativeCredentials } from "@/types";
import Loader from "@/components/global/loader/Loader";
import { Col, Divider, Drawer, Form, Input, Row, Select, Space, AutoComplete } from "antd";
import useDeleteCoop from "@/controller/tanstack/cooperative/useDeleteCoop";
import useValiderCooperative from "@/controller/tanstack/cooperative/useValiderCooperative";
import useRejeterCooperative from "@/controller/tanstack/cooperative/useRejeterCooperative";
import useDesactiverCooperative from "@/controller/tanstack/cooperative/useDesactiverCooperative";
import usePosAccessCooperative from "@/controller/tanstack/cooperative/usePosAccessCooperative";
import "react-phone-input-2/lib/style.css";
import axios from "axios";
import { toast, useToast } from "@/components/ui/use-toast";
import { cooperative } from "@/controller/api/constant/apiLink";
import FileModal from "@/components/ui/filemodal";
import { useForm } from 'antd/lib/form/Form';
import { generateCooperativePdf } from "@/components/docs/cooperativepdf";
import { FiPrinter } from "react-icons/fi";
import SpinLoader from "@/components/global/lazy/SpinLoader";
import { frenchFormattedDate } from "@/lib/dates";
import useAgriculteur from "@/controller/tanstack/agriculteurs/useAgriculteur";
import { generateAgriculteurMemberPdfparCooperative } from "@/components/docs/agriculteurpdf";

const { Option } = Select;


interface UserData {
  id: number,
  nom: string,
  postnom: string,
  prenom: string,
  phone: string,
  email: string,
  __tbl_ecom_hasmembers: {
    id: number,
    is_payed: number,
    carte: string,
    date_expiration: string,
    date_expiration_unix: string,
    TblEcomUserId: number,
    TblEcomCooperativeId: number,
    createdAt: string,
    updatedAt: string
  }
}
const Home = () => {
  const { token, isSuperAdmin } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [isModalOpen1, setIsModalOpen1] = useState(false);
  const [file, setFile] = useState('');
  const [saveFile, setSaveFile] = useState('')
  const [isUploadingLogo, setIsUploadingLogo] = useState(false)
  const [saveFichier, setSaveFichier] = useState<File | null>(null);
  const [image_default_name, setImageDefaultName] = useState('')
  const [image_default, setImageDefault] = useState('')
  const [isformel, setIsformel] = useState(0)
  const [isLoading, setIsLoadingAddCoop] = useState(false)
  const [nom, setNom] = useState('')
  const [sigle, setSigle] = useState('')
  const [description, setDescription] = useState('')
  const [idCategory, _setIdCategory] = useState('');
  const [idResponsable, setIdResponsable] = useState('');
  const [idAdjoint, setIdAdjoint] = useState('');
  const [idProvince, _setIdProvince] = useState('');
  const [idTerritoire, _setIdTerritoire] = useState('');
  const [adresse, setAdresse] = useState('')
  const [email, setEmail] = useState('')
  const [_numerEnreg, setNumerEnreg] = useState('')
  const [id, setId] = useState(Number)
  // Champs ajoutés au cycle coopérative (voir model.cooperatives.ts) -
  // éditables ici, le statut lui seul change uniquement via
  // Valider/Rejeter/Activer/Désactiver (jamais via ce formulaire).
  const [dateCreationModif, setDateCreationModif] = useState('')
  const [nombreMembresDeclaresModif, setNombreMembresDeclaresModif] = useState('')
  const [pinModif, setPinModif] = useState('')
  // Frais d'adhésion configurables + taux de commission coopérative (voir
  // model.cooperatives.ts) - réservés super_admin (update() superAdminOnly).
  const [fraisAdhesionMontantModif, setFraisAdhesionMontantModif] = useState('')
  const [fraisAdhesionPeriodiciteModif, setFraisAdhesionPeriodiciteModif] = useState('annuelle')
  const [fraisAdhesionPeriodeActuelleModif, setFraisAdhesionPeriodeActuelleModif] = useState('')
  const [fraisAdhesionPeriodeDebutModif, setFraisAdhesionPeriodeDebutModif] = useState('')
  const [fraisAdhesionPeriodeFinModif, setFraisAdhesionPeriodeFinModif] = useState('')
  const [tauxCommissionVenteModif, setTauxCommissionVenteModif] = useState('')
  // Forme juridique (droit congolais/OHADA, requise si isformel - champ
  // partagé Ajouter/Modifier, même pattern que `isformel` ci-dessus) et
  // compte business - voir helper.formalisation.ts (indice de formalisation).
  const [formeJuridique, setFormeJuridique] = useState('')
  const [compteMobileMoneyBusiness, setCompteMobileMoneyBusiness] = useState(false)

  const { data: dataCooperative, isLoading: dataCooperativeLoad, refetch } = useQuery(
    "auth-profil",
    () => _cooperative(token!),
    {
      enabled: Boolean(token),
      retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
    }
  );

  const { data: dataProvince } = useQuery(
    "auth-province",
    () => _province(token!),
    {
      enabled: Boolean(token),
      retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
    }
  );
  const { data: dataTerritoire } = useQuery(
    "auth-territoire",
    () => _territoire(token!, idProvince),
    {
      enabled: Boolean(token),
      retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
    }
  );
  const { data: dataVillage, } = useQuery(
    "auth-village",
    () => _village(token!, idTerritoire),
    {
      enabled: Boolean(token),
      retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
    }
  );

  const { data: dataIdentification } =
    useQuery("auth-procoop", () => _identification(token!),
      {
        enabled: Boolean(token),
        retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
      }
    );

  const { data: dataCategCooperative } = useQuery("auth-categpr", () =>
    _categorieCooperative(token!),
    {
      enabled: Boolean(token),
      retry: (failureCount, error: any) => error?.response?.status !== 401 && failureCount < 2,
    }
  );

  const {
    mutateAsync: _deleteCooperative
  } = useDeleteCoop();

  const [credentials, setCredentials] = useState<CooperativeCredentials>({
    sigle: "",
    cooperative: "",
    description: "",
    phone: "",
    email: "",
    isformel: 0,
    id_category: "",
    id_responsable: "",
    id_adjoint: "",
    id_province: 0,
    id_territoire: 0,
    id_village: 0,
    file: null,
    adresse: "",
    logo: "",
    date_creation: "",
    nombre_membres_declares: "",
    pin: "",
    editMode: false
  });

  // Moyens de paiement déclarés à la création (voir controller.cooperatives.ts
  // validerMoyensPaiement) - Mobile Money 1 à 4 entrées obligatoires,
  // comptes bancaires 0 à 4 entrées facultatives.
  const OPERATEURS_MOBILE_MONEY = ["Airtel Money", "M-Pesa", "Orange Money", "Afrimoney"];
  const BANQUES_CONNUES = ["Equity BCDC", "Rawbank", "Trust Merchant Bank (TMB)", "FIBANK", "Ecobank"];
  type MobileMoneyEntry = { operateur: string; numero: string; nom_compte: string };
  type CompteBancaireEntry = { nom_compte: string; numero_compte: string; banque: string };
  const [mobileMoney, setMobileMoney] = useState<MobileMoneyEntry[]>([{ operateur: "", numero: "", nom_compte: "" }]);
  const [comptesBancaires, setComptesBancaires] = useState<CompteBancaireEntry[]>([]);

  const updateMobileMoney = (i: number, field: keyof MobileMoneyEntry, value: string) =>
    setMobileMoney((prev) => prev.map((m, idx) => (idx === i ? { ...m, [field]: value } : m)));
  const addMobileMoney = () => setMobileMoney((prev) => (prev.length < 4 ? [...prev, { operateur: "", numero: "", nom_compte: "" }] : prev));
  const removeMobileMoney = (i: number) => setMobileMoney((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== i) : prev));

  const updateCompteBancaire = (i: number, field: keyof CompteBancaireEntry, value: string) =>
    setComptesBancaires((prev) => prev.map((c, idx) => (idx === i ? { ...c, [field]: value } : c)));
  const addCompteBancaire = () => setComptesBancaires((prev) => (prev.length < 4 ? [...prev, { nom_compte: "", numero_compte: "", banque: "" }] : prev));
  const removeCompteBancaire = (i: number) => setComptesBancaires((prev) => prev.filter((_, idx) => idx !== i));

  // Comité de gestion, cultures cultivées, parcelles communautaires (voir
  // controller.cooperatives.ts validerComiteGestion/validerCulturesCultivees/
  // validerParcellesCommunautaires).
  const ROLES_COMITE = ["Président/Coordonnateur", "Vice-président/Vice-coordonnateur", "Secrétaire général", "Comptable/Trésorerie", "Conseiller/Conseillère", "Opérateur POS/Informaticien", "Autre"];
  const CULTURES_CONNUES = ["Manioc", "Maïs", "Haricot", "Riz", "Café", "Cacao", "Banane", "Arachide", "Palmier à huile", "Légumes maraîchers"];
  type ComiteEntry = { nom: string; role: string; autre_role?: string };
  type ParcelleEntry = { code_parcelle: string; superficie_ha: string; adresse?: string; culture?: string };
  const [comiteGestion, setComiteGestion] = useState<ComiteEntry[]>([]);
  const [culturesCultivees, setCulturesCultivees] = useState<string[]>([]);
  const [cultureLibre, setCultureLibre] = useState("");
  const [aParcellesCommunautaires, setAParcellesCommunautaires] = useState(false);
  const [parcellesCommunautaires, setParcellesCommunautaires] = useState<ParcelleEntry[]>([]);

  const updateComite = (i: number, field: keyof ComiteEntry, value: string) =>
    setComiteGestion((prev) => prev.map((m, idx) => (idx === i ? { ...m, [field]: value } : m)));
  const addComite = () => setComiteGestion((prev) => [...prev, { nom: "", role: "" }]);
  const removeComite = (i: number) => setComiteGestion((prev) => prev.filter((_, idx) => idx !== i));

  const toggleCulture = (culture: string) =>
    setCulturesCultivees((prev) => (prev.includes(culture) ? prev.filter((c) => c !== culture) : [...prev, culture]));
  const addCultureLibre = () => {
    if (cultureLibre.trim() && !culturesCultivees.includes(cultureLibre.trim())) {
      setCulturesCultivees((prev) => [...prev, cultureLibre.trim()]);
    }
    setCultureLibre("");
  };

  const updateParcelle = (i: number, field: keyof ParcelleEntry, value: string) =>
    setParcellesCommunautaires((prev) => prev.map((p, idx) => (idx === i ? { ...p, [field]: value } : p)));
  const addParcelle = () => setParcellesCommunautaires((prev) => [...prev, { code_parcelle: "", superficie_ha: "", adresse: "", culture: "" }]);
  const removeParcelle = (i: number) => setParcellesCommunautaires((prev) => prev.filter((_, idx) => idx !== i));

  const [phone, setPhone] = useState<string>("");

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      [name]: value,
    }));
  };

  const handleSubmit = async () => {
    const formData = new FormData();
    formData.append('sigle', credentials?.sigle || '');
    formData.append('cooperative', credentials?.cooperative || '');
    formData.append('description', credentials?.description || '');
    formData.append('phone', credentials?.phone || '');
    formData.append('email', credentials?.email || '');
    formData.append('isformel', credentials?.isformel?.toString() || '');
    formData.append('forme_juridique', formeJuridique || '');
    formData.append('compte_mobile_money_business', compteMobileMoneyBusiness ? 'true' : 'false');
    formData.append('id_category', credentials?.id_category || '');
    formData.append('id_responsable', credentials?.id_responsable || '');
    formData.append('id_adjoint', credentials?.id_adjoint || '');
    formData.append('id_province', credentials?.id_province?.toString() || '');
    formData.append('id_territoire', credentials?.id_territoire?.toString() || '');
    formData.append('id_village', credentials?.id_village?.toString() || '');
    if (saveFichier) {
      formData.append('file', saveFichier);
    }
    // formData.append('file', saveFichier);
    formData.append('logo', saveFile)
    formData.append('adresse', credentials?.adresse || '');
    if (credentials?.date_creation) formData.append('date_creation', credentials.date_creation);
    if (credentials?.nombre_membres_declares) formData.append('nombre_membres_declares', credentials.nombre_membres_declares);
    if (credentials?.pin) {
      if (!/^\d{4}$/.test(credentials.pin)) {
        toast({ variant: "destructive", description: "Le code PIN doit comporter exactement 4 chiffres !" });
        return;
      }
      formData.append('pin', credentials.pin);
    }

    // Moyens de paiement - même règle que le backend (validerMoyensPaiement) :
    // 1 à 4 Mobile Money obligatoires, 0 à 4 comptes bancaires facultatifs.
    if (mobileMoney.length < 1 || mobileMoney.length > 4 || mobileMoney.some(m => !m.operateur || !m.numero || !m.nom_compte)) {
      toast({ variant: "destructive", description: "Au moins 1 moyen Mobile Money complet (opérateur, numéro, nom du compte) est requis." });
      return;
    }
    if (comptesBancaires.length > 4 || comptesBancaires.some(c => !c.nom_compte || !c.numero_compte || !c.banque)) {
      toast({ variant: "destructive", description: "Chaque compte bancaire doit être complet (nom, numéro, banque), maximum 4." });
      return;
    }
    formData.append('mobile_money', JSON.stringify(mobileMoney));
    formData.append('comptes_bancaires', JSON.stringify(comptesBancaires));

    // Comité de gestion / cultures cultivées / parcelles communautaires -
    // mêmes règles que validerComiteGestion/validerCulturesCultivees/
    // validerParcellesCommunautaires côté backend.
    if (comiteGestion.some(m => !m.nom || !m.role || (m.role === "Autre" && !m.autre_role))) {
      toast({ variant: "destructive", description: "Chaque membre du comité doit avoir un nom et un rôle (préciser si 'Autre')." });
      return;
    }
    if (aParcellesCommunautaires && (parcellesCommunautaires.length < 1 || parcellesCommunautaires.some(p => !p.code_parcelle || !p.superficie_ha || isNaN(parseFloat(p.superficie_ha))))) {
      toast({ variant: "destructive", description: "Renseignez au moins une parcelle communautaire complète (code/nom, superficie en ha)." });
      return;
    }
    formData.append('comite_gestion', JSON.stringify(comiteGestion));
    formData.append('cultures_cultivees', JSON.stringify(culturesCultivees));
    formData.append('a_parcelles_communautaires', aParcellesCommunautaires ? 'true' : 'false');
    formData.append('parcelles_communautaires', JSON.stringify(aParcellesCommunautaires ? parcellesCommunautaires : []));

    setIsLoadingAddCoop(true)

    if (credentials?.cooperative === '') {
      toast({
        description: `Assurer vous d'avoir completez tout les champs requis !`,
      });
    } else {
      try {
        const response = await axios.post(
          baseURL + `${cooperative?.addCooperative}`,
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
            sigle: "",
            cooperative: "",
            description: "",
            phone: "",
            isformel: 0,
            id_category: "",
            id_responsable: "",
            id_adjoint: "",
            id_province: 0,
            id_territoire: 0,
            file: null,
            adresse: "",
            logo: "",
          });
          setMobileMoney([{ operateur: "", numero: "", nom_compte: "" }]);
          setComptesBancaires([]);
          setComiteGestion([]);
          setCulturesCultivees([]);
          setAParcellesCommunautaires(false);
          setParcellesCommunautaires([]);

          refetch();
          setOpen(false);
        } else {
          setIsLoadingAddCoop(false)
          toast({
            description: `${json.message}`,
          });
        }
      } catch (error: any) {
        setIsLoadingAddCoop(false);
        let errorMessage = "Erreur lors de l'ajout de la coopérative";

        if (axios.isAxiosError(error)) {
          if (error.response && error.response.data) {
            const responseData = error.response.data as {
              message?: string;
              data?: { msg?: string }[];
            };
            if (responseData.message) {
              errorMessage = responseData.message;
            } else if (responseData.data && responseData.data.length > 0) {
              const errorMessages = responseData.data.map((error) => error.msg).join(", ");
              errorMessage = errorMessages;
            }
          } else if (error.message) {
            errorMessage = error.message;
          }
        } else if (typeof error === 'object' && error !== null && 'message' in error) {
          errorMessage = error.message;
        }
        toast({
          variant: "destructive",
          description: errorMessage
        })
      }
    }

  };

  const handleUpdateCooperative = async () => {
    // JSON, pas multipart : controller.cooperatives.ts update() ne lit que
    // req.body (jamais req.files) et cette route n'a pas de middleware
    // multer - envoyer du FormData/multipart ici laissait req.body vide
    // côté backend, donc la modification ne faisait jamais rien (bug
    // silencieux : réponse 200 "succès" sans aucun champ réellement changé).
    const payload: Record<string, any> = {
      sigle,
      cooperative: nom,
      description,
      phone,
      email: credentials?.email || '',
      isformel,
      id_category: idCategory,
      id_responsable: idResponsable,
      id_adjoint: idAdjoint,
      id_province: credentials?.id_province,
      id_territoire: credentials?.id_territoire,
      id_village: credentials?.id_village,
      adresse,
      date_creation: dateCreationModif || undefined,
      nombre_membres_declares: nombreMembresDeclaresModif || undefined,
      frais_adhesion_montant: fraisAdhesionMontantModif !== '' ? fraisAdhesionMontantModif : undefined,
      frais_adhesion_periodicite: fraisAdhesionPeriodiciteModif || undefined,
      frais_adhesion_periode_actuelle: fraisAdhesionPeriodeActuelleModif || undefined,
      frais_adhesion_periode_debut: fraisAdhesionPeriodeDebutModif || undefined,
      frais_adhesion_periode_fin: fraisAdhesionPeriodeFinModif || undefined,
      taux_commission_vente: tauxCommissionVenteModif !== '' ? tauxCommissionVenteModif : undefined,
      forme_juridique: formeJuridique || undefined,
      compte_mobile_money_business: compteMobileMoneyBusiness,
    };

    if (pinModif) {
      if (!/^\d{4}$/.test(pinModif)) {
        toast({ variant: "destructive", description: "Le code PIN doit comporter exactement 4 chiffres !" });
        return;
      }
      payload.pin = pinModif;
    }

    setIsLoadingAddCoop(true)

    if (nom === '') {
      toast({
        description: `Assurer vous d'avoir completez tout les champs requis !`,
      });
    } else {
      try {
        const response = await axios.put(
          baseURL + `${cooperative?.updateCooperative(id)}`,
          payload,
          {
            headers: {
              "Content-Type": "application/json",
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
            sigle: "",
            cooperative: "",
            description: "",
            phone: "",
            isformel: 0,
            id_category: "",
            id_responsable: "",
            id_adjoint: "",
            id_province: 0,
            id_territoire: 0,
            file: null,
            adresse: "",
            logo: "",
          });
          setPinModif('');
          setOpenModif(false);
          refetch();
        } else {
          setIsLoadingAddCoop(false)
          toast({
            description: `${json.message}`,
          });
        }
      } catch (error: any) {
        setIsLoadingAddCoop(false)
        let errorMessage = "Erreur lors de la modification de la coopérative";

        if (axios.isAxiosError(error)) {
          if (error.response && error.response.data) {
            const responseData = error.response.data as {
              message?: string;
              data?: { msg?: string }[];
            };
            if (responseData.message) {
              errorMessage = responseData.message;
            } else if (responseData.data && responseData.data.length > 0) {
              const errorMessages = responseData.data.map((error) => error.msg).join(", ");
              errorMessage = errorMessages;
            }
          } else if (error.message) {
            errorMessage = error.message;
          }
        } else if (typeof error === 'object' && error !== null && 'message' in error) {
          errorMessage = error.message;
        }
        toast({
          variant: "destructive",
          description: errorMessage
        })
      }
    }

  };

  const rows = dataIdentification?.data?.rows;
  //add drawer

  const [openAgri, setOpenAgri] = useState(false);
  const [openModif, setOpenModif] = useState(false);
  const showDrawerAgri = () => {
    setOpenAgri(true);
  };



  const [selectedProvinceId, setSelectedProvinceId] = useState<
    number | undefined
  >();

  const handleProvinceChange = (value: number) => {
    setSelectedProvinceId(value);
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      id_province: value,
    }));
  };
  const [selectedTerritoirId, setSelectedTerritoirId] = useState<
    number | undefined
  >();

  const handleTerritoirChange = (value: number) => {
    setSelectedTerritoirId(value);
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      id_territoire: value,
    }));
  };

  const [selectVillageId, setSelectVillageId] = useState<number | undefined>()
  const handleVillage = (value: number) => {
    setSelectVillageId(value)
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      idvillage: value,
    }));
  };

  // Ces 3 handlers sont partagés entre le drawer "Ajouter" (qui lit
  // credentials.*) et le drawer "Modifier" (qui lit idResponsable/idAdjoint/
  // idCategory) - ils ne mettaient à jour que `credentials`, donc changer
  // le Responsable/Adjoint/Catégorie dans "Modifier" n'avait jamais aucun
  // effet (handleUpdateCooperative lisait toujours la valeur de préremplissage).
  const handleRespoChange = (value: string) => {
    setIdResponsable(value);
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      id_responsable: value,
    }));
  };
  const handleAdjointChange = (value: string) => {
    setIdAdjoint(value);
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      id_adjoint: value,
    }));
  };

  const handleFormalChange = (value: number) => {
    setIsformel(value)
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      isformel: value,
    }));
  };

  const handleCategorieChange = (value: any) => {
    _setIdCategory(value);
    setCredentials((prevCredentials) => ({
      ...prevCredentials,
      id_category: value,
    }));
  };

  const options = [
    { value: 1, label: "Formel" },
    { value: 0, label: "Non Formel" },
  ];
  // delete
  const handleDelete = async (id: number) => {
    await _deleteCooperative({ useid: id, token: token! });
  };

  // Cycle demande -> validation (voir controller.cooperatives.ts) - réservé
  // au super_admin côté backend (superAdminOnly), isSuperAdmin ici ne cache
  // que l'UI.
  const { mutateAsync: _validerCoop } = useValiderCooperative();
  const { mutateAsync: _rejeterCoop } = useRejeterCooperative();
  const { mutateAsync: _desactiverCoop } = useDesactiverCooperative();
  const [rejectTarget, setRejectTarget] = useState<number | null>(null);
  const [motifRejet, setMotifRejet] = useState("");

  const handleValider = async (id: number) => {
    await _validerCoop({ useid: id, token: token! });
  };

  const handleRejeter = async () => {
    if (!rejectTarget) return;
    await _rejeterCoop({ useid: rejectTarget, motif_rejet: motifRejet, token: token! });
    setRejectTarget(null);
    setMotifRejet("");
  };

  const handleDesactiver = async (id: number) => {
    await _desactiverCoop({ useid: id, token: token! });
  };

  // Accès direct POS mobile (super_admin, coopérative active, sans mot de
  // passe/PIN) - voir controller.cooperatives.ts posAccess(). Ouvre le build
  // web du POS mobile dans un nouvel onglet, déjà authentifié sur cette
  // coopérative.
  const { mutateAsync: _posAccessCoop } = usePosAccessCooperative();
  const handlePosAccess = async (id: number) => {
    const result = await _posAccessCoop({ useid: id, token: token! });
    if (result?.url) window.open(result.url, '_blank');
  };

  const handleImageUpload = (event: any) => {
    const file = event.target.files[0];
    setImageDefault(URL.createObjectURL(file));
    setSaveFile(event.target.files[0]);
  };

  // Logo lors de la MODIFICATION (contrairement à l'ajout ci-dessus) :
  // uploadé immédiatement via l'endpoint dédié PUT .../logo (multipart) -
  // handleUpdateCooperative() envoie le reste du formulaire en JSON pur et
  // ne touche jamais req.files (voir son commentaire), donc le logo ne peut
  // pas être inclus dans cette même requête.
  const handleEditLogoUpload = async (event: any) => {
    const file = event.target.files[0];
    if (!file || !id) return;
    setImageDefault(URL.createObjectURL(file));
    setIsUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append('logo', file);
      const response = await axios.put(
        baseURL + `${cooperative?.updateCooperativeLogo(id)}`,
        formData,
        { headers: { 'x-ecommerce-kgreen-api': 'Bearer ' + token } }
      );
      if (response.data?.status === 200) {
        toast({ description: `Logo mis à jour avec succès` });
        refetch();
      } else {
        toast({ variant: "destructive", description: response.data?.message || "Erreur lors de la mise à jour du logo" });
      }
    } catch (error: any) {
      toast({ variant: "destructive", description: error?.response?.data?.message || "Erreur lors de la mise à jour du logo" });
    } finally {
      setIsUploadingLogo(false);
    }
  };
  // const handleFichierUpload = (event: any) => {
  //   setSaveFichier(event.target.files[0]);
  // };
  // const handleFichierUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
  //   const uploadedFile = event.target.files?.[0];
  //   if (uploadedFile) {
  //     if (uploadedFile.type === 'application/pdf') {
  //       setSaveFichier(uploadedFile.name);
  //     } else {
  //       toast({
  //         description: "Veuillez télécharger un fichier PDF.",
  //       });
  //       setSaveFichier(''); 
  //     }
  //   }
  // };

  const handleFichierUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = event.target.files?.[0];
    if (uploadedFile) {
      if (uploadedFile.type === 'application/pdf') {
        setSaveFichier(uploadedFile); // Stocke l'objet File
      } else {
        toast({
          description: "Veuillez télécharger un fichier PDF.",
        });
        setSaveFichier(null); // Réinitialise le fichier
      }
    }
  };

  const [searchedText, setSearchedText] = useState<string>("");
  // Filtre par statut - donne au super_admin un accès direct et explicite
  // aux demandes en attente (sinon noyées dans la liste complète).
  const [statutFilter, setStatutFilter] = useState<string>("toutes");
  const filteredData = dataCooperative?.data?.rows
    ?.filter((item: any): boolean => statutFilter === "toutes" || (item?.statut || "active") === statutFilter)
    ?.filter((item: any): boolean => {
      return Object.keys(item).some((key: string) =>
        item[key]?.toString().toLowerCase().includes(searchedText.toLowerCase())
      );
    }
  );
  const nbEnAttente = dataCooperative?.data?.rows?.filter((item: any) => item?.statut === "en_attente")?.length || 0;

  const [showDialogMembre, setShowDialogMembre] = useState(false)
  const [title, setTitle] = useState("")

  const handleOpenFile = (file: any, item: any) => {
    setIsModalOpen1(true);
    setFile(file)
    setTitle(item)
  }

  const [loarUser, setLoadUser] = useState<UserData[]>([])
  const [coop, setCoop] = useState("")
  const [cooperativeId, setCooperativeId] = useState("")
  const showDialog = (element: any) => {
    setShowDialogMembre(true)
    setLoadUser(element?.__tbl_ecom_users)
    setCoop(element?.cooperative)
    setCooperativeId(element?.id)

  }
  const handleOk = () => {
    setIsModalOpen1(false);
    setShowDialogMembre(false)
  };

  const handleCancel1 = () => {
    setIsModalOpen1(false);
    setShowDialogMembre(false)
  };
  const handleOk1 = () => {
    setShowDialogMembre(false)
  };

  const handleCancel2 = () => {
    setShowDialogMembre(false)
  };

  const [formCooperative] = useForm<CooperativeCredentials>()


  const showDrawerModif = (element: any) => {
    setNom(element?.cooperative);
    setSigle(element?.sigle);
    setIdResponsable(element?.id_responsable);
    setIdAdjoint(element?.id_adjoint);
    setDescription(element?.description);
    setEmail(element?.email);
    setPhone(element?.phone);
    setNumerEnreg(element?.num_enregistrement);
    setId(element?.id);
    setIsformel(element?.isformel);
    setFormeJuridique(element?.forme_juridique || '');
    setCompteMobileMoneyBusiness(!!element?.compte_mobile_money_business);
    if (element?.logo && typeof element.logo === 'string') {
      setImageDefaultName(baseURL + '/' + element?.logo);
    }
    setAdresse(element?.adresse);
    handleCategorieChange(element?.id_category);
    handleProvinceChange(element?.id_province);
    handleTerritoirChange(element?.id_territoire);
    handleVillage(element?.id_village);
    setDateCreationModif(element?.date_creation || '');
    setNombreMembresDeclaresModif(element?.nombre_membres_declares?.toString() || '');
    setPinModif('');
    setFraisAdhesionMontantModif(element?.frais_adhesion_montant?.toString() || '0');
    setFraisAdhesionPeriodiciteModif(element?.frais_adhesion_periodicite || 'annuelle');
    setFraisAdhesionPeriodeActuelleModif(element?.frais_adhesion_periode_actuelle || '');
    setFraisAdhesionPeriodeDebutModif(element?.frais_adhesion_periode_debut || '');
    setFraisAdhesionPeriodeFinModif(element?.frais_adhesion_periode_fin || '');
    setTauxCommissionVenteModif(element?.taux_commission_vente?.toString() || '0');

    formCooperative.setFieldsValue({
      cooperative: element?.cooperative,
      sigle: element?.sigle,
      id_responsable: element?.id_responsable,
      id_adjoint: element?.id_adjoint,
      email: element?.email,
      phone: element?.phone,
      description: element?.description,
      adresse: element?.adresse,
      isformel: element?.isformel,
      id_category: element?.id_category,
      id_province: element?.id_province,
      id_territoire: element?.id_territoire,
      logo: element?.logo,
      date_creation: element?.date_creation,
      nombre_membres_declares: element?.nombre_membres_declares,
    });

    setOpenModif(true);
  };


  // const { data: dataIdentification } =
  //   useQuery("data-identification", () => _identification(token!));

  // const { data: dataCooperative } = useQuery("auth-coop", () =>
  //   _cooperative(token!)
  // );

  // const [credentialsagri, setCredentialsAgri] = useState<AgriculteurCredentials>({
  //   ids_members: [],
  //   id_cooperative: ""
  // })


  const { mutateAsync: _addAgriculteur, isLoading: loadAddAgri, error } = useAgriculteur()

  const [open, setOpen] = useState(false);

  const showDrawer = () => {
    setOpen(true);
  };

  const [selectedMembre, setSelectedMembre] = useState<[]>([]);

  const handleSubmitMembre = async () => {
    try {
      await _addAgriculteur({
        credentials: {
          ids_members: selectedMembre,
          id_cooperative: cooperativeId,
        },
        token: token!,
      });
      refetch();
    } catch (error) {
      console.error("Erreur lors de l'ajout de l'agriculteur :", error);
    }
  };
  const handleMembreChange = (value: any) => {
    setSelectedMembre(value)
  };

  // const handleCoopChange = (value: string) => {
  //   setCredentials((prevCredentials) => ({
  //     ...prevCredentials,
  //     id_cooperative: value,
  //   }));
  // };

  const [searchedTextAgri, setSearchedTextAgri] = useState<string>("");

  const filteredDataAgri = loarUser?.filter(
    (item: any): boolean => {
      return Object.keys(item).some((key: string) =>
        item[key]?.toString().toLowerCase().includes(searchedTextAgri.toLowerCase())
      );
    }
  );


  const onClose = () => {
    setOpenAgri(false);
    setOpenModif(false);
    setOpen(false);
  };

  return (
    <div>
      <LayoutCompWithTable
        title="Liste de coopératives"
        btn={
          <>
            <>

              <div className="w-full md:w-auto md:mr-4 flex gap-4 items-center">
                <Input.Search
                  placeholder="Rechercher une cooperative"
                  className="placeholder:!text-xs"
                  onSearch={(v) => setSearchedText(v)}
                  onChange={(e) => setSearchedText(e.target.value)}
                />
                <Select
                  value={statutFilter}
                  onChange={(v) => setStatutFilter(v)}
                  style={{ width: 200 }}
                  options={[
                    { value: "toutes", label: "Toutes les coopératives" },
                    { value: "en_attente", label: `Demandes en attente${nbEnAttente ? ` (${nbEnAttente})` : ""}` },
                    { value: "active", label: "Actives" },
                    { value: "inactive", label: "Inactives" },
                    { value: "rejetee", label: "Rejetées" },
                  ]}
                />
                {/* Création directe réservée au super_admin - les autres
                    rôles passent par le cycle demande/validation (voir
                    controller.cooperatives.ts demande()/valider()). Le
                    backend applique le même contrôle (superAdminOnly), ceci
                    n'est qu'un confort d'affichage. */}
                {isSuperAdmin && <Button onClick={showDrawer}>Ajouter Une coopérative</Button>}
                <Button onClick={() => generateCooperativePdf('Liste des cooperatives', filteredData)}><FiPrinter />Imprimer</Button>
              </div>
              <Drawer
                title="Ajouter Une coopérative"
                width={720}
                onClose={onClose}
                open={open}
                maskClosable={false}
                styles={{
                  body: {
                    paddingBottom: 80,
                  },
                }}
                extra={
                  <Space>
                    {/* <Button onClick={onClose}>Cancel</Button> */}
                    <Button onClick={handleSubmit}>
                      {isLoading ? <Loader /> : "Enregistrer"}
                    </Button>
                  </Space>
                }
              >
                <Form layout="vertical" hideRequiredMark>
                  <Row gutter={16}>
                    <Col span={12}>
                      <label><span className="text-red-600">*</span>Coopérative</label>
                      <Form.Item
                        name="cooperative"
                        // label="Coopérative"
                        rules={[
                          {
                            required: true,
                            message: "Enter le nom de la coopérative",
                          },
                        ]}
                      >
                        <Input
                          placeholder="Enter le nom de la coopérative"
                          name="cooperative"
                          onChange={handleChange}
                        />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item
                        name="sigle"
                        label="En sigle"
                        rules={[{ required: true, message: "En sigle" }]}
                      >
                        <Input
                          style={{ width: "100%" }}
                          placeholder="Entrer le sigle de la coopérative"
                          name="sigle"
                          onChange={handleChange}
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={16}>

                    <Col span={12}>
                      <label><span className="text-red-600">*</span>Responsable</label>
                      <Form.Item
                        name="id_responsable"
                        // label="Responsable"
                        rules={[
                          {
                            required: true,
                            message: "Entrez le responsable",
                          },
                        ]}
                      >
                        <Select
                          placeholder="Entrez le responsable"
                          onChange={handleRespoChange}
                        >
                          {dataIdentification?.data?.rows.map((item, i) =>
                            item.__tbl_ecom_roles?.map((el) => {
                              if (el.role === "Responsable") {
                                return (
                                  <Option
                                    key={i}
                                    value={item.id}
                                  >{`${item.nom} ${item.postnom}`}</Option>
                                );
                              }
                            })
                          )}
                        </Select>
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <label><span className="text-red-600">*</span>Responsable Adjoint</label>
                      <Form.Item
                        name="id_adjoint"
                        // label="Responsable Adjoint"
                        rules={[
                          {
                            required: true,
                            message: "Entrez le responsable adjoint",
                          },
                        ]}
                      >
                        <Select
                          placeholder="Entrez le responsable adjoint"
                          onChange={handleAdjointChange}
                        >
                          {dataIdentification?.data?.rows.map((item, i) =>
                            item.__tbl_ecom_roles?.map((el) => {
                              if (el.role === "Responsable Adjoint") {
                                return (
                                  <Option
                                    key={i}
                                    value={item.id}
                                  >{`${item.nom} ${item.postnom}`}</Option>
                                );
                              }
                            })
                          )}
                        </Select>
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={16}>
                    <Col span={12}>
                      <Form.Item
                        name="email"
                        label="Email"
                        rules={[
                          {
                            required: true,
                            message: "Entrez l'adresse email",
                          },
                        ]}
                      >
                        <Input
                          style={{ width: "100%" }}
                          placeholder="Entrez l'adresse email"
                          name="email"
                          onChange={handleChange}
                        />
                      </Form.Item>
                    </Col>

                    <Col span={12}>
                      <label><span className="text-red-600">*</span>Téléphone</label>
                      <Form.Item
                        name="phone"
                        // label="Téléphone"
                        rules={[
                          {
                            required: true,
                            message: "Entez le numero de téléphone",
                          },
                        ]}
                      >
                        {/* <PhoneInput
                          inputStyle={{
                            width: '100%',
                            color: 'black'
                          } as React.CSSProperties}
                          inputClass={'form-control'}
                          country={'cd'}
                          value={phone}
                          onChange={changePhoneNumber}
                          enableSearch={true}
                          countryCodeEditable={true}
                          autoFormat={false}
                        /> */}

                        <Input
                          style={{ width: "100%" }}
                          placeholder="Entez le numero de téléphone"
                          name="phone"
                          onChange={handleChange}
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  <Row gutter={16}>
                    {/* <Col span={12}>
                      <Form.Item
                        name="gender"
                        label="Num. Enregistrement"
                        rules={[
                          {
                            required: true,
                            message: "Entrez le genre",
                          },
                        ]}
                      >
                        <Input
                          style={{ width: "100%" }}
                          placeholder="Entrez le genre"
                          onChange={handleChange}
                        />
                      </Form.Item>
                    </Col> */}

                    <Col span={12}>
                      <label><span className="text-red-600">*</span>Formalisation</label>
                      <Form.Item
                        name="isformel"
                        // label="Formalisation"
                        rules={[
                          {
                            required: true,
                            message: "Entrez la formalisation",
                          },
                        ]}
                      >
                        <Select
                          style={{ width: "100%" }}
                          // value={isformel}
                          onChange={handleFormalChange}
                        >
                          <Option value="">Formalisation</Option>
                          {options.map((option) => (
                            <Option key={option.value} value={option.value}>
                              {option.label}
                            </Option>
                          ))}
                        </Select>
                      </Form.Item>
                    </Col>

                    <Col span={12}>
                      <label><span className="text-red-600">*</span>Categorie</label>
                      <Form.Item
                        name="id_category"
                        // label="Categorie"
                        rules={[
                          {
                            required: true,
                            message: "Entrez la categirie",
                          },
                        ]}
                      >
                        <Select
                          style={{ width: "100%" }}
                          // value={isformel}
                          onChange={handleCategorieChange}
                        >
                          <Option value="">Categorie</Option>
                          {dataCategCooperative?.data.rows.map((option, i) => (
                            <Option key={i} value={option?.id}>
                              {option?.category}
                            </Option>
                          ))}
                        </Select>
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={16}>

                    {
                      isformel == 1 &&
                      <Col span={12}>
                        <Form.Item
                          name="file"
                          label="Attacher le fichier"
                          rules={[
                            {
                              required: true,
                              message: "Attacher le fichier",
                            },
                          ]}
                        >
                          <Input
                            type="file"
                            style={{ width: "100%" }}
                            placeholder="Attacher le fichier"
                            name="file"
                              accept="application/pdf"
                            onChange={handleFichierUpload}
                          />
                        </Form.Item>
                      </Col>
                    }
                    {
                      isformel == 1 &&
                      <Col span={12}>
                        <label><span className="text-red-600">*</span>Forme juridique (droit congolais/OHADA)</label>
                        <Form.Item name="forme_juridique" rules={[{ required: true, message: "Choisissez la forme juridique" }]}>
                          <Select
                            style={{ width: "100%" }}
                            placeholder="Forme juridique"
                            value={formeJuridique || undefined}
                            onChange={(v) => setFormeJuridique(v)}
                          >
                            <Option value="scoops">Société coopérative simplifiée (SCOOPS)</Option>
                            <Option value="scoop_ca">Société coopérative avec conseil d&apos;administration (SCOOP-CA)</Option>
                            <Option value="faitiere">Société coopérative faîtière (union, fédération)</Option>
                            <Option value="societe">Société (SARL/SA - OHADA)</Option>
                            <Option value="gie">Groupement d&apos;Intérêt Économique (GIE)</Option>
                            <Option value="asbl_ong">ASBL / ONG</Option>
                          </Select>
                        </Form.Item>
                      </Col>
                    }

                    <Col span={12}>
                      <label><span className="text-red-600">*</span>Province</label>
                      <Form.Item
                        name="id_province"
                        // label="Province"
                        rules={[
                          {
                            required: true,
                            message: "Entrez le province ",
                          },
                        ]}
                      >
                        <Select
                          placeholder="Entrez le province"
                          onChange={handleProvinceChange}
                          showSearch
                          filterOption={(input: string, option: any) =>
                            option.children
                              .toLowerCase()
                              .indexOf(input.toLowerCase()) >= 0
                          }
                        >
                          {dataProvince?.data?.rows?.map((item, i) => (
                            <Option
                              key={i}
                              value={item.id}
                            >{`${item.province}`}</Option>
                          ))}
                        </Select>
                      </Form.Item>
                    </Col>


                  </Row>
                  <Row gutter={16}>

                    <Col span={12}>
                      <label><span className="text-red-600">*</span>Territoire</label>
                      <Form.Item
                        name="id_territoire"
                        // label="Territoire"
                        rules={[
                          {
                            required: true,
                            message: "Entrez le territoire ",
                          },
                        ]}
                      >
                        <Select
                          placeholder="Entrez le territoire"
                          onChange={handleTerritoirChange}
                          showSearch
                          filterOption={(input: string, option: any) =>
                            option.children
                              .toLowerCase()
                              .indexOf(input.toLowerCase()) >= 0
                          }
                        >
                          {selectedProvinceId &&
                            dataTerritoire?.data?.rows
                              .filter(
                                (item) => item.idprovince === selectedProvinceId
                              )
                              .map((item, index) => (
                                <Option key={index} value={item.id}>
                                  {item.territoire}
                                </Option>
                              ))}
                        </Select>
                      </Form.Item>
                    </Col>

                    <Col span={12}>

                      <Form.Item
                        name="village"
                        label="Village"
                        rules={[
                          {
                            required: true,
                            message: "Entrez le village ",
                          },
                        ]}
                      >
                        <Select
                          placeholder="Entrez le village"
                          onChange={handleVillage}
                          showSearch
                          filterOption={(input: string, option: any) =>
                            option.children
                              .toLowerCase()
                              .indexOf(input.toLowerCase()) >= 0
                          }
                        >
                          {selectedTerritoirId &&
                            dataVillage?.data?.rows
                              .filter(
                                (item) =>
                                  item.idterritoire === selectedTerritoirId
                              )
                              .map((item, index) => (
                                <Option key={index} value={item.id}>
                                  {item.village}
                                </Option>
                              ))}
                        </Select>
                      </Form.Item>
                    </Col>
                  </Row>

                  <Row gutter={16}>
                    <Col span={12}>
                      <Form.Item
                        name="logo"
                        label="Logo"
                        rules={[
                          {
                            required: true,
                            message: "Entrez le logo",
                          },
                        ]}
                      >
                        <div className="col" style={{ marginTop: 15 }}>
                          <Image
                            className='form-control'
                            src={image_default || image_default_name}
                            style={{ width: 150 }}
                            alt=""
                          />
                          <br />
                          <label className={'badge bg-primary'} style={{ color: 'white' }}>
                            Attacher le logo
                            <input type='file' style={{ display: 'none' }} onChange={handleImageUpload} />
                          </label>
                        </div>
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
                    <Col span={24}>
                      <Form.Item
                        name="adresse"
                        label="Adresse"
                        rules={[
                          {
                            required: true,
                            message: "Entrez l'adresse ",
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
                  <Row gutter={16}>
                    <Col span={8}>
                      <Form.Item name="date_creation" label="Date de création réelle">
                        <Input
                          type="date"
                          style={{ width: "100%" }}
                          name="date_creation"
                          onChange={handleChange}
                        />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item name="nombre_membres_declares" label="Effectif déclaré (membres)">
                        <Input
                          type="number"
                          min={0}
                          style={{ width: "100%" }}
                          placeholder="Nombre de membres déclarés"
                          name="nombre_membres_declares"
                          onChange={handleChange}
                        />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item name="pin" label="Code PIN (4 chiffres, optionnel)">
                        <Input
                          maxLength={4}
                          style={{ width: "100%" }}
                          placeholder="1234"
                          name="pin"
                          onChange={handleChange}
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  <Row gutter={16}>
                    <Col span={24}>
                      <div className="flex justify-between items-center mb-2">
                        <label><span className="text-red-600">*</span> Moyens de paiement Mobile Money (1 à 4)</label>
                        {mobileMoney.length < 4 && <Button type="button" variant="outline" onClick={addMobileMoney}>+ Ajouter</Button>}
                      </div>
                      {mobileMoney.map((m, i) => (
                        <div key={i} className="flex gap-2 mb-2 items-center">
                          <Select
                            placeholder="Opérateur"
                            style={{ width: 160 }}
                            value={m.operateur || undefined}
                            onChange={(v) => updateMobileMoney(i, 'operateur', v)}
                            options={OPERATEURS_MOBILE_MONEY.map((o) => ({ value: o, label: o }))}
                          />
                          <Input placeholder="Numéro Mobile Money" value={m.numero} onChange={(e) => updateMobileMoney(i, 'numero', e.target.value)} />
                          <Input placeholder="Nom du compte" value={m.nom_compte} onChange={(e) => updateMobileMoney(i, 'nom_compte', e.target.value)} />
                          {mobileMoney.length > 1 && <Button type="button" variant="destructive" onClick={() => removeMobileMoney(i)}>Retirer</Button>}
                        </div>
                      ))}
                    </Col>
                  </Row>

                  <Row gutter={16}>
                    <Col span={24}>
                      <div className="flex justify-between items-center mb-2">
                        <label>Comptes bancaires (0 à 4, facultatif)</label>
                        {comptesBancaires.length < 4 && <Button type="button" variant="outline" onClick={addCompteBancaire}>+ Ajouter</Button>}
                      </div>
                      {comptesBancaires.map((c, i) => (
                        <div key={i} className="flex gap-2 mb-2 items-center">
                          <Input placeholder="Nom du compte" value={c.nom_compte} onChange={(e) => updateCompteBancaire(i, 'nom_compte', e.target.value)} />
                          <Input placeholder="Numéro de compte" value={c.numero_compte} onChange={(e) => updateCompteBancaire(i, 'numero_compte', e.target.value)} />
                          <AutoComplete
                            placeholder="Banque (choisir ou saisir)"
                            style={{ width: 220 }}
                            value={c.banque}
                            onChange={(v) => updateCompteBancaire(i, 'banque', v)}
                            options={BANQUES_CONNUES.map((b) => ({ value: b }))}
                            filterOption={(input, option) => (option?.value as string)?.toLowerCase().includes(input.toLowerCase())}
                          />
                          <Button type="button" variant="destructive" onClick={() => removeCompteBancaire(i)}>Retirer</Button>
                        </div>
                      ))}
                    </Col>
                  </Row>

                  <Row gutter={16}>
                    <Col span={24}>
                      <div className="flex justify-between items-center mb-2">
                        <label>Comité de gestion</label>
                        <Button type="button" variant="outline" onClick={addComite}>+ Ajouter un membre</Button>
                      </div>
                      {comiteGestion.map((m, i) => (
                        <div key={i} className="flex gap-2 mb-2 items-center">
                          <Input placeholder="Nom" value={m.nom} onChange={(e) => updateComite(i, 'nom', e.target.value)} />
                          <Select
                            placeholder="Rôle"
                            style={{ width: 220 }}
                            value={m.role || undefined}
                            onChange={(v) => updateComite(i, 'role', v)}
                            options={ROLES_COMITE.map((r) => ({ value: r, label: r }))}
                          />
                          {m.role === "Autre" && (
                            <Input placeholder="Préciser le rôle" value={m.autre_role || ''} onChange={(e) => updateComite(i, 'autre_role', e.target.value)} />
                          )}
                          <Button type="button" variant="destructive" onClick={() => removeComite(i)}>Retirer</Button>
                        </div>
                      ))}
                    </Col>
                  </Row>

                  <Row gutter={16}>
                    <Col span={24}>
                      <label>Cultures cultivées par les membres</label>
                      <div className="flex gap-2 flex-wrap mt-2 mb-2">
                        {CULTURES_CONNUES.map((c) => (
                          <Tag
                            key={c}
                            color={culturesCultivees.includes(c) ? "green" : "default"}
                            className="cursor-pointer p-1"
                            onClick={() => toggleCulture(c)}
                          >
                            {c}
                          </Tag>
                        ))}
                        {culturesCultivees.filter((c) => !CULTURES_CONNUES.includes(c)).map((c) => (
                          <Tag key={c} color="green" closable onClose={() => toggleCulture(c)}>{c}</Tag>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <Input placeholder="Autre culture..." value={cultureLibre} onChange={(e) => setCultureLibre(e.target.value)} />
                        <Button type="button" variant="outline" onClick={addCultureLibre}>+ Ajouter</Button>
                      </div>
                    </Col>
                  </Row>

                  <Row gutter={16}>
                    <Col span={24}>
                      <label>La coopérative possède-t-elle des parcelles/champs communautaires (achetés par la coopérative) ?</label>
                      <div className="flex gap-4 mt-2 mb-2">
                        <label><input type="radio" checked={aParcellesCommunautaires} onChange={() => setAParcellesCommunautaires(true)} /> Oui</label>
                        <label><input type="radio" checked={!aParcellesCommunautaires} onChange={() => { setAParcellesCommunautaires(false); setParcellesCommunautaires([]); }} /> Non</label>
                      </div>
                      {aParcellesCommunautaires && (
                        <>
                          <div className="flex justify-end mb-2">
                            <Button type="button" variant="outline" onClick={addParcelle}>+ Ajouter une parcelle</Button>
                          </div>
                          {parcellesCommunautaires.map((p, i) => (
                            <div key={i} className="flex gap-2 mb-2 items-center">
                              <Input placeholder="Code/nom de la parcelle" value={p.code_parcelle} onChange={(e) => updateParcelle(i, 'code_parcelle', e.target.value)} />
                              <Input placeholder="Superficie (ha)" type="number" value={p.superficie_ha} onChange={(e) => updateParcelle(i, 'superficie_ha', e.target.value)} />
                              <Input placeholder="Adresse/localisation" value={p.adresse} onChange={(e) => updateParcelle(i, 'adresse', e.target.value)} />
                              <Input placeholder="Culture" value={p.culture} onChange={(e) => updateParcelle(i, 'culture', e.target.value)} />
                              <Button type="button" variant="destructive" onClick={() => removeParcelle(i)}>Retirer</Button>
                            </div>
                          ))}
                        </>
                      )}
                    </Col>
                  </Row>
                </Form>
              </Drawer>
            </>
          </>
        }
        content={
          <div>
            {
              dataCooperativeLoad ? (
                <SpinLoader />
              ) : (
                <>
                  <Table
                    dataSource={filteredData}
                    loading={dataCooperativeLoad}
                    rowKey="id"
                    className=" h-[70vh] overflow-auto"
                    // Clic sur la ligne -> mini-dashboard (super_admin
                    // uniquement, voir /cooperative/[id]/page.tsx). Les
                    // colonnes d'actions stoppent la propagation (voir
                    // onClick={(e)=>e.stopPropagation()} sur chacune)
                    // pour ne pas déclencher la navigation.
                    onRow={(record: any) => ({
                      onClick: () => { if (isSuperAdmin) router.push(`/cooperative/${record.id}`); },
                      style: isSuperAdmin ? { cursor: 'pointer' } : undefined,
                    })}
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
                              avatar={<Avatar src={`${baseURL}/${item?.logo}`} />}
                              title={<strong>{`${item?.cooperative}`}</strong>}
                              description={item?.sigle}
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
                        title: "Description",
                        dataIndex: "descrip",
                        key: "descrip",

                        render: (_, item, _index) => <a>{item.description}</a>,
                      },
                      {
                        title: "Statut",
                        key: "statut",
                        dataIndex: "statut",
                        align: "center",
                        render: (_, item: any, _index) => {
                          const statut = item?.statut || "active";
                          const color = statut === "active" ? "green" : statut === "rejetee" ? "red" : statut === "inactive" ? "default" : "orange";
                          const label = statut === "active" ? "Active" : statut === "rejetee" ? "Rejetée" : statut === "inactive" ? "Inactive" : "En attente";
                          return <Tag color={color}>{label}</Tag>;
                        },
                      },
                      // Transitions de statut réservées au super_admin -
                      // en_attente -> Valider/Rejeter ; active -> Désactiver ;
                      // inactive/rejetee -> Activer (valider() est générique,
                      // il réactive depuis n'importe quel statut non-active).
                      ...(isSuperAdmin
                        ? [{
                          title: "Statut : actions",
                          key: "validation",
                          align: "center" as const,
                          onCell: () => ({ onClick: (e: any) => e.stopPropagation() }),
                          render: (_: any, item: any, _index: number) => {
                            const statut = item?.statut || "active";
                            if (statut === "en_attente") {
                              return (
                                <div className="flex gap-2 justify-center">
                                  <Popconfirm
                                    placement="bottom"
                                    title="Valider cette coopérative"
                                    description="Elle deviendra active immédiatement."
                                    okText="Valider"
                                    cancelText="Non"
                                    onConfirm={() => handleValider(item?.id)}
                                  >
                                    <Tag color="green" className="p-2 cursor-pointer">Valider</Tag>
                                  </Popconfirm>
                                  <Tag color="red" className="p-2 cursor-pointer" onClick={() => setRejectTarget(item?.id)}>
                                    Rejeter
                                  </Tag>
                                </div>
                              );
                            }
                            if (statut === "active") {
                              return (
                                <Popconfirm
                                  placement="bottom"
                                  title="Désactiver cette coopérative"
                                  description="Elle ne sera plus active (peut être réactivée ensuite)."
                                  okText="Désactiver"
                                  cancelText="Non"
                                  onConfirm={() => handleDesactiver(item?.id)}
                                >
                                  <Tag color="default" className="p-2 cursor-pointer">Désactiver</Tag>
                                </Popconfirm>
                              );
                            }
                            // inactive ou rejetee : réactivation
                            return (
                              <Popconfirm
                                placement="bottom"
                                title="Activer cette coopérative"
                                okText="Activer"
                                cancelText="Non"
                                onConfirm={() => handleValider(item?.id)}
                              >
                                <Tag color="green" className="p-2 cursor-pointer">Activer</Tag>
                              </Popconfirm>
                            );
                          },
                        }]
                        : []),
                      // "Se connecter" : accès direct POS mobile, super_admin
                      // uniquement, et uniquement sur une coopérative active -
                      // voir controller.cooperatives.ts posAccess() (backend
                      // réapplique les deux contrôles, ceci n'est qu'un
                      // confort d'affichage).
                      ...(isSuperAdmin
                        ? [{
                          title: "POS mobile",
                          key: "pos-access",
                          align: "center" as const,
                          onCell: () => ({ onClick: (e: any) => e.stopPropagation() }),
                          render: (_: any, item: any, _index: number) => {
                            if ((item?.statut || "active") !== "active") return null;
                            return (
                              <Tag color="blue" className="p-2 cursor-pointer" onClick={() => handlePosAccess(item?.id)}>
                                Se connecter
                              </Tag>
                            );
                          },
                        }]
                        : []),
                      // Modifier/Supprimer réservés au super_admin (superAdminOnly
                      // côté backend sur ces deux routes) - voir useAuth.isSuperAdmin.
                      ...(isSuperAdmin
                        ? [{
                          title: "Modifier",
                          key: "update",
                          dataIndex: "update",
                          align: "center" as const,
                          onCell: () => ({ onClick: (e: any) => e.stopPropagation() }),
                          render: (_: any, item: any, _index: number) => (
                            <>
                              <Tag onClick={() => showDrawerModif(item)} color="green" className=" p-2 cursor-pointer">
                                <EditIcon size={16} />
                              </Tag>

                            </>
                          ),
                        },
                        {
                          title: "Supprimer",
                          key: "delete",
                          align: "center" as const,
                          onCell: () => ({ onClick: (e: any) => e.stopPropagation() }),
                          render: (_: any, item: any, _index: number) => (
                            <>
                              <Popconfirm
                                placement="bottom"
                                title="Suppression utilisateur"
                                description="Voulez-vous vraiment supprimer cette coopérative"
                                okText="Supprimer"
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
                        onCell: () => ({ onClick: (e: any) => e.stopPropagation() }),
                        render: (_, item, _index) => (
                          <>
                            <Sheet >
                              <SheetTrigger>
                                <Tag color="green" className=" p-2 cursor-pointer">
                                  <ListCollapse size={16} />
                                </Tag>
                              </SheetTrigger>
                              <SheetContent className="w-[900px] md:w-full md:max-w-2xl lg:max-w-3xl"
                              >
                                <SheetHeader>
                                  <SheetTitle>Détail du coopérative</SheetTitle>
                                  <SheetDescription asChild>
                                    <div className=" w-full py-6 px-2 flex flex-col gap-8  ">
                                      <div className=" w-full flex justify-center">
                                        <Avatar
                                          src={`${baseURL}/${item?.logo}`}
                                          className=" w-20 h-20"
                                        />
                                      </div>

                                      <div>
                                        <div className="">
                                          <div className="h-[60vh] overflow-auto border-t border-gray-200  py-5 sm:p-0">
                                            <dl className="sm:divide-y sm:divide-gray-200">
                                              <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                <dt className="text-sm font-medium text-gray-500">
                                                  Cooperative
                                                </dt>
                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                  <strong>
                                                    {`${item?.cooperative}`}
                                                  </strong>
                                                  <small className="pl-2">{`${item?.sigle}`}</small>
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
                                                <dt className="text-sm font-medium text-gray-500 whitespace-nowrap">
                                                  Nuremo d&apos;enreg
                                                </dt>
                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                  {item?.num_enregistrement}
                                                </dd>
                                              </div>

                                              <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                <dt className="text-sm font-medium text-gray-500">
                                                  Formalisation
                                                </dt>
                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                  {item?.isformel == 1
                                                    ? "Formel"
                                                    : "Nom Formel"}
                                                </dd>
                                              </div>

                                              <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                <dt className="text-sm font-medium text-gray-500">
                                                  Membres
                                                </dt>
                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                  {item?.__tbl_ecom_users?.length}
                                                </dd>
                                              </div>

                                              <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                <dt className="text-sm font-medium text-gray-500">
                                                  Province
                                                </dt>
                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                  {
                                                    dataProvince?.data?.rows?.find(
                                                      (el) => (el.id = item.id_province)
                                                    )?.province
                                                  }
                                                </dd>
                                              </div>
                                              <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                <dt className="text-sm font-medium text-gray-500">
                                                  Territoire
                                                </dt>
                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                  {
                                                    dataTerritoire?.data?.rows?.find(
                                                      (el) =>
                                                        (el.id = item.id_territoire)
                                                    )?.territoire
                                                  }
                                                </dd>
                                              </div>

                                              <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                <dt className="text-sm font-medium text-gray-500">
                                                  Responsable
                                                </dt>
                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                  {
                                                    rows?.find(
                                                      (el) =>
                                                        (el.id = item?.id_responsable)
                                                    )?.nom
                                                  }
                                                  <br />
                                                  {
                                                    rows?.find(
                                                      (el) =>
                                                        (el.id = item?.id_responsable)
                                                    )?.phone
                                                  }
                                                </dd>
                                              </div>
                                              <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                <dt className="text-sm font-medium text-gray-500">
                                                  Adjoint
                                                </dt>
                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                  {
                                                    rows?.find(
                                                      (el) => el.id === item?.id_adjoint
                                                    )?.nom
                                                  }
                                                  <br />
                                                  {
                                                    rows?.find(
                                                      (el) => el.id === item?.id_adjoint
                                                    )?.phone
                                                  }
                                                </dd>
                                              </div>

                                              <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                <dt className="text-sm font-medium text-gray-500">
                                                  Catégorie
                                                </dt>
                                                <dd className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2">
                                                  {
                                                    dataCategCooperative?.data?.rows?.find(
                                                      (el) =>
                                                        (el.id = item?.id_category)
                                                    )?.category
                                                  }
                                                </dd>
                                              </div>

                                              <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                <dt className="text-sm font-medium text-gray-500">
                                                  Document
                                                </dt>
                                                <dd onClick={() => handleOpenFile(item.file, item?.cooperative)} className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2 cursor-pointer">
                                                  <Tag color="green" className=" p-1 w-[50%] flex justify-center">
                                                    Fichier PDF
                                                  </Tag>
                                                </dd>
                                              </div>

                                              <div className="py-3 sm:py-2 sm:grid sm:grid-cols-3 sm:gap-4 ">
                                                <dt className="text-sm font-medium text-gray-500">
                                                  Membre
                                                </dt>
                                                <dd onClick={() => showDialog(item)} className="mt-1 text-sm text-gray-900 sm:mt-0 sm:col-span-2 cursor-pointer">
                                                  <Tag color="cyan" className=" p-1 w-[50%] flex justify-center">
                                                    Liste des membres
                                                  </Tag>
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
                </>
              )
            }
          </div>

        }
      />

      <Drawer
        maskClosable={false}
        title="Modifier la Coopérative"
        width={720}
        onClose={onClose}
        open={openModif}
        styles={{
          body: {
            paddingBottom: 80,
          },
        }}
        extra={
          <Space>

            <Button onClick={() => handleUpdateCooperative()}>
              {isLoading ? <Loader /> : "Modifier"}
            </Button>
          </Space>
        }
      >
        <Form layout="vertical" hideRequiredMark form={formCooperative}
        // initialValues={
        //   {
        //     cooperative: nom,
        //     sigle: sigle,
        //     id_responsable: idResponsable,
        //     id_adjoint: idAdjoint,
        //     email: email,
        //     phone: phone,
        //     description: description,
        //     adresse: adresse,
        //     isformel: isformel,
        //     id_category: idCategory,
        //     id_province: selectedProvinceId,
        //     id_territoire: selectedTerritoirId,
        //     logo: image_default_name
        //   }
        // }
        >
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="cooperative"
                label="Coopérative"
                rules={[
                  {
                    required: true,
                    message: "Enter le nom de la coopérative",
                  },
                ]}
                initialValue={nom}
              >
                <Input
                  placeholder="Enter le nom de la coopérative"
                  name="cooperative"
                  value={nom}
                  onChange={(e) => setNom(e.target.value)}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="sigle"
                label="En sigle"
                rules={[{ required: true, message: "En sigle" }]}
                initialValue={sigle}
              >
                <Input
                  style={{ width: "100%" }}
                  placeholder="Entrer le sigle de la coopérative"
                  name="sigle"
                  value={sigle}
                  onChange={(e) => setSigle(e.target.value)}
                />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="id_responsable"
                label="Responsable"
                rules={[
                  {
                    required: true,
                    message: "Entrez le responsable",
                  },
                ]}
              >
                <Select
                  placeholder="Entrez le responsable"
                  onChange={handleRespoChange}
                >
                  {dataIdentification?.data?.rows.map((item, i) =>
                    item.__tbl_ecom_roles?.map((el) => {
                      if (el.role === "Responsable") {
                        return (
                          <Option
                            key={i}
                            value={item.id}
                          >{`${item.nom} ${item.postnom}`}</Option>
                        );
                      }
                    })
                  )}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="id_adjoint"
                label="Responsable Adjoint"
                rules={[
                  {
                    required: true,
                    message: "Entrez le responsable adjoint",
                  },
                ]}
              >
                <Select
                  placeholder="Entrez le responsable adjoint"
                  onChange={handleAdjointChange}
                >
                  {dataIdentification?.data?.rows.map((item, i) =>
                    item.__tbl_ecom_roles?.map((el) => {
                      if (el.role === "Responsable Adjoint") {
                        return (
                          <Option
                            key={i}
                            value={item.id}
                          >{`${item.nom} ${item.postnom}`}</Option>
                        );
                      }
                    })
                  )}
                </Select>
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="email"
                label="Email"
                rules={[
                  {
                    required: true,
                    message: "Entrez l'addresse email",
                  },
                ]}
              >
                <Input
                  name="email"
                  style={{ width: "100%" }}
                  placeholder="Entrez l'addresse email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </Form.Item>
            </Col>

            <Col span={12}>
              <Form.Item
                name="phone"
                label="Téléphone"
                rules={[
                  {
                    required: true,
                    message: "Entez le numero de téléphone",
                  },
                ]}
              >
                {/* <PhoneInput
                          inputStyle={{
                            width: '100%',
                            color: 'black'
                          } as React.CSSProperties}
                          inputClass={'form-control'}
                          country={'cd'}
                          value={phone}
                          onChange={changePhoneNumber}
                          enableSearch={true}
                          countryCodeEditable={true}
                          autoFormat={false}
                        /> */}

                <Input
                  style={{ width: "100%" }}
                  placeholder="Entez le numero de telephone"
                  name="phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            {/* <Col span={12}>
                      <Form.Item
                        name="gender"
                        label="Num. Enregistrement"
                        rules={[
                          {
                            required: true,
                            message: "Entrez le genre",
                          },
                        ]}
                      >
                        <Input
                          style={{ width: "100%" }}
                          placeholder="Entrez le genre"
                          onChange={handleChange}
                        />
                      </Form.Item>
                    </Col> */}

            <Col span={12}>
              <Form.Item
                name="isformel"
                label="Formalisation"
                rules={[
                  {
                    required: true,
                    message: "Entrez la formalisation ",
                  },
                ]}
              >
                <Select
                  style={{ width: "100%" }}
                  onChange={handleFormalChange}
                >
                  <Option value="">Formalisation</Option>
                  {options.map((option) => (
                    <Option key={option.value} value={option.value}>
                      {option.label}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>

            <Col span={12}>
              <Form.Item
                name="id_category"
                label="Categorie"
                rules={[
                  {
                    required: true,
                    message: "Entrez la categirie",
                  },
                ]}
              >
                <Select
                  style={{ width: "100%" }}
                  onChange={handleCategorieChange}
                >
                  <Option value="">Categorie</Option>
                  {dataCategCooperative?.data.rows.map((option, i) => (
                    <Option key={i} value={option?.id}>
                      {option?.category}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>

            {
              isformel == 1 &&
              <Col span={12}>
                <Form.Item
                  name="file"
                  label="Attacher le fichier"
                  rules={[
                    {
                      required: true,
                      message: "Attacher le fichier",
                    },
                  ]}

                >
                  <Input
                    type="file"
                    style={{ width: "100%" }}
                      accept="application/pdf"
                    placeholder="Attacher le fichier"
                    onChange={handleFichierUpload}
                  />
                </Form.Item>
              </Col>
            }
            {
              isformel == 1 &&
              <Col span={12}>
                <Form.Item name="forme_juridique" label="Forme juridique (droit congolais/OHADA)" rules={[{ required: true, message: "Choisissez la forme juridique" }]}>
                  <Select
                    style={{ width: "100%" }}
                    placeholder="Forme juridique"
                    value={formeJuridique || undefined}
                    onChange={(v) => setFormeJuridique(v)}
                  >
                    <Option value="scoops">Société coopérative simplifiée (SCOOPS)</Option>
                            <Option value="scoop_ca">Société coopérative avec conseil d&apos;administration (SCOOP-CA)</Option>
                            <Option value="faitiere">Société coopérative faîtière (union, fédération)</Option>
                            <Option value="societe">Société (SARL/SA - OHADA)</Option>
                    <Option value="gie">Groupement d&apos;Intérêt Économique (GIE)</Option>
                    <Option value="asbl_ong">ASBL / ONG</Option>
                  </Select>
                </Form.Item>
              </Col>
            }

            <Col span={12}>
              <Form.Item
                name="id_province"
                label="Province"
                rules={[
                  {
                    required: true,
                    message: "Entrez le province ",
                  },
                ]}
              >
                <Select
                  placeholder="Entrez le province"
                  onChange={handleProvinceChange}
                  showSearch
                  filterOption={(input: string, option: any) =>
                    option.children
                      .toLowerCase()
                      .indexOf(input.toLowerCase()) >= 0
                  }
                >
                  {dataProvince?.data?.rows?.map((item, i) => (
                    <Option
                      key={i}
                      value={item.id}
                    >{`${item.province}`}</Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>


          </Row>
          <Row gutter={16}>

            <Col span={12}>
              <Form.Item
                name="id_territoire"
                label="Territoire"
                rules={[
                  {
                    required: true,
                    message: "Entrez le territoire ",
                  },
                ]}
              >
                <Select
                  placeholder="Entrez le territoire"
                  onChange={handleTerritoirChange}
                  showSearch
                  filterOption={(input: string, option: any) =>
                    option.children
                      .toLowerCase()
                      .indexOf(input.toLowerCase()) >= 0
                  }

                >
                  {selectedProvinceId &&
                    dataTerritoire?.data?.rows
                      .filter(
                        (item) => item.idprovince === selectedProvinceId
                      )
                      .map((item, index) => (
                        <Option key={index} value={item.id}>
                          {item.territoire}
                        </Option>
                      ))}
                </Select>
              </Form.Item>
            </Col>

            <Col span={12}>
              <Form.Item
                name="village"
                label="Village"
                rules={[
                  {
                    required: true,
                    message: "Entrez le village ",
                  },
                ]}
              >
                <Select
                  placeholder="Entrez le village"
                  onChange={handleVillage}
                  showSearch
                  filterOption={(input: string, option: any) =>
                    option.children
                      .toLowerCase()
                      .indexOf(input.toLowerCase()) >= 0
                  }
                >
                  {selectedTerritoirId &&
                    dataVillage?.data?.rows
                      .filter(
                        (item) =>
                          item.idterritoire === selectedTerritoirId
                      )
                      .map((item, index) => (
                        <Option key={index} value={item.id}>
                          {item.village}
                        </Option>
                      ))}
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="logo" label="Logo">
                <div className="col" style={{ marginTop: 15 }}>
                  <Image
                    className='form-control'
                    src={image_default || image_default_name}
                    style={{ width: 150 }}
                    alt=""
                  />
                  <br />
                  <label className={'badge bg-primary'} style={{ color: 'white' }}>
                    {isUploadingLogo ? 'Envoi en cours...' : 'Changer le logo'}
                    <input type='file' style={{ display: 'none' }} onChange={handleEditLogoUpload} disabled={isUploadingLogo} />
                  </label>
                </div>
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
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item
                name="adresse"
                label="Adresse"
                rules={[
                  {
                    required: true,
                    message: "Entrez l'adresse ",
                  },
                ]}
              >
                <Input
                  style={{ width: "100%" }}
                  placeholder="Entrez l'adresse"
                  name="adresse"
                  value={adresse}
                  onChange={(e) => setAdresse(e.target.value)}
                />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="date_creation" label="Date de création réelle">
                <Input
                  type="date"
                  style={{ width: "100%" }}
                  value={dateCreationModif}
                  onChange={(e) => setDateCreationModif(e.target.value)}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="nombre_membres_declares" label="Effectif déclaré (membres)">
                <Input
                  type="number"
                  min={0}
                  style={{ width: "100%" }}
                  placeholder="Nombre de membres déclarés"
                  value={nombreMembresDeclaresModif}
                  onChange={(e) => setNombreMembresDeclaresModif(e.target.value)}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Nouveau code PIN (4 chiffres, optionnel)">
                <Input
                  maxLength={4}
                  style={{ width: "100%" }}
                  placeholder="Laisser vide pour ne pas changer"
                  value={pinModif}
                  onChange={(e) => setPinModif(e.target.value)}
                />
              </Form.Item>
            </Col>
          </Row>

          <Divider orientation="left" plain>Frais d&apos;adhésion &amp; commission sur les ventes</Divider>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item label="Montant des frais d'adhésion">
                <Input
                  type="number"
                  min={0}
                  style={{ width: "100%" }}
                  value={fraisAdhesionMontantModif}
                  onChange={(e) => setFraisAdhesionMontantModif(e.target.value)}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Périodicité">
                <Select
                  style={{ width: "100%" }}
                  value={fraisAdhesionPeriodiciteModif}
                  onChange={(v) => setFraisAdhesionPeriodiciteModif(v)}
                >
                  <Option value="unique">Unique</Option>
                  <Option value="mensuelle">Mensuelle</Option>
                  <Option value="saisonniere">Saisonnière</Option>
                  <Option value="annuelle">Annuelle</Option>
                  <Option value="datee">Période datée (début/fin)</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Taux de commission coopérative (%)">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  style={{ width: "100%" }}
                  value={tauxCommissionVenteModif}
                  onChange={(e) => setTauxCommissionVenteModif(e.target.value)}
                />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item label="Période active (libellé, ex. 2026, 2026-A)">
                <Input
                  style={{ width: "100%" }}
                  placeholder="ex. 2026"
                  value={fraisAdhesionPeriodeActuelleModif}
                  onChange={(e) => setFraisAdhesionPeriodeActuelleModif(e.target.value)}
                />
              </Form.Item>
            </Col>
            {fraisAdhesionPeriodiciteModif === 'datee' && (
              <>
                <Col span={8}>
                  <Form.Item label="Début de la période">
                    <Input
                      type="date"
                      style={{ width: "100%" }}
                      value={fraisAdhesionPeriodeDebutModif}
                      onChange={(e) => setFraisAdhesionPeriodeDebutModif(e.target.value)}
                    />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="Fin de la période">
                    <Input
                      type="date"
                      style={{ width: "100%" }}
                      value={fraisAdhesionPeriodeFinModif}
                      onChange={(e) => setFraisAdhesionPeriodeFinModif(e.target.value)}
                    />
                  </Form.Item>
                </Col>
              </>
            )}
          </Row>
          <Divider orientation="left" plain>Coordonnées financières (RIB / compte business)</Divider>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item label="Compte Mobile Money business enregistré ?">
                <Select
                  style={{ width: "100%" }}
                  value={compteMobileMoneyBusiness ? "oui" : "non"}
                  onChange={(v) => setCompteMobileMoneyBusiness(v === "oui")}
                >
                  <Option value="oui">Oui</Option>
                  <Option value="non">Non</Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Drawer>
      <FileModal isModalOpen={isModalOpen1} handleOk={handleOk} handleCancel={handleCancel1} file={file} title={`Document  ${title}`} />

      <Modal
        title={`Liste des membres pour la cooperatives ${coop}`}
        open={showDialogMembre}
        onOk={handleOk1}
        onCancel={handleCancel2}
        footer={null}
        maskClosable={false}
        width={1600}
      >

        <div>
          <div className="w-full md:w-auto md:mr-4 flex gap-4 items-center">
            <Input.Search
              placeholder="Rechercher un agriculteur"
              className="placeholder:!text-xs"
              onSearch={(v) => setSearchedTextAgri(v)}
              onChange={(e) => setSearchedTextAgri(e.target.value)}
            />
            <Button onClick={showDrawerAgri}>Ajouter un Agriculteur </Button>
            <Button
              onClick={() => generateAgriculteurMemberPdfparCooperative(`Liste des agriculteurs`, `${coop}`, filteredDataAgri)}
            >
              <FiPrinter />Imprimer
            </Button>
          </div>
          <Table
            dataSource={loarUser}
            loading={dataCooperativeLoad}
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
                      avatar={<Avatar />}
                      title={<strong>{`${item?.nom} ${item?.postnom} ${item?.prenom}`}</strong>}
                      description={<span className="text-[#3D843C]">ID : {item?.__tbl_ecom_hasmembers?.id}</span>}
                    />
                  </>
                ),
              },
              {
                title: "Telephone",
                dataIndex: "tel",
                key: "tel",
                render: (_, item, _index) => <a>{item?.phone}</a>,
              },
              {
                title: "Email",
                dataIndex: "tel",
                key: "tel",
                render: (_, item, _index) => <a>{item?.email}</a>,
              },
              {
                title: "Date de création",
                dataIndex: "date",
                key: "date",
                render: (_, item) => (
                  <a>{frenchFormattedDate(item?.__tbl_ecom_hasmembers?.createdAt)}</a>
                ),
              },

            ]}

            locale={{
              emptyText: 'Aucun membre affecté',
            }}

          />
        </div>

      </Modal>

      <Drawer
        maskClosable={false}
        title={`Ajouter de membres dans ${coop}`}
        width={720}
        onClose={onClose}
        open={openAgri}
        styles={{
          body: {
            paddingBottom: 80,
          },
        }}
        extra={
          <Space>
            {/* <Button onClick={onClose}>Cancel</Button> */}
            <Button onClick={handleSubmitMembre}>
              {loadAddAgri ? (
                <Loader />
              ) : (
                "Enregistrer"
              )}
            </Button>
          </Space>
        }
      >
        <Form layout="vertical" hideRequiredMark>
          <Row gutter={16}>
            {/* <Col span={24}>
              <Form.Item
                name="cooperative"
                label="Coopérative"
                rules={[
                  {
                    required: true,
                    message: "Entrez le nom de la coopérative",
                  },
                ]}
              >
                <Select showSearch style={{ width: "100%" }} dropdownStyle={{ height: 200 }}

                  placeholder="Selectionnez cooperative" optionFilterProp="children"

                  filterOption={(input: string, option: any) =>
                    option.children.toLowerCase().indexOf(input.toLowerCase()) >= 0
                  }

                  //  mode="tags"
                  onChange={handleCoopChange}
                >
                  <Option selected value="">Coopérative
                  </Option>
                  {
                    dataCooperative?.data?.rows?.map((item, i) => (
                      <Option key={i} value={item.id}>{item.cooperative}</Option>
                    ))}
                </Select>
              </Form.Item>
            </Col> */}
            <Col span={24}>
              <Form.Item
                name="ids_members"
                label="Membres"
                rules={[{ required: true, message: "Séléctionnez des membres" }]}
              >
                <Select
                  style={{ width: "100%" }}
                  mode="tags"
                  placeholder="Séléctionnez des membres"
                  showSearch
                  filterOption={(input: string, option: any) =>
                    option.children
                      .toLowerCase()
                      .indexOf(input.toLowerCase()) >= 0
                  }
                  onChange={handleMembreChange}
                >
                  <Option selected value="">Liste...</Option>
                  {
                    dataIdentification &&
                      dataIdentification !== undefined ?
                      dataIdentification?.data?.rows?.map((item, i) => (
                        <Option key={i} value={item.id}>{`${item.nom} ${item.postnom} `}</Option>
                      ))
                      : ""
                  }
                </Select>
              </Form.Item>
            </Col>
          </Row>

        </Form>
      </Drawer>

      <Modal
        title="Rejeter la demande de coopérative"
        open={rejectTarget !== null}
        onOk={handleRejeter}
        onCancel={() => { setRejectTarget(null); setMotifRejet(""); }}
        okText="Rejeter"
        okButtonProps={{ danger: true }}
        cancelText="Annuler"
      >
        <Input.TextArea
          placeholder="Motif du rejet (visible par le demandeur)"
          value={motifRejet}
          onChange={(e) => setMotifRejet(e.target.value)}
          rows={3}
        />
      </Modal>

    </div>


  );
};

export default Home;
