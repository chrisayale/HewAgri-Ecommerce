import * as React from 'react';
import { StatusBar, View, Text, Animated, Pressable, Modal, TextInput, Keyboard, ScrollView, RefreshControl, Platform, Dimensions, ActivityIndicator, Image } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Dims } from '../../assets/dimensions/Dimemensions';
import { SafeIcon, AntDesign, Entypo, Ionicons, Feather, MaterialIcons, MaterialCommunityIcons, FontAwesome6 } from '../../components/Icon/Icon';
import DialogBox from 'react-native-dialogbox';
import { routes } from '../../assets/helper/helper.routes';
import Snackbar from 'react-native-snackbar';
import { onRunExternalRQST, isNetworkError } from '../../services/communications';
import { btnHeader, btnHome, Colors } from '../../assets/styles/Styles';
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
  const iconSize = isDesktop ? Dims.iconsize * 1.8 : isTablet ? Dims.iconsize * 1.6 : Dims.iconsize * 1.5;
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

  const renderIcon = (item) => {
    const IconComponent = {
      MaterialCommunityIcons,
      Entypo,
      Feather,
      AntDesign,
      Ionicons,
      MaterialIcons,
      FontAwesome6,
    }[item.iconLib] || MaterialCommunityIcons;
    return <SafeIcon IconComponent={IconComponent} name={item.icon} size={iconSize} color={Colors.primaryColor} />;
  };

  // Menu items matching original design
  const menuItems = [
    { id: 'bonentree', label: 'Approvisionnement', icon: 'store-plus', iconLib: 'MaterialCommunityIcons', route: routes['bonentree'] },
    { id: 'credit', label: 'Demande de crédit', icon: 'credit', iconLib: 'Entypo', route: routes['credit'] },
    { id: 'addmember', label: 'Ajouter un membre', icon: 'user-plus', iconLib: 'Feather', route: routes['addmember'] },
    { id: 'members', label: 'Liste des membres', icon: 'users', iconLib: 'Feather', route: routes['members'] },
    { id: 'storage', label: 'Stock disponible', icon: 'store', iconLib: 'MaterialCommunityIcons', route: routes['storage'] },
    { id: 'commandes', label: 'Toutes les commandes', icon: 'cart-arrow-down', iconLib: 'MaterialCommunityIcons', route: routes['commandes'] },
    { id: 'preparationscommande', label: 'Commandes à traiter', icon: 'truck-fast', iconLib: 'MaterialCommunityIcons', route: routes['preparationscommande'] },
    { id: 'storagefinished', label: 'Stock écoulé', icon: 'store-check', iconLib: 'MaterialCommunityIcons', route: routes['storagefinished'] },
    { id: 'commandesdone', label: 'Commandes effectuées', icon: 'cart-arrow-up', iconLib: 'MaterialCommunityIcons', route: routes['commandesdone'] },
    { id: 'listecredits', label: 'Liste demandes de crédits', icon: 'credit', iconLib: 'Entypo', route: routes['listecredits'] },
    { id: 'historiques', label: 'Historiques', icon: 'store-check', iconLib: 'MaterialCommunityIcons', route: routes['historiques'] },
    { id: 'storagestate', label: 'État de stock', icon: 'store-check', iconLib: 'MaterialCommunityIcons', route: routes['storagestate'] },
    { id: 'aboutcoop', label: 'À propos', icon: 'information', iconLib: 'MaterialCommunityIcons', route: routes['aboutcoop'] },
  ];

  // Responsive grid columns
  const columns = isDesktop ? 4 : isTablet ? 3 : 2;
  const cardWidth = `${100 / columns}%`;
  const cardHorizontalPadding = isDesktop ? 12 : isTablet ? 10 : 8;
  const cardMarginBottom = isDesktop ? 20 : isTablet ? 18 : 15;

  return (
    <>
      <StatusBar barStyle="light-content" backgroundColor={Colors.primaryColor} />
      <View style={{ paddingBottom: 0, backgroundColor: Colors.primaryColor, width: "100%" }}>
        <View style={{ minHeight: headerHeight, paddingBottom: isDesktop ? 24 : 20 }}>
          <View style={{ flexDirection: "row", flexWrap: 'wrap' }}>
            <View style={{ width: "60%", padding: isDesktop ? 16 : 12, height: "auto", minWidth: 280 }}>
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
            <View style={{ width: "40%", padding: isDesktop ? 12 : 8, flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: isDesktop ? 12 : 8, minWidth: 200 }}>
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
            <View style={{ width: "95%", alignSelf: "center", borderTopColor: Colors.pillColor, borderTopWidth: sectionBorderWidth, flexDirection: "row", flexWrap: 'wrap' }}>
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
      <View style={{ backgroundColor: Colors.neutreColor, flex: 1 }}>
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
          {dashboard && (
            <View style={{ marginTop: 16, width: "100%", paddingHorizontal: cardHorizontalPadding / 2 }}>
              <Text style={{ fontFamily: "mons-b", fontSize: 14, color: Colors.primaryColor, marginBottom: 8 }}>Tableau de bord</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {[
                  { label: "Membres", value: inf?.nombre_membres ?? '—', color: Colors.primaryColor },
                  { label: "Cartes actives", value: dashboard?.cartes?.actives ?? 0, color: Colors.successColor || '#2E7D32' },
                  { label: "Cartes expirées", value: dashboard?.cartes?.expirees ?? 0, color: Colors.dangerColor },
                  { label: "Cartes à commander", value: dashboard?.cartes?.a_commander ?? 0, color: Colors.warningColor || '#F57F17' },
                  { label: "Adhésions à jour", value: `${dashboard?.adhesions?.membres_a_jour ?? 0}/${dashboard?.adhesions?.total_membres ?? 0}`, color: Colors.primaryColor },
                  { label: "Commission coop", value: `${dashboard?.commissions_cooperative?.cumul?.total ?? 0} CDF`, color: Colors.primaryColor },
                  { label: "Commission KivuGreen (en attente)", value: `${dashboard?.commissions_kivugreen?.cumul?.en_attente ?? 0} CDF`, color: Colors.warningColor || '#F57F17' },
                  { label: "Taux (1$)", value: `${dashboard?.taux_change ?? '—'} CDF`, color: Colors.primaryColor },
                ].map((kpi, idx) => (
                  <View key={idx} style={{ minWidth: isDesktop ? 180 : isTablet ? 160 : '47%', padding: 10, borderRadius: 10, backgroundColor: Colors.whiteColor, borderWidth: 0.6, borderColor: kpi.color }}>
                    <Text style={{ fontFamily: "mons-b", fontSize: 15, color: kpi.color }}>{kpi.value}</Text>
                    <Text style={{ fontFamily: "mons-e", fontSize: 10, color: Colors.greyColor, marginTop: 2 }}>{kpi.label}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          <View style={{ marginTop: 16, width: "100%" }}>
            {menuItems.map((item, index) => {
              const colIndex = index % columns;
              const rowIndex = Math.floor(index / columns);
              const isFirstInRow = colIndex === 0;
              const isLastInRow = colIndex === columns - 1;
              const isLastItem = index === menuItems.length - 1;

              if (isFirstInRow) {
                const rowItems = menuItems.slice(index, index + columns);
                return (
                  <View key={`row-${rowIndex}`} style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "stretch",
                    paddingHorizontal: cardHorizontalPadding / 2,
                    marginBottom: cardMarginBottom,
                    flexWrap: 'wrap',
                  }}>
                    {rowItems.map((rowItem, rowItemIndex) => (
                      <View key={`col-${rowIndex}-${rowItemIndex}`} style={{
                        width: cardWidth,
                        paddingHorizontal: cardHorizontalPadding / 2,
                        minWidth: isDesktop ? 180 : isTablet ? 160 : 140,
                        flex: 1,
                      }}>
                        <Pressable
                          style={({ pressed }) => [
                            [btnHome, { minHeight: isDesktop ? 160 : isTablet ? 150 : 140, borderRadius: cardBorderRadius, padding: cardPadding }],
                            pressed && { opacity: 0.7 }
                          ]}
                          onPress={() => navigation.navigate(rowItem.route)}
                        >
                          <View style={{ flexDirection: "column", alignContent: "center", alignItems: "center", paddingTop: 10, flex: 1, justifyContent: 'center' }}>
                            <View style={{ borderColor: Colors.primaryColor, borderWidth: 0, borderRadius: 12, padding: 12, marginBottom: 8 }}>
                              {renderIcon(rowItem)}
                            </View>
                            <Text style={{ textAlign: "center", fontFamily: "mons-b", fontSize: titleFontSize, color: Colors.primaryColor, maxWidth: '100%', lineHeight: titleFontSize * 1.4 }}>{rowItem.label}</Text>
                          </View>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                );
              }
              return null;
            })}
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