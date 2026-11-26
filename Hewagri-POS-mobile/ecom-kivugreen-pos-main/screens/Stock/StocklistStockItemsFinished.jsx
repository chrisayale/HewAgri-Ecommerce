import * as React from 'react'
import { Colors } from '../../assets/colors/Colors'
import { FlatList, RefreshControl, Text, TextInput, TouchableHighlight, View, StyleSheet } from 'react-native'
import { Title } from '../../components/Title/Title'
import { Entypo, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons'
import { btn } from '../../assets/styles/Styles'
import { routes } from '../../assets/helper/helper.routes'
import { Divider } from 'react-native-elements'
import { Dims } from '../../assets/dimensions/Dimemensions'
import { formatDate, randomString } from '../../assets/helper/helper.all'
import { onRunExternalRQST } from '../../services/communications'
import Snackbar from 'react-native-snackbar'
import { handleSearch, asyncSearch } from 'dm-handlesearch'
import Spinner from 'react-native-loading-spinner-overlay'

export const StockFinishedScreen = ({ navigation, route }) => {

    const [keyword, setkeyword] = React.useState("")
    const [list, setlist] = React.useState([])
    const [temps, settemps] = React.useState([])
    const [isloading, setisloading] = React.useState(false)
    const [summary, setSummary] = React.useState({ totalProducts: 0, finishedCount: 0, finishedStockTransactions: 0, minQte: 0, maxQte: 0 })
    const { idcooperative, user, token } = global;
    const { nom, postnom, phone } = user;

    const __onSearch = async ({ k }) => {
        handleSearch({
            rows: temps,
            columns: ['transaction', 'produit'],
            keyword: k,
            cb: ({ rows, length }) => {
                setlist(rows)
            }
        })
    }

    // Custom empty state component for "Stock écoulé"
    const EmptyStockState = () => {
        const { totalProducts, minQte, maxQte } = summary;
        const hasData = totalProducts > 0;

        return (
            <View style={styles.emptyContainer}>
                <View style={styles.emptyCard}>
                    <MaterialCommunityIcons
                        name={hasData ? "check-circle-outline" : "package-variant-closed"}
                        size={64}
                        color={hasData ? Colors.successColor : Colors.darkColor}
                    />
                    <Text style={styles.emptyTitle}>
                        {hasData ? "Tous les articles sont en stock" : "Aucun stock enregistré"}
                    </Text>
                    {hasData && (
                        <View style={styles.emptyDetails}>
                            <Text style={styles.emptyText}>
                                {totalProducts} article{totalProducts > 1 ? 's' : ''} disponible{totalProducts > 1 ? 's' : ''}
                            </Text>
                            <Text style={styles.emptyText}>
                                Quantités : {minQte} à {maxQte} unités
                            </Text>
                        </View>
                    )}
                    {hasData && (
                        <TouchableHighlight
                            style={styles.emptyActionBtn}
                            underlayColor={Colors.primaryColor}
                            onPress={() => navigation.navigate(routes['storage'])}
                        >
                            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
                                <MaterialCommunityIcons name="eye" size={20} color={Colors.whiteColor} />
                                <Text style={{ fontFamily: "mons-b", color: Colors.whiteColor, fontSize: 14 }}>
                                    Voir Stock disponible
                                </Text>
                            </View>
                        </TouchableHighlight>
                    )}
                </View>
            </View>
        )
    };

    // Filter products to only show finished/ecoulé items (qte <= 0 or qte <= qte_critique)
    const filterFinishedProducts = (stockRows) => {
        const finished = [];
        let totalProducts = 0;
        let finishedCount = 0;
        let allQuantities = [];

        for (const stock of stockRows) {
            const finishedProducts = [];
            const { __tbl_ecom_produits, ...stockRest } = stock;

            for (const produit of __tbl_ecom_produits || []) {
                totalProducts++;
                const { __tbl_ecom_hasproducts, ...prodRest } = produit;
                const { qte = 0, qte_critique = 0 } = __tbl_ecom_hasproducts || {};

                // Consider finished if quantity is 0 or <= critical quantity
                const numericQte = Number(qte);
                const numericCritique = Number(qte_critique);

                allQuantities.push(numericQte);

                const isFinished = numericQte <= 0;
                const isCritical = numericCritique > 0 && numericQte <= numericCritique;

                if (isFinished || isCritical) {
                    finishedCount++;
                    finishedProducts.push(produit);
                }
            }

            if (finishedProducts.length > 0) {
                finished.push({
                    ...stockRest,
                    __tbl_ecom_produits: finishedProducts
                });
            }
        }

        const summary = {
            totalProducts,
            finishedCount,
            finishedStockTransactions: finished.length,
            minQte: allQuantities.length ? Math.min(...allQuantities) : 0,
            maxQte: allQuantities.length ? Math.max(...allQuantities) : 0
        };
        console.log('[StockFinishedScreen] SUMMARY:', summary);
        return { finished, summary };
    };

    const __onLoad = async () => {
        setisloading(true)
        onRunExternalRQST({
            method: "GET",
            url: `/stocks/stock/${idcooperative}`
        }, (errr, done) => {
            setisloading(false)
            console.log('[StockFinishedScreen] API Response:', { errr, done });
            if (done) {
                const { data, message, status } = done
                if (status === 200) {
                    const { rows } = data
                    // Filter to show only finished/ecoulé products
                    const { finished, summary } = filterFinishedProducts(rows);
                    console.log('[StockFinishedScreen] Total rows:', rows.length, '| Finished rows:', finished.length);
                    setlist(finished)
                    settemps(finished)
                    setSummary(summary)
                } else {
                    setlist([])
                    settemps([])
                    setSummary({ totalProducts: 0, finishedCount: 0, finishedStockTransactions: 0, minQte: 0, maxQte: 0 })
                    Snackbar.show({
                        text: message || "Erreur de chargement veuillez réessayez encore",
                        duration: Snackbar.LENGTH_LONG,
                        backgroundColor: Colors.dangerColor
                    });
                }
            } else {
                setlist([])
                settemps([])
                setSummary({ totalProducts: 0, finishedCount: 0, finishedStockTransactions: 0, minQte: 0, maxQte: 0 })
                Snackbar.show({
                    text: "Erreur de chargement veuillez réessayez encore",
                    duration: Snackbar.LENGTH_LONG,
                    backgroundColor: Colors.dangerColor
                });
            }
        })
    }

    const renderItem = ({ item }) => {
        const { transaction, description, createdAt, __tbl_ecom_hasproducts, __tbl_ecom_categories, __tbl_ecom_produits } = item

        return (
            <TouchableHighlight
                key={randomString({ length: 32 })}
                underlayColor={Colors.whiteColor}
                onPress={() => {
                    navigation.navigate(routes['storagedetails'], { item })
                }}
            >
                <>
                    <View style={{ width: "100%", flexDirection: "row", alignContent: "center", alignItems: "center", alignSelf: "center", justifyContent: "center", overflow: "hidden", borderRadius: 10, padding: 5, backgroundColor: Colors.pillColor }}>
                        <View style={{ width: "90%" }}>
                            <View style={{ flexDirection: "column", padding: 10, backgroundColor: Colors.pillColor }}>
                                <View style={{ flexDirection: "row", width: "100%", justifyContent: "space-between" }}>
                                    <View style={{ width: "50%" }}>
                                        <Text style={{ color: Colors.darkColor, fontFamily: "mons-e" }}>ID Transaction</Text>
                                        <Text style={{ color: Colors.primaryColor, fontFamily: "mons", fontSize: Dims.titletextsize }}>{transaction}</Text>
                                    </View>
                                    <View style={{ width: "50%" }}>
                                        <Text style={{ color: Colors.darkColor, fontFamily: "mons-e" }}>Date d'approvisionnement</Text>
                                        <Text style={{ color: Colors.primaryColor, fontFamily: "mons", fontSize: Dims.titletextsize }}>{formatDate({ date: createdAt })}</Text>
                                    </View>
                                </View>
                                <View style={{ marginTop: 10 }}>
                                    <Text style={{ fontFamily: "mons-e", color: Colors.dangerColor }}>Produits écoulés ({Array.from(__tbl_ecom_produits).length})</Text>
                                    <View>
                                        {Array.from(__tbl_ecom_produits).map((prd, index) => {
                                            const { produit, __tbl_ecom_hasproducts, __tbl_ecom_unitesmesures } = prd;
                                            const { unity } = __tbl_ecom_unitesmesures;
                                            const { qte, prix_unitaire, currency, qte_critique } = __tbl_ecom_hasproducts
                                            const statusText = Number(qte) <= 0 ? 'Écoulé' : `Critique (≤${qte_critique})`;
                                            const statusColor = Number(qte) <= 0 ? Colors.dangerColor : Colors.warningColor;
                                            return (
                                                <View style={{}} key={index}>
                                                    <Text style={{ fontFamily: "mons", fontSize: 12 }}>
                                                        {produit} | Qte: {qte}{unity} | Prix: {prix_unitaire}{currency}
                                                        {'\n'}
                                                        <Text style={{ color: statusColor, fontFamily: "mons-b" }}>[{statusText}]</Text>
                                                    </Text>
                                                </View>
                                            )
                                        })}
                                    </View>
                                </View>
                            </View>
                        </View>
                        <View style={{ width: "10%", alignContent: "center", alignItems: "center", backgroundColor: Colors.pillColor }}>
                            <Entypo name="chevron-right" size={24} color={Colors.primaryColor} />
                        </View>
                    </View>
                    <View style={{ width: "100%", marginVertical: 10 }}>
                        <Divider />
                    </View>
                </>
            </TouchableHighlight>
        )
    }

    React.useEffect(() => {
        __onLoad()
    }, []);

    return (
        <>
            <View style={{ backgroundColor: Colors.whiteColor, flex: 1 }} >
                <Title title={"Stock écoulé"} subtitle={"Produits à quantité 0 ou quantité critique"} navigation={navigation} />
                <View style={{ flexDirection: "column", alignSelf: "center", width: "100%", paddingTop: 8, paddingHorizontal: 12, backgroundColor: Colors.primaryColor }}>
                    <View style={{
                        flexDirection: "column",
                        marginTop: 8,
                        marginBottom: 20,
                        alignContent: "center",
                        alignItems: "center"
                    }}>
                        <TextInput
                            placeholder="ex: P1... (recherche par transaction ou produit)"
                            value={keyword}
                            maxLength={60}
                            returnKeyType="next"
                            onChangeText={text => {
                                setkeyword(text);
                                __onSearch({ k: text })
                            }}
                            style={{
                                backgroundColor: Colors.whiteColor,
                                paddingHorizontal: 20,
                                height: 56,
                                borderRadius: 5,
                                fontFamily: "mons-b",
                                width: "100%",
                                // borderWidth: 1,
                                color: Colors.primaryColor
                            }}
                        />
                    </View>
                </View>
                <View style={{ paddingHorizontal: 10, marginVertical: 10, flex: 1 }}>
                    <FlatList
                        showsHorizontalScrollIndicator={false}
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={{ paddingBottom: 40 }}
                        data={list}
                        renderItem={renderItem}
                        ListEmptyComponent={<EmptyStockState />}
                        refreshControl={<RefreshControl
                            refreshing={isloading}
                            onRefresh={__onLoad}
                            colors={[Colors.primaryColor]}
                        />}
                    />
                </View>
            </View>
        </>
    )
}

const styles = StyleSheet.create({
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 40,
    },
    emptyCard: {
        width: '100%',
        maxWidth: 320,
        alignItems: 'center',
        padding: 24,
        backgroundColor: Colors.whiteColor,
        borderRadius: 16,
        elevation: 4,
        shadowColor: Colors.darkColor,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
    },
    emptyTitle: {
        marginTop: 16,
        fontFamily: "mons-b",
        fontSize: 18,
        color: Colors.darkColor,
        textAlign: 'center',
    },
    emptyDetails: {
        marginTop: 12,
        alignItems: 'center',
        gap: 4,
    },
    emptyText: {
        fontFamily: "mons-e",
        fontSize: 14,
        color: Colors.textColor,
        textAlign: 'center',
    },
    emptyActionBtn: {
        marginTop: 20,
        paddingVertical: 14,
        paddingHorizontal: 24,
        backgroundColor: Colors.primaryColor,
        borderRadius: 10,
        minWidth: 200,
    },
});