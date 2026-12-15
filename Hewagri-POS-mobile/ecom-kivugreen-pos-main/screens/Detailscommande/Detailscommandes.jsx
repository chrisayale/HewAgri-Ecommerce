import * as React from 'react'
import { Title } from '../../components/Title/Title'
import { ScrollView, Text, View, PermissionsAndroid, Platform, Pressable } from 'react-native';
import { Divider } from 'react-native-elements';
import { Colors } from '../../assets/colors/Colors';
import { encodeBase64, formatDate, renderState, trucString } from '../../assets/helper/helper.all';
import { Dims } from '../../assets/dimensions/Dimemensions';
import { TouchableHighlight } from 'react-native';
import { btn, cel } from '../../assets/styles/Styles';
import Snackbar from 'react-native-snackbar';
import BleManager from 'react-native-ble-manager';
import PosPrinter from 'react-native-pos-printer';
import { appname, appnamecompangyname, endpoint } from '../../assets/configs/configs';
import { onRunExternalRQST } from '../../services/communications';
import Netinfo from '@react-native-community/netinfo';
import Spinner from 'react-native-loading-spinner-overlay';
import Modal from "react-native-modal";
import QRCode from 'react-native-qrcode-svg';
import { io } from 'socket.io-client';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import { libelleLieuLivraison } from '../../assets/helper/helper.commandes';
import { ETATS_COMMANDE } from '../Commandes/Commandebystate';

import {
    CodeField,
    Cursor,
    useBlurOnFulfill,
    useClearByFocusCell
} from 'react-native-confirmation-code-field';

export const DetailscommandeScreen = ({ navigation, route }) => {

    const { item, group: asgroup, partMembre } = route['params'] || {};
    const { __tbl_ecom_user, __tbl_ecom_typelivraison, state, transaction, createdAt, id } = item || {};
    const { nom, postnom, prenom, phone, email, sexe, id: customerId } = __tbl_ecom_user || {}; // as customer
    const { type, frais_livraison } = __tbl_ecom_typelivraison || {};
    const { coopec } = global;
    const [isloading, setisloading] = React.useState(false);
    const [asstate, setasstate] = React.useState(state);
    const { name, color } = renderState({ state: asstate });
    const [group, setgroup] = React.useState(asgroup || []);
    const [show, setshow] = React.useState(false);
    const [showc, setshowc] = React.useState(false);
    const [value, setValue] = React.useState('');
    const [codes, setcodes] = React.useState({});

    // const logoFromFile = require('../../assets/images/hewagri-logo.png');
    const CELL_COUNT = 6

    const ref = useBlurOnFulfill({ value, cellCount: CELL_COUNT });
    const [props, getCellOnLayoutHandler] = useClearByFocusCell({
        value,
        setValue,
    });

    const { idcooperative, user, token } = global;
    const { typeaccount, realid } = user;
    let socket;

    const socketConnection = () => {
        socket = io(endpoint, {
            transports: ['websocket'],
            jsonp: false,
            reconnection: false,
            reconnectionAttempts: 5,
            reconnectionDelay: 700,
            reconnectionDelayMax: 700,
            timeout: 2000,
            autoConnect: true
        });

        socket.on('connect', () => {
            console.log('Connected to server');
            Snackbar.show({
                numberOfLines: 5,
                text: "Le socket a été mis en place avec succès !",
                duration: Snackbar.LENGTH_SHORT,
                backgroundColor: Colors.successColor
            });
        });

        socket.on("pairingdone", (e) => {
            console.log("Done pairing ==> ", e);
        })

        socket.on('disconnect', () => {
            console.log('Disconnected from server');
            Snackbar.show({
                numberOfLines: 5,
                text: "le WebSocket a été deconnecté ",
                duration: Snackbar.LENGTH_SHORT,
                backgroundColor: Colors.dangerColor
            });
        });

        socket.io.on("error", (error) => {
            console.log("Error on connection to socket ===> ", error);
            Snackbar.show({
                numberOfLines: 5,
                text: error.message,
                duration: Snackbar.LENGTH_SHORT,
                backgroundColor: Colors.dangerColor
            });
        });
    };

    const requestBluetoothPermission = async () => {
        return new Promise(async (resolve, reject) => {
            if (Platform.OS === 'android') {
                try {
                    const granted = await PermissionsAndroid.request(
                        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
                        {
                            title: 'Permission Localisation',
                            message: `${appname} a besoin d\'accéder à votre emplacement pour utiliser le Bluetooth.`,
                            buttonNeutral: 'Demander plus tard',
                            buttonNegative: 'Annuler',
                            buttonPositive: 'OK',
                        },
                    );
                    if (granted === PermissionsAndroid.RESULTS.GRANTED) {
                        console.log('Permission accordée');
                        BleManager.enableBluetooth().then(() => {
                            console.log('Bluetooth activé');
                            resolve(granted)
                        }).catch((error) => {
                            console.log('Erreur lors de l\'activation du Bluetooth:', error);
                            reject(error)
                        });
                    } else {
                        console.log('Permission refusée');
                        reject('Permission refusée')
                    }
                } catch (err) {
                    console.warn(err);
                    reject('Permission refusée')
                }
            }
        })
    };

    const confirmAndPrint = async () => {
        // Only attempt printing on Android native
        if (Platform.OS !== 'android') {
            return Promise.reject(new Error('Printing only supported on Android'));
        }

        return new Promise((resolve, reject) => {
            try {
                PosPrinter.connectDevice(`ZCSPrint-66:11:22:33:44:55`)
                    .then((res) => {
                        PosPrinter.printTestReceipt(JSON.stringify({ item: __tbl_ecom_user, coopec, transaction, group, "out-delivery": true }))
                            .then((res) => resolve("Printer MACADDRESSE: `ZCSPrint-66:11:22:33:44:55`"))
                            .catch((err) => reject(err));
                    })
                    .catch((err) => reject(err));
            } catch (e) {
                console.log(e);
                return reject(e)
            }
        })
    };

    const __handlePrint = async () => {
        requestBluetoothPermission()
            .then(b => {
                confirmAndPrint()
                    .then(Y => {
                        Snackbar.show({
                            text: `${appname} a réussi à imprimer votre document !`,
                            duration: Snackbar.LENGTH_LONG,
                            backgroundColor: Colors.primaryColor
                        });
                    })
                    .catch(E => {
                        Snackbar.show({
                            text: `${appname} n'arrive pas à imprimer votre document !`,
                            duration: Snackbar.LENGTH_LONG,
                            backgroundColor: Colors.dangerColor
                        });
                    })
            })
            .catch(err => {
                Snackbar.show({
                    text: `Vous devez permettre à ${appname} à accéder à votre comp`,
                    duration: Snackbar.LENGTH_LONG,
                    backgroundColor: Colors.dangerColor
                });
            })
    };

    const _handleFinishTypingCode = async () => {
        const { code_livraison, id_transaction } = codes
        // setisloading(true)
        if (String(value) == String(code_livraison)) {
            setValue("");
            Netinfo.fetch().then(_ => {
                if (_.isConnected && _.isInternetReachable) {
                    setisloading(true)
                    onRunExternalRQST({
                        method: "PUT",
                        url: `/commandes/commande/validate/${transaction}`,
                        data: {
                            code_livraison,
                            id_livreur: realid,
                            id_transaction: transaction,
                            id_customer: id
                        }
                    }, (err, done) => {
                        setisloading(false)
                        if (done) {
                            const { status, data } = done;
                            if (status === 200) {
                                setshowc(false)
                                __handlePrint()
                                Snackbar.show({
                                    numberOfLines: 6,
                                    text: `La commande a été livré avec succès; `,
                                    duration: Snackbar.LENGTH_LONG,
                                    backgroundColor: Colors.dangerColor
                                });
                            } else {
                                Snackbar.show({
                                    numberOfLines: 6,
                                    text: `Assurez-vous que cet appareil est connecté sur internet avant de continuer`,
                                    duration: Snackbar.LENGTH_LONG,
                                    backgroundColor: Colors.successColor
                                });
                            }
                        } else {
                            Snackbar.show({
                                numberOfLines: 6,
                                text: `Assurez-vous que cet appareil est connecté sur internet avant de continuer`,
                                duration: Snackbar.LENGTH_LONG,
                                backgroundColor: Colors.successColor
                            });
                        }
                    })
                } else {
                    Snackbar.show({
                        numberOfLines: 6,
                        text: `Assurez-vous que cet appareil est connecté sur internet avant de continuer`,
                        duration: Snackbar.LENGTH_LONG,
                        backgroundColor: Colors.successColor
                    });
                }
            })
        } else {
            setValue("")
            Snackbar.show({
                numberOfLines: 6,
                text: `Désolé le code que vous avez entrer est incorrecte`,
                duration: Snackbar.LENGTH_LONG,
                backgroundColor: Colors.dangerColor
            });
        }
    };

    const _handleChangeState = async () => {
        // _handleChangeStateForClient()
        setshow(true)
        if (socket) {
            socket.emit("scanned", { ...route['params'] })
        }
    };

    const _handleChangeStateForClient = async () => {
        setshowc(false)
        setValue("");
        Netinfo.fetch().then(is => {
            if (is.isConnected && is.isInternetReachable) {
                setisloading(true)
                onRunExternalRQST({
                    url: `/commandes/commande/beforevalidation/${transaction}`,
                    method: "PUT",
                    data: {
                        id_transaction: transaction,
                        id_livreur: realid,
                        id_customer: id
                    }
                }, (err, done) => {
                    setisloading(false)
                    console.log('====================================');
                    console.log(done, err);
                    console.log('====================================');
                    if (done) {
                        const { status, data } = done;
                        if (status === 200) {
                            // setasstate(2)
                            setcodes(data)
                            setshowc(true)
                            // __handlePrint()
                        } else {
                            Snackbar.show({
                                numberOfLines: 6,
                                text: `Une erreur vient de se produire lors du transfert de la commande ${transaction} à ${appnamecompangyname}, réessayer un peu plus tard`,
                                duration: Snackbar.LENGTH_LONG,
                                backgroundColor: Colors.successColor
                            });
                        }
                    } else {
                        Snackbar.show({
                            numberOfLines: 6,
                            text: `Une erreur vient de se produire lors du transfert de la commande ${transaction} à ${appnamecompangyname}, réessayer un peu plus tard`,
                            duration: Snackbar.LENGTH_LONG,
                            backgroundColor: Colors.successColor
                        });
                    }
                })
            } else {
                Snackbar.show({
                    numberOfLines: 6,
                    text: `Assurez-vous que cet appareil est connecté sur internet avant de continuer`,
                    duration: Snackbar.LENGTH_LONG,
                    backgroundColor: Colors.successColor
                });
            }
        })
    };

    const loadCommandeByTransaction = async () => {
        // Use transaction from item (id_transaction was undefined in route.params)
        const txId = transaction || id;
        if (!txId) {
                        return;
        }

                onRunExternalRQST({
            method: "GET",
            url: `/commandes/list/bytransaction/${txId}`,
        }, (err, done) => {
                        if (done) {
                const { status, message, data } = done
                if (status === 200) {
                    const { count, rows } = data
                    console.log('====================================');
                    console.log('API rows:', rows);
                    console.log('====================================');
                    // Use API data if available, otherwise keep passed group (asgroup)
                    if (rows && rows.length > 0) {
                        // Normalize API rows to match renderItem expected structure
                        const normalizedRows = rows.map(row => {
                            // Handle different possible API response structures
                            const produit = row.__tbl_ecom_produit || row.produit || row.__tbl_ecom_produit_id;
                            const prix_unit = row.prix_unit || row.prix_unitaire || row.pu || 0;
                            const prix_total = row.prix_total || row.pt || row.prix_total_ttc || 0;
                            const qte = row.qte || row.quantite || row.quantity || 0;
                            const currency = row.currency || row.devise || 'CDF';
                            const __tbl_ecom_unitesmesure = row.__tbl_ecom_unitesmesure || row.unite || { unity: 'kg' };

                            return {
                                ...row,
                                // Ensure required nested objects exist
                                __tbl_ecom_produit: typeof produit === 'object' ? produit : {
                                    produit: produit || row.designation || row.nom_produit || 'Produit',
                                    image: row.image,
                                    description: row.description
                                },
                                prix_unit,
                                prix_total,
                                qte,
                                currency,
                                __tbl_ecom_unitesmesure,
                                __tbl_ecom_typelivraison: row.__tbl_ecom_typelivraison || item.__tbl_ecom_typelivraison,
                                __tbl_ecom_user: row.__tbl_ecom_user || item.__tbl_ecom_user,
                            };
                        });
                        // Les montants financiers (commissions, net) ne sont renvoyés que par
                        // la liste coopérative : on les conserve depuis le groupe reçu.
                        const financier = new Map((asgroup || []).map(g => [g.id, g]))
                        setgroup(normalizedRows.map(r => {
                            const f = financier.get(r.id) || (r.id === item?.id ? item : null)
                            return f ? { ...r, montant_commission_cooperative: f.montant_commission_cooperative, montant_commission_kivugreen: f.montant_commission_kivugreen, montant_net_producteur: f.montant_net_producteur } : r
                        }))
                    }
                } else {
                    Snackbar.show({
                        text: "Une erreur vient de se produire lors du chargement des informations",
                        backgroundColor: Colors.dangerColor,
                        numberOfLines: 4
                    })
                }
            } else {
                Snackbar.show({
                    text: "Une erreur vient de se produire lors du chargement des informations",
                    backgroundColor: Colors.dangerColor,
                    numberOfLines: 4
                })
            }
        })
    }

    React.useEffect(() => {
        loadCommandeByTransaction()
        // if (asstate === 3 && typeaccount === 2) socketConnection()

        // Initialize PosPrinter only on native platforms (not web/iOS simulator issues)
        if (Platform.OS !== 'web' && Platform.OS !== 'ios') {
            PosPrinter.init(false)
                .then((res) => {
                    // console.log('====================================');
                    // console.log(PosPrinter.isDebug(true));
                    // console.log('====================================');
                    // ()
                })
                .catch((err) => console.log('PosPrinter init error:', err));
        }
    }, []);

    // Fallback: if group is empty after load, build from item root fields
    React.useEffect(() => {
        if (group.length === 0 && item) {
            const { __tbl_ecom_produit, prix_unit, prix_total, qte, currency, __tbl_ecom_unitesmesure } = item;
            const { unity } = __tbl_ecom_unitesmesure || {};
            if (__tbl_ecom_produit) {
                const fallbackGroup = [{
                    transaction,
                    prix_unit,
                    prix_total,
                    qte,
                    currency,
                    __tbl_ecom_produit,
                    __tbl_ecom_typelivraison: item.__tbl_ecom_typelivraison,
                    __tbl_ecom_user: item.__tbl_ecom_user,
                    __tbl_ecom_unitesmesure,
                    createdAt: item.createdAt,
                }];
                console.log('Using fallback group from item root:', fallbackGroup);
                setgroup(fallbackGroup);
            }
        }
    }, [group.length, item, transaction]);

    // ----------------------------------------------------- Affichage
    const D = { bg: '#F3F6F4', vert: '#048343', vertPale: '#E9F6EF', ink: '#17251D', muted: '#5F6B66', soft: '#8A968F', line: '#E3EAE6', blanc: '#FFFFFF', piste: '#EDF2EF' };
    const TONS = { bon: { fg: '#067647', bg: '#E7F6EC' }, attention: { fg: '#B54708', bg: '#FEF3E2' }, critique: { fg: '#B42318', bg: '#FDECEA' }, info: { fg: '#1D4E89', bg: '#E6F0FA' }, neutre: { fg: '#5F6B66', bg: '#EEF2F0' } };
    const ombreCarte = Platform.OS === 'web' ? { boxShadow: '0 1px 2px rgba(16,40,28,0.05), 0 4px 14px rgba(16,40,28,0.04)' } : { elevation: 1 };
    const nb = (n, dec = 0) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: dec });
    const etatAff = ETATS_COMMANDE[asstate] || ETATS_COMMANDE[4];
    const devise = group[0]?.currency || item?.currency || 'CDF';
    const total = group.reduce((t, l) => t + (Number(l.prix_total) || 0), 0);
    // prix_total inclut les frais de livraison : on isole la valeur des produits (qte × prix unitaire).
    const valeurLigne = (l) => (Number(l.prix_unit) > 0 ? Number(l.qte) * Number(l.prix_unit) : Number(l.prix_total) || 0);
    const sousTotal = group.reduce((t, l) => t + valeurLigne(l), 0);
    const fraisLivraison = Math.max(0, total - sousTotal);
    const comCoop = group.reduce((t, l) => t + (Number(l.montant_commission_cooperative) || 0), 0);
    const comKg = group.reduce((t, l) => t + (Number(l.montant_commission_kivugreen) || 0), 0);
    const netConnu = group.some(l => l.montant_net_producteur !== null && l.montant_net_producteur !== undefined);
    const netProd = group.reduce((t, l) => t + (Number(l.montant_net_producteur) || 0), 0);
    const dateCmd = new Date(createdAt);
    // Lieu réel : adresse de livraison saisie (shipped_to). `lieux` du type de
    // livraison est la LISTE des points possibles, pas celui de la commande.
    const adresse = group.map(l => l.shipped_to).find(v => v && !/non sp[ée]cifi/i.test(String(v)));
    const lieu = adresse || libelleLieuLivraison(null, type);
    // Action disponible selon l'état et le profil (même logique que Renderbutton).
    const action = asstate === 2 && typeaccount === 1
        ? { label: 'Confirmer la livraison', icone: 'checkmark-done-outline', go: _handleChangeStateForClient, aide: 'Un code de vérification sera envoyé au client.' }
        : asstate === 3 && typeaccount === 2
            ? { label: `Transférer à ${appnamecompangyname}`, icone: 'qr-code-outline', go: _handleChangeState, aide: 'Affiche le QR code à scanner par le livreur.' }
            : null;
    const etapes = [
        { label: 'Commande passée', fait: true, detail: isNaN(dateCmd.getTime()) ? '' : dateCmd.toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) },
        { label: 'Paiement reçu', fait: asstate >= 2, detail: asstate === 0 ? 'En attente du paiement' : asstate === 1 ? 'Commande annulée' : 'Payée' },
        { label: 'Prise en charge', fait: asstate >= 2 && asstate !== 3 ? true : false, detail: asstate === 3 ? 'Prête à être transférée' : asstate >= 2 ? 'Remise au livreur' : '—' },
        { label: 'Livrée au client', fait: asstate === 4, detail: asstate === 4 ? 'Livraison confirmée' : 'En attente' },
    ];

    const Bloc = ({ titre, icone, children, droite }) => (
        <View style={{ backgroundColor: D.blanc, borderRadius: 18, borderWidth: 1, borderColor: D.line, padding: 18, marginBottom: 16, ...ombreCarte }}>
            {titre ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                    <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: D.vertPale, alignItems: 'center', justifyContent: 'center' }}>
                        <SafeIcon IconComponent={Ionicons} name={icone} size={16} color={D.vert} />
                    </View>
                    <Text style={{ flex: 1, fontFamily: 'mons', fontSize: 15, color: D.ink }}>{titre}</Text>
                    {droite}
                </View>
            ) : null}
            {children}
        </View>
    );
    const Info = ({ icone, label, valeur }) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
            <SafeIcon IconComponent={Ionicons} name={icone} size={15} color={D.muted} />
            <Text style={{ fontFamily: 'mons-a', fontSize: 13, color: D.muted, flex: 1 }}>{label}</Text>
            <Text style={{ fontFamily: 'mons-m', fontSize: 13, color: valeur ? D.ink : D.soft, textAlign: 'right', flexShrink: 1 }}>{valeur || 'Non renseigné'}</Text>
        </View>
    );
    const LigneMontant = ({ label, valeur, fort, moins }) => (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: fort ? 1 : 0, borderTopColor: D.line, marginTop: fort ? 4 : 0 }}>
            <Text style={{ fontFamily: fort ? 'mons-m' : 'mons-a', fontSize: 13, color: fort ? D.ink : D.muted }}>{label}</Text>
            <Text style={{ fontFamily: fort ? 'mons' : 'mons-m', fontSize: fort ? 15 : 13, color: D.ink }}>{moins ? '−' : ''}{nb(valeur)} {devise}</Text>
        </View>
    );

    return (
        <>
            <View style={{ flex: 1, backgroundColor: D.bg }}>
                <Title navigation={navigation} title={"Détail de la commande"} subtitle={transaction} />
                <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: action ? 140 : 60, width: '100%', maxWidth: 820, alignSelf: 'center' }}>
                    {/* Synthèse */}
                    <Bloc>
                        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                            <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: D.vertPale, alignItems: 'center', justifyContent: 'center' }}>
                                <SafeIcon IconComponent={Ionicons} name="receipt-outline" size={23} color={D.vert} />
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={{ fontFamily: 'mons-a', fontSize: 12, color: D.muted }}>Référence</Text>
                                <Text style={{ fontFamily: 'mons', fontSize: 16, color: D.ink }} selectable>{transaction}</Text>
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: TONS[etatAff.ton].bg }}>
                                <SafeIcon IconComponent={Ionicons} name={etatAff.icone} size={13} color={TONS[etatAff.ton].fg} />
                                <Text style={{ fontFamily: 'mons-m', fontSize: 12, color: TONS[etatAff.ton].fg }}>{etatAff.label}</Text>
                            </View>
                        </View>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 16 }}>
                            <View style={{ flexGrow: 1, flexBasis: 140, padding: 12, borderRadius: 12, backgroundColor: D.piste }}>
                                <Text style={{ fontFamily: 'mons-a', fontSize: 12, color: D.muted }}>Total de la commande</Text>
                                <Text style={{ fontFamily: 'mons', fontSize: 22, color: D.ink, marginTop: 2 }}>{nb(total)} <Text style={{ fontFamily: 'mons-m', fontSize: 14, color: D.muted }}>{devise}</Text></Text>
                                <Text style={{ fontFamily: 'mons-a', fontSize: 12, color: D.muted }}>{group.length} produit{group.length > 1 ? 's' : ''}</Text>
                            </View>
                            <View style={{ flexGrow: 1, flexBasis: 140, padding: 12, borderRadius: 12, backgroundColor: D.piste }}>
                                <Text style={{ fontFamily: 'mons-a', fontSize: 12, color: D.muted }}>Commandée le</Text>
                                <Text style={{ fontFamily: 'mons', fontSize: 16, color: D.ink, marginTop: 4 }}>{isNaN(dateCmd.getTime()) ? '—' : dateCmd.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}</Text>
                                <Text style={{ fontFamily: 'mons-a', fontSize: 12, color: D.muted }}>{isNaN(dateCmd.getTime()) ? '' : `à ${dateCmd.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`}</Text>
                            </View>
                        </View>
                    </Bloc>

                    {/* Part du membre (ouvert depuis les ventes d'un agriculteur) */}
                    {partMembre ? (
                        <Bloc titre={`Part de ${partMembre.nom || 'l\'agriculteur'}`} icone="person-outline">
                            <Text style={{ fontFamily: 'mons-a', fontSize: 12.5, color: D.muted, marginBottom: 6 }}>
                                {nb(partMembre.qte, 2)} {partMembre.unite} servis depuis ses lots, soit {nb((partMembre.part || 0) * 100)} % de la ligne commandée.
                            </Text>
                            <LigneMontant label="Montant attribué" valeur={partMembre.montant_brut} />
                            {partMembre.net_producteur !== null && partMembre.net_producteur !== undefined ? <LigneMontant label="Net producteur" valeur={partMembre.net_producteur} fort /> : null}
                        </Bloc>
                    ) : null}

                    {/* Produits */}
                    <Bloc titre="Produits commandés" icone="basket-outline">
                        {group.length === 0 ? (
                            <Text style={{ fontFamily: 'mons-a', fontSize: 13, color: D.muted }}>Chargement des lignes…</Text>
                        ) : group.map((l, i) => (
                            <View key={l.id || i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: D.line }}>
                                <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: D.vertPale, alignItems: 'center', justifyContent: 'center' }}>
                                    <SafeIcon IconComponent={Ionicons} name="leaf-outline" size={17} color={D.vert} />
                                </View>
                                <View style={{ flex: 1, minWidth: 0 }}>
                                    <Text style={{ fontFamily: 'mons', fontSize: 13.5, color: D.ink }} numberOfLines={2}>{l.__tbl_ecom_produit?.produit || 'Produit'}</Text>
                                    <Text style={{ fontFamily: 'mons-a', fontSize: 12, color: D.muted, marginTop: 1 }}>{nb(l.qte, 2)} {l.__tbl_ecom_unitesmesure?.unity || ''} × {nb(l.prix_unit)} {l.currency || devise}</Text>
                                </View>
                                <Text style={{ fontFamily: 'mons', fontSize: 13.5, color: D.ink }}>{nb(valeurLigne(l))} {l.currency || devise}</Text>
                            </View>
                        ))}
                        {fraisLivraison > 0.5 ? <LigneMontant label="Sous-total produits" valeur={sousTotal} /> : null}
                        {fraisLivraison > 0.5 ? <LigneMontant label="Livraison et frais" valeur={fraisLivraison} /> : null}
                        <LigneMontant label="Total payé par le client" valeur={total} fort />
                    </Bloc>

                    {/* Répartition financière (si disponible) */}
                    {comCoop > 0 || comKg > 0 || netConnu ? (
                        <Bloc titre="Répartition de la vente" icone="pie-chart-outline">
                            <LigneMontant label="Montant payé par le client" valeur={total} />
                            <LigneMontant label="Commission coopérative" valeur={comCoop} moins />
                            <LigneMontant label={`Commission ${appnamecompangyname}`} valeur={comKg} moins />
                            {netConnu ? <LigneMontant label="Net reversé aux producteurs" valeur={netProd} fort /> : null}
                        </Bloc>
                    ) : null}

                    {/* Client & livraison */}
                    <Bloc titre="Client & livraison" icone="person-circle-outline">
                        <Info icone="person-outline" label="Client" valeur={[nom, postnom].filter(Boolean).join(' ')} />
                        <Info icone="call-outline" label="Téléphone" valeur={phone} />
                        <Info icone="navigate-outline" label="Mode de livraison" valeur={type} />
                        <Info icone="location-outline" label="Lieu" valeur={lieu} />
                        {frais_livraison ? <Info icone="cash-outline" label="Frais de livraison" valeur={`${nb(frais_livraison, 2)} USD`} /> : null}
                    </Bloc>

                    {/* Suivi */}
                    <Bloc titre="Suivi" icone="git-commit-outline">
                        {asstate === 1 ? (
                            <Text style={{ fontFamily: 'mons-a', fontSize: 13, color: D.muted }}>Cette commande a été annulée.</Text>
                        ) : etapes.map((e, i) => (
                            <View key={e.label} style={{ flexDirection: 'row', gap: 12 }}>
                                <View style={{ alignItems: 'center' }}>
                                    <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: e.fait ? D.vert : D.piste, borderWidth: e.fait ? 0 : 1.5, borderColor: D.line }}>
                                        <SafeIcon IconComponent={Ionicons} name={e.fait ? 'checkmark' : 'ellipse-outline'} size={e.fait ? 14 : 8} color={e.fait ? '#FFFFFF' : D.soft} />
                                    </View>
                                    {i < etapes.length - 1 ? <View style={{ width: 2, flex: 1, minHeight: 18, backgroundColor: e.fait && etapes[i + 1].fait ? D.vert : D.line, marginVertical: 2 }} /> : null}
                                </View>
                                <View style={{ flex: 1, paddingBottom: i < etapes.length - 1 ? 12 : 0 }}>
                                    <Text style={{ fontFamily: e.fait ? 'mons' : 'mons-m', fontSize: 13.5, color: e.fait ? D.ink : D.muted }}>{e.label}</Text>
                                    {e.detail ? <Text style={{ fontFamily: 'mons-a', fontSize: 12, color: D.muted, marginTop: 1 }}>{e.detail}</Text> : null}
                                </View>
                            </View>
                        ))}
                    </Bloc>
                </ScrollView>

                {action ? (
                    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: 'rgba(243,246,244,0.96)', borderTopWidth: 1, borderTopColor: D.line }}>
                        <View style={{ width: '100%', maxWidth: 820, alignSelf: 'center' }}>
                            <Pressable onPress={action.go} style={{ height: 50, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: D.vert }}>
                                <SafeIcon IconComponent={Ionicons} name={action.icone} size={18} color="#FFFFFF" />
                                <Text style={{ fontFamily: 'mons', fontSize: 14.5, color: '#FFFFFF' }}>{action.label}</Text>
                            </Pressable>
                            <Text style={{ fontFamily: 'mons-a', fontSize: 12, color: D.muted, textAlign: 'center', marginTop: 6 }}>{action.aide}</Text>
                        </View>
                    </View>
                ) : null}
                <Spinner
                    overlayColor='rgba(0,0,0,.9)'
                    visible={isloading}
                    size={100}
                    color={Colors.primaryColor}
                    textContent={<View style={{ flexDirection: "column", alignContent: "center", alignItems: "center" }}>
                        <Text style={{ fontSize: 25, fontFamily: "mons", color: Colors.primaryColor }}>Traitement en cours</Text>
                        <Text style={{ fontFamily: "mons-e", color: Colors.primaryColor }}>Envoi de la requête en cours, veuillez patienter</Text>
                    </View>}
                    textStyle={{ alignSelf: "center" }}
                />
            </View>
            {/* ===================================== */}
            <Modal
                isVisible={show}
                animationIn={"bounceInUp"}
                animationOut={"bounceInUp"}
                avoidKeyboard={true}
                hasBackdrop={true}
                onBackButtonPress={() => {
                    setshow(false);
                    setisloading(false)
                    // socket.disconnect();
                }}
                onBackdropPress={() => {
                    setshow(false);
                    setisloading(false)
                    // socket.disconnect();
                }}
            >
                <View style={{ flex: 1, width: "100%", alignSelf: "center", height: 200, alignContent: "center", alignItems: "center" }}>
                    <View style={{ height: 400, borderRadius: 20, width: "100%", position: "absolute", bottom: -30, backgroundColor: Colors.whiteColor }}>
                        <View style={{ width: 120, height: 10, backgroundColor: Colors.primaryColor, borderRadius: 5, alignSelf: "center", marginVertical: 12 }} />
                        <View style={{ width: "96%", alignSelf: "center", alignContent: "center", alignItems: "center" }}>
                            <Text style={{ fontFamily: "mons", color: Colors.darkColor, fontSize: Dims.titletextsize }}>Transfert de commande</Text>
                            <Text style={{ fontFamily: "mons-e", color: Colors.darkColor, textAlign: "center" }}>Transfert de commande <Text style={{ fontFamily: "mons" }}>ID: {transaction}</Text> vers {appnamecompangyname}</Text>
                        </View>
                        <View style={{ position: "absolute", height: 400, alignContent: 'center', justifyContent: "center", alignItems: "center", alignSelf: "center" }} >
                            <QRCode
                                logoSize={50}
                                size={160}
                                value={encodeBase64({ string: String(transaction).concat(".").concat(id) })}
                                // logo={logoFromFile}
                                gradientDirection={[170, 0, 0, 0]}
                                color={Colors.primaryColor}
                                quietZone={5}
                                logoMargin={20}
                                linearGradient={['rgb(4,131,67)', 'rgb(255, 122,0)']}
                            />
                        </View>
                        <View style={{ width: 220, bottom: 10, position: "absolute", backgroundColor: Colors.primaryColor, borderRadius: 5, alignSelf: "center", marginVertical: 12 }}>
                            <TouchableHighlight
                                underlayColor={Colors.primaryColor}
                                style={[btn, {}]}
                                onPress={() => {
                                    setshow(false);
                                    setisloading(false)
                                }}
                            >
                                <Text style={{ color: Colors.whiteColor, fontFamily: "mons-b" }} >OK, déjà scanné</Text>
                            </TouchableHighlight>
                        </View>
                    </View>
                </View>
            </Modal>
            {/* ===================================== */}
            <Modal
                isVisible={showc}
                animationIn={"bounceInUp"}
                animationOut={"bounceInUp"}
                avoidKeyboard={true}
                hasBackdrop={true}
                onBackButtonPress={() => {
                    setshowc(false);
                    setisloading(false)
                    // socket.disconnect();
                }}
                onBackdropPress={() => {
                    setshowc(false);
                    setisloading(false)
                    // socket.disconnect();
                }}
            >
                <View style={{ flex: 1, width: "100%", alignSelf: "center", height: 200, alignContent: "center", alignItems: "center" }}>
                    <View style={{ height: 400, borderRadius: 20, width: "100%", position: "absolute", bottom: -30, backgroundColor: Colors.whiteColor }}>
                        <View style={{ width: 120, height: 10, backgroundColor: Colors.primaryColor, borderRadius: 5, alignSelf: "center", marginVertical: 12 }} />
                        <View style={{ width: "96%", alignSelf: "center", alignContent: "center", alignItems: "center" }}>
                            <Text style={{ fontFamily: "mons", color: Colors.darkColor, fontSize: Dims.titletextsize }}>Confirmation de livraison</Text>
                            <Text style={{ fontFamily: "mons-e", color: Colors.darkColor, textAlign: "center" }}>Livraison de la commande <Text style={{ fontFamily: "mons" }}>ID: {transaction}</Text> vers {nom} {postnom}</Text>
                        </View>
                        <View style={{ alignContent: 'center', justifyContent: "center", alignItems: "center", alignSelf: "center" }} >
                            <View style={{ paddingHorizontal: 20, marginTop: 10 }}>
                                <Divider style={{ marginBottom: 10 }} />
                                <Text style={{ fontFamily: "mons-e", textAlign: "center" }}>Nous avons envoyé un <Text style={{ fontFamily: "mons" }}>code</Text> au numéro <Text style={{ fontFamily: "mons" }}>{phone}</Text> du client {nom} {postnom} de  {CELL_COUNT} chiffres pour une vérification de livraison, <Text style={{ fontFamily: "mons" }}>entrer le code ici</Text></Text>
                            </View>
                            <CodeField
                                ref={ref}
                                {...props}
                                caretHidden={false}
                                // Use `caretHidden={false}` when users can't paste a text value, because context menu doesn't appear
                                value={value}
                                onChangeText={setValue}
                                cellCount={CELL_COUNT}
                                rootStyle={{ marginTop: 10 }}
                                keyboardType="number-pad"
                                onEndEditing={(e) => {
                                    e.preventDefault()
                                    _handleFinishTypingCode()
                                }}
                                textContentType="oneTimeCode"
                                renderCell={({ index, symbol, isFocused }) => (
                                    <Text
                                        key={index}
                                        style={[cel, { fontFamily: "mons", justifyContent: "center", alignContent: "center", alignItems: "center", alignSelf: "center", paddingTop: 5 }, isFocused && { borderColor: '#000' }]}
                                        onLayout={getCellOnLayoutHandler(index)}>
                                        {symbol || (isFocused ? <Cursor /> : null)}
                                    </Text>
                                )}
                            />
                        </View>
                        <View style={{ width: "100%", paddingHorizontal: 20, bottom: 10, position: "absolute", backgroundColor: Colors.whiteColor, borderRadius: 5, alignSelf: "center", marginVertical: 12 }}>
                            <TouchableHighlight
                                underlayColor={Colors.primaryColor}
                                style={[btn, { marginBottom: 5 }]}
                                onPress={() => {
                                    _handleChangeStateForClient()
                                }}
                            >
                                <Text style={{ color: Colors.whiteColor, fontFamily: "mons-b" }} >Code non reçu ?, renvoyer le code</Text>
                            </TouchableHighlight>
                            <TouchableHighlight
                                underlayColor={Colors.primaryColor}
                                style={[btn, { backgroundColor: Colors.whiteColor }]}
                                onPress={() => {
                                    setshowc(false);
                                    setisloading(false)
                                }}
                            >
                                <Text style={{ color: Colors.pInRGBA, fontFamily: "mons-b" }} >Annuler</Text>
                            </TouchableHighlight>
                        </View>
                    </View>
                </View>
            </Modal>
        </>

    )
}
