import * as React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Platform,
  Dimensions,
  ActivityIndicator,
  RefreshControl,
  SafeAreaView,
} from 'react-native';
import { Title } from '../../components/Title/Title';
import { onRunExternalRQST } from '../../services/communications';
import { MaterialIcons } from '@expo/vector-icons';
import {
  Colors,
  Spacing,
  BorderRadius,
  Typography,
  cardElevated,
  cardOutlined,
  gridContainer,
  gridItemFull,
  badgePrimary,
  badgeSuccess,
  badgeWarning,
  avatarLg,
} from '../../assets/styles/Styles';

export const MemberDetailedStats = ({ route, navigation }) => {
  const { width: screenWidth } = Dimensions.get('window');
  const isDesktopLayout = screenWidth >= 1024;
  const isWeb = Platform.OS === 'web';

  const { memberData } = route.params || {};

  // State
  const [member, setMember] = React.useState(memberData || null);
  const [isLoading, setIsLoading] = React.useState(!memberData);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [productionsData, setProductionsData] = React.useState({ rows: [], total: 0, thisMonth: 0 });
  const [ventesData, setVentesData] = React.useState({ rows: [], total: 0, thisMonth: 0, valorisation: 0 });
  const [creditsData, setCreditsData] = React.useState({ rows: [], active: 0, pending: 0, totalAmount: 0 });
  const [error, setError] = React.useState(null);

  // Fetch all detailed data
  const fetchAllDetailedData = React.useCallback(async (memberId) => {
    try {
      const [productionsRes, ventesRes, creditsRes] = await Promise.all([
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

      // Process productions
      if (productionsRes?.status === 200) {
        const { rows } = productionsRes.data;
        const total = rows.length;
        const thisMonth = rows.filter(r => {
          const date = new Date(r.createdAt);
          const now = new Date();
          return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
        }).length;
        setProductionsData({ rows, total, thisMonth });
      }

      // Process ventes
      if (ventesRes?.status === 200) {
        const { rows, valorisation } = ventesRes.data;
        const total = rows.length;
        const thisMonth = rows.filter(r => {
          const date = new Date(r.createdAt);
          const now = new Date();
          return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
        }).length;
        setVentesData({ rows, total, thisMonth, valorisation: valorisation || 0 });
      }

      // Process credits
      if (creditsRes?.status === 200) {
        const { rows } = creditsRes.data;
        const active = rows.filter(r => r.status === 1).length;
        const pending = rows.filter(r => r.status === 0).length;
        const totalAmount = rows.reduce((sum, r) => sum + parseFloat(r.montant || 0), 0);
        setCreditsData({ rows, active, pending, totalAmount });
      }

      setIsLoading(false);
      setIsRefreshing(false);
    } catch (error) {
      console.error('Error fetching detailed stats:', error);
      setError('Erreur lors du chargement des statistiques détaillées');
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  // Load data on mount
  React.useEffect(() => {
    if (member?.id) {
      fetchAllDetailedData(member.id);
    } else if (memberData?.id) {
      setMember(memberData);
      fetchAllDetailedData(memberData.id);
    } else {
      setIsLoading(false);
      setError('Aucun membre sélectionné');
    }
  }, [member, memberData, fetchAllDetailedData]);

  const onRefresh = () => {
    setIsRefreshing(true);
    if (member?.id) {
      fetchAllDetailedData(member.id);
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

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Render loading state
  if (isLoading && !member) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary[500]} />
        <Text style={styles.loadingText}>Chargement des statistiques...</Text>
      </View>
    );
  }

  if (error && !member) {
    return (
      <View style={styles.errorContainer}>
        <MaterialIcons name="error-outline" size={48} color={Colors.danger.main} style={{ marginBottom: 16 }} />
        <Text style={styles.errorTitle}>Erreur</Text>
        <Text style={styles.errorMessage}>{error}</Text>
      </View>
    );
  }

  if (!member) {
    return null;
  }

  const fullName = `${member.nom || ''} ${member.postnom || ''} ${member.prenom || ''}`.trim();
  const memberCode = member.__tbl_ecom_hasmember?.carte || member.code || '—';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background.primary }}>
      <Title
        navigation={navigation}
        title={"Statistiques détaillées"}
        subtitle={fullName}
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
            </View>

            <View style={styles.memberInfo}>
              <Text style={styles.memberName}>{fullName || 'Membre sans nom'}</Text>
              <View style={styles.memberMeta}>
                <View style={styles.metaItem}>
                  <MaterialIcons name="badge" size={14} color={Colors.greyColor} style={{ marginRight: 4 }} />
                  <Text style={styles.metaText}>Carte: {memberCode}</Text>
                </View>
                <View style={styles.metaItem}>
                  <MaterialIcons name="calendar-today" size={14} color={Colors.greyColor} style={{ marginRight: 4 }} />
                  <Text style={styles.metaText}>Membre depuis: {formatDate(member.__tbl_ecom_hasmember?.createdAt || member.createdAt)}</Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* Summary Cards */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Résumé global</Text>
            <Text style={styles.sectionSubtitle}>Vue d'ensemble consolidée</Text>
          </View>

          <View style={[gridContainer, styles.summaryGrid]}>
            <View style={[gridItemFull, styles.summaryCard, { borderLeftColor: Colors.success.main }]}>
              <View style={styles.summaryCardHeader}>
                <View style={[badgeSuccess, styles.summaryIconContainer]}>
                  <MaterialIcons name="agriculture" size={22} color={Colors.success.main} />
                </View>
                <View>
                  <Text style={styles.summaryCardTitle}>Productions</Text>
                  <Text style={styles.summaryCardSubtitle}>Total récolté</Text>
                </View>
              </View>
              <View style={styles.summaryCardValue}>
                <Text style={styles.summaryValue}>{formatNumber(productionsData.total)}</Text>
                <Text style={styles.summarySubValue}>{productionsData.thisMonth} ce mois-ci</Text>
              </View>
            </View>

            <View style={[gridItemFull, styles.summaryCard, { borderLeftColor: Colors.primary[500] }]}>
              <View style={styles.summaryCardHeader}>
                <View style={[badgePrimary, styles.summaryIconContainer]}>
                  <MaterialIcons name="sell" size={22} color={Colors.primary[500]} />
                </View>
                <View>
                  <Text style={styles.summaryCardTitle}>Ventes</Text>
                  <Text style={styles.summaryCardSubtitle}>Commandes livrées</Text>
                </View>
              </View>
              <View style={styles.summaryCardValue}>
                <Text style={styles.summaryValue}>{formatNumber(ventesData.total)}</Text>
                <Text style={styles.summarySubValue}>{ventesData.thisMonth} ce mois-ci</Text>
                <Text style={styles.summaryRevenue}>{formatCurrency(ventesData.valorisation)}</Text>
              </View>
            </View>

            <View style={[gridItemFull, styles.summaryCard, { borderLeftColor: Colors.warning.main }]}>
              <View style={styles.summaryCardHeader}>
                <View style={[badgeWarning, styles.summaryIconContainer]}>
                  <MaterialIcons name="account-balance" size={22} color={Colors.warning.main} />
                </View>
                <View>
                  <Text style={styles.summaryCardTitle}>Crédits</Text>
                  <Text style={styles.summaryCardSubtitle}>Solde & demandes</Text>
                </View>
              </View>
              <View style={styles.summaryCardValue}>
                <Text style={styles.summaryValue}>{creditsData.active} actifs • {creditsData.pending} en attente</Text>
                <Text style={styles.summaryRevenue}>Total: {formatCurrency(creditsData.totalAmount)}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Productions Details */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Productions détaillées</Text>
            <Text style={styles.sectionSubtitle}>{productionsData.total} entrée{productionsData.total > 1 ? 's' : ''} au total</Text>
          </View>

          {productionsData.rows.length === 0 ? (
            <View style={[cardOutlined, styles.emptySection]}>
              <MaterialIcons name="agriculture" size={32} color={Colors.greyColor} style={{ marginBottom: 12 }} />
              <Text style={styles.emptyTitle}>Aucune production</Text>
              <Text style={styles.emptyText}>Aucune production enregistrée pour ce membre</Text>
            </View>
          ) : (
            <View style={styles.detailsList}>
              {productionsData.rows.map((item, index) => (
                <View key={item.id || index} style={[styles.detailItem, index === productionsData.rows.length - 1 && styles.detailItemLast]}>
                  <View style={styles.detailLeft}>
                    <View style={[styles.detailIconContainer, { backgroundColor: Colors.success.main + '15' }]}>
                      <MaterialIcons name="leaf" size={20} color={Colors.success.main} />
                    </View>
                    <View style={styles.detailText}>
                      <Text style={styles.detailTitle}>{item.__tbl_ecom_produit?.produit || 'Produit'}</Text>
                      <Text style={styles.detailSubtitle}>
                        {item.__tbl_ecom_hasmember ? `${item.__tbl_ecom_hasmember.nom} ${item.__tbl_ecom_hasmember.postnom}` : 'Membre'}
                        • {formatDate(item.createdAt)}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.detailRight}>
                    <Text style={styles.detailAmount}>
                      {item.qte} {item.__tbl_ecom_unite?.unity || ''}
                    </Text>
                    <Text style={styles.detailDate}>{formatDate(item.createdAt)}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Ventes Details */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Ventes détaillées</Text>
            <Text style={styles.sectionSubtitle}>{ventesData.total} vente{ventesData.total > 1 ? 's' : ''} au total</Text>
          </View>

          {ventesData.rows.length === 0 ? (
            <View style={[cardOutlined, styles.emptySection]}>
              <MaterialIcons name="sell" size={32} color={Colors.greyColor} style={{ marginBottom: 12 }} />
              <Text style={styles.emptyTitle}>Aucune vente</Text>
              <Text style={styles.emptyText}>Aucune vente enregistrée pour ce membre</Text>
            </View>
          ) : (
            <View style={styles.detailsList}>
              {ventesData.rows.map((item, index) => (
                <View key={item.id || index} style={[styles.detailItem, index === ventesData.rows.length - 1 && styles.detailItemLast]}>
                  <View style={styles.detailLeft}>
                    <View style={[styles.detailIconContainer, { backgroundColor: Colors.primary[500] + '15' }]}>
                      <MaterialIcons name="shopping-cart" size={20} color={Colors.primary[500]} />
                    </View>
                    <View style={styles.detailText}>
                      <Text style={styles.detailTitle}>{item.__tbl_ecom_produit?.produit || 'Produit'}</Text>
                      <Text style={styles.detailSubtitle}>
                        {item.__tbl_ecom_hasmember ? `${item.__tbl_ecom_hasmember.nom} ${item.__tbl_ecom_hasmember.postnom}` : 'Membre'}
                        • {formatDate(item.createdAt)}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.detailRight}>
                    <Text style={styles.detailAmount}>
                      {item.qte} {item.__tbl_ecom_unite?.unity || ''} • {formatCurrency(item.prix_total, item.currency)}
                    </Text>
                    <Text style={styles.detailDate}>{formatDate(item.createdAt)}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Credits Details */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Crédits détaillés</Text>
            <Text style={styles.sectionSubtitle}>{creditsData.rows.length} crédit{creditsData.rows.length > 1 ? 's' : ''} au total</Text>
          </View>

          {creditsData.rows.length === 0 ? (
            <View style={[cardOutlined, styles.emptySection]}>
              <MaterialIcons name="account-balance" size={32} color={Colors.greyColor} style={{ marginBottom: 12 }} />
              <Text style={styles.emptyTitle}>Aucun crédit</Text>
              <Text style={styles.emptyText}>Aucune demande de crédit pour ce membre</Text>
            </View>
          ) : (
            <View style={styles.detailsList}>
              {creditsData.rows.map((item, index) => (
                <View key={item.id || index} style={[styles.detailItem, index === creditsData.rows.length - 1 && styles.detailItemLast]}>
                  <View style={styles.detailLeft}>
                    <View style={[styles.detailIconContainer, { backgroundColor: getCreditStatusColor(item.status) + '15' }]}>
                      <MaterialIcons name={getCreditStatusIcon(item.status)} size={20} color={getCreditStatusColor(item.status)} />
                    </View>
                    <View style={styles.detailText}>
                      <Text style={styles.detailTitle}>
                        {item.type_credit === 'cooperative' ? 'Crédit coopérative' : 'Demande de crédit membre'}
                      </Text>
                      <Text style={styles.detailSubtitle}>
                        {item.motif || 'Sans motif'} • {formatDate(item.createdAt)}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.detailRight}>
                    <Text style={[styles.detailAmount, { color: getCreditStatusColor(item.status) }]}>
                      {formatCurrency(item.montant, item.currency)}
                    </Text>
                    <View style={styles.statusBadge}>
                      <Text style={[styles.statusBadgeText, { color: getCreditStatusColor(item.status) }]}>
                        {getCreditStatusLabel(item.status)}
                      </Text>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
};

const getCreditStatusColor = (status) => {
  if (status === 1) return Colors.success.main;
  if (status === 2) return Colors.danger.main;
  return Colors.warning.main;
};

const getCreditStatusIcon = (status) => {
  if (status === 1) return 'check-circle';
  if (status === 2) return 'close-circle';
  return 'time';
};

const getCreditStatusLabel = (status) => {
  if (status === 1) return 'Validé';
  if (status === 2) return 'Rejeté';
  return 'En attente';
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
    maxWidth: 800,
    alignSelf: 'center',
  },
  memberHeaderTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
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
  sectionContainer: {
    marginBottom: Spacing.lg,
  },
  sectionHeader: {
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.lg,
    color: Colors.text.primary,
    marginBottom: 2,
  },
  sectionSubtitle: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
    color: Colors.text.secondary,
  },
  summaryGrid: {
    gap: Spacing.md,
  },
  summaryCard: {
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderLeftWidth: 4,
    backgroundColor: Colors.background.card,
    minWidth: 200,
    flex: 1,
  },
  summaryCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  summaryIconContainer: {
    padding: Spacing.xs,
  },
  summaryCardTitle: {
    fontFamily: Typography.fontFamily.semibold,
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
  },
  summaryCardSubtitle: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.secondary,
  },
  summaryCardValue: {
    gap: 4,
  },
  summaryValue: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize['2xl'],
    color: Colors.text.primary,
  },
  summarySubValue: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
    color: Colors.text.secondary,
  },
  summaryRevenue: {
    fontFamily: Typography.fontFamily.semibold,
    fontSize: Typography.fontSize.md,
    color: Colors.primary[500],
    marginTop: Spacing.xs,
  },
  detailsList: {
    gap: 0,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border.light,
    backgroundColor: Colors.background.card,
  },
  detailItemLast: {
    borderBottomWidth: 0,
    borderRadius: BorderRadius.lg,
  },
  detailLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    flex: 1,
    minWidth: 0,
  },
  detailIconContainer: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailText: {
    flex: 1,
    minWidth: 0,
  },
  detailTitle: {
    fontFamily: Typography.fontFamily.semibold,
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
    marginBottom: 2,
  },
  detailSubtitle: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.secondary,
  },
  detailRight: {
    alignItems: 'flex-end',
    gap: Spacing.xs,
    paddingLeft: Spacing.md,
  },
  detailAmount: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
  },
  detailDate: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.secondary,
  },
  statusBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontFamily: Typography.fontFamily.semibold,
    fontSize: Typography.fontSize.xs,
  },
  emptySection: {
    padding: Spacing.xl,
    alignItems: 'center',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border.light,
  },
  emptyTitle: {
    fontFamily: Typography.fontFamily.semibold,
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
    marginBottom: Spacing.xs,
  },
  emptyText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
    color: Colors.text.secondary,
    textAlign: 'center',
  },
});

export default MemberDetailedStats;