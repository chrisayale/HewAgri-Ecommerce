import * as React from 'react';
import { View, Text, TextInput, Pressable, ScrollView, Keyboard, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { Colors } from '../../assets/styles/Styles';
import { Dims } from '../../assets/dimensions/Dimemensions';
import { Footer } from '../../components/Footer/comp.footer';
import { Header } from '../../components/Header/comp.header';
import { SafeIcon, Ionicons, FontAwesome5, Entypo } from '../../components/Icon/Icon';
import { btn, inputGroup } from '../../assets/styles/Styles';
import Toast from 'react-native-toast-message';
import { onRunExternalRQST, onRunInsertQRY, onRunRemoveQRY, CLE_SESSION_EXPIREE } from '../../services/communications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DialogBox from 'react-native-dialogbox';
import { Loader } from '../../components/Loader/comp.loader';
import { tbl_users } from '../../services/tables/tables';
import Snackbar from 'react-native-snackbar'
import Spinner from 'react-native-loading-spinner-overlay';
import { appnamecompangyname } from '../../assets/configs/configs';
import { routes } from '../../assets/helper/helper.routes';
import {
  screenContainer,
  screenContainerCentered,
  section,
  sectionTitle,
  sectionSubtitle,
  fieldGroup,
  fieldRow,
  divider,
  dividerVertical,
  text,
  btnPrimary,
  btnPrimaryLg,
  btnGhost,
  btnGhostLg,
  input,
  inputLabel,
  inputErrorText,
  card,
  cardElevated,
  flexRow,
  flexRowCenter,
  flexColCenter,
  avatarMd,
  badgePrimary,
  loadingOverlay,
  touchableOpacity,
  Shadows,
} from '../../assets/styles/Styles';
import { useWindowDimensions } from 'react-native';
import { Layout, Responsive } from '../../assets/tokens/DesignTokens';

export const SigninScreen = ({ navigation, route }) => {

  const { width, height } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const isMobile = width < Layout.breakpoints.md; // < 768px
  const isTablet = width >= Layout.breakpoints.md && width < Layout.breakpoints.lg; // 768-1024px
  const isDesktop = isWeb && width >= Layout.breakpoints.lg; // >= 1024px on web

  // Responsive values
  const formMaxWidth = isDesktop ? 420 : isTablet ? 480 : '92%';
  const screenPaddingHorizontal = isDesktop ? 32 : isTablet ? 24 : 16;
  const cardPadding = isDesktop ? 32 : isTablet ? 28 : 24;
  const logoSize = isDesktop ? 96 : isTablet ? 88 : 80;
  const borderRadius = isDesktop ? 16 : isTablet ? 14 : 12;
  const buttonHeight = isDesktop ? 56 : 52;
  const inputHeight = isDesktop ? 56 : isTablet ? 52 : 48;
  const fontScale = isDesktop ? 1 : isTablet ? 0.95 : 0.9;

  const [isloading, setisloading] = React.useState(false);
  const [num, setnum] = React.useState("");
  const [password, setpassword] = React.useState("");
  const [eye, seteye] = React.useState(true);
  // Mode de connexion : 'pin' = coopérative (identifiant + code PIN à 4 chiffres),
  // 'password' = livreur / personnel (téléphone ou e-mail + mot de passe).
  const [mode, setmode] = React.useState('pin');
  const isPinMode = mode === 'pin';
  // Pas d'écran de réinitialisation en libre-service dans le POS (ni PIN ni mot de passe) :
  // la réinitialisation passe par l'administration.
  const onIdentifiantOublie = () => {
    const msg = isPinMode
      ? "Pour réinitialiser le code PIN de la coopérative, contactez l'administrateur HewAgri."
      : "Pour réinitialiser votre mot de passe, contactez l'administrateur de votre coopérative.";
    setoutput(msg);
    Snackbar.show({ text: msg, duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.primary[600] });
  };
  const changerMode = (m) => { setmode(m); setpassword(""); setoutput(""); };
  // Le backend renvoie { status, message: "Interdit", data: "<raison>" } : la raison est dans data.
  const messageErreur = (data, message, defaut) =>
    (typeof data === 'string' && data.trim()) ? data : (data?.message || defaut || message);
  const [output, setoutput] = React.useState("");
  const ref = React.useRef();

  // Retour ici suite à une session expirée (401, voir communications.js) :
  // on l'explique au lieu d'un retour à la connexion sans message.
  React.useEffect(() => {
    AsyncStorage.getItem(CLE_SESSION_EXPIREE).then(v => {
      if (v === '1') {
        setoutput("Votre session a expiré. Reconnectez-vous pour continuer.");
        AsyncStorage.removeItem(CLE_SESSION_EXPIREE).catch(() => { });
      }
    }).catch(() => { });
  }, []);

  const onSubmit = async () => {
    setoutput("");
    const trimmedPhone = num.trim();
    const trimmedPassword = password.trim();
    if (trimmedPhone.length > 0) {
      if (isPinMode && !/^\d{4}$/.test(trimmedPassword)) {
        setoutput("Le code PIN doit comporter exactement 4 chiffres.");
        return;
      }
      if (trimmedPassword.length > 0) {
        setisloading(true)
        try {
          await onRunExternalRQST(isPinMode ? {
            method: "POST",
            url: "/users/user/auth/cooperative",
            data: {
              identifiant: trimmedPhone,
              pin: trimmedPassword
            }
          } : {
            method: "POST",
            url: "/users/user/auth",
            data: {
              phone: trimmedPhone,
              password: trimmedPassword
            }
          }, (err, done) => {
            if (done) {
              setisloading(false)
              const { status, data, message } = done;
              switch (status) {
                case 200:
                  const { user, token } = data
                  const {
                    nom,
                    id,
                    postnom,
                    prenom,
                    phone,
                    lastlogin,
                    uuid,
                    sexe,
                    hectare_cultive,
                    date_naiss,
                    __tbl_ecom_roles,
                    avatar,
                    email,
                    id_cooperative
                  } = user;

                  const roles = Array.from(__tbl_ecom_roles).map(r => r && r['id'])

                  // STRICT ROLE VALIDATION: Only allow Coop Admin (has cooperative) or Livreur (role 4 = agent)
                  // Role mapping: 1=super_admin, 2=admin, 3=manager, 4=agent(livreur), 5=client
                  const hasCooperative = !isNaN(id_cooperative);
                  const isLivreur = roles.includes(4); // role 4 = agent = Livreur
                  const isCoopAdmin = hasCooperative && (roles.includes(1) || roles.includes(2) || roles.includes(3)); // role 1=super_admin, 2=admin, 3=manager

                  if (!isCoopAdmin && !isLivreur) {
                    setoutput(`Accès refusé : seuls les comptes Coopérative (Admin) et Livreur peuvent se connecter au POS.`)
                    Snackbar.show({
                      numberOfLines: 10,
                      text: `Accès refusé : seuls les comptes Coopérative (Admin) et Livreur peuvent se connecter au POS.`,
                      duration: Snackbar.LENGTH_LONG,
                      backgroundColor: Colors.dangerColor
                    });
                    return;
                  }

                  const typeaccount = isCoopAdmin ? 2 : 1; // 2 = Coop Admin, 1 = Livreur
                  const cooperativeId = isCoopAdmin ? id_cooperative : 0;

                  // Clear existing users first to avoid seed data conflicts
                  onRunRemoveQRY({ table: tbl_users, clause: '' }, (err, done) => {
                    if (err) {
                      console.error('[SigninScreen] Clear users error:', err);
                      // Continue anyway - the insert will handle duplicates
                    }
                    console.log('[SigninScreen] API auth response data:', JSON.stringify(data, null, 2));

                    // Fix a) lastlogin: use ISO string or current time if undefined
                    const safeLastLogin = user.lastlogin ?? new Date().toISOString();

                    // Fix b) crearedon: use ISO string for consistent storage
                    const createdOn = new Date().toISOString();

                    // Fix c) chaine: strip sensitive fields (password hash) before stringifying
                    const { password: _password, ...userSafe } = user;
                    const safeChaine = JSON.stringify({ token, user: userSafe });

                    // Fix d) roles: verify JSON array of role IDs
                    const rolesJson = JSON.stringify(roles);

                    console.log('[SigninScreen] Inserting user with:', {
                      realid: id,
                      nom,
                      postnom,
                      prenom,
                      token: token.substring(0, 20) + '...',
                      phone,
                      email,
                      lastlogin: safeLastLogin,
                      uuid,
                      avatar,
                      idcooperative: cooperativeId,
                      sexe,
                      roles: rolesJson,
                      typeaccount,
                      crearedon: createdOn,
                      chaineLength: safeChaine.length
                    });

                    onRunInsertQRY({
                    table: tbl_users,
                    columns: `'id', 'realid', 'nom', 'postnom', 'prenom', 'token', 'phone', 'email', 'lastlogin', 'uuid', 'avatar', 'idcooperative', 'chaine', 'crearedon', 'sexe', 'roles', 'typeaccount'`,
                    dot: "?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?",
                    values: [`${id}`, `${id}`, `${nom}`, `${postnom}`, `${prenom}`, `${token}`, `${phone}`, `${email}`, `${safeLastLogin}`, `${uuid}`, `${avatar}`, `${cooperativeId}`, `${safeChaine}`, `${createdOn}`, `${sexe}`, `${rolesJson}`, `${typeaccount}`]
                  }, (err, insert) => {
                    if (err) {
                      console.error('[SigninScreen] Local DB insert error:', err);
                      setoutput(`Erreur lors de l'enregistrement de la session locale: ${err.message || err}`);
                      Snackbar.show({
                        text: `Erreur lors de l'enregistrement de la session locale: ${err.message || err}`,
                        duration: Snackbar.LENGTH_LONG,
                        backgroundColor: Colors.dangerColor
                      });
                      return;
                    }
                    if (insert) {
                      global.token = token;
                      global.user = insert;

                      if (isCoopAdmin) {
                        // Fetch cooperative details for Coop Admin
                        onRunExternalRQST({
                          method: "GET",
                          url: `/cooperatives/cooperative/${cooperativeId}`
                        }, (err, done) => {
                          if (done) {
                            const { status, message, data } = done;
                            if (status === 200) {
                              global.idcooperative = cooperativeId
                              global.coopec = data;
                              navigation.replace("tabs");
                            } else {
                              setoutput("Erreur lors du chargement de la coopérative. Vérifiez votre connexion.")
                              Snackbar.show({
                                text: "Erreur lors du chargement de la coopérative. Vérifiez votre connexion.",
                                duration: Snackbar.LENGTH_LONG,
                                backgroundColor: Colors.dangerColor
                              });
                            }
                          } else {
                            setoutput("Erreur de connexion lors du chargement de la coopérative.")
                            Snackbar.show({
                              text: "Erreur de connexion lors du chargement de la coopérative.",
                              duration: Snackbar.LENGTH_LONG,
                              backgroundColor: Colors.dangerColor
                            });
                          }
                        })
                      } else {
                        // Livreur - no cooperative needed, go directly to livreur home
                        navigation.replace(routes['homelivreur']);
                      }
                    } else {
                      setisloading(false);
                      setoutput("Erreur lors de l'enregistrement de la session locale.")
                      Snackbar.show({
                        text: "Erreur lors de l'enregistrement de la session locale.",
                        duration: Snackbar.LENGTH_INDEFINITE,
                        backgroundColor: Colors.dangerColor
                      });
                    }
                  })
                  })
                  break;
                case 401:
                  // Backend returns 401 for "You dont have right access" (role not allowed)
                  const errorMsg401 = messageErreur(data, message, "Accès non autorisé : rôle non permis");
                  setoutput(errorMsg401)
                  Snackbar.show({
                    text: errorMsg401,
                    duration: Snackbar.LENGTH_SHORT,
                    backgroundColor: Colors.dangerColor
                  });
                  break;
                case 403:
                  // Backend returns 403 for "Phone | Email or Password incorrect"
                  // Use backend message if available, otherwise show generic message
                  const errorMsg403 = isPinMode
                    ? messageErreur(data, message, "Identifiant ou code PIN incorrect.")
                    : "Téléphone / e-mail ou mot de passe incorrect.";
                  setoutput(errorMsg403)
                  Snackbar.show({
                    text: errorMsg403,
                    duration: Snackbar.LENGTH_SHORT,
                    backgroundColor: Colors.dangerColor
                  });
                  break;
                case 402:
                  setoutput("Votre compte n'est pas encore activé")
                  ref.current.confirm({
                    title: "Vérification compte",
                    content: "Votre compte n'est pas encore activé, voulez-vous activer le compte ?",
                    ok: {
                      text: 'Vérifier le compte',
                      style: {
                        color: Colors.primaryColor,
                        fontFamily: 'mons'
                      },
                      callback: () => navigation.replace(routes['verifyaccount'], { item: done['data'] })
                    },
                    cancel: {
                      text: 'Annuler',
                      style: {
                        color: Colors.darkColor,
                        fontFamily: "mons-e"
                      }
                    },
                  })
                  Snackbar.show({
                    text: "Compte non activé",
                    duration: Snackbar.LENGTH_SHORT,
                    backgroundColor: Colors.dangerColor
                  });
                  break;
                default:
                  // Handle other status codes (e.g., 401 Unauthorized for role not allowed)
                  // Also check for error details from the axios error response
                  const errData = err?.response?.data;
                  const errStatus = err?.response?.status;
                  const errUrl = err?.config?.url;
                  const errorMsgDefault = (typeof data === 'string' && data.trim() ? data : null)
                    || data?.message
                    || message
                    || errData?.message
                    || errData?.error
                    || "Une erreur inconnue vient de se produire !";
                  console.error('[SigninScreen] Auth error (default case):', {
                    status: errStatus,
                    data: errData,
                    url: errUrl,
                    message: errorMsgDefault,
                  });
                  setoutput(errorMsgDefault)
                  Snackbar.show({
                    text: errorMsgDefault,
                    duration: Snackbar.LENGTH_SHORT,
                    backgroundColor: Colors.dangerColor
                  });
                  break;
              }
            } else {
              setisloading(false)
              // Extract detailed error from the axios error response
              const errData = err?.response?.data ?? err?.data;
              const errStatus = err?.response?.status ?? err?.status;
              const errUrl = err?.config?.url ?? err?.url;
              // « Serveur injoignable » seulement sans aucune réponse du serveur ;
              // un refus (403 PIN faux, 429 trop de tentatives…) affiche son motif.
              const isNetError = err?.isNetworkError === true || (!errStatus && !errData);
              const errMsg = isNetError
                ? "Serveur injoignable : vérifiez votre connexion internet puis réessayez."
                : errStatus === 429
                  ? "Trop de tentatives de connexion. Patientez quelques minutes puis réessayez."
                  : messageErreur(errData, errData?.message,
                    errStatus === 401 || errStatus === 403 || errStatus === 404
                      ? "Identifiant ou code PIN incorrect."
                      : "Erreur du serveur, réessayez dans un instant.");
              console.error('[SigninScreen] Auth error details:', {
                status: errStatus,
                data: errData,
                url: errUrl,
                message: errMsg,
                isNetworkError: isNetError,
              });
              setoutput(errMsg)
              Snackbar.show({
                text: errMsg,
                duration: Snackbar.LENGTH_SHORT,
                backgroundColor: Colors.dangerColor
              });
            }
          })
        } catch (error) {
          setisloading(false)
          setoutput("Une erreur inattendue s'est produite.")
          Snackbar.show({
            text: "Une erreur inattendue s'est produite.",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.dangerColor
          });
        }
      } else {
        Snackbar.show({
          text: isPinMode ? "Entrez le code PIN de la coopérative !" : "Entrez votre mot de passe de connexion !",
          duration: Snackbar.LENGTH_SHORT,
          backgroundColor: Colors.dangerColor
        });
      }
    } else {
      Snackbar.show({
        text: isPinMode ? "Entrez l'identifiant de la coopérative (n° d'enregistrement, téléphone ou e-mail)" : "Entrez votre numéro de téléphone ou l'adresse mail",
        duration: Snackbar.LENGTH_SHORT,
        backgroundColor: Colors.dangerColor
      });
    }
  };

  // ---- Présentation ----------------------------------------------------
  // Polices réellement chargées (LoadingScreen) : Poppins Regular / Medium / SemiBold.
  // On les fixe ici explicitement : les jetons label* ont un lineHeight relatif (1.5)
  // que React Native lit comme 1,5 px (textes coupés) et 'mons-m' n'existe pas (police serif).
  const F = { r: 'mons-a', m: 'mons-b', s: 'mons' };
  const VERT = Colors.primary[500];
  const VERT_FONCE = Colors.primary[600];
  const isWide = isDesktop && width >= 1100;
  const gutter = screenPaddingHorizontal;
  const pinCell = Math.max(48, Math.min(isDesktop ? 62 : 58, Math.floor(((isWide ? 440 : Math.min(width - gutter * 2, 480)) - cardPadding * 2 - 3 * 12) / 4)));
  const pinComplet = password.length === 4;
  const peutValider = num.trim().length > 0 && (isPinMode ? pinComplet : password.length > 0) && !isloading;

  const label = { fontFamily: F.m, fontSize: 13, lineHeight: 18, color: '#2F3A35', marginBottom: 8 };
  const hint = { fontFamily: F.r, fontSize: 12, lineHeight: 16, color: '#8A968F', marginTop: 6, marginLeft: 2 };
  const champ = (focus) => ({
    flexDirection: 'row', alignItems: 'center', minHeight: inputHeight,
    backgroundColor: focus ? '#FFFFFF' : '#F5F8F6', borderRadius: 12,
    borderWidth: 1.5, borderColor: focus ? VERT : '#E1E8E4',
  });
  const [focusId, setFocusId] = React.useState(false);
  const [focusPin, setFocusPin] = React.useState(false);
  const pinRef = React.useRef(null);

  const Marque = ({ compact }) => (
    <View style={{ alignItems: compact ? 'center' : 'flex-start', gap: compact ? 10 : 16 }}>
      <View style={{ width: compact ? logoSize : 72, height: compact ? logoSize : 72, borderRadius: 22, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', ...Shadows.shadow.lg }}>
        <SafeIcon IconComponent={Ionicons} name="leaf" size={(compact ? logoSize : 72) * 0.5} color={VERT} />
      </View>
      <Text style={{ fontFamily: F.s, fontSize: (compact ? 28 : 40) * fontScale, lineHeight: (compact ? 36 : 48) * fontScale, color: '#FFFFFF', textAlign: compact ? 'center' : 'left' }}>HewAgri POS</Text>
      <Text style={{ fontFamily: F.r, fontSize: (compact ? 14 : 17) * fontScale, lineHeight: (compact ? 20 : 26) * fontScale, color: 'rgba(255,255,255,0.85)', textAlign: compact ? 'center' : 'left', maxWidth: 420 }}>
        {compact ? 'Connectez-vous à votre espace' : 'La caisse et la gestion de votre coopérative agricole, au même endroit.'}
      </Text>
      {!compact && (
        <View style={{ gap: 14, marginTop: 12 }}>
          {[
            ['cube-outline', 'Stocks et approvisionnements'],
            ['cart-outline', 'Commandes et livraisons'],
            ['wallet-outline', 'Crédits et finances'],
          ].map(([ic, t]) => (
            <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' }}>
                <SafeIcon IconComponent={Ionicons} name={ic} size={18} color="#FFFFFF" />
              </View>
              <Text style={{ fontFamily: F.m, fontSize: 15, lineHeight: 22, color: 'rgba(255,255,255,0.92)' }}>{t}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );

  return (
    <>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1, width: '100%', backgroundColor: VERT_FONCE }}
        keyboardVerticalOffset={0}
      >
        {/* Décor : halos discrets */}
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', width: 520, height: 520, borderRadius: 260, backgroundColor: 'rgba(255,255,255,0.05)', top: -200, right: -160 }} />
          <View style={{ position: 'absolute', width: 380, height: 380, borderRadius: 190, backgroundColor: 'rgba(255,255,255,0.04)', bottom: -140, left: -120 }} />
          <View style={{ position: 'absolute', width: 160, height: 160, borderRadius: 80, backgroundColor: 'rgba(255,255,255,0.05)', top: '45%', left: '8%' }} />
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: gutter, paddingTop: isDesktop ? 48 : 28, paddingBottom: 72 }}
          showsVerticalScrollIndicator={false}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ width: '100%', maxWidth: isWide ? 1040 : 480, alignSelf: 'center', flexDirection: isWide ? 'row' : 'column', alignItems: 'center', gap: isWide ? 64 : 28 }}>
            <View style={{ flex: isWide ? 1 : undefined, width: isWide ? undefined : '100%' }}>
              <Marque compact={!isWide} />
            </View>

            <View style={{ width: '100%', maxWidth: isWide ? 440 : 480 }}>
              {/* Carte de connexion */}
              <View style={{ backgroundColor: '#FFFFFF', borderRadius: 20, padding: cardPadding, ...Shadows.shadow.xl }}>
                <Text style={{ fontFamily: F.s, fontSize: 20, lineHeight: 28, color: '#16231C' }}>Connexion</Text>
                <Text style={{ fontFamily: F.r, fontSize: 13, lineHeight: 19, color: '#6B7770', marginTop: 2, marginBottom: 18 }}>
                  {isPinMode ? 'Espace coopérative' : 'Espace livreur'}
                </Text>

                {/* Choix du mode */}
                <View role="tablist" style={{ flexDirection: 'row', backgroundColor: '#EEF3F0', borderRadius: 12, padding: 4, marginBottom: 20 }}>
                  {[
                    { key: 'pin', label: 'Coopérative', icon: 'business-outline' },
                    { key: 'password', label: 'Livreur', icon: 'bicycle-outline' },
                  ].map(o => {
                    const actif = mode === o.key;
                    return (
                      <Pressable
                        key={o.key}
                        onPress={() => changerMode(o.key)}
                        role="tab"
                        aria-selected={actif}
                        style={({ pressed }) => [{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10, borderRadius: 9, backgroundColor: actif ? '#FFFFFF' : 'transparent', ...(actif ? Shadows.shadow.sm : {}) }, pressed && !actif && { opacity: 0.7 }]}
                      >
                        <SafeIcon IconComponent={Ionicons} name={o.icon} size={17} color={actif ? VERT : '#7C8882'} />
                        <Text numberOfLines={1} style={{ fontFamily: actif ? F.s : F.m, fontSize: 14, lineHeight: 20, color: actif ? VERT_FONCE : '#6B7770' }}>{o.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                {String(output).length > 0 && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FDECEC', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, marginBottom: 16 }}>
                    <SafeIcon IconComponent={Ionicons} name="alert-circle-outline" size={20} color={Colors.danger.main} style={{ flexShrink: 0 }} />
                    <Text style={{ fontFamily: F.r, fontSize: 13, lineHeight: 19, color: '#B42318', flex: 1, minWidth: 0 }}>{output}</Text>
                  </View>
                )}

                {/* Email ou téléphone */}
                <Text style={label}>Adresse email ou téléphone</Text>
                <View style={champ(focusId)}>
                  <View style={{ width: 48, alignItems: 'center', justifyContent: 'center' }}>
                    <SafeIcon IconComponent={Ionicons} name={isPinMode ? 'business-outline' : 'person-outline'} size={19} color={focusId ? VERT : '#8A968F'} />
                  </View>
                  <TextInput
                    placeholder="Email ou téléphone"
                    placeholderTextColor="#A3ADA8"
                    value={num}
                    maxLength={50}
                    keyboardType={isPinMode ? 'default' : 'email-address'}
                    inputMode={isPinMode ? 'text' : 'email'}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete={isPinMode ? 'username' : 'email'}
                    enterKeyHint="next"
                    onFocus={() => setFocusId(true)}
                    onBlur={() => setFocusId(false)}
                    onSubmitEditing={() => isPinMode ? pinRef.current?.focus() : null}
                    onChangeText={setnum}
                    style={{ flex: 1, minWidth: 0, height: inputHeight, paddingRight: 14, fontFamily: F.r, fontSize: 15, color: '#16231C', outlineStyle: 'none' }}
                  />
                </View>
                <Text style={hint}>{isPinMode ? 'Celui de la coopérative' : 'Celui de votre compte'}</Text>

                {/* Code PIN (4 cases) ou mot de passe */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 8 }}>
                  <Text style={{ ...label, marginBottom: 0 }}>{isPinMode ? 'Code PIN' : 'Mot de passe'}</Text>
                  <Pressable onPress={() => seteye(!eye)} hitSlop={8} aria-label={eye ? 'Afficher' : 'Masquer'} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6 }, pressed && { opacity: 0.6 }]}>
                    <SafeIcon IconComponent={Ionicons} name={eye ? 'eye-outline' : 'eye-off-outline'} size={16} color="#6B7770" />
                    <Text style={{ fontFamily: F.m, fontSize: 12, lineHeight: 16, color: '#6B7770' }}>{eye ? 'Afficher' : 'Masquer'}</Text>
                  </Pressable>
                </View>

                {isPinMode ? (
                  <Pressable onPress={() => pinRef.current?.focus()} aria-label="Code PIN" style={{ position: 'relative' }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                      {[0, 1, 2, 3].map(i => {
                        const ch = password[i];
                        const courant = focusPin && (i === password.length || (pinComplet && i === 3));
                        return (
                          <View key={i} style={{
                            flex: 1, maxWidth: pinCell + 12, height: pinCell, borderRadius: 14,
                            alignItems: 'center', justifyContent: 'center',
                            backgroundColor: ch ? '#EAF6EF' : '#F5F8F6',
                            borderWidth: courant ? 2 : 1.5,
                            borderColor: courant ? VERT : ch ? '#9ED3B4' : '#E1E8E4',
                          }}>
                            {ch
                              ? (eye
                                ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: '#16231C' }} />
                                : <Text style={{ fontFamily: F.s, fontSize: 24, lineHeight: 30, color: '#16231C' }}>{ch}</Text>)
                              : courant ? <View style={{ width: 2, height: 22, borderRadius: 1, backgroundColor: VERT }} /> : null}
                          </View>
                        );
                      })}
                    </View>
                    {/* Saisie réelle, invisible, posée sur les cases */}
                    <TextInput
                      ref={pinRef}
                      value={password}
                      onChangeText={(t) => setpassword(t.replace(/\D/g, '').slice(0, 4))}
                      maxLength={4}
                      keyboardType="number-pad"
                      inputMode="numeric"
                      autoComplete="off"
                      textContentType="oneTimeCode"
                      caretHidden
                      contextMenuHidden
                      enterKeyHint="go"
                      onFocus={() => setFocusPin(true)}
                      onBlur={() => setFocusPin(false)}
                      onSubmitEditing={onSubmit}
                      aria-label="Code PIN"
                      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.011, color: 'transparent', fontSize: 1, outlineStyle: 'none' }}
                    />
                  </Pressable>
                ) : (
                  <View style={champ(focusPin)}>
                    <View style={{ width: 48, alignItems: 'center', justifyContent: 'center' }}>
                      <SafeIcon IconComponent={Ionicons} name="shield-checkmark-outline" size={19} color={focusPin ? VERT : '#8A968F'} />
                    </View>
                    <TextInput
                      placeholder="••••••••"
                      placeholderTextColor="#A3ADA8"
                      value={password}
                      secureTextEntry={eye}
                      autoComplete="current-password"
                      enterKeyHint="go"
                      maxLength={128}
                      onFocus={() => setFocusPin(true)}
                      onBlur={() => setFocusPin(false)}
                      onSubmitEditing={onSubmit}
                      onChangeText={setpassword}
                      style={{ flex: 1, minWidth: 0, height: inputHeight, paddingRight: 14, fontFamily: F.r, fontSize: 15, color: '#16231C', outlineStyle: 'none' }}
                    />
                  </View>
                )}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <Text style={hint}>{isPinMode ? '4 chiffres' : ' '}</Text>
                  <Pressable
                    onPress={onIdentifiantOublie}
                    hitSlop={6}
                    style={({ pressed }) => [{ marginTop: 6 }, pressed && { opacity: 0.6 }]}
                  >
                    <Text style={{ fontFamily: F.m, fontSize: 12, lineHeight: 16, color: VERT }}>{isPinMode ? 'Code PIN oublié ?' : 'Mot de passe oublié ?'}</Text>
                  </Pressable>
                </View>

                {/* Valider */}
                <Pressable
                  onPress={onSubmit}
                  disabled={!peutValider}
                  role="button"
                  style={({ pressed }) => [{
                    marginTop: 24, minHeight: buttonHeight, borderRadius: 12,
                    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
                    backgroundColor: peutValider ? VERT : '#A9CDB8',
                    ...(peutValider && isDesktop ? Shadows.shadow.md : {}),
                  }, pressed && { opacity: 0.88, transform: [{ scale: 0.99 }] }]}
                >
                  {isloading
                    ? <ActivityIndicator size="small" color="#FFFFFF" />
                    : <SafeIcon IconComponent={Ionicons} name="arrow-forward" size={18} color="#FFFFFF" />}
                  <Text style={{ fontFamily: F.s, fontSize: 15, lineHeight: 22, color: '#FFFFFF' }}>{isloading ? 'Connexion…' : 'Se connecter'}</Text>
                </Pressable>
              </View>

              {/* Actions secondaires */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
                {[
                  { t: 'Créer un compte', on: () => navigation.navigate(routes['demandecooperative']) },
                  { t: 'Vérifier mon compte', on: () => navigation.navigate(routes['verifyaccount']) },
                ].map(b => (
                  <Pressable
                    key={b.t}
                    onPress={b.on}
                    style={({ pressed }) => [{ flexGrow: 1, flexBasis: 180, minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.45)', backgroundColor: 'rgba(255,255,255,0.08)' }, pressed && { backgroundColor: 'rgba(255,255,255,0.16)' }]}
                  >
                    <Text style={{ fontFamily: F.m, fontSize: 14, lineHeight: 20, color: '#FFFFFF' }}>{b.t}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 18, color: 'rgba(255,255,255,0.6)', textAlign: 'center', marginTop: 20 }}>
                HewAgri POS · Gestion coopérative agricole · v1.0.0
              </Text>
            </View>
          </View>
        </ScrollView>
        <Footer />
      </KeyboardAvoidingView>
      <DialogBox ref={ref} isOverlayClickClose={false} />
    </>
  )
}
