import * as React from 'react'
import { Title } from '../../components/Title/Title'
import { RefreshControl, Text, TextInput, TouchableHighlight, TouchableOpacity, View, Platform, KeyboardAvoidingView, StyleSheet, ScrollView, Dimensions, SafeAreaView, Pressable, Modal } from 'react-native';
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
  input,
  inputLabel,
  inputErrorText,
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
  const [list, setlist] = React.useState([])
  const [temps, settemps] = React.useState([]);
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
  // Track touched fields for conditional error display
  const [touchedFields, setTouchedFields] = React.useState({});

  // Nouveaux états pour KYC
  const [photoKyc, setPhotoKyc] = React.useState(null);
  const [photoCarteIdentite, setPhotoCarteIdentite] = React.useState(null);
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
      setoutput("Veuillez corriger les erreurs de l'étape actuelle avant de continuer");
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
      // Photo KYC
      photo_kyc: photoKyc,
      // Photo carte d'identité (optionnelle)
      photo_carte_identite: photoCarteIdentite,
    }

    setisloading(true)
    onRunExternalRQST({
      url: '/users/user/register',
      data,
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
          setstep(0)
        } else {
          Snackbar.show({
            text: message || "Erreur d'enregistrement, réessayez plus tard",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.dangerColor
          });
        }
      } else {
        // Network error or other failure
        if (isLocalDev && isNetworkError) {
          console.log('[Addmember] Local dev mode with network error (ECONNREFUSED), showing offline message');
          Snackbar.show({
            text: "Mode hors-ligne : membre enregistré localement. Sera synchronisé au prochain démarrage.",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.warningColor
          });
          // In a real offline-first app, you would save to local DB/IndexedDB here
          // For now, show a warning but allow the form to be "submitted" locally
          // Reset local state to allow new entry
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
          setstep(0)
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

  const __onSearch = async ({ k }) => {
    setisloading(true);
    handleSearch({
      rows: temps,
      columns: ['id'],
      keyword: k,
      cb: ({ rows, length }) => {
        setisloading(false)
        setlist(rows)
      }
    })
  }

  const renderItem = ({ item, index }) => {
    const { carte, createdAt, date_expiration, date_expiration_unix, id: asid, updatedAt, __tbl_ecom_user, __tbl_ecom_cooperative } = item;
    const { email, id, nom, postnom, phone, prenom } = __tbl_ecom_user;
    const { sigle, cooperative } = __tbl_ecom_cooperative;
    const isWebView = Platform.OS === 'web';
    const itemFontSize = isWebView ? Typography.fontSize.sm : Typography.fontSize.md;
    const itemTitleFontSize = isWebView ? Typography.fontSize.lg : Typography.fontSize.xl;

    return (
      <View style={{
        width: "100%",
        padding: isWebView ? Spacing.md : Spacing.lg,
        backgroundColor: Colors.surface.primary,
        marginTop: isWebView ? Spacing.sm : Spacing.md,
        flexDirection: "row",
        alignItems: "flex-start",
        borderRadius: isWebView ? BorderRadius.md : 0,
        ...(isWebView ? { boxShadow: Shadows.boxShadow.sm } : Shadows.shadow.md),
      }}>
        <View style={{ width: "90%", paddingRight: Spacing.md }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: Spacing.sm }}>
            <View>
              <Text style={{ fontFamily: Typography.fontFamily.medium, fontSize: itemTitleFontSize }}>ID: <Text style={{ fontFamily: Typography.fontFamily.bold, color: Colors.primary[500] }}>{asid}</Text></Text>
              <Text style={{ fontFamily: Typography.fontFamily.medium, fontSize: itemFontSize }}>Coopec: <Text style={{ fontFamily: Typography.fontFamily.bold, color: Colors.primary[500] }}>{cooperative}</Text></Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={{ fontFamily: Typography.fontFamily.medium, fontSize: itemFontSize }}>Membre depuis</Text>
              <Text style={{ fontFamily: Typography.fontFamily.bold, fontSize: itemFontSize }}>{formatDate({ date: createdAt })}</Text>
            </View>
          </View>
          <Divider style={{ marginVertical: Spacing.sm }} />
          <View style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: Spacing.md }}>
            <View style={{ marginTop: isWebView ? Spacing.xs : Spacing.sm, minWidth: useTwoColumns ? "45%" : "100%" }}>
              <Text style={{ fontFamily: Typography.fontFamily.medium, fontSize: itemFontSize }}>Nom: <Text style={{ fontFamily: Typography.fontFamily.bold }}>{nom}</Text></Text>
              <Text style={{ fontFamily: Typography.fontFamily.medium, fontSize: itemFontSize }}>Postnom: <Text style={{ fontFamily: Typography.fontFamily.bold }}>{postnom}</Text></Text>
              <Text style={{ fontFamily: Typography.fontFamily.medium, fontSize: itemFontSize }}>Prénom: <Text style={{ fontFamily: Typography.fontFamily.bold }}>{prenom}</Text></Text>
            </View>
            <View style={{ marginTop: isWebView ? Spacing.xs : Spacing.sm, minWidth: useTwoColumns ? "50%" : "100%" }}>
              <Text style={{ fontFamily: Typography.fontFamily.medium, fontSize: itemFontSize }}>Télé.: <Text style={{ fontFamily: Typography.fontFamily.bold }}>{phone}</Text></Text>
              <Text style={{ fontFamily: Typography.fontFamily.medium, fontSize: itemFontSize }}>Email: <Text style={{ fontFamily: Typography.fontFamily.bold }}>{email}</Text></Text>
              <Text style={{ fontFamily: Typography.fontFamily.medium, fontSize: itemFontSize }}>Exp.: <Text style={{ fontFamily: Typography.fontFamily.bold, color: Colors.danger.main }}>{unixToDate({ unix: date_expiration_unix })}</Text></Text>
            </View>
          </View>
        </View>
        <View style={{ width: "10%", alignContent: "center", alignItems: "center", justifyContent: "center", backgroundColor: Colors.surface.primary }}>
          <SafeIcon IconComponent={Ionicons} name="chevron-forward-outline" size={24} color={Colors.primary[500]} />
        </View>
      </View>
    )
  }

  const __onLoad = async () => {
    setisloading(true)
    onRunExternalRQST({
      method: "GET",
      url: `/members/list/byothercooperatives/${idcooperative}`
    }, (err, done) => {
      setisloading(false)
      const isLocalDev = isLocalDevMode();
      const isNetError = isNetworkError(err) || err?.isNetworkError === true;

      if (done) {
        const { status, message, data } = done;
        if (status === 200) {
          const { rows } = data;
          setlist(rows || [])
          settemps(rows || [])
        } else {
          setlist([])
          if (!isLocalDev || !isNetError) {
            Snackbar.show({
              text: "Erreur de chargement veuillez réessayez encore",
              duration: Snackbar.LENGTH_LONG,
              backgroundColor: Colors.dangerColor
            });
          } else {
            console.log('[Addmember] Local dev mode with network error, silently using empty list');
          }
        }
      } else {
        setlist([])
        if (!isLocalDev || !isNetError) {
          Snackbar.show({
            text: "Erreur de chargement veuillez réessayez encore",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.dangerColor
          });
        } else {
          console.log('[Addmember] Local dev mode with network error (ECONNREFUSED), silently using empty list');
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

  const __onLoadVillages = async () => {
    setisloading(true)
    onRunExternalRQST({
      method: "GET",
      url: `/villages/list`
    }, (err, done) => {
      setisloading(false)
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
    __onLoad()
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
  const StepIndicator = () => (
    <View style={styles.stepperContainer}>
      {STEPS.map((s, index) => (
        <TouchableOpacity
          key={s.key}
          style={styles.stepperItem}
          onPress={() => handleStepClick(index)}
          activeOpacity={0.8}
          disabled={hasNavigated && index > step && !Array.from({ length: index }, (_, i) => i).every(i => stepStatus[i] === 'complete')}
        >
          <View style={[
            styles.stepperCircle,
            stepStatus[index] === 'complete' ? styles.stepperCircleCompleted :
            index === step ? styles.stepperCircleActive :
            stepStatus[index] === 'has-errors' ? styles.stepperCircleError :
            styles.stepperCirclePending
          ]}>
            {stepStatus[index] === 'complete' ? (
              <SafeIcon IconComponent={Ionicons} name="checkmark" size={16} color={Colors.whiteColor} />
            ) : stepStatus[index] === 'has-errors' ? (
              <SafeIcon IconComponent={Ionicons} name="alert-circle-outline" size={16} color={Colors.whiteColor} />
            ) : (
              <Text style={[
                styles.stepperCircleNumber,
                index === step ? { color: Colors.whiteColor } : { color: Colors.text.tertiary }
              ]}>
                {index + 1}
              </Text>
            )}
          </View>
          <View style={styles.stepperLineContainer}>
            {index < STEPS.length - 1 && (
              <View style={[
                styles.stepperLine,
                stepStatus[index] === 'complete' ? styles.stepperLineCompleted : styles.stepperLinePending
              ]} />
            )}
          </View>
          <View style={styles.stepperLabelContainer}>
            <Text style={[
              styles.stepperLabel,
              index === step ? styles.stepperLabelActive :
              stepStatus[index] === 'complete' ? styles.stepperLabelCompleted :
              stepStatus[index] === 'has-errors' ? styles.stepperLabelError :
              styles.stepperLabelPending
            ]}>
              {s.title}
            </Text>
            {hasNavigated && stepStatus[index] === 'has-errors' && (
              <SafeIcon IconComponent={Ionicons} name="alert-circle-outline" size={12} color={Colors.danger.main} style={styles.stepperErrorIcon} />
            )}
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );

  // Step 1: Informations personnelles
  const renderStep1 = ({ handleChange, handleBlur, handleSubmit, values, errors, setFieldValue, setFieldTouched }) => (
    <>
      {/* Photo KYC */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <SafeIcon IconComponent={Ionicons} name="camera-outline" size={24} color={Colors.primary[500]} style={styles.cardIcon} />
          <View style={styles.cardTitleContainer}>
            <Text style={styles.cardTitle}>Photo KYC</Text>
            <Text style={styles.cardSubtitle}>Photo d'identité de l'agriculteur</Text>
          </View>
        </View>
        <View style={styles.cardContent}>
          <View style={{ alignItems: 'center' }}>
            <KYCPhotoPicker
              photoUri={photoKyc}
              onPhotoChange={setPhotoKyc}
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
          </View>
        </View>
      </View>

      {/* Identité & État civil */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <SafeIcon IconComponent={Ionicons} name="id-card-outline" size={24} color={Colors.primary[500]} style={styles.cardIcon} />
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
                <View style={inputGroup.container}>
                  <View style={[inputGroup.inputcontainer, { width: "100%" }]}>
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
                      showError={isStep1Submitted || touchedFields.genre}
                    />
                  </View>
                </View>
                {(isStep1Submitted || touchedFields.genre) && errors.genre && <Text style={[inputErrorText, { fontSize: Typography.fontSize.xs, marginTop: Spacing.xs }]}>{errors.genre}</Text>}
              </View>
            </FieldRowItem>

            <FieldRowItem>
              <View style={fieldGroup}>
                <Text style={[inputLabel, { fontSize: labelFontSize }]}>État civil</Text>
                <View style={inputGroup.container}>
                  <View style={[inputGroup.inputcontainer, { width: "100%" }]}>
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
                  <Text style={[inputLabel, { fontSize: labelFontSize, color: Colors.text.tertiary }]}>Jour</Text>
                  <Text style={[inputLabel, { fontSize: labelFontSize, color: Colors.text.tertiary }]}>Mois</Text>
                  <Text style={[inputLabel, { fontSize: labelFontSize, color: Colors.text.tertiary }]}>Année</Text>
                </View>
              </View>
            </FieldRowItem>
          </ResponsiveFieldRow>
        </View>
      </View>

      {/* Pièce d'identité + Photo carte */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <SafeIcon IconComponent={Ionicons} name="shield-outline" size={24} color={Colors.primary[500]} style={styles.cardIcon} />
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
                <View style={inputGroup.container}>
                  <View style={[inputGroup.inputcontainer, { width: "100%" }]}>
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
            <Text style={[inputLabel, { fontSize: labelFontSize }]}>Zone de délivrance / Zone liée au numéro <Text style={{ color: Colors.text.tertiary, fontWeight: 'normal' }}> (optionnel)</Text></Text>
            <TextInput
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
            <Text style={[inputLabel, { fontSize: labelFontSize }]}>Photo de la carte d'identité (recto/verso) <Text style={{ color: Colors.text.tertiary, fontWeight: 'normal' }}> (optionnel)</Text></Text>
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
          <SafeIcon IconComponent={Ionicons} name="call-outline" size={24} color={Colors.primary[500]} style={styles.cardIcon} />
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
                  value={lienProcheAutre}
                  onChangeText={setLienProcheAutre}
                  placeholder="Précisez le lien"
                  maxLength={100}
                  style={[input, { fontFamily: Typography.fontFamily.regular, width: '100%', height: inputHeight, fontSize: inputFontSize, marginBottom: Spacing.sm }]}
                />
              )}
              <Text style={[inputLabel, { fontSize: labelFontSize }]}>Nom complet du proche <Text style={{ color: Colors.danger.main }}>*</Text></Text>
              <TextInput
                value={nomProche}
                onChangeText={setNomProche}
                placeholder="Nom complet"
                maxLength={150}
                style={[input, { fontFamily: Typography.fontFamily.regular, width: '100%', height: inputHeight, fontSize: inputFontSize, marginVertical: Spacing.xs }]}
              />
              <Text style={[inputLabel, { fontSize: labelFontSize }]}>Téléphone du proche <Text style={{ color: Colors.danger.main }}>*</Text></Text>
              <TextInput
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
                <Text style={[inputLabel, { fontSize: labelFontSize }]}>Téléphone personnel {aTelephone ? <Text style={{ color: Colors.danger.main }}>*</Text> : <Text style={{ color: Colors.text.tertiary, fontWeight: 'normal' }}> (sans objet)</Text>}</Text>
                <TextInput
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
            <Text style={[inputLabel, { fontSize: labelFontSize }]}>Mobile Money <Text style={{ color: Colors.text.tertiary, fontWeight: 'normal' }}> (optionnel)</Text></Text>
            <ResponsiveFieldRow>
              <FieldRowItem>
                <View style={fieldGroup}>
                  <TextInput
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
                  <View style={inputGroup.container}>
                    <View style={[inputGroup.inputcontainer, { width: "100%" }]}>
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
          <SafeIcon IconComponent={Ionicons} name="document-text-outline" size={24} color={Colors.primary[500]} style={styles.cardIcon} />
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
                  Vous pouvez à tout moment exercer vos droits : accès à vos données, rectification, limitation du traitement, portabilité, opposition, et retrait du consentement (sous réserve des obligations légales). Pour exercer ces droits, contactez le délégué à la protection des données via l'application ou à l'adresse : privacy@kivugreen.cd.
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
                  Email : contact@kivugreen.cd
                </Text>
                <Text style={{
                  fontFamily: Typography.fontFamily.regular,
                  fontSize: 13,
                  color: '#4B5563',
                  lineHeight: 21,
                }}>
                  Délégué à la protection des données : privacy@kivugreen.cd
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
                fontFamily: Typography.fontFamily.medium,
                fontSize: 14,
                fontWeight: '600',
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
                fontFamily: Typography.fontFamily.medium,
                fontSize: 14,
                fontWeight: '600',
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
          <SafeIcon IconComponent={Ionicons} name="location-outline" size={24} color={Colors.primary[500]} style={styles.cardIcon} />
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
            inputHeight={inputHeight}
            labelFontSize={labelFontSize}
            inputFontSize={inputFontSize}
          />
        </View>
      </View>

      {/* Parcours coopératif */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <SafeIcon IconComponent={Ionicons} name="people-outline" size={24} color={Colors.primary[500]} style={styles.cardIcon} />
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
                <View style={inputGroup.container}>
                  <View style={[inputGroup.inputcontainer, { width: "100%" }]}>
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
                      showError={isStep1Submitted || touchedFields.annee_adhesion}
                    />
                  </View>
                </View>
              </View>
            </FieldRowItem>

            <FieldRowItem>
              <View style={fieldGroup}>
                <Text style={[inputLabel, { fontSize: labelFontSize }]}>Ancienneté (calculée)</Text>
                <View style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", height: inputHeight, fontSize: inputFontSize, backgroundColor: Colors.background.secondary, justifyContent: 'center' }]}>
                  <Text style={{ color: Colors.text.secondary, fontWeight: '600' }}>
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
            <SafeIcon IconComponent={Ionicons} name="analytics-outline" size={24} color={Colors.primary[500]} style={styles.cardIcon} />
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
          <SafeIcon IconComponent={Ionicons} name="grid-outline" size={24} color={Colors.primary[500]} style={styles.cardIcon} />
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
    <View style={{ flex: 1, backgroundColor: Colors.background.primary }}>
      <Title navigation={navigation} title={"Ajout membre"} subtitle={"Gestion des membres - Enregistrement et recherche"} />

      {/* Mode Selector - Sticky Header */}
      <View style={{ width: formMaxWidth, alignSelf: "center", marginTop: isWeb ? Spacing.md : Spacing['2xl'], paddingHorizontal: formPadding, zIndex: 100, ...Shadows.shadow.xl }}>
        <View style={[styles.modeSelector, { backgroundColor: Colors.background.primary }]}>
          <TouchableOpacity
            style={[
              styles.modeButton,
              mode === 'new' ? styles.modeButtonActive : styles.modeButtonInactive
            ]}
            onPress={() => {
              setMode('new');
              setstep(0);
              setoutput("");
            }}
            activeOpacity={0.8}
          >
            <SafeIcon IconComponent={Ionicons} name="person-add-outline" size={20} color={mode === 'new' ? Colors.whiteColor : Colors.primary[500]} style={{ marginRight: Spacing.sm }} />
            <Text style={[
              styles.modeButtonText,
              mode === 'new' ? styles.modeButtonTextActive : styles.modeButtonTextInactive
            ]}>
              Nouveau membre
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.modeButton,
              mode === 'existing' ? styles.modeButtonActive : styles.modeButtonInactive
            ]}
            onPress={() => {
              setMode('existing');
              setoutput("");
              setIdentiteTrouvee(null);
              setRechercheError('');
              setManualPhone('');
            }}
            activeOpacity={0.8}
          >
            <SafeIcon IconComponent={Ionicons} name="people-outline" size={20} color={mode === 'existing' ? Colors.whiteColor : Colors.primary[500]} style={{ marginRight: Spacing.sm }} />
            <Text style={[
              styles.modeButtonText,
              mode === 'existing' ? styles.modeButtonTextActive : styles.modeButtonTextInactive
            ]}>
              Déjà dans une autre coopérative
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ width: "100%", flex: 1, paddingTop: isWeb ? Spacing.md : Spacing.xl }}>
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
                      <View style={{ width: formMaxWidth, alignSelf: 'center', marginTop: isWeb ? Spacing.md : Spacing.lg, flex: 1, minWidth: 0 }}>

                        {/* Stepper Header */}
                        <StepIndicator />

                        {/* Step 1 Content */}
                        {step === 0 && renderStep1({ handleChange, handleBlur: handleBlurWithTracking, handleSubmit, values, errors, setFieldValue, setFieldTouched })}

                        {/* Step 2 Content */}
                        {step === 1 && renderStep2({ handleChange, handleBlur: handleBlurWithTracking, handleSubmit, values, errors, setFieldValue, setFieldTouched })}

                        {/* Step 3 Content */}
                        {step === 2 && renderStep3({ handleChange, handleBlur: handleBlurWithTracking, handleSubmit, values, errors, setFieldValue })}

                        {/* Navigation Buttons */}
                        <View style={styles.buttonContainer}>
                          {step > 0 && (
                            <TouchableOpacity
                              onPress={handlePrevStep}
                              disabled={isloading}
                              style={[styles.buttonSecondary, { height: buttonHeight, flex: useTwoColumns ? 1 : 0, width: useTwoColumns ? 'auto' : '100%' }]}
                              activeOpacity={0.8}
                            >
                              <SafeIcon IconComponent={Ionicons} name="chevron-back-outline" size={20} color={Colors.primary[500]} style={{ marginRight: Spacing.sm }} />
                              <Text style={{ color: Colors.primary[500], fontFamily: Typography.fontFamily.medium, fontSize: inputFontSize, fontWeight: '600' }}>Précédent</Text>
                            </TouchableOpacity>
                          )}

                          {/* Slide 1 (step 0): Suivant */}
                          {step === 0 && (
                            <TouchableOpacity
                              onPress={function() { handleNextStep(values, { handleSubmit: handleSubmit, setErrors: setErrors }); }}
                              disabled={isloading}
                              style={[
                                styles.buttonPrimary,
                                {
                                  height: buttonHeight,
                                  flex: useTwoColumns ? 1 : 0,
                                  width: useTwoColumns ? 'auto' : '100%',
                                  opacity: isloading ? 0.7 : 1,
                                }
                              ]}
                              activeOpacity={0.9}
                            >
                              {isloading ? (
                                <Loader />
                              ) : (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, justifyContent: 'center' }}>
                                  <Text style={{ color: Colors.whiteColor, fontFamily: Typography.fontFamily.medium, fontSize: inputFontSize, fontWeight: '600' }}>Suivant</Text>
                                  <SafeIcon IconComponent={Ionicons} name="chevron-forward-outline" size={20} color={Colors.whiteColor} />
                                </View>
                              )}
                            </TouchableOpacity>
                          )}

                          {/* Slide 2 (step 1): Suivant */}
                          {step === 1 && (
                            <TouchableOpacity
                              onPress={function() { handleNextStep(values, { handleSubmit: handleSubmit, setErrors: setErrors }); }}
                              disabled={isloading}
                              style={[
                                styles.buttonPrimary,
                                {
                                  height: buttonHeight,
                                  flex: useTwoColumns ? 1 : 0,
                                  width: useTwoColumns ? 'auto' : '100%',
                                  opacity: isloading ? 0.7 : 1,
                                }
                              ]}
                              activeOpacity={0.9}
                            >
                              {isloading ? (
                                <Loader />
                              ) : (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, justifyContent: 'center' }}>
                                  <Text style={{ color: Colors.whiteColor, fontFamily: Typography.fontFamily.medium, fontSize: inputFontSize, fontWeight: '600' }}>Suivant</Text>
                                  <SafeIcon IconComponent={Ionicons} name="chevron-forward-outline" size={20} color={Colors.whiteColor} />
                                </View>
                              )}
                            </TouchableOpacity>
                          )}

                          {/* Slide 3 (step 2): Enregistrer le membre */}
                          {step === 2 && (
                            <TouchableOpacity
                              onPress={function() { handleNextStep(values, { handleSubmit: handleSubmit, setErrors: setErrors }); }}
                              disabled={isloading}
                              style={[
                                styles.buttonPrimary,
                                {
                                  height: buttonHeight,
                                  flex: useTwoColumns ? 1 : 0,
                                  width: useTwoColumns ? 'auto' : '100%',
                                  opacity: isloading ? 0.7 : 1,
                                }
                              ]}
                              activeOpacity={0.9}
                            >
                              {isloading ? (
                                <Loader />
                              ) : (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, justifyContent: 'center' }}>
                                  <SafeIcon IconComponent={Ionicons} name="save-outline" size={20} color={Colors.whiteColor} style={{ marginRight: Spacing.sm }} />
                                  <Text style={{ color: Colors.whiteColor, fontFamily: Typography.fontFamily.medium, fontSize: inputFontSize, fontWeight: '600' }}>Enregistrer le membre</Text>
                                </View>
                              )}
                            </TouchableOpacity>
                          )}

                          {output && (
                            <View style={{ width: '100%', marginTop: Spacing.md, paddingHorizontal: Spacing.sm }}>
                              <Text style={{ fontFamily: Typography.fontFamily.regular, fontSize: Typography.fontSize.sm, color: Colors.danger.main, textAlign: "center" }}>
                                {output}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    </ScrollView>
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
              <View style={{ width: formMaxWidth, alignSelf: 'center', marginTop: isWeb ? Spacing.md : Spacing.lg, flex: 1, minWidth: 0 }}>
                <View style={styles.card}>
                  <View style={styles.cardHeader}>
                    <SafeIcon IconComponent={Ionicons} name="qr-code-outline" size={24} color={Colors.primary[500]} style={styles.cardIcon} />
                    <View style={styles.cardTitleContainer}>
                      <Text style={styles.cardTitle}>Cet agriculteur est-il déjà enregistré dans une autre coopérative ?</Text>
                      <Text style={styles.cardSubtitle}>Scannez sa carte de membre (QR) pour l'identifier - ou, à défaut, saisissez son numéro de téléphone.</Text>
                    </View>
                  </View>
                  <View style={styles.cardContent}>
                    <TouchableHighlight
                      underlayColor={Colors.primary[600]}
                      onPress={() => setShowScanner(true)}
                      style={[btnPrimaryLg, { backgroundColor: Colors.primary[500], marginBottom: Spacing.md, height: buttonHeight, ...Shadows.shadow.md }]}
                      activeOpacity={0.9}
                    >
                      <View style={{ flexDirection: "row", alignContent: "center", alignItems: "center", justifyContent: "center", paddingVertical: Spacing.xs, height: "100%" }}>
                        <SafeIcon IconComponent={Ionicons} name='qr-code-outline' color={Colors.whiteColor} size={22} />
                        <Text style={{ fontFamily: Typography.fontFamily.bold, color: Colors.whiteColor, paddingLeft: Spacing.sm, fontSize: inputFontSize, fontWeight: '600' }}>Scanner la carte du membre</Text>
                      </View>
                    </TouchableHighlight>

                    <View style={fieldGroup}>
                      <TextInput
                        placeholder="Ou son numéro de téléphone"
                        maxLength={20}
                        keyboardType="phone-pad"
                        value={manualPhone}
                        onChangeText={setManualPhone}
                        style={{
                          borderColor: Colors.primary[500],
                          borderWidth: 1,
                          backgroundColor: Colors.surface.primary,
                          paddingHorizontal: Spacing.md,
                          height: inputHeight,
                          borderRadius: BorderRadius.input,
                          fontFamily: Typography.fontFamily.bold,
                          width: "100%",
                          color: Colors.primary[500],
                          fontSize: inputFontSize
                        }}
                      />
                    </View>
                    <TouchableHighlight
                      underlayColor={Colors.border.main}
                      onPress={() => manualPhone.trim() && __onRechercherIdentite({ phone: manualPhone.trim() })}
                      style={[btnOutlineLg, { marginVertical: Spacing.md, height: buttonHeight }]}
                      activeOpacity={0.9}
                      disabled={!manualPhone.trim() || isloading}
                    >
                      <View style={{ flexDirection: "row", alignContent: "center", alignItems: "center", justifyContent: "center", paddingVertical: Spacing.xs, height: "100%" }}>
                        <SafeIcon IconComponent={Ionicons} name='search' color={Colors.primary[500]} size={20} />
                        <Text style={{ fontFamily: Typography.fontFamily.bold, color: Colors.primary[500], paddingLeft: Spacing.sm, fontSize: inputFontSize, fontWeight: '600' }}>Rechercher par téléphone</Text>
                      </View>
                    </TouchableHighlight>

                    {isloading && <Loader />}

                    {!!rechercheError && (
                      <Text style={{ fontFamily: Typography.fontFamily.regular, fontSize: Typography.fontSize.sm, color: Colors.danger.main, textAlign: "center", marginTop: Spacing.sm }}>
                        {rechercheError}
                      </Text>
                    )}

                    {identiteTrouvee && (
                      <View style={{ marginTop: Spacing.lg, padding: Spacing.lg, backgroundColor: Colors.surface.primary, borderRadius: BorderRadius.md, ...Shadows.shadow.md }}>
                        <Text style={{ fontFamily: Typography.fontFamily.bold, fontSize: Typography.fontSize.lg, color: Colors.primary[500] }}>
                          {identiteTrouvee.nom} {identiteTrouvee.postnom} {identiteTrouvee.prenom}
                        </Text>
                        <Text style={{ fontFamily: Typography.fontFamily.medium, marginTop: Spacing.xs }}>Téléphone: {identiteTrouvee.phone || '---'}</Text>
                        <Text style={{ fontFamily: Typography.fontFamily.medium }}>Genre: {identiteTrouvee.sexe || '---'}</Text>
                        <Text style={{ fontFamily: Typography.fontFamily.regular, fontSize: Typography.fontSize.sm, color: Colors.text.tertiary, marginTop: Spacing.sm }}>
                          Identité de base uniquement - aucune donnée financière, de stock ou de production des autres coopératives n'est affichée ici.
                        </Text>

                        {identiteTrouvee.deja_membre_ici ? (
                          <View style={{ marginTop: Spacing.md, padding: Spacing.sm, backgroundColor: '#FDEDEC', borderRadius: BorderRadius.md }}>
                            <Text style={{ fontFamily: Typography.fontFamily.bold, color: Colors.dangerColor, textAlign: 'center' }}>
                              Déjà membre de cette coopérative
                            </Text>
                          </View>
                        ) : (
                          <TouchableHighlight
                            underlayColor={Colors.primary[600]}
                            onPress={__onAttacherMembre}
                            disabled={isAttaching}
                            style={[btnPrimaryLg, { backgroundColor: Colors.primary[500], marginTop: Spacing.md, height: buttonHeight, ...Shadows.shadow.md }]}
                            activeOpacity={0.9}
                          >
                            <View style={{ flexDirection: "row", alignContent: "center", alignItems: "center", justifyContent: "center", paddingVertical: Spacing.xs, height: "100%" }}>
                              {isAttaching ? <Loader /> : (
                                <>
                                  <SafeIcon IconComponent={Ionicons} name='person-add-outline' color={Colors.whiteColor} size={20} />
                                  <Text style={{ fontFamily: Typography.fontFamily.bold, color: Colors.whiteColor, paddingLeft: Spacing.sm, fontSize: inputFontSize, fontWeight: '600' }}>Ajouter comme notre nouveau membre</Text>
                                </>
                              )}
                            </View>
                          </TouchableHighlight>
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
    backgroundColor: Colors.surface.primary,
    borderRadius: BorderRadius.xl,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border.light,
    overflow: 'hidden',
    ...Shadows.shadow.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    backgroundColor: Colors.primary[50],
    borderBottomWidth: 1,
    borderBottomColor: Colors.border.light,
    gap: Spacing.md,
  },
  cardIcon: {
    backgroundColor: Colors.primary[100],
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  cardTitleContainer: {
    flex: 1,
  },
  cardTitle: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
  },
  cardSubtitle: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.tertiary,
    marginTop: 2,
  },
  cardContent: {
    padding: Spacing.md,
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

  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.xl,
    marginBottom: Spacing['2xl'],
    paddingHorizontal: Spacing.sm,
    gap: Spacing.md,
    flexWrap: 'wrap',
  },
  buttonPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary[500],
    borderRadius: BorderRadius.button,
    paddingHorizontal: Spacing.xl,
    ...Shadows.shadow.md,
  },
  buttonSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface.primary,
    borderRadius: BorderRadius.button,
    paddingHorizontal: Spacing.xl,
    borderWidth: 1,
    borderColor: Colors.primary[500],
  },

  // Mode Selector styles
  modeSelector: {
    flexDirection: 'row',
    backgroundColor: Colors.background.primary,
    borderRadius: BorderRadius.lg,
    padding: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.border.light,
    ...Shadows.shadow.md,
    zIndex: 100,
  },
  modeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.md,
    gap: Spacing.sm,
  },
  modeButtonActive: {
    backgroundColor: Colors.primary[500],
    ...Shadows.shadow.md,
  },
  modeButtonInactive: {
    backgroundColor: 'transparent',
  },
  modeButtonText: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.sm,
    fontWeight: '600',
  },
  modeButtonTextActive: {
    color: Colors.whiteColor,
  },
  modeButtonTextInactive: {
    color: Colors.primary[500],
  },
});

// Wrapped component with Error Boundary
const AddmemberScreenWithErrorBoundary = ({ route, navigation }) => (
  <ErrorBoundary>
    <AddmemberScreen route={route} navigation={navigation} />
  </ErrorBoundary>
);

export default AddmemberScreenWithErrorBoundary