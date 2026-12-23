import * as React from 'react'
import { Title } from '../../components/Title/Title'
import { ActivityIndicator, RefreshControl, Text, TextInput, TouchableHighlight, TouchableOpacity, View, Platform, KeyboardAvoidingView, StyleSheet, ScrollView, Dimensions, SafeAreaView, Pressable, Modal } from 'react-native';
import { Dims } from '../../assets/dimensions/Dimemensions';
import DialogBox from 'react-native-dialogbox';
import Snackbar from 'react-native-snackbar';
import { CustomDropdown } from '../../components/CustomDropdown/CustomDropdown'
import {
  btnPrimary,
  btnPrimaryLg,
  btnGhost,
  btnGhostLg,
  btnOutline,
  btnOutlineLg,
  input as inputBase,
  inputLabel as inputLabelBase,
  inputErrorText as inputErrorTextBase,
  inputHelperText,
  inputGroup,
  dropdown,
  card,
  cardElevated,
  cardOutlined,
  fieldGroup,
  fieldRow,
  fieldRowItem,
  divider,
  dividerVertical,
  text,
  flexRow,
  flexRowBetween,
  flexRowCenter,
  flexCol,
  flexColCenter,
  gridContainer,
  gridItem,
  gridItemFull,
  gridItemThird,
  gridItemQuarter,
  screenContainer,
  screenContainerCentered,
  section,
  sectionTitle,
  sectionSubtitle,
  touchableOpacity,
  Spacing,
  BorderRadius,
  Shadows,
  Colors,
  ComponentTokens,
  Typography,
  Layout,
  Responsive,
} from '../../assets/styles/Styles';
import { Formik, Form, Field } from 'formik';

// Charte de l'écran (fond, vert, encre, bordures) - surcharges locales des
// styles partagés pour un formulaire plus aéré et lisible.
const UI = { bg: '#F3F6F4', vert: '#048343', vertFonce: '#03622F', ink: '#17251D', muted: '#5F6B66', soft: '#8A968F', line: '#E3EAE6', champ: '#D5DED9' };
const input = { ...inputBase, borderColor: UI.champ, borderRadius: 12, backgroundColor: '#FFFFFF', color: UI.ink };
const inputLabel = { ...inputLabelBase, color: '#2B3A32', lineHeight: 20 };
const inputErrorText = { ...inputErrorTextBase, color: '#D92D20', lineHeight: 16 };
import * as Yup from 'yup';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import { Divider } from 'react-native-paper';
import { EmptyList } from '../../components/Emptylist/com.emptylist';
import { FlatList } from 'react-native';
import { onRunExternalRQST, isNetworkError } from '../../services/communications';
import { formatDate, genders, unixToDate } from '../../assets/helper/helper.all';
import { isLocalDevMode } from '../../assets/configs/configs';
import { handleSearch } from 'dm-handlesearch';
import { Loader } from '../../components/Loader/comp.loader';
import { useWindowDimensions } from 'react-native';
import { ErrorBoundary } from '../../components/ErrorBoundary/ErrorBoundary';

// Nouveaux composants
import { KYCPhotoPicker } from '../../components/KYCPhotoPicker/KYCPhotoPicker';
import { AdminLocationPicker } from '../../components/AdminLocationPicker/AdminLocationPicker';
import { ParcellesManager, getFarmingTypeLabel } from '../../components/ParcellesManager/ParcellesManager';
import { BarcodereaderComponenent } from '../../components/Scanner/ScannerComponent';

// Joint une photo KYC au FormData : sur le Web l'URI est un blob:/data:
// (KYCPhotoPicker) à relire en Blob ; en natif, objet { uri, type, name }.
const joindrePhoto = async (fd, champ, uri) => {
  if (!uri) return;
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
    fd.append(champ, blob, `${champ}.${ext}`);
    return;
  }
  const ext = (String(uri).split('?')[0].split('.').pop() || 'jpg').toLowerCase();
  const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
  fd.append(champ, { uri, type, name: `${champ}.${ext === 'jpeg' ? 'jpg' : ext}` });
};

// Stepper steps configuration
const STEPS = [
  { key: 0, title: 'Informations personnelles', icon: 'user-outline', subtitle: 'Photo KYC, identité, contact, état civil' },
  { key: 1, title: 'Localisation agriculteur', icon: 'map-outline', subtitle: 'Adresse administrative, parcours coopératif' },
  { key: 2, title: 'Profil & Parcelles', icon: 'grid-outline', subtitle: 'Cultures, types agriculture, parcelles cultivées' },
];

// Liens de parenté/proximité pour le proche (agriculteur sans téléphone
// personnel) - même liste que helper.enrolementmembre.ts (LIENS_PROCHE).
const LIENS_PROCHE = [
  "Mon conjoint(e)", "Père", "Mère", "Ami(e)", "Frère", "Sœur",
  "Belle-mère", "Beau-père", "Mon enfant", "Cousin(e)", "Oncle", "Tante", "Autre",
];

// Marital status options
const MARITAL_STATUSES = [
  { id: 'celibataire', label: 'Célibataire' },
  { id: 'marie', label: 'Marié(e)' },
  { id: 'veuf', label: 'Veuf/Veuve' },
  { id: 'divorce', label: 'Divorcé(e) / Séparé(e)' },
];

// ID document types
const ID_DOCUMENT_TYPES = [
  { id: 'CNI', label: 'Carte Nationale d\'Identité (CNI)' },
  { id: 'PASSEPORT', label: 'Passeport' },
  { id: 'PERMIS', label: 'Permis de conduire' },
  { id: 'AUTRE', label: 'Autre' },
];

// Mobile money operators
const MOBILE_MONEY_OPERATORS = [
  { id: 'MPESA', label: 'M-Pesa' },
  { id: 'AIRTEL', label: 'Airtel Money' },
  { id: 'ORANGE', label: 'Orange Money' },
  { id: 'AFRIMONEY', label: 'Afrimoney' },
];

// Année d'adhésion options (de 1920 à l'année en cours)
const currentYear = new Date().getFullYear();
const START_YEAR = 1920; // Plage étendue pour couvrir tous les âges possibles
const anneeAdhesionOptions = Array.from({ length: currentYear - START_YEAR + 1 }, (_, i) => {
  const year = START_YEAR + i;
  return { value: year, label: year.toString() };
}).reverse(); // Années les plus récentes en premier (2026, 2025, ..., 1920)

export const AddmemberScreen = ({ route, navigation }) => {

  const { width, height } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const isDesktop = isWeb && width >= 1024;
  const isTablet = isWeb && width >= 768 && width < 1024;
  const isMobile = !isDesktop && !isTablet;

  // Responsive container sizing
  const formMaxWidth = isDesktop ? 900 : isTablet ? 768 : '100%';
  const formPadding = isDesktop ? 32 : isTablet ? 24 : 16;
  const innerPadding = isDesktop ? 24 : isTablet ? 16 : 12;

  // Responsive heights and fonts
  const inputHeight = isDesktop ? ComponentTokens.input.height.lg :
                    isTablet ? ComponentTokens.input.height.md :
                    ComponentTokens.input.height.md;
  const labelFontSize = Typography.fontSize.sm;
  const inputFontSize = isDesktop ? Typography.fontSize.base :
                        isTablet ? Typography.fontSize.base :
                        Typography.fontSize.md;
  const titleFontSize = isDesktop ? Typography.fontSize['2xl'] :
                        isTablet ? Typography.fontSize.xl :
                        Typography.fontSize.xl;
  const buttonHeight = isDesktop ? ComponentTokens.button.height.lg :
                       isTablet ? ComponentTokens.button.height.md :
                       ComponentTokens.button.height.md;

  // Two-column layout on desktop/tablet for field pairs
  const useTwoColumns = isDesktop || isTablet;

  // ScrollView content container style
  const scrollContentStyle = {
    flexGrow: 1,
    paddingBottom: Spacing['3xl'],
    paddingHorizontal: formPadding,
    minHeight: height - (isWeb ? 120 : 200),
  };

  const { idcooperative, user, token } = global;
  const [isloading, setisloading] = React.useState();
  const [output, setoutput] = React.useState("");

  // Mode selector: 'new' (3-step form) | 'existing' (search/list)
  const [mode, setMode] = React.useState('new');

  // Step state for new member form
  const [step, setstep] = React.useState(0);

  // Member search/list state
  const [keyword, setkeyword] = React.useState("");
  const [villages, setvillages] = React.useState([])

  // Multi-appartenance (mode 'existing') : agriculteur déjà enregistré dans
  // une autre coopérative, identifié par scan de carte QR (ou, à défaut,
  // par téléphone) puis rattaché comme membre SECONDAIRE de la coopérative
  // courante - voir /members/identite et /members/attacher (backend).
  const [showScanner, setShowScanner] = React.useState(false);
  const [identiteTrouvee, setIdentiteTrouvee] = React.useState(null);
  const [manualPhone, setManualPhone] = React.useState('');
  const [isAttaching, setIsAttaching] = React.useState(false);
  const [rechercheError, setRechercheError] = React.useState('');

  // Track step completion status for progressive validation
  const [stepStatus, setStepStatus] = React.useState({
    0: 'pending', // 'pending' | 'complete' | 'has-errors'
    1: 'pending',
    2: 'pending',
  });
  const [hasNavigated, setHasNavigated] = React.useState(false);
  // Track if user has attempted to submit step 1 (for conditional error display)
  const [isStep1Submitted, setIsStep1Submitted] = React.useState(false);
  const [isStep2Submitted, setIsStep2Submitted] = React.useState(false);
  // Track touched fields for conditional error display
  const [touchedFields, setTouchedFields] = React.useState({});

  // Nouveaux états pour KYC
  const [photoKyc, setPhotoKyc] = React.useState(null);
  const [photoCarteIdentite, setPhotoCarteIdentite] = React.useState(null);
  const [photoKycError, setPhotoKycError] = React.useState(false);
  const [showTermsModal, setShowTermsModal] = React.useState(false);
  const [parcelles, setParcelles] = React.useState(() => [
    { id: `parcelle_${Date.now()}_0`, code_parcelle: 'PAR-001', superficie_ha: '', adresse: '', culture: '', culture_libre: '', gps_latitude: '', gps_longitude: '', type_agriculture: '', rendement_observe: '', unite_rendement: 'kg/ha', tenure_fonciere: '', campagne: '', annee: new Date().getFullYear().toString(), statut: 'active', observations: '', idvillage_parcelle: '', gps_use_current: false }
  ]);

  // États pour localisation administrative
  const [idpays, setIdpays] = React.useState('');
  const [idprovince, setIdprovince] = React.useState('');
  const [idterritoire, setIdterritoire] = React.useState('');
  const [idchefferie, setIdchefferie] = React.useState('');
  const [idgroupement, setIdgroupement] = React.useState('');
  const [idvillage, setIdvillage] = React.useState('');
  const [adresse_lieu_dit, setAdresseLieuDit] = React.useState('');

  // Agriculteur sans téléphone personnel (voir helper.enrolementmembre.ts
  // côté backend) : "L'agriculteur a-t-il un téléphone ?" Oui/Non.
  const [aTelephone, setATelephone] = React.useState(true);
  const [lienProche, setLienProche] = React.useState('');
  const [lienProcheAutre, setLienProcheAutre] = React.useState('');
  const [nomProche, setNomProche] = React.useState('');
  const [telephoneProche, setTelephoneProche] = React.useState('');

  // Computed values from parcelles
  const totalSuperficie = React.useMemo(() => {
    return parcelles.reduce((sum, p) => sum + (parseFloat(p.superficie_ha) || 0), 0);
  }, [parcelles]);

  const culturesPharesFromParcelles = React.useMemo(() => {
    const crops = new Set();
    parcelles.forEach(p => {
      if (p.culture && p.culture !== 'autre') crops.add(p.culture);
      if (p.culture === 'autre' && p.culture_libre) crops.add(p.culture_libre);
    });
    return Array.from(crops);
  }, [parcelles]);

  const typesAgricultureFromParcelles = React.useMemo(() => {
    const types = new Set();
    parcelles.forEach(p => {
      if (p.type_agriculture && p.type_agriculture.trim()) types.add(p.type_agriculture);
    });
    return Array.from(types);
  }, [parcelles]);

  // Validation schema for step 1 (Personal Info)
  const step1Schema = Yup.object().shape({
    nom: Yup.string().required('Le nom est requis'),
    postnom: Yup.string().required('Le postnom est requis'),
    prenom: Yup.string(),
    genre: Yup.string().required('Le sexe est requis'),
    phone: Yup.string()
      .nullable()
      .notRequired()
      .matches(
        /^(?:\+243|0)(8[1-5]|89|9[7-9]|98)\d{7}$/,
        'Format téléphone invalide (+243 ou 0 suivi d\'un préfixe valide)'
      ),
    email: Yup.string().email('Email invalide').nullable(),
    date_production_d: Yup.string().required('Jour requis').matches(/^\d{1,2}$/, 'Format invalide').test('valid-day', 'Jour invalide (1-31)', value => {
      const num = parseInt(value, 10);
      return !isNaN(num) && num >= 1 && num <= 31;
    }),
    date_production_m: Yup.string().required('Mois requis').matches(/^\d{1,2}$/, 'Format invalide').test('valid-month', 'Mois invalide (1-12)', value => {
      const num = parseInt(value, 10);
      return !isNaN(num) && num >= 1 && num <= 12;
    }),
    date_production_y: Yup.string().required('Année requise').matches(/^\d{4}$/, 'Format invalide (AAAA)').test('valid-year', `Année invalide (${new Date().getFullYear() - 100} - ${new Date().getFullYear() - 17})`, value => {
      const num = parseInt(value, 10);
      const currentYear = new Date().getFullYear();
      return !isNaN(num) && num >= currentYear - 100 && num <= currentYear - 17;
    }),
    etat_civil: Yup.string(),
    taille_menage: Yup.number().integer().min(1).max(50).transform((value, originalValue) => {
      if (typeof originalValue === 'string' && originalValue.trim() !== '') {
        return parseInt(originalValue, 10);
      }
      return value;
    }),
    type_piece_identite: Yup.string(),
    numero_piece_identite: Yup.string(),
    zone_delivrance_piece: Yup.string(), // Nouveau champ: zone de délivrance
    telephone_mobile_money: Yup.string(),
    operateur_mobile_money: Yup.string(),
    // Consentement KYC
    consent_kyc: Yup.boolean().oneOf([true], 'Le consentement est requis pour le traitement des données KYC').required('Le consentement est requis'),
  });

  // Validation schema for step 2 (Location)
  const step2Schema = Yup.object().shape({
    idpays: Yup.string(),
    idprovince: Yup.string(),
    idterritoire: Yup.string(),
    idchefferie: Yup.string(),
    idgroupement: Yup.string(),
    idvillage: Yup.string(),
    adresse_lieu_dit: Yup.string(),
    annee_adhesion: Yup.number()
      .integer()
      .min(START_YEAR, `L\'année d\'adhésion doit être supérieure ou égale à ${START_YEAR}`)
      .max(currentYear, `L\'année d\'adhésion ne peut pas être supérieure à ${currentYear}`)
      .required('L\'année d\'adhésion est requise'),
  });

  // Validation schema for step 3 (Parcelles)
  const step3Schema = Yup.object().shape({});

  const validateCurrentStep = async (values) => {
    try {
      if (step === 0) await step1Schema.validate(values, { abortEarly: false });
      if (step === 1) await step2Schema.validate(values, { abortEarly: false });
      if (step === 2) await step3Schema.validate(values, { abortEarly: false });
      return { valid: true, errors: {} };
    } catch (err) {
      if (err.inner) {
        const errors = {};
        err.inner.forEach(e => { errors[e.path] = e.message; });
        return { valid: false, errors };
      }
      return { valid: false, errors: { [err.path]: err.message } };
    }
  };

  // Validate step and update status
  const validateAndUpdateStepStatus = async (stepIndex, values) => {
    // Photo KYC obligatoire (hors Formik : état local photoKyc).
    if (stepIndex === 0 && !photoKyc) {
      setPhotoKycError(true);
      setStepStatus(prev => ({ ...prev, [stepIndex]: 'has-errors' }));
      return { valid: false, errors: {} };
    }
    // Localisation administrative obligatoire (état local, hors Formik).
    if (stepIndex === 1 && (!idprovince || !idterritoire || !idvillage || !String(adresse_lieu_dit || '').trim())) {
      setIsStep2Submitted(true);
      setStepStatus(prev => ({ ...prev, [stepIndex]: 'has-errors' }));
      return { valid: false, errors: {} };
    }
    try {
      if (stepIndex === 0) await step1Schema.validate(values, { abortEarly: false });
      if (stepIndex === 1) await step2Schema.validate(values, { abortEarly: false });
      if (stepIndex === 2) await step3Schema.validate(values, { abortEarly: false });
      setStepStatus(prev => ({ ...prev, [stepIndex]: 'complete' }));
      return { valid: true, errors: {} };
    } catch (err) {
      const errors = {};
      if (err.inner) {
        err.inner.forEach(e => { errors[e.path] = e.message; });
      } else {
        errors[err.path] = err.message;
      }
      setStepStatus(prev => ({ ...prev, [stepIndex]: 'has-errors' }));
      return { valid: false, errors };
    }
  };

  const handleNextStep = async (values, formikHelpers) => {
    // Mark that user has started navigating
    setHasNavigated(true);

    // For step 1, track submission attempt for conditional error display
    if (step === 0) {
      setIsStep1Submitted(true);
    }
    if (step === 1) {
      setIsStep2Submitted(true);
    }

    const { valid, errors } = await validateAndUpdateStepStatus(step, values);
    if (valid) {
      if (step < STEPS.length - 1) {
        setstep(step + 1);
      } else {
        // Last step - submit
        formikHelpers.handleSubmit();
      }
    } else {
      formikHelpers.setErrors(errors);
      const sansErreurFormik = Object.keys(errors).length === 0;
      setoutput(step === 0 && !photoKyc && sansErreurFormik
        ? "Ajoutez la photo KYC de l'agriculteur avant de continuer."
        : step === 1 && sansErreurFormik
          ? "Complétez la localisation : province, territoire, village et adresse."
          : "Veuillez corriger les erreurs de l'étape actuelle avant de continuer");
    }
  };

  const handlePrevStep = () => {
    if (step > 0) {
      setstep(step - 1);
      setoutput("");
    }
  };

  // Wrapper for handleBlur to track touched fields
  const handleBlurWithTracking = (field) => {
    if (typeof field === 'string') {
      setTouchedFields(prev => ({ ...prev, [field]: true }));
    } else if (field && field.target && field.target.name) {
      setTouchedFields(prev => ({ ...prev, [field.target.name]: true }));
    }
  };

  // Allow clicking on stepper to navigate (free navigation initially)
  const handleStepClick = (targetStep) => {
    if (targetStep === step) return;

    // Allow free navigation before user has engaged with validation
    // After navigation starts, only allow going back or to completed steps
    if (!hasNavigated) {
      setstep(targetStep);
      return;
    }

    // After navigation started, can go back freely or forward to next incomplete step
    if (targetStep < step) {
      setstep(targetStep);
      return;
    }

    // Check if all previous steps are complete
    const canProceed = Array.from({ length: targetStep }, (_, i) => i)
      .every(i => stepStatus[i] === 'complete');

    if (canProceed) {
      setstep(targetStep);
    } else {
      setoutput("Veuillez compléter les étapes précédentes avant d'accéder à cette étape");
    }
  };

  const __handleSubmit = async (values, { resetForm, setErrors }) => {
    const { password, nom, postnom, date_production_d, date_production_m, date_production_y } = values;

    // L'agriculteur a-t-il un téléphone ? (voir helper.enrolementmembre.ts
    // côté backend - même validation répétée ici pour un retour immédiat).
    if (aTelephone && !values.phone) {
      setoutput("Le téléphone personnel est requis (ou répondez \"Non\" à la question du téléphone).");
      setstep(0);
      return;
    }
    if (!aTelephone) {
      if (!lienProche || (lienProche === 'Autre' && !lienProcheAutre) || !nomProche || !telephoneProche) {
        setoutput("Renseignez le lien de parenté, le nom et le téléphone du proche.");
        setstep(0);
        return;
      }
    }

    // Validate ALL steps before final submission
    let firstInvalidStep = -1;
    for (let i = 0; i < STEPS.length; i++) {
      const { valid, errors: stepErrors } = await validateAndUpdateStepStatus(i, values);
      if (!valid) {
        firstInvalidStep = i;
        setErrors(stepErrors);
        break;
      }
    }

    if (firstInvalidStep !== -1) {
      // Navigate to the first invalid step
      setstep(firstInvalidStep);
      setoutput("Veuillez corriger les erreurs dans l'étape " + (firstInvalidStep + 1));
      return;
    }

    // Préparer les données des parcelles pour l'envoi
    const parcellesData = parcelles
      .filter(p => p.superficie_ha && p.culture)
      .map((p, index) => ({
        code_parcelle: p.code_parcelle || `PAR-${String(index + 1).padStart(3, '0')}`,
        superficie_ha: parseFloat(p.superficie_ha) || 0,
        adresse: p.adresse || '',
        culture: p.culture || '',
        culture_libre: p.culture_libre || '',
        gps_latitude: p.gps_latitude ? parseFloat(p.gps_latitude) : null,
        gps_longitude: p.gps_longitude ? parseFloat(p.gps_longitude) : null,
        gps_accuracy: p.gps_accuracy ? parseFloat(p.gps_accuracy) : null,
        gps_captured_at: p.gps_captured_at || null,
        // Contour réel relevé en marchant : le serveur en calcule la surface.
        gps_polygone: Array.isArray(p.gps_polygone) && p.gps_polygone.length >= 3 ? p.gps_polygone : null,
        type_agriculture: p.type_agriculture || '',
        rendement_observe: p.rendement_observe ? parseFloat(p.rendement_observe) : null,
        unite_rendement: p.unite_rendement || 'kg/ha',
        tenure_fonciere: p.tenure_fonciere || '',
        campagne: p.campagne || '',
        annee: p.annee ? parseInt(p.annee) : new Date().getFullYear(),
        statut: p.statut || 'active',
        observations: p.observations || '',
        id_cooperative: idcooperative,
        idvillage_parcelle: p.idvillage_parcelle || '',
        client_uuid: p.client_uuid || null,
      }));

    // Compute derived fields
    const computedSuperficie = parcellesData.reduce((sum, p) => sum + (p.superficie_ha || 0), 0);
    const computedCultures = [...new Set(parcellesData.map(p => p.culture).filter(Boolean))];
    const computedTypesAgriculture = [...new Set(parcellesData.map(p => p.type_agriculture).filter(Boolean))];

    const createEmptyParcelleLocal = (index) => ({
      id: `parcelle_${Date.now()}_${index}`,
      code_parcelle: `PAR-${String(index + 1).padStart(3, '0')}`,
      superficie_ha: '',
      adresse: '',
      culture: '',
      culture_libre: '',
      gps_latitude: '',
      gps_longitude: '',
      gps_accuracy: null,
      gps_captured_at: null,
      type_agriculture: '',
      rendement_observe: '',
      unite_rendement: 'kg/ha',
      tenure_fonciere: '',
      campagne: '',
      annee: new Date().getFullYear().toString(),
      statut: 'active',
      observations: '',
      idvillage_parcelle: '',
      client_uuid: `client_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    });

    // Compute ancienneté from annee_adhesion
    const computedAnciennete = values.annee_adhesion ? Math.max(0, new Date().getFullYear() - values.annee_adhesion) : 0;

    const data = {
      ...values,
      idroles: [4, 5],
      // Pas de mot de passe fixe envoyé ici : le backend génère un code PIN
      // aléatoire et l'envoie par SMS (voir helper.enrolementmembre.ts).
      ...(password ? { password } : {}),
      // Agriculteur sans téléphone personnel (voir helper.enrolementmembre.ts) :
      a_telephone: aTelephone,
      lien_proche: !aTelephone ? lienProche : undefined,
      lien_proche_autre: !aTelephone && lienProche === 'Autre' ? lienProcheAutre : undefined,
      nom_proche: !aTelephone ? nomProche : undefined,
      telephone_proche: !aTelephone ? telephoneProche : undefined,
      date_naiss: String(date_production_d).padStart(2, '0').concat('/').concat(String(date_production_m).padStart(2, '0')).concat('/').concat(String(date_production_y)),
      // Champs KYC étendus
      etat_civil: values.etat_civil,
      taille_menage: values.taille_menage || 1,
      type_piece_identite: values.type_piece_identite,
      numero_piece_identite: values.numero_piece_identite,
      zone_delivrance_piece: values.zone_delivrance_piece, // Nouveau champ
      telephone_mobile_money: values.telephone_mobile_money,
      operateur_mobile_money: values.operateur_mobile_money,
      annee_adhesion: values.annee_adhesion, // Année d'adhésion
      anciennete_cooperative: computedAnciennete, // Ancienneté calculée automatiquement
      // cotisations_cooperative supprimé - géré plus tard lors des paiements
      // Consentement KYC
      consent_kyc: values.consent_kyc || false,
      consent_accepted: values.consent_kyc || false,
      consent_at: values.consent_kyc ? new Date().toISOString() : null,
      consent_timestamp: values.consent_kyc ? new Date().toISOString() : null,
      collecteur_agent_id: values.collecteur_agent_id || null,
      // Client UUID for offline idempotence
      client_uuid: `client_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      // Localisation administrative structurée
      idpays,
      idprovince,
      idterritoire,
      idchefferie,
      idgroupement,
      idvillage,
      adresse_lieu_dit,
      // Parcelles
      parcelles: parcellesData,
      // Champs calculés automatiquement depuis les parcelles
      hectare_cultive: computedSuperficie,
      culturesPhares: computedCultures.length > 0 ? computedCultures : [],
      typeAgriculture: computedTypesAgriculture.length > 0 ? computedTypesAgriculture : [],
    }

    // Multipart : les photos KYC partent en vrais fichiers (téléversées et
    // rangées dans le dossier KYC du membre côté backend) ; les objets et
    // tableaux (idroles, parcelles, ...) sont JSON-stringifiés.
    let fd;
    try {
      fd = new FormData();
      Object.entries(data).forEach(([k, v]) => {
        if (v === undefined || v === null || v === '') return;
        if (['photo_kyc', 'photo_carte_identite', 'password_confirm'].includes(k)) return;
        fd.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
      });
      await joindrePhoto(fd, 'photo_kyc', photoKyc);
      await joindrePhoto(fd, 'photo_carte_identite', photoCarteIdentite);
    } catch (e) {
      setoutput("Impossible de lire la photo. Reprenez-la puis réessayez.");
      return;
    }

    setisloading(true)
    onRunExternalRQST({
      url: '/users/user/register',
      data: fd,
      method: "POST",
    }, (err, done) => {
      console.log('====================================');
      console.log(done, err);
      console.log('====================================');
      setisloading(false);

      // Check for local dev mode and network errors
      const isLocalDev = isLocalDevMode();
      const isNetError = isNetworkError(err) || err?.isNetworkError === true;

      if (done) {
        const { status, data, message } = done;
        if (status === 200) {
          Snackbar.show({
            text: aTelephone
              ? "Membre enregistré ! Son code PIN de connexion a été envoyé par SMS."
              : "Membre enregistré ! Son code PIN de connexion a été envoyé par SMS au proche renseigné.",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.successColor
          });
          resetForm()
          // Reset local state
          setPhotoKyc(null)
          setPhotoCarteIdentite(null)
          setParcelles([createEmptyParcelleLocal(0)])
          setIdpays('')
          setIdprovince('')
          setIdterritoire('')
          setIdchefferie('')
          setIdgroupement('')
          setIdvillage('')
          setAdresseLieuDit('')
          setATelephone(true)
          setLienProche('')
          setLienProcheAutre('')
          setNomProche('')
          setTelephoneProche('')
          setIsStep2Submitted(false)
          setstep(0)
        } else {
          const motif = typeof data === 'string' && data.trim() ? data
            : Array.isArray(data) && data[0]?.msg ? data.map(e => e.msg).filter(m => m !== 'Invalid value').join(' · ')
              : message;
          setoutput(motif || "Erreur d'enregistrement, réessayez plus tard");
          Snackbar.show({
            text: motif || "Erreur d'enregistrement, réessayez plus tard",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.dangerColor
          });
        }
      } else {
        // Network error or other failure
        if (isLocalDev && isNetError) {
          console.log('[Addmember] Local dev mode with network error (ECONNREFUSED), showing offline message');
          Snackbar.show({
            text: "Serveur injoignable : le membre n'a PAS été enregistré. Vos saisies sont conservées, réessayez.",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.warningColor
          });
          // Aucune file hors-ligne n'existe : on garde le formulaire rempli
          // (avant : formulaire vidé et faux message « enregistré localement »).
          setoutput("Serveur injoignable : le membre n'a pas été enregistré. Réessayez.");
        } else {
          Snackbar.show({
            text: "Erreur d'enregistrement, réessayez plus tard",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.dangerColor
          });
        }
      }
    })
  }

  // Multi-appartenance : identifie un agriculteur déjà enregistré ailleurs
  // par carte (scan QR) ou téléphone (repli manuel), SANS jamais exposer
  // ses données financières/stock/production - voir /members/identite.
  const __onRechercherIdentite = ({ carte, phone }) => {
    setisloading(true);
    setRechercheError('');
    setIdentiteTrouvee(null);
    const qs = carte ? `carte=${encodeURIComponent(carte)}` : `phone=${encodeURIComponent(phone)}`;
    onRunExternalRQST({
      method: "GET",
      url: `/members/identite?${qs}`
    }, (err, done) => {
      setisloading(false);
      if (done && done.status === 200) {
        setIdentiteTrouvee(done.data);
      } else {
        setIdentiteTrouvee(null);
        setRechercheError((done && done.data && done.data.message) || "Agriculteur introuvable. Vérifiez la carte ou le numéro.");
      }
    });
  };

  const __onCarteScannee = ({ data }) => {
    setShowScanner(false);
    __onRechercherIdentite({ carte: data });
  };

  // Bouton "Ajouter comme notre nouveau membre" : rattache l'agriculteur
  // identifié ci-dessus à la coopérative courante comme membre SECONDAIRE,
  // sans jamais recréer son profil (voir /members/attacher - backend).
  const __onAttacherMembre = () => {
    if (!identiteTrouvee || identiteTrouvee.deja_membre_ici) return;
    setIsAttaching(true);
    onRunExternalRQST({
      method: "POST",
      url: `/members/attacher`,
      data: { id_user: identiteTrouvee.id }
    }, (err, done) => {
      setIsAttaching(false);
      if (done && done.status === 200) {
        Snackbar.show({
          text: `${identiteTrouvee.nom} ${identiteTrouvee.postnom || ''} a bien été ajouté(e) comme nouveau membre.`,
          duration: Snackbar.LENGTH_LONG,
          backgroundColor: Colors.successColor
        });
        setIdentiteTrouvee({ ...identiteTrouvee, deja_membre_ici: true });
      } else {
        Snackbar.show({
          text: (done && done.data && done.data.message) || "Erreur lors du rattachement de ce membre.",
          duration: Snackbar.LENGTH_LONG,
          backgroundColor: Colors.dangerColor
        });
      }
    });
  };

  // Référentiel chargé en arrière-plan : ne bloque pas le formulaire
  // (isloading est réservé à l'enregistrement / la recherche).
  const __onLoadVillages = async () => {
    onRunExternalRQST({
      method: "GET",
      url: `/villages/list`
    }, (err, done) => {
      const isLocalDev = isLocalDevMode();
      const isNetError = isNetworkError(err) || err?.isNetworkError === true;

      if (done) {
        const { status, message, data } = done;
        if (status === 200) {
          const { rows } = data;
          setvillages(rows)
        } else {
          setvillages([])
          if (!isLocalDev || !isNetError) {
            Snackbar.show({
              text: "Erreur de chargement veuillez réessayez encore",
              duration: Snackbar.LENGTH_LONG,
              backgroundColor: Colors.dangerColor
            });
          } else {
            console.log('[Addmember] Local dev mode with network error (villages), silently using empty list');
          }
        }
      } else {
        setvillages([])
        if (!isLocalDev || !isNetError) {
          Snackbar.show({
            text: "Erreur de chargement veuillez réessayez encore",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.dangerColor
          });
        } else {
          console.log('[Addmember] Local dev mode with network error (villages ECONNREFUSED), silently using empty list');
        }
      }
    })
  }

  React.useEffect(() => {
    __onLoadVillages()
  }, [])

  // Helper component for responsive field row
  const ResponsiveFieldRow = ({ children, style, ...props }) => (
    <View style={[fieldRow, useTwoColumns ? { flexDirection: 'row', gap: Spacing.md } : { flexDirection: 'column', gap: 0 }, style]} {...props}>
      {children}
    </View>
  );

  // Helper for field row item (half width on desktop/tablet)
  const FieldRowItem = ({ children, style, ...props }) => (
    <View style={[fieldRowItem, useTwoColumns ? { flex: 1, minWidth: 0 } : { width: '100%' }, style]} {...props}>
      {children}
    </View>
  );

  // Step indicator component with status visualization
  // Indicateur d'étapes : barre de progression + étapes cliquables
  // (même règle d'accès que précédemment via handleStepClick).
  const StepIndicator = () => {
    const courant = STEPS[step] || STEPS[0];
    const pct = ((step + 1) / STEPS.length) * 100;
    return (
      <View style={styles.stepperCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.stepperKicker}>Étape {step + 1} sur {STEPS.length}</Text>
            <Text style={styles.stepperTitle}>{courant.title}</Text>
            <Text style={styles.stepperSubtitle}>{courant.subtitle}</Text>
          </View>
          <View style={styles.stepperBadge}>
            <Text style={styles.stepperBadgeText}>{Math.round(pct)}%</Text>
          </View>
        </View>
        <View style={styles.stepperTrack}>
          <View style={[styles.stepperFill, { width: `${pct}%` }]} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
          {STEPS.map((s, index) => {
            const actif = index === step;
            const fini = stepStatus[index] === 'complete' && !actif;
            const erreur = hasNavigated && stepStatus[index] === 'has-errors' && !actif;
            const bloque = hasNavigated && index > step && !Array.from({ length: index }, (_, k) => k).every(k => stepStatus[k] === 'complete');
            const couleur = actif ? UI.vert : erreur ? '#D92D20' : fini ? UI.vert : UI.soft;
            return (
              <TouchableOpacity key={s.key} onPress={() => handleStepClick(index)} disabled={bloque} activeOpacity={0.8}
                style={[styles.stepPill, actif && styles.stepPillActive, erreur && styles.stepPillError, bloque && { opacity: 0.55 }]}>
                <View style={[styles.stepDot, { backgroundColor: actif ? UI.vert : fini ? '#E3F3EA' : erreur ? '#FDECEA' : '#EEF2F0' }]}>
                  {fini ? <SafeIcon IconComponent={Ionicons} name="checkmark" size={13} color={UI.vert} />
                    : erreur ? <SafeIcon IconComponent={Ionicons} name="alert" size={13} color="#D92D20" />
                    : <Text style={{ fontFamily: 'mons', fontSize: 11, lineHeight: 14, color: actif ? '#FFFFFF' : UI.muted }}>{index + 1}</Text>}
                </View>
                {isMobile ? null : <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: actif ? 'mons-b' : 'mons-a', fontSize: 12, lineHeight: 16, color: couleur }}>{s.title}</Text>}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  };

  // Step 1: Informations personnelles
  const renderStep1 = ({ handleChange, handleBlur, handleSubmit, values, errors, setFieldValue, setFieldTouched }) => (
    <>
      {/* Photo KYC */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardIconBox}><SafeIcon IconComponent={Ionicons} name="camera-outline" size={20} color={UI.vert} /></View>
          <View style={styles.cardTitleContainer}>
            <Text style={styles.cardTitle}>Photo KYC</Text>
            <Text style={styles.cardSubtitle}>Photo d'identité de l'agriculteur</Text>
          </View>
        </View>
        <View style={styles.cardContent}>
          <View style={{ alignItems: 'center' }}>
            <KYCPhotoPicker
              photoUri={photoKyc}
              onPhotoChange={(uri) => { setPhotoKyc(uri); if (uri) setPhotoKycError(false); }}
              onPhotoRemove={() => setPhotoKyc(null)}
              disabled={isloading}
              label="Photo de l'agriculteur *"
              placeholder="Appuyez pour prendre une photo ou choisir depuis la galerie"
              maxWidth={isMobile ? '100%' : 200}
              maxHeight={isMobile ? 200 : 250}
              allowCamera={true}
              allowGallery={true}
              aspectRatio={[3, 4]}
              quality={0.85}
            />
            {photoKycError && !photoKyc ? (
              <Text style={[styles.inputErrorText, { textAlign: 'center', marginTop: 8 }]}>La photo KYC de l'agriculteur est obligatoire.</Text>
            ) : null}
          </View>
        </View>
      </View>

      {/* Identité & État civil */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardIconBox}><SafeIcon IconComponent={Ionicons} name="id-card-outline" size={20} color={UI.vert} /></View>
          <View style={styles.cardTitleContainer}>
            <Text style={styles.cardTitle}>Identité & État civil</Text>
            <Text style={styles.cardSubtitle}>Informations personnelles et dossier KYC</Text>
          </View>
        </View>
        <View style={styles.cardContent}>
          <ResponsiveFieldRow>
            <FieldRowItem>
              <View style={fieldGroup}>
                <Text style={[inputLabel, { fontSize: labelFontSize }]}>Nom <Text style={{ color: Colors.danger.main }}>*</Text></Text>
                <TextInput
                  placeholderTextColor={Colors.text.placeholder}
                  value={values.nom}
                  placeholder='Ex: Kabila'
                  maxLength={50}
                  keyboardType={"default"}
                  inputMode="text"
                  autoCapitalize="words"
                  onChangeText={(t) => handleChange('nom')(`${t}`)}
                  style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", height: inputHeight, fontSize: inputFontSize }]}
                />
              </View>
              {(isStep1Submitted || touchedFields.nom) && errors.nom && <Text style={[inputErrorText, { fontSize: Typography.fontSize.xs, marginTop: Spacing.xs }]}>{errors.nom}</Text>}
            </FieldRowItem>

            <FieldRowItem>
              <View style={fieldGroup}>
                <Text style={[inputLabel, { fontSize: labelFontSize }]}>Postnom <Text style={{ color: Colors.danger.main }}>*</Text></Text>
                <TextInput
                  placeholderTextColor={Colors.text.placeholder}
                  value={values.postnom}
                  placeholder='Ex: Mukendi'
                  maxLength={50}
                  keyboardType={"default"}
                  inputMode="text"
                  autoCapitalize="words"
                  onChangeText={(t) => handleChange('postnom')(`${t}`)}
                  style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", height: inputHeight, fontSize: inputFontSize }]}
                />
              </View>
              {(isStep1Submitted || touchedFields.postnom) && errors.postnom && <Text style={[inputErrorText, { fontSize: Typography.fontSize.xs, marginTop: Spacing.xs }]}>{errors.postnom}</Text>}
            </FieldRowItem>
          </ResponsiveFieldRow>

          <View style={fieldGroup}>
            <Text style={[inputLabel, { fontSize: labelFontSize }]}>Prénom</Text>
            <TextInput
              placeholderTextColor={Colors.text.placeholder}
              value={values.prenom}
              placeholder='Prénom'
              maxLength={50}
              keyboardType={"default"}
              inputMode="text"
              autoCapitalize="words"
              onChangeText={(t) => handleChange('prenom')(`${t}`)}
              style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", height: inputHeight, fontSize: inputFontSize }]}
            />
          </View>

          <ResponsiveFieldRow>
            <FieldRowItem>
              <View style={fieldGroup}>
                <Text style={[inputLabel, { fontSize: labelFontSize }]}>Sexe <Text style={{ color: Colors.danger.main }}>*</Text></Text>
                <View style={{ width: '100%' }}>
                  <View style={{ width: '100%' }}>
                    <CustomDropdown
                      data={[...genders]}
                      value={values.genre}
                      onChange={(val) => { setFieldValue('genre', val); setFieldTouched('genre', true); }}
                      onBlur={() => handleBlurWithTracking('genre')}
                      placeholder="Sélectionner le sexe"
                      itemKey="id"
                      itemLabel="label"
                      inputHeight={inputHeight}
                      inputFontSize={inputFontSize}
                      labelFontSize={labelFontSize}
                      required
                      disabled={isloading}
                      showError={!!(isStep1Submitted || touchedFields.genre)}
                    />
                  </View>
                </View>
              </View>
            </FieldRowItem>

            <FieldRowItem>
              <View style={fieldGroup}>
                <Text style={[inputLabel, { fontSize: labelFontSize }]}>État civil</Text>
                <View style={{ width: '100%' }}>
                  <View style={{ width: '100%' }}>
                    <CustomDropdown
                      data={[...MARITAL_STATUSES]}
                      value={values.etat_civil}
                      onChange={(val) => { setFieldValue('etat_civil', val); setFieldTouched('etat_civil', true); }}
                      onBlur={() => handleBlurWithTracking('etat_civil')}
                      placeholder="Sélectionner l'état civil"
                      itemKey="id"
                      itemLabel="label"
                      inputHeight={inputHeight}
                      inputFontSize={inputFontSize}
                      labelFontSize={labelFontSize}
                      required={false}
                      disabled={isloading}
                    />
                  </View>
                </View>
              </View>
            </FieldRowItem>
          </ResponsiveFieldRow>

          <ResponsiveFieldRow>
            <FieldRowItem>
              <View style={fieldGroup}>
                <Text style={[inputLabel, { fontSize: labelFontSize }]}>Taille du ménage</Text>
                <TextInput
                  placeholderTextColor={Colors.text.placeholder}
                  value={values.taille_menage}
                  placeholder='1'
                  maxLength={2}
                  keyboardType={"numeric"}
                  onChangeText={(t) => handleChange('taille_menage')(`${t}`)}
                  style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", height: inputHeight, fontSize: inputFontSize }]}
                />
              </View>
            </FieldRowItem>

            <FieldRowItem>
              <View style={fieldGroup}>
                <Text style={[inputLabel, { fontSize: labelFontSize }]}>Date de naissance <Text style={{ color: Colors.danger.main }}>*</Text></Text>
                <View style={fieldRow}>
                  <View style={[fieldRowItem, { flex: 1 }]}>
                    <View style={fieldGroup}>
                      <TextInput
                        placeholderTextColor={Colors.text.placeholder}
                        placeholder='JJ'
                        maxLength={2}
                        keyboardType={"numeric"}
                        onChangeText={(t) => handleChange('date_production_d')(`${t}`)}
                        style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", height: inputHeight, fontSize: inputFontSize, textAlign: 'center' }]}
                      />
                    </View>
                    {(isStep1Submitted || touchedFields.date_production_d) && errors.date_production_d && <Text style={[inputErrorText, { fontSize: Typography.fontSize.xs, marginTop: Spacing.xs }]}>{errors.date_production_d}</Text>}
                  </View>
                  <View style={[fieldRowItem, { flex: 1 }]}>
                    <View style={fieldGroup}>
                      <TextInput
                        placeholderTextColor={Colors.text.placeholder}
                        placeholder='MM'
                        maxLength={2}
                        keyboardType={"numeric"}
                        onChangeText={(t) => handleChange('date_production_m')(`${t}`)}
                        style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", height: inputHeight, fontSize: inputFontSize, textAlign: 'center' }]}
                      />
                    </View>
                    {(isStep1Submitted || touchedFields.date_production_m) && errors.date_production_m && <Text style={[inputErrorText, { fontSize: Typography.fontSize.xs, marginTop: Spacing.xs }]}>{errors.date_production_m}</Text>}
                  </View>
                  <View style={[fieldRowItem, { flex: 1 }]}>
                    <View style={fieldGroup}>
                      <TextInput
                        placeholderTextColor={Colors.text.placeholder}
                        placeholder={`AAAA`}
                        maxLength={4}
                        keyboardType={"numeric"}
                        onChangeText={(t) => handleChange('date_production_y')(`${t}`)}
                        style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", height: inputHeight, fontSize: inputFontSize, textAlign: 'center' }]}
                      />
                    </View>
                    {(isStep1Submitted || touchedFields.date_production_y) && errors.date_production_y && <Text style={[inputErrorText, { fontSize: Typography.fontSize.xs, marginTop: Spacing.xs }]}>{errors.date_production_y}</Text>}
                  </View>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginTop: Spacing.xs }}>
                  <Text style={[inputLabel, { fontSize: labelFontSize, color: Colors.text.placeholder }]}>Jour</Text>
                  <Text style={[inputLabel, { fontSize: labelFontSize, color: Colors.text.placeholder }]}>Mois</Text>
                  <Text style={[inputLabel, { fontSize: labelFontSize, color: Colors.text.placeholder }]}>Année</Text>
                </View>
              </View>
            </FieldRowItem>
          </ResponsiveFieldRow>
        </View>
      </View>

      {/* Pièce d'identité + Photo carte */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardIconBox}><SafeIcon IconComponent={Ionicons} name="shield-outline" size={20} color={UI.vert} /></View>
          <View style={styles.cardTitleContainer}>
            <Text style={styles.cardTitle}>Pièce d'identité & Photo</Text>
            <Text style={styles.cardSubtitle}>Type, numéro, zone de délivrance et photo recto/verso</Text>
          </View>
        </View>
        <View style={styles.cardContent}>
          <ResponsiveFieldRow>
            <FieldRowItem>
              <View style={fieldGroup}>
                <Text style={[inputLabel, { fontSize: labelFontSize }]}>Type de pièce</Text>
                <View style={{ width: '100%' }}>
                  <View style={{ width: '100%' }}>
                    <CustomDropdown
                      data={[...ID_DOCUMENT_TYPES]}
                      value={values.type_piece_identite}
                      onChange={(val) => { setFieldValue('type_piece_identite', val); setFieldTouched('type_piece_identite', true); }}
                      onBlur={() => handleBlurWithTracking('type_piece_identite')}
                      placeholder="Sélectionner le type de pièce"
                      itemKey="id"
                      itemLabel="label"
                      inputHeight={inputHeight}
                      inputFontSize={inputFontSize}
                      labelFontSize={labelFontSize}
                      required={false}
                      disabled={isloading}
                    />
                  </View>
                </View>
              </View>
            </FieldRowItem>

            <FieldRowItem>
              <View style={fieldGroup}>
                <Text style={[inputLabel, { fontSize: labelFontSize }]}>Numéro de pièce</Text>
                <TextInput
                  placeholderTextColor={Colors.text.placeholder}
                  value={values.numero_piece_identite}
                  placeholder='Ex: 123456789'
                  maxLength={50}
                  keyboardType={"default"}
                  autoCapitalize="characters"
                  onChangeText={(t) => handleChange('numero_piece_identite')(`${t}`)}
                  style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", height: inputHeight, fontSize: inputFontSize }]}
                />
              </View>
            </FieldRowItem>
          </ResponsiveFieldRow>

          {/* Zone de délivrance - nouveau champ */}
          <View style={fieldGroup}>
            <Text style={[inputLabel, { fontSize: labelFontSize }]}>Zone de délivrance / Zone liée au numéro <Text style={{ color: Colors.text.placeholder, fontFamily: Typography.fontFamily.regular }}> (optionnel)</Text></Text>
            <TextInput
              placeholderTextColor={Colors.text.placeholder}
              value={values.zone_delivrance_piece}
              placeholder='Ex: Kinshasa, Goma, Zone urbaine...'
              maxLength={100}
              keyboardType={"default"}
              autoCapitalize="words"
              onChangeText={(t) => handleChange('zone_delivrance_piece')(`${t}`)}
              style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", height: inputHeight, fontSize: inputFontSize }]}
            />
          </View>

          {/* Photo carte d'identité */}
          <View style={{ marginTop: Spacing.md }}>
            <Text style={[inputLabel, { fontSize: labelFontSize }]}>Photo de la carte d'identité (recto/verso) <Text style={{ color: Colors.text.placeholder, fontFamily: Typography.fontFamily.regular }}> (optionnel)</Text></Text>
            <View style={{ alignItems: 'center', marginTop: Spacing.sm }}>
              <KYCPhotoPicker
                photoUri={photoCarteIdentite}
                onPhotoChange={setPhotoCarteIdentite}
                onPhotoRemove={() => setPhotoCarteIdentite(null)}
                disabled={isloading}
                label="Photo de la carte d'identité"
                placeholder="Appuyez pour prendre une photo ou choisir depuis la galerie"
                maxWidth={isMobile ? '100%' : 200}
                maxHeight={isMobile ? 200 : 250}
                allowCamera={true}
                allowGallery={true}
                aspectRatio={[1, 1]}
                quality={0.85}
              />
            </View>
          </View>
        </View>
      </View>

      {/* Contact & Mobile Money */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardIconBox}><SafeIcon IconComponent={Ionicons} name="call-outline" size={20} color={UI.vert} /></View>
          <View style={styles.cardTitleContainer}>
            <Text style={styles.cardTitle}>Contact & Mobile Money</Text>
            <Text style={styles.cardSubtitle}>Téléphone, email et informations de paiement mobile</Text>
          </View>
        </View>
        <View style={styles.cardContent}>
          <View style={fieldGroup}>
            <Text style={[inputLabel, { fontSize: labelFontSize }]}>L'agriculteur a-t-il un téléphone ? <Text style={{ color: Colors.danger.main }}>*</Text></Text>
            <View style={{ flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs }}>
              <TouchableOpacity
                onPress={() => setATelephone(true)}
                style={[aTelephone ? styles.modeButtonActive : styles.modeButtonInactive, { flex: 1, paddingVertical: Spacing.sm, alignItems: 'center' }]}
              >
                <Text style={aTelephone ? styles.modeButtonTextActive : styles.modeButtonTextInactive}>Oui</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setATelephone(false)}
                style={[!aTelephone ? styles.modeButtonActive : styles.modeButtonInactive, { flex: 1, paddingVertical: Spacing.sm, alignItems: 'center' }]}
              >
                <Text style={!aTelephone ? styles.modeButtonTextActive : styles.modeButtonTextInactive}>Non</Text>
              </TouchableOpacity>
            </View>
          </View>

          {!aTelephone && (
            <View style={{ padding: Spacing.sm, backgroundColor: Colors.surface.primary, borderRadius: BorderRadius.md, marginBottom: Spacing.md }}>
              <Text style={[inputLabel, { fontSize: labelFontSize }]}>Lien de parenté/proximité du proche <Text style={{ color: Colors.danger.main }}>*</Text></Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, marginTop: Spacing.xs, marginBottom: Spacing.sm }}>
                {LIENS_PROCHE.map((lien) => (
                  <TouchableOpacity
                    key={lien}
                    onPress={() => setLienProche(lien)}
                    style={{
                      paddingVertical: 6, paddingHorizontal: 10, borderRadius: 14,
                      backgroundColor: lienProche === lien ? Colors.primary[500] : Colors.surface.secondary || '#eee',
                    }}
                  >
                    <Text style={{ fontFamily: Typography.fontFamily.medium, fontSize: 12, color: lienProche === lien ? Colors.whiteColor : Colors.primary[500] }}>{lien}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {lienProche === 'Autre' && (
                <TextInput
                  placeholderTextColor={Colors.text.placeholder}
                  value={lienProcheAutre}
                  onChangeText={setLienProcheAutre}
                  placeholder="Précisez le lien"
                  maxLength={100}
                  style={[input, { fontFamily: Typography.fontFamily.regular, width: '100%', height: inputHeight, fontSize: inputFontSize, marginBottom: Spacing.sm }]}
                />
              )}
              <Text style={[inputLabel, { fontSize: labelFontSize }]}>Nom complet du proche <Text style={{ color: Colors.danger.main }}>*</Text></Text>
              <TextInput
                placeholderTextColor={Colors.text.placeholder}
                value={nomProche}
                onChangeText={setNomProche}
                placeholder="Nom complet"
                maxLength={150}
                style={[input, { fontFamily: Typography.fontFamily.regular, width: '100%', height: inputHeight, fontSize: inputFontSize, marginVertical: Spacing.xs }]}
              />
              <Text style={[inputLabel, { fontSize: labelFontSize }]}>Téléphone du proche <Text style={{ color: Colors.danger.main }}>*</Text></Text>
              <TextInput
                placeholderTextColor={Colors.text.placeholder}
                value={telephoneProche}
                onChangeText={setTelephoneProche}
                placeholder="+243 81 23 45 67"
                maxLength={50}
                keyboardType="number-pad"
                style={[input, { fontFamily: Typography.fontFamily.regular, width: '100%', height: inputHeight, fontSize: inputFontSize, marginTop: Spacing.xs }]}
              />
              <Text style={{ fontFamily: Typography.fontFamily.regular, fontSize: 11, color: Colors.text.tertiary, marginTop: Spacing.sm }}>
                Le code PIN de connexion sera envoyé par SMS à ce numéro.
              </Text>
            </View>
          )}

          <ResponsiveFieldRow>
            <FieldRowItem>
              <View style={fieldGroup}>
                <Text style={[inputLabel, { fontSize: labelFontSize }]}>Téléphone personnel {aTelephone ? <Text style={{ color: Colors.danger.main }}>*</Text> : <Text style={{ color: Colors.text.placeholder, fontFamily: Typography.fontFamily.regular }}> (sans objet)</Text>}</Text>
                <TextInput
                  placeholderTextColor={Colors.text.placeholder}
                  value={values.phone}
                  placeholder='+243 81 23 45 67'
                  maxLength={50}
                  keyboardType={"number-pad"}
                  editable={aTelephone}
                  onChangeText={(t) => handleChange('phone')(`${t}`)}
                  style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", height: inputHeight, fontSize: inputFontSize, opacity: aTelephone ? 1 : 0.5 }]}
                />
                {(isStep1Submitted || touchedFields.phone) && errors.phone && <Text style={[inputErrorText, { fontSize: Typography.fontSize.xs, marginTop: Spacing.xs }]}>{errors.phone}</Text>}
              </View>
            </FieldRowItem>

            <FieldRowItem>
              <View style={fieldGroup}>
                <Text style={[inputLabel, { fontSize: labelFontSize }]}>Email</Text>
                <TextInput
                  placeholderTextColor={Colors.text.placeholder}
                  value={values.email}
                  placeholder='email@exemple.com'
                  maxLength={50}
                  keyboardType={"email-address"}
                  autoCapitalize="none"
                  autoComplete="email"
                  onChangeText={(t) => handleChange('email')(`${t}`)}
                  style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", height: inputHeight, fontSize: inputFontSize }]}
                />
                {(isStep1Submitted || touchedFields.email) && errors.email && <Text style={[inputErrorText, { fontSize: Typography.fontSize.xs, marginTop: Spacing.xs }]}>{errors.email}</Text>}
              </View>
            </FieldRowItem>
          </ResponsiveFieldRow>

          <View style={fieldGroup}>
            <Text style={[inputLabel, { fontSize: labelFontSize }]}>Mobile Money <Text style={{ color: Colors.text.placeholder, fontFamily: Typography.fontFamily.regular }}> (optionnel)</Text></Text>
            <ResponsiveFieldRow>
              <FieldRowItem>
                <View style={fieldGroup}>
                  <TextInput
                    placeholderTextColor={Colors.text.placeholder}
                    value={values.telephone_mobile_money}
                    placeholder='Téléphone Mobile Money'
                    maxLength={50}
                    keyboardType={"number-pad"}
                    onChangeText={(t) => handleChange('telephone_mobile_money')(`${t}`)}
                    style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", height: inputHeight, fontSize: inputFontSize }]}
                  />
                </View>
              </FieldRowItem>
              <FieldRowItem>
                <View style={fieldGroup}>
                  <Text style={[inputLabel, { fontSize: labelFontSize }]}>Opérateur</Text>
                  <View style={{ width: '100%' }}>
                    <View style={{ width: '100%' }}>
                      <CustomDropdown
                        data={[...MOBILE_MONEY_OPERATORS]}
                        value={values.operateur_mobile_money}
                        onChange={(val) => { setFieldValue('operateur_mobile_money', val); setFieldTouched('operateur_mobile_money', true); }}
                        onBlur={() => handleBlurWithTracking('operateur_mobile_money')}
                        placeholder="Sélectionner l'opérateur"
                        itemKey="id"
                        itemLabel="label"
                        inputHeight={inputHeight}
                        inputFontSize={inputFontSize}
                        labelFontSize={labelFontSize}
                        required={false}
                        disabled={isloading}
                      />
                    </View>
                  </View>
                </View>
              </FieldRowItem>
            </ResponsiveFieldRow>
          </View>
        </View>
      </View>

      {/* Consentement KYC */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardIconBox}><SafeIcon IconComponent={Ionicons} name="document-text-outline" size={20} color={UI.vert} /></View>
          <View style={styles.cardTitleContainer}>
            <Text style={styles.cardTitle}>Consentement & KYC</Text>
            <Text style={styles.cardSubtitle}>Autorisation de traitement des données personnelles</Text>
          </View>
        </View>
        <View style={styles.cardContent}>
          <View style={fieldGroup}>
            <Pressable
              onPress={() => setFieldValue('consent_kyc', !values.consent_kyc)}
              style={({ pressed }) => [
                {
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  marginBottom: Spacing.sm,
                  // Web cursor pointer
                  ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
                },
                pressed && { opacity: 0.85 },
              ]}
              android_ripple={{ color: Colors.primary[200] }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: values.consent_kyc }}
              accessibilityLabel="Consentement au traitement des données personnelles"
            >
              {/* Checkbox visual - now part of the pressable area */}
              <View style={{ width: 24, height: 24, marginRight: Spacing.sm, marginTop: 2, flexShrink: 0 }}>
                <View style={{
                  width: 20,
                  height: 20,
                  borderWidth: 2,
                  borderColor: values.consent_kyc ? Colors.primary[500] : Colors.border.main,
                  borderRadius: BorderRadius.sm,
                  backgroundColor: values.consent_kyc ? Colors.primary[500] : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                  // Pressed state visual feedback
                  opacity: values.consent_kyc ? 1 : 1,
                }}>
                  {values.consent_kyc && (
                    <Ionicons name="checkmark" size={14} color={Colors.whiteColor} />
                  )}
                </View>
              </View>
              {/* Label text - now also part of the pressable area */}
              <Text style={{ fontFamily: Typography.fontFamily.regular, fontSize: Typography.fontSize.sm, color: Colors.text.primary, lineHeight: 20, flex: 1 }}>
                J'autorise la collecte et le traitement de mes données personnelles (identité, localisation, parcelles agricoles, photos KYC) ainsi que mes <Text style={{ fontFamily: Typography.fontFamily.bold }}>informations de vente, de produits et autres informations utiles</Text> par <Text style={{ fontFamily: Typography.fontFamily.bold }}>KivuGreen</Text> et <Text style={{ fontFamily: Typography.fontFamily.bold }}>Hewagri</Text>, ainsi que leur partage avec des partenaires autorisés (coopératives, institutions financières, fournisseurs d'intrants, acheteurs et partenaires de programmes agricoles) pour le suivi agricole, l'accès aux intrants/marchés et les services associés, conformément à la législation en vigueur en RDC. En cochant cette case, vous acceptez aussi les{' '}
                <Text
                  style={{
                    color: Colors.primary[500],
                    textDecorationLine: 'underline',
                    fontFamily: Typography.fontFamily.bold,
                  }}
                  onPress={(e) => {
                    e.stopPropagation();
                    setShowTermsModal(true);
                  }}
                  accessibilityRole="link"
                  accessibilityLabel="Lire les Conditions d'utilisation"
                >
                  Conditions d'utilisation
                </Text>
                {' '}de cette application.
              </Text>
            </Pressable>
            {(isStep1Submitted || touchedFields.consent_kyc) && errors.consent_kyc && (
              <Text style={[inputErrorText, { fontSize: Typography.fontSize.xs, marginTop: Spacing.xs, color: Colors.danger.main }]}>{errors.consent_kyc}</Text>
            )}
          </View>
        </View>
      </View>

      {/* Terms of Use Modal */}
      <Modal
        visible={showTermsModal}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setShowTermsModal(false)}
      >
        <View style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
          {/* Modal Header - Modern with badge */}
          <View style={{
            paddingHorizontal: 20,
            paddingTop: 16,
            paddingBottom: 12,
            backgroundColor: '#FFFFFF',
            borderBottomWidth: 1,
            borderBottomColor: '#E5E7EB',
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            <View style={{ flex: 1 }}>
              <View style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                marginBottom: 4,
              }}>
                <View style={{
                  backgroundColor: '#ECFDF5',
                  borderRadius: 999,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                }}>
                  <Text style={{
                    fontFamily: Typography.fontFamily.bold,
                    fontSize: 11,
                    color: '#15803D',
                    letterSpacing: 0.3,
                    textTransform: 'uppercase',
                  }}>
                    Conditions
                  </Text>
                </View>
              </View>
              <Text style={{
                fontFamily: Typography.fontFamily.bold,
                fontSize: 20,
                color: '#111827',
                lineHeight: 26,
              }}>
                Conditions d'utilisation
              </Text>
              <Text style={{
                fontFamily: Typography.fontFamily.regular,
                fontSize: 13,
                color: '#6B7280',
                marginTop: 2,
              }}>
                Hewagri & KivuGreen — RDC
              </Text>
            </View>
            <Pressable
              onPress={() => setShowTermsModal(false)}
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#F3F4F6',
                ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
              }}
              android_ripple={{ color: '#D1D5DB' }}
              accessibilityLabel="Fermer la modale"
            >
              <Ionicons name="close-outline" size={22} color='#374151' />
            </Pressable>
          </View>

          {/* Modal Content - Scrollable with centered max-width container */}
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingVertical: 16,
              paddingBottom: 100,
              alignItems: 'center',
            }}
            showsVerticalScrollIndicator={false}
          >
            <View style={{
              width: '100%',
              maxWidth: 760,
              backgroundColor: '#FFFFFF',
              borderRadius: 16,
              padding: 20,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.06,
              shadowRadius: 12,
              elevation: 3,
            }}>
              {/* Section 1 */}
              <View style={{ marginBottom: 20 }}>
                <Text style={{
                  fontFamily: Typography.fontFamily.bold,
                  fontSize: 14,
                  color: '#15803D',
                  marginBottom: 8,
                  lineHeight: 21,
                }}>
                  1. Utilisation de la plateforme
                </Text>
                <Text style={{
                  fontFamily: Typography.fontFamily.regular,
                  fontSize: 13,
                  color: '#4B5563',
                  lineHeight: 21,
                }}>
                  L'application Hewagri / KivuGreen est une plateforme de gestion agricole destinée aux coopératives, agriculteurs, acheteurs et partenaires. L'utilisateur s'engage à utiliser la plateforme de manière licite, conformément aux lois en vigueur en République Démocratique du Congo, et à ne pas porter atteinte aux droits des tiers.
                </Text>
              </View>

              {/* Section 2 */}
              <View style={{ marginBottom: 20 }}>
                <Text style={{
                  fontFamily: Typography.fontFamily.bold,
                  fontSize: 14,
                  color: '#15803D',
                  marginBottom: 8,
                  lineHeight: 21,
                }}>
                  2. Données personnelles et KYC
                </Text>
                <Text style={{
                  fontFamily: Typography.fontFamily.regular,
                  fontSize: 13,
                  color: '#4B5563',
                  lineHeight: 21,
                }}>
                  En acceptant ces conditions, vous autorisez la collecte, le traitement et la conservation de vos données personnelles : identité (nom, postnom, prénom, sexe, état civil), coordonnées (téléphone, email), photos KYC, pièce d'identité, et localisation administrative (province, territoire, village). Ces données sont nécessaires à votre identification, à la gestion de votre dossier agricole et à la conformité réglementaire (KYC).
                </Text>
              </View>

              {/* Section 3 */}
              <View style={{ marginBottom: 20 }}>
                <Text style={{
                  fontFamily: Typography.fontFamily.bold,
                  fontSize: 14,
                  color: '#15803D',
                  marginBottom: 8,
                  lineHeight: 21,
                }}>
                  3. Données agricoles (parcelles, cultures, types d'agriculture)
                </Text>
                <Text style={{
                  fontFamily: Typography.fontFamily.regular,
                  fontSize: 13,
                  color: '#4B5563',
                  lineHeight: 21,
                }}>
                  Les informations relatives à vos parcelles agricoles (superficie, localisation GPS, culture, type d'agriculture, rendement, tenure foncière) sont collectées pour vous fournir des services adaptés : conseil agricole, accès aux intrants, mise en relation avec des acheteurs, et suivi de production. Ces données restent votre propriété et ne sont utilisées qu'aux fins décrites ci-après.
                </Text>
              </View>

              {/* Section 4 */}
              <View style={{ marginBottom: 20 }}>
                <Text style={{
                  fontFamily: Typography.fontFamily.bold,
                  fontSize: 14,
                  color: '#15803D',
                  marginBottom: 8,
                  lineHeight: 21,
                }}>
                  4. Données de vente, de produits et informations utiles
                </Text>
                <Text style={{
                  fontFamily: Typography.fontFamily.regular,
                  fontSize: 13,
                  color: '#4B5563',
                  lineHeight: 21,
                }}>
                  Les informations concernant vos ventes, vos produits agricoles, vos stocks, vos prix, ainsi que toute autre information utile à l'activité commerciale (demandes, offres, transactions, historiques) peuvent être collectées et traitées pour faciliter l'accès aux marchés, l'évaluation de la production, et l'optimisation des chaînes de valeur agricoles.
                </Text>
              </View>

              {/* Section 5 */}
              <View style={{ marginBottom: 20 }}>
                <Text style={{
                  fontFamily: Typography.fontFamily.bold,
                  fontSize: 14,
                  color: '#15803D',
                  marginBottom: 8,
                  lineHeight: 21,
                }}>
                  5. Partage avec les partenaires agréés
                </Text>
                <Text style={{
                  fontFamily: Typography.fontFamily.regular,
                  fontSize: 13,
                  color: '#4B5563',
                  lineHeight: 21,
                }}>
                  Vos données (personnelles, agricoles, de vente et de produits) peuvent être partagées avec des partenaires agréés : coopératives agricoles, institutions financières (banques, microfinances), fournisseurs d'intrants (semences, engrais, phytosanitaires), acheteurs et transformateurs, partenaires de programmes agricoles et de développement. Ce partage est strictement limité aux finalités de service agricole, d'inclusion financière, d'accès aux intrants et aux marchés.
                </Text>
              </View>

              {/* Section 6 */}
              <View style={{ marginBottom: 20 }}>
                <Text style={{
                  fontFamily: Typography.fontFamily.bold,
                  fontSize: 14,
                  color: '#15803D',
                  marginBottom: 8,
                  lineHeight: 21,
                }}>
                  6. Conformité et législation RDC
                </Text>
                <Text style={{
                  fontFamily: Typography.fontFamily.regular,
                  fontSize: 13,
                  color: '#4B5563',
                  lineHeight: 21,
                }}>
                  Le traitement de vos données respecte la législation en vigueur en République Démocratique du Congo, notamment les lois sur la protection des données personnelles, le commerce électronique, et la réglementation du secteur agricole. Vous disposez d'un droit d'accès, de rectification, d'opposition et de suppression de vos données, conformément à la loi.
                </Text>
              </View>

              {/* Section 7 */}
              <View style={{ marginBottom: 20 }}>
                <Text style={{
                  fontFamily: Typography.fontFamily.bold,
                  fontSize: 14,
                  color: '#15803D',
                  marginBottom: 8,
                  lineHeight: 21,
                }}>
                  7. Sécurité et conservation des données
                </Text>
                <Text style={{
                  fontFamily: Typography.fontFamily.regular,
                  fontSize: 13,
                  color: '#4B5563',
                  lineHeight: 21,
                }}>
                  Vos données sont hébergées sur des serveurs sécurisés avec chiffrement en transit et au repos. L'accès est restreint aux personnels autorisés. Les données sont conservées pendant la durée nécessaire aux finalités pour lesquelles elles ont été collectées, ou conformément aux obligations légales de conservation.
                </Text>
              </View>

              {/* Section 8 */}
              <View style={{ marginBottom: 20 }}>
                <Text style={{
                  fontFamily: Typography.fontFamily.bold,
                  fontSize: 14,
                  color: '#15803D',
                  marginBottom: 8,
                  lineHeight: 21,
                }}>
                  8. Droits de l'utilisateur
                </Text>
                <Text style={{
                  fontFamily: Typography.fontFamily.regular,
                  fontSize: 13,
                  color: '#4B5563',
                  lineHeight: 21,
                }}>
                  Vous pouvez à tout moment exercer vos droits : accès à vos données, rectification, limitation du traitement, portabilité, opposition, et retrait du consentement (sous réserve des obligations légales). Pour exercer ces droits, contactez le délégué à la protection des données via l'application ou à l'adresse : kivugreencorp@gmail.com.
                </Text>
              </View>

              {/* Section 9 */}
              <View style={{ marginBottom: 20 }}>
                <Text style={{
                  fontFamily: Typography.fontFamily.bold,
                  fontSize: 14,
                  color: '#15803D',
                  marginBottom: 8,
                  lineHeight: 21,
                }}>
                  9. Modifications des conditions
                </Text>
                <Text style={{
                  fontFamily: Typography.fontFamily.regular,
                  fontSize: 13,
                  color: '#4B5563',
                  lineHeight: 21,
                }}>
                  Ces conditions d'utilisation peuvent être modifiées à tout moment pour refléter les évolutions légales, réglementaires ou fonctionnelles. Les modifications prennent effet dès leur publication sur la plateforme. L'utilisation continue de l'application vaut acceptation des nouvelles conditions.
                </Text>
              </View>

              {/* Section 10 */}
              <View style={{ marginBottom: 0 }}>
                <Text style={{
                  fontFamily: Typography.fontFamily.bold,
                  fontSize: 14,
                  color: '#15803D',
                  marginBottom: 8,
                  lineHeight: 21,
                }}>
                  10. Contact
                </Text>
                <Text style={{
                  fontFamily: Typography.fontFamily.regular,
                  fontSize: 13,
                  color: '#4B5563',
                  lineHeight: 21,
                }}>
                  Pour toute question relative à ces conditions d'utilisation ou au traitement de vos données :
                </Text>
                <Text style={{
                  fontFamily: Typography.fontFamily.bold,
                  fontSize: 13,
                  color: '#111827',
                  marginTop: 4,
                  marginBottom: 2,
                  lineHeight: 21,
                }}>
                  Hewagri / KivuGreen
                </Text>
                <Text style={{
                  fontFamily: Typography.fontFamily.regular,
                  fontSize: 13,
                  color: '#4B5563',
                  marginBottom: 2,
                  lineHeight: 21,
                }}>
                  Email : kivugreencorp@gmail.com
                </Text>
                <Text style={{
                  fontFamily: Typography.fontFamily.regular,
                  fontSize: 13,
                  color: '#4B5563',
                  lineHeight: 21,
                }}>
                  Délégué à la protection des données : kivugreencorp@gmail.com
                </Text>
              </View>
            </View>

            {/* Help text above buttons */}
            <Text style={{
              marginTop: 16,
              fontFamily: Typography.fontFamily.regular,
              fontSize: 12,
              color: '#9CA3AF',
              textAlign: 'center',
              lineHeight: 18,
            }}>
              En cochant la case, vous confirmez avoir lu et accepté ces conditions.
            </Text>
          </ScrollView>

          {/* Modal Footer Actions - Fixed at bottom */}
          <View style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            paddingHorizontal: 16,
            paddingVertical: 16,
            backgroundColor: '#FFFFFF',
            borderTopWidth: 1,
            borderTopColor: '#E5E7EB',
            flexDirection: 'row',
            justifyContent: 'space-between',
            gap: 12,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: -2 },
            shadowOpacity: 0.04,
            shadowRadius: 8,
            elevation: 3,
          }}>
            <Pressable
              onPress={() => setShowTermsModal(false)}
              style={({ pressed }) => [
                {
                  flex: 1,
                  minWidth: 0,
                  height: 44,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: '#D1D5DB',
                  backgroundColor: '#FFFFFF',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 16,
                },
                pressed && { opacity: 0.75, backgroundColor: '#F3F4F6' },
              ]}
              android_ripple={{ color: '#D1D5DB' }}
              accessibilityLabel="Fermer sans accepter"
            >
              <Text style={{
                fontFamily: Typography.fontFamily.bold,
                fontSize: 14,
                color: '#374151',
              }}>
                Fermer
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setFieldValue('consent_kyc', true);
                setShowTermsModal(false);
              }}
              style={({ pressed }) => [
                {
                  flex: 1,
                  minWidth: 0,
                  height: 44,
                  borderRadius: 10,
                  backgroundColor: '#15803D',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 16,
                },
                pressed && { opacity: 0.9, backgroundColor: '#166534' },
              ]}
              android_ripple={{ color: '#86EFAC' }}
              accessibilityLabel="Accepter les conditions d'utilisation"
            >
              <Text style={{
                fontFamily: Typography.fontFamily.bold,
                fontSize: 14,
                color: '#FFFFFF',
              }}>
                J'accepte les conditions
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );

  // Step 2: Localisation agriculteur
  const renderStep2 = ({ handleChange, handleBlur, handleSubmit, values, errors, setFieldValue, setFieldTouched }) => (
    <>
      {/* Localisation administrative structurée */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardIconBox}><SafeIcon IconComponent={Ionicons} name="location-outline" size={20} color={UI.vert} /></View>
          <View style={styles.cardTitleContainer}>
            <Text style={styles.cardTitle}>Localisation administrative</Text>
            <Text style={styles.cardSubtitle}>Pays → Province → Territoire → Chefferie/Groupement → Village → Lieu-dit</Text>
          </View>
        </View>
        <View style={styles.cardContent}>
          <AdminLocationPicker
            idpays={idpays}
            idprovince={idprovince}
            idterritoire={idterritoire}
            idchefferie={idchefferie}
            idgroupement={idgroupement}
            idvillage={idvillage}
            adresse_lieu_dit={adresse_lieu_dit}
            onPaysChange={setIdpays}
            onProvinceChange={setIdprovince}
            onTerritoireChange={setIdterritoire}
            onChefferieChange={setIdchefferie}
            onGroupementChange={setIdgroupement}
            onVillageChange={setIdvillage}
            onAdresseChange={setAdresseLieuDit}
            disabled={isloading}
            required={true}
            showPays={true}
            showChefferieGroupement={true}
            searchable={true}
            showErrors={isStep2Submitted}
            inputHeight={inputHeight}
            labelFontSize={labelFontSize}
            inputFontSize={inputFontSize}
          />
        </View>
      </View>

      {/* Parcours coopératif */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardIconBox}><SafeIcon IconComponent={Ionicons} name="people-outline" size={20} color={UI.vert} /></View>
          <View style={styles.cardTitleContainer}>
            <Text style={styles.cardTitle}>Parcours coopératif</Text>
            <Text style={styles.cardSubtitle}>Année d'adhésion et ancienneté calculée automatiquement</Text>
          </View>
        </View>
        <View style={styles.cardContent}>
          <ResponsiveFieldRow>
            <FieldRowItem>
              <View style={fieldGroup}>
                <Text style={[inputLabel, { fontSize: labelFontSize }]}>Année d'adhésion <Text style={{ color: Colors.danger.main }}>*</Text></Text>
                <View style={{ width: '100%' }}>
                  <View style={{ width: '100%' }}>
                    <CustomDropdown
                      data={anneeAdhesionOptions}
                      value={values.annee_adhesion}
                      onChange={(val) => { setFieldValue('annee_adhesion', val); setFieldTouched('annee_adhesion', true); }}
                      onBlur={() => handleBlurWithTracking('annee_adhesion')}
                      placeholder="Sélectionner l'année d'adhésion"
                      itemKey="value"
                      itemLabel="label"
                      inputHeight={inputHeight}
                      inputFontSize={inputFontSize}
                      labelFontSize={labelFontSize}
                      required
                      disabled={isloading}
                      showError={!!(isStep1Submitted || touchedFields.annee_adhesion)}
                    />
                  </View>
                </View>
              </View>
            </FieldRowItem>

            <FieldRowItem>
              <View style={fieldGroup}>
                <Text style={[inputLabel, { fontSize: labelFontSize }]}>Ancienneté (calculée)</Text>
                <View style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", height: inputHeight, fontSize: inputFontSize, backgroundColor: Colors.background.secondary, justifyContent: 'center' }]}>
                  <Text style={{ fontFamily: Typography.fontFamily.regular, fontSize: inputFontSize, color: Colors.text.primary }}>
                    {values.annee_adhesion && values.annee_adhesion > 0 ? `${Math.max(0, new Date().getFullYear() - values.annee_adhesion)} ans` : '—'}
                  </Text>
                </View>
              </View>
            </FieldRowItem>
          </ResponsiveFieldRow>
        </View>
      </View>
    </>
  );

  // Step 3: Parcelles agricoles
  const renderStep3 = ({ handleChange, handleBlur, handleSubmit, values, errors, setFieldValue }) => (
    <>
      {/* Résumé du profil agricole calculé automatiquement depuis les parcelles */}
      {parcelles.length > 0 && (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardIconBox}><SafeIcon IconComponent={Ionicons} name="analytics-outline" size={20} color={UI.vert} /></View>
            <View style={styles.cardTitleContainer}>
              <Text style={styles.cardTitle}>Profil agricole (calculé automatiquement)</Text>
              <Text style={styles.cardSubtitle}>Ces valeurs sont dérivées des parcelles saisies ci-dessous</Text>
            </View>
          </View>
          <View style={styles.cardContent}>
            <View style={styles.summaryBanner}>
              <View style={styles.summaryRow}>
                <View style={styles.summaryItem}>
                  <SafeIcon IconComponent={Ionicons} name="resize-outline" size={20} color={Colors.primary[500]} />
                  <View>
                    <Text style={styles.summaryLabel}>Superficie totale</Text>
                    <Text style={styles.summaryValue}>{totalSuperficie.toFixed(2)} ha</Text>
                  </View>
                </View>
                <View style={styles.summaryItem}>
                  <SafeIcon IconComponent={Ionicons} name="grid-outline" size={20} color={Colors.primary[500]} />
                  <View>
                    <Text style={styles.summaryLabel}>Nombre de parcelles</Text>
                    <Text style={styles.summaryValue}>{parcelles.filter(p => p.superficie_ha && p.culture).length}</Text>
                  </View>
                </View>
                <View style={styles.summaryItem}>
                  <SafeIcon IconComponent={Ionicons} name="leaf-outline" size={20} color={Colors.primary[500]} />
                  <View>
                    <Text style={styles.summaryLabel}>Cultures uniques</Text>
                    <Text style={styles.summaryValue}>{culturesPharesFromParcelles.length}</Text>
                  </View>
                </View>
                <View style={styles.summaryItem}>
                  <SafeIcon IconComponent={Ionicons} name="git-branch-outline" size={20} color={Colors.primary[500]} />
                  <View>
                    <Text style={styles.summaryLabel}>Types d'agriculture</Text>
                    <Text style={styles.summaryValue}>
                      {typesAgricultureFromParcelles.length > 0 ? typesAgricultureFromParcelles.map(getFarmingTypeLabel).join(', ') : '—'}
                    </Text>
                  </View>
                </View>
              </View>
              {culturesPharesFromParcelles.length > 0 && (
                <View style={styles.culturesList}>
                  <Text style={styles.culturesListLabel}>Cultures détectées :</Text>
                  <View style={styles.culturesTags}>
                    {culturesPharesFromParcelles.map((crop, idx) => (
                      <View key={idx} style={styles.cultureTag}>
                        <Text style={styles.cultureTagText}>{crop}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
              {typesAgricultureFromParcelles.length > 0 && (
                <View style={styles.culturesList}>
                  <Text style={styles.culturesListLabel}>Types d'agriculture détectés :</Text>
                  <View style={styles.culturesTags}>
                    {typesAgricultureFromParcelles.map((type, idx) => (
                      <View key={idx} style={styles.cultureTag}>
                        <Text style={styles.cultureTagText}>{getFarmingTypeLabel(type)}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </View>
          </View>
        </View>
      )}

      {/* Parcelles agricoles */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardIconBox}><SafeIcon IconComponent={Ionicons} name="grid-outline" size={20} color={UI.vert} /></View>
          <View style={styles.cardTitleContainer}>
            <Text style={styles.cardTitle}>Parcelles agricoles</Text>
            <Text style={styles.cardSubtitle}>Ajoutez une ou plusieurs parcelles cultivées par l'agriculteur</Text>
          </View>
        </View>
        <View style={styles.cardContent}>
          <ParcellesManager
            parcelles={parcelles}
            onParcellesChange={setParcelles}
            disabled={isloading}
            maxParcelles={10}
            farmerVillage={idvillage}
            farmerAdresse={adresse_lieu_dit}
          />
        </View>
      </View>
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title={"Ajout membre"} subtitle={"Gestion des membres - Enregistrement et recherche"} />

      {/* Sélecteur de mode : nouveau membre ou agriculteur déjà enregistré ailleurs */}
      <View style={{ width: '100%', backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: UI.line }}>
        <View style={{ width: formMaxWidth, maxWidth: '100%', alignSelf: 'center', paddingHorizontal: formPadding, paddingVertical: isMobile ? 12 : 14 }}>
          <View style={styles.segment}>
            {[
              { id: 'new', label: 'Nouveau membre', court: 'Nouveau', icon: 'person-add-outline' },
              { id: 'existing', label: 'Déjà dans une autre coopérative', court: 'Membre existant', icon: 'people-outline' },
            ].map(m => {
              const actif = mode === m.id;
              return (
                <TouchableOpacity key={m.id} activeOpacity={0.85}
                  onPress={() => {
                    setMode(m.id);
                    setoutput("");
                    if (m.id === 'new') setstep(0);
                    else { setIdentiteTrouvee(null); setRechercheError(''); setManualPhone(''); }
                  }}
                  style={[styles.segmentBtn, actif && styles.segmentBtnActive]}>
                  <SafeIcon IconComponent={Ionicons} name={m.icon} size={18} color={actif ? UI.vert : UI.muted} />
                  <Text numberOfLines={1} style={[styles.segmentText, actif && styles.segmentTextActive]}>{isMobile ? m.court : m.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>

      <View style={{ width: "100%", flex: 1 }}>
        {/* Mode: Nouveau membre - 3-step form */}
        {mode === 'new' && (
          <Formik
            key={788775}
            initialValues={{
              nom: '',
              postnom: '',
              prenom: '',
              phone: '',
              genre: '',
              email: '',
              id_cooperative: idcooperative,
              date_production_d: '',
              date_production_m: '',
              date_production_y: '',
              password: '',
              idprovince: '',
              idterritoire: '',
              idvillage: '',
              etat_civil: '',
              taille_menage: '',
              type_piece_identite: '',
              numero_piece_identite: '',
              zone_delivrance_piece: '', // Nouveau champ
              telephone_mobile_money: '',
              operateur_mobile_money: '',
              annee_adhesion: '', // Année d'adhésion - vide par défaut
              consent_kyc: false, // Consentement KYC - non coché par défaut
              collecteur_agent_id: '', // ID de l'agent collecteur
              client_uuid: `client_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`, // Client UUID for offline idempotence
            }}
            validationSchema={step1Schema}
            onSubmit={__handleSubmit}
          >
            {({ handleChange, handleBlur, handleSubmit, values, errors, setFieldValue, setFieldTouched, setErrors }) => {
              return (
                <>
                  <KeyboardAvoidingView
                    behavior={isWeb ? 'padding' : Platform.OS === 'ios' ? 'padding' : 'height'}
                    style={{ flex: 1, width: '100%' }}
                    keyboardVerticalOffset={isWeb ? 0 : Platform.OS === 'ios' ? 0 : 100}
                    enabled
                  >
                    <ScrollView
                      contentContainerStyle={scrollContentStyle}
                      showsVerticalScrollIndicator={!isWeb}
                      keyboardShouldPersistTaps="handled"
                      keyboardDismissMode={isWeb ? 'none' : 'on-drag'}
                      refreshControl={<RefreshControl
                        colors={[Colors.primary[500]]}
                        refreshing={isloading}
                        onRefresh={() => { }}
                      />}
                    >
                      <View style={{ width: formMaxWidth, maxWidth: '100%', alignSelf: 'center', marginTop: 16, flex: 1, minWidth: 0 }}>

                        {/* Stepper Header */}
                        <StepIndicator />

                        {/* Step 1 Content */}
                        {step === 0 && renderStep1({ handleChange, handleBlur: handleBlurWithTracking, handleSubmit, values, errors, setFieldValue, setFieldTouched })}

                        {/* Step 2 Content */}
                        {step === 1 && renderStep2({ handleChange, handleBlur: handleBlurWithTracking, handleSubmit, values, errors, setFieldValue, setFieldTouched })}

                        {/* Step 3 Content */}
                        {step === 2 && renderStep3({ handleChange, handleBlur: handleBlurWithTracking, handleSubmit, values, errors, setFieldValue })}

                      </View>
                    </ScrollView>

                    {/* Barre d'actions fixe : toujours visible, jamais tronquée */}
                    <View style={styles.footer}>
                      <View style={{ width: formMaxWidth, maxWidth: '100%', alignSelf: 'center', paddingHorizontal: formPadding }}>
                        {!!output && (
                          <View style={styles.footerError}>
                            <SafeIcon IconComponent={Ionicons} name="alert-circle-outline" size={16} color="#D92D20" />
                            <Text style={{ flex: 1, fontFamily: 'mons-a', fontSize: 13, lineHeight: 18, color: '#B42318' }}>{output}</Text>
                          </View>
                        )}
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          {step > 0 ? (
                            <TouchableOpacity onPress={handlePrevStep} disabled={isloading} activeOpacity={0.8} style={styles.btnSecondary}>
                              <SafeIcon IconComponent={Ionicons} name="chevron-back" size={18} color={UI.ink} />
                              {isMobile ? null : <Text style={styles.btnSecondaryText}>Précédent</Text>}
                            </TouchableOpacity>
                          ) : null}
                          <TouchableOpacity
                            onPress={function () { handleNextStep(values, { handleSubmit: handleSubmit, setErrors: setErrors }); }}
                            disabled={isloading} activeOpacity={0.9}
                            style={[styles.btnPrimary, isloading && { opacity: 0.75 }]}>
                            {isloading ? <ActivityIndicator color="#FFFFFF" /> : (
                              <>
                                {step === STEPS.length - 1 ? <SafeIcon IconComponent={Ionicons} name="checkmark-circle-outline" size={19} color="#FFFFFF" /> : null}
                                <Text style={styles.btnPrimaryText}>{step === STEPS.length - 1 ? 'Enregistrer le membre' : `Continuer · ${STEPS[step + 1].title}`}</Text>
                                {step < STEPS.length - 1 ? <SafeIcon IconComponent={Ionicons} name="chevron-forward" size={18} color="#FFFFFF" /> : null}
                              </>
                            )}
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  </KeyboardAvoidingView>
                </>
              )
            }}
          </Formik>
        )}

        {/* Mode: Déjà dans une autre coopérative - scan QR obligatoire (ou
            téléphone en repli) + identité de base uniquement + rattachement
            secondaire sans doublon. */}
        {mode === 'existing' && (
          <KeyboardAvoidingView
            behavior={isWeb ? 'padding' : Platform.OS === 'ios' ? 'padding' : 'height'}
            style={{ flex: 1, width: '100%' }}
            keyboardVerticalOffset={isWeb ? 0 : Platform.OS === 'ios' ? 0 : 100}
            enabled
          >
            <ScrollView
              contentContainerStyle={scrollContentStyle}
              showsVerticalScrollIndicator={!isWeb}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={isWeb ? 'none' : 'on-drag'}
            >
              <View style={{ width: formMaxWidth, maxWidth: '100%', alignSelf: 'center', marginTop: 16, flex: 1, minWidth: 0 }}>
                <View style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View style={styles.cardIconBox}><SafeIcon IconComponent={Ionicons} name="qr-code-outline" size={20} color={UI.vert} /></View>
                    <View style={styles.cardTitleContainer}>
                      <Text style={styles.cardTitle}>Agriculteur déjà enregistré ailleurs</Text>
                      <Text style={styles.cardSubtitle}>Identifiez-le par sa carte de membre ou son téléphone, puis rattachez-le à votre coopérative sans recréer son profil.</Text>
                    </View>
                  </View>
                  <View style={styles.cardContent}>
                    <TouchableOpacity onPress={() => setShowScanner(true)} activeOpacity={0.85} style={styles.scanTile}>
                      <View style={styles.scanIcon}><SafeIcon IconComponent={Ionicons} name="scan-outline" size={26} color={UI.vert} /></View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontFamily: 'mons', fontSize: 15, lineHeight: 21, color: UI.ink }}>Scanner la carte du membre</Text>
                        <Text style={{ fontFamily: 'mons-a', fontSize: 12, lineHeight: 17, color: UI.muted }}>Méthode recommandée · QR code de la carte</Text>
                      </View>
                      <SafeIcon IconComponent={Ionicons} name="chevron-forward" size={18} color={UI.soft} />
                    </TouchableOpacity>

                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 16 }}>
                      <View style={{ flex: 1, height: 1, backgroundColor: UI.line }} />
                      <Text style={{ fontFamily: 'mons-a', fontSize: 12, lineHeight: 16, color: UI.soft }}>ou par téléphone</Text>
                      <View style={{ flex: 1, height: 1, backgroundColor: UI.line }} />
                    </View>

                    <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 10 }}>
                      <View style={[styles.phoneField, { flex: isMobile ? undefined : 1 }]}>
                        <SafeIcon IconComponent={Ionicons} name="call-outline" size={18} color={UI.soft} />
                        <TextInput
                          placeholder="Ex. 0812345678"
                          placeholderTextColor={Colors.text.placeholder}
                          maxLength={20}
                          keyboardType="phone-pad"
                          value={manualPhone}
                          onChangeText={setManualPhone}
                          onSubmitEditing={() => manualPhone.trim() && __onRechercherIdentite({ phone: manualPhone.trim() })}
                          style={{ flex: 1, height: '100%', fontFamily: 'mons-a', fontSize: 15, color: UI.ink, outlineStyle: 'none' }}
                        />
                      </View>
                      <TouchableOpacity
                        onPress={() => manualPhone.trim() && __onRechercherIdentite({ phone: manualPhone.trim() })}
                        disabled={!manualPhone.trim() || isloading} activeOpacity={0.85}
                        style={[styles.btnSearch, (!manualPhone.trim() || isloading) && { opacity: 0.5 }]}>
                        <SafeIcon IconComponent={Ionicons} name="search" size={18} color="#FFFFFF" />
                        <Text style={{ fontFamily: 'mons-b', fontSize: 14, lineHeight: 19, color: '#FFFFFF' }}>Rechercher</Text>
                      </TouchableOpacity>
                    </View>

                    {isloading && <Loader />}

                    {!!rechercheError && (
                      <Text style={{ fontFamily: Typography.fontFamily.regular, fontSize: Typography.fontSize.sm, color: Colors.danger.main, textAlign: "center", marginTop: Spacing.sm }}>
                        {rechercheError}
                      </Text>
                    )}

                    {identiteTrouvee && (
                      <View style={styles.resultCard}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                          <View style={styles.resultAvatar}>
                            <Text style={{ fontFamily: 'mons', fontSize: 16, lineHeight: 20, color: UI.vertFonce }}>
                              {`${(identiteTrouvee.prenom || identiteTrouvee.nom || '?')[0]}${(identiteTrouvee.nom || '')[0] || ''}`.toUpperCase()}
                            </Text>
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text numberOfLines={1} style={{ fontFamily: 'mons', fontSize: 16, lineHeight: 22, color: UI.ink }}>
                              {[identiteTrouvee.prenom, identiteTrouvee.nom, identiteTrouvee.postnom].filter(Boolean).join(' ')}
                            </Text>
                            <Text style={{ fontFamily: 'mons-a', fontSize: 13, lineHeight: 18, color: UI.muted }}>
                              {identiteTrouvee.phone || 'Sans téléphone'}{identiteTrouvee.sexe ? ` · ${identiteTrouvee.sexe}` : ''}
                            </Text>
                          </View>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, padding: 10, borderRadius: 10, backgroundColor: '#F6F8F7' }}>
                          <SafeIcon IconComponent={Ionicons} name="lock-closed-outline" size={15} color={UI.soft} />
                          <Text style={{ flex: 1, fontFamily: 'mons-a', fontSize: 12, lineHeight: 17, color: UI.muted }}>
                            Identité de base uniquement : aucune donnée financière, de stock ou de production des autres coopératives n'est affichée.
                          </Text>
                        </View>

                        {identiteTrouvee.deja_membre_ici ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 14, padding: 12, backgroundColor: '#E8F5EE', borderRadius: 12 }}>
                            <SafeIcon IconComponent={Ionicons} name="checkmark-circle" size={18} color={UI.vert} />
                            <Text style={{ fontFamily: 'mons-b', fontSize: 14, lineHeight: 19, color: UI.vertFonce }}>Déjà membre de cette coopérative</Text>
                          </View>
                        ) : (
                          <TouchableOpacity onPress={__onAttacherMembre} disabled={isAttaching} activeOpacity={0.9} style={[styles.btnPrimary, { marginTop: 14, flex: 0 }]}>
                            {isAttaching ? <Loader /> : (
                              <>
                                <SafeIcon IconComponent={Ionicons} name="person-add-outline" size={18} color="#FFFFFF" />
                                <Text style={styles.btnPrimaryText}>Ajouter à notre coopérative</Text>
                              </>
                            )}
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                  </View>
                </View>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        )}

        {showScanner && (
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000 }}>
            <BarcodereaderComponenent
              navigation={{ goBack: () => setShowScanner(false) }}
              cb={__onCarteScannee}
              instructionTitle="Scanner la carte du membre"
              instructionMessage="Cadrez le QR code de la carte de membre de l'agriculteur"
            />
          </View>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingVertical: Spacing.md,
    marginBottom: Spacing.md,
  },
  stepperItem: {
    flex: 1,
    alignItems: 'center',
  },
  stepperLineContainer: {
    position: 'absolute',
    top: 18,
    left: '50%',
    right: '50%',
    height: 2,
    zIndex: 0,
  },
  stepperLine: {
    height: 2,
    borderRadius: 1,
    backgroundColor: Colors.border.main,
  },
  stepperLineCompleted: {
    backgroundColor: Colors.primary[500],
  },
  stepperLinePending: {
    backgroundColor: Colors.border.main,
  },
  stepperCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
    backgroundColor: Colors.surface.primary,
    borderWidth: 2,
    borderColor: Colors.border.main,
    ...Shadows.shadow.sm,
  },
  stepperCircleActive: {
    backgroundColor: Colors.primary[500],
    borderColor: Colors.primary[500],
    ...Shadows.shadow.md,
  },
  stepperCircleCompleted: {
    backgroundColor: Colors.successColor,
    borderColor: Colors.successColor,
  },
  stepperCirclePending: {
    backgroundColor: Colors.surface.primary,
    borderColor: Colors.border.main,
  },
  stepperCircleNumber: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.sm,
  },
  stepperLabelContainer: {
    marginTop: Spacing.sm,
    width: '100%',
  },
  stepperLabel: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.xs,
    textAlign: 'center',
    color: Colors.text.tertiary,
    lineHeight: 18,
  },
  stepperLabelActive: {
    color: Colors.primary[500],
    fontWeight: '600',
  },
  stepperLabelCompleted: {
    color: Colors.successColor,
  },
  stepperLabelPending: {
    color: Colors.text.tertiary,
  },
  stepperCircleError: {
    backgroundColor: Colors.danger.main,
    borderColor: Colors.danger.main,
    ...Shadows.shadow.md,
  },
  stepperLabelError: {
    color: Colors.danger.main,
    fontWeight: '600',
  },
  stepperErrorIcon: {
    marginLeft: Spacing.xs,
  },

  card: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: UI.line,
    overflow: 'hidden',
    ...(Platform.OS === 'web' ? { boxShadow: '0 1px 2px rgba(16,40,28,0.05), 0 4px 14px rgba(16,40,28,0.04)' } : Shadows.shadow.sm),
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
    gap: 12,
  },
  cardIcon: {
    backgroundColor: '#EAF5EF',
    padding: 8,
    borderRadius: 10,
  },
  cardIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#EAF5EF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitleContainer: {
    flex: 1,
    minWidth: 0,
  },
  cardTitle: {
    fontFamily: 'mons',
    fontSize: 15,
    lineHeight: 21,
    color: UI.ink,
  },
  cardSubtitle: {
    fontFamily: 'mons-a',
    fontSize: 12,
    lineHeight: 17,
    color: UI.soft,
    marginTop: 1,
  },
  cardContent: {
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 18,
  },

  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.md,
    padding: Spacing.md,
    backgroundColor: Colors.danger[50],
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.danger[200],
  },
  warningText: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.xs,
    color: Colors.danger.main,
  },

  summaryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  summaryLabel: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.tertiary,
  },
  summaryValue: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.sm,
    color: Colors.text.primary,
  },

  summaryBanner: {
    marginTop: Spacing.md,
    padding: Spacing.md,
    backgroundColor: Colors.primary[50],
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.primary[100],
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    gap: Spacing.md,
  },
  culturesList: {
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.primary[100],
  },
  culturesListLabel: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.secondary,
    marginBottom: Spacing.sm,
  },
  culturesTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  cultureTag: {
    backgroundColor: Colors.primary[100],
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  cultureTagText: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.xs,
    color: Colors.primary[700],
  },

  // Indicateur d'étapes
  stepperCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: UI.line,
    padding: 18,
    marginBottom: 16,
    ...(Platform.OS === 'web' ? { boxShadow: '0 1px 2px rgba(16,40,28,0.05)' } : {}),
  },
  stepperKicker: { fontFamily: 'mons-b', fontSize: 12, lineHeight: 16, color: UI.vert, textTransform: 'uppercase', letterSpacing: 0.6 },
  stepperTitle: { fontFamily: 'mons', fontSize: 19, lineHeight: 26, color: UI.ink, marginTop: 2 },
  stepperSubtitle: { fontFamily: 'mons-a', fontSize: 13, lineHeight: 18, color: UI.muted, marginTop: 2 },
  stepperBadge: { width: 52, height: 52, borderRadius: 26, borderWidth: 3, borderColor: '#D3EBDD', alignItems: 'center', justifyContent: 'center' },
  stepperBadgeText: { fontFamily: 'mons', fontSize: 13, lineHeight: 17, color: UI.vertFonce },
  stepperTrack: { height: 6, borderRadius: 3, backgroundColor: '#EDF2EF', marginTop: 14, overflow: 'hidden' },
  stepperFill: { height: '100%', borderRadius: 3, backgroundColor: UI.vert },
  stepPill: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: UI.line, backgroundColor: '#FFFFFF', minWidth: 0 },
  stepPillActive: { borderColor: '#9ED3B4', backgroundColor: '#F2FAF5' },
  stepPillError: { borderColor: '#F5C2BC', backgroundColor: '#FFF7F6' },
  stepDot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },

  // Barre d'actions fixe
  footer: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: UI.line,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'web' ? 12 : 18,
    ...(Platform.OS === 'web' ? { boxShadow: '0 -4px 16px rgba(16,40,28,0.06)' } : { elevation: 8 }),
  },
  footerError: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, backgroundColor: '#FEF3F2', marginBottom: 10 },
  btnPrimary: {
    flex: 1,
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: UI.vert,
  },
  btnPrimaryText: { fontFamily: 'mons', fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  btnSecondary: {
    height: 50,
    minWidth: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: UI.champ,
    backgroundColor: '#FFFFFF',
  },
  btnSecondaryText: { fontFamily: 'mons-b', fontSize: 14, lineHeight: 19, color: UI.ink },

  // Sélecteur de mode (segmenté)
  segment: { flexDirection: 'row', backgroundColor: '#EEF2F0', borderRadius: 12, padding: 4, gap: 4 },
  segmentBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 9, minWidth: 0 },
  // Choix Oui / Non (« L'agriculteur a-t-il un téléphone ? »)
  modeButtonActive: { borderRadius: 12, borderWidth: 1.5, borderColor: UI.vert, backgroundColor: '#E9F6EF' },
  modeButtonInactive: { borderRadius: 12, borderWidth: 1, borderColor: UI.champ, backgroundColor: '#FFFFFF' },
  modeButtonTextActive: { fontFamily: Typography.fontFamily.medium, fontSize: 14, color: UI.vertFonce },
  modeButtonTextInactive: { fontFamily: Typography.fontFamily.regular, fontSize: 14, color: UI.muted },
  segmentBtnActive: { backgroundColor: '#FFFFFF', ...(Platform.OS === 'web' ? { boxShadow: '0 1px 3px rgba(16,40,28,0.12)' } : Shadows.shadow.sm) },
  segmentText: { flexShrink: 1, fontFamily: 'mons-b', fontSize: 13, lineHeight: 18, color: UI.muted },
  segmentTextActive: { color: UI.ink },

  // Mode « membre existant »
  scanTile: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 14, borderWidth: 1.5, borderColor: '#9ED3B4', backgroundColor: '#F2FAF5' },
  scanIcon: { width: 48, height: 48, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  phoneField: { height: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: UI.champ, backgroundColor: '#FFFFFF' },
  btnSearch: { height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 20, borderRadius: 12, backgroundColor: UI.ink },
  resultCard: { marginTop: 18, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: UI.line, backgroundColor: '#FFFFFF' },
  resultAvatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#E3F3EA', alignItems: 'center', justifyContent: 'center' },
});

// Wrapped component with Error Boundary
const AddmemberScreenWithErrorBoundary = ({ route, navigation }) => (
  <ErrorBoundary>
    <AddmemberScreen route={route} navigation={navigation} />
  </ErrorBoundary>
);

export default AddmemberScreenWithErrorBoundary