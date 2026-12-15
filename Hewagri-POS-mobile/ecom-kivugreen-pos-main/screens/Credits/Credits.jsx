import * as React from "react";
import { Title } from "../../components/Title/Title";
import {
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  StyleSheet,
  Platform,
  Alert,
  KeyboardAvoidingView,
  Keyboard,
  Dimensions,
  FlatList,
  ActivityIndicator,
} from "react-native";
import { Dims } from "../../assets/dimensions/Dimemensions";
import Snackbar from "react-native-snackbar";
import { CustomDropdown } from "../../components/CustomDropdown/CustomDropdown";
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
} from "../../assets/styles/Styles";
import { Formik, Form, Field } from "formik";
import * as Yup from "yup";
import { Entypo, Ionicons, MaterialIcons, Feather } from "@expo/vector-icons";
import SegmentedControl from "@react-native-segmented-control/segmented-control";
import { EmptyList } from "../../components/Emptylist/com.emptylist";
import { onRunExternalRQST } from "../../services/communications";
import { Shadows as DesignTokenShadows } from "../../assets/tokens/DesignTokens";
import {
  belongsToThisCooperative,
  checkIfExpired,
  decodeBase64,
  differenceBetweenDates,
  differenceInMonths,
  formatDate,
  genders,
  randomLongNumber,
  randomString,
  unixToDate,
  normalizeString,
} from "../../assets/helper/helper.all";
import { BarcodereaderComponenent } from "../../components/Scanner/ScannerComponent";
import { routes } from "../../assets/helper/helper.routes";
import DialogBox from "react-native-dialogbox";
import DatePicker from "react-native-date-picker";
import { useWindowDimensions } from "react-native";
import {
  BlocSection,
  Compteur,
  SelecteurMotifs,
  SelecteurGaranties,
  RecapDemande,
  REFERENTIEL_SECOURS,
  CODE_AUTRE,
  formatMontant,
} from "../../components/CreditDemande/CreditDemandeBlocs";

const DUREES_MOIS = [3, 6, 9, 12, 18, 24];

// Web-compatible DatePicker fallback
const WebDatePicker = ({ open, date, onConfirm, onCancel, ...props }) => {
  const [localDate, setLocalDate] = React.useState(date);
  const inputRef = React.useRef(null);

  const handleChange = (e) => {
    const newDate = new Date(e.target.value);
    setLocalDate(newDate);
    onConfirm(newDate);
  };

  const handleBlur = (e) => {
    // Don't call onCancel immediately on blur, let the user pick a date
    // onCancel will be called when the picker closes or user clicks away
  };

  // Focus on mount (only on web when open)
  React.useEffect(() => {
    if (Platform.OS === "web" && open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  if (Platform.OS !== "web") {
    return null;
  }

  // Only render when open to avoid issues with native date picker
  if (!open) {
    return null;
  }

  // Use a safe wrapper to avoid "Unexpected text node" errors on React Native Web
  // The native <input type="date"> is rendered inside a View (div on web)
  // Ensure no text nodes can leak by using a proper React element structure
  return (
    <View style={styles.webDatePickerContainer}>
      <input
        ref={inputRef}
        type="date"
        value={localDate ? localDate.toISOString().split("T")[0] : ""}
        onChange={handleChange}
        onBlur={handleBlur}
        style={styles.webDateInput}
        // Prevent any text node issues by ensuring proper attributes
        autoComplete="off"
      />
    </View>
  );
};
// Saison agricole (campagne A/B/C) + année - même convention que
// Approvisionnement/Approvisionnnement.jsx (SAISON_OPTIONS/ANNEES_OPTIONS).
const SAISON_OPTIONS = [
  { id: "A", label: "Saison A", mois: "Septembre à Janvier" },
  { id: "B", label: "Saison B", mois: "Février à Juin" },
  { id: "C", label: "Saison C", mois: "Juillet à Août" },
];
const ANNEE_COURANTE = new Date().getFullYear();
const ANNEES_OPTIONS = [0, 1, 2, 3, 4].map((offset) => ANNEE_COURANTE - offset);

export const CreditsScreen = ({ route, navigation }) => {
  const { width, height } = useWindowDimensions();
  const isWeb = Platform.OS === "web";
  const isDesktop = isWeb && width > 768;
  const isTablet = isWeb && width >= 768 && width < 1024;

  const formMaxWidth = isDesktop ? 680 : isTablet ? 600 : "100%";
  const formPadding = isDesktop ? 32 : isTablet ? 24 : 16;
  const inputHeight = ComponentTokens.input.height.md;
  const labelFontSize = 14;
  const inputFontSize = 14;

  const { width: screenWidth } = Dimensions.get("window");
  const isDesktopLayout = screenWidth >= Layout.breakpoints.lg;
  const isTabletLayout =
    screenWidth >= Layout.breakpoints.md && screenWidth < Layout.breakpoints.lg;

  const responsiveStyle = {
    container: {
      flex: 1,
      width: isDesktopLayout ? "50%" : "100%",
      maxWidth: isDesktopLayout ? 600 : "100%",
      alignSelf: "center",
    },
  };

  const { idcooperative, user, token } = global;
  const {
    num_enregistrement,
    phone,
    sigle,
    cooperative,
    adresse,
    __tbl_ecom_users,
  } = global.coopec || {};
  const [isloading, setisloading] = React.useState();
  const [output, setoutput] = React.useState("");
  const [step, setstep] = React.useState(0);
  const [rescann, setrescann] = React.useState(false);
  const [customer, setcustomer] = React.useState({});
  const [open, setOpen] = React.useState(false);
  const [date, setDate] = React.useState(new Date());
  // Saison/année de la demande (optionnel) + taux de change plateforme
  // (affichage d'un équivalent CDF/USD à titre indicatif - voir
  // /configurations/get, même convention que la commande de carte membre).
  const [campagne, setCampagne] = React.useState("");
  const [anneeCredit, setAnneeCredit] = React.useState(ANNEE_COURANTE);
  const [tauxChange, setTauxChange] = React.useState(null);
  // Ciblage bancaire de l'alerte (voir controller.credits.ts add()) :
  // par défaut toutes les banques partenaires actives reçoivent l'alerte ;
  // modeBanques='select' permet de n'en cibler qu'une ou plusieurs.
  const [banquesActives, setBanquesActives] = React.useState([]);
  const [modeBanques, setModeBanques] = React.useState("toutes");
  const [banquesCiblees, setBanquesCiblees] = React.useState([]);
  React.useEffect(() => {
    onRunExternalRQST({ method: "GET", url: "/banks/list/actifs" }, (err, done) => {
      if (done && done.status === 200) setBanquesActives(done.data?.rows || []);
    });
  }, []);
  const ref = React.useRef();

  // Objet du financement (multi-sélection + « autre ») et garanties
  // proposées - voir components/CreditDemande et helper.creditmotifs.ts.
  const [referentiel, setReferentiel] = React.useState(REFERENTIEL_SECOURS);
  const [motifsSel, setMotifsSel] = React.useState([]);
  const [motifAutre, setMotifAutre] = React.useState("");
  const [aGarantie, setAGarantie] = React.useState(null);
  const [garantiesSel, setGarantiesSel] = React.useState([]);
  const [garantieAutre, setGarantieAutre] = React.useState("");
  const [tentative, setTentative] = React.useState(false);
  React.useEffect(() => {
    onRunExternalRQST({ method: "GET", url: "/credits/referentiel/motifs-garanties" }, (err, done) => {
      if (done && done.status === 200 && done.data?.motifs?.length) setReferentiel(done.data);
    });
  }, []);
  // Membre transmis par le profil agriculteur (MemberMiniDashboard) :
  // la demande s'ouvre directement « Pour un membre », membre prérempli.
  const membreChoisi = !!(customer && customer.id);
  React.useEffect(() => {
    const pre = route?.params?.preselectedMember;
    if (pre && pre.id) {
      setcustomer(pre);
      setstep(1);
    }
  }, [route?.params?.preselectedMember]);

  const erreursMotifsGaranties = () => {
    const e = {};
    if (motifsSel.length === 0) e.motifs = "Sélectionnez au moins un motif de crédit.";
    else if (motifsSel.includes(CODE_AUTRE) && !motifAutre.trim()) e.motifs = "Précisez l'autre motif.";
    if (aGarantie === null) e.garanties = "Indiquez si une garantie est proposée (Oui ou Non).";
    else if (aGarantie && garantiesSel.length === 0) e.garanties = "Sélectionnez au moins une garantie, ou répondez « Non ».";
    else if (aGarantie && garantiesSel.some((g) => g.code === CODE_AUTRE) && !garantieAutre.trim())
      e.garanties = "Décrivez l'autre garantie.";
    return e;
  };
  const reinitialiserMotifsGaranties = () => {
    setMotifsSel([]);
    setMotifAutre("");
    setAGarantie(null);
    setGarantiesSel([]);
    setGarantieAutre("");
    setTentative(false);
  };

  React.useEffect(() => {
    onRunExternalRQST({ method: "GET", url: "/configurations/get" }, (err, done) => {
      if (done && done.status === 200) setTauxChange(done.data?.taux_change || null);
    });
  }, []);

  // Scanner state
  const [showScanner, setShowScanner] = React.useState(false);
  const [scannerError, setScannerError] = React.useState(null);
  const [scannerKey, setScannerKey] = React.useState(0);

  // State for code search (mode: 'code')
  const [searchCode, setSearchCode] = React.useState("");
  const [searchCodeValid, setSearchCodeValid] = React.useState(null);
  const [searchCodeMember, setSearchCodeMember] = React.useState({});
  const [codeSearchResults, setCodeSearchResults] = React.useState([]);
  const [isSearchingCode, setIsSearchingCode] = React.useState(false);
  const [codeSearchDebounceTimer, setCodeSearchDebounceTimer] =
    React.useState(null);

  // State for name search (mode: 'name')
  const [searchName, setSearchName] = React.useState("");
  const [nameSearchResults, setNameSearchResults] = React.useState([]);
  const [isSearchingNames, setIsSearchingNames] = React.useState(false);
  const [selectedMember, setSelectedMember] = React.useState(null);
  const [nameSearchDebounceTimer, setNameSearchDebounceTimer] =
    React.useState(null);

  // State for scan mode selection
  const [scanMode, setScanMode] = React.useState("qr"); // 'qr', 'code', 'name'

  // Member cache state (loaded from API, used for instant search)
  const [memberCache, setMemberCache] = React.useState([]);
  const [isLoadingMembers, setIsLoadingMembers] = React.useState(false);

  // Mode configuration
  const MODES = [
    {
      id: "qr",
      label: "Scanner QR",
      icon: Ionicons,
      iconName: "qr-code",
      desc: "Caméra / Webcam",
    },
    {
      id: "code",
      label: "Recherche par code",
      icon: Entypo,
      iconName: "keyboard",
      desc: "QR / ID / Carte",
    },
    {
      id: "name",
      label: "Recherche par nom",
      icon: Feather,
      iconName: "user-check",
      desc: "Nom / Prénom",
    },
  ];

  // Load cooperative members from API into local cache
  const loadMemberCache = async () => {
    if (memberCache.length > 0) return; // Already loaded

    setIsLoadingMembers(true);
    try {
      onRunExternalRQST(
        {
          method: "GET",
          url: `/members/list/bycooperative/${idcooperative}`,
        },
        (err, done) => {
          setIsLoadingMembers(false);
          if (done && done.status === 200 && done.data?.rows?.length > 0) {
            const { rows: members } = done.data;

            // Transform to flat member objects with all needed fields
            // Filter out admin accounts (typeaccount === 2)
            const transformed = members
              .filter((m) => {
                const user = m.__tbl_ecom_user || m;
                return user.typeaccount !== 2; // Exclude Coop Admin
              })
              .map((m) => {
                const user = m.__tbl_ecom_user || m;
                const memberInfo = m.__tbl_ecom_hasmembers || m;
                return {
                  id: user.id,
                  nom: user.nom || "",
                  postnom: user.postnom || "",
                  prenom: user.prenom || "",
                  phone: user.phone || "",
                  email: user.email || "",
                  code: memberInfo.carte || "", // member card number
                  qrcode: memberInfo.qrcode || "",
                  idcooperative: idcooperative,
                  typeaccount: user.typeaccount || 0,
                };
              });

            setMemberCache(transformed);
            console.log(
              "[Credits] Member cache loaded:",
              transformed.length,
              "members",
            );
          } else {
            console.warn(
              "[Credits] Failed to load member cache:",
              done?.message,
            );
          }
        },
      );
    } catch (error) {
      console.error("[Credits] Error loading member cache:", error);
      setIsLoadingMembers(false);
    }
  };

  // Sort and filter members based on query
  const filterAndSortMembers = (members, query, searchFields) => {
    if (!query || !query.trim()) return [];

    const normalizedQuery = normalizeString(query.trim().toLowerCase());
    if (!normalizedQuery) return [];

    // Score each member for relevance
    const scored = members.map((member) => {
      let score = 0;
      let matchType = "none";

      searchFields.forEach((field) => {
        const value = normalizeString((member[field] || "").toLowerCase());
        if (!value) return;

        if (value.startsWith(normalizedQuery)) {
          score += 1000; // Highest priority: starts with
          matchType = "startsWith";
        } else if (value.includes(normalizedQuery)) {
          score += 100; // Medium priority: contains
          if (matchType !== "startsWith") matchType = "includes";
        }
      });

      return { member, score, matchType };
    });

    // Filter scored > 0 and sort
    return scored
      .filter((item) => item.score > 0)
      .sort((a, b) => {
        // Primary: startsWith before includes
        if (a.matchType !== b.matchType) {
          return a.matchType === "startsWith" ? -1 : 1;
        }
        // Secondary: alphabetical by nom, postnom
        const nameA =
          `${a.member.nom} ${a.member.postnom} ${a.member.prenom}`.toLowerCase();
        const nameB =
          `${b.member.nom} ${b.member.postnom} ${b.member.prenom}`.toLowerCase();
        return nameA.localeCompare(nameB);
      })
      .map((item) => item.member);
  };

  const creditSchema = Yup.object().shape({
    montant: Yup.number()
      .typeError("Le montant doit être un nombre.")
      .positive("Le montant doit être supérieur à 0.")
      .required("Saisissez le montant du crédit."),
    currency: Yup.string().required("Choisissez la devise."),
    periode_remboursement: Yup.number()
      .typeError("Choisissez la durée de remboursement.")
      .positive("La durée doit être d'au moins 1 mois.")
      .required("Choisissez la durée de remboursement."),
  });

  const __handleSubmit = async ({ values, helpers }) => {
    const { montant, currency, periode_remboursement } = values;

    setTentative(true);
    if (Object.keys(erreursMotifsGaranties()).length > 0) {
      setoutput("Complétez le motif et la garantie avant de confirmer.");
      return;
    }
    setoutput("");

    // Crédit MEMBRE dès qu'un membre a été choisi (scan / code / nom) : le
    // choix d'un membre ramène sur l'onglet 0, donc `step` ne suffit pas -
    // avant ce correctif, toute demande membre partait en crédit coopérative
    // (id_member=null, parseInt sur un objet).
    const idMembre = customer && customer.id ? parseInt(customer.id) : NaN;
    const isCooperativeCredit = isNaN(idMembre);

    const data = {
      id_cooperative: idcooperative,
      id_member: isCooperativeCredit ? null : idMembre,
      type_credit: isCooperativeCredit ? 'cooperative' : 'member',
      currency,
      motifs: motifsSel,
      motif_autre: motifsSel.includes(CODE_AUTRE) ? motifAutre.trim() : undefined,
      a_garantie: aGarantie,
      garanties: aGarantie
        ? garantiesSel.map((g) => ({
            code: g.code,
            libelle: g.code === CODE_AUTRE ? garantieAutre.trim() : undefined,
            valeur_cdf: g.valeur_cdf ? Number(g.valeur_cdf) : null,
          }))
        : [],
      periode_remboursement: parseInt(periode_remboursement),
      montant: parseFloat(montant),
      campagne: campagne || undefined,
      annee: anneeCredit,
      // 'toutes' (défaut) -> banques_cibles=undefined, le backend stocke
      // alors null (voir helper.creditrequest.ts normaliserBanquesCibles).
      banques_cibles: modeBanques === "select" ? banquesCiblees : undefined,
    };

    if (modeBanques === "select" && banquesCiblees.length === 0) {
      Snackbar.show({
        text: "Veuillez sélectionner au moins une banque, ou choisir \"Toutes les banques\".",
        duration: Snackbar.LENGTH_LONG,
        backgroundColor: Colors.dangerColor,
      });
      setisloading(false);
      return;
    }

    setisloading(true);
    onRunExternalRQST(
      {
        url: "/credits/credit/add",
        data,
        method: "POST",
      },
      (err, done) => {
        setisloading(false);
        console.log("====================================");
        console.log(" =====> ", done, err);
        console.log("====================================");
        if (done) {
          const { status, data, message } = done;
          if (status === 200) {
            Snackbar.show({
              text: "Demande de crédit enregistrée et transmise aux banques.",
              duration: Snackbar.LENGTH_LONG,
              backgroundColor: Colors.successColor,
            });
            helpers?.resetForm();
            reinitialiserMotifsGaranties();
            setDate(new Date());
            if (!isCooperativeCredit) {
              setcustomer({});
              setrescann(true);
            }
          } else {
            const raison = typeof data === "string" ? data : typeof message === "string" ? message : "";
            setoutput(raison || "La demande n'a pas pu être enregistrée. Vérifiez les informations saisies.");
            Snackbar.show({
              text: raison || "Erreur d'enregistrement, vérifiez les informations et réessayez.",
              duration: Snackbar.LENGTH_LONG,
              backgroundColor: Colors.dangerColor,
            });
          }
        } else {
          Snackbar.show({
            text: "Erreur d'enregistrement vient de se produire !, réessayer un peu plus tard",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.dangerColor,
          });
        }
      },
    );
  };

  const tabs = [
    {
      name: "Pour la coopérative",
      key: 0,
      content: (
        <>
          <EmptyList />
        </>
      ),
    },
    {
      name: "Pour un membre",
      key: 1,
      content: (
        <>
          <EmptyList />
        </>
      ),
    },
  ];

  React.useEffect(() => {
    if (step === 1 && memberCache.length === 0 && !isLoadingMembers) {
      loadMemberCache();
    }
  }, [step]);

  // Cleanup scanner when mode changes away from QR
  React.useEffect(() => {
    if (scanMode !== "qr") {
      setShowScanner(false);
      setScannerError(null);
    }
  }, [scanMode]);

  // Cleanup debounce timers on unmount
  React.useEffect(() => {
    return () => {
      if (codeSearchDebounceTimer) clearTimeout(codeSearchDebounceTimer);
      if (nameSearchDebounceTimer) clearTimeout(nameSearchDebounceTimer);
    };
  }, []);

  // Handle mode change
  const handleModeChange = (modeId) => {
    setScanMode(modeId);
    // Reset all states
    setSearchCode("");
    setSearchCodeValid(null);
    setSearchCodeMember({});
    setCodeSearchResults([]);
    setSearchName("");
    setNameSearchResults([]);
    setSelectedMember(null);
    setScannerError(null);
    if (codeSearchDebounceTimer) clearTimeout(codeSearchDebounceTimer);
    if (nameSearchDebounceTimer) clearTimeout(nameSearchDebounceTimer);

    if (modeId === "qr") {
      setShowScanner(true);
      setScannerKey((prev) => prev + 1); // Remount scanner
    } else {
      setShowScanner(false);
    }
  };

  // Debounced search for code (partial matching)
  const debouncedCodeSearch = (query) => {
    if (codeSearchDebounceTimer) clearTimeout(codeSearchDebounceTimer);
    const timer = setTimeout(() => {
      performCodeSearch(query);
    }, 300);
    setCodeSearchDebounceTimer(timer);
  };

  // Debounced search for name (partial matching)
  const debouncedNameSearch = (query) => {
    if (nameSearchDebounceTimer) clearTimeout(nameSearchDebounceTimer);
    const timer = setTimeout(() => {
      performNameSearch(query);
    }, 300);
    setNameSearchDebounceTimer(timer);
  };

  // Perform code search (partial matching on ID, card, QR)
  const performCodeSearch = async (query) => {
    const trimmedQuery = query.trim();
    if (!trimmedQuery || trimmedQuery.length < 1) {
      setCodeSearchResults([]);
      return;
    }

    setIsSearchingCode(true);

    // Ensure member cache is loaded
    if (memberCache.length === 0 && !isLoadingMembers) {
      await loadMemberCache();
    }

    // Search in member cache
    const results = filterAndSortMembers(memberCache, trimmedQuery, [
      "code",
      "id",
    ]);
    setCodeSearchResults(results);
    setIsSearchingCode(false);

    // If no results in cache and not loading, try API as fallback
    if (results.length === 0 && !isLoadingMembers) {
      try {
        onRunExternalRQST(
          {
            method: "GET",
            url: `/members/list/bycooperative/${idcooperative}`,
          },
          (err, done) => {
            if (done && done.status === 200 && done.data?.rows?.length > 0) {
              const { rows: members } = done.data;
              const transformed = members
                .filter((m) => {
                  const user = m.__tbl_ecom_user || m;
                  return user.typeaccount !== 2;
                })
                .map((m) => {
                  const user = m.__tbl_ecom_user || m;
                  const memberInfo = m.__tbl_ecom_hasmembers || m;
                  return {
                    id: user.id,
                    nom: user.nom || "",
                    postnom: user.postnom || "",
                    prenom: user.prenom || "",
                    phone: user.phone || "",
                    email: user.email || "",
                    code: memberInfo.carte || "",
                    qrcode: memberInfo.qrcode || "",
                    idcooperative: idcooperative,
                    typeaccount: user.typeaccount || 0,
                  };
                });

              const apiResults = filterAndSortMembers(
                transformed,
                trimmedQuery,
                ["code", "id"],
              );
              if (apiResults.length > 0) {
                setCodeSearchResults(apiResults);
              }
            }
          },
        );
      } catch (error) {
        console.error("[performCodeSearch] API fallback error:", error);
      }
    }
  };

  // Perform name search (partial matching on nom, postnom, prenom, phone)
  const performNameSearch = async (query) => {
    const trimmedQuery = query.trim();
    if (!trimmedQuery || trimmedQuery.length < 1) {
      setNameSearchResults([]);
      return;
    }

    setIsSearchingNames(true);

    // Ensure member cache is loaded
    if (memberCache.length === 0 && !isLoadingMembers) {
      await loadMemberCache();
    }

    // Search in member cache
    const results = filterAndSortMembers(memberCache, trimmedQuery, [
      "nom",
      "postnom",
      "prenom",
      "phone",
    ]);
    setNameSearchResults(results);
    setIsSearchingNames(false);

    // If no results in cache and not loading, try API as fallback
    if (results.length === 0 && !isLoadingMembers) {
      try {
        onRunExternalRQST(
          {
            method: "GET",
            url: `/members/list/bycooperative/${idcooperative}`,
          },
          (err, done) => {
            if (done && done.status === 200 && done.data?.rows?.length > 0) {
              const { rows: members } = done.data;
              const transformed = members
                .filter((m) => {
                  const user = m.__tbl_ecom_user || m;
                  return user.typeaccount !== 2;
                })
                .map((m) => {
                  const user = m.__tbl_ecom_user || m;
                  const memberInfo = m.__tbl_ecom_hasmembers || m;
                  return {
                    id: user.id,
                    nom: user.nom || "",
                    postnom: user.postnom || "",
                    prenom: user.prenom || "",
                    phone: user.phone || "",
                    email: user.email || "",
                    code: memberInfo.carte || "",
                    qrcode: memberInfo.qrcode || "",
                    idcooperative: idcooperative,
                    typeaccount: user.typeaccount || 0,
                  };
                });

              const apiResults = filterAndSortMembers(
                transformed,
                trimmedQuery,
                ["nom", "postnom", "prenom", "phone"],
              );
              if (apiResults.length > 0) {
                setNameSearchResults(apiResults);
              }
            }
          },
        );
      } catch (error) {
        console.error("[performNameSearch] API fallback error:", error);
      }
    }
  };

  // Validate manual QR code input (for 'code' mode)
  const validateSearchCode = async (code) => {
    if (!code || code.trim().length === 0) {
      setSearchCodeValid(false);
      return;
    }

    setisloading(true);
    const trimmedCode = code.trim();

    try {
      // Try to decode as base64 first (QR code format)
      const decoded = decodeBase64({ string: trimmedCode });

      if (decoded !== false) {
        const [expiresin, id_customer, id_coopec] = String(decoded).split(".");
        if (expiresin && id_customer && id_coopec) {
          await verifyMemberByCode({
            id_customer,
            id_coopec,
            expiresin,
            source: "qr",
          });
          return;
        }
      }

      // Try as member ID directly
      if (/^\d+$/.test(trimmedCode)) {
        await verifyMemberByCode({
          id_customer: trimmedCode,
          source: "member_id",
        });
        return;
      }

      // Try as member card number
      await verifyMemberByCard({ card: trimmedCode });
    } catch (error) {
      console.error("Code validation error:", error);
      setSearchCodeValid(false);
      Snackbar.show({
        text: "Code invalide ou non reconnu",
        duration: Snackbar.LENGTH_LONG,
        backgroundColor: Colors.dangerColor,
      });
    } finally {
      setisloading(false);
    }
  };

  // Verify member by ID (used by code search)
  const verifyMemberByCode = async ({
    id_customer,
    id_coopec,
    expiresin,
    source,
  }) => {
    onRunExternalRQST(
      {
        method: "GET",
        url: `/users/user/${id_customer}`,
      },
      (err, done) => {
        if (done) {
          const { status, message, data } = done;
          if (status === 200) {
            const memberData = data;

            // Check cooperative match if provided
            if (
              id_coopec &&
              !belongsToThisCooperative({ id_cooperative: id_coopec })
            ) {
              setSearchCodeValid(false);
              ref.current.confirm({
                title: "Carte non autorisée",
                content: `Cette opération ne peut être effectuée car la carte scannée appartient à une coopérative autre que ${cooperative}, essayer avec une autre carte`,
                ok: {
                  text: "Réessayer",
                  style: { fontFamily: "mons", color: Colors.primary[500] },
                  callback: () => {
                    setSearchCodeValid(null);
                  },
                },
                cancel: {
                  text: "Annuler",
                  style: { fontFamily: "mons-e", color: Colors.primary[500] },
                  callback: () => navigation.navigate(routes["home"]),
                },
              });
              return;
            }

            // Check expiration if provided
            if (expiresin && checkIfExpired({ unix: expiresin })) {
              setSearchCodeValid(false);
              ref.current.confirm({
                title: "Carte expirée",
                content: `Cette opération ne peut être effectuée car la carte a déjà expiré; sa date d'expiration est ${unixToDate({ unix: expiresin })}, essayer avec une autre carte`,
                ok: {
                  text: "Réessayer",
                  style: { fontFamily: "mons", color: Colors.primary[500] },
                  callback: () => {
                    setSearchCodeValid(null);
                  },
                },
                cancel: {
                  text: "Annuler",
                  style: { fontFamily: "mons-e", color: Colors.primary[500] },
                  callback: () => navigation.navigate(routes["home"]),
                },
              });
              return;
            }

            setSearchCodeValid(true);
            setSearchCodeMember(memberData);
            Snackbar.show({
              text: "Code validé avec succès ! Membre trouvé.",
              duration: Snackbar.LENGTH_LONG,
              backgroundColor: Colors.primary[500],
            });

            setTimeout(() => {
              setcustomer(memberData);
              setstep(1);
            }, 1500);
          } else {
            setSearchCodeValid(false);
            Snackbar.show({
              text: "Membre non trouvé pour ce code",
              duration: Snackbar.LENGTH_LONG,
              backgroundColor: Colors.dangerColor,
            });
          }
        } else {
          setSearchCodeValid(false);
          Snackbar.show({
            text: "Erreur de connexion lors de la vérification",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.dangerColor,
          });
        }
      },
    );
  };

  // Verify member by card number
  const verifyMemberByCard = async ({ card }) => {
    onRunExternalRQST(
      {
        method: "GET",
        url: `/members/list/bycooperative/${idcooperative}`,
      },
      (err, done) => {
        if (done) {
          const { status, message, data } = done;
          if (status === 200) {
            const { rows } = data || {};
            const member = rows.find(
              (m) =>
                m.carte === card || m.__tbl_ecom_hasmembers?.carte === card,
            );

            if (member) {
              const memberData = member.__tbl_ecom_user || member;
              setSearchCodeValid(true);
              setSearchCodeMember(memberData);
              Snackbar.show({
                text: "Carte membre validée avec succès !",
                duration: Snackbar.LENGTH_LONG,
                backgroundColor: Colors.primary[500],
              });

              setTimeout(() => {
                setcustomer(memberData);
                setstep(1);
              }, 1500);
            } else {
              setSearchCodeValid(false);
              Snackbar.show({
                text: "Aucun membre trouvé avec ce numéro de carte",
                duration: Snackbar.LENGTH_LONG,
                backgroundColor: Colors.dangerColor,
              });
            }
          } else {
            setSearchCodeValid(false);
            Snackbar.show({
              text: "Erreur lors de la recherche du membre",
              duration: Snackbar.LENGTH_LONG,
              backgroundColor: Colors.dangerColor,
            });
          }
        } else {
          setSearchCodeValid(false);
          Snackbar.show({
            text: "Erreur de connexion",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.dangerColor,
          });
        }
      },
    );
  };

  // Handle QR scan callback
  const handleQRScan = async (d) => {
    const { data, target, type } = d;
    setrescann(false);

    if (type === "manual") {
      await validateSearchCode(data);
      return;
    }

    const str = decodeBase64({ string: data });

    if (str !== false) {
      const [expiresin, id_customer, id_coopec] = String(str).split(".");
      if (expiresin && id_customer && id_coopec) {
        if (!checkIfExpired({ unix: expiresin })) {
          if (belongsToThisCooperative({ id_cooperative: id_coopec })) {
            Snackbar.show({
              text: "Scan réussi; Chargement en cours ...",
              duration: Snackbar.LENGTH_LONG,
              backgroundColor: Colors.primary[500],
            });
            // Charge le VRAI profil du membre (avant : {id, ...global.coopec}
            // - l'id de la coopérative écrasait celui du membre).
            verifyMemberByCode({ id_customer, id_coopec, expiresin, source: "qr" });
          } else {
            ref.current.confirm({
              title: "Carte non autorisée",
              content: `Cette opération ne peut être effectuée car la carte scannée appartient à une coopérative autre que ${cooperative}, essayer avec une autre carte`,
              ok: {
                text: "Réessayer",
                style: { fontFamily: "mons", color: Colors.primary[500] },
                callback: () => {
                  setrescann(true);
                },
              },
              cancel: {
                text: "Annuler",
                style: { fontFamily: "mons-e", color: Colors.primary[500] },
                callback: () => navigation.navigate(routes["home"]),
              },
            });
          }
        } else {
          ref.current.confirm({
            title: "Carte expirée",
            content: `Cette opération ne peut être effectuée car la carte a déjà expiré; sa date d'expiration est ${unixToDate({ unix: expiresin })}, essayer avec une autre carte`,
            ok: {
              text: "Réessayer",
              style: { fontFamily: "mons", color: Colors.primary[500] },
              callback: () => {
                setrescann(true);
              },
            },
            cancel: {
              text: "Annuler",
              style: { fontFamily: "mons-e", color: Colors.primary[500] },
              callback: () => navigation.navigate(routes["home"]),
            },
          });
        }
      } else {
        ref.current.confirm({
          title: "Lecteur QR Code",
          content:
            "Le QRCode scanné est incorrect, veuillez scanner un QRCode qui est correcte",
          ok: {
            text: "Réessayer",
            style: { fontFamily: "mons", color: Colors.primary[500] },
            callback: () => {
              setrescann(true);
            },
          },
          cancel: {
            text: "Annuler",
            style: { fontFamily: "mons-e", color: Colors.primary[500] },
            callback: () => navigation.navigate("tabs"),
          },
        });
      }
    } else {
      ref.current.confirm({
        title: "Lecteur QR Code",
        content:
          "Le QRCode scanné est incorrect, veuillez scanner un QRCode qui est correcte",
        ok: {
          text: "Réessayer",
          style: { fontFamily: "mons", color: Colors.primary[500] },
          callback: () => {
            setrescann(true);
          },
        },
        cancel: {
          text: "Annuler",
          style: { fontFamily: "mons-e", color: Colors.primary[500] },
          callback: () => navigation.navigate("tabs"),
        },
      });
    }
  };

  // Handle scanner permission/error
  const handleScannerError = (error) => {
    setScannerError(error);
    setShowScanner(false);
  };

  const retryScanner = () => {
    setScannerError(null);
    setScannerKey((prev) => prev + 1);
    setShowScanner(true);
  };

  const renderModeButton = (mode) => {
    const isActive = scanMode === mode.id;
    const IconComponent = mode.icon;
    return (
      <TouchableOpacity
        key={mode.id}
        onPress={() => handleModeChange(mode.id)}
        activeOpacity={0.85}
        style={[styles.modeButton, isActive && styles.modeButtonActive]}
      >
        <View style={styles.modeButtonWrapper}>
          <View style={styles.modeButtonContent}>
            <IconComponent
              name={mode.iconName}
              size={28}
              color={isActive ? Colors.whiteColor : Colors.primary[500]}
            />
            <Text
              style={[
                styles.modeButtonLabel,
                isActive && styles.modeButtonLabelActive,
              ]}
            >
              {mode.label}
            </Text>
          </View>
          <Text
            style={[
              styles.modeButtonDesc,
              isActive && styles.modeButtonDescActive,
            ]}
          >
            {mode.desc}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderQRScannerView = () => {
    if (scannerError) {
      return (
        <View style={styles.scannerErrorContainer}>
          <MaterialIcons
            name="camera-off"
            size={48}
            color={Colors.dangerColor}
            style={{ marginBottom: 16 }}
          />
          <Text style={styles.scannerErrorTitle}>Caméra indisponible</Text>
          <Text style={styles.scannerErrorMessage}>
            {scannerError.message ||
              "Impossible d'accéder à la caméra. Vérifiez les permissions du navigateur/application."}
          </Text>
          <View style={styles.scannerErrorActions}>
            <TouchableOpacity
              onPress={retryScanner}
              activeOpacity={0.85}
              style={styles.actionButton}
            >
              <Text style={styles.actionButtonText}>Réessayer le scan</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => handleModeChange("code")}
              activeOpacity={0.85}
              style={[styles.actionButton, styles.actionButtonSecondary]}
            >
              <Text style={styles.actionButtonText}>
                Saisir un code à la place
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (!showScanner) {
      return (
        <View style={styles.scannerPlaceholder}>
          <MaterialIcons
            name="camera"
            size={48}
            color={Colors.greyColor}
            style={{ marginBottom: 16 }}
          />
          <Text style={styles.scannerPlaceholderTitle}>Scanner QR</Text>
          <Text style={styles.scannerPlaceholderMessage}>
            Appuyez sur le bouton « Scanner QR » pour ouvrir la caméra
          </Text>
        </View>
      );
    }

    return (
      <View style={[styles.scannerSection, { flex: 1 }]}>
        <BarcodereaderComponenent
          navigation={navigation}
          key={scannerKey}
          rescann={rescann}
          instructionTitle="Demande de crédit — Membre"
          instructionMessage="Scannez le QR code de la carte du membre pour initier sa demande de crédit."
          cb={handleQRScan}
        />
      </View>
    );
  };

  const renderCodeSearchView = () => {
    return (
      <View style={[styles.inputSection, responsiveStyle.inputContainer]}>
        <Text style={styles.sectionTitle}>Recherche par code</Text>
        <Text style={styles.sectionDesc}>
          Saisissez un ID membre, un numéro de carte ou un code QR (base64) pour
          rechercher
        </Text>

        <TextInput
          style={[
            styles.textInput,
            searchCodeValid === true && styles.textInputValid,
            searchCodeValid === false && styles.textInputError,
          ]}
          value={searchCode}
          onChangeText={(text) => {
            setSearchCode(text);
            if (searchCodeValid !== null) setSearchCodeValid(null);
            // Trigger debounced partial search
            debouncedCodeSearch(text);
          }}
          placeholder="ID Membre / N° Carte / Code QR"
          placeholderTextColor={Colors.greyColor}
          maxLength={200}
          autoCapitalize="none"
          autoCompleteType="off"
          onSubmitEditing={() => validateSearchCode(searchCode)}
        />

        <View style={styles.inputActions}>
          <TouchableOpacity
            onPress={() => validateSearchCode(searchCode)}
            disabled={isloading || !searchCode.trim()}
            activeOpacity={0.85}
            style={[
              styles.actionButton,
              !searchCode.trim() && styles.buttonDisabled,
            ]}
          >
            <Text style={styles.actionButtonText}>
              {isloading ? "Validation..." : "Valider le code exact"}
            </Text>
          </TouchableOpacity>

          {searchCodeValid !== null && (
            <View
              style={[
                styles.validationResult,
                searchCodeValid
                  ? styles.validationSuccess
                  : styles.validationError,
              ]}
            >
              <MaterialIcons
                name={searchCodeValid ? "check-circle" : "cancel"}
                size={20}
                color={
                  searchCodeValid ? Colors.successColor : Colors.dangerColor
                }
              />
              <Text
                style={[
                  styles.validationText,
                  searchCodeValid
                    ? styles.validationSuccessText
                    : styles.validationErrorText,
                ]}
              >
                {searchCodeValid
                  ? `Membre trouvé: ${searchCodeMember?.nom} ${searchCodeMember?.postnom}`
                  : "Code invalide ou membre non trouvé"}
              </Text>
            </View>
          )}
        </View>

        {/* Partial search results - Suggestions list */}
        {(codeSearchResults.length > 0 ||
          (isSearchingCode && searchCode.trim().length >= 1)) && (
          <View style={styles.resultsSection}>
            {isSearchingCode ? (
              <View style={styles.resultsLoading}>
                <ActivityIndicator size="small" color={Colors.primary[500]} />
                <Text style={styles.resultsLoadingText}>
                  Recherche en cours...
                </Text>
              </View>
            ) : codeSearchResults.length > 0 ? (
              <>
                <Text style={styles.resultsTitle}>
                  {`${codeSearchResults.length} correspondance${codeSearchResults.length > 1 ? "s" : ""} trouvée`}
                </Text>
                <View style={styles.resultsListContainer}>
                  {codeSearchResults.map((item, index) => (
                    <TouchableOpacity
                      key={String(item.id)}
                      onPress={() => {
                        // Verify member belongs to cooperative before proceeding
                        onRunExternalRQST(
                          {
                            method: "GET",
                            url: `/members/list/bycooperative/${idcooperative}`,
                          },
                          (err2, done2) => {
                            if (done2) {
                              const { status: status2, data: data2 } = done2;
                              if (status2 === 200) {
                                const { rows: members } = data2 || {};
                                const memberExists = members.some(
                                  (m) =>
                                    m.__tbl_ecom_user?.id === item.id ||
                                    m.TblEcomUserId === item.id,
                                );
                                if (memberExists) {
                                  setcustomer(item);
                                  setstep(1);
                                } else {
                                  Snackbar.show({
                                    text: "Ce membre n'appartient pas à votre coopérative",
                                    duration: Snackbar.LENGTH_LONG,
                                    backgroundColor: Colors.dangerColor,
                                  });
                                }
                              }
                            }
                          },
                        );
                      }}
                      activeOpacity={0.85}
                      style={[
                        styles.resultItem,
                        index < codeSearchResults.length - 1 &&
                          styles.resultSeparator,
                      ]}
                    >
                      <View style={styles.resultItemContent}>
                        <View style={styles.resultItemAvatar}>
                          <MaterialIcons
                            name="person"
                            size={24}
                            color={Colors.primary[500]}
                          />
                        </View>
                        <View style={styles.resultItemInfo}>
                          <Text style={styles.resultItemName}>
                            {item.nom || ""} {item.postnom || ""}{" "}
                            {item.prenom || ""}
                          </Text>
                          <Text style={styles.resultItemPhone}>
                            {item.phone || "—"}
                          </Text>
                          <Text style={styles.resultItemMeta}>
                            ID: {item.id} {item.code && `• Carte: ${item.code}`}
                          </Text>
                        </View>
                        <MaterialIcons
                          name="chevron-right"
                          size={20}
                          color={Colors.greyColor}
                        />
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={styles.resultsFooter}>
                  <Text style={styles.resultsFooterText}>
                    Appuyez sur un membre pour sélectionner
                  </Text>
                </View>
              </>
            ) : (
              <View style={styles.resultsEmpty}>
                <MaterialIcons
                  name="search-off"
                  size={32}
                  color={Colors.greyColor}
                  style={{ marginBottom: 8 }}
                />
                <Text style={styles.resultsEmptyText}>
                  Aucune correspondance trouvée pour « {searchCode} »
                </Text>
              </View>
            )}
          </View>
        )}
      </View>
    );
  };

  const renderNameSearchView = () => {
    return (
      <View style={[styles.inputSection, responsiveStyle.inputContainer]}>
        <Text style={styles.sectionTitle}>Recherche par nom</Text>
        <Text style={styles.sectionDesc}>
          Saisissez le nom, postnom, prénom ou téléphone du membre pour le
          retrouver
        </Text>

        <TextInput
          style={styles.textInput}
          value={searchName}
          onChangeText={(text) => {
            setSearchName(text);
            setSelectedMember(null);
            // Trigger debounced partial search
            debouncedNameSearch(text);
          }}
          placeholder="Nom, postnom, prénom ou téléphone"
          placeholderTextColor={Colors.greyColor}
          maxLength={50}
          autoCapitalize="words"
          autoCompleteType="off"
          onSubmitEditing={() => performNameSearch(searchName)}
        />

        <View style={styles.inputActions}>
          <TouchableOpacity
            onPress={() => performNameSearch(searchName)}
            disabled={isSearchingNames || !searchName.trim()}
            activeOpacity={0.85}
            style={[
              styles.actionButton,
              !searchName.trim() && styles.buttonDisabled,
            ]}
          >
            <Text style={styles.actionButtonText}>
              {isSearchingNames ? (
                <>
                  <ActivityIndicator
                    size="small"
                    color={Colors.whiteColor}
                    style={{ marginRight: 8 }}
                  />
                  <Text>Recherche...</Text>
                </>
              ) : (
                "Rechercher"
              )}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Partial search results - Suggestions list */}
        {(nameSearchResults.length > 0 ||
          (isSearchingNames && searchName.trim().length >= 1)) && (
          <View style={styles.resultsSection}>
            {isSearchingNames ? (
              <View style={styles.resultsLoading}>
                <ActivityIndicator size="small" color={Colors.primary[500]} />
                <Text style={styles.resultsLoadingText}>
                  Recherche en cours...
                </Text>
              </View>
            ) : nameSearchResults.length > 0 ? (
              <>
                <Text style={styles.resultsTitle}>
                  {`${nameSearchResults.length} membre${nameSearchResults.length > 1 ? "s" : ""} trouvé`}
                </Text>
                <View style={styles.resultsListContainer}>
                  {nameSearchResults.map((item, index) => (
                    <TouchableOpacity
                      key={String(item.id)}
                      onPress={() => {
                        setSelectedMember(item);
                        // Verify member belongs to cooperative before proceeding
                        onRunExternalRQST(
                          {
                            method: "GET",
                            url: `/members/list/bycooperative/${idcooperative}`,
                          },
                          (err2, done2) => {
                            if (done2) {
                              const { status: status2, data: data2 } = done2;
                              if (status2 === 200) {
                                const { rows: members } = data2 || {};
                                const memberExists = members.some(
                                  (m) =>
                                    m.__tbl_ecom_user?.id === item.id ||
                                    m.TblEcomUserId === item.id,
                                );
                                if (memberExists) {
                                  setcustomer(item);
                                  setstep(1);
                                } else {
                                  Snackbar.show({
                                    text: "Ce membre n'appartient pas à votre coopérative",
                                    duration: Snackbar.LENGTH_LONG,
                                    backgroundColor: Colors.dangerColor,
                                  });
                                }
                              }
                            }
                          },
                        );
                      }}
                      activeOpacity={0.85}
                      style={[
                        styles.resultItem,
                        index < nameSearchResults.length - 1 &&
                          styles.resultSeparator,
                      ]}
                    >
                      <View style={styles.resultItemContent}>
                        <View style={styles.resultItemAvatar}>
                          <MaterialIcons
                            name="person"
                            size={24}
                            color={Colors.primary[500]}
                          />
                        </View>
                        <View style={styles.resultItemInfo}>
                          <Text style={styles.resultItemName}>
                            {item.nom || ""} {item.postnom || ""}{" "}
                            {item.prenom || ""}
                          </Text>
                          <Text style={styles.resultItemPhone}>
                            {item.phone || "—"}
                          </Text>
                          <Text style={styles.resultItemMeta}>
                            ID: {item.id} {item.code && `• Carte: ${item.code}`}
                          </Text>
                        </View>
                        <MaterialIcons
                          name="chevron-right"
                          size={20}
                          color={Colors.greyColor}
                        />
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={styles.resultsFooter}>
                  <Text style={styles.resultsFooterText}>
                    Appuyez sur un membre pour sélectionner
                  </Text>
                </View>
              </>
            ) : (
              <View style={styles.resultsEmpty}>
                <MaterialIcons
                  name="search-off"
                  size={32}
                  color={Colors.greyColor}
                  style={{ marginBottom: 8 }}
                />
                <Text style={styles.resultsEmptyText}>
                  Aucun membre trouvé pour « {searchName} »
                </Text>
              </View>
            )}
          </View>
        )}

        {selectedMember && (
          <View style={[styles.validationResult, styles.validationSuccess]}>
            <MaterialIcons
              name="check-circle"
              size={20}
              color={Colors.successColor}
            />
            <Text style={styles.validationSuccessText}>
              Membre sélectionné: {selectedMember.nom} {selectedMember.postnom}{" "}
              {selectedMember.prenom || ""}
            </Text>
          </View>
        )}
      </View>
    );
  };

  const renderHelpSection = () => {
    const items = [];
    MODES.forEach((mode, index) => {
      const IconComponent = mode.icon;
      items.push(
        <View key={mode.id} style={styles.infoItem}>
          <View style={styles.infoItemIcon}>
            <IconComponent
              name={mode.iconName}
              size={20}
              color={Colors.primary[500]}
            />
          </View>
          <View style={styles.infoItemContent}>
            <Text style={styles.infoItemLabel}>{mode.label}</Text>
            <Text style={styles.infoItemDesc}>{mode.desc}</Text>
          </View>
        </View>,
      );
    });
    return (
      <View style={styles.infoSection}>
        <View style={styles.infoTitleRow}>
          <Entypo
            name="help-with-circle"
            size={20}
            color={Colors.primary[500]}
          />
          <Text style={styles.infoTitle}>Comment ça marche</Text>
        </View>
        <View style={styles.infoList}>{items}</View>
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background.primary }}>
      <Title
        navigation={navigation}
        title={"Demande de crédit"}
        subtitle={"Formulaire de demande de crédit"}
      />
      <View style={{ width: "100%", paddingTop: isWeb ? 16 : 40 }}>
        <View
          style={{
            width: formMaxWidth,
            alignSelf: "center",
            paddingHorizontal: formPadding,
          }}
        >
          <SegmentedControl
            tintColor={Colors.whiteColor}
            style={{
              height: isWeb ? 48 : 56,
              ...DesignTokenShadows.shadow.md,
              borderRadius: isWeb ? 8 : BorderRadius.md,
              backgroundColor: Colors.primary[500],
            }}
            backgroundColor={Colors.primary[500]}
            fontStyle={{
              fontFamily: "mons-e",
              color: Colors.whiteColor,
              fontSize: isWeb ? 13 : 14,
            }}
            onValueChange={(v) => {}}
            tabStyle={{
              height: isWeb ? 48 : 56,
              borderRadius: isWeb ? 6 : BorderRadius.sm,
            }}
            appearance="light"
            activeFontStyle={{
              fontFamily: "mons-e",
              color: Colors.primary[500],
              fontSize: isWeb ? 13 : 14,
            }}
            values={[...Array.from(tabs).map((t) => t["name"])]}
            selectedIndex={membreChoisi ? 1 : step}
            onChange={(event) => {
              const { nativeEvent } = event;
              const { selectedSegmentIndex } = nativeEvent;
              if (selectedSegmentIndex === 0) setcustomer({});
              setstep(selectedSegmentIndex);
            }}
            activeStyle={{
              borderRadius: isWeb ? 6 : 12,
              backgroundColor: Colors.whiteColor,
            }}
          />
        </View>
      </View>
      <ScrollView
        style={{ flex: 1, width: "100%" }}
        contentContainerStyle={{
          flexGrow: 1,
          paddingBottom: 40,
          width: "100%",
          backgroundColor: Colors.background.primary,
        }}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
      >
        <>
          {(step === 0 || membreChoisi) && (
            <>
              <View
                style={{
                  width: isWeb ? "100%" : formMaxWidth,
                  alignSelf: isWeb ? "stretch" : "center",
                  paddingHorizontal: formPadding,
                  paddingTop: isWeb ? Spacing.lg : Spacing.md,
                  backgroundColor: isWeb
                    ? Colors.background.primary
                    : "transparent",
                }}
              >
                {membreChoisi && (
                  <View
                    style={[
                      cardElevated,
                      { marginTop: 16, marginBottom: 20, padding: Spacing.lg },
                    ]}
                  >
                    <View style={flexRowBetween}>
                      <View style={flexRow}>
                        <View
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: BorderRadius.full,
                            backgroundColor: `${Colors.primary[500]}15`,
                            ...flexRowCenter,
                            marginRight: Spacing.md,
                          }}
                        >
                          <Ionicons
                            name="person-outline"
                            size={22}
                            color={Colors.primary[500]}
                          />
                        </View>
                        <View>
                          <Text
                            style={{
                              fontFamily: "mons-e",
                              fontSize: 12,
                              color: Colors.text.tertiary,
                            }}
                          >
                            Membre sélectionné
                          </Text>
                          <Text
                            style={{
                              fontFamily: "mons-b",
                              fontSize: 16,
                              color: Colors.text.primary,
                            }}
                          >
                            {customer && customer["nom"]
                              ? String(customer["nom"])
                                  .concat(" ")
                                  .concat(customer["postnom"])
                              : ""}
                          </Text>
                        </View>
                      </View>
                      <View style={flexRowCenter}>
                        <Ionicons
                          name="card-outline"
                          size={20}
                          color={Colors.primary[500]}
                          style={{ marginRight: 8 }}
                        />
                        <Text
                          style={{
                            fontFamily: "mons-e",
                            fontSize: 12,
                            color: Colors.text.tertiary,
                          }}
                        >
                          Carte N°
                        </Text>
                        <Text
                          style={{
                            fontFamily: "mons-b",
                            fontSize: 14,
                            color: Colors.primary[500],
                          }}
                        >
                          {customer && customer["__tbl_ecom_hasmember"]
                            ? customer["__tbl_ecom_hasmember"]["id"]
                            : ""}
                        </Text>
                      </View>
                    </View>
                    <View style={[divider, { marginVertical: Spacing.md }]} />
                    <View style={flexRowBetween}>
                      <View>
                        <Text
                          style={{
                            fontFamily: "mons-e",
                            fontSize: 12,
                            color: Colors.text.tertiary,
                          }}
                        >
                          Contact
                        </Text>
                        <Text
                          style={{
                            fontFamily: "mons-b",
                            fontSize: 14,
                            color: Colors.text.primary,
                          }}
                        >
                          {customer && customer["phone"]
                            ? String(customer["phone"])
                            : ""}
                        </Text>
                      </View>
                      <TouchableOpacity
                        underlayColor={Colors.neutral[200]}
                        onPress={() => {
                          setcustomer({});
                          setrescann(true);
                        }}
                        style={{
                          paddingHorizontal: Spacing.md,
                          paddingVertical: Spacing.xs,
                          backgroundColor: Colors.danger.main + "15",
                          borderRadius: BorderRadius.sm,
                          borderWidth: 1,
                          borderColor: Colors.danger.main + "40",
                        }}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={{
                            fontFamily: "mons-b",
                            fontSize: 12,
                            color: Colors.danger.main,
                          }}
                        >
                          Changer
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                <Formik
                  key={2002}
                  initialValues={{
                    montant: "",
                    currency: "CDF",
                    periode_remboursement: "",
                  }}
                  validationSchema={creditSchema}
                  onSubmit={(values, helpers) => __handleSubmit({ values, helpers })}
                >
                  {({ handleSubmit, setFieldValue, values, errors, submitCount }) => {
                    const montre = submitCount > 0 || tentative;
                    const errMG = montre ? erreursMotifsGaranties() : {};
                    const montantNum = parseFloat(values.montant);
                    const equivalent =
                      tauxChange && montantNum > 0
                        ? values.currency === "USD"
                          ? `≈ ${formatMontant(montantNum * tauxChange)} CDF`
                          : `≈ ${(montantNum / tauxChange).toFixed(2)} USD`
                        : "";
                    const mois = parseInt(values.periode_remboursement);
                    const echeance =
                      mois > 0
                        ? new Date(new Date().setMonth(new Date().getMonth() + mois)).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })
                        : "";
                    const choisirDuree = (n) => setFieldValue("periode_remboursement", String(n));
                    const libellesMotifs = motifsSel
                      .map((c) => (c === CODE_AUTRE ? motifAutre.trim() : referentiel.motifs.find((m) => m.code === c)?.libelle))
                      .filter(Boolean);
                    const libellesGaranties = garantiesSel
                      .map((g) => {
                        const lib = g.code === CODE_AUTRE ? garantieAutre.trim() : referentiel.garanties.find((x) => x.code === g.code)?.libelle;
                        return lib ? (g.valeur_cdf ? `${lib} (${formatMontant(Number(g.valeur_cdf))} CDF)` : lib) : null;
                      })
                      .filter(Boolean);
                    const totalGaranties = garantiesSel.reduce((t, g) => t + (Number(g.valeur_cdf) || 0), 0);
                    const montantCdf = values.currency === "USD" ? (tauxChange ? montantNum * tauxChange : NaN) : montantNum;
                    const couverture = aGarantie && totalGaranties > 0 && montantCdf > 0 ? Math.round((100 * totalGaranties) / montantCdf) : null;
                    const nomMembre = customer && customer.id ? `${customer.nom || ""} ${customer.postnom || ""} ${customer.prenom || ""}`.trim() : "";

                    return (
                      <>
                        <View style={{ marginBottom: Spacing.lg, marginTop: Spacing.sm }}>
                          <Text style={{ fontFamily: "mons", fontSize: 20, color: Colors.text.primary }}>
                            Demande de crédit agricole
                          </Text>
                          <Text style={{ fontFamily: "mons-a", fontSize: 13, color: Colors.text.secondary, marginTop: 4 }}>
                            {nomMembre
                              ? `Financement demandé pour ${nomMembre}. Les informations alimentent directement le dossier de crédit transmis à la banque.`
                              : `Financement demandé au nom de la coopérative ${sigle || cooperative || ""}. Les informations alimentent directement le dossier de crédit transmis à la banque.`}
                          </Text>
                        </View>

                        {/* 1. Montant et durée */}
                        <BlocSection
                          numero="1"
                          titre="Montant et durée"
                          sousTitre="Combien et sur combien de temps"
                          erreur={montre ? errors.montant || errors.currency || errors.periode_remboursement : null}
                        >
                          <Text style={[inputLabel, { fontFamily: "mons-m", fontSize: 13 }]}>
                            Montant demandé <Text style={{ color: Colors.danger.main }}>*</Text>
                          </Text>
                          <View style={{ flexDirection: "row", gap: Spacing.sm, alignItems: "stretch" }}>
                            <View style={{ flexDirection: "row", borderWidth: 1, borderColor: Colors.border.main, borderRadius: 10, overflow: "hidden" }}>
                              {["CDF", "USD"].map((dv) => (
                                <TouchableOpacity
                                  key={dv}
                                  onPress={() => setFieldValue("currency", dv)}
                                  disabled={isloading}
                                  style={{
                                    paddingHorizontal: 14,
                                    justifyContent: "center",
                                    backgroundColor: values.currency === dv ? Colors.primary[500] : Colors.whiteColor,
                                  }}
                                >
                                  <Text style={{ fontFamily: "mons-m", fontSize: 13, color: values.currency === dv ? Colors.whiteColor : Colors.text.secondary }}>
                                    {dv}
                                  </Text>
                                </TouchableOpacity>
                              ))}
                            </View>
                            <TextInput
                              value={values.montant}
                              placeholder="Ex. 1 500 000"
                              placeholderTextColor={Colors.text.placeholder}
                              maxLength={15}
                              keyboardType="numeric"
                              editable={!isloading}
                              onChangeText={(t) => setFieldValue("montant", t.replace(/[^0-9.]/g, ""))}
                              style={{
                                flex: 1,
                                minWidth: 0,
                                height: inputHeight,
                                borderWidth: 1,
                                borderColor: montre && errors.montant ? Colors.danger.main : Colors.border.main,
                                borderRadius: 10,
                                paddingHorizontal: 14,
                                fontFamily: "mons-m",
                                fontSize: 16,
                                color: Colors.text.primary,
                              }}
                            />
                          </View>
                          <Text style={{ fontFamily: "mons-a", fontSize: 12, color: Colors.text.secondary, marginTop: 6 }}>
                            {montantNum > 0 ? `${formatMontant(montantNum)} ${values.currency}  ${equivalent}` : "Montant total à financer"}
                            {tauxChange && montantNum > 0 ? `  · taux 1 $ = ${tauxChange} CDF` : ""}
                          </Text>

                          <Text style={[inputLabel, { fontFamily: "mons-m", fontSize: 13, marginTop: Spacing.lg }]}>
                            Durée de remboursement <Text style={{ color: Colors.danger.main }}>*</Text>
                          </Text>
                          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                            {DUREES_MOIS.map((n) => {
                              const actif = mois === n;
                              return (
                                <TouchableOpacity
                                  key={n}
                                  onPress={() => choisirDuree(n)}
                                  disabled={isloading}
                                  style={{
                                    paddingHorizontal: 14,
                                    paddingVertical: 9,
                                    borderRadius: 20,
                                    borderWidth: 1,
                                    borderColor: actif ? Colors.primary[500] : "#DDE5E0",
                                    backgroundColor: actif ? Colors.primary[500] : Colors.whiteColor,
                                  }}
                                >
                                  <Text style={{ fontFamily: "mons-m", fontSize: 12, color: actif ? Colors.whiteColor : Colors.text.primary }}>
                                    {n} mois
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                            <TouchableOpacity
                              onPress={() => setOpen(true)}
                              disabled={isloading}
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 6,
                                paddingHorizontal: 14,
                                paddingVertical: 9,
                                borderRadius: 20,
                                borderWidth: 1,
                                borderStyle: "dashed",
                                borderColor: mois > 0 && !DUREES_MOIS.includes(mois) ? Colors.primary[500] : "#B9C4BE",
                              }}
                            >
                              <Ionicons name="calendar-outline" size={14} color={Colors.primary[500]} />
                              <Text style={{ fontFamily: "mons-m", fontSize: 12, color: Colors.primary[500] }}>
                                {mois > 0 && !DUREES_MOIS.includes(mois) ? `${mois} mois` : "Date de fin"}
                              </Text>
                            </TouchableOpacity>
                          </View>
                          {!!echeance && (
                            <Text style={{ fontFamily: "mons-a", fontSize: 12, color: Colors.text.secondary, marginTop: 8 }}>
                              Dernière échéance prévue : {echeance}
                            </Text>
                          )}

                          {Platform.OS !== "web" && (
                            <DatePicker
                              title={null}
                              modal
                              mode="date"
                              minimumDate={new Date()}
                              open={open}
                              date={date}
                              cancelText="Annuler"
                              confirmText="Confirmer"
                              onConfirm={(d) => {
                                setOpen(false);
                                setDate(d);
                                const n = differenceInMonths({ date1: new Date(), date2: d });
                                setFieldValue("periode_remboursement", n > 0 ? `${n}` : "");
                              }}
                              onCancel={() => setOpen(false)}
                            />
                          )}
                          <WebDatePicker
                            open={open}
                            date={date}
                            onConfirm={(d) => {
                              setOpen(false);
                              setDate(d);
                              const n = differenceInMonths({ date1: new Date(), date2: d });
                              setFieldValue("periode_remboursement", n > 0 ? `${n}` : "");
                            }}
                            onCancel={() => setOpen(false)}
                          />
                        </BlocSection>

                        {/* 2. Campagne agricole */}
                        <BlocSection numero="2" titre="Campagne agricole" sousTitre="Saison financée (facultatif)">
                          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                            {SAISON_OPTIONS.map((opt) => {
                              const actif = campagne === opt.id;
                              return (
                                <TouchableOpacity
                                  key={opt.id}
                                  onPress={() => setCampagne(actif ? "" : opt.id)}
                                  style={{
                                    paddingHorizontal: 14,
                                    paddingVertical: 9,
                                    borderRadius: 20,
                                    borderWidth: 1,
                                    borderColor: actif ? Colors.primary[500] : "#DDE5E0",
                                    backgroundColor: actif ? Colors.primary[500] : Colors.whiteColor,
                                  }}
                                >
                                  <Text style={{ fontFamily: "mons-m", fontSize: 12, color: actif ? Colors.whiteColor : Colors.text.primary }}>
                                    {opt.label}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: Spacing.sm }}>
                            {ANNEES_OPTIONS.map((an) => {
                              const actif = anneeCredit === an;
                              return (
                                <TouchableOpacity
                                  key={an}
                                  onPress={() => setAnneeCredit(an)}
                                  style={{
                                    paddingHorizontal: 14,
                                    paddingVertical: 9,
                                    borderRadius: 20,
                                    borderWidth: 1,
                                    borderColor: actif ? Colors.primary[500] : "#DDE5E0",
                                    backgroundColor: actif ? Colors.primary[50] : Colors.whiteColor,
                                  }}
                                >
                                  <Text style={{ fontFamily: "mons-m", fontSize: 12, color: actif ? Colors.primary[700] : Colors.text.primary }}>
                                    {an}{an === ANNEE_COURANTE ? " · en cours" : ""}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        </BlocSection>

                        {/* 3. Objet du financement */}
                        <BlocSection
                          numero="3"
                          titre="Motifs du crédit"
                          sousTitre="À quoi servira l'argent ? Plusieurs choix possibles"
                          droite={<Compteur n={motifsSel.length} libelle="motif" />}
                          erreur={errMG.motifs}
                        >
                          <SelecteurMotifs
                            referentiel={referentiel.motifs}
                            motifs={motifsSel}
                            motifAutre={motifAutre}
                            desactive={isloading}
                            onChange={({ motifs, motifAutre: autre }) => {
                              setMotifsSel(motifs);
                              setMotifAutre(autre);
                            }}
                          />
                        </BlocSection>

                        {/* 4. Garanties */}
                        <BlocSection
                          numero="4"
                          titre="Garanties"
                          sousTitre="Ce que le demandeur peut apporter en sûreté"
                          droite={aGarantie ? <Compteur n={garantiesSel.length} libelle="garantie" /> : null}
                          erreur={errMG.garanties}
                        >
                          <SelecteurGaranties
                            referentiel={referentiel.garanties}
                            aGarantie={aGarantie}
                            garanties={garantiesSel}
                            garantieAutre={garantieAutre}
                            desactive={isloading}
                            onChange={({ aGarantie: a, garanties, garantieAutre: autre }) => {
                              setAGarantie(a);
                              setGarantiesSel(garanties);
                              setGarantieAutre(autre);
                            }}
                          />
                          {couverture !== null && (
                            <Text style={{ fontFamily: "mons-m", fontSize: 12, color: couverture >= 100 ? Colors.primary[700] : Colors.text.secondary, marginTop: 6 }}>
                              Valeur totale déclarée : {formatMontant(totalGaranties)} CDF · couvre {couverture} % du montant demandé
                            </Text>
                          )}
                        </BlocSection>

                        {/* 5. Banques destinataires - voir controller.credits.ts add() */}
                        <BlocSection numero="5" titre="Banques destinataires" sousTitre="Qui reçoit l'alerte de cette demande">
                          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                            {[
                              { id: "toutes", t: "Toutes les banques partenaires" },
                              { id: "select", t: "Choisir les banques" },
                            ].map((o) => {
                              const actif = modeBanques === o.id;
                              return (
                                <TouchableOpacity
                                  key={o.id}
                                  onPress={() => setModeBanques(o.id)}
                                  style={{
                                    flexGrow: 1,
                                    flexBasis: 200,
                                    flexDirection: "row",
                                    alignItems: "center",
                                    gap: 10,
                                    padding: 12,
                                    borderRadius: 12,
                                    borderWidth: 1,
                                    borderColor: actif ? Colors.primary[500] : "#DDE5E0",
                                    backgroundColor: actif ? "#F1F8F3" : Colors.whiteColor,
                                  }}
                                >
                                  <Ionicons name={actif ? "radio-button-on" : "radio-button-off"} size={18} color={actif ? Colors.primary[500] : "#B9C4BE"} />
                                  <Text style={{ fontFamily: "mons-m", fontSize: 13, color: Colors.text.primary }}>{o.t}</Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                          {modeBanques === "select" && (
                            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: Spacing.md }}>
                              {banquesActives.map((b) => {
                                const sel = banquesCiblees.includes(b.id);
                                return (
                                  <TouchableOpacity
                                    key={b.id}
                                    onPress={() =>
                                      setBanquesCiblees((prev) => (sel ? prev.filter((id) => id !== b.id) : [...prev, b.id]))
                                    }
                                    style={{
                                      flexDirection: "row",
                                      alignItems: "center",
                                      gap: 6,
                                      paddingHorizontal: 12,
                                      paddingVertical: 8,
                                      borderRadius: 20,
                                      borderWidth: 1,
                                      borderColor: sel ? Colors.primary[500] : "#DDE5E0",
                                      backgroundColor: sel ? Colors.primary[500] : Colors.whiteColor,
                                    }}
                                  >
                                    <Ionicons name="business-outline" size={14} color={sel ? Colors.whiteColor : Colors.text.secondary} />
                                    <Text style={{ fontFamily: "mons-m", fontSize: 12, color: sel ? Colors.whiteColor : Colors.text.primary }}>{b.bank}</Text>
                                  </TouchableOpacity>
                                );
                              })}
                              {banquesActives.length === 0 && (
                                <Text style={{ fontFamily: "mons-a", fontSize: 12, color: Colors.text.secondary }}>
                                  Aucune banque partenaire active.
                                </Text>
                              )}
                            </View>
                          )}
                        </BlocSection>

                        {/* Récapitulatif */}
                        <BlocSection icone="document-text-outline" titre="Récapitulatif" sousTitre="Vérifiez avant de confirmer">
                          <RecapDemande
                            lignes={[
                              { libelle: "Demandeur", valeur: nomMembre || `Coopérative ${sigle || cooperative || ""}`.trim() },
                              { libelle: "Montant", valeur: montantNum > 0 ? `${formatMontant(montantNum)} ${values.currency}` : "" },
                              { libelle: "Durée", valeur: mois > 0 ? `${mois} mois${echeance ? ` (jusqu'à ${echeance})` : ""}` : "" },
                              { libelle: "Campagne", valeur: [campagne ? SAISON_OPTIONS.find((o) => o.id === campagne)?.label : null, anneeCredit].filter(Boolean).join(" · ") },
                              { libelle: "Motifs", valeur: libellesMotifs.join(", ") },
                              { libelle: "Garanties", valeur: aGarantie === false ? "Aucune garantie proposée" : libellesGaranties.join(", ") },
                              {
                                libelle: "Banques",
                                valeur: modeBanques === "toutes"
                                  ? "Toutes les banques partenaires"
                                  : banquesActives.filter((b) => banquesCiblees.includes(b.id)).map((b) => b.bank).join(", "),
                              },
                            ]}
                          />
                        </BlocSection>

                        <View style={{ width: "100%", marginTop: Spacing.sm, marginBottom: 40 }}>
                          {!!output && (
                            <View
                              style={{
                                flexDirection: "row",
                                gap: 8,
                                alignItems: "center",
                                backgroundColor: Colors.danger.main + "12",
                                borderRadius: 10,
                                padding: 12,
                                marginBottom: Spacing.md,
                              }}
                            >
                              <Ionicons name="alert-circle" size={16} color={Colors.danger.main} />
                              <Text style={{ fontFamily: "mons-m", fontSize: 13, color: Colors.danger.main, flex: 1 }}>{output}</Text>
                            </View>
                          )}
                          <TouchableOpacity
                            onPress={() => {
                              setTentative(true);
                              handleSubmit();
                            }}
                            disabled={isloading}
                            style={[
                              btnPrimaryLg,
                              {
                                width: "100%",
                                height: inputHeight + 4,
                                flexDirection: "row",
                                gap: 8,
                                opacity: isloading ? 0.7 : 1,
                                ...Shadows.shadow.sm,
                              },
                            ]}
                            activeOpacity={0.9}
                          >
                            {isloading ? (
                              <ActivityIndicator color={Colors.whiteColor} />
                            ) : (
                              <Ionicons name="paper-plane-outline" size={18} color={Colors.whiteColor} />
                            )}
                            <Text style={{ color: Colors.whiteColor, fontFamily: "mons", fontSize: 15 }}>
                              {isloading ? "Envoi en cours…" : "Envoyer la demande de crédit"}
                            </Text>
                          </TouchableOpacity>
                          <Text style={{ fontFamily: "mons-a", fontSize: 11, color: Colors.text.secondary, textAlign: "center", marginTop: 8 }}>
                            Les garanties sont déclarées par le demandeur ; la banque les vérifie lors de l'étude du dossier.
                          </Text>
                        </View>
                      </>
                    );
                  }}
                </Formik>
              </View>
            </>
          )}

          {step === 1 && !membreChoisi && (
            <KeyboardAvoidingView
              style={styles.mainContainer}
              behavior={Platform.OS === "web" ? "padding" : "height"}
              keyboardVerticalOffset={Platform.OS === "web" ? 0 : 90}
            >
              <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsHorizontalScrollIndicator={false}
                showsVerticalScrollIndicator={false}
                keyboardDismissMode="interactive"
                keyboardShouldPersistTaps="handled"
              >
                <View
                  style={[styles.contentContainer, responsiveStyle.container]}
                >
                  {/* Mode Selection Tabs */}
                  <View style={styles.modeSelector}>
                    {MODES.map(renderModeButton)}
                  </View>

                  {/* Active Mode Content */}
                  <View style={styles.activeContent}>
                    {scanMode === "qr" && renderQRScannerView()}
                    {scanMode === "code" && renderCodeSearchView()}
                    {scanMode === "name" && renderNameSearchView()}
                  </View>

                  {/* Help/Info Section */}
                  {renderHelpSection()}
                </View>
              </ScrollView>
            </KeyboardAvoidingView>
          )}
        </>
        <DialogBox ref={ref} isOverlayClickClose={false} />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: Colors.whiteColor,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  contentContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
  },
  modeSelector: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    marginBottom: 24,
    gap: 10,
  },
  modeButton: {
    flex: 1,
    minWidth: 150,
    maxWidth: 180,
    backgroundColor: Colors.whiteColor,
    borderWidth: 2,
    borderColor: Colors.primary[500],
    borderRadius: 14,
    padding: 18,
    alignItems: "center",
    ...DesignTokenShadows.shadow.sm,
  },
  modeButtonActive: {
    backgroundColor: Colors.primary[500],
    borderColor: Colors.primary[500],
    ...DesignTokenShadows.shadow.md,
  },
  modeButtonContent: {
    flexDirection: "column",
    alignItems: "center",
    gap: 8,
  },
  modeButtonLabel: {
    fontFamily: "mons-b",
    fontSize: 15,
    color: Colors.primary[500],
    textAlign: "center",
  },
  modeButtonLabelActive: {
    color: Colors.whiteColor,
  },
  modeButtonDesc: {
    fontFamily: "mons-e",
    fontSize: 11,
    color: Colors.greyColor,
    textAlign: "center",
  },
  modeButtonDescActive: {
    color: "rgba(255,255,255,0.85)",
  },
  activeContent: {
    minHeight: 320,
  },
  scannerSection: {
    flex: 1,
    minHeight: 400,
  },
  scannerPlaceholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    backgroundColor: Colors.pillColor,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderColor,
  },
  scannerPlaceholderTitle: {
    fontFamily: "mons-b",
    fontSize: 18,
    color: Colors.textColor,
    marginBottom: 8,
  },
  scannerPlaceholderMessage: {
    fontFamily: "mons-e",
    fontSize: 13,
    color: Colors.greyColor,
    textAlign: "center",
  },
  scannerErrorContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    backgroundColor: "#FDEDEC",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.dangerColor,
  },
  scannerErrorTitle: {
    fontFamily: "mons-b",
    fontSize: 18,
    color: Colors.dangerColor,
    marginBottom: 8,
  },
  scannerErrorMessage: {
    fontFamily: "mons-e",
    fontSize: 13,
    color: Colors.textColor,
    textAlign: "center",
    marginBottom: 20,
  },
  scannerErrorActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 12,
  },
  inputSection: {
    backgroundColor: Colors.pillColor,
    borderRadius: 14,
    padding: 24,
    borderWidth: 1,
    borderColor: Colors.borderColor,
  },
  sectionTitle: {
    fontFamily: "mons-b",
    fontSize: 20,
    color: Colors.primary[500],
    marginBottom: 6,
  },
  sectionDesc: {
    fontFamily: "mons-e",
    fontSize: 14,
    color: Colors.greyColor,
    marginBottom: 20,
    lineHeight: 20,
  },
  textInput: {
    backgroundColor: Colors.whiteColor,
    borderWidth: 1,
    borderColor: Colors.borderColor,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 16,
    fontFamily: "mons",
    fontSize: 16,
    color: Colors.textColor,
    marginBottom: 16,
  },
  textInputValid: {
    borderColor: Colors.successColor,
    borderWidth: 2,
  },
  textInputError: {
    borderColor: Colors.dangerColor,
    borderWidth: 2,
  },
  inputActions: {
    gap: 14,
  },
  actionButton: {
    backgroundColor: Colors.primary[500],
    borderRadius: 10,
    paddingVertical: 16,
    paddingHorizontal: 24,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    ...DesignTokenShadows.shadow.sm,
  },
  actionButtonSecondary: {
    backgroundColor: Colors.secondaryColor,
  },
  buttonDisabled: {
    opacity: 0.5,
    backgroundColor: Colors.neutreColor,
  },
  actionButtonText: {
    fontFamily: "mons-b",
    fontSize: 16,
    color: Colors.whiteColor,
  },
  validationResult: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderRadius: 10,
  },
  validationSuccess: {
    backgroundColor: "#E8F5E9",
    borderWidth: 1,
    borderColor: Colors.successColor,
  },
  validationError: {
    backgroundColor: "#FDEDEC",
    borderWidth: 1,
    borderColor: Colors.dangerColor,
  },
  validationText: {
    fontFamily: "mons-e",
    fontSize: 13,
    flex: 1,
  },
  validationSuccessText: {
    color: Colors.successColor,
  },
  validationErrorText: {
    color: Colors.dangerColor,
  },
  resultsSection: {
    marginTop: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.primary[500],
    backgroundColor: Colors.whiteColor,
    // Removed overflow: 'hidden' to allow resultsListContainer to scroll
    ...DesignTokenShadows.shadow.md,
  },
  resultsListContainer: {
    maxHeight: 280,
    overflow: "auto",
    backgroundColor: Colors.whiteColor,
  },
  resultsTitle: {
    fontFamily: "mons-b",
    fontSize: 14,
    color: Colors.textColor,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderColor,
    backgroundColor: Colors.pillColor,
  },
  resultsLoading: {
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  resultsLoadingText: {
    fontFamily: "mons-e",
    fontSize: 13,
    color: Colors.greyColor,
  },
  resultsEmpty: {
    padding: 24,
    alignItems: "center",
  },
  resultsEmptyText: {
    fontFamily: "mons-e",
    fontSize: 13,
    color: Colors.greyColor,
    textAlign: "center",
  },
  resultItem: {
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
  },
  resultItemContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  resultItemAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.pInRGBA,
    alignItems: "center",
    justifyContent: "center",
  },
  resultItemInfo: {
    flex: 1,
    gap: 2,
  },
  resultItemName: {
    fontFamily: "mons-b",
    fontSize: 15,
    color: Colors.textColor,
  },
  resultItemPhone: {
    fontFamily: "mons-e",
    fontSize: 12,
    color: Colors.greyColor,
  },
  resultItemMeta: {
    fontFamily: "mons-e",
    fontSize: 11,
    color: Colors.greyColor,
  },
  resultSeparator: {
    height: 1,
    backgroundColor: Colors.borderColor,
    marginHorizontal: 14,
  },
  resultsFooter: {
    padding: 12,
    backgroundColor: Colors.pillColor,
  },
  resultsFooterText: {
    fontFamily: "mons-e",
    fontSize: 12,
    color: Colors.greyColor,
    textAlign: "center",
  },
  infoSection: {
    marginTop: 28,
    padding: 20,
    backgroundColor: Colors.pillColor,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.borderColor,
  },
  infoTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  infoTitle: {
    fontFamily: "mons-b",
    fontSize: 17,
    color: Colors.primary[500],
  },
  infoList: {
    gap: 14,
  },
  infoItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  infoItemIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.pInRGBA,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    marginTop: 2,
  },
  infoItemContent: {
    flex: 1,
    gap: 2,
  },
  infoItemLabel: {
    fontFamily: "mons-b",
    fontSize: 14,
    color: Colors.textColor,
  },
  infoItemDesc: {
    fontFamily: "mons-e",
    fontSize: 12,
    color: Colors.greyColor,
  },
  modeButtonWrapper: {
    flexDirection: "column",
    alignItems: "center",
  },
  webDatePickerContainer: {
    width: "100%",
    marginTop: Spacing.md,
    marginBottom: Spacing.md,
    minHeight: 56,
  },
  webDateInput: {
    width: "100%",
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: Colors.surface.primary,
    borderWidth: 1,
    borderColor: Colors.border.main,
    borderRadius: BorderRadius.input,
    fontSize: 14,
    fontFamily: "mons",
    color: Colors.text.primary,
    minHeight: 52,
  },
});

export default CreditsScreen;
