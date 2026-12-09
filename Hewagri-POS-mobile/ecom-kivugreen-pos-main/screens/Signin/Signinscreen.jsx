import * as React from 'react';
import { View, Text, TextInput, Pressable, ScrollView, Keyboard, KeyboardAvoidingView, Platform, RefreshControl } from 'react-native';
import { Colors } from '../../assets/styles/Styles';
import { Dims } from '../../assets/dimensions/Dimemensions';
import { Footer } from '../../components/Footer/comp.footer';
import { Header } from '../../components/Header/comp.header';
import { SafeIcon, Ionicons, FontAwesome5, Entypo } from '../../components/Icon/Icon';
import { btn, inputGroup } from '../../assets/styles/Styles';
import Toast from 'react-native-toast-message';
import { onRunExternalRQST, onRunInsertQRY, onRunRemoveQRY } from '../../services/communications';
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
  const [output, setoutput] = React.useState("");
  const ref = React.useRef();

  const onSubmit = async () => {
    setoutput("");
    const trimmedPhone = num.trim();
    const trimmedPassword = password.trim();
    if (trimmedPhone.length > 0) {
      if (trimmedPassword.length > 0) {
        setisloading(true)
        try {
          await onRunExternalRQST({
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
                  const errorMsg401 = data?.message || message || "Accès non autorisé : rôle non permis";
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
                  const errorMsg403 = data?.message || message || "Le mot de passe ou le nom d'utilisateur est incorrect";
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
                      callback: () => navigation.replace("verifyaccount", { item: done['data'] })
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
                  const errorMsgDefault = data?.message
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
              const errData = err?.response?.data;
              const errStatus = err?.response?.status;
              const errUrl = err?.config?.url;
              const isNetError = err?.isNetworkError || !err?.response;
              // Provide user-friendly message for network errors
              const errMsg = isNetError
                ? "Serveur injoignable, vérifiez que le backend est démarré"
                : (errData?.message
                  || errData?.error
                  || err?.message
                  || "Erreur de connexion au serveur. Vérifiez votre connexion internet.");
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
          text: "Entrez votre mot de passe de connexion !",
          duration: Snackbar.LENGTH_SHORT,
          backgroundColor: Colors.dangerColor
        });
      }
    } else {
      Snackbar.show({
        text: "Entrez votre numéro de téléphone ou l'adresse mail",
        duration: Snackbar.LENGTH_SHORT,
        backgroundColor: Colors.dangerColor
      });
    }
  };

  return (
    <>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[screenContainer, { backgroundColor: Colors.primary[500] }]}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            paddingBottom: isDesktop ? 80 : 40,
            backgroundColor: Colors.primary[500],
            paddingHorizontal: screenPaddingHorizontal,
          }}
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          keyboardDismissMode='interactive'
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl
            colors={[Colors.primary[500]]}
            refreshing={isloading}
            onRefresh={() => {}}
          />}
        >
          <View style={{ width: formMaxWidth, alignSelf: 'center', marginTop: isDesktop ? 80 : isTablet ? 48 : 32, marginBottom: isDesktop ? 60 : 32 }}>
            {/* Logo/Brand Section */}
            <View style={{ ...flexColCenter, marginBottom: isDesktop ? 48 : 40, gap: 12 }}>
              <View style={{
                width: logoSize,
                height: logoSize,
                borderRadius: logoSize / 2,
                backgroundColor: Colors.whiteColor,
                ...flexRowCenter,
                ...Shadows.shadow.lg,
                marginBottom: 8,
              }}>
                <SafeIcon IconComponent={Ionicons} name="leaf" size={logoSize * 0.5} color={Colors.primary[500]} />
              </View>
              <Text style={{
                ...text.h2,
                color: Colors.whiteColor,
                fontWeight: '700',
                letterSpacing: -0.5,
                textAlign: 'center',
                maxWidth: '100%',
                fontSize: text.h2.fontSize * fontScale,
              }}>
                HewAgri POS
              </Text>
              <Text style={{
                ...text.bodyMedium,
                color: 'rgba(255,255,255,0.9)',
                textAlign: 'center',
                maxWidth: '100%',
                lineHeight: 22 * fontScale,
                fontSize: text.bodyMedium.fontSize * fontScale,
              }}>
                Connectez-vous à votre espace
              </Text>
            </View>

            {/* Login Form Card */}
            <View style={[cardElevated, { padding: cardPadding, backgroundColor: Colors.whiteColor, borderRadius }]}>
              {String(output).length > 0 && (
                <View style={{
                  backgroundColor: Colors.dInRGBA,
                  borderRadius: 8,
                  padding: 12,
                  marginBottom: 16,
                  borderLeftWidth: 3,
                  borderLeftColor: Colors.danger.main,
                  flexDirection: 'row',
                  alignItems: 'center', // Center vertically to align icon with first line
                  gap: 10,
                }}>
                  <SafeIcon IconComponent={Ionicons} name="alert-circle-outline" size={22} color={Colors.danger.main} style={{ flexShrink: 0, marginTop: 0 }} />
                  <Text style={{ ...text.bodySmall, color: Colors.danger.main, flex: 1, flexShrink: 1, minWidth: 0, lineHeight: 20 }}>
                    {output}
                  </Text>
                </View>
              )}

              {/* Email/Phone Field */}
              <View style={fieldGroup}>
                <Text style={inputLabel}>Adresse email ou téléphone</Text>
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: Colors.neutral[50],
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: Colors.border.main,
                  minHeight: inputHeight,
                }}>
                  <View style={{
                    paddingHorizontal: 16,
                    borderRightWidth: 1,
                    borderRightColor: Colors.border.light,
                    justifyContent: 'center',
                    alignItems: 'center',
                    minWidth: 56,
                    flexShrink: 0,
                  }}>
                    <SafeIcon IconComponent={FontAwesome5} name="envelope" size={20} color={Colors.primary[500]} />
                  </View>
                  <TextInput
                    placeholder={isMobile ? "Email ou téléphone" : "ex: user@domaine.com ou +243xxxxxxxxx"}
                    value={num}
                    maxLength={50}
                    keyboardType="email-address"
                    inputMode="email"
                    autoCapitalize="none"
                    autoComplete="email"
                    enterKeyHint="next"
                    onChangeText={(t) => setnum(t)}
                    style={{
                      ...input,
                      flex: 1,
                      minWidth: 0, // Critical for text truncation on flex children
                      backgroundColor: 'transparent',
                      borderWidth: 0,
                      paddingHorizontal: 16,
                      paddingVertical: 14,
                      fontSize: 16 * fontScale,
                      height: inputHeight,
                    }}
                  />
                </View>
              </View>

              {/* Password Field */}
              <View style={fieldGroup}>
                <Text style={inputLabel}>Mot de passe</Text>
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: Colors.neutral[50],
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: Colors.border.main,
                  minHeight: inputHeight,
                }}>
                  <View style={{
                    paddingHorizontal: 16,
                    borderRightWidth: 1,
                    borderRightColor: Colors.border.light,
                    justifyContent: 'center',
                    alignItems: 'center',
                    minWidth: 56,
                    flexShrink: 0,
                  }}>
                    <SafeIcon IconComponent={Entypo} name="lock" size={20} color={Colors.primary[500]} />
                  </View>
                  <TextInput
                    placeholder="••••••••"
                    value={password}
                    secureTextEntry={eye}
                    autoComplete="current-password"
                    enterKeyHint="go"
                    onChangeText={(t) => setpassword(t)}
                    style={{
                      ...input,
                      flex: 1,
                      minWidth: 0,
                      backgroundColor: 'transparent',
                      borderWidth: 0,
                      paddingHorizontal: 16,
                      paddingVertical: 14,
                      fontSize: 16 * fontScale,
                      height: inputHeight,
                    }}
                  />
                  <Pressable
                    onPress={() => seteye(!eye)}
                    style={({ pressed }) => [{ paddingHorizontal: 16, paddingVertical: 14, flexShrink: 0 }, pressed && { opacity: 0.7 }]}
                    android_ripple={{ color: Colors.primary[200] }}
                  >
                    <SafeIcon IconComponent={Ionicons} name={eye ? "eye-off-outline" : "eye-outline"} size={22} color={Colors.text.tertiary} />
                  </Pressable>
                </View>
              </View>

              {/* Submit Button */}
              <View style={{ marginTop: 12 }}>
                <Pressable
                  onPress={onSubmit}
                  disabled={isloading}
                  style={({ pressed }) => [
                    [btnPrimaryLg, {
                      minHeight: buttonHeight,
                      borderRadius: isDesktop ? 10 : 8,
                      ...(isDesktop ? Shadows.shadow.md : {})
                    }],
                    pressed && { opacity: 0.85 }
                  ]}
                  android_ripple={{ color: Colors.whiteColor }}
                >
                  {isloading ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
                      <Spinner size="small" color={Colors.whiteColor} />
                      <Text style={{ ...text.buttonLarge, color: Colors.whiteColor, fontSize: text.buttonLarge.fontSize * fontScale }}>Connexion en cours...</Text>
                    </View>
                  ) : (
                    <Text style={{ ...text.buttonLarge, color: Colors.whiteColor, fontSize: text.buttonLarge.fontSize * fontScale }}>Se connecter</Text>
                  )}
                </Pressable>
              </View>
            </View>

            {/* Divider with "OR" */}
            <View style={{ ...flexRowCenter, marginVertical: 28, gap: 16 }}>
              <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.3)' }} />
              <View style={{ backgroundColor: 'rgba(255,255,255,0.15)', paddingHorizontal: 16, paddingVertical: 4, borderRadius: 20 }}>
                <Text style={{ ...text.labelSmall, color: Colors.whiteColor, textTransform: 'uppercase', letterSpacing: 1.5, fontWeight: '600', fontSize: text.labelSmall.fontSize * fontScale }}>Ou</Text>
              </View>
              <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.3)' }} />
            </View>

            {/* Secondary Actions */}
            <View style={{ gap: 10, marginTop: 4 }}>
              <Pressable
                onPress={() => navigation.navigate(routes['auth'])}
                style={({ pressed }) => [
                  [btnGhostLg, { backgroundColor: Colors.whiteColor, borderWidth: 1.5, borderColor: Colors.primary[500], minHeight: buttonHeight, borderRadius: isDesktop ? 10 : 8 }],
                  pressed && { opacity: 0.85 }
                ]}
                android_ripple={{ color: Colors.primary[200] }}
              >
                <Text style={{ ...text.buttonLarge, color: Colors.primary[500], fontWeight: '600', fontSize: text.buttonLarge.fontSize * fontScale }}>Créer un compte</Text>
              </Pressable>

              <Pressable
                onPress={() => navigation.navigate("verifyaccount")}
                style={({ pressed }) => [
                  [btnGhostLg, { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.4)', minHeight: buttonHeight, borderRadius: isDesktop ? 10 : 8 }],
                  pressed && { opacity: 0.85 }
                ]}
                android_ripple={{ color: Colors.whiteColor }}
              >
                <Text style={{ ...text.buttonLarge, color: Colors.whiteColor, fontWeight: '600', fontSize: text.buttonLarge.fontSize * fontScale }}>Vérifier mon compte</Text>
              </Pressable>

              <Pressable
                onPress={() => navigation.navigate("forgotpassword")}
                style={({ pressed }) => [
                  [btnGhostLg, { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.4)', minHeight: buttonHeight, borderRadius: isDesktop ? 10 : 8 }],
                  pressed && { opacity: 0.85 }
                ]}
                android_ripple={{ color: Colors.whiteColor }}
              >
                <Text style={{ ...text.buttonLarge, color: Colors.whiteColor, fontWeight: '600', fontSize: text.buttonLarge.fontSize * fontScale }}>Mot de passe oublié</Text>
              </Pressable>
            </View>

            {/* Footer info */}
            <View style={{ marginTop: 40, paddingTop: 28, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.15)', gap: 8 }}>
              <Text style={{ ...text.caption, color: 'rgba(255,255,255,0.7)', textAlign: 'center', lineHeight: 20, fontSize: text.caption.fontSize * fontScale }}>
                HewAgri POS - Gestion coopérative agricole
              </Text>
              <Text style={{ ...text.caption, color: 'rgba(255,255,255,0.55)', textAlign: 'center', lineHeight: 20, fontSize: text.caption.fontSize * fontScale }}>
                Version 1.0.0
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

