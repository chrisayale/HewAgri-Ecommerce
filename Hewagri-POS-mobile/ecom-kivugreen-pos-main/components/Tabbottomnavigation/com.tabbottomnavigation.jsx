import * as React from 'react';
import { HomeScreen } from '../../screens/Home/Home.screen';
import { HomeLivreurScreen } from '../../screens/Home/Homelivreur.screen';
import { SafeIcon, Ionicons, MaterialCommunityIcons, MaterialIcons } from '../../components/Icon/Icon';
import { Colors } from '../../assets/colors/Colors';
import { View, Pressable, Animated, Platform, StyleSheet, Text, ActivityIndicator } from 'react-native';
import { Dims } from '../../assets/dimensions/Dimemensions';
import { routes } from '../../assets/helper/helper.routes';
import { CommandeslistalleScreen } from '../../screens/Commandes/Commandesall';
import { CommandeslisteScreen } from '../../screens/Commandes/Commandesin';
import { BanniereNouvelleCommande, PastilleCompteur } from '../Commandes/BanniereNouvelleCommande';
import { demarrerSurveillanceCommandes, arreterSurveillanceCommandes, useNouvellesCommandes } from '../../services/nouvellesCommandes';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import { Shadows } from '../../assets/tokens/DesignTokens';

// On mobile, use CurvedBottomBar (imported dynamically to avoid web issues)
const getCurvedBottomBar = () => {
  if (Platform.OS !== 'web') {
    return require('react-native-curved-bottom-bar');
  }
  return null;
};

// Custom screen config component that renders nothing - avoids MenuItemView text node issues on web
const TabScreenConfig = ({ name, component, position, options }) => null;

// Icône d'onglet + compteur de nouvelles commandes (coopérative).
const IconeOnglet = ({ routeName, selected, size }) => {
  const { nouvelles } = useNouvellesCommandes();
  return (
    <View>
      {renderTabIcon(routeName, selected, size)}
      {routeName === 'Commandes' ? <PastilleCompteur n={nouvelles.length} /> : null}
    </View>
  );
};

// Tab bar icon renderer
const renderTabIcon = (routeName, selected, size) => {
  switch (routeName) {
    case 'Commandes':
      return (
        <SafeIcon
          IconComponent={MaterialCommunityIcons}
          name="cart-arrow-down"
          size={size}
          color={selected ? Colors.primaryColor : Colors.inactiveColor}
        />
      );
    case 'Acceuil':
    default:
      return (
        <SafeIcon
          IconComponent={MaterialIcons}
          name="home"
          size={size}
          color={selected ? Colors.primaryColor : Colors.inactiveColor}
        />
      );
  }
};

// Floating action button (center circle)
const FloatingActionButton = ({ navigation, onPress }) => {
  // On web, use regular View instead of Animated.View to avoid text node issues
  // Also use web-specific style for proper absolute positioning
  const ButtonContainer = Platform.OS === 'web' ? View : Animated.View;
  const buttonStyle = Platform.OS === 'web' ? styles.webFloatingButton : styles.btnCircle;
  return (
    <ButtonContainer style={buttonStyle}>
      <Pressable
        style={({ pressed }) => [{ flex: 1, justifyContent: 'center' }, pressed && { opacity: 0.7 }]}
        onPress={onPress}>
        <SafeIcon IconComponent={Ionicons} name={'scan'} color={Colors.whiteColor} size={25} />
      </Pressable>
    </ButtonContainer>
  );
};

// Helper: get descriptor safely by route name
const getDescriptorByName = (descriptors, state, routeName) => {
  const route = state.routes.find(r => r.name === routeName);
  return route ? descriptors[route.key] : null;
};

// Standard tab bar for web (no SVG, no text node issues)
const WebTabBar = ({ state, descriptors, navigation }) => {
  const { typeaccount } = global.user || {};
  const isLivreur = String(typeaccount) === '1'; // 1 = Livreur, 2 = Coop Admin

  // Build tabs dynamically based on mounted routes
  const tabs = [
    { name: 'Acceuil', label: 'Acceuil' },
    { name: 'Commandes', label: 'Commandes' },
  ];

  return (
    <View style={styles.webTabBar}>
      {tabs.map((tab) => {
        // Safe descriptor lookup by route key
        const descriptor = getDescriptorByName(descriptors, state, tab.name);
        if (!descriptor) return null;

        const { options = {} } = descriptor;
        const focused = state.routes[state.index].name === tab.name;
        return (
          <Pressable
            key={tab.name}
            onPress={() => navigation.navigate(tab.name)}
            style={({ pressed }) => [
              { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
              pressed && { opacity: 0.7 }
            ]}>
            <IconeOnglet routeName={tab.name} selected={focused} size={Dims.iconsize + 3} />
            <Text style={{
              fontSize: 10,
              fontFamily: 'mons-e',
              color: focused ? Colors.primaryColor : Colors.inactiveColor,
              marginTop: 2,
            }}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
      {/* Center floating button - absolutely positioned via webFloatingButton style */}
      <FloatingActionButton
        navigation={navigation}
        onPress={() => navigation.navigate(isLivreur ? routes['getcommande'] : routes['qrcodemember'])}
      />
    </View>
  );
};

// Standard tab bar for mobile (used with CurvedBottomBar)
const MobileTabBar = ({ state, descriptors, navigation, renderCircle }) => {
  return (
    <>
      <View style={styles.mobileTabBar}>
        {['Acceuil', 'Commandes'].map((routeName) => {
          const descriptor = getDescriptorByName(descriptors, state, routeName);
          if (!descriptor) return null;

          const { options = {} } = descriptor;
          const focused = state.routes[state.index].name === routeName;
          return (
            <Pressable
              key={routeName}
              onPress={() => navigation.navigate(routeName)}
              style={({ pressed }) => [
                { flex: 1, alignItems: 'center', justifyContent: 'center' },
                pressed && { opacity: 0.7 }
              ]}>
              <IconeOnglet routeName={routeName} selected={focused} size={Dims.iconsize + 3} />
            </Pressable>
          );
        })}
      </View>
      {renderCircle}
    </>
  );
};

export const TabBottom = ({ navigation }) => {
  // Guard: global.user may not be set yet during initial render (race condition after LoadingScreen)
  const user = global.user;
  const typeaccount = user?.typeaccount;
  const isLivreur = String(typeaccount) === '1'; // 1 = Livreur, 2 = Coop Admin
  const nav = useNavigation();

  // Coopérative : surveillance des nouvelles commandes payées (bannière + compteur).
  const idCoopSurveillee = !isLivreur ? (global.coopec?.id || global.idcooperative) : null;
  React.useEffect(() => {
    if (!idCoopSurveillee) return undefined;
    demarrerSurveillanceCommandes(idCoopSurveillee);
    return () => arreterSurveillanceCommandes();
  }, [idCoopSurveillee]);
  const banniere = !isLivreur ? <BanniereNouvelleCommande onVoir={() => nav.navigate('tabs', { screen: 'Commandes' })} /> : null;
  const EcranCommandes = isLivreur ? CommandeslistalleScreen : CommandeslisteScreen;

  const handleFABPress = () => {
    // Route based on user type:
    // - Coop Admin (typeaccount=2): QR code scanner for member card scanning
    // - Livreur (typeaccount=1): QR scanner for order pickup
    if (isLivreur) {
      navigation.navigate(routes['getcommande']); // LivreurgotScreen - QR scanner for orders
    } else {
      navigation.navigate(routes['qrcodemember']); // QrcodeReaderScreen - QR camera scanner for member cards
    }
  };

  const renderCircle = (
    <FloatingActionButton
      navigation={navigation}
      onPress={handleFABPress}
    />
  );

  // If user is not ready, render a minimal loading state to avoid crash
  // This is safe now because all hooks have been called above
  if (!user || !typeaccount) {
    console.warn('[TabBottom] User not ready yet, rendering loading placeholder');
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.whiteColor }}>
        <ActivityIndicator size="large" color={Colors.primaryColor} />
        <Text style={{ marginTop: 10, color: Colors.greyColor }}>Chargement de la session...</Text>
      </View>
    );
  }

  // On web, use standard @react-navigation/bottom-tabs to avoid CurvedBottomBar SVG text node issues
  if (Platform.OS === 'web') {
    const Tab = createBottomTabNavigator();

    return (
      <View style={{ flex: 1 }}>
      <Tab.Navigator
        initialRouteName="Acceuil"
        screenOptions={{
          headerShown: false,
          tabBarStyle: { display: 'none' }, // Hide default tab bar, we use custom WebTabBar
        }}
        tabBar={(props) => <WebTabBar {...props} />}
      >
        <Tab.Screen
          name="Acceuil"
          component={isLivreur ? HomeLivreurScreen : HomeScreen}
          options={{ tabBarVisible: true }}
        />
        <Tab.Screen
          name="Commandes"
          component={EcranCommandes}
          options={{ tabBarVisible: true }}
        />
      </Tab.Navigator>
      {banniere}
      </View>
    );
  }

  // On mobile, use CurvedBottomBar
  const { CurvedBottomBar } = getCurvedBottomBar();

  return (
    <View style={{ flex: 1 }}>
    <CurvedBottomBar.Navigator
      style={[styles.bottomBar, { display: isLivreur ? "none" : "flex" }]}
      strokeWidth={0.5}
      height={Dims.tabBottomHeight}
      circleWidth={50}
      bgColor={Colors.pillColor}
      screenOptions={{
        headerShown: false
      }}
      initialRouteName="Acceuil"
      borderTopLeftRight
      renderCircle={() => renderCircle}
      tabBar={({ state, descriptors, navigation }) => (
        <MobileTabBar
          state={state}
          descriptors={descriptors}
          navigation={navigation}
          renderCircle={renderCircle}
        />
      )}
    >
      <TabScreenConfig
        name="Acceuil"
        component={isLivreur ? HomeLivreurScreen : HomeScreen}
        position="LEFT"
      />

      <TabScreenConfig
        name="Commandes"
        position="RIGHT"
        component={EcranCommandes}
      />
    </CurvedBottomBar.Navigator>
    {banniere}
    </View>
  );
};

const styles = StyleSheet.create({
  bottomBar: {
    flex: 1,
  },
  mobileTabBar: {
    flexDirection: 'row',
    height: Dims.tabBottomHeight,
  },
  btnCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: Colors.primaryColor,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.shadow.lg,
  },
  webTabBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: Colors.pillColor,
    borderTopWidth: 0.5,
    borderTopColor: Colors.borderColor,
    paddingBottom: 10,
    paddingTop: 5,
    height: 70,
    zIndex: 100,
  },
  webFloatingButton: {
    position: 'absolute',
    top: -25,
    left: '50%',
    marginLeft: -25,
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: Colors.primaryColor,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.shadow.lg,
  },
});

export default TabBottom;