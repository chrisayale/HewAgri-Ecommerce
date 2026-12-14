import React from "react";
import { onRunExternalRQST } from "../../services/communications";
import { Colors } from "../../assets/colors/Colors";
import { FlatList, RefreshControl, Text, TextInput, TouchableHighlight, TouchableOpacity, View } from "react-native";
import { Title } from "../../components/Title/Title";
import { handleSearch } from "dm-handlesearch";
import { EmptyList } from "../../components/Emptylist/com.emptylist";
import { routes } from "../../assets/helper/helper.routes";
import { Entypo } from "@expo/vector-icons";
import { Divider } from "react-native-elements";
import { Dims } from "../../assets/dimensions/Dimemensions";
import { formatDate, randomString, returnStatus, trucString } from "../../assets/helper/helper.all";
import SegmentedControl from "@react-native-segmented-control/segmented-control";
import DialogBox from 'react-native-dialogbox';
import Snackbar from "react-native-snackbar";
import { Shadows } from '../../assets/tokens/DesignTokens';

// Cible de la demande : Toutes / Pour la coopérative / Pour les membres.
const CIBLES = ["Toutes", "Coopérative", "Membres"];
// status: 0=en attente, 1=validée, 2=en examen, 3=rejetée (voir model.credits.ts).
const STATUTS = [
    { id: null, label: "Tous statuts" },
    { id: 0, label: "En attente" },
    { id: 1, label: "Validée" },
    { id: 2, label: "En examen" },
    { id: 3, label: "Rejetée" },
];
const STATUT_COULEUR = { 0: Colors.warningColor || '#F57F17', 1: Colors.successColor || '#2E7D32', 2: Colors.primaryColor, 3: Colors.dangerColor };
const SAISONS = [{ id: null, label: "Toutes saisons" }, { id: "A", label: "Saison A" }, { id: "B", label: "Saison B" }, { id: "C", label: "Saison C" }];
const ANNEE_COURANTE = new Date().getFullYear();
const ANNEES = [null, ...[0, 1, 2, 3, 4].map((o) => ANNEE_COURANTE - o)];

const FilterChip = ({ label, active, onPress }) => (
    <TouchableOpacity
        onPress={onPress}
        style={{
            paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, marginRight: 8, marginBottom: 8,
            backgroundColor: active ? Colors.primaryColor : Colors.pillColor,
        }}
    >
        <Text style={{ fontFamily: "mons-b", fontSize: 12, color: active ? Colors.whiteColor : Colors.darkColor }}>{label}</Text>
    </TouchableOpacity>
);

export const ListeCreditScreen = ({ navigation, route }) => {
    const [keyword, setkeyword] = React.useState("")
    const [temps, settemps] = React.useState([])
    const [list, setlist] = React.useState([])
    const [isloading, setisloading] = React.useState(false)
    const { num_enregistrement, phone, sigle, cooperative, adresse, __tbl_ecom_users, id: idcooperative } = global.coopec || {}
    const [cibleIndex, setCibleIndex] = React.useState(0); // 0=Toutes 1=Coopérative 2=Membres
    const [statutFiltre, setStatutFiltre] = React.useState(null);
    const [saisonFiltre, setSaisonFiltre] = React.useState(null);
    const [anneeFiltre, setAnneeFiltre] = React.useState(null);
    const ref = React.useRef();

    const __onSearch = async ({ k }) => {
        setkeyword(k)
    }

    // Recalcule `list` depuis `temps` chaque fois qu'un filtre change -
    // cible (Toutes/Coopérative/Membres), statut, saison, année, recherche
    // rapide (motif + nom du membre).
    React.useEffect(() => {
        let rows = [...temps];
        if (cibleIndex === 1) rows = rows.filter((item) => item.type_credit === 'cooperative' || item.id_user === null);
        if (cibleIndex === 2) rows = rows.filter((item) => item.type_credit === 'member' || item.id_user !== null);
        if (statutFiltre !== null) rows = rows.filter((item) => item.status === statutFiltre);
        if (saisonFiltre !== null) rows = rows.filter((item) => item.campagne === saisonFiltre);
        if (anneeFiltre !== null) rows = rows.filter((item) => item.annee === anneeFiltre);
        if (keyword && keyword.trim()) {
            const k = keyword.trim().toLowerCase();
            rows = rows.filter((item) =>
                String(item.motif || '').toLowerCase().includes(k) ||
                String(item.nom || '').toLowerCase().includes(k) ||
                String(item.postnom || '').toLowerCase().includes(k) ||
                String(item.montant || '').toLowerCase().includes(k)
            );
        }
        setlist(rows);
    }, [temps, cibleIndex, statutFiltre, saisonFiltre, anneeFiltre, keyword]);

    const __onLoad = async () => {
        setisloading(true)
        onRunExternalRQST({
            method: "GET",
            url: `/credits/bycooperative/${idcooperative}`
        }, (errr, done) => {
            setisloading(false)
            if (done) {
                const { data, message, status } = done
                if (status === 200) {
                    let { rows, } = data
                    rows = rows.map(c => ({
                        ...c,
                        nom: c.__tbl_ecom_user && c.__tbl_ecom_user.nom ? c.__tbl_ecom_user.nom : '',
                        postnom: c.__tbl_ecom_user && c.__tbl_ecom_user.postnom ? c.__tbl_ecom_user.postnom : '',
                        phone: c.__tbl_ecom_user && c.__tbl_ecom_user.phon ? c.__tbl_ecom_user.phone : ''
                    }))
                    settemps(rows)
                } else {
                    settemps([])
                    Snackbar.show({
                        text: "Erreur de chargement veuillez réessayez encore",
                        duration: Snackbar.LENGTH_LONG,
                        backgroundColor: Colors.dangerColor
                    });
                }
            } else {
                settemps([])
                Snackbar.show({
                    text: "Erreur de chargement veuillez réessayez encore",
                    duration: Snackbar.LENGTH_LONG,
                    backgroundColor: Colors.dangerColor
                });
            }
        })
    }

    const RenderItem = React.memo(({ item }) => {

        const { createdat, montant, currency, motif, periode_remboursement, campagne, annee, __tbl_ecom_cooperative = {}, __tbl_ecom_user = {}, __tbl_ecom_bank = {}, status } = item
        const { logo, adresse, phone, email, num_enregistrement, sigle, cooperative } = __tbl_ecom_cooperative || {}
        const { nom, avatar, postnom, prenom, phone: as_user_phone, email: as_email_user, date_naiss, sexe, id } = __tbl_ecom_user || {}
        const { bank, email: as_email_bank, phone: as_back_phone, email: as_bank_email } = __tbl_ecom_bank || {}
        const estMembre = item.type_credit === 'member' || item.id_user !== null;

        return (
            <TouchableHighlight
                key={randomString({ length: 32 })}
                underlayColor={Colors.whiteColor}
                onPress={() => {
                    if (estMembre) {
                        const statusText = returnStatus({ status });
                        const statusColor = status ? Colors.primaryColor : Colors.darkColor;
                        ref.current.pop({
                            title: "Informations sur le crédit",
                            content: `Montant: ${montant}${currency}\nNom: ${nom || "---"}\nPostnom: ${postnom || "---"}\nPrénom: ${prenom || "---"}\nTéléphone: ${phone}\nÉtat de la demande: ${statusText}`,
                            btns: [
                                {
                                    text: 'Afficher tous les détails',
                                    style: {
                                        color: Colors.primaryColor,
                                        fontFamily: 'mons',
                                    },
                                    callback: () => {
                                        ref.current.alert("Affichage de tous les détails")
                                        navigation.navigate(routes['detailscredit'], { item });
                                    },
                                },
                                {
                                    text: 'Afficher toutes les démandes',
                                    style: {
                                        color: Colors.primaryColor,
                                        fontFamily: 'mons',
                                    },
                                    callback: () => {
                                        ref.current.alert("Affichage de toutes les démandes")
                                        navigation.navigate(routes['listcreditsbyuser'], { item: __tbl_ecom_user, id_user: id });
                                    },
                                },
                            ],
                        });

                    } else {
                        navigation.navigate(routes['detailscredit'], { item })
                    }
                }}
            >
                <>
                    <View style={{ width: "100%", flexDirection: "row", alignContent: "center", alignItems: "center", alignSelf: "center", justifyContent: "center", overflow: "hidden", borderRadius: 10, padding: 5, backgroundColor: Colors.pillColor }}>
                        <View style={{ width: "90%" }}>
                            <View style={{ flexDirection: "column", padding: 10, backgroundColor: Colors.pillColor }}>
                                <>
                                    <View style={{ flexDirection: "row", width: "100%", justifyContent: "space-between" }}>
                                        <View style={{ width: "60%" }}>
                                            <Text style={{ color: Colors.darkColor, fontFamily: "mons-e" }}>Montant</Text>
                                            <Text style={{ color: Colors.primaryColor, fontFamily: "mons", fontSize: Dims.titletextsize }}>{montant} {currency}</Text>
                                        </View>
                                        <View style={{ width: "38%" }}>
                                            <View style={{ width: "100%" }}>
                                                <Text style={{ color: Colors.darkColor, fontFamily: "mons-e" }}>Date de création.</Text>
                                                <Text style={{ color: Colors.primaryColor, fontFamily: "mons", fontSize: Dims.titletextsize - 4 }}>{formatDate({ date: createdat })}</Text>
                                            </View>
                                        </View>
                                    </View>
                                </>
                                {/* Badges: statut + devise + cible + saison/année */}
                                <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 8, gap: 6 }}>
                                    <View style={{ paddingVertical: 3, paddingHorizontal: 8, borderRadius: 6, backgroundColor: (STATUT_COULEUR[status] || Colors.darkColor) + "22" }}>
                                        <Text style={{ fontFamily: "mons-b", fontSize: 10, color: STATUT_COULEUR[status] || Colors.darkColor }}>{returnStatus({ status })}</Text>
                                    </View>
                                    <View style={{ paddingVertical: 3, paddingHorizontal: 8, borderRadius: 6, backgroundColor: currency === 'USD' ? '#E8F5E9' : '#E3F2FD' }}>
                                        <Text style={{ fontFamily: "mons-b", fontSize: 10, color: currency === 'USD' ? (Colors.successColor || '#2E7D32') : '#1565C0' }}>{currency}</Text>
                                    </View>
                                    <View style={{ paddingVertical: 3, paddingHorizontal: 8, borderRadius: 6, backgroundColor: estMembre ? '#FFF3E0' : '#EDE7F6' }}>
                                        <Text style={{ fontFamily: "mons-b", fontSize: 10, color: estMembre ? '#E65100' : '#4527A0' }}>{estMembre ? 'Membre' : 'Coopérative'}</Text>
                                    </View>
                                    {(campagne || annee) && (
                                        <View style={{ paddingVertical: 3, paddingHorizontal: 8, borderRadius: 6, backgroundColor: Colors.pillColor }}>
                                            <Text style={{ fontFamily: "mons-b", fontSize: 10, color: Colors.darkColor }}>{campagne ? `Saison ${campagne}` : ''}{campagne && annee ? ' · ' : ''}{annee || ''}</Text>
                                        </View>
                                    )}
                                </View>
                                <>
                                    {estMembre && (
                                        <>
                                            <View style={{ marginTop: 10 }}>
                                                <Text style={{ fontFamily: "mons-e" }}>Membre démandeur</Text>
                                                <View>
                                                    <Text style={{ color: Colors.primaryColor, fontFamily: "mons", fontSize: Dims.titletextsize }}>{nom} {postnom}</Text>
                                                </View>
                                            </View>
                                        </>
                                    )}
                                </>
                                <>
                                    <View style={{ marginTop: 10 }}>
                                        <Text style={{ fontFamily: "mons-e" }}>Motif de la démande</Text>
                                        <View>
                                            <Text style={{ color: Colors.primaryColor, fontFamily: "mons", fontSize: Dims.titletextsize }}>{trucString({ longueurMax: 30, nomItem: motif })}</Text>
                                        </View>
                                    </View>
                                </>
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
    })

    React.useEffect(() => {
        __onLoad()
    }, []);

    return (
        <>
            <View style={{ backgroundColor: Colors.whiteColor, flex: 1 }} >
                <Title title={`Liste démandes de crédits (${list.length})`} subtitle={`Liste de démandes des crédits pour ${cooperative}`} navigation={navigation} />
                <View style={{ flexDirection: "column", alignSelf: "center", width: "100%", paddingTop: 8, paddingHorizontal: 12, backgroundColor: Colors.primaryColor, paddingBottom: 12 }}>
                    <View style={{ flexDirection: "column", marginTop: 8, marginBottom: 12, alignContent: "center", alignItems: "center" }}>
                        <TextInput
                            placeholder="Recherche rapide (motif, membre, montant)"
                            value={keyword}
                            maxLength={60}
                            enterKeyHint="next"
                            onChangeText={(text) => __onSearch({ k: text })}
                            style={{
                                backgroundColor: Colors.whiteColor,
                                paddingHorizontal: 20,
                                height: 50,
                                borderRadius: 5,
                                fontFamily: "mons-b",
                                width: "100%",
                                color: Colors.primaryColor
                            }}
                        />
                        <View style={{ width: "100%", alignSelf: "center", flex: 1, zIndex: 100, flexDirection: "column", marginTop: 12 }}>
                            <SegmentedControl
                                tintColor={Colors.whiteColor}
                                style={{ height: 50, ...Shadows.shadow.xl }}
                                backgroundColor={Colors.primaryColor}
                                fontStyle={{ fontFamily: "mons-e", color: Colors.whiteColor, fontSize: Dims.bigtitletextsize - 10 }}
                                tabStyle={{ height: 70, borderRadius: Dims.borderradius }}
                                appearance='light'
                                activeFontStyle={{ fontFamily: "mons-e", color: Colors.primaryColor }}
                                values={CIBLES}
                                selectedIndex={cibleIndex}
                                onChange={(event) => setCibleIndex(event.nativeEvent.selectedSegmentIndex)}
                                activeStyle={{ borderRadius: 40 }}
                            />
                        </View>
                    </View>

                    <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                        {STATUTS.map((s) => (
                            <FilterChip key={String(s.id)} label={s.label} active={statutFiltre === s.id} onPress={() => setStatutFiltre(s.id)} />
                        ))}
                    </View>
                    <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                        {SAISONS.map((s) => (
                            <FilterChip key={String(s.id)} label={s.label} active={saisonFiltre === s.id} onPress={() => setSaisonFiltre(s.id)} />
                        ))}
                    </View>
                    <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                        {ANNEES.map((a) => (
                            <FilterChip key={String(a)} label={a === null ? "Toutes années" : String(a)} active={anneeFiltre === a} onPress={() => setAnneeFiltre(a)} />
                        ))}
                    </View>
                </View>
                <View style={{ paddingHorizontal: 10, marginVertical: 10, flex: 1 }}>
                    <FlatList
                        showsHorizontalScrollIndicator={false}
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={{ paddingBottom: 40 }}
                        data={list}
                        keyExtractor={(item, index) => item['id']}
                        renderItem={({ item }) => <RenderItem item={item} />}
                        ListEmptyComponent={<EmptyList />}
                        refreshControl={<RefreshControl
                            refreshing={isloading}
                            onRefresh={__onLoad}
                            colors={[Colors.primaryColor]}
                        />}
                    />
                </View>
            </View>
            <DialogBox ref={ref} isOverlayClickClose={true} />
        </>
    )
}
