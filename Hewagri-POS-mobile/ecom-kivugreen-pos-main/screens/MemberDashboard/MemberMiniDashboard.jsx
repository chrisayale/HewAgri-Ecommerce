import * as React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Dimensions,
  ActivityIndicator,
  RefreshControl,
  Image,
  SafeAreaView,
  Modal,
  TextInput,
} from 'react-native';
import { MemberCardPreview, generateMemberCardHTML } from '../../components/MemberCard/MemberCardComponent';
import { Title } from '../../components/Title/Title';
import { routes } from '../../assets/helper/helper.routes';
import { onRunExternalRQST } from '../../services/communications';
import Snackbar from 'react-native-snackbar';
import { MaterialIcons, Ionicons, Entypo, Feather, FontAwesome, AntDesign } from '@expo/vector-icons';
import {
  Colors,
  Spacing,
  BorderRadius,
  Shadows,
  ComponentTokens,
  Layout,
  Typography,
  card,
  cardElevated,
  cardOutlined,
  section,
  sectionTitle,
  sectionSubtitle,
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
  btnPrimary,
  btnPrimaryLg,
  btnGhost,
  btnGhostLg,
  btnOutline,
  btnOutlineLg,
  btnDanger,
  input,
  inputLabel,
  divider,
  avatarMd,
  avatarLg,
  badgePrimary,
  badgeSuccess,
  badgeWarning,
  badgeDanger,
  badgeNeutral,
  text,
} from '../../assets/styles/Styles';
import DialogBox from 'react-native-dialogbox';

export const MemberMiniDashboard = ({ route, navigation }) => {
  const { width: screenWidth } = Dimensions.get('window');
  const isDesktopLayout = screenWidth >= Layout.breakpoints.lg;
  const isTabletLayout = screenWidth >= Layout.breakpoints.md && screenWidth < Layout.breakpoints.lg;
  const isWeb = Platform.OS === 'web';

  const { memberData } = route.params || {};
  const { idcooperative } = global.coopec || {};

  // State
  const [member, setMember] = React.useState(memberData || null);
  const [isLoading, setIsLoading] = React.useState(!memberData);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [kpis, setKpis] = React.useState({
    productions: { total: 0, thisMonth: 0, trend: 'up' },
    ventes: { total: 0, thisMonth: 0, revenue: 0, trend: 'up' },
    creditBalance: { active: 0, pending: 0, totalAmount: 0, dueSoon: 0 },
    approvisionnements: { total: 0, thisMonth: 0, trend: 'up' },
  });
  const [activityFeed, setActivityFeed] = React.useState([]);
  const [alerts, setAlerts] = React.useState([]);
  const [error, setError] = React.useState(null);

  // Coopérative (principale/secondaire) + carte membre PVC - voir
  // /members/:id/profilcooperatif et /cartesmembres/:id/statut (backend).
  const [profilCooperatif, setProfilCooperatif] = React.useState(null);
  const [carteStatut, setCarteStatut] = React.useState(null);
  const [showCardModal, setShowCardModal] = React.useState(false);
  const [cardFace, setCardFace] = React.useState('recto');
  const [cardOrientation, setCardOrientation] = React.useState('horizontal');
  const [showCommanderModal, setShowCommanderModal] = React.useState(false);
  const [devise, setDevise] = React.useState('CDF');
  const [modeNumero, setModeNumero] = React.useState('moi');
  const [numeroAutre, setNumeroAutre] = React.useState('');
  const [isCommanding, setIsCommanding] = React.useState(false);
  const [enAttenteConfirmation, setEnAttenteConfirmation] = React.useState(false);

  const dialogbox = React.useRef(null);

  // Fetch member details if not provided
  const fetchMemberDetails = async (memberId) => {
    try {
      onRunExternalRQST(
        { method: 'GET', url: `/users/user/${memberId}` },
        (err, done) => {
          if (done && done.status === 200) {
            setMember(done.data);
          } else {
            setError('Impossible de charger les informations du membre');
          }
          setIsLoading(false);
        }
      );
    } catch (error) {
      console.error('Error fetching member:', error);
      setError('Erreur lors du chargement du membre');
      setIsLoading(false);
    }
  };

  // Fetch all data in parallel - single API calls per endpoint
  const fetchAllMemberData = async (memberId) => {
    try {
      const [approvisionnementsRes, ventesRes, creditsRes] = await Promise.all([
        new Promise((resolve) => {
          onRunExternalRQST(
            { method: 'GET', url: `/statistiques/approvionnements/bymember/${memberId}` },
            (err, done) => resolve(done)
          );
        }),
        new Promise((resolve) => {
          onRunExternalRQST(
            { method: 'GET', url: `/statistiques/ventes/bymember/${memberId}` },
            (err, done) => resolve(done)
          );
        }),
        new Promise((resolve) => {
          onRunExternalRQST(
            { method: 'GET', url: `/credits/bymember/${memberId}` },
            (err, done) => resolve(done)
          );
        }),
      ]);

      return {
        approvisionnements: approvisionnementsRes?.status === 200 ? approvisionnementsRes.data : null,
        ventes: ventesRes?.status === 200 ? ventesRes.data : null,
        credits: creditsRes?.status === 200 ? creditsRes.data : null,
      };
    } catch (error) {
      console.error('Error fetching member data:', error);
      return { approvisionnements: null, ventes: null, credits: null };
    }
  };

  // Compute KPIs from fetched data
  const computeKPIs = (data) => {
    const { approvisionnements, ventes, credits } = data;

    // Productions KPI (from approvisionnements)
    let productions = { total: 0, thisMonth: 0, trend: 'neutral' };
    if (approvisionnements?.rows) {
      const rows = approvisionnements.rows;
      const total = rows.length;
      const thisMonth = rows.filter(r => {
        const date = new Date(r.createdAt);
        const now = new Date();
        return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
      }).length;
      productions = { total, thisMonth, trend: thisMonth > total / 12 ? 'up' : 'down' };
    }

    // Ventes KPI
    let ventesKPI = { total: 0, thisMonth: 0, revenue: 0, trend: 'neutral' };
    if (ventes?.rows) {
      const rows = ventes.rows;
      const total = rows.length;
      const thisMonth = rows.filter(r => {
        const date = new Date(r.createdAt);
        const now = new Date();
        return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
      }).length;
      const revenue = ventes.valorisation || 0;
      ventesKPI = { total, thisMonth, revenue, trend: thisMonth > total / 12 ? 'up' : 'down' };
    }

    // Credits KPI
    let creditBalance = { active: 0, pending: 0, totalAmount: 0, dueSoon: 0 };
    if (credits?.rows) {
      const rows = credits.rows;
      const active = rows.filter(r => r.status === 1).length;
      const pending = rows.filter(r => r.status === 0).length;
      const totalAmount = rows.reduce((sum, r) => sum + parseFloat(r.montant || 0), 0);
      const dueSoon = rows.filter(r => {
        if (r.status !== 1) return false;
        const created = new Date(r.createdAt);
        const dueDate = new Date(created.getTime() + (r.periode_remboursement || 0) * 30 * 24 * 60 * 60 * 1000);
        const now = new Date();
        const diffDays = Math.ceil((dueDate - now) / (1000 * 60 * 60 * 24));
        return diffDays <= 7 && diffDays >= 0;
      }).length;
      creditBalance = { active, pending, totalAmount, dueSoon };
    }

    // Approvisionnements KPI (same as productions for now)
    const approvisionnementsKPI = { ...productions };

    return { productions, ventes: ventesKPI, creditBalance, approvisionnements: approvisionnementsKPI };
  };

  // Build activity feed from fetched data
  const buildActivityFeed = (data) => {
    const { approvisionnements, ventes, credits } = data;
    const activities = [];

    // Recent productions (from approvisionnements)
    if (approvisionnements?.rows) {
      approvisionnements.rows.slice(0, 5).forEach(r => {
        activities.push({
          id: `prod-${r.id}`,
          type: 'production',
          title: 'Production enregistrée',
          subtitle: r.__tbl_ecom_produit?.produit || 'Produit',
          amount: `${r.qte} ${r.__tbl_ecom_unite?.unity || ''}`,
          date: r.createdAt,
          icon: 'leaf',
          color: Colors.success.main,
        });
      });
    }

    // Recent ventes
    if (ventes?.rows) {
      ventes.rows.slice(0, 5).forEach(r => {
        activities.push({
          id: `vente-${r.id}`,
          type: 'vente',
          title: 'Vente effectuée',
          subtitle: r.__tbl_ecom_produit?.produit || 'Produit',
          amount: `${r.qte} ${r.__tbl_ecom_unite?.unity || ''} • ${r.prix_total}${r.currency}`,
          date: r.createdAt,
          icon: 'cart-arrow-down',
          color: Colors.primary[500],
        });
      });
    }

    // Recent credits
    if (credits?.rows) {
      credits.rows.slice(0, 5).forEach(r => {
        activities.push({
          id: `credit-${r.id}`,
          type: 'credit',
          title: r.type_credit === 'cooperative' ? 'Crédit coopérative' : 'Demande de crédit',
          subtitle: r.motif || 'Sans motif',
          amount: `${r.montant}${r.currency}`,
          date: r.createdAt,
          icon: r.status === 1 ? 'check-circle' : r.status === 2 ? 'close-circle' : 'time',
          color: r.status === 1 ? Colors.success.main : r.status === 2 ? Colors.danger.main : Colors.warning.main,
        });
      });
    }

    // Sort by date descending and limit to 10
    activities.sort((a, b) => new Date(b.date) - new Date(a.date));
    return activities.slice(0, 10);
  };

  // Build alerts from fetched data
  const buildAlerts = (data, activityFeed) => {
    const { credits } = data;
    const newAlerts = [];

    // Check active credits due soon
    if (credits?.rows) {
      credits.rows.forEach(r => {
        if (r.status === 1) {
          const created = new Date(r.createdAt);
          const dueDate = new Date(created.getTime() + (r.periode_remboursement || 0) * 30 * 24 * 60 * 60 * 1000);
          const now = new Date();
          const diffDays = Math.ceil((dueDate - now) / (1000 * 60 * 60 * 24));
          if (diffDays <= 7 && diffDays >= 0) {
            newAlerts.push({
              id: `alert-credit-${r.id}`,
              type: 'credit_due',
              severity: diffDays <= 2 ? 'high' : 'medium',
              title: 'Remboursement de crédit imminent',
              message: `Crédit de ${r.montant}${r.currency} à rembourser dans ${diffDays} jour${diffDays > 1 ? 's' : ''}`,
              action: { label: 'Voir détails', screen: routes['detailscredit'], params: { creditId: r.id } },
            });
          }
        }
      });
    }

    // Check last activity
    const lastActivity = activityFeed[0];
    if (lastActivity) {
      const lastDate = new Date(lastActivity.date);
      const daysSince = Math.ceil((new Date() - lastDate) / (1000 * 60 * 60 * 24));
      if (daysSince > 30) {
        newAlerts.push({
          id: 'alert-inactive',
          type: 'inactive',
          severity: 'low',
          title: 'Membre inactif',
          message: `Aucune activité depuis ${daysSince} jours`,
          action: { label: 'Contacter', screen: null },
        });
      }
    }

    return newAlerts;
  };

  // Load all data
  const loadAllData = React.useCallback(async () => {
    if (!member?.id) return;
    const memberId = member.id;

    setIsLoading(true);
    try {
      // Single API call per endpoint
      const data = await fetchAllMemberData(memberId);

      // Derive KPIs, activity feed, and alerts from the same data
      const kpis = computeKPIs(data);
      const activityFeed = buildActivityFeed(data);
      const alerts = buildAlerts(data, activityFeed);

      setKpis(kpis);
      setActivityFeed(activityFeed);
      setAlerts(alerts);
    } catch (error) {
      console.error('Error loading member dashboard:', error);
    }
    setIsLoading(false);
    setIsRefreshing(false);
  }, [member]);

  // Coopérative active (principale/secondaire) + statut de la carte PVC -
  // isolés de la coopérative de l'appelant côté backend, jamais les
  // données d'une AUTRE coopérative de ce même membre (multi-appartenance).
  const fetchCarteEtCooperative = React.useCallback((memberId) => {
    onRunExternalRQST({ method: 'GET', url: `/members/${memberId}/profilcooperatif` }, (err, done) => {
      if (done && done.status === 200) setProfilCooperatif(done.data);
    });
    onRunExternalRQST({ method: 'GET', url: `/cartesmembres/${memberId}/statut` }, (err, done) => {
      if (done && done.status === 200) setCarteStatut(done.data);
    });
  }, []);

  React.useEffect(() => {
    if (member?.id) fetchCarteEtCooperative(member.id);
  }, [member?.id, fetchCarteEtCooperative]);

  const __onLancerCommandeCarte = () => {
    if (modeNumero === 'autre' && !numeroAutre.trim()) {
      Snackbar.show({ text: 'Précisez le numéro à utiliser pour ce paiement.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor });
      return;
    }
    setIsCommanding(true);
    onRunExternalRQST({
      method: 'POST',
      url: `/cartesmembres/commander`,
      data: { id_membre: member.id, devise, mode_numero: modeNumero, numero_autre: numeroAutre.trim() || undefined }
    }, (err, done) => {
      setIsCommanding(false);
      if (done && done.status === 200) {
        setEnAttenteConfirmation(true);
        Snackbar.show({ text: done?.data?.message || 'Paiement lancé, veuillez valider sur le téléphone concerné.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.successColor });
      } else {
        Snackbar.show({ text: done?.data?.message || 'Erreur lors du lancement du paiement.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor });
      }
    });
  };

  const __onVerifierPaiementCarte = () => {
    onRunExternalRQST({ method: 'GET', url: `/cartesmembres/${member.id}/verifierpaiement` }, (err, done) => {
      if (done && done.status === 200 && done.data?.statut_paiement_carte === 'payee') {
        setEnAttenteConfirmation(false);
        setShowCommanderModal(false);
        fetchCarteEtCooperative(member.id);
        Snackbar.show({ text: 'Carte membre activée (valide 1 an) !', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.successColor });
      } else {
        Snackbar.show({ text: 'Paiement toujours en attente, réessayez dans un instant.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.warningColor || Colors.primary[500] });
      }
    });
  };

  const __onImprimerCarte = async () => {
    if (Platform.OS !== 'web') {
      Snackbar.show({ text: "Impression disponible depuis la version web du POS pour l'instant.", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.primary[500] });
      return;
    }
    const html = await generateMemberCardHTML({
      nom: member.nom, postnom: member.postnom, prenom: member.prenom,
      carte_qr: profilCooperatif?.carte_qr,
      date_achat: carteStatut?.date_achat_carte,
      date_expiration: carteStatut?.date_expiration_carte,
      orientation: cardOrientation,
    });
    const fenetre = window.open('', '_blank');
    if (fenetre) {
      fenetre.document.write(html);
      fenetre.document.close();
    }
  };

  React.useEffect(() => {
    if (member?.id) {
      loadAllData();
    } else if (memberData?.id) {
      setMember(memberData);
      loadAllData();
    } else {
      setIsLoading(false);
      setError('Aucun membre sélectionné');
    }
  }, [member, memberData, loadAllData]);

  const onRefresh = () => {
    setIsRefreshing(true);
    if (member?.id) {
      loadAllData();
    }
  };

  const handleActionPress = (action) => {
    if (action === 'scan_another') {
      navigation.navigate(routes['qrcodemember']);
    } else if (action === 'approvisionnement') {
      navigation.navigate(routes['bonentree'], { preselectedMember: member });
    } else if (action === 'credit_request') {
      navigation.navigate(routes['credit'], { preselectedMember: member });
    } else if (action === 'view_productions') {
      navigation.navigate(routes['detailshistoriques'], { memberId: member.id });
    } else if (action === 'view_ventes') {
      navigation.navigate(routes['commandesdone'], { memberId: member.id });
    } else if (action === 'view_stats') {
      // Navigate to detailed stats screen
      navigation.navigate(routes['memberdetailedstats'], { memberData: member });
    } else if (action === 'depenses_production') {
      navigation.navigate(routes['depensesproduction'], { memberId: member.id });
    } else if (action?.screen) {
      navigation.navigate(action.screen, action.params);
    }
  };

  const formatNumber = (num) => {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
    return num.toString();
  };

  const formatCurrency = (amount, currency = 'CDF') => {
    return `${Number(amount).toLocaleString()} ${currency}`;
  };

  const getTrendIcon = (trend) => {
    if (trend === 'up') return <MaterialIcons name="trending-up" size={16} color={Colors.success.main} />;
    if (trend === 'down') return <MaterialIcons name="trending-down" size={16} color={Colors.danger.main} />;
    return <MaterialIcons name="trending-flat" size={16} color={Colors.greyColor} />;
  };

  const getSeverityColor = (severity) => {
    if (severity === 'high') return Colors.danger.main;
    if (severity === 'medium') return Colors.warning.main;
    return Colors.info.main;
  };

  const getSeverityIcon = (severity) => {
    if (severity === 'high') return <MaterialIcons name="error" size={18} color={Colors.danger.main} />;
    if (severity === 'medium') return <MaterialIcons name="warning" size={18} color={Colors.warning.main} />;
    return <MaterialIcons name="info" size={18} color={Colors.info.main} />;
  };

  // Render loading state
  if (isLoading && !member) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary[500]} />
        <Text style={styles.loadingText}>Chargement du tableau de bord...</Text>
      </View>
    );
  }

  if (error && !member) {
    return (
      <View style={styles.errorContainer}>
        <MaterialIcons name="error-outline" size={48} color={Colors.danger.main} style={{ marginBottom: 16 }} />
        <Text style={styles.errorTitle}>Erreur</Text>
        <Text style={styles.errorMessage}>{error}</Text>
        <TouchableOpacity
          style={[btnPrimary, { marginTop: 20, width: 200 }]}
          onPress={() => navigation.goBack()}
        >
          <Text style={{ color: Colors.whiteColor, fontFamily: Typography.fontFamily.semibold }}>Retour</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!member) {
    return null;
  }

  const fullName = `${member.nom || ''} ${member.postnom || ''} ${member.prenom || ''}`.trim();
  const memberCode = member.__tbl_ecom_hasmember?.carte || member.code || '—';
  const memberSince = member.__tbl_ecom_hasmember?.createdAt || member.createdAt;
  const memberSinceFormatted = memberSince ? new Date(memberSince).toLocaleDateString('fr-FR') : '—';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background.primary }}>
      <Title
        navigation={navigation}
        title={"Tableau de bord membre"}
        subtitle={fullName}
        rightComponent={
          <TouchableOpacity
            onPress={() => navigation.navigate(routes['qrcodemember'])}
            style={styles.headerAction}
          >
            <Ionicons name="qr-code-outline" size={24} color={Colors.primary[500]} />
          </TouchableOpacity>
        }
      />

      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            colors={[Colors.primary[500]]}
            progressViewOffset={isWeb ? 0 : 60}
          />
        }
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Member Header Card */}
        <View style={[cardElevated, styles.memberHeaderCard, isDesktopLayout && styles.memberHeaderCardDesktop]}>
          <View style={styles.memberHeaderTop}>
            <View style={styles.memberAvatarContainer}>
              <View style={[avatarLg, styles.memberAvatar, { backgroundColor: Colors.pInRGBA }]}>
                <Text style={styles.memberAvatarText}>
                  {member.nom?.[0] || 'M'}{member.postnom?.[0] || ''}
                </Text>
              </View>
              {member.typeaccount === 2 && (
                <View style={styles.adminBadge}>
                  <Text style={styles.adminBadgeText}>Admin</Text>
                </View>
              )}
            </View>

            <View style={styles.memberInfo}>
              <Text style={styles.memberName}>{fullName || 'Membre sans nom'}</Text>
              <View style={styles.memberMeta}>
                <View style={styles.metaItem}>
                  <MaterialIcons name="badge" size={14} color={Colors.greyColor} style={{ marginRight: 4 }} />
                  <Text style={styles.metaText}>Carte: {memberCode}</Text>
                </View>
                <View style={styles.metaItem}>
                  <MaterialIcons name="phone" size={14} color={Colors.greyColor} style={{ marginRight: 4 }} />
                  <Text style={styles.metaText}>{member.phone || '—'}</Text>
                </View>
                <View style={styles.metaItem}>
                  <MaterialIcons name="calendar-today" size={14} color={Colors.greyColor} style={{ marginRight: 4 }} />
                  <Text style={styles.metaText}>Membre depuis: {memberSinceFormatted}</Text>
                </View>
                {member.email && (
                  <View style={styles.metaItem}>
                    <MaterialIcons name="email" size={14} color={Colors.greyColor} style={{ marginRight: 4 }} />
                    <Text style={styles.metaText}>{member.email}</Text>
                  </View>
                )}
              </View>
            </View>
          </View>

          {/* Quick Stats Row */}
          <View style={styles.quickStatsRow}>
            <View style={styles.quickStatItem}>
              <Text style={styles.quickStatValue}>{kpis.productions.total}</Text>
              <Text style={styles.quickStatLabel}>Productions</Text>
            </View>
            <View style={[styles.quickStatItem, styles.quickStatDivider]} />
            <View style={styles.quickStatItem}>
              <Text style={styles.quickStatValue}>{kpis.ventes.total}</Text>
              <Text style={styles.quickStatLabel}>Ventes</Text>
            </View>
            <View style={[styles.quickStatItem, styles.quickStatDivider]} />
            <View style={styles.quickStatItem}>
              <Text style={styles.quickStatValue}>{kpis.creditBalance.active}</Text>
              <Text style={styles.quickStatLabel}>Crédits actifs</Text>
            </View>
            <View style={[styles.quickStatItem, styles.quickStatDivider]} />
            <View style={styles.quickStatItem}>
              <Text style={styles.quickStatValue}>{formatCurrency(kpis.creditBalance.totalAmount)}</Text>
              <Text style={styles.quickStatLabel}>Total crédits</Text>
            </View>
          </View>
        </View>

        {/* Coopérative (principale/secondaire) & Carte membre PVC */}
        <View style={[cardElevated, { margin: Spacing.md, padding: Spacing.lg }]}>
          <Text style={styles.sectionTitle}>Coopérative & carte membre</Text>
          {profilCooperatif && (
            <View style={{ marginTop: Spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
                <View style={profilCooperatif.est_principale ? badgeSuccess : badgeNeutral}>
                  <Text style={{ fontFamily: 'mons-b', fontSize: 11 }}>{profilCooperatif.est_principale ? 'Coopérative principale' : 'Coopérative secondaire'}</Text>
                </View>
                <View style={badgePrimary}>
                  <Text style={{ fontFamily: 'mons-b', fontSize: 11 }}>Adhésion: {profilCooperatif.statut_adhesion || '---'}</Text>
                </View>
              </View>
              {profilCooperatif.cooperative_principale && (
                <Text style={{ fontFamily: 'mons', fontSize: 12, color: Colors.greyColor, marginTop: 6 }}>
                  Coopérative principale de ce membre : {profilCooperatif.cooperative_principale.cooperative}
                </Text>
              )}
              {profilCooperatif.a_telephone === false && profilCooperatif.proche && (
                <View style={[badgeWarning, { marginTop: 8, alignSelf: 'flex-start' }]}>
                  <Text style={{ fontFamily: 'mons-b', fontSize: 11 }}>
                    Sans téléphone (via {profilCooperatif.proche.lien || '---'} : {profilCooperatif.proche.nom || '---'} - {profilCooperatif.proche.telephone || '---'})
                  </Text>
                </View>
              )}
            </View>
          )}

          {carteStatut && (
            <View style={{ marginTop: Spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
                <View style={
                  carteStatut.statut_carte === 'active' ? badgeSuccess
                    : carteStatut.statut_carte === 'expiree' ? badgeDanger
                      : badgeWarning
                }>
                  <Text style={{ fontFamily: 'mons-b', fontSize: 11 }}>
                    {carteStatut.statut_carte === 'active' ? 'Carte active' : carteStatut.statut_carte === 'expiree' ? 'Carte expirée' : 'Carte non achetée'}
                  </Text>
                </View>
                {carteStatut.date_expiration_carte && (
                  <Text style={{ fontFamily: 'mons', fontSize: 11, color: Colors.greyColor }}>Exp: {new Date(carteStatut.date_expiration_carte).toLocaleDateString('fr-FR')}</Text>
                )}
              </View>
              <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
                {carteStatut.statut_carte === 'active' && (
                  <TouchableOpacity onPress={() => setShowCardModal(true)} style={[btnOutline, { paddingHorizontal: Spacing.md }]}>
                    <Text style={{ fontFamily: 'mons-b', fontSize: 12, color: Colors.primary[500] }}>Voir la carte</Text>
                  </TouchableOpacity>
                )}
                {carteStatut.peut_commander && (
                  <TouchableOpacity onPress={() => setShowCommanderModal(true)} style={[btnPrimary, { paddingHorizontal: Spacing.md }]}>
                    <Text style={{ fontFamily: 'mons-b', fontSize: 12, color: Colors.whiteColor }}>Commander la carte</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}
        </View>

        {/* KPIs Grid */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Indicateurs clés</Text>
            <Text style={styles.sectionSubtitle}>Vue d'ensemble de l'activité du membre</Text>
          </View>

          <View style={[gridContainer, styles.kpiGrid]}>
            {/* Productions KPI */}
            <View style={[gridItemFull, styles.kpiCard, { borderLeftColor: Colors.success.main }]}>
              <View style={styles.kpiCardHeader}>
                <View style={[badgeSuccess, styles.kpiIconContainer]}>
                  <MaterialIcons name="agriculture" size={20} color={Colors.success.main} />
                </View>
                <View>
                  <Text style={styles.kpiCardTitle}>Productions</Text>
                  <Text style={styles.kpiCardSubtitle}>Total récolté</Text>
                </View>
              </View>
              <View style={styles.kpiCardValue}>
                <Text style={styles.kpiValue}>{formatNumber(kpis.productions.total)}</Text>
                <View style={styles.kpiTrend}>
                  {getTrendIcon(kpis.productions.trend)}
                  <Text style={[styles.kpiTrendText, kpis.productions.trend === 'up' && styles.trendUp, kpis.productions.trend === 'down' && styles.trendDown]}>
                    {kpis.productions.thisMonth} ce mois
                  </Text>
                </View>
              </View>
            </View>

            {/* Ventes KPI */}
            <View style={[gridItemFull, styles.kpiCard, { borderLeftColor: Colors.primary[500] }]}>
              <View style={styles.kpiCardHeader}>
                <View style={[badgePrimary, styles.kpiIconContainer]}>
                  <MaterialIcons name="sell" size={20} color={Colors.primary[500]} />
                </View>
                <View>
                  <Text style={styles.kpiCardTitle}>Ventes</Text>
                  <Text style={styles.kpiCardSubtitle}>Commandes livrées</Text>
                </View>
              </View>
              <View style={styles.kpiCardValue}>
                <Text style={styles.kpiValue}>{formatNumber(kpis.ventes.total)}</Text>
                <View style={styles.kpiTrend}>
                  {getTrendIcon(kpis.ventes.trend)}
                  <Text style={[styles.kpiTrendText, kpis.ventes.trend === 'up' && styles.trendUp, kpis.ventes.trend === 'down' && styles.trendDown]}>
                    {kpis.ventes.thisMonth} ce mois
                  </Text>
                </View>
                <Text style={styles.kpiRevenue}>{formatCurrency(kpis.ventes.revenue)}</Text>
              </View>
            </View>

            {/* Crédits KPI */}
            <View style={[gridItemFull, styles.kpiCard, { borderLeftColor: Colors.warning.main }]}>
              <View style={styles.kpiCardHeader}>
                <View style={[badgeWarning, styles.kpiIconContainer]}>
                  <MaterialIcons name="account-balance" size={20} color={Colors.warning.main} />
                </View>
                <View>
                  <Text style={styles.kpiCardTitle}>Crédits</Text>
                  <Text style={styles.kpiCardSubtitle}>Solde & échéances</Text>
                </View>
              </View>
              <View style={styles.kpiCardValue}>
                <Text style={styles.kpiValue}>{kpis.creditBalance.active} actifs</Text>
                <View style={styles.creditDetails}>
                  <View style={styles.creditDetailItem}>
                    <Text style={styles.creditDetailLabel}>En attente</Text>
                    <Text style={styles.creditDetailValue}>{kpis.creditBalance.pending}</Text>
                  </View>
                  <View style={styles.creditDetailItem}>
                    <Text style={styles.creditDetailLabel}>À échéance (7j)</Text>
                    <Text style={[styles.creditDetailValue, kpis.creditBalance.dueSoon > 0 && styles.dueSoonAlert]}>
                      {kpis.creditBalance.dueSoon}
                    </Text>
                  </View>
                </View>
                <Text style={styles.kpiRevenue}>Total: {formatCurrency(kpis.creditBalance.totalAmount)}</Text>
              </View>
            </View>

            {/* Approvisionnements KPI */}
            <View style={[gridItemFull, styles.kpiCard, { borderLeftColor: Colors.info.main }]}>
              <View style={styles.kpiCardHeader}>
                <View style={{ ...badgePrimary, backgroundColor: Colors.info.light, ...styles.kpiIconContainer }}>
                  <MaterialIcons name="inventory" size={20} color={Colors.info.main} />
                </View>
                <View>
                  <Text style={styles.kpiCardTitle}>Approvisionnements</Text>
                  <Text style={styles.kpiCardSubtitle}>Stocks reçus</Text>
                </View>
              </View>
              <View style={styles.kpiCardValue}>
                <Text style={styles.kpiValue}>{formatNumber(kpis.approvisionnements.total)}</Text>
                <View style={styles.kpiTrend}>
                  {getTrendIcon(kpis.approvisionnements.trend)}
                  <Text style={[styles.kpiTrendText, kpis.approvisionnements.trend === 'up' && styles.trendUp, kpis.approvisionnements.trend === 'down' && styles.trendDown]}>
                    {kpis.approvisionnements.thisMonth} ce mois
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Actions rapides</Text>
            <Text style={styles.sectionSubtitle}>Opérations courantes pour ce membre</Text>
          </View>

          <View style={[gridContainer, styles.actionGrid]}>
            {[
              { id: 'approvisionnement', icon: 'archive', label: 'Approvisionnement', color: Colors.primary[500], bgColor: Colors.primary[50] },
              { id: 'credit_request', icon: 'account-balance-wallet', label: 'Demande de crédit', color: Colors.warning.main, bgColor: '#FFF8E1' },
              { id: 'view_productions', icon: 'visibility', label: 'Voir productions', color: Colors.success.main, bgColor: Colors.success.main + '15' },
              { id: 'view_ventes', icon: 'shopping-cart', label: 'Voir ventes', color: Colors.info.main, bgColor: Colors.info.main + '15' },
              { id: 'view_stats', icon: 'analytics', label: 'Voir statistiques', color: Colors.secondaryColor, bgColor: Colors.secondaryColor + '15' },
              { id: 'depenses_production', icon: 'receipt-long', label: 'Dépenses & cash flow', color: Colors.danger.main, bgColor: Colors.danger.main + '15' },
            ].map((action, index) => (
              <TouchableOpacity
                key={action.id}
                onPress={() => handleActionPress(action.id)}
                activeOpacity={0.85}
                style={[styles.actionCard, { backgroundColor: action.bgColor, borderColor: action.color + '40' }]}
              >
                <View style={[styles.actionIconContainer, { backgroundColor: action.color + '20' }]}>
                  <MaterialIcons name={action.icon} size={24} color={action.color} />
                </View>
                <Text style={[styles.actionLabel, { color: action.color }]}>{action.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Alerts Section */}
        {alerts.length > 0 && (
          <View style={styles.sectionContainer}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Alertes</Text>
              <Text style={styles.sectionSubtitle}>{alerts.length} alerte{alerts.length > 1 ? 's' : ''} active{alerts.length > 1 ? 's' : ''}</Text>
            </View>

            <View style={styles.alertsList}>
              {alerts.map((alert) => (
                <TouchableOpacity
                  key={alert.id}
                  onPress={() => handleActionPress(alert.action)}
                  activeOpacity={0.85}
                  style={[styles.alertCard, { borderLeftColor: getSeverityColor(alert.severity) }]}
                >
                  <View style={styles.alertCardContent}>
                    <View style={styles.alertIconContainer}>
                      {getSeverityIcon(alert.severity)}
                    </View>
                    <View style={styles.alertTextContent}>
                      <Text style={styles.alertTitle}>{alert.title}</Text>
                      <Text style={styles.alertMessage}>{alert.message}</Text>
                    </View>
                    {alert.action && (
                      <Ionicons name="chevron-forward-outline" size={20} color={Colors.greyColor} />
                    )}
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* Activity Feed */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Activité récente</Text>
            <Text style={styles.sectionSubtitle}>Dernières opérations du membre</Text>
          </View>

          {activityFeed.length === 0 ? (
            <View style={[cardOutlined, styles.emptyActivity]}>
              <MaterialIcons name="history" size={32} color={Colors.greyColor} style={{ marginBottom: 12 }} />
              <Text style={styles.emptyActivityTitle}>Aucune activité récente</Text>
              <Text style={styles.emptyActivityText}>
                Les activités apparaîtront ici au fur et à mesure des opérations
              </Text>
            </View>
          ) : (
            <View style={styles.activityList}>
              {activityFeed.map((activity, index) => (
                <View key={activity.id} style={[styles.activityItem, index === activityFeed.length - 1 && styles.activityItemLast]}>
                  <View style={[styles.activityIconContainer, { backgroundColor: activity.color + '15' }]}>
                    <MaterialIcons name={activity.icon} size={20} color={activity.color} />
                  </View>
                  <View style={styles.activityContent}>
                    <View style={styles.activityHeader}>
                      <Text style={styles.activityTitle}>{activity.title}</Text>
                      <Text style={styles.activityTime}>
                        {new Date(activity.date).toLocaleString('fr-FR', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </Text>
                    </View>
                    <Text style={styles.activitySubtitle}>{activity.subtitle}</Text>
                    <Text style={[styles.activityAmount, { color: activity.color }]}>{activity.amount}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Scan Another Card Button */}
        <View style={styles.scanAnotherContainer}>
          <TouchableOpacity
            onPress={() => handleActionPress('scan_another')}
            style={styles.scanAnotherButton}
            activeOpacity={0.9}
          >
            <Ionicons name="qr-code-outline" size={22} color={Colors.whiteColor} style={{ marginRight: 10 }} />
            <Text style={styles.scanAnotherText}>Scanner une autre carte membre</Text>
          </TouchableOpacity>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Aperçu carte membre - recto/verso, vertical/horizontal + impression */}
      <Modal visible={showCardModal} transparent animationType="slide" onRequestClose={() => setShowCardModal(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' }}>
          <View style={{ backgroundColor: Colors.whiteColor, borderRadius: 16, padding: Spacing.lg, width: '92%', maxWidth: 420, alignItems: 'center' }}>
            <MemberCardPreview
              member={member}
              carteInfo={{ carte_qr: profilCooperatif?.carte_qr, date_achat_carte: carteStatut?.date_achat_carte, date_expiration_carte: carteStatut?.date_expiration_carte }}
              orientation={cardOrientation}
              face={cardFace}
              onToggleFace={() => setCardFace(cardFace === 'recto' ? 'verso' : 'recto')}
              onToggleOrientation={() => setCardOrientation(cardOrientation === 'horizontal' ? 'vertical' : 'horizontal')}
            />
            <TouchableOpacity onPress={__onImprimerCarte} style={[btnPrimaryLg, { marginTop: Spacing.lg, width: '100%' }]}>
              <Text style={{ fontFamily: 'mons-b', color: Colors.whiteColor }}>Imprimer la carte</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setShowCardModal(false)} style={{ marginTop: Spacing.sm }}>
              <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor }}>Fermer</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Commande de carte - devise CDF/USD + mon numéro / autre numéro + FlexPay */}
      <Modal visible={showCommanderModal} transparent animationType="slide" onRequestClose={() => setShowCommanderModal(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' }}>
          <View style={{ backgroundColor: Colors.whiteColor, borderRadius: 16, padding: Spacing.lg, width: '92%', maxWidth: 420 }}>
            <Text style={{ fontFamily: 'mons-b', fontSize: 16, marginBottom: Spacing.sm }}>Commander la carte membre</Text>
            <Text style={{ fontFamily: 'mons', fontSize: 12, color: Colors.greyColor, marginBottom: Spacing.md }}>
              Prix : {carteStatut?.prix?.CDF?.montant} CDF (≈ {carteStatut?.prix?.USD?.montant} USD) - validité 1 an à partir de la date d'achat.
            </Text>

            <Text style={{ fontFamily: 'mons-b', fontSize: 13, marginBottom: 6 }}>Devise</Text>
            <View style={{ flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.md }}>
              {['CDF', 'USD'].map((d) => (
                <TouchableOpacity key={d} onPress={() => setDevise(d)} style={[devise === d ? btnPrimary : btnOutline, { flex: 1 }]}>
                  <Text style={{ fontFamily: 'mons-b', color: devise === d ? Colors.whiteColor : Colors.primary[500], textAlign: 'center' }}>{d}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={{ fontFamily: 'mons-b', fontSize: 13, marginBottom: 6 }}>Numéro à débiter</Text>
            <View style={{ flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.sm }}>
              <TouchableOpacity onPress={() => setModeNumero('moi')} style={[modeNumero === 'moi' ? btnPrimary : btnOutline, { flex: 1 }]}>
                <Text style={{ fontFamily: 'mons-b', color: modeNumero === 'moi' ? Colors.whiteColor : Colors.primary[500], textAlign: 'center' }}>Mon numéro</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setModeNumero('autre')} style={[modeNumero === 'autre' ? btnPrimary : btnOutline, { flex: 1 }]}>
                <Text style={{ fontFamily: 'mons-b', color: modeNumero === 'autre' ? Colors.whiteColor : Colors.primary[500], textAlign: 'center' }}>Autre numéro</Text>
              </TouchableOpacity>
            </View>
            {modeNumero === 'autre' && (
              <TextInput
                placeholder="ex: +243800000000"
                value={numeroAutre}
                onChangeText={setNumeroAutre}
                keyboardType="phone-pad"
                style={{ borderColor: Colors.primary[500], borderWidth: 1, borderRadius: 8, padding: Spacing.sm, marginBottom: Spacing.md }}
              />
            )}

            {!enAttenteConfirmation ? (
              <TouchableOpacity onPress={__onLancerCommandeCarte} disabled={isCommanding} style={[btnPrimaryLg, { marginTop: Spacing.sm }]}>
                {isCommanding ? <ActivityIndicator color={Colors.whiteColor} /> : <Text style={{ fontFamily: 'mons-b', color: Colors.whiteColor }}>Lancer le paiement FlexPay</Text>}
              </TouchableOpacity>
            ) : (
              <>
                <Text style={{ fontFamily: 'mons', fontSize: 12, color: Colors.greyColor, marginBottom: Spacing.sm, textAlign: 'center' }}>
                  En attente de confirmation du paiement...
                </Text>
                <TouchableOpacity onPress={__onVerifierPaiementCarte} style={[btnPrimaryLg]}>
                  <Text style={{ fontFamily: 'mons-b', color: Colors.whiteColor }}>Vérifier le paiement</Text>
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity onPress={() => { setShowCommanderModal(false); setEnAttenteConfirmation(false); }} style={{ marginTop: Spacing.sm }}>
              <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, textAlign: 'center' }}>Fermer</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <DialogBox ref={dialogbox} isOverlayClickClose={false} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background.primary,
    padding: Spacing.xl,
  },
  loadingText: {
    marginTop: Spacing.md,
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background.primary,
    padding: Spacing.xl,
  },
  errorTitle: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.xl,
    color: Colors.text.primary,
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  errorMessage: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  headerAction: {
    padding: Spacing.sm,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  memberHeaderCard: {
    marginBottom: Spacing.lg,
    padding: Spacing.lg,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
  },
  memberHeaderCardDesktop: {
    maxWidth: Layout.container.lg,
    alignSelf: 'center',
  },
  memberHeaderTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  memberAvatarContainer: {
    position: 'relative',
  },
  memberAvatar: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  memberAvatarText: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize['2xl'],
    color: Colors.primary[500],
  },
  adminBadge: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    backgroundColor: Colors.warning.main,
    borderRadius: BorderRadius.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 2,
    borderColor: Colors.background.primary,
  },
  adminBadgeText: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: 10,
    color: Colors.whiteColor,
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.xl,
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  memberMeta: {
    gap: Spacing.xs,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
    color: Colors.text.secondary,
  },
  quickStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border.light,
  },
  quickStatItem: {
    flex: 1,
    alignItems: 'center',
  },
  quickStatDivider: {
    borderRightWidth: 1,
    borderRightColor: Colors.border.light,
  },
  quickStatValue: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize['2xl'],
    color: Colors.primary[500],
    marginBottom: 2,
  },
  quickStatLabel: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.tertiary,
    textAlign: 'center',
  },
  sectionContainer: {
    marginBottom: Spacing.xl,
    backgroundColor: Colors.surface.primary,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    ...Shadows.shadow.sm,
  },
  sectionHeader: {
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.lg,
    color: Colors.text.primary,
    marginBottom: Spacing.xs,
  },
  sectionSubtitle: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
    color: Colors.text.tertiary,
  },
  kpiGrid: {
    gap: Spacing.md,
  },
  kpiCard: {
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderLeftWidth: 4,
    backgroundColor: Colors.surface.primary,
    borderWidth: 1,
    borderColor: Colors.border.light,
    ...Shadows.shadow.xs,
  },
  kpiCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  kpiIconContainer: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  kpiCardTitle: {
    fontFamily: Typography.fontFamily.semibold,
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
  },
  kpiCardSubtitle: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.tertiary,
  },
  kpiCardValue: {
    gap: Spacing.xs,
  },
  kpiValue: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize['2xl'],
    color: Colors.text.primary,
  },
  kpiTrend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  kpiTrendText: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.xs,
  },
  trendUp: {
    color: Colors.success.main,
  },
  trendDown: {
    color: Colors.danger.main,
  },
  kpiRevenue: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.sm,
    color: Colors.text.secondary,
    marginTop: Spacing.xs,
  },
  creditDetails: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  creditDetailItem: {
    flex: 1,
    alignItems: 'center',
    padding: Spacing.sm,
    backgroundColor: Colors.neutral[50],
    borderRadius: BorderRadius.md,
  },
  creditDetailLabel: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.tertiary,
    marginBottom: 2,
  },
  creditDetailValue: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
  },
  dueSoonAlert: {
    color: Colors.danger.main,
  },
  actionGrid: {
    gap: Spacing.md,
  },
  actionCard: {
    aspectRatio: 1,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    ...Shadows.shadow.xs,
  },
  actionIconContainer: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.full,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionLabel: {
    fontFamily: Typography.fontFamily.semibold,
    fontSize: Typography.fontSize.sm,
    textAlign: 'center',
  },
  alertsList: {
    gap: Spacing.sm,
  },
  alertCard: {
    borderRadius: BorderRadius.md,
    borderLeftWidth: 4,
    backgroundColor: Colors.surface.primary,
    borderWidth: 1,
    borderColor: Colors.border.light,
    ...Shadows.shadow.xs,
  },
  alertCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    gap: Spacing.md,
  },
  alertIconContainer: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.neutral[100],
    justifyContent: 'center',
    alignItems: 'center',
  },
  alertTextContent: {
    flex: 1,
    gap: 2,
  },
  alertTitle: {
    fontFamily: Typography.fontFamily.semibold,
    fontSize: Typography.fontSize.sm,
    color: Colors.text.primary,
  },
  alertMessage: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.secondary,
  },
  activityList: {
    gap: 0,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border.light,
  },
  activityItemLast: {
    borderBottomWidth: 0,
  },
  activityIconContainer: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.full,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  activityContent: {
    flex: 1,
    gap: 4,
  },
  activityHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  activityTitle: {
    fontFamily: Typography.fontFamily.semibold,
    fontSize: Typography.fontSize.sm,
    color: Colors.text.primary,
  },
  activityTime: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.tertiary,
  },
  activitySubtitle: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.secondary,
  },
  activityAmount: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.sm,
  },
  emptyActivity: {
    padding: Spacing.xl,
    alignItems: 'center',
    borderRadius: BorderRadius.lg,
  },
  emptyActivityTitle: {
    fontFamily: Typography.fontFamily.semibold,
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    marginBottom: Spacing.xs,
  },
  emptyActivityText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
    color: Colors.text.tertiary,
    textAlign: 'center',
  },
  scanAnotherContainer: {
    paddingHorizontal: Spacing.md,
    marginTop: Spacing.lg,
  },
  scanAnotherButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary[500],
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    ...Shadows.shadow.md,
  },
  scanAnotherText: {
    fontFamily: Typography.fontFamily.semibold,
    fontSize: Typography.fontSize.md,
    color: Colors.whiteColor,
  },
});

export default MemberMiniDashboard;