import * as React from 'react';
import { StatusBar, View, Text, Animated, TouchableHighlight, Modal, TextInput, Keyboard, RefreshControl, FlatList, Platform, StyleSheet, Dimensions } from 'react-native';
import { Colors } from '../../assets/colors/Colors';
import { Dims } from '../../assets/dimensions/Dimemensions';
import { AntDesign, Entypo, Ionicons, Feather, MaterialIcons, MaterialCommunityIcons, FontAwesome6 } from '@expo/vector-icons';
import DialogBox from 'react-native-dialogbox';
import { routes } from '../../assets/helper/helper.routes';
import Snackbar from 'react-native-snackbar';
import { onRunExternalRQST } from '../../services/communications';
import { appname, endpoint } from '../../assets/configs/configs';
import { now, renderState, formatDate } from '../../assets/helper/helper.all';
import { EmptyList } from '../../components/Emptylist/com.emptylist';

const ITEM_HEIGHT = 50;
const { width: screenWidth } = Dimensions.get('window');
const isWeb = Platform.OS === 'web';

// Responsive breakpoints
const MAX_CONTENT_WIDTH = 960;
const CARD_HORIZONTAL_PADDING = isWeb ? 24 : 16;
const CONTENT_MAX_WIDTH = isWeb ? MAX_CONTENT_WIDTH : '100%';

// Colors alias for stylesheet (module scope)
const Consts = Colors;

export const HomeLivreurScreen = ({ navigation }) => {

    const ref = React.useRef(null);
    const [list, setlist] = React.useState([]);
    const [grps, setgroupes] = React.useState({});
    const [isloading, setisloading] = React.useState(false)
    const [state, setstate] = React.useState(2);

    const keyExtractor = React.useCallback(item => item.id, []);
    const getItemLayout = React.useCallback((data, index) => (
        { length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index }
    ), []);

    const __ = async () => {
        setisloading(true)
        onRunExternalRQST({
            method: "GET",
            url: `/commandes/list/bystate/${state}?page_size=100&page_number=1`
        }, (err, done) => {
            setisloading(false)
            if (done) {
                const { status, message, data } = done;
                if (status === 200) {
                    const { rows, length, groupes } = data;
                    setlist(rows)
                    setgroupes(groupes)
                } else {
                    setlist([])
                    setisloading(false)
                    Snackbar.show({
                        text: "Une erreur est survenue lors de traitement des informations ! assurez vous d'être connecté sur internet avant de continuer",
                        duration: Snackbar.LENGTH_LONG,
                        backgroundColor: Colors.dangerColor
                    });
                }
            } else {
                Snackbar.show({
                    text: "Une erreur est survenue lors de traitement des informations ! assurez vous d'être connecté sur internet avant de continuer",
                    duration: Snackbar.LENGTH_LONG,
                    backgroundColor: Colors.dangerColor
                });
            }
        })
    }

    // Format ISO date to readable format
    const formatDisplayDate = (dateStr) => {
        if (!dateStr) return '—';
        try {
            const date = new Date(dateStr);
            if (isNaN(date.getTime())) return dateStr;
            return date.toLocaleDateString('fr-FR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
        } catch {
            return dateStr;
        }
    };

    const RenderItem = React.memo(({ item, index }) => {

        const {
            transaction,
            prix_unit,
            prix_total,
            qte,
            currency,
            payament_phone,
            state,
            __tbl_ecom_produit,
            __tbl_ecom_typelivraison,
            __tbl_ecom_user,
            __tbl_ecom_unitesmesure,
            createdAt
        } = item;

        // Normalize fields with fallbacks (similar to Detailscommandes.jsx pattern)
        const normalizedPrixUnit = prix_unit || (prix_total && qte && qte > 0 ? prix_total / qte : 0);
        const normalizedPrixTotal = prix_total || 0;
        const normalizedQte = qte || 0;
        const normalizedCurrency = currency || 'CDF';

        const { produit, image, description } = __tbl_ecom_produit || {};
        // Typelivraison.lieux is a JSON field - handle array/object
        const { type, lieux, frais_livraison, description: typeDescription } = __tbl_ecom_typelivraison || {};
        const { unity } = __tbl_ecom_unitesmesure || {};
        const { nom, postnom, prenom, phone, email } = __tbl_ecom_user || {};
        const { name: stateName, color } = renderState({ state })

        // Format lieux - it's a JSON field that could be array or object
        const formatLieux = (lieuxData) => {
            if (!lieuxData) return '—';
            if (Array.isArray(lieuxData)) {
                return lieuxData.map(l => l.nom || l.name || l.lieu || l).filter(Boolean).join(', ') || '—';
            }
            if (typeof lieuxData === 'object') {
                return lieuxData.nom || lieuxData.name || lieuxData.lieu || lieuxData.adresse || lieuxData.address || JSON.stringify(lieuxData);
            }
            return String(lieuxData);
        };

        return (
            <TouchableHighlight
                underlayColor={Colors.pillColor}
                onPress={() => {
                    navigation.navigate(routes['detailscommande'], { item, group: grps && grps[transaction] ? grps[transaction] : [] })
                }}
            >
                <View style={styles.card}>
                    {/* Top row: State badge + bookmark icon */}
                    <View style={styles.cardHeader}>
                        <Text style={[styles.stateBadge, { backgroundColor: color }]}>
                            {stateName}
                        </Text>
                        <Entypo name='bookmark' color={color} size={32} />
                    </View>

                    {/* Main content */}
                    <View style={styles.cardContent}>
                        {/* Left column: Order details */}
                        <View style={styles.cardLeft}>
                            <View style={styles.infoRow}>
                                <Text style={styles.infoLabel}>ID: </Text>
                                <Text style={styles.infoValue} numberOfLines={1} ellipsizeMode="tail">{transaction}</Text>
                            </View>
                            <View style={styles.infoRow}>
                                <Text style={styles.infoLabel}>Date de commande: </Text>
                                <Text style={styles.infoValue}>{formatDisplayDate(createdAt)}</Text>
                            </View>

                            <View style={styles.divider} />

                            <View style={styles.infoRow}>
                                <Text style={styles.infoLabel}>Produit: </Text>
                                <Text style={styles.infoValue} numberOfLines={2} ellipsizeMode="tail">{produit || "—"}</Text>
                            </View>
                            <View style={styles.infoRow}>
                                <Text style={styles.infoLabel}>Prix unitaire: </Text>
                                <Text style={styles.infoValue}>{normalizedPrixUnit}{normalizedCurrency}</Text>
                            </View>
                            <View style={styles.infoRow}>
                                <Text style={styles.infoLabel}>Quantité comm.: </Text>
                                <Text style={styles.infoValue}>{normalizedQte}{unity || "—"}</Text>
                            </View>
                            <View style={styles.infoRow}>
                                <Text style={styles.infoLabel}>Prix total: </Text>
                                <Text style={styles.infoValueTotal}>{`${normalizedPrixTotal}${normalizedCurrency}`}</Text>
                            </View>
                        </View>

                        {/* Right column: Delivery info */}
                        <View style={styles.cardRight}>
                            <View style={styles.infoRow}>
                                <Text style={styles.infoLabel}>Type livr.: </Text>
                                <Text style={styles.infoValue}>{type}</Text>
                            </View>
                            <View style={styles.infoRow}>
                                <Text style={styles.infoLabel}>Lieu livr.: </Text>
                                <Text style={styles.infoValue} numberOfLines={2} ellipsizeMode="tail">{formatLieux(lieux)}</Text>
                            </View>
                            <View style={styles.infoRow}>
                                <Text style={styles.infoLabel}>Client: </Text>
                                <Text style={[styles.infoValue, { color: Colors.primaryColor }]}>{nom} {postnom}</Text>
                            </View>
                            <View style={styles.infoRow}>
                                <Text style={styles.infoLabel}>Contact: </Text>
                                <Text style={[styles.infoValue, { color: Colors.primaryColor }]}>{phone}</Text>
                            </View>
                        </View>

                        {/* Chevron */}
                        <View style={styles.chevronWrapper}>
                            <Entypo name="chevron-right" size={24} color={Colors.primaryColor} />
                        </View>
                    </View>
                </View>
            </TouchableHighlight>
        )
    })

    React.useEffect(() => {
        __()
    }, [])

    return (
        <>
            <StatusBar barStyle={"light-content"} backgroundColor={Colors.primaryColor} />
            <View style={styles.container}>
                {/* Fixed Header */}
                <View style={styles.header}>
                    <View style={styles.headerTop}>
                        <View style={styles.headerLeft}>
                            <TouchableHighlight
                                underlayColor="transparent"
                                onPress={() => {
                                    navigation.navigate(routes['profilelivreur'])
                                }}
                            >
                                <View style={styles.headerTitleRow}>
                                    <Text style={styles.headerTitle}>
                                        {appname} | <Text style={styles.headerSubTitle}>Livreur</Text>
                                    </Text>
                                </View>
                            </TouchableHighlight>
                            <View style={styles.headerInfoRow}>
                                <View style={styles.headerInfoItem}>
                                    <Ionicons name="calendar" color={Consts.whiteColor} style={styles.headerIcon} />
                                    <Text style={styles.headerInfoText}>{now()}</Text>
                                </View>
                                <View style={styles.headerInfoItem}>
                                    <MaterialIcons name="power-input" color={Consts.whiteColor} style={styles.headerIcon} />
                                    <Text style={styles.headerInfoText}>Compte actif</Text>
                                </View>
                            </View>
                        </View>
                        <View style={styles.headerRight}>
                            <TouchableHighlight
                                underlayColor="rgba(255,255,255,0.2)"
                                style={styles.refreshButton}
                                onPress={_ => {
                                    __()
                                }}>
                                <Ionicons name="refresh-circle" size={52} color={Consts.whiteColor} style={styles.refreshIcon} />
                            </TouchableHighlight>
                        </View>
                    </View>
                    <TouchableHighlight
                        underlayColor="transparent"
                        onPress={() => {
                            navigation.navigate(routes['aboutapp'])
                        }}
                    >
                        <View style={styles.headerStats}>
                            <View style={styles.headerStatItem}>
                                <Text style={styles.headerStatLabel}>Commandes livrables</Text>
                                <Text style={styles.headerStatValue}>{list.length} commande{list.length > 1 ? 's' : ''}</Text>
                            </View>
                        </View>
                    </TouchableHighlight>
                </View>

                {/* Scrollable List Area */}
                <View style={styles.listContainer}>
                    <FlatList
                        ref={ref}
                        contentContainerStyle={styles.listContent}
                        showsVerticalScrollIndicator={true}
                        keyboardShouldPersistTaps="handled"
                        ListEmptyComponent={<EmptyList />}
                        refreshControl={<RefreshControl
                            colors={[Colors.primaryColor]}
                            refreshing={isloading}
                            onRefresh={__}
                        />}
                        getItemLayout={getItemLayout}
                        keyExtractor={keyExtractor}
                        data={list}
                        renderItem={({ item, index }) => <RenderItem item={item} index={index} />}
                    />
                </View>
                <DialogBox ref={ref} isOverlayClickClose={false} />
            </View>
        </>
    )
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.whiteColor,
        minHeight: 0, // Critical for nested flex scrolling on web
    },
    header: {
        backgroundColor: Consts.primaryColor,
        paddingBottom: 0,
        zIndex: 10, // Ensure header stays above scroll content
    },
    headerTop: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingHorizontal: 12,
        paddingVertical: 12,
        minHeight: 120,
    },
    headerLeft: {
        flex: 1,
        minWidth: 0,
        paddingVertical: 8,
    },
    headerTitleRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        flexWrap: "wrap",
    },
    headerTitle: {
        fontSize: 25,
        color: Consts.whiteColor,
        fontFamily: "mons",
        textTransform: "capitalize",
    },
    headerSubTitle: {
        fontFamily: "mons-e",
        color: Consts.whiteColor,
    },
    headerInfoRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
        marginTop: 8,
        flexWrap: "wrap",
    },
    headerInfoItem: {
        flexDirection: "row",
        alignItems: "center",
    },
    headerIcon: {
        paddingRight: 7,
    },
    headerInfoText: {
        color: Consts.whiteColor,
        fontFamily: "mons-e",
        fontSize: 18,
    },
    headerRight: {
        flexShrink: 0,
        paddingVertical: 8,
        paddingLeft: 16,
    },
    refreshButton: {
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        padding: 4,
        backgroundColor: "rgba(255,255,255,0.15)",
    },
    refreshIcon: {
        padding: 4,
    },
    headerStats: {
        width: "95%",
        alignSelf: "center",
        borderTopColor: Consts.pillColor,
        borderTopWidth: .6,
        flexDirection: "row",
        justifyContent: "center",
    },
    headerStatItem: {
        width: "80%",
        paddingHorizontal: 5,
        marginTop: 6,
    },
    headerStatLabel: {
        fontFamily: "mons-e",
        color: Consts.pillColor,
        textAlign: "center",
    },
    headerStatValue: {
        fontFamily: "mons",
        color: Consts.pillColor,
        textAlign: "center",
        fontSize: 23,
    },
    listContainer: {
        flex: 1,
        minHeight: 0, // Critical for FlatList to scroll properly
        backgroundColor: Colors.whiteColor,
    },
    listContent: {
        paddingHorizontal: CARD_HORIZONTAL_PADDING,
        paddingBottom: isWeb ? 100 : 80, // Extra space for web tab bar + safe area
        maxWidth: CONTENT_MAX_WIDTH,
        width: '100%',
        alignSelf: 'center',
    },
    card: {
        backgroundColor: Colors.pillColor,
        borderRadius: 12,
        marginTop: 12,
        elevation: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        overflow: 'hidden',
    },
    cardHeader: {
        flexDirection: "row",
        justifyContent: "flex-end",
        alignItems: "center",
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 8,
    },
    stateBadge: {
        fontFamily: "mons-b",
        fontSize: 13,
        color: Colors.whiteColor,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 20,
        textTransform: "capitalize",
    },
    cardContent: {
        flexDirection: "row",
        flexWrap: "wrap",
        padding: 16,
        backgroundColor: Colors.pillColor,
    },
    cardLeft: {
        width: "100%",
        flex: 1,
        minWidth: 280,
        marginBottom: 12,
    },
    cardRight: {
        width: "100%",
        flex: 1,
        minWidth: 280,
    },
    chevronWrapper: {
        position: 'absolute',
        right: 16,
        bottom: 16,
        width: 10,
    },
    infoRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "flex-start",
        marginBottom: 8,
        gap: 6,
    },
    infoLabel: {
        fontFamily: "mons-e",
        fontSize: 13,
        color: Colors.textColor || '#6B7280',
        flexShrink: 0,
    },
    infoValue: {
        fontFamily: "mons-b",
        fontSize: 13,
        color: Colors.textColor || '#1F2937',
        flex: 1,
        flexWrap: "wrap",
    },
    infoValueTotal: {
        fontFamily: "mons-b",
        fontSize: 13,
        color: Colors.dangerColor,
        fontWeight: 'bold',
        flex: 1,
        flexWrap: "wrap",
    },
    divider: {
        borderBottomWidth: 1,
        borderBottomColor: Colors.borderColor || '#E5E7EB',
        marginVertical: 10,
    },
});

export default HomeLivreurScreen;