import * as React from 'react'
import { Title } from '../../components/Title/Title'
import { FlatList, RefreshControl, ScrollView, Text, View } from 'react-native'
import { onRunExternalRQST } from '../../services/communications';
import Snackbar from 'react-native-snackbar';
import { Colors } from '../../assets/colors/Colors';
import { Loader } from '../../components/Loader/comp.loader';
import { Divider } from 'react-native-elements';
import { formatDate, randomLongNumber, trucString, unixToDate } from '../../assets/helper/helper.all';
import { Entypo } from '@expo/vector-icons';
import { TextInput } from 'react-native';
import { handleSearch } from 'dm-handlesearch';
import { EmptyList } from '../../components/Emptylist/com.emptylist';
import Spinner from 'react-native-loading-spinner-overlay';
import DialogBox from 'react-native-dialogbox';
import { TouchableHighlight } from 'react-native';
import { Dims } from '../../assets/dimensions/Dimemensions';
import { routes } from '../../assets/helper/helper.routes';
import { Shadows } from '../../assets/tokens/DesignTokens';

const ITEM_HEIGHT = 50;

// Carte PVC payante (distincte de `carte`, le QR gratuit) - même convention
// que helper.cartemembre.ts côté backend (determinerStatutCarte).
const statutCarteBadge = ({ date_achat_carte, date_expiration_carte }) => {
    if (!date_achat_carte || !date_expiration_carte) return { label: 'Carte non achetée', color: Colors.warningColor || '#F57F17' };
    const expire = new Date(date_expiration_carte).getTime();
    if (expire >= Date.now()) return { label: 'Carte active', color: Colors.successColor || '#2E7D32' };
    return { label: 'Carte expirée', color: Colors.dangerColor };
};

export const Memberslist = ({ route, navigation }) => {
    const [list, setlist] = React.useState([]);
    const [temps, settemps] = React.useState([]);
    const [keyword, setkeyword] = React.useState("");
    const [isloading, setisloading] = React.useState(false);
    const { idcooperative, user, token } = global;
    const ref = React.useRef();

    const keyExtractor = React.useCallback(item => item.id.toString(), []);
    const getItemLayout = React.useCallback((data, index) => (
        { length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index }
    ), []);

    const RenderItem = React.memo(({ item }) => {
        try {
            if (!item || !item.__tbl_ecom_hasmembers) return null;
            const { __tbl_ecom_hasmembers, email, id, nom, postnom, phone, prenom } = item || {};
            const { carte, createdAt, date_expiration, date_expiration_unix, id: asid, updatedAt, est_principale, date_achat_carte, date_expiration_carte } = __tbl_ecom_hasmembers || {};
            const badgeCarte = statutCarteBadge({ date_achat_carte, date_expiration_carte });

            // Prepare member data in the same format as QR code flow
            const memberData = {
                id,
                nom,
                postnom,
                prenom,
                phone,
                email,
                __tbl_ecom_hasmember: {
                    id: asid,
                    carte,
                    date_expiration,
                    date_expiration_unix,
                    createdAt,
                    updatedAt,
                    is_payed: __tbl_ecom_hasmembers?.is_payed,
                }
            };

            const handleDetailPress = () => {
                navigation.navigate(routes['memberdashboard'], { memberData });
            };

            return (
                <TouchableHighlight
                    underlayColor={"transparent"}
                    onPress={() => {
                        const memberInfo = `ID Membre: ${asid || "---"}\nMembre depuis: ${createdAt || "---"}\nNom: ${nom || "---"}\nPostnom: ${postnom || "---"}\nPrénom: ${prenom || "---"}\nTéléphone: ${phone || "---"}\nEmail: ${trucString({ nomItem: email, longueurMax: 20 }) || "---"}\nDate d'expiration: ${date_expiration || "---"}`;
                        ref.current.confirm({
                            title: "Informations sur le membre",
                            content: memberInfo,
                            ok: {
                                text: 'Détail',
                                style: {
                                    fontFamily: 'mons-b',
                                    color: Colors.primaryColor
                                },
                                callback: handleDetailPress
                            },
                            cancel: {
                                text: 'Fermer',
                                style: {
                                    fontFamily: 'mons-e',
                                    color: Colors.greyColor
                                },
                                callback: () => {}
                            }
                        });
                    }}
                >
                    <View style={{ width: "100%", padding: 20, backgroundColor: Colors.pillColor, ...Shadows.shadow.sm, borderRadius: 10, marginTop: 15, flexDirection: "column", alignItems: "center" }}>
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
                            <View>
                                <Text style={{ fontFamily: "mons-e", fontSize: 13 }}>ID Membre:
                                    <Text style={{ fontFamily: "mons-b", color: Colors.primaryColor }}>{" "}{`${asid || "---"}`}</Text>
                                </Text>
                            </View>
                        </View>
                        <View style={{ width: "100%" }}>
                            <Text style={{ fontFamily: "mons-e", fontSize: 12 }}>Nom complet <Text style={{ fontFamily: "mons-b" }}>{`${nom || "---"} ${postnom || "---"} ${prenom || "---"}`}</Text></Text>
                            <Text style={{ fontFamily: "mons-e", fontSize: 12 }}>Téléphone: <Text style={{ fontFamily: "mons-b" }}>{`${phone || "---"}`}</Text></Text>
                            <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
                                <View style={{ paddingVertical: 3, paddingHorizontal: 8, borderRadius: 6, backgroundColor: est_principale ? "#E8F5E9" : "#E3F2FD" }}>
                                    <Text style={{ fontFamily: "mons-b", fontSize: 10, color: est_principale ? (Colors.successColor || "#2E7D32") : "#1565C0" }}>
                                        {est_principale ? "Principale" : "Secondaire"}
                                    </Text>
                                </View>
                                <View style={{ paddingVertical: 3, paddingHorizontal: 8, borderRadius: 6, backgroundColor: badgeCarte.color + "22" }}>
                                    <Text style={{ fontFamily: "mons-b", fontSize: 10, color: badgeCarte.color }}>{badgeCarte.label}</Text>
                                </View>
                            </View>
                            {/* <Text style={{ fontFamily: "mons-e", fontSize: 12 }}>Prenom: <Text style={{ fontFamily: "mons-b" }}>{`${prenom || "---"}`}</Text></Text> */}
                        </View>
                        {/* <Divider />
                        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                            <View style={{ marginTop: 10, width: "40%" }}>
                                <Text style={{ fontFamily: "mons-e", fontSize: 12 }}>Nom: <Text style={{ fontFamily: "mons-b" }}>{`${nom || "---"}`}</Text></Text>
                                <Text style={{ fontFamily: "mons-e", fontSize: 12 }}>Postnom: <Text style={{ fontFamily: "mons-b" }}>{`${postnom || "---"}`}</Text></Text>
                                <Text style={{ fontFamily: "mons-e", fontSize: 12 }}>Prenom: <Text style={{ fontFamily: "mons-b" }}>{`${prenom || "---"}`}</Text></Text>
                            </View>
                            <View style={{ marginTop: 10, width: "60%" }}>
                                <Text style={{ fontFamily: "mons-e", fontSize: 12 }}>Télé.: <Text style={{ fontFamily: "mons-b" }}>{`${phone}`}</Text></Text>
                                <Text style={{ fontFamily: "mons-e", fontSize: 11 }}>Email: <Text style={{ fontFamily: "mons-b" }}>{`${trucString({ nomItem: email, longueurMax: 20 }) || "---"}`}</Text></Text>
                                <Text style={{ fontFamily: "mons-e", fontSize: 12 }}>Exp.: <Text style={{ fontFamily: "mons-b", color: Colors.dangerColor }}>{`${unixToDate({ unix: date_expiration_unix }) || "---"}`}</Text></Text>
                            </View>
                        </View> */}
                    </View>
                </TouchableHighlight>

            )
        } catch (error) {
            return <Text style={{ color: Colors.dangerColor }}>{error.toString()}</Text>
        }
    })

    const __onSearch = async ({ k }) => {
        handleSearch({
            rows: temps,
            columns: ['nom', 'postnom', 'phone', 'prenom'],
            keyword: k,
            cb: ({ rows, length }) => {
                setlist(rows)
            }
        })
    }

    const __onLoad = async () => {
        setisloading(true)
        onRunExternalRQST({
            method: "GET",
            url: `/members/list/bycooperative/${idcooperative}`
        }, (err, done) => {
            setisloading(false)
            if (done) {
                const { status, message, data } = done;
                if (status === 200) {
                    const { rows } = data || {};
                    // Transform the response to match expected format with __tbl_ecom_hasmembers
                    const transformed = (rows || []).map(item => ({
                        ...item.__tbl_ecom_user,
                        __tbl_ecom_hasmembers: {
                            id: item.id,
                            carte: item.carte,
                            date_expiration: item.date_expiration,
                            date_expiration_unix: item.date_expiration_unix,
                            is_payed: item.is_payed,
                            createdAt: item.createdAt,
                            updatedAt: item.updatedAt,
                            est_principale: item.est_principale,
                            // Carte PVC payante (distincte de `carte`, le QR gratuit) -
                            // voir helper.cartemembre.ts côté backend.
                            date_achat_carte: item.date_achat_carte,
                            date_expiration_carte: item.date_expiration_carte,
                        }
                    }));
                    setlist(transformed)
                    settemps(transformed)
                } else {
                    settemps([])
                    setlist([])
                    Snackbar.show({
                        text: "Erreur de chargement veuillez réessayez encore",
                        duration: Snackbar.LENGTH_LONG,
                        backgroundColor: Colors.dangerColor
                    });
                }
            } else {
                setlist([])
                settemps([])
                Snackbar.show({
                    text: "Erreur de chargement veuillez réessayez encore",
                    duration: Snackbar.LENGTH_LONG,
                    backgroundColor: Colors.dangerColor
                });
            }
        })
    }

    React.useEffect(() => {
        __onLoad()
    }, [])

    return (
        <View style={{ backgroundColor: Colors.whiteColor, flex: 1 }}>
            <Title navigation={navigation} title={`Membres | nombre des membres ( ${temps.length} )`} subtitle={"Liste des membres"} />
            <View style={{ flexDirection: "column", alignSelf: "center", width: "100%", paddingTop: 8, paddingHorizontal: 12, backgroundColor: Colors.primaryColor }}>
                <View style={{
                    flexDirection: "column",
                    marginTop: 8,
                    marginBottom: 20,
                    alignContent: "center",
                    alignItems: "center"
                }}>
                    <TextInput
                        placeholder="ex: Daudi"
                        value={keyword}
                        maxLength={60}
                        enterKeyHint="next"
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
            <View style={{ width: "100%", paddingHorizontal: 10, flex: 1 }}>
                <FlatList
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={{ paddingBottom: 40 }}
                    ListEmptyComponent={<EmptyList />}
                    getItemLayout={getItemLayout}
                    keyExtractor={keyExtractor}
                    initialNumToRender={10}
                    windowSize={5}
                    refreshControl={<RefreshControl
                        colors={[Colors.primaryColor]}
                        refreshing={isloading}
                        onRefresh={__onLoad}
                    />}
                    data={list}
                    renderItem={({ item, index }) => <RenderItem
                        item={item}
                        key={index}
                    />}
                />
            </View>
            {/* <Spinner
                overlayColor='rgba(0,0,0,.9)'
                visible={isloading}
                size={100}
                color={Colors.primaryColor}
                textContent={<View style={{ flexDirection: "column", alignContent: "center", alignItems: "center" }}>
                    <Text style={{ fontSize: 25, fontFamily: "mons", color: Colors.primaryColor }}>Chargement en cours</Text>
                    <Text style={{ fontFamily: "mons-e", color: Colors.primaryColor }}>Envoie de la requête de connexion en cours veuillez pationtez</Text>
                </View>}
                textStyle={{
                    alignSelf: "center",

                }}
            /> */}
            <DialogBox ref={ref} isOverlayClickClose={false} />
        </View>
    )
}