import * as React from 'react';
import { StatusBar, View, Text, Animated, Pressable, Modal, TextInput, Keyboard, ScrollView, RefreshControl, Platform, Dimensions, ActivityIndicator, Image } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Dims } from '../../assets/dimensions/Dimemensions';
import { SafeIcon, AntDesign, Entypo, Ionicons, Feather, MaterialIcons, MaterialCommunityIcons, FontAwesome6 } from '../../components/Icon/Icon';
import DialogBox from 'react-native-dialogbox';
import { routes } from '../../assets/helper/helper.routes';
import Snackbar from 'react-native-snackbar';
import { onRunExternalRQST, isNetworkError } from '../../services/communications';
import { btnHeader, Colors } from '../../assets/styles/Styles';
import { Layout, Responsive } from '../../assets/tokens/DesignTokens';
import { isLocalDevMode, endpoint } from '../../assets/configs/configs';
import { useWindowDimensions } from 'react-native';
// global is a built-in JavaScript global object (like window on web)

// Même convention que l'e-commerce (resolveImageUrl.ts) : chemin déjà
// absolu renvoyé tel quel, sinon préfixé par la racine backend.
const resolveLogoUrl = (chemin) => {
  if (!chemin) return null
  const c = String(chemin).trim()
  if (/^https?:\/\//i.test(c) || c.startsWith('data:')) return c
  return `${endpoint}/${c}`
}

// Fond légèrement teinté : les cartes blanches s'en détachent nettement.
const DASH_BG = '#F3F6F4';

// Nombre lisible ("12 500") ; "0" plutôt qu'un vide si la donnée manque.
const formatNombre = (valeur) => {
  const n = Number(valeur);
  return Number.isFinite(n) ? n.toLocaleString('fr-FR') : '0';
};

const cardShadow = Platform.OS === 'web'
  ? { boxShadow: '0 1px 3px rgba(16, 40, 28, 0.08)' }
  : { elevation: 2, shadowColor: '#10281C', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } };

const dashStyles = {
  sectionTitle: { fontFamily: 'mons-b', fontSize: 15, color: '#1B2A22', marginBottom: 10 },
  sectionSubtitle: { fontFamily: 'mons-e', fontSize: 12, color: '#5F6B66', marginBottom: 8, marginLeft: 16 },
  sectionDot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  kpiCard: {
    backgroundColor: '#FFFFFF', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 14,
    borderWidth: 1, borderColor: '#E3EAE6', borderTopWidth: 3, minHeight: 84, justifyContent: 'center', ...cardShadow,
  },
  kpiValue: { fontFamily: 'mons-b', fontSize: 18, lineHeight: 24 },
  kpiLabel: { fontFamily: 'mons-e', fontSize: 12, lineHeight: 16, color: '#5F6B66', marginTop: 4 },
  tile: {
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E3EAE6', minHeight: 136,
    alignItems: 'center', justifyContent: 'center', ...cardShadow,
  },
  tileIcon: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  tileLabel: { fontFamily: 'mons-b', color: '#1B2A22', textAlign: 'center' },
  tileHint: { fontFamily: 'mons-e', fontSize: 11, lineHeight: 15, color: '#5F6B66', textAlign: 'center', marginTop: 3 },
};

export const HomeScreen = ({ navigation }) => {

  const { width, height } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const isMobile = width < Layout.breakpoints.md; // < 768px
  const isTablet = width >= Layout.breakpoints.md && width < Layout.breakpoints.lg; // 768-1024px
  const isDesktop = isWeb && width >= Layout.breakpoints.lg; // >= 1024px on web

  // Get typeaccount to determine if we're Coop Admin (2) or Livreur (1)
  // Guard: global.user may not be set yet during initial render (race condition after LoadingScreen)
  const userTypeAccount = global.user?.typeaccount;
  const isLivreur = String(userTypeAccount) === '1';

  // If user is not ready yet, render a loading placeholder
  // This prevents crash and wrong UI during the brief moment between navigation and global.user being set
  if (!global.user || !userTypeAccount) {
    console.warn('[HomeScreen] User not ready yet, rendering loading placeholder');
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.whiteColor }}>
        <ActivityIndicator size="large" color={Colors.primaryColor} />
        <Text style={{ marginTop: 10, color: Colors.greyColor }}>Chargement de la session...</Text>
      </View>
    );
  }

  // Responsive values
  const headerHeight = isDesktop ? 140 : isTablet ? 130 : 120;
  const cardBorderRadius = isDesktop ? 16 : isTablet ? 14 : 12;
  const cardPadding = isDesktop ? 16 : isTablet ? 14 : 12;
  const iconSize = isDesktop ? 30 : 26; // tient dans la pastille de 56px des tuiles
  const titleFontSize = isDesktop ? 14 : isTablet ? 13 : 12;
  const headerButtonSize = isDesktop ? 64 : isTablet ? 60 : 56;
  const headerIconSize = isDesktop ? 32 : isTablet ? 30 : 28;
  const sectionBorderWidth = 0.6;

  // Calculate scroll view bottom padding to avoid content being hidden by tab bar / FAB
  // Web: tab bar ~70px + FAB overlap ~25px = ~95px minimum
  // Mobile: CurvedBottomBar height (Dims.tabBottomHeight) + FAB radius
  // Coop Admin (typeaccount=2): full tab bar visible
  // Livreur (typeaccount=1): tab bar hidden on mobile, but FAB still present on web
  const getScrollBottomPadding = () => {
    if (isWeb) {
      // On web, custom WebTabBar is 70px + FAB extends 25px above = ~95px
      // Add extra safety margin
      return isLivreur ? 100 : 120;
    }
    // On mobile with CurvedBottomBar
    if (isLivreur) {
      // Livreur: tab bar hidden (display: none), but FAB may still be rendered in some cases
      // Add padding for FAB
      return Dims.tabBottomHeight || 80;
    }
    // Coop Admin: full tab bar visible
    return (Dims.tabBottomHeight || 60) + 20; // tab bar + safety margin
  };

  const scrollBottomPadding = getScrollBottomPadding();

  const ref = React.useRef(null);
  const [inf, setinf] = React.useState({});
  const [isloading, setisloading] = React.useState(false)
  // Tableau de bord POS : membres, cartes (actives/expirées/à commander),
  // adhésions, commissions, taux CDF/USD - voir
  // GET /cooperatives/cooperative/:id/synthese-financiere (backend).
  const [dashboard, setDashboard] = React.useState(null);
  const tooltipRef = React.useRef(null);
  // Track if initial data has been loaded to prevent repeated API calls on focus
  const hasLoadedInitialData = React.useRef(false);

  // Fetch member count from the correct API endpoint
  const fetchMemberCount = async (idcooperative) => {
    if (!idcooperative) return 0;
    return new Promise((resolve) => {
      onRunExternalRQST({
        method: "GET",
        url: `/members/list/bycooperative/${idcooperative}`
      }, (err, done) => {
        if (done) {
          const { status, data } = done;
          if (status === 200) {
            const { count, rows } = data || {};
            console.log('[HomeScreen] Member count fetched:', { count, rowsLength: rows?.length });
            resolve(count || rows?.length || 0);
          } else {
            console.warn('[HomeScreen] Failed to fetch member count:', data?.message);
            resolve(0);
          }
        } else {
          console.error('[HomeScreen] Member count fetch error:', err);
          resolve(0);
        }
      })
    });
  };

  const refreshData = async () => {
    // Use global.user.idcooperative (from local DB after login) as primary source
    // Fallback to global.coopec.id or global.coopec.idcooperative
    const userCoopId = global.user?.idcooperative;
    const coopecId = global.coopec?.id || global.coopec?.idcooperative;
    const idcooperative = userCoopId ?? coopecId;

    if (!idcooperative) {
      console.warn('[HomeScreen] No cooperative ID available in global.user or global.coopec');
      // Set fallback values from global.user if available
      const fallbackUser = global.user || {};
      setinf({
        nom: fallbackUser.nom || '',
        postnom: fallbackUser.postnom || '',
        prenom: fallbackUser.prenom || '',
        cooperative: fallbackUser.cooperative || fallbackUser.sigle || '---',
        phone: fallbackUser.phone || '',
        email: fallbackUser.email || '',
        nombre_membres: 0
      });
      setisloading(false);
      return;
    }

    setisloading(true);
    try {
      // Fetch cooperative info and member count in parallel
      const [coopDone, memberCount] = await Promise.all([
        new Promise((resolve) => {
          onRunExternalRQST({
            method: "GET",
            url: `/cooperatives/cooperative/${idcooperative}`
          }, (err, done) => resolve({ err, done }));
        }),
        fetchMemberCount(idcooperative)
      ]);

      // Tableau de bord (membres/cartes/adhésions/commissions/taux) - réservé
      // requireManagementRole côté backend, donc pas pour un livreur (rôle 4).
      if (!isLivreur) {
        onRunExternalRQST({
          method: "GET",
          url: `/cooperatives/cooperative/${idcooperative}/synthese-financiere`
        }, (err, done) => {
          if (done && done.status === 200) setDashboard(done.data);
        });
      }

      const { err, done } = coopDone;
      console.log('[HomeScreen] Cooperative fetch response:', { err, done });

      const fallbackUser = global.user || {};
      const isLocalDev = isLocalDevMode();
      const isNetError = isNetworkError(err) || err?.isNetworkError === true;

      if (done) {
        const { status, message, data } = done;
        if (status === 200) {
          global.coopec = data;
          // API response may have different field names - use fallbacks
          const {
            num_enregistrement,
            phone = data.telephone,
            sigle,
            cooperative = data.nom || data.cooperative_nom || data.raison_sociale,
            adresse,
            email = data.mail,
            logo,
            __tbl_ecom_user = {},
            id: coopId,
            idcooperative: coopIdCoop
          } = data || {};

          // Admin name: prefer API's __tbl_ecom_user, fallback to global.user (local DB)
          const apiUser = __tbl_ecom_user || {};
          const adminNom = apiUser.nom || fallbackUser.nom || '';
          const adminPostnom = apiUser.postnom || fallbackUser.postnom || '';
          const adminPrenom = apiUser.prenom || fallbackUser.prenom || '';

          setinf({
            nom: adminNom,
            postnom: adminPostnom,
            prenom: adminPrenom,
            num_enregistrement,
            phone,
            sigle,
            cooperative,
            adresse,
            email,
            logo,
            nombre_membres: memberCount
          });
        } else {
          console.warn('[HomeScreen] Cooperative API error:', message);
          // On API error, show fallback from global.user
          setinf({
            nom: fallbackUser.nom || '',
            postnom: fallbackUser.postnom || '',
            prenom: fallbackUser.prenom || '',
            cooperative: fallbackUser.cooperative || fallbackUser.sigle || '---',
            phone: fallbackUser.phone || '',
            email: fallbackUser.email || '',
            nombre_membres: 0
          });
          // Only show snackbar for non-network errors (e.g., 4xx errors)
          if (!isLocalDev || !isNetworkError) {
            Snackbar.show({
              text: message || "Erreur lors du chargement de la coopérative",
              duration: Snackbar.LENGTH_LONG,
              backgroundColor: Colors.dangerColor
            });
          } else if (isLocalDev && isNetworkError) {
            console.log('[HomeScreen] Local dev mode with network error, silently using cached data');
          }
        }
      } else {
        console.error('[HomeScreen] Cooperative fetch failed:', err);
        // On network error, show fallback from global.user
        setinf({
          nom: fallbackUser.nom || '',
          postnom: fallbackUser.postnom || '',
          prenom: fallbackUser.prenom || '',
          cooperative: fallbackUser.cooperative || fallbackUser.sigle || '---',
          phone: fallbackUser.phone || '',
          email: fallbackUser.email || '',
          nombre_membres: 0
        });
        // Only show snackbar if not in local dev mode with network error
        if (!isLocalDev || !isNetworkError) {
          Snackbar.show({
            text: "Impossible de charger les données de la coopérative. Vérifiez votre connexion.",
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.dangerColor
          });
        } else if (isLocalDev && isNetError) {
          console.log('[HomeScreen] Local dev mode with network error (ECONNREFUSED), silently using cached data');
        }
      }
    } catch (error) {
      console.error('[HomeScreen] Error in refresh:', error);
      // On exception, show fallback from global.user
      const fallbackUser = global.user || {};
      const isLocalDev = isLocalDevMode();
      const isNetError = isNetworkError(error) || error?.isNetworkError === true;

      setinf({
        nom: fallbackUser.nom || '',
        postnom: fallbackUser.postnom || '',
        prenom: fallbackUser.prenom || '',
        cooperative: fallbackUser.cooperative || fallbackUser.sigle || '---',
        phone: fallbackUser.phone || '',
        email: fallbackUser.email || '',
        nombre_membres: 0
      });
      if (!isLocalDev || !isNetError) {
        Snackbar.show({
          text: "Erreur lors du rafraîchissement",
          duration: Snackbar.LENGTH_LONG,
          backgroundColor: Colors.dangerColor
        });
      } else if (isLocalDev && isNetError) {
        console.log('[HomeScreen] Local dev mode with network error in catch, silently using cached data');
      }
    } finally {
      setisloading(false);
    }
  }

  // Refresh data when screen comes into focus (e.g., after login/logout or tab switch)
  // Only fetch on initial load, not on every focus - use pull-to-refresh for manual refresh
  useFocusEffect(
    React.useCallback(() => {
      if (!hasLoadedInitialData.current) {
        hasLoadedInitialData.current = true;
        refreshData();
      }
    }, [])
  );

  const renderIcon = (item, color = Colors.primaryColor) => {
    const IconComponent = {
      MaterialCommunityIcons,
      Entypo,
      Feather,
      AntDesign,
      Ionicons,
      MaterialIcons,
      FontAwesome6,
    }[item.iconLib] || MaterialCommunityIcons;
    return <SafeIcon IconComponent={IconComponent} name={item.icon} size={iconSize} color={color} />;
  };

  // Tuiles regroupées par domaine (couleur + sous-titre) pour éviter la
  // confusion sur le terrain entre les différents écrans de stock.
  const menuSections = [
    {
      id: 'stock', title: 'Stock', subtitle: 'Entrées, disponibilités et mouvements des produits', color: '#048343',
      items: [
        { id: 'bonentree', label: 'Approvisionnement', hint: 'Enregistrer une entrée', icon: 'store-plus', iconLib: 'MaterialCommunityIcons', route: routes['bonentree'] },
        { id: 'storage', label: 'Stock disponible', hint: 'Produits en magasin', icon: 'store', iconLib: 'MaterialCommunityIcons', route: routes['storage'] },
        { id: 'storagefinished', label: 'Stock écoulé', hint: 'Produits épuisés', icon: 'store-remove', iconLib: 'MaterialCommunityIcons', route: routes['storagefinished'] },
        { id: 'storagestate', label: 'État de stock', hint: 'Synthèse par produit', icon: 'clipboard-list-outline', iconLib: 'MaterialCommunityIcons', route: routes['storagestate'] },
        { id: 'historiques', label: 'Historiques', hint: 'Mouvements de stock', icon: 'history', iconLib: 'MaterialCommunityIcons', route: routes['historiques'] },
      ],
    },
    {
      id: 'commandes', title: 'Commandes', subtitle: 'Suivi des ventes et des livraisons', color: '#1565C0',
      items: [
        { id: 'commandes', label: 'Toutes les commandes', hint: 'Liste complète', icon: 'cart-arrow-down', iconLib: 'MaterialCommunityIcons', route: routes['commandes'] },
        { id: 'preparationscommande', label: 'Commandes à traiter', hint: 'À préparer / livrer', icon: 'truck-fast', iconLib: 'MaterialCommunityIcons', route: routes['preparationscommande'] },
        { id: 'commandesdone', label: 'Commandes effectuées', hint: 'Livrées et clôturées', icon: 'cart-check', iconLib: 'MaterialCommunityIcons', route: routes['commandesdone'] },
      ],
    },
    {
      id: 'finances', title: 'Crédits & finances', subtitle: 'Crédits, caisse et rétributions', color: '#E65100',
      items: [
        { id: 'credit', label: 'Demande de crédit', hint: 'Nouvelle demande', icon: 'hand-coin', iconLib: 'MaterialCommunityIcons', route: routes['credit'] },
        { id: 'listecredits', label: 'Demandes de crédit', hint: 'Suivi des dossiers', icon: 'credit-card-clock-outline', iconLib: 'MaterialCommunityIcons', route: routes['listecredits'] },
        { id: 'caisseretribution', label: 'Caisse / rétribution', hint: 'Paiements aux membres', icon: 'cash-register', iconLib: 'MaterialCommunityIcons', route: routes['caisseretribution'] },
        { id: 'financecooperative', label: 'Finance coopérative', hint: 'Synthèse financière', icon: 'cash-multiple', iconLib: 'MaterialCommunityIcons', route: routes['financecooperative'] },
      ],
    },
    {
      id: 'membres', title: 'Membres & coopérative', subtitle: 'Adhérents et informations de la coopérative', color: '#6A1B9A',
      items: [
        { id: 'addmember', label: 'Ajouter un membre', hint: 'Nouvelle adhésion', icon: 'account-plus', iconLib: 'MaterialCommunityIcons', route: routes['addmember'] },
        { id: 'members', label: 'Liste des membres', hint: 'Consulter / rechercher', icon: 'account-group', iconLib: 'MaterialCommunityIcons', route: routes['members'] },
        { id: 'aboutcoop', label: 'À propos', hint: 'Profil de la coopérative', icon: 'information-outline', iconLib: 'MaterialCommunityIcons', route: routes['aboutcoop'] },
      ],
    },
  ];

  // Responsive grid columns
  const columns = isDesktop ? 4 : isTablet ? 3 : 2;
  const kpiColumns = isDesktop ? 4 : isTablet ? 4 : 2;
  const cardWidth = `${100 / columns}%`;
  const cardHorizontalPadding = isDesktop ? 12 : isTablet ? 10 : 8;
  const cardMarginBottom = isDesktop ? 20 : isTablet ? 18 : 15;

  return (
    <>
      <StatusBar barStyle="light-content" backgroundColor={Colors.primaryColor} />
      <View style={{ paddingBottom: 0, backgroundColor: Colors.primaryColor, width: "100%" }}>
        <View style={{ minHeight: headerHeight, paddingBottom: isDesktop ? 24 : 20 }}>
          <View style={{ flexDirection: "row", alignItems: "center", width: "100%", maxWidth: 1200, alignSelf: "center" }}>
            <View style={{ flex: 1, minWidth: 0, padding: isDesktop ? 16 : 12 }}>
              <Pressable
                onPress={() => navigation.navigate(routes['aboutcoop'])}
                style={({ pressed }) => [
                  { flexDirection: "row", alignContent: "center", alignItems: "center", flexWrap: 'wrap' },
                  pressed && { opacity: 0.7 }
                ]}
              >
                <View style={{ flexDirection: "row", alignContent: "center", alignItems: "center", flexWrap: 'wrap' }}>
                  {inf?.logo && (
                    <Image
                      source={{ uri: resolveLogoUrl(inf.logo) }}
                      style={{ width: 32, height: 32, borderRadius: 16, marginRight: 8, backgroundColor: Colors.whiteColor }}
                    />
                  )}
                  <Text style={{ fontSize: isDesktop ? 20 : 18, color: Colors.whiteColor, fontFamily: "mons", textTransform: "capitalize", flex: 1, flexShrink: 1, minWidth: 0 }}>
                    {inf && inf['cooperative'] ? String(inf['cooperative']) : '---'}
                  </Text>
                </View>
              </Pressable>
              <View style={{ flexDirection: "row", alignItems: "center", flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <SafeIcon IconComponent={Ionicons} name="call" color={Colors.whiteColor} style={{ paddingRight: 7 }} />
                  <Text style={{ color: Colors.whiteColor, fontFamily: "mons-e", fontSize: isDesktop ? 12 : 11 }}>
                    {inf && inf['phone'] ? String(inf['phone']) : ''}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <SafeIcon IconComponent={MaterialIcons} name="email" color={Colors.whiteColor} style={{ paddingRight: 7 }} />
                  <Text style={{ color: Colors.whiteColor, fontFamily: "mons-e", fontSize: isDesktop ? 12 : 11 }}>
                    {inf && inf['email'] ? String(inf['email']) : ''}
                  </Text>
                </View>
              </View>
            </View>
            <View style={{ flexShrink: 0, padding: isDesktop ? 12 : 8, flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: isDesktop ? 12 : 8 }}>
              <Pressable
                style={({ pressed }) => [
                  [btnHeader, { minWidth: headerButtonSize, height: headerButtonSize, justifyContent: "center", alignItems: "center", borderRadius: isDesktop ? 12 : 10 }],
                  pressed && { opacity: 0.7 }
                ]}
                onPress={() => navigation.navigate(routes['storagestate'])}
              >
                <SafeIcon IconComponent={MaterialCommunityIcons} name="store-check" size={headerIconSize} color={Colors.whiteColor} />
              </Pressable>
              <Pressable
                style={({ pressed }) => [
                  [btnHeader, { minWidth: headerButtonSize, height: headerButtonSize, justifyContent: "center", alignItems: "center", borderRadius: isDesktop ? 12 : 10 }],
                  pressed && { opacity: 0.7 }
                ]}
                onPress={refreshData}
              >
                <SafeIcon IconComponent={Ionicons} name="refresh-circle" size={headerIconSize} color={Colors.whiteColor} />
              </Pressable>
            </View>
          </View>
          <View>
            <View style={{ width: "95%", maxWidth: 1160, alignSelf: "center", borderTopColor: Colors.pillColor, borderTopWidth: sectionBorderWidth, flexDirection: "row", flexWrap: 'wrap' }}>
              <Pressable
                onPress={() => navigation.navigate(routes['members'])}
                style={({ pressed }) => [
                  { width: "50%", paddingHorizontal: isDesktop ? 12 : 5, marginTop: 6, minWidth: 140 },
                  pressed && { opacity: 0.7 }
                ]}
              >
                <View style={{ flexDirection: "column", alignContent: "center", alignItems: "center", alignSelf: "center" }}>
                  <View style={{ marginTop: 10, alignContent: "center" }}>
                    <Text style={{ fontFamily: "mons-e", color: Colors.pillColor, textAlign: "center", fontSize: isDesktop ? 13 : 12 }}>Nombre membres</Text>
                    <Text style={{ fontFamily: "mons", color: Colors.pillColor, textAlign: "center", fontSize: isDesktop ? 16 : 15 }}>
                      {inf && inf['nombre_membres'] !== undefined
                        ? `${inf['nombre_membres']} Membre${inf['nombre_membres'] > 1 ? 's' : ''}`
                        : '0 Membre'}
                    </Text>
                  </View>
                  <SafeIcon IconComponent={MaterialIcons} name="arrow-drop-down" size={isDesktop ? 28 : 24} color={Colors.whiteColor} />
                </View>
              </Pressable>
              <Pressable
                onPress={() => navigation.navigate(routes['profile'])}
                style={({ pressed }) => [
                  { width: "50%", paddingHorizontal: isDesktop ? 12 : 5, marginTop: 6, borderLeftWidth: sectionBorderWidth, borderLeftColor: Colors.pillColor, minWidth: 140 },
                  pressed && { opacity: 0.7 }
                ]}
              >
                <View style={{ flexDirection: "column", alignContent: "center", alignItems: "center", alignSelf: "center" }}>
                  <View style={{ marginTop: 10 }}>
                    <Text style={{ fontFamily: "mons-e", color: Colors.pillColor, textAlign: "center", fontSize: isDesktop ? 13 : 12 }}>Administrateur</Text>
                    <Text style={{ fontFamily: "mons", color: Colors.whiteColor, textAlign: "center", fontSize: isDesktop ? 16 : 15 }}>
                      {inf && inf['nom']
                        ? String(inf['prenom'] || '').concat(" ").concat(String(inf['nom'])).concat(" ").concat(String(inf['postnom'] || ''))
                        : '---'}
                    </Text>
                  </View>
                  <SafeIcon IconComponent={MaterialIcons} name="arrow-drop-down" size={isDesktop ? 28 : 24} color={Colors.whiteColor} />
                </View>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
      <View style={{ backgroundColor: DASH_BG, flex: 1, overflow: "hidden" }}>
        <ScrollView
          contentContainerStyle={{
            paddingBottom: scrollBottomPadding,
            paddingHorizontal: cardHorizontalPadding,
            flexGrow: 1, // Ensure content can grow to fill space
          }}
          refreshControl={<RefreshControl
            colors={[Colors.primaryColor]}
            refreshing={isloading}
            onRefresh={refreshData}
          />}
          // Ensure scroll works on web
          {...(isWeb && {
            style: { flex: 1 },
            keyboardShouldPersistTaps: 'handled',
          })}
        >
          <View style={{ width: "100%", maxWidth: 1200, alignSelf: "center", minWidth: 0 }}>
          {dashboard && (
            <View style={{ marginTop: 18, paddingHorizontal: 6 }}>
              <Text style={dashStyles.sectionTitle}>Tableau de bord</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 }}>
                {[
                  { label: "Membres", value: formatNombre(inf?.nombre_membres), color: Colors.primaryColor },
                  { label: "Cartes actives", value: formatNombre(dashboard?.cartes?.actives), color: '#2E7D32' },
                  { label: "Cartes expirées", value: formatNombre(dashboard?.cartes?.expirees), color: '#C62828' },
                  { label: "Cartes à commander", value: formatNombre(dashboard?.cartes?.a_commander), color: '#E65100' },
                  { label: "Adhésions à jour", value: `${formatNombre(dashboard?.adhesions?.membres_a_jour)} / ${formatNombre(dashboard?.adhesions?.total_membres)}`, color: Colors.primaryColor },
                  { label: "Commission coopérative", value: `${formatNombre(dashboard?.commissions_cooperative?.cumul?.total)} CDF`, color: '#1565C0' },
                  { label: "Commission KivuGreen (en attente)", value: `${formatNombre(dashboard?.commissions_kivugreen?.cumul?.en_attente)} CDF`, color: '#E65100' },
                  { label: "Taux de change (1 $)", value: dashboard?.taux_change ? `${formatNombre(dashboard.taux_change)} CDF` : '—', color: '#455A64' },
                ].map((kpi, idx) => (
                  <View key={idx} style={{ width: `${100 / kpiColumns}%`, padding: 6, minWidth: 0 }}>
                    <View style={[dashStyles.kpiCard, { borderTopColor: kpi.color }]}>
                      <Text style={[dashStyles.kpiValue, { color: kpi.color }]}>{kpi.value}</Text>
                      <Text style={dashStyles.kpiLabel}>{kpi.label}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          )}

          {menuSections.map((section) => (
            <View key={section.id} style={{ marginTop: 22, paddingHorizontal: 6 }}>
              <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 4 }}>
                <View style={[dashStyles.sectionDot, { backgroundColor: section.color }]} />
                <Text style={[dashStyles.sectionTitle, { marginBottom: 0, color: section.color }]}>{section.title}</Text>
              </View>
              <Text style={dashStyles.sectionSubtitle}>{section.subtitle}</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 }}>
                {section.items.map((item) => (
                  <View key={item.id} style={{ width: `${100 / columns}%`, padding: 6, minWidth: 0 }}>
                    <Pressable
                      onPress={() => navigation.navigate(item.route)}
                      style={({ pressed }) => [dashStyles.tile, { borderRadius: cardBorderRadius, padding: cardPadding }, pressed && { opacity: 0.75, transform: [{ scale: 0.98 }] }]}
                    >
                      <View style={[dashStyles.tileIcon, { backgroundColor: `${section.color}14` }]}>
                        {renderIcon(item, section.color)}
                      </View>
                      <Text style={[dashStyles.tileLabel, { fontSize: titleFontSize + 1 }]}>{item.label}</Text>
                      {!!item.hint && <Text style={dashStyles.tileHint}>{item.hint}</Text>}
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          ))}
          </View>
          {isloading && (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 50 }}>
              <ActivityIndicator size="large" color={Colors.primaryColor} />
              <Text style={{ color: Colors.textColor, fontFamily: "mons-e", marginTop: 10 }}>Chargement...</Text>
            </View>
          )}
        </ScrollView>
      </View>
      <DialogBox ref={ref} isOverlayClickClose={false} />
    </>
  )
}