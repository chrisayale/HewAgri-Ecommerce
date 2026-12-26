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
import { manquants } from '../Aboutcoop/CompleterProfil';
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

// Vignette produit : icône de repli si l'image est absente ou ne charge pas.
const VignetteProduit = ({ uri }) => {
  const [echec, setEchec] = React.useState(false);
  const boite = { width: 40, height: 40, borderRadius: 10, backgroundColor: '#EDF2EF' };
  if (!uri || echec) {
    return (
      <View style={[boite, { alignItems: 'center', justifyContent: 'center' }]}>
        <SafeIcon IconComponent={MaterialCommunityIcons} name="sprout" size={20} color="#048343" />
      </View>
    );
  }
  return <Image source={{ uri }} onError={() => setEchec(true)} style={boite} />;
};

export const HomeScreen = ({ navigation }) => {

  const { width, height } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';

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
  // Activité du jour (commandes, stock, crédits, indicateurs) - voir fetchActivite().
  const [activite, setActivite] = React.useState(null);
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

  // Données du home coopérative, chargées en parallèle : chaque source qui
  // échoue est simplement ignorée (la carte correspondante reste neutre).
  const fetchActivite = async (idcooperative) => {
    const get = (url) => new Promise((resolve) => {
      onRunExternalRQST({ method: 'GET', url }, (err, done) => resolve(done && done.status === 200 ? done.data : null));
    });
    const [commandes, stocks, credits, coop, membres, aTraiter, demandesAchat] = await Promise.all([
      get(`/commandes/list/bycooperative/${idcooperative}`),
      get(`/stocks/stock/${idcooperative}`),
      get(`/credits/bycooperative/${idcooperative}`),
      get(`/cooperatives/cooperative/${idcooperative}`),
      get(`/members/list/bycooperative/${idcooperative}`),
      // Même source que l'écran « Commandes à traiter » : le compteur et la
      // liste affichent toujours le même nombre (une commande = une transaction).
      get(`/preparationscommande/list`),
      // Demandes d'achat des clients encore sans réponse de la coopérative.
      get(`/demandesachat/pos/compteur`),
    ]);
    const cmdRows = Array.isArray(commandes?.rows) ? commandes.rows : [];
    const creditRows = Array.isArray(credits?.rows) ? credits.rows : [];
    const membreRows = Array.isArray(membres?.rows) ? membres.rows : [];

    // Stock : produits distincts encore disponibles et ceux sous leur seuil critique.
    const produits = new Map();
    (Array.isArray(stocks?.rows) ? stocks.rows : []).forEach((lot) => {
      (lot.__tbl_ecom_produits || []).forEach((pr) => {
        const h = pr.__tbl_ecom_hasproducts || {};
        const qte = Number(h.qte) || 0;
        const prev = produits.get(pr.id) || { qte: 0, critique: 0 };
        produits.set(pr.id, { qte: prev.qte + qte, critique: Math.max(prev.critique, Number(h.qte_critique) || 0) });
      });
    });
    const enStock = [...produits.values()].filter(p => p.qte > 0);

    const maintenant = Date.now();
    const dans30j = maintenant + 30 * 24 * 3600 * 1000;
    setActivite({
      commandes: {
        total: commandes?.count ?? cmdRows.length,
        a_traiter: aTraiter?.synthese ? aTraiter.synthese.a_traiter : new Set(cmdRows.filter(c => c.state === 3 || c.state === 2).map(c => c.transaction)).size,
        livrees: cmdRows.filter(c => c.state === 4).length,
        recentes: [...cmdRows].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 4),
        lignes: cmdRows,
      },
      stock: { produits: enStock.length, alertes: enStock.filter(p => p.critique > 0 && p.qte <= p.critique).length, lots: stocks?.count ?? 0 },
      credits: {
        total: credits?.count ?? creditRows.length,
        en_attente: creditRows.filter(c => c.status === 0 || c.status === 2).length,
        valides: creditRows.filter(c => c.status === 1).length,
      },
      demandes_achat: { nouvelles: Number(demandesAchat?.nouvelles) || 0, ouvertes: Number(demandesAchat?.ouvertes) || 0 },
      cartes_bientot_expirees: membreRows.filter(m => { const t = new Date(m.date_expiration).getTime(); return t > maintenant && t < dans30j; }).length,
      formalisation: coop?.formalisation || null,
      digitalisation: coop?.digitalisation || null,
      statut: coop?.statut || null,
      forme_juridique: coop?.forme_juridique || null,
      profil_manquants: coop ? manquants(coop) : [],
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
        fetchActivite(idcooperative);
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
      if (!hasLoadedInitialData.current || global.accueilARafraichir) {
        hasLoadedInitialData.current = true;
        global.accueilARafraichir = false;
        refreshData();
      }
    }, [])
  );

  // ---------------------------------------------------------------------
  // Rendu - home coopérative : identité, indicateurs clés, actions rapides,
  // tâches à traiter, dernières commandes, santé et finances, services.
  // ---------------------------------------------------------------------
  const F = { r: 'mons-a', m: 'mons-b', s: 'mons' };
  const C = { vert: '#048343', vertFonce: '#03622F', ink: '#17251D', muted: '#5F6B66', soft: '#8A968F', line: '#E3EAE6', bg: DASH_BG };
  const ICONES = { MaterialCommunityIcons, Entypo, Feather, AntDesign, Ionicons, MaterialIcons, FontAwesome6 };
  const Ico = ({ lib = 'MaterialCommunityIcons', name, size = 20, color = C.vert }) => (
    <SafeIcon IconComponent={ICONES[lib] || MaterialCommunityIcons} name={name} size={size} color={color} />
  );
  const aller = (route, params) => route && navigation.navigate(route, params);

  const menuSections = [
    {
      id: 'stock', title: 'Stock', color: '#048343',
      items: [
        { id: 'bonentree', label: 'Approvisionnement', hint: 'Enregistrer une entrée', icon: 'store-plus', route: routes['bonentree'] },
        { id: 'storage', label: 'Stock disponible', hint: 'Produits en magasin', icon: 'store', route: routes['storage'] },
        { id: 'storagefinished', label: 'Stock écoulé', hint: 'Produits épuisés', icon: 'store-remove', route: routes['storagefinished'] },
        { id: 'storagestate', label: 'État de stock', hint: 'Synthèse par produit', icon: 'clipboard-list-outline', route: routes['storagestate'] },
        { id: 'historiques', label: 'Historiques', hint: 'Mouvements de stock', icon: 'history', route: routes['historiques'] },
      ],
    },
    {
      id: 'commandes', title: 'Ventes & commandes', color: '#1D6FB8',
      items: [
        { id: 'ventedirecte', label: 'Vente directe', hint: 'Espèces ou Mobile Money', icon: 'point-of-sale', route: routes['ventedirecte'] },
        { id: 'commandes', label: 'Toutes les commandes', hint: 'Liste complète', icon: 'cart-arrow-down', route: routes['commandes'] },
        { id: 'preparationscommande', label: 'À traiter', hint: 'À préparer / livrer', icon: 'truck-fast', route: routes['preparationscommande'] },
        { id: 'commandesdone', label: 'Effectuées', hint: 'Livrées et clôturées', icon: 'cart-check', route: routes['commandesdone'] },
        { id: 'demandesachat', label: "Demandes d'achat", hint: 'Répondre aux acheteurs', icon: 'bullhorn-outline', route: routes['demandesachat'] },
      ],
    },
    {
      id: 'finances', title: 'Crédits & finances', color: '#C4520E',
      items: [
        { id: 'credit', label: 'Demande de crédit', hint: 'Nouvelle demande', icon: 'hand-coin', route: routes['credit'] },
        { id: 'listecredits', label: 'Suivi des crédits', hint: 'Dossiers en cours', icon: 'credit-card-clock-outline', route: routes['listecredits'] },
        { id: 'caisseretribution', label: 'Caisse / rétribution', hint: 'Paiements aux membres', icon: 'cash-register', route: routes['caisseretribution'] },
        { id: 'financecooperative', label: 'Finance coopérative', hint: 'Synthèse financière', icon: 'cash-multiple', route: routes['financecooperative'] },
      ],
    },
    {
      id: 'membres', title: 'Membres & coopérative', color: '#6B3FA0',
      items: [
        { id: 'addmember', label: 'Ajouter un membre', hint: 'Nouvelle adhésion', icon: 'account-plus', route: routes['addmember'] },
        { id: 'members', label: 'Liste des membres', hint: 'Consulter / rechercher', icon: 'account-group', route: routes['members'] },
        { id: 'aboutcoop', label: 'Profil coopérative', hint: 'Informations et documents', icon: 'domain', route: routes['aboutcoop'] },
        { id: 'formalisation', label: 'Formalisation', hint: 'Documents légaux et Guichet unique', icon: 'file-certificate-outline', route: routes['formalisation'] },
      ],
    },
  ];

  const large = width >= 1024;
  const moyen = width >= 640;
  const pad = large ? 24 : moyen ? 20 : 14;
  const nomCoop = inf?.cooperative ? String(inf.cooperative) : '—';
  const initiales = nomCoop.replace(/^coop[ée]rative\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(m => m[0]).join('').toUpperCase() || 'C';
  const prenomAdmin = String(inf?.prenom || inf?.nom || '').trim();
  const aujourdHui = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const nbMembres = Number(inf?.nombre_membres) || Number(dashboard?.adhesions?.total_membres) || 0;
  const aJour = Number(dashboard?.adhesions?.membres_a_jour) || 0;
  const pctAdhesion = nbMembres ? Math.round((aJour / nbMembres) * 100) : 0;
  const statutActif = (activite?.statut || 'active') === 'active';

  const ombre = Platform.OS === 'web'
    ? { boxShadow: '0 1px 2px rgba(16,40,28,0.06), 0 4px 16px rgba(16,40,28,0.05)' }
    : { elevation: 2, shadowColor: '#10281C', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } };
  const carte = { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: C.line, ...ombre };

  const TitreCarte = ({ titre, action, onAction }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
      <Text style={{ fontFamily: F.s, fontSize: 15, lineHeight: 21, color: C.ink }}>{titre}</Text>
      {action ? (
        <Pressable onPress={onAction} hitSlop={8} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 2 }, pressed && { opacity: 0.6 }]}>
          <Text style={{ fontFamily: F.m, fontSize: 12, lineHeight: 16, color: C.vert }}>{action}</Text>
          <Ico lib="Ionicons" name="chevron-forward" size={14} />
        </Pressable>
      ) : null}
    </View>
  );

  const Barre = ({ label, valeur, detail }) => {
    const pct = Math.max(0, Math.min(100, Number(valeur) || 0));
    const c = pct >= 75 ? C.vert : pct >= 40 ? '#D97706' : '#DC4C3E';
    return (
      <View style={{ marginBottom: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6 }}>
          <Text style={{ fontFamily: F.m, fontSize: 13, lineHeight: 18, color: C.ink }}>{label}</Text>
          <Text style={{ fontFamily: F.s, fontSize: 13, lineHeight: 18, color: c }}>{Math.round(pct)}%</Text>
        </View>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: '#EDF2EF', overflow: 'hidden' }}>
          <View style={{ width: `${pct}%`, height: '100%', borderRadius: 4, backgroundColor: c }} />
        </View>
        {detail ? <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 16, color: C.soft, marginTop: 5 }}>{detail}</Text> : null}
      </View>
    );
  };

  // États de commande - enum.statecommande.ts (backend).
  const ETATS_COMMANDE = {
    0: { l: 'Initiée', c: '#6B7770' }, 1: { l: 'Annulée', c: '#DC4C3E' }, 2: { l: 'En livraison', c: '#1D6FB8' },
    3: { l: 'Payée', c: '#D97706' }, 4: { l: 'Livrée', c: C.vert },
  };

  // --- Indicateurs clés
  const kpis = [
    { id: 'membres', label: 'Membres', valeur: formatNombre(nbMembres), sous: dashboard ? `${formatNombre(aJour)} à jour de cotisation` : 'Adhérents de la coopérative', icon: 'account-group', couleur: '#6B3FA0', route: routes['members'] },
    { id: 'commandes', label: 'Commandes', valeur: formatNombre(activite?.commandes?.total), sous: activite ? `${formatNombre(activite.commandes.a_traiter)} à traiter · ${formatNombre(activite.commandes.livrees)} livrées` : 'Ventes de la coopérative', icon: 'cart-outline', couleur: '#1D6FB8', route: routes['commandes'] },
    { id: 'stock', label: 'Produits en stock', valeur: formatNombre(activite?.stock?.produits), sous: activite ? (activite.stock.alertes ? `${activite.stock.alertes} sous le seuil critique` : `${formatNombre(activite.stock.lots)} approvisionnements`) : 'Disponibles en magasin', icon: 'warehouse', couleur: C.vert, route: routes['storagestate'] },
    { id: 'credits', label: 'Crédits', valeur: formatNombre(activite?.credits?.total), sous: activite ? `${formatNombre(activite.credits.en_attente)} en attente · ${formatNombre(activite.credits.valides)} validés` : 'Dossiers de crédit', icon: 'hand-coin-outline', couleur: '#C4520E', route: routes['listecredits'] },
  ];

  // --- Actions rapides
  const actions = [
    { label: 'Vente directe', icon: 'point-of-sale', route: routes['ventedirecte'] },
    { label: 'Approvisionner', icon: 'store-plus', route: routes['bonentree'] },
    { label: 'Nouveau membre', icon: 'account-plus', route: routes['addmember'] },
    { label: 'Préparer les commandes', icon: 'truck-fast-outline', route: routes['preparationscommande'] },
    { label: "Demandes d'achat", icon: 'bullhorn-outline', route: routes['demandesachat'] },
    { label: 'Caisse', icon: 'cash-register', route: routes['caisseretribution'] },
    { label: 'Demande de crédit', icon: 'hand-coin', route: routes['credit'] },
  ];

  // --- Tâches à traiter (n'apparaissent que si elles existent)
  const enRetard = Math.max(0, (Number(dashboard?.adhesions?.total_membres) || 0) - aJour);
  const cartesExpirees = (Number(dashboard?.cartes?.expirees) || 0) + (Number(activite?.cartes_bientot_expirees) || 0);
  const taches = [
    activite?.profil_manquants?.length > 0 && { n: activite.profil_manquants.length, titre: `Profil à compléter : ${activite.profil_manquants.join(', ')}`, icon: 'clipboard-edit-outline', couleur: '#D97706', route: routes['aboutcoop'], params: { completer: true } },
    activite?.demandes_achat?.nouvelles > 0 && { n: activite.demandes_achat.nouvelles, titre: "Nouvelles demandes d'achat de clients", icon: 'bullhorn-outline', couleur: '#C4520E', route: routes['demandesachat'] },
    activite?.commandes?.a_traiter > 0 && { n: activite.commandes.a_traiter, titre: 'Commandes à préparer ou livrer', icon: 'truck-fast-outline', couleur: '#1D6FB8', route: routes['preparationscommande'] },
    dashboard?.cartes?.a_commander > 0 && { n: dashboard.cartes.a_commander, titre: 'Cartes de membre à commander', icon: 'card-account-details-outline', couleur: '#C4520E', route: routes['members'] },
    cartesExpirees > 0 && { n: cartesExpirees, titre: 'Cartes expirées ou expirant sous 30 jours', icon: 'card-remove-outline', couleur: '#DC4C3E', route: routes['members'] },
    enRetard > 0 && dashboard?.adhesions?.tarif > 0 && { n: enRetard, titre: 'Membres en retard de cotisation', icon: 'account-clock-outline', couleur: '#D97706', route: routes['financecooperative'] },
    activite?.credits?.en_attente > 0 && { n: activite.credits.en_attente, titre: 'Dossiers de crédit en attente', icon: 'file-clock-outline', couleur: '#6B3FA0', route: routes['listecredits'], params: { filtre: 'en_cours' } },
    activite?.stock?.alertes > 0 && { n: activite.stock.alertes, titre: 'Produits sous le seuil critique', icon: 'alert-outline', couleur: '#DC4C3E', route: routes['storagestate'] },
  ].filter(Boolean);

  const formalisation = activite?.formalisation;
  const digitalisation = activite?.digitalisation;

  // ----------------------------- blocs -----------------------------
  const blocKpis = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 }}>
      {kpis.map(k => (
        <View key={k.id} style={{ width: large ? '25%' : '50%', padding: 6 }}>
          <Pressable onPress={() => aller(k.route)} style={({ pressed, hovered }) => [carte, { padding: moyen ? 16 : 14, minHeight: moyen ? 132 : 124 }, hovered && { borderColor: '#C9D8CF' }, pressed && { transform: [{ scale: 0.985 }] }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: `${k.couleur}14`, alignItems: 'center', justifyContent: 'center' }}>
                <Ico name={k.icon} size={20} color={k.couleur} />
              </View>
              <Ico lib="Ionicons" name="arrow-forward" size={16} color="#B5C0BA" />
            </View>
            <Text style={{ fontFamily: F.s, fontSize: moyen ? 26 : 22, lineHeight: moyen ? 32 : 28, color: C.ink, marginTop: 12 }}>{k.valeur}</Text>
            <Text style={{ fontFamily: F.m, fontSize: 13, lineHeight: 18, color: C.ink }}>{k.label}</Text>
            <Text numberOfLines={2} style={{ fontFamily: F.r, fontSize: 12, lineHeight: 16, color: C.soft, marginTop: 2 }}>{k.sous}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );

  const blocActions = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 2, paddingRight: 4 }} style={{ marginTop: 14 }}>
      {actions.map(a => (
        <Pressable key={a.label} onPress={() => aller(a.route)}
          style={({ pressed, hovered }) => [{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.line }, hovered && { borderColor: C.vert }, pressed && { backgroundColor: '#F2FAF5' }]}>
          <Ico name={a.icon} size={18} />
          <Text style={{ fontFamily: F.m, fontSize: 13, lineHeight: 18, color: C.ink }}>{a.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );

  const ligneListe = (i) => ({ pressed, hovered }) => [
    { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: 10, borderTopWidth: i ? 1 : 0, borderTopColor: '#F0F3F1' },
    (hovered || pressed) && { backgroundColor: '#F7FAF8' },
  ];

  const blocTaches = (
    <View style={[carte, { padding: 18 }]}>
      <TitreCarte titre="À traiter" />
      {!activite && !dashboard ? (
        <ActivityIndicator color={C.vert} style={{ marginVertical: 18 }} />
      ) : taches.length === 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#E8F5EE', alignItems: 'center', justifyContent: 'center' }}>
            <Ico lib="Ionicons" name="checkmark-done" size={20} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.m, fontSize: 14, lineHeight: 19, color: C.ink }}>Tout est à jour</Text>
            <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 16, color: C.soft }}>Aucune tâche en attente pour le moment.</Text>
          </View>
        </View>
      ) : taches.map((t, i) => (
        <Pressable key={t.titre} onPress={() => aller(t.route, t.params)} style={ligneListe(i)}>
          <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: `${t.couleur}14`, alignItems: 'center', justifyContent: 'center' }}>
            <Ico name={t.icon} size={19} color={t.couleur} />
          </View>
          <Text style={{ flex: 1, fontFamily: F.m, fontSize: 13, lineHeight: 18, color: C.ink }}>{t.titre}</Text>
          <View style={{ minWidth: 28, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: `${t.couleur}18`, alignItems: 'center' }}>
            <Text style={{ fontFamily: F.s, fontSize: 12, lineHeight: 16, color: t.couleur }}>{formatNombre(t.n)}</Text>
          </View>
          <Ico lib="Ionicons" name="chevron-forward" size={16} color="#B5C0BA" />
        </Pressable>
      ))}
    </View>
  );

  const blocCommandes = (
    <View style={[carte, { padding: 18 }]}>
      <TitreCarte titre="Dernières commandes" action="Tout voir" onAction={() => aller(routes['commandes'])} />
      {!activite ? <ActivityIndicator color={C.vert} style={{ marginVertical: 18 }} /> : activite.commandes.recentes.length === 0 ? (
        <Text style={{ fontFamily: F.r, fontSize: 13, lineHeight: 18, color: C.soft, paddingVertical: 8 }}>Aucune commande pour le moment.</Text>
      ) : activite.commandes.recentes.map((c, i) => {
        const etat = ETATS_COMMANDE[c.state] || ETATS_COMMANDE[0];
        const img = c.__tbl_ecom_produit?.image;
        const client = [c.__tbl_ecom_user?.nom, c.__tbl_ecom_user?.postnom].filter(Boolean).join(' ') || c.payament_phone || 'Client invité';
        const date = c.createdAt ? new Date(c.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : '';
        return (
          <Pressable key={c.id} onPress={() => aller(routes['detailscommande'], { item: c, group: (activite.commandes.lignes || []).filter((x) => x.transaction === c.transaction), id_transaction: c.transaction })} style={ligneListe(i)}>
            <VignetteProduit uri={img ? resolveLogoUrl(img) : null} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontFamily: F.m, fontSize: 13, lineHeight: 18, color: C.ink }}>{c.__tbl_ecom_produit?.produit || 'Produit'} · {formatNombre(c.qte)} {c.__tbl_ecom_unitesmesure?.unity || ''}</Text>
              <Text numberOfLines={1} style={{ fontFamily: F.r, fontSize: 12, lineHeight: 16, color: C.soft }}>{client}{date ? ` · ${date}` : ''}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <Text style={{ fontFamily: F.s, fontSize: 13, lineHeight: 18, color: C.ink }}>{formatNombre(c.prix_total)} {c.currency || 'CDF'}</Text>
              <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: `${etat.c}16` }}>
                <Text style={{ fontFamily: F.m, fontSize: 11, lineHeight: 15, color: etat.c }}>{etat.l}</Text>
              </View>
            </View>
          </Pressable>
        );
      })}
    </View>
  );

  const blocSante = (
    <View style={[carte, { padding: 18 }]}>
      <TitreCarte titre="Santé de la coopérative" action="Profil" onAction={() => aller(routes['aboutcoop'])} />
      <Barre label="Formalisation" valeur={formalisation?.score_total || 0} detail={formalisation ? formalisation.palier : 'Statut juridique et documents'} />
      <Barre label="Digitalisation" valeur={digitalisation?.score_total || 0} detail="Profil, membres et activité sur la plateforme" />
      <Barre label="Adhésions à jour" valeur={pctAdhesion} detail={`${formatNombre(aJour)} membre${aJour > 1 ? 's' : ''} sur ${formatNombre(nbMembres)}`} />
      {formalisation?.recommandations?.length ? (
        <Pressable onPress={() => aller(routes['aboutcoop'])} style={({ pressed }) => [{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, backgroundColor: '#FFF8EB', marginTop: 2 }, pressed && { opacity: 0.8 }]}>
          <Ico lib="Ionicons" name="bulb-outline" size={18} color="#B54708" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.m, fontSize: 12, lineHeight: 17, color: '#7A2E0E' }}>Prochaine étape</Text>
            <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 17, color: '#7A2E0E' }}>{formalisation.recommandations[0]}</Text>
          </View>
        </Pressable>
      ) : null}
    </View>
  );

  const ligneFinance = (label, valeur, couleur, icone) => (
    <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#F0F3F1' }}>
      <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: `${couleur}14`, alignItems: 'center', justifyContent: 'center' }}>
        <Ico name={icone} size={17} color={couleur} />
      </View>
      <Text style={{ flex: 1, fontFamily: F.r, fontSize: 13, lineHeight: 18, color: C.muted }}>{label}</Text>
      <Text style={{ fontFamily: F.s, fontSize: 14, lineHeight: 19, color: C.ink }}>{valeur}</Text>
    </View>
  );

  const blocFinances = (
    <View style={[carte, { padding: 18 }]}>
      <TitreCarte titre="Finances" action="Détails" onAction={() => aller(routes['financecooperative'])} />
      {!dashboard ? <ActivityIndicator color={C.vert} style={{ marginVertical: 18 }} /> : (
        <>
          <View style={{ backgroundColor: '#F2FAF5', borderRadius: 12, padding: 14, marginBottom: 6 }}>
            <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 16, color: C.muted }}>Commission coopérative cumulée</Text>
            <Text style={{ fontFamily: F.s, fontSize: 22, lineHeight: 28, color: C.vertFonce, marginTop: 2 }}>{formatNombre(dashboard.commissions_cooperative?.cumul?.total)} CDF</Text>
          </View>
          {ligneFinance('Cotisations encaissées', `${formatNombre(dashboard.adhesions?.total_encaisse)} CDF`, C.vert, 'cash-check')}
          {ligneFinance('Commission plateforme en attente', `${formatNombre(dashboard.commissions_kivugreen?.cumul?.en_attente)} CDF`, '#D97706', 'timer-sand')}
          {ligneFinance('Taux de change', dashboard.taux_change ? `1 $ = ${formatNombre(dashboard.taux_change)} CDF` : '—', '#455A64', 'swap-horizontal')}
        </>
      )}
    </View>
  );

  const colsServices = large ? 4 : moyen ? 3 : 2;
  const blocServices = (
    <View style={{ marginTop: 28 }}>
      <Text style={{ fontFamily: F.s, fontSize: 17, lineHeight: 23, color: C.ink, marginBottom: 2 }}>Tous les services</Text>
      <Text style={{ fontFamily: F.r, fontSize: 13, lineHeight: 18, color: C.soft }}>Gestion quotidienne de la coopérative</Text>
      {menuSections.map(section => (
        <View key={section.id} style={{ marginTop: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <View style={{ width: 4, height: 14, borderRadius: 2, backgroundColor: section.color }} />
            <Text style={{ fontFamily: F.m, fontSize: 12, lineHeight: 16, color: C.muted, textTransform: 'uppercase', letterSpacing: 0.6 }}>{section.title}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 }}>
            {section.items.map(item => (
              <View key={item.id} style={{ width: `${100 / colsServices}%`, padding: 5 }}>
                <Pressable onPress={() => aller(item.route)}
                  style={({ pressed, hovered }) => [carte, { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 68, borderRadius: 14 }, hovered && { borderColor: `${section.color}66` }, pressed && { transform: [{ scale: 0.985 }] }]}>
                  <View style={{ width: 40, height: 40, borderRadius: 11, backgroundColor: `${section.color}14`, alignItems: 'center', justifyContent: 'center' }}>
                    <Ico name={item.icon} size={21} color={section.color} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ fontFamily: F.m, fontSize: 13, lineHeight: 18, color: C.ink }}>{item.label}</Text>
                    <Text numberOfLines={1} style={{ fontFamily: F.r, fontSize: 11, lineHeight: 15, color: C.soft }}>{item.hint}</Text>
                  </View>
                </Pressable>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );

  // ----------------------------- en-tête -----------------------------
  const boutonEntete = (icon, onPress, label) => (
    <Pressable onPress={onPress} aria-label={label} hitSlop={6}
      style={({ pressed, hovered }) => [{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }, (hovered || pressed) && { backgroundColor: 'rgba(255,255,255,0.22)' }]}>
      <Ico lib="Ionicons" name={icon} size={20} color="#FFFFFF" />
    </Pressable>
  );
  const infoEntete = (icon, texte) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Ico lib="Ionicons" name={icon} size={13} color="rgba(255,255,255,0.7)" />
      <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.75)' }}>{texte}</Text>
    </View>
  );

  const entete = (
    <View style={{ backgroundColor: C.vertFonce, paddingTop: moyen ? 22 : 16, paddingBottom: isLivreur ? 22 : 58, paddingHorizontal: pad }}>
      <View style={{ width: '100%', maxWidth: 1200, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable onPress={() => aller(routes['aboutcoop'])} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }, pressed && { opacity: 0.8 }]}>
            {inf?.logo ? (
              <Image source={{ uri: resolveLogoUrl(inf.logo) }} style={{ width: moyen ? 52 : 46, height: moyen ? 52 : 46, borderRadius: 14, backgroundColor: '#FFFFFF' }} />
            ) : (
              <View style={{ width: moyen ? 52 : 46, height: moyen ? 52 : 46, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' }}>
                <Text style={{ fontFamily: F.s, fontSize: 18, lineHeight: 22, color: '#FFFFFF' }}>{initiales}</Text>
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontFamily: F.s, fontSize: moyen ? 20 : 17, lineHeight: moyen ? 26 : 22, color: '#FFFFFF' }}>{nomCoop}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: statutActif ? 'rgba(134,239,172,0.2)' : 'rgba(253,186,116,0.25)' }}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: statutActif ? '#86EFAC' : '#FDBA74' }} />
                  <Text style={{ fontFamily: F.m, fontSize: 11, lineHeight: 15, color: '#FFFFFF' }}>{statutActif ? 'Active' : 'En attente'}</Text>
                </View>
                {inf?.sigle ? <Text style={{ fontFamily: F.m, fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.85)' }}>{inf.sigle}</Text> : null}
                {inf?.num_enregistrement && moyen ? <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.7)' }}>N° {inf.num_enregistrement}</Text> : null}
              </View>
            </View>
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {boutonEntete('refresh', refreshData, 'Actualiser')}
            {boutonEntete('person-circle-outline', () => aller(routes['profile']), 'Mon profil')}
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 16, rowGap: 6, marginTop: 16 }}>
          <Text style={{ fontFamily: F.m, fontSize: 14, lineHeight: 19, color: '#FFFFFF' }}>{prenomAdmin ? `Bonjour, ${prenomAdmin}` : 'Bonjour'}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.75)' }}>{aujourdHui.charAt(0).toUpperCase() + aujourdHui.slice(1)}</Text>
          {moyen && inf?.phone ? infoEntete('call-outline', inf.phone) : null}
          {moyen && inf?.email ? infoEntete('mail-outline', inf.email) : null}
        </View>
      </View>
    </View>
  );

  return (
    <>
      <StatusBar barStyle="light-content" backgroundColor={C.vertFonce} />
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: scrollBottomPadding, flexGrow: 1 }}
          refreshControl={<RefreshControl colors={[C.vert]} refreshing={isloading} onRefresh={refreshData} />}
          {...(isWeb && { style: { flex: 1 }, keyboardShouldPersistTaps: 'handled' })}
        >
          {entete}
          <View style={{ width: '100%', maxWidth: 1200 + pad * 2, alignSelf: 'center', paddingHorizontal: pad, marginTop: isLivreur ? 8 : -40 }}>
            {!isLivreur ? (
              <>
                {blocKpis}
                {blocActions}
                <View style={{ flexDirection: large ? 'row' : 'column', gap: 16, marginTop: 18, alignItems: large ? 'flex-start' : 'stretch' }}>
                  <View style={{ flex: large ? 1.6 : undefined, gap: 16, minWidth: 0 }}>
                    {blocTaches}
                    {blocCommandes}
                  </View>
                  <View style={{ flex: large ? 1 : undefined, gap: 16, minWidth: 0 }}>
                    {blocSante}
                    {blocFinances}
                  </View>
                </View>
              </>
            ) : null}
            {blocServices}
          </View>
        </ScrollView>
      </View>
      <DialogBox ref={ref} isOverlayClickClose={false} />
    </>
  );
}
