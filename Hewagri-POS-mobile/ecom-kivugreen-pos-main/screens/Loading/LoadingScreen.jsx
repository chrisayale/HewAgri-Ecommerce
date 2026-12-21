import * as React from 'react';
import { View, Text, StatusBar, Pressable, Image, Platform } from 'react-native';
import * as Fonts from 'expo-font';
import { onDeconnextion, onRunExternalRQST, onRunInsertQRY, onRunRemoveQRY, onRunRetrieveQRY, isNetworkError } from '../../services/communications';
import { Loader } from '../../components/Loader/comp.loader';
import { appname, appnamecompangyname, isLocalDevMode } from '../../assets/configs/configs';
import { Colors, btn } from '../../assets/styles/Styles';
import { tbl_users } from '../../services/tables/tables';
import Snackbar from 'react-native-snackbar'
import { SafeIcon, MaterialIcons } from '../../components/Icon/Icon';
import { Dims } from '../../assets/dimensions/Dimemensions';
import Netinfo from '@react-native-community/netinfo';
import { routes } from '../../assets/helper/helper.routes';

// Global unhandled rejection guard for fontfaceobserver timeout errors on Web
if (typeof window !== 'undefined' && !window.__fontfaceobserverGuardInstalled) {
  window.__fontfaceobserverGuardInstalled = true;
  const originalOnUnhandledRejection = window.onunhandledrejection;
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const isFontTimeout = reason?.message?.includes?.('fontfaceobserver') ||
                          reason?.message?.includes?.('timeout') ||
                          reason?.message?.includes?.('Font.loadAsync');
    if (isFontTimeout) {
      // Prevent unhandled rejection error from bubbling to console
      event.preventDefault();
      console.warn('[Font Load] Font loading timeout caught and suppressed:', reason?.message);
      return;
    }
    if (originalOnUnhandledRejection) {
      originalOnUnhandledRejection(event);
    }
  });
}

export const LoadingSceen = ({ navigation }) => {

  const [isloading, setisloading] = React.useState(true); // Start with true to show loader immediately
  const [error, setError] = React.useState(null);

  const navigateToAuth = () => {
    console.log('[LoadingScreen] Navigating to app-auth (no user session)');
    navigation.replace("app-auth");
  };

  const navigateToTabs = (userData) => {
    console.log('[LoadingScreen] Navigating to tabs with user:', userData?.id);
    navigation.replace("tabs");
  };

  const handleApiError = (context, err) => {
    const msg = `${context}: ${err?.message || err || 'Unknown error'}`;
    console.error('[LoadingScreen] ERROR:', msg);
    setError(msg);
    setisloading(false);

    // Use structured error properties from communications.js
    const isNetError = isNetworkError(err) || err?.isNetworkError === true ||
                           context.includes('network') ||
                           context.includes('Network') ||
                           context.includes('fetch') ||
                           context.includes('External') ||
                           (err && err.message && (err.message.includes('Network') || err.message.includes('timeout')));

    const isBackendError = err?.isBackendError === true;
    const isAuthError = err?.isAuthError === true;
    const isDBError = context.includes('DB') || context.includes('Database') || context.includes('query');

    // Check if it's specifically a connection refused (backend not running)
    const isConnectionRefused = err?.code === 'ECONNREFUSED' ||
                                err?.message?.includes('ECONNREFUSED') ||
                                err?.message?.includes('Connection refused') ||
                                err?.code === 'ERR_NETWORK';

    let snackbarText = "Erreur de connexion. Vérifiez votre connexion internet.";
    let errorTitle = "Connexion requise";
    let errorMessage = "Activez le Wi-Fi ou les données mobiles pour continuer avec l'application POS";

    if (isDBError) {
      snackbarText = "Erreur de base de données locale. Réessayez ou réinstallez l'application.";
      errorTitle = "Erreur de base de données";
      errorMessage = "Impossible d'accéder aux données locales. Réessayez ou réinstallez l'application.";
    } else if (isBackendError) {
      snackbarText = "Le serveur backend est indisponible (erreur 5xx). Contactez l'administrateur.";
      errorTitle = "Erreur serveur";
      errorMessage = "Le serveur backend a rencontré une erreur interne. Veuillez réessayer plus tard.";
    } else if (isAuthError) {
      snackbarText = "Session expirée. Veuillez vous reconnecter.";
      errorTitle = "Session expirée";
      errorMessage = "Votre session a expiré ou n'est plus valide. Veuillez vous reconnecter.";
    } else if (isNetError) {
      if (isConnectionRefused) {
        snackbarText = "Serveur backend inaccessible. Démarrez le serveur backend (port 8082).";
        errorTitle = "Backend non démarré";
        errorMessage = "Le serveur backend (API) n'est pas accessible sur le port 8082. Veuillez démarrer le serveur backend pour continuer.";
      } else {
        snackbarText = "Erreur de connexion au serveur. Vérifiez votre connexion internet.";
        errorTitle = "Connexion requise";
        errorMessage = "Impossible de se connecter au serveur. Activez le Wi-Fi ou les données mobiles, et assurez-vous que le serveur backend est démarré.";
      }
    } else {
      snackbarText = "Une erreur est survenue. Réessayez.";
      errorTitle = "Erreur";
      errorMessage = "Une erreur inattendue est survenue. Veuillez réessayer.";
    }

    Snackbar.show({
      text: snackbarText,
      duration: Snackbar.LENGTH_LONG,
      backgroundColor: Colors.dangerColor
    });

    // Store error info for UI
    setError({ message: msg, title: errorTitle, description: errorMessage, isDBError, isNetworkError: isNetError, isBackendError, isAuthError, isConnectionRefused, code: err?.code });
  };

  /**
   * Accès direct super_admin (voir controller.cooperatives.ts posAccess()) -
   * ouvert depuis l'admin web avec ?pos_access_token=...&id_cooperative=...
   * dans l'URL. Bootstrap la même session locale qu'un login normal (Coop
   * Admin, typeaccount=2) sans écran de mot de passe/PIN, puis nettoie l'URL
   * pour que le jeton ne reste pas visible/partageable. Retourne true si
   * géré (succès ou échec clair), false si aucun lien de ce type n'est présent.
   */
  const consumePosAccessToken = async () => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    const posToken = params.get('pos_access_token');
    const idcoop = params.get('id_cooperative');
    if (!posToken || !idcoop) return false;

    console.log('[LoadingScreen] pos_access_token detected for cooperative', idcoop);
    window.history.replaceState({}, document.title, window.location.pathname);
    global.token = posToken;

    return new Promise((resolve) => {
      onRunExternalRQST({ method: 'GET', url: `/cooperatives/cooperative/${idcoop}` }, (err, done) => {
        if (!done || done.status !== 200) {
          console.error('[LoadingScreen] pos_access_token invalide/expiré', err || done);
          global.token = null;
          Snackbar.show({ text: "Lien d'accès POS invalide ou expiré.", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor });
          navigateToAuth();
          resolve(true);
          return;
        }
        const coopec = done.data;
        onRunRemoveQRY({ table: tbl_users, clause: '' }, () => {
          onRunInsertQRY({
            table: tbl_users,
            columns: `'id', 'realid', 'nom', 'postnom', 'prenom', 'token', 'phone', 'email', 'lastlogin', 'uuid', 'avatar', 'idcooperative', 'chaine', 'crearedon', 'sexe', 'roles', 'typeaccount'`,
            dot: "?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?",
            values: [
              '0', '0', `${coopec?.cooperative || 'Accès POS'}`, 'Super Admin', '',
              `${posToken}`, `${coopec?.phone || ''}`, `${coopec?.email || ''}`,
              `${new Date().toISOString()}`, `pos-access-${idcoop}`, `${coopec?.logo || ''}`,
              `${idcoop}`, `${JSON.stringify({ token: posToken, impersonation: true })}`,
              `${new Date().toISOString()}`, '', `${JSON.stringify([3])}`, '2',
            ]
          }, (err2, insert) => {
            if (!insert) {
              console.error('[LoadingScreen] pos_access_token: échec de l\'enregistrement de la session locale', err2);
              Snackbar.show({ text: "Erreur lors de l'ouverture du POS mobile.", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor });
              navigateToAuth();
              resolve(true);
              return;
            }
            global.idcooperative = parseInt(idcoop, 10);
            global.coopec = coopec;
            global.posImpersonation = true; // voir Profilescreen.jsx pour la bannière + la déconnexion
            navigation.replace('tabs');
            resolve(true);
          });
        });
      });
    });
  };

  const checkUserSession = async () => {
    if (await consumePosAccessToken()) return;
    console.log('[LoadingScreen] Checking network connectivity...');
    try {
      const netInfo = await Netinfo.fetch();
      console.log('[LoadingScreen] Network status:', {
        isConnected: netInfo.isConnected,
        isInternetReachable: netInfo.isInternetReachable,
        type: netInfo.type,
        details: netInfo.details
      });

      const isLocalDev = isLocalDevMode();

      // Distinguish between no network at all vs network but no internet
      // Sur le web, le test d'accès de NetInfo (requête sur « / ») peut être
      // interrompu ou rester inconnu (null) alors que la connexion marche :
      // le POS restait bloqué sur « Connexion requise ». On s'y fie au
      // navigateur ; ailleurs, seul un « false » explicite bloque.
      const surWeb = Platform.OS === 'web';
      const hasNetworkConnection = surWeb
        ? (typeof navigator === 'undefined' || navigator.onLine !== false)
        : netInfo.isConnected !== false;
      const hasInternetAccess = surWeb ? true : netInfo.isInternetReachable !== false;

      if (!hasNetworkConnection) {
        console.log('[LoadingScreen] No network connection at all');
        if (isLocalDev) {
          console.log('[LoadingScreen] Local dev mode: allowing offline access despite no network');
          Snackbar.show({
            text: "Mode hors-ligne : aucune connexion réseau détectée. Utilisation des données locales.",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.warningColor
          });
        } else {
          setisloading(false);
          setError({ title: "Connexion requise", description: "Activez le Wi-Fi ou les données mobiles pour continuer avec l'application POS", isNetworkError: true });
          Snackbar.show({
            text: "Pas de connexion internet. Activez le wifi ou les données mobiles.",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.dangerColor
          });
          return;
        }
      } else if (hasNetworkConnection && !hasInternetAccess) {
        console.log('[LoadingScreen] Network connected but no internet access (captive portal or LAN only)');
        if (isLocalDev) {
          console.log('[LoadingScreen] Local dev mode: LAN-only network detected, attempting backend connectivity...');
          Snackbar.show({
            text: "Réseau local détecté (pas d'internet). Tentative de connexion au backend local...",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.warningColor
          });
        } else {
          setisloading(false);
          setError({ title: "Pas d'accès internet", description: "Le réseau est connecté mais internet ne répond pas. Vérifiez votre connexion puis réessayez.", isNetworkError: true });
          Snackbar.show({
            text: "Connexion réseau mais pas d'accès internet. Vérifiez votre configuration réseau.",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.dangerColor
          });
          return;
        }
      } else {
        console.log('[LoadingScreen] Full internet connectivity available');
      }

      console.log('[LoadingScreen] Fetching user from local DB...');

      // Add a timeout to prevent hanging
      const dbTimeout = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('DB query timeout')), 10000)
      );

      try {
        await Promise.race([
          new Promise((resolve, reject) => {
            onRunRetrieveQRY({ table: tbl_users, limit: 1 }, (er, done) => {
              if (er) {
                reject(er);
              } else {
                resolve(done);
              }
            });
          }),
          dbTimeout
        ]).then((done) => {
          console.log('[LoadingScreen] DB result:', done);

          if (Array.isArray(done) && done.length > 0) {
            const user = done[0];
            const { token, idcooperative, typeaccount, id, nom, postnom } = user;
            global.user = user;
            global.token = token;
            global.idcooperative = idcooperative;
            console.log('[LoadingScreen] User found:', { id, nom, postnom, typeaccount, idcooperative });

            // Strictly allow ONLY typeaccount=2 (Coop Admin) and typeaccount=1 (Livreur)
            // Reject role 5 (client), role 1 (super_admin) without cooperative, etc.
            const validTypeAccount = parseInt(typeaccount);
            if (validTypeAccount !== 1 && validTypeAccount !== 2) {
              console.log('[LoadingScreen] Invalid typeaccount:', typeaccount, '- redirecting to auth');
              const errorMsg = "Accès refusé : seuls les comptes Coopérative et Livreur peuvent se connecter au POS.";
              setError({
                message: errorMsg,
                title: "Accès refusé",
                description: errorMsg,
                isDBError: false,
                isNetworkError: false
              });
              setisloading(false);
              Snackbar.show({
                text: errorMsg,
                duration: Snackbar.LENGTH_LONG,
                backgroundColor: Colors.dangerColor
              });
              return;
            }

            switch (validTypeAccount) {
              case 2: // Cooperative user - validate with backend
                console.log('[LoadingScreen] Type 2 user, validating cooperative with backend...');
                // Check if token exists and looks valid (not a test token)
                if (!token || token.startsWith('test-token-')) {
                  console.log('[LoadingScreen] No valid token found, redirecting to auth');
                  navigateToAuth();
                  return;
                }

                // In local dev mode, if backend is not available, allow offline access with cached data
                const isLocalDev = isLocalDevMode();
                if (isLocalDev) {
                  console.log('[LoadingScreen] Local dev mode detected - attempting backend validation with offline fallback');
                }

                onRunExternalRQST({
                  method: "GET",
                  url: `/cooperatives/cooperative/${idcooperative}`
                }, (err, res) => {
                  if (err) {
                    // Check if backend is specifically unreachable (ECONNREFUSED) vs other network errors
                    const isBackendUnreachable = err?.isNetworkError && (
                      err?.code === 'ECONNREFUSED' ||
                      err?.code === 'ERR_NETWORK' ||
                      err?.message?.includes('ECONNREFUSED') ||
                      err?.message?.includes('Connection refused') ||
                      err?.message === 'Network Error'
                    );

                    // In local dev mode, if backend is unreachable but we have valid local session, allow offline access
                    if (isLocalDev && isBackendUnreachable) {
                      console.log('[LoadingScreen] Backend unavailable in local dev mode (ECONNREFUSED), allowing offline access with cached cooperative data');
                      // Try to use cached cooperative data if available
                      if (global.coopec) {
                        console.log('[LoadingScreen] Using cached cooperative data for offline access');
                        navigateToTabs(user);
                        return;
                      }
                      // If no cached data, show a warning but allow access
                      console.warn('[LoadingScreen] No cached cooperative data, but allowing offline access in local dev mode');
                      Snackbar.show({
                        text: "Mode hors-ligne : backend non disponible. Données locales utilisées.",
                        duration: Snackbar.LENGTH_LONG,
                        backgroundColor: Colors.warningColor
                      });
                      navigateToTabs(user);
                      return;
                    }
                    // For other network errors in local dev mode, still allow offline but warn
                    if (isLocalDev && err?.isNetworkError && !isBackendUnreachable) {
                      console.log('[LoadingScreen] Network error in local dev mode, allowing offline access');
                      if (global.coopec) {
                        console.log('[LoadingScreen] Using cached cooperative data for offline access');
                        navigateToTabs(user);
                        return;
                      }
                      console.warn('[LoadingScreen] No cached cooperative data, but allowing offline access in local dev mode');
                      Snackbar.show({
                        text: "Mode hors-ligne : erreur réseau. Données locales utilisées.",
                        duration: Snackbar.LENGTH_LONG,
                        backgroundColor: Colors.warningColor
                      });
                      navigateToTabs(user);
                      return;
                    }
                    handleApiError('Cooperative validation failed', err);
                    return;
                  }
                  if (res && res.status === 200) {
                    global.coopec = res.data;
                    console.log('[LoadingScreen] Cooperative validated, navigating to tabs');
                    navigateToTabs(user);
                  } else if (res && res.status === 401) {
                    // Token expired or invalid - redirect to login
                    console.log('[LoadingScreen] Token invalid/expired, redirecting to auth');
                    navigateToAuth();
                  } else {
                    console.log('[LoadingScreen] Cooperative validation failed, status:', res?.status);
                    navigateToAuth();
                  }
                });
                break;
              case 1: // Livreur
                console.log('[LoadingScreen] Type 1 user (Livreur), navigating to tabs');
                navigateToTabs(user);
                break;
              default:
                console.log('[LoadingScreen] Unknown typeaccount, navigating to auth');
                navigateToAuth();
            }
          } else {
            console.log('[LoadingScreen] No user in DB, navigating to auth');
            navigateToAuth();
          }
        });
      } catch (dbErr) {
        handleApiError('DB query failed or timed out', dbErr);
      }
    } catch (err) {
      handleApiError('checkUserSession failed', err);
    }
  };

  const initializeApp = async () => {
    console.log('[LoadingScreen] Starting app initialization...');
    try {
      // Load fonts with timeout and graceful error handling
      console.log('[LoadingScreen] Loading fonts...');
      try {
        await Promise.race([
          Fonts.loadAsync({
            "mons-e": require("../../assets/fonts/Poppins-ExtraLight.ttf"),
            "mons-a": require("../../assets/fonts/Poppins-Regular.ttf"),
            "mons": require("../../assets/fonts/Poppins-SemiBold.ttf"),
            "mons-b": require("../../assets/fonts/Poppins-Medium.ttf"),
            // Utilisées par DesignTokens (Typography.fontFamily.medium/light) :
            // sans elles, le texte retombait sur une police à empattements.
            "mons-m": require("../../assets/fonts/Poppins-Medium.ttf"),
            "mons-l": require("../../assets/fonts/Poppins-Light.ttf")
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Font loading timeout')), 15000))
        ]);
        console.log('[LoadingScreen] Fonts loaded');
      } catch (fontErr) {
        // On Web, font loading timeout is non-fatal - system fonts will be used as fallback
        if (Platform.OS === 'web') {
          console.warn('[LoadingScreen] Font loading failed/timeout on Web, continuing with fallback fonts:', fontErr?.message);
        } else {
          // On native, re-throw as it's more critical
          throw fontErr;
        }
      }

      // On web, ensure IndexedDB is ready
      if (Platform.OS === 'web') {
        console.log('[LoadingScreen] Waiting for IndexedDB...');
        // The dbconnect.web initialize() is called in constructor, wait a bit
        await Promise.race([
          new Promise(r => setTimeout(r, 100)),
          new Promise((_, reject) => setTimeout(() => reject(new Error('IndexedDB init timeout')), 5000))
        ]);
        console.log('[LoadingScreen] IndexedDB ready');
      }

      // Hide splash screen if available
      if (Platform.OS !== 'web') {
        try {
          const SplashScreen = require('expo-splash-screen').default;
          await Promise.race([
            SplashScreen.hideAsync(),
            new Promise((_, reject) => setTimeout(() => reject(new Error('SplashScreen timeout')), 5000))
          ]);
          console.log('[LoadingScreen] Splash screen hidden');
        } catch (e) {
          console.warn('[LoadingScreen] SplashScreen.hideAsync not available or timed out:', e.message);
        }
      }

      // Check user session
      await checkUserSession();
    } catch (err) {
      handleApiError('initializeApp failed', err);
    }
  };

  React.useEffect(() => {
    initializeApp();

    // Also listen for network changes
    const unsubscribe = Netinfo.addEventListener((state) => {
      console.log('[LoadingScreen] Netinfo listener triggered:', state.isConnected, state.isInternetReachable);
      if (state.isConnected && state.isInternetReachable && !isloading && error) {
        console.log('[LoadingScreen] Network restored, retrying...');
        setError(null);
        initializeApp();
      }
    });

    return () => unsubscribe();
  }, []);

  // Render
  if (isloading) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.whiteColor }}>
        <StatusBar barStyle={"dark-content"} backgroundColor={Colors.primaryColor} />
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <View style={{ alignItems: "center" }}>
            <Loader size={72} color={Colors.primaryColor} />
            <Text style={{ marginTop: 16, fontSize: 14, color: Colors.greyColor }}>Chargement...</Text>
          </View>
        </View>
        <View style={{ position: "absolute", bottom: "2%", width: "100%", alignItems: "center" }}>
          <Text style={{ textAlign: "center", fontSize: 10, color: Colors.greyColor }}>
            &copy; {appname} | {appnamecompangyname} {new Date().getFullYear()}
          </Text>
        </View>
      </View>
    );
  }

  // Error state - show retry
  return (
    <View style={{ flex: 1, backgroundColor: Colors.whiteColor }}>
      <StatusBar barStyle={"dark-content"} backgroundColor={Colors.primaryColor} />
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 20 }}>
        {error?.isDBError ? (
          <SafeIcon IconComponent={MaterialIcons} name="storage" size={200} color={Colors.dangerColor} />
        ) : error?.isBackendError ? (
          <SafeIcon IconComponent={MaterialIcons} name="dns" size={200} color={Colors.warningColor} />
        ) : error?.isConnectionRefused || error?.code === 'ECONNREFUSED' || error?.message?.includes('ECONNREFUSED') ? (
          <SafeIcon IconComponent={MaterialIcons} name="settings-ethernet" size={200} color={Colors.warningColor} />
        ) : error?.isAuthError ? (
          <SafeIcon IconComponent={MaterialIcons} name="lock-outline" size={200} color={Colors.dangerColor} />
        ) : error?.isNetworkError ? (
          <SafeIcon IconComponent={MaterialIcons} name="wifi-off" size={200} color={Colors.dangerColor} />
        ) : (
          <SafeIcon IconComponent={MaterialIcons} name="error-outline" size={200} color={Colors.dangerColor} />
        )}
        <View style={{ width: "90%", alignItems: "center", marginTop: 16 }}>
          <Text style={{ fontSize: 16, fontWeight: "bold", textAlign: "center", color: Colors.textColor }}>
            {error?.title || "Connexion requise"}
          </Text>
          <Text style={{ fontSize: 13, textAlign: "center", color: Colors.greyColor, marginTop: 8 }}>
            {error?.description || "Activez le Wi-Fi ou les données mobiles pour continuer avec l'application POS"}
          </Text>
          {error?.message && (
            <Text style={{ fontSize: 11, textAlign: "center", color: Colors.dangerColor, marginTop: 8 }}>
              {error.message}
            </Text>
          )}

          {/* Show backend start instruction when backend is not running */}
          {(error?.isConnectionRefused || error?.code === 'ECONNREFUSED' || error?.message?.includes('ECONNREFUSED') || error?.isBackendError || error?.isNetworkError) && (
            <View style={{ marginTop: 16, padding: 12, backgroundColor: Colors.warningColor + '20', borderRadius: 8, borderWidth: 1, borderColor: Colors.warningColor, width: "100%" }}>
              <Text style={{ fontSize: 12, textAlign: "center", color: Colors.warningColor, fontWeight: "bold", marginBottom: 4 }}>
                💡 Pour les développeurs :
              </Text>
              <Text style={{ fontSize: 11, textAlign: "center", color: Colors.textColor }}>
                Démarrez le serveur backend :<br/>
                <Text style={{ fontFamily: "monospace", fontSize: 10 }}>cd Hewagri-ecommerce-Backend/ecom-kivugreen-backend-ts-main && npm run dev</Text>
              </Text>
            </View>
          )}
        </View>
        <Pressable
          onPress={() => { setisloading(true); setError(null); initializeApp(); }}
          style={({ pressed }) => [
            [btn, { width: 200, marginTop: 20 }],
            pressed && { opacity: 0.85 }
          ]}
          android_ripple={{ color: Colors.whiteColor }}
        >
          <Text style={{ color: "white", fontWeight: "400", textAlign: 'center' }}>Réessayer</Text>
        </Pressable>
      </View>
      <View style={{ position: "absolute", bottom: "2%", width: "100%", alignItems: "center" }}>
        <Text style={{ textAlign: "center", fontSize: 10, color: Colors.greyColor }}>
          &copy; {appname} | {appnamecompangyname} {new Date().getFullYear()}
        </Text>
      </View>
    </View>
  );
}