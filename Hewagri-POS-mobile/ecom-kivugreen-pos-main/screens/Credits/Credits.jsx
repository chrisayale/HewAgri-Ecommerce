import * as React from "react";
import { Title } from "../../components/Title/Title";
import { ScrollView, Text, TextInput, TouchableOpacity, View, StyleSheet, Platform, ActivityIndicator, Pressable, RefreshControl, useWindowDimensions } from "react-native";
import Snackbar from "react-native-snackbar";
import { btnPrimaryLg, inputLabel, Spacing, BorderRadius, Shadows, Colors, ComponentTokens } from "../../assets/styles/Styles";
import { Formik } from "formik";
import * as Yup from "yup";
import { Ionicons as IoniconsExpo } from "@expo/vector-icons";
import { onRunExternalRQST } from "../../services/communications";
import { belongsToThisCooperative, checkIfExpired, decodeBase64, differenceInMonths, unixToDate } from "../../assets/helper/helper.all";
import { BarcodereaderComponenent } from "../../components/Scanner/ScannerComponent";
import { routes } from "../../assets/helper/helper.routes";
import DatePicker from "react-native-date-picker";
import { SafeIcon, Ionicons } from "../../components/Icon/Icon";
import { UI, F, ombre, Pastille, ETATS_CREDIT, nombre, montant, dateCourte, nomComplet, normaliser } from "./creditUI";
import { Carte, EnTete, Kpi, Alerte, Avatar } from "../Approvisionnement/approUI";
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


// Demande de crédit (coopérative ou membre).
// 1) choix du demandeur - coopérative, ou membre identifié par recherche, carte QR ou code ;
// 2) formulaire (montant, durée, campagne, motifs, garanties, banques) -> POST /credits/credit/add.
export const CreditsScreen = ({ route, navigation }) => {
  const isWeb = Platform.OS === "web";
  const inputHeight = ComponentTokens.input.height.md;
  const { idcooperative } = global;
  const { sigle, cooperative } = global.coopec || {};

  const [isloading, setisloading] = React.useState();
  const [output, setoutput] = React.useState("");
  const [, setstep] = React.useState(0);
  const [, setrescann] = React.useState(false);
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

    const demande = data;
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
            setSucces(`Demande de ${formatMontant(demande.montant)} ${demande.currency} sur ${demande.periode_remboursement} mois enregistrée pour ${isCooperativeCredit ? `la coopérative ${sigle || cooperative || ""}` : nomComplet(customer)} et transmise ${demande.banques_cibles ? "aux banques choisies" : "à toutes les banques partenaires"}.`);
            chargerDonnees();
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

  // ---------- Demandeur : coopérative ou membre ----------
  // Données : GET /members/list/bycooperative/:id et GET /credits/bycooperative/:id
  // (historique des demandes, pour situer chaque membre avant une nouvelle demande).
  const { width: largeur } = useWindowDimensions();
  const large = largeur >= 900;
  const [pourMembre, setPourMembre] = React.useState(!!route?.params?.preselectedMember?.id);
  const [membres, setMembres] = React.useState([]);
  const [credits, setCredits] = React.useState([]);
  const [chargement, setChargement] = React.useState(false);
  const [modeId, setModeId] = React.useState("liste");
  const [recherche, setRecherche] = React.useState("");
  const [code, setCode] = React.useState("");
  const [messageId, setMessageId] = React.useState(null);
  const [scannerKey, setScannerKey] = React.useState(0);
  const [voirTout, setVoirTout] = React.useState(false);
  const [succes, setSucces] = React.useState(null);

  const chargerDonnees = React.useCallback(() => {
    setChargement(true);
    let restant = 2;
    const fin = () => { restant -= 1; if (!restant) setChargement(false); };
    onRunExternalRQST({ method: "GET", url: `/members/list/bycooperative/${idcooperative}` }, (err, done) => {
      fin();
      if (done && done.status === 200) {
        setMembres((done.data?.rows || [])
          .filter((m) => Number((m.__tbl_ecom_user || {}).typeaccount) !== 2)
          .map((m) => {
            const u = m.__tbl_ecom_user || {};
            return { ...u, id: u.id ?? m.TblEcomUserId, carte: m.carte || "", statut_membre: m.statut, __tbl_ecom_hasmember: { id: m.carte || m.id } };
          }));
      }
    });
    onRunExternalRQST({ method: "GET", url: `/credits/bycooperative/${idcooperative}` }, (err, done) => {
      fin();
      if (done && done.status === 200) setCredits(done.data?.rows || done.data || []);
    });
  }, [idcooperative]);
  React.useEffect(() => { chargerDonnees(); }, [chargerDonnees]);

  const creditsParMembre = React.useMemo(() => {
    const m = {};
    credits.filter((c) => c.type_credit !== "cooperative" && c.id_user).forEach((c) => {
      const k = c.id_user;
      if (!m[k]) m[k] = { nb: 0, enCours: 0, valides: 0, dernier: null, defaut: false };
      m[k].nb += 1;
      if (c.status === 0 || c.status === 2) m[k].enCours += 1;
      if (c.status === 1) m[k].valides += 1;
      if (c.statut_remboursement === "defaut") m[k].defaut = true;
      if (!m[k].dernier || new Date(c.createdat) > new Date(m[k].dernier.createdat)) m[k].dernier = c;
    });
    return m;
  }, [credits]);

  const statsCredits = React.useMemo(() => {
    const coop = credits.filter((c) => c.type_credit === "cooperative");
    const enCours = credits.filter((c) => c.status === 0 || c.status === 2);
    const valides = credits.filter((c) => c.status === 1);
    const somme = (l) => l.reduce((acc, c) => { const d = c.currency || "CDF"; acc[d] = (acc[d] || 0) + (Number(c.montant) || 0); return acc; }, {});
    const texte = (o) => Object.entries(o).map(([d, v]) => montant(v, d)).join(" + ") || "—";
    return {
      total: credits.length, coop: coop.length, coopEnCours: coop.filter((c) => c.status === 0 || c.status === 2).length,
      enCours: enCours.length, montantEnCours: texte(somme(enCours)),
      valides: valides.length, montantValide: texte(somme(valides)),
      rejetes: credits.filter((c) => c.status === 3).length,
      membresAvecCredit: new Set(credits.filter((c) => c.type_credit !== "cooperative").map((c) => c.id_user)).size,
      derniere: credits.reduce((d, c) => (!d || new Date(c.createdat) > new Date(d) ? c.createdat : d), null),
    };
  }, [credits]);

  const listeMembres = React.useMemo(() => {
    const q = normaliser(recherche.trim());
    const tri = [...membres].sort((a, b) => nomComplet(a).localeCompare(nomComplet(b)));
    return q ? tri.filter((m) => normaliser(`${nomComplet(m)} ${m.phone || ""} ${m.carte || ""} ${m.id}`).includes(q)) : tri;
  }, [membres, recherche]);

  const choisirMembre = (m) => {
    setMessageId(null);
    setSucces(null);
    setcustomer(m);
    setstep(1);
  };
  const refusId = (titre, texte) => setMessageId({ titre, texte });
  // QR de la carte membre : base64("expiration.idMembre.idCoop").
  const traiterQr = (valeur) => {
    const str = decodeBase64({ string: String(valeur || "").trim() });
    const [expire, idM, idCoop] = str === false ? [] : String(str).split(".");
    if (!expire || !idM || !idCoop) return false;
    if (!belongsToThisCooperative({ id_cooperative: idCoop })) { refusId("Carte d’une autre coopérative", `Cette carte n’appartient pas à ${cooperative || "votre coopérative"}.`); return true; }
    if (checkIfExpired({ unix: expire })) { refusId("Carte expirée", `Cette carte a expiré le ${unixToDate({ unix: expire })}. Recherchez le membre par son nom.`); return true; }
    const m = membres.find((x) => Number(x.id) === Number(idM));
    if (!m) { refusId("Membre introuvable", "Ce membre ne figure pas dans la liste de la coopérative."); return true; }
    choisirMembre(m);
    return true;
  };
  const validerCode = () => {
    const v = code.trim();
    setMessageId(null);
    if (!v || traiterQr(v)) return;
    const m = membres.find((x) => String(x.carte) === v || String(x.id) === v || String(x.phone || "") === v);
    if (m) choisirMembre(m);
    else refusId("Aucun membre trouvé", `Aucun membre ne correspond à « ${v} » (n° de carte, identifiant ou téléphone).`);
  };
  const surScan = (d) => {
    setMessageId(null);
    if (d?.type === "manual") { setCode(String(d.data || "")); setModeId("code"); return; }
    if (!traiterQr(d?.data)) refusId("QR code non reconnu", "Ce QR code n’est pas une carte membre KivuGreen.");
  };
  const changerModeId = (id) => {
    setModeId(id);
    setMessageId(null);
    if (id === "qr") setScannerKey((k) => k + 1);
  };
  const changerDemandeur = (membre) => {
    setPourMembre(membre);
    setSucces(null);
    setoutput("");
    if (!membre) { setcustomer({}); setstep(0); } else setstep(customer && customer.id ? 1 : 1);
  };

  const MODES_ID = [
    { id: "liste", label: "Rechercher", icone: "search-outline" },
    { id: "qr", label: largeur < 600 ? "Scanner" : "Scanner la carte", icone: "qr-code-outline" },
    { id: "code", label: largeur < 600 ? "Code" : "Saisir un code", icone: "keypad-outline" },
  ];

  const resumeCredit = (info) => {
    if (!info) return { texte: "Aucune demande de crédit", ton: null };
    const e = ETATS_CREDIT[info.dernier?.status] || ETATS_CREDIT[0];
    return {
      texte: `${info.nb} demande(s) · dernière : ${montant(info.dernier?.montant, info.dernier?.currency || "CDF")} le ${dateCourte(info.dernier?.createdat)}`,
      etat: e,
    };
  };

  const ligneMembre = (m, i, n) => {
    const info = creditsParMembre[m.id];
    const r = resumeCredit(info);
    return (
      <Pressable key={m.id} onPress={() => choisirMembre(m)} style={({ hovered }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 10, backgroundColor: hovered ? UI.piste : "transparent", borderBottomWidth: i === n - 1 ? 0 : 1, borderBottomColor: UI.line })}>
        <Avatar nom={nomComplet(m)} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: F.m, fontSize: 14, color: UI.ink }} numberOfLines={1}>{nomComplet(m) || `Membre #${m.id}`}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={1}>
            {m.phone || "Sans téléphone"}{m.carte ? ` · carte ${m.carte}` : ""}{Number(m.hectare_cultive) > 0 ? ` · ${nombre(m.hectare_cultive, 1)} ha` : ""}
          </Text>
          <Text style={{ fontFamily: F.r, fontSize: 11.5, color: info ? UI.muted : UI.soft, marginTop: 2 }} numberOfLines={1}>{r.texte}</Text>
        </View>
        {info?.defaut ? <Pastille label="Impayé" ton="critique" icone="alert-circle-outline" />
          : info?.enCours ? <Pastille label={`${info.enCours} en cours`} ton="attention" icone="hourglass-outline" />
            : r.etat ? <Pastille label={r.etat.label} ton={r.etat.ton} /> : null}
        <SafeIcon IconComponent={Ionicons} name="chevron-forward" size={17} color={UI.soft} />
      </Pressable>
    );
  };

  const blocIdentification = (
    <Carte>
      <EnTete icone="person-circle-outline" titre="Choisir le membre" sousTitre="Le crédit est demandé au nom de ce producteur" />
      <View style={{ flexDirection: "row", gap: 6, padding: 4, borderRadius: 12, backgroundColor: UI.piste, marginBottom: 14 }}>
        {MODES_ID.map((x) => {
          const actif = modeId === x.id;
          return (
            <Pressable key={x.id} onPress={() => changerModeId(x.id)} style={[{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 9, borderRadius: 9, backgroundColor: actif ? UI.blanc : "transparent" }, actif ? ombre : null]}>
              <SafeIcon IconComponent={Ionicons} name={x.icone} size={16} color={actif ? UI.vert : UI.muted} />
              <Text style={{ fontFamily: actif ? F.b : F.m, fontSize: 12.5, color: actif ? UI.ink : UI.muted }} numberOfLines={1}>{x.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {messageId ? <View style={{ marginBottom: 12 }}><Alerte ton="critique" icone="alert-circle-outline" titre={messageId.titre} texte={messageId.texte} /></View> : null}
      {modeId === "liste" ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingHorizontal: 12 }}>
            <SafeIcon IconComponent={Ionicons} name="search-outline" size={17} color={UI.soft} />
            <TextInput value={recherche} onChangeText={setRecherche} placeholder="Nom, téléphone, n° de carte ou identifiant" placeholderTextColor={UI.soft}
              style={{ flex: 1, paddingVertical: 11, fontFamily: F.r, fontSize: 13.5, color: UI.ink, ...(isWeb ? { outlineStyle: "none" } : {}) }} />
            {recherche ? <Pressable onPress={() => setRecherche("")} hitSlop={8}><SafeIcon IconComponent={Ionicons} name="close-circle" size={17} color={UI.soft} /></Pressable> : null}
          </View>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 10, marginBottom: 4 }}>
            {recherche ? `${listeMembres.length} membre(s) trouvé(s)` : `${membres.length} membre(s) · ${statsCredits.membresAvecCredit} ont déjà demandé un crédit`}
          </Text>
          {chargement && !membres.length ? <ActivityIndicator color={UI.vert} style={{ marginVertical: 20 }} />
            : !listeMembres.length ? (
              <View style={{ alignItems: "center", paddingVertical: 20, gap: 6 }}>
                <SafeIcon IconComponent={Ionicons} name="people-outline" size={26} color={UI.soft} />
                <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink }}>{membres.length ? "Aucun membre ne correspond" : "Aucun membre dans la coopérative"}</Text>
                <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, textAlign: "center" }}>{membres.length ? "Vérifiez l’orthographe, ou scannez la carte du membre." : "Enrôlez d’abord les producteurs."}</Text>
              </View>
            ) : (
              <>
                {(voirTout || recherche ? listeMembres : listeMembres.slice(0, 8)).map((m, i, arr) => ligneMembre(m, i, arr.length))}
                {!recherche && listeMembres.length > 8 ? (
                  <Pressable onPress={() => setVoirTout(!voirTout)} style={{ alignItems: "center", paddingTop: 12 }}>
                    <Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.vert }}>{voirTout ? "Réduire la liste" : `Voir les ${listeMembres.length} membres`}</Text>
                  </Pressable>
                ) : null}
              </>
            )}
        </>
      ) : modeId === "qr" ? (
        <View>
          <View style={{ height: large ? 360 : 300, borderRadius: 14, overflow: "hidden", backgroundColor: UI.ink }}>
            <BarcodereaderComponenent navigation={navigation} key={scannerKey} rescann={true}
              instructionTitle="Carte du membre" instructionMessage="Présentez le QR code de la carte membre devant la caméra." cb={surScan} />
          </View>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 10 }}>La carte doit appartenir à votre coopérative et ne pas être expirée. Caméra indisponible ? Utilisez « Rechercher ».</Text>
        </View>
      ) : (
        <View>
          <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink, marginBottom: 6 }}>N° de carte, identifiant membre, téléphone ou contenu du QR code</Text>
          <TextInput value={code} onChangeText={(t) => { setCode(t); setMessageId(null); }} onSubmitEditing={validerCode} placeholder="Ex. 518045404513" placeholderTextColor={UI.soft} autoCapitalize="none"
            style={{ borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 12, fontFamily: F.m, fontSize: 15, color: UI.ink, letterSpacing: 0.5 }} />
          <Pressable onPress={validerCode} disabled={!code.trim()} style={{ marginTop: 12, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", paddingVertical: 12, borderRadius: 12, backgroundColor: code.trim() ? UI.vert : UI.piste }}>
            <SafeIcon IconComponent={Ionicons} name="checkmark-circle-outline" size={17} color={code.trim() ? UI.blanc : UI.soft} />
            <Text style={{ fontFamily: F.b, fontSize: 13.5, color: code.trim() ? UI.blanc : UI.soft }}>Vérifier et continuer</Text>
          </Pressable>
        </View>
      )}
    </Carte>
  );

  const demandesRecentes = [...credits].sort((a, b) => new Date(b.createdat) - new Date(a.createdat)).slice(0, large ? 6 : 4);
  const blocRecentes = (
    <Carte>
      <EnTete icone="time-outline" titre="Dernières demandes" sousTitre={credits.length ? `${credits.length} demande(s) au total` : "Historique de la coopérative"}
        droite={<Pressable onPress={() => navigation.navigate(routes["listecredits"])}><Text style={{ fontFamily: F.b, fontSize: 12, color: UI.vert }}>Tout voir</Text></Pressable>} />
      {!demandesRecentes.length ? (
        <View style={{ alignItems: "center", paddingVertical: 18, gap: 6 }}>
          <SafeIcon IconComponent={Ionicons} name="document-text-outline" size={26} color={UI.soft} />
          <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink }}>Aucune demande</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, textAlign: "center" }}>La première demande apparaîtra ici.</Text>
        </View>
      ) : demandesRecentes.map((c, i) => {
        const e = ETATS_CREDIT[c.status] || ETATS_CREDIT[0];
        const qui = c.type_credit === "cooperative" ? `Coopérative ${sigle || cooperative || ""}` : nomComplet(c.__tbl_ecom_user || membres.find((x) => Number(x.id) === Number(c.id_user)) || {}) || `Membre #${c.id_user}`;
        return (
          <View key={c.id} style={{ paddingVertical: 10, borderBottomWidth: i === demandesRecentes.length - 1 ? 0 : 1, borderBottomColor: UI.line }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ flex: 1, fontFamily: F.m, fontSize: 13, color: UI.ink }} numberOfLines={1}>{qui}</Text>
              <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }}>{montant(c.montant, c.currency || "CDF")}</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 4 }}>
              <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }} numberOfLines={1}>{dateCourte(c.createdat)} · {c.periode_remboursement || "?"} mois</Text>
              <Pastille label={e.label} ton={e.ton} />
            </View>
          </View>
        );
      })}
    </Carte>
  );

  const carteChoix = (membre) => {
    const actif = pourMembre === membre;
    const titre = membre ? "Pour un membre" : "Pour la coopérative";
    const sous = membre ? `${membres.length} membre(s) · ${statsCredits.membresAvecCredit} déjà financé(s) ou en demande` : `${sigle || cooperative || "Coopérative"} · ${statsCredits.coop} demande(s) coopérative${statsCredits.coopEnCours ? ` dont ${statsCredits.coopEnCours} en cours` : ""}`;
    return (
      <Pressable key={titre} onPress={() => changerDemandeur(membre)} style={[{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, borderWidth: 1.5, borderColor: actif ? UI.vert : UI.line, backgroundColor: actif ? UI.vertPale : UI.blanc }, actif ? ombre : null]}>
        <View style={{ width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: actif ? UI.vert : UI.piste }}>
          <SafeIcon IconComponent={Ionicons} name={membre ? "person-outline" : "business-outline"} size={20} color={actif ? UI.blanc : UI.muted} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: F.b, fontSize: 14, color: UI.ink }}>{titre}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={2}>{sous}</Text>
        </View>
        <SafeIcon IconComponent={Ionicons} name={actif ? "radio-button-on" : "radio-button-off"} size={20} color={actif ? UI.vert : UI.soft} />
      </Pressable>
    );
  };

  const infoMembre = customer && customer.id ? creditsParMembre[customer.id] : null;
  const blocMembreChoisi = membreChoisi ? (
    <Carte>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar nom={nomComplet(customer)} taille={46} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>Demandeur</Text>
          <Text style={{ fontFamily: F.b, fontSize: 16, color: UI.ink }} numberOfLines={1}>{nomComplet(customer) || `Membre #${customer.id}`}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={1}>
            {customer.phone || "Sans téléphone"}{customer.carte ? ` · carte ${customer.carte}` : ""}{Number(customer.hectare_cultive) > 0 ? ` · ${nombre(customer.hectare_cultive, 1)} ha` : ""}
          </Text>
        </View>
        <Pressable onPress={() => { setcustomer({}); setstep(1); }} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: UI.champ }}>
          <Text style={{ fontFamily: F.b, fontSize: 12, color: UI.ink }}>Changer</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: UI.line }}>
        {[
          ["Demandes", infoMembre ? nombre(infoMembre.nb) : "0"],
          ["En cours d’étude", infoMembre ? nombre(infoMembre.enCours) : "0"],
          ["Validées", infoMembre ? nombre(infoMembre.valides) : "0"],
          ["Dernière demande", infoMembre?.dernier ? `${montant(infoMembre.dernier.montant, infoMembre.dernier.currency || "CDF")} · ${dateCourte(infoMembre.dernier.createdat)}` : "—"],
        ].map(([k, v]) => (
          <View key={k} style={{ flexGrow: 1, flexBasis: "22%", minWidth: 110 }}>
            <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>{k}</Text>
            <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }} numberOfLines={1}>{v}</Text>
          </View>
        ))}
      </View>
      {infoMembre?.defaut ? <View style={{ marginTop: 12 }}><Alerte ton="critique" icone="alert-circle-outline" titre="Crédit en défaut" texte="Ce membre a un crédit en défaut de remboursement : la banque en tiendra compte dans l’étude du dossier." /></View>
        : infoMembre?.enCours ? <View style={{ marginTop: 12 }}><Alerte icone="hourglass-outline" titre="Demande déjà en cours" texte={`Ce membre a ${infoMembre.enCours} demande(s) en attente ou en examen. Vérifiez qu’il ne s’agit pas d’un doublon avant d’envoyer.`} /></View> : null}
    </Carte>
  ) : null;


  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Demande de crédit" subtitle="Financement agricole de la coopérative ou d’un membre" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
        refreshControl={<RefreshControl refreshing={chargement} onRefresh={chargerDonnees} colors={[UI.vert]} />}>
        <View style={{ width: "100%", maxWidth: 1120, alignSelf: "center", gap: 14 }}>
          <View>
            <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink }}>Nouvelle demande de crédit</Text>
            <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 2 }}>{cooperative || "Coopérative"}{statsCredits.derniere ? ` · dernière demande le ${dateCourte(statsCredits.derniere)}` : ""}</Text>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Kpi icone="documents-outline" label="Demandes" valeur={nombre(statsCredits.total)} detail={`${statsCredits.coop} coopérative · ${statsCredits.total - statsCredits.coop} membres`} />
            <Kpi icone="hourglass-outline" label="En attente ou en examen" valeur={nombre(statsCredits.enCours)} detail={statsCredits.enCours ? statsCredits.montantEnCours : "Aucune demande en cours"} />
            <Kpi icone="checkmark-circle-outline" label="Validées" valeur={nombre(statsCredits.valides)} detail={statsCredits.valides ? statsCredits.montantValide : "Aucun crédit validé"} />
            <Kpi icone="close-circle-outline" label="Rejetées" valeur={nombre(statsCredits.rejetes)} detail={statsCredits.total ? `${Math.round((statsCredits.rejetes / statsCredits.total) * 100)} % des demandes` : "—"} />
          </View>
          {succes ? <Alerte ton="bon" icone="checkmark-circle-outline" titre="Demande envoyée" texte={succes} /> : null}

          <Carte>
            <EnTete icone="help-circle-outline" titre="Qui demande le crédit ?" sousTitre="Le dossier transmis à la banque est établi au nom du demandeur" />
            <View style={{ flexDirection: large ? "row" : "column", gap: 10 }}>
              {carteChoix(false)}
              {carteChoix(true)}
            </View>
          </Carte>

          {pourMembre && !membreChoisi ? (
            large ? (
              <View style={{ flexDirection: "row", gap: 14, alignItems: "flex-start" }}>
                <View style={{ flex: 1.5 }}>{blocIdentification}</View>
                <View style={{ flex: 1 }}>{blocRecentes}</View>
              </View>
            ) : <>{blocIdentification}{blocRecentes}</>
          ) : (
            <View style={{ width: "100%", maxWidth: 820, alignSelf: "center", gap: 14 }}>
              {blocMembreChoisi}
              <View>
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
                              <IoniconsExpo name="calendar-outline" size={14} color={Colors.primary[500]} />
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
                                  <IoniconsExpo name={actif ? "radio-button-on" : "radio-button-off"} size={18} color={actif ? Colors.primary[500] : "#B9C4BE"} />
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
                                    <IoniconsExpo name="business-outline" size={14} color={sel ? Colors.whiteColor : Colors.text.secondary} />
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
                              <IoniconsExpo name="alert-circle" size={16} color={Colors.danger.main} />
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
                              <IoniconsExpo name="paper-plane-outline" size={18} color={Colors.whiteColor} />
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
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({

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
