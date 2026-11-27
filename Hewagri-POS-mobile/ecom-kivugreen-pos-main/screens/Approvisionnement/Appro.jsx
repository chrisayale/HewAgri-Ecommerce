import * as React from 'react'
import { Title } from '../../components/Title/Title';
import { TouchableOpacity, View, TextInput, Text, ScrollView, StyleSheet, Platform, Alert, KeyboardAvoidingView, Keyboard, Dimensions, FlatList, ActivityIndicator } from 'react-native';
import { Colors } from '../../assets/colors/Colors';
import { Dims } from '../../assets/dimensions/Dimemensions';
import Snackbar from 'react-native-snackbar';
import { onRunExternalRQST } from '../../services/communications';
import { addDays, belongsToThisCooperative, checkIfExpired, decodeBase64, formatDate, randomLongNumber, randomString, unixToDate } from '../../assets/helper/helper.all';
import DialogBox from 'react-native-dialogbox';
import { routes } from '../../assets/helper/helper.routes';
import { BarcodereaderComponenent } from '../../components/Scanner/ScannerComponent';
import PosPrinter from 'react-native-pos-printer';
import { Entypo, MaterialIcons, Ionicons, Feather } from '@expo/vector-icons';
import { Layout } from '../../assets/styles/Styles';

const { width: screenWidth } = Dimensions.get('window')
const isDesktop = screenWidth >= Layout.breakpoints.lg
const isTablet = screenWidth >= Layout.breakpoints.md && screenWidth < Layout.breakpoints.lg

const responsiveStyle = {
    container: {
        flex: 1,
        width: isDesktop ? '50%' : '100%',
        maxWidth: isDesktop ? 600 : '100%',
        alignSelf: 'center',
    },
}

export const ApprovisionnemtScreen = ({ route, navigation }) => {

    const [isloading, setisloading] = React.useState(false)
    const [products, setproducts] = React.useState([])
    const ref = React.useRef();
    const { num_enregistrement, sigle, cooperative, adresse, __tbl_ecom_users } = global.coopec || {}
    const dialogbox = ref
    const [rescann, setrescann] = React.useState(false)
    const [customer, setcustomer] = React.useState({})

    // Scanner state
    const [showScanner, setShowScanner] = React.useState(false)
    const [scannerError, setScannerError] = React.useState(null)
    const [scannerKey, setScannerKey] = React.useState(0)

    // State for code search (mode: 'code')
    const [searchCode, setSearchCode] = React.useState('')
    const [searchCodeValid, setSearchCodeValid] = React.useState(null)
    const [searchCodeMember, setSearchCodeMember] = React.useState({})

    // State for name search (mode: 'name')
    const [searchName, setSearchName] = React.useState('')
    const [nameSearchResults, setNameSearchResults] = React.useState([])
    const [isSearchingNames, setIsSearchingNames] = React.useState(false)
    const [selectedMember, setSelectedMember] = React.useState(null)

    // State for scan mode selection
    const [scanMode, setScanMode] = React.useState('qr') // 'qr', 'code', 'name'

    // Mode configuration
    const MODES = [
        { id: 'qr', label: 'Scanner QR', icon: Ionicons, iconName: 'qr-code', desc: 'Caméra / Webcam' },
        { id: 'code', label: 'Recherche par code', icon: Entypo, iconName: 'keyboard', desc: 'QR / ID / Carte' },
        { id: 'name', label: 'Recherche par nom', icon: Feather, iconName: 'user-check', desc: 'Nom / Prénom' },
    ]

    const onLoadProducts = async () => {
        setisloading(true)
        onRunExternalRQST({
            url: "/produits/list",
            method: "GET",
        }, (err, done) => {
            setisloading(false)
            if (done) {
                const { message, status, data } = done;
                if (status === 200) {
                    const { rows } = data;
                    setproducts(rows)
                } else {
                    Snackbar.show({
                        text: "Une erreur inconnue vient de se produire ! Vérifier la connexion internet puis réessayer",
                        duration: Snackbar.LENGTH_SHORT,
                        backgroundColor: Colors.dangerColor
                    });
                }
            } else {
                Snackbar.show({
                    text: "Une erreur inconnue vient de se produire !",
                    duration: Snackbar.LENGTH_SHORT,
                    backgroundColor: Colors.dangerColor
                });
            }
        })
    }

    React.useEffect(() => {
        onLoadProducts()
        if (Platform.OS !== 'web') {
          PosPrinter.init(false)
              .then((res) => { })
              .catch((err) => console.log(err));
        }
    }, []);

    // Cleanup scanner when mode changes away from QR
    React.useEffect(() => {
        if (scanMode !== 'qr') {
            setShowScanner(false)
            setScannerError(null)
        }
    }, [scanMode])

    // Handle mode change
    const handleModeChange = (modeId) => {
        setScanMode(modeId)
        // Reset all states
        setSearchCode('')
        setSearchCodeValid(null)
        setSearchCodeMember({})
        setSearchName('')
        setNameSearchResults([])
        setSelectedMember(null)
        setScannerError(null)

        if (modeId === 'qr') {
            setShowScanner(true)
            setScannerKey(prev => prev + 1) // Remount scanner
        } else {
            setShowScanner(false)
        }
    }

    // Validate manual QR code input (for 'code' mode)
    const validateSearchCode = async (code) => {
        if (!code || code.trim().length === 0) {
            setSearchCodeValid(false)
            return
        }

        setisloading(true)
        const trimmedCode = code.trim()

        try {
            // Try to decode as base64 first (QR code format)
            const decoded = decodeBase64({ string: trimmedCode })

            if (decoded !== false) {
                const [expiresin, id_customer, id_coopec] = String(decoded).split(".")
                if (expiresin && id_customer && id_coopec) {
                    await verifyMemberByCode({ id_customer, id_coopec, expiresin, source: 'qr' })
                    return
                }
            }

            // Try as member ID directly
            if (/^\d+$/.test(trimmedCode)) {
                await verifyMemberByCode({ id_customer: trimmedCode, source: 'member_id' })
                return
            }

            // Try as member card number
            await verifyMemberByCard({ card: trimmedCode })

        } catch (error) {
            console.error('Code validation error:', error)
            setSearchCodeValid(false)
            Snackbar.show({
                text: "Code invalide ou non reconnu",
                duration: Snackbar.LENGTH_LONG,
                backgroundColor: Colors.dangerColor
            })
        } finally {
            setisloading(false)
        }
    }

    // Verify member by ID (used by code search)
    const verifyMemberByCode = async ({ id_customer, id_coopec, expiresin, source }) => {
        onRunExternalRQST({
            method: "GET",
            url: `/users/user/${id_customer}`,
        }, (err, done) => {
            if (done) {
                const { status, message, data } = done;
                if (status === 200) {
                    const memberData = data

                    // Check cooperative match if provided
                    if (id_coopec && !belongsToThisCooperative({ id_cooperative: id_coopec })) {
                        setSearchCodeValid(false)
                        dialogbox.current.confirm({
                            title: "Carte non autorisée",
                            content: `Cette opération ne peut être effectuée car la carte scannée appartient à une coopérative autre que ${cooperative}, essayer avec une autre carte`,
                            ok: {
                                text: "Réessayer",
                                style: { fontFamily: "mons", color: Colors.primaryColor },
                                callback: () => { setSearchCodeValid(null) }
                            },
                            cancel: {
                                text: "Annuler",
                                style: { fontFamily: "mons-e", color: Colors.primaryColor },
                                callback: () => navigation.navigate(routes['home'])
                            }
                        })
                        return
                    }

                    // Check expiration if provided
                    if (expiresin && checkIfExpired({ unix: expiresin })) {
                        setSearchCodeValid(false)
                        dialogbox.current.confirm({
                            title: "Carte expirée",
                            content: `Cette opération ne peut être effectuée car la carte a déjà expiré; sa date d'expiration est ${unixToDate({ unix: expiresin })}, essayer avec une autre carte`,
                            ok: {
                                text: "Réessayer",
                                style: { fontFamily: "mons", color: Colors.primaryColor },
                                callback: () => { setSearchCodeValid(null) }
                            },
                            cancel: {
                                text: "Annuler",
                                style: { fontFamily: "mons-e", color: Colors.primaryColor },
                                callback: () => navigation.navigate(routes['home'])
                            }
                        })
                        return
                    }

                    setSearchCodeValid(true)
                    setSearchCodeMember(memberData)
                    Snackbar.show({
                        text: "Code validé avec succès ! Membre trouvé.",
                        duration: Snackbar.LENGTH_LONG,
                        backgroundColor: Colors.primaryColor
                    })

                    setTimeout(() => {
                        navigation.navigate(routes['storagemaker'], {
                            customer: memberData,
                            item: source === 'qr' ? `${expiresin}.${id_customer}.${id_coopec || global.idcooperative}` : `${Date.now()}.${id_customer}.${global.idcooperative}`,
                            cooperative: global.coopec,
                            products
                        })
                    }, 1500)

                } else {
                    setSearchCodeValid(false)
                    Snackbar.show({
                        text: "Membre non trouvé pour ce code",
                        duration: Snackbar.LENGTH_LONG,
                        backgroundColor: Colors.dangerColor
                    })
                }
            } else {
                setSearchCodeValid(false)
                Snackbar.show({
                    text: "Erreur de connexion lors de la vérification",
                    duration: Snackbar.LENGTH_LONG,
                    backgroundColor: Colors.dangerColor
                })
            }
        })
    }

    // Verify member by card number
    const verifyMemberByCard = async ({ card }) => {
        onRunExternalRQST({
            method: "GET",
            url: `/members/list/bycooperative/${global.idcooperative}`,
        }, (err, done) => {
            if (done) {
                const { status, message, data } = done;
                if (status === 200) {
                    const { rows } = data || {}
                    const member = rows.find(m => m.carte === card || m.__tbl_ecom_hasmembers?.carte === card)

                    if (member) {
                        const memberData = member.__tbl_ecom_user || member
                        setSearchCodeValid(true)
                        setSearchCodeMember(memberData)
                        Snackbar.show({
                            text: "Carte membre validée avec succès !",
                            duration: Snackbar.LENGTH_LONG,
                            backgroundColor: Colors.primaryColor
                        })

                        setTimeout(() => {
                            navigation.navigate(routes['storagemaker'], {
                                customer: memberData,
                                item: `${Date.now()}.${memberData.id}.${global.idcooperative}`,
                                cooperative: global.coopec,
                                products
                            })
                        }, 1500)
                    } else {
                        setSearchCodeValid(false)
                        Snackbar.show({
                            text: "Aucun membre trouvé avec ce numéro de carte",
                            duration: Snackbar.LENGTH_LONG,
                            backgroundColor: Colors.dangerColor
                        })
                    }
                } else {
                    setSearchCodeValid(false)
                    Snackbar.show({
                        text: "Erreur lors de la recherche du membre",
                        duration: Snackbar.LENGTH_LONG,
                        backgroundColor: Colors.dangerColor
                    })
                }
            } else {
                setSearchCodeValid(false)
                Snackbar.show({
                    text: "Erreur de connexion",
                    duration: Snackbar.LENGTH_LONG,
                    backgroundColor: Colors.dangerColor
                })
            }
        })
    }

    // Search members by name (for 'name' mode)
    const searchMembersByName = async (query) => {
        if (!query || query.trim().length < 2) {
            setNameSearchResults([])
            return
        }

        setIsSearchingNames(true)
        const trimmedQuery = query.trim()

        onRunExternalRQST({
            method: "GET",
            url: `/users/list/byname/${trimmedQuery}`,
        }, (err, done) => {
            setIsSearchingNames(false)
            if (done) {
                const { status, message, data } = done;
                if (status === 200 && data?.rows?.length > 0) {
                    // Filter to only cooperative members
                    const users = data.rows
                    onRunExternalRQST({
                        method: "GET",
                        url: `/members/list/bycooperative/${global.idcooperative}`,
                    }, (err2, done2) => {
                        if (done2) {
                            const { status: status2, data: data2 } = done2;
                            if (status2 === 200) {
                                const { rows: members } = data2 || {}
                                const memberUserIds = new Set(members.map(m => m.__tbl_ecom_user?.id || m.TblEcomUserId).filter(Boolean))
                                const filtered = users.filter(u => memberUserIds.has(u.id))
                                setNameSearchResults(filtered)
                            } else {
                                setNameSearchResults([])
                                Snackbar.show({
                                    text: "Erreur lors de la vérification des membres",
                                    duration: Snackbar.LENGTH_LONG,
                                    backgroundColor: Colors.dangerColor
                                })
                            }
                        } else {
                            setNameSearchResults([])
                            Snackbar.show({
                                text: "Erreur de connexion",
                                duration: Snackbar.LENGTH_LONG,
                                backgroundColor: Colors.dangerColor
                            })
                        }
                    })
                } else {
                    setNameSearchResults([])
                }
            } else {
                setNameSearchResults([])
                Snackbar.show({
                    text: "Erreur de connexion",
                    duration: Snackbar.LENGTH_LONG,
                    backgroundColor: Colors.dangerColor
                })
            }
        })
    }

    // Handle QR scan callback
    const handleQRScan = async (d) => {
        const { data, target, type } = d;
        setrescann(false)

        if (type === 'manual') {
            await validateSearchCode(data)
            return
        }

        const str = decodeBase64({ string: data });

        if (str !== false) {
            const [expiresin, id_customer, id_coopec] = String(str).split(".");
            if (expiresin && id_customer && id_coopec) {
                if (!checkIfExpired({ unix: expiresin })) {
                    if (belongsToThisCooperative({ id_cooperative: id_coopec })) {
                        Snackbar.show({
                            text: "Scan réussi; Chargement en cours ...",
                            duration: Snackbar.LENGTH_LONG,
                            backgroundColor: Colors.primaryColor
                        });
                        navigation.navigate(routes['storagemaker'], { customer, item: str, cooperative: global.coopec, products })
                    } else {
                        ref.current.confirm({
                            title: "Carte non autorisée",
                            content: `Cette opération ne peut être effectuée car la carte scannée appartient à une coopérative autre que ${cooperative}, essayer avec une autre carte`,
                            ok: {
                                text: "Réessayer",
                                style: { fontFamily: "mons", color: Colors.primaryColor },
                                callback: () => { setrescann(true) }
                            },
                            cancel: {
                                text: "Annuler",
                                style: { fontFamily: "mons-e", color: Colors.primaryColor },
                                callback: () => navigation.navigate(routes['home'])
                            }
                        })
                    }
                } else {
                    dialogbox.current.confirm({
                        title: "Carte expirée",
                        content: `Cette opération ne peut être effectuée car la carte a déjà expiré; sa date d'expiration est ${unixToDate({ unix: expiresin })}, essayer avec une autre carte`,
                        ok: {
                            text: "Réessayer",
                            style: { fontFamily: "mons", color: Colors.primaryColor },
                            callback: () => { setrescann(true) }
                        },
                        cancel: {
                            text: "Annuler",
                            style: { fontFamily: "mons-e", color: Colors.primaryColor },
                            callback: () => navigation.navigate(routes['home'])
                        }
                    })
                }
            } else {
                dialogbox.current.confirm({
                    title: "Lecteur QR Code",
                    content: "Le QRCode scanné est incorrect, veuillez scanner un QRCode qui est correcte",
                    ok: {
                        text: "Réessayer",
                        style: { fontFamily: "mons", color: Colors.primaryColor },
                        callback: () => { setrescann(true) }
                    },
                    cancel: {
                        text: "Annuler",
                        style: { fontFamily: "mons-e", color: Colors.primaryColor },
                        callback: () => navigation.navigate("tabs")
                    }
                })
            }
        } else {
            dialogbox.current.confirm({
                title: "Lecteur QR Code",
                content: "Le QRCode scanné est incorrect, veuillez scanner un QRCode qui est correcte",
                ok: {
                    text: "Réessayer",
                    style: { fontFamily: "mons", color: Colors.primaryColor },
                    callback: () => { setrescann(true) }
                },
                cancel: {
                    text: "Annuler",
                    style: { fontFamily: "mons-e", color: Colors.primaryColor },
                    callback: () => navigation.navigate("tabs")
                }
            })
        }
    }

    // Handle scanner permission/error
    const handleScannerError = (error) => {
        setScannerError(error)
        setShowScanner(false)
    }

    const retryScanner = () => {
        setScannerError(null)
        setScannerKey(prev => prev + 1)
        setShowScanner(true)
    }

    const renderModeButton = (mode) => {
        const isActive = scanMode === mode.id
        const IconComponent = mode.icon
        return (
            <TouchableOpacity
                key={mode.id}
                onPress={() => handleModeChange(mode.id)}
                activeOpacity={0.85}
                style={[
                    styles.modeButton,
                    isActive && styles.modeButtonActive,
                ]}
            >
                <View style={styles.modeButtonWrapper}>
                    <View style={styles.modeButtonContent}>
                        <IconComponent
                            name={mode.iconName}
                            size={28}
                            color={isActive ? Colors.whiteColor : Colors.primaryColor}
                        />
                        <Text style={[styles.modeButtonLabel, isActive && styles.modeButtonLabelActive]}>
                            {mode.label}
                        </Text>
                    </View>
                    <Text style={[styles.modeButtonDesc, isActive && styles.modeButtonDescActive]}>
                        {mode.desc}
                    </Text>
                </View>
            </TouchableOpacity>
        )
    }

    const renderQRScannerView = () => {
        if (scannerError) {
            return (
                <View style={styles.scannerErrorContainer}>
                    <MaterialIcons name="camera-off" size={48} color={Colors.dangerColor} style={{ marginBottom: 16 }} />
                    <Text style={styles.scannerErrorTitle}>Caméra indisponible</Text>
                    <Text style={styles.scannerErrorMessage}>
                        {scannerError.message || 'Impossible d\'accéder à la caméra. Vérifiez les permissions du navigateur/application.'}
                    </Text>
                    <View style={styles.scannerErrorActions}>
                        <TouchableOpacity
                            onPress={retryScanner}
                            activeOpacity={0.85}
                            style={styles.actionButton}
                        >
                            <Text style={styles.actionButtonText}>Réessayer le scan</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={() => handleModeChange('code')}
                            activeOpacity={0.85}
                            style={[styles.actionButton, styles.actionButtonSecondary]}
                        >
                            <Text style={styles.actionButtonText}>Saisir un code à la place</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )
        }

        if (!showScanner) {
            return (
                <View style={styles.scannerPlaceholder}>
                    <MaterialIcons name="camera" size={48} color={Colors.greyColor} style={{ marginBottom: 16 }} />
                    <Text style={styles.scannerPlaceholderTitle}>Scanner QR</Text>
                    <Text style={styles.scannerPlaceholderMessage}>
                        Appuyez sur le bouton « Scanner QR » pour ouvrir la caméra
                    </Text>
                </View>
            )
        }

        return (
            <View style={[styles.scannerSection, { flex: 1 }]}>
                <BarcodereaderComponenent
                    navigation={navigation}
                    key={scannerKey}
                    rescann={rescann}
                    instructionTitle="Approvisionnement — Enregistrement de production"
                    instructionMessage="Scannez le QR code de la carte du membre pour enregistrer sa production."
                    cb={handleQRScan}
                />
            </View>
        )
    }

    const renderCodeSearchView = () => {
        return (
            <View style={[styles.inputSection, responsiveStyle.inputContainer]}>
                <Text style={styles.sectionTitle}>Recherche par code</Text>
                <Text style={styles.sectionDesc}>
                    Collez ou saisissez un code QR (base64), un ID membre ou un numéro de carte
                </Text>

                <TextInput
                    style={[
                        styles.textInput,
                        searchCodeValid === true && styles.textInputValid,
                        searchCodeValid === false && styles.textInputError
                    ]}
                    value={searchCode}
                    onChangeText={(text) => {
                        setSearchCode(text)
                        if (searchCodeValid !== null) setSearchCodeValid(null)
                    }}
                    placeholder="Code QR / ID Membre / N° Carte"
                    placeholderTextColor={Colors.greyColor}
                    maxLength={200}
                    autoCapitalize="none"
                    autoCompleteType="off"
                    onSubmitEditing={validateSearchCode}
                />

                <View style={styles.inputActions}>
                    <TouchableOpacity
                        onPress={() => validateSearchCode(searchCode)}
                        disabled={isloading || !searchCode.trim()}
                        activeOpacity={0.85}
                        style={[styles.actionButton, !searchCode.trim() && styles.buttonDisabled]}
                    >
                        <Text style={styles.actionButtonText}>
                            {isloading ? 'Validation...' : 'Valider le code'}
                        </Text>
                    </TouchableOpacity>

                    {searchCodeValid !== null && (
                        <View style={[
                            styles.validationResult,
                            searchCodeValid ? styles.validationSuccess : styles.validationError
                        ]}>
                            <MaterialIcons
                                name={searchCodeValid ? 'check-circle' : 'cancel'}
                                size={20}
                                color={searchCodeValid ? Colors.successColor : Colors.dangerColor}
                            />
                            <Text style={[
                                styles.validationText,
                                searchCodeValid ? styles.validationSuccessText : styles.validationErrorText
                            ]}>
                                {searchCodeValid
                                    ? `Membre trouvé: ${searchCodeMember?.nom} ${searchCodeMember?.postnom}`
                                    : 'Code invalide ou membre non trouvé'}
                            </Text>
                        </View>
                    )}
                </View>
            </View>
        )
    }

    const renderNameSearchView = () => {
        return (
            <View style={[styles.inputSection, responsiveStyle.inputContainer]}>
                <Text style={styles.sectionTitle}>Recherche par nom</Text>
                <Text style={styles.sectionDesc}>
                    Saisissez le nom ou prénom du membre pour le retrouver
                </Text>

                <TextInput
                    style={styles.textInput}
                    value={searchName}
                    onChangeText={(text) => {
                        setSearchName(text)
                        setSelectedMember(null)
                    }}
                    placeholder="Nom ou prénom du membre"
                    placeholderTextColor={Colors.greyColor}
                    maxLength={50}
                    autoCapitalize="words"
                    autoCompleteType="off"
                    onSubmitEditing={() => searchMembersByName(searchName)}
                />

                <View style={styles.inputActions}>
                    <TouchableOpacity
                        onPress={() => searchMembersByName(searchName)}
                        disabled={isSearchingNames || !searchName.trim()}
                        activeOpacity={0.85}
                        style={[styles.actionButton, !searchName.trim() && styles.buttonDisabled]}
                    >
                        <Text style={styles.actionButtonText}>
                            {isSearchingNames ? (
                                <>
                                    <ActivityIndicator size="small" color={Colors.whiteColor} style={{ marginRight: 8 }} />
                                    Recherche...
                                </>
                            ) : 'Rechercher'}
                        </Text>
                    </TouchableOpacity>
                </View>

                {nameSearchResults.length > 0 && (
                    <View style={styles.resultsSection}>
                        <Text style={styles.resultsTitle}>
                            {nameSearchResults.length} membre{nameSearchResults.length > 1 ? 's' : ''} trouvé{nameSearchResults.length > 1 ? 's' : ''}
                        </Text>
                        <FlatList
                            data={nameSearchResults}
                            keyExtractor={(item) => String(item.id)}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    onPress={() => {
                                        setSelectedMember(item)
                                        // Verify member belongs to cooperative before proceeding
                                        onRunExternalRQST({
                                            method: "GET",
                                            url: `/members/list/bycooperative/${global.idcooperative}`,
                                        }, (err2, done2) => {
                                            if (done2) {
                                                const { status: status2, data: data2 } = done2;
                                                if (status2 === 200) {
                                                    const { rows: members } = data2 || {}
                                                    const memberExists = members.some(m =>
                                                        m.__tbl_ecom_user?.id === item.id || m.TblEcomUserId === item.id
                                                    )
                                                    if (memberExists) {
                                                        navigation.navigate(routes['storagemaker'], {
                                                            customer: item,
                                                            item: `${Date.now()}.${item.id}.${global.idcooperative}`,
                                                            cooperative: global.coopec,
                                                            products
                                                        })
                                                    } else {
                                                        Snackbar.show({
                                                            text: "Ce membre n'appartient pas à votre coopérative",
                                                            duration: Snackbar.LENGTH_LONG,
                                                            backgroundColor: Colors.dangerColor
                                                        })
                                                    }
                                                }
                                            }
                                        })
                                    }}
                                    activeOpacity={0.85}
                                    style={styles.resultItem}
                                >
                                    <View style={styles.resultItemContent}>
                                        <View style={styles.resultItemAvatar}>
                                            <MaterialIcons name="person" size={24} color={Colors.primaryColor} />
                                        </View>
                                        <View style={styles.resultItemInfo}>
                                            <Text style={styles.resultItemName}>
                                                {item.nom} {item.postnom} {item.prenom || ''}
                                            </Text>
                                            <Text style={styles.resultItemPhone}>
                                                {item.phone || '—'}
                                            </Text>
                                        </View>
                                        <MaterialIcons name="chevron-right" size={20} color={Colors.greyColor} />
                                    </View>
                                </TouchableOpacity>
                            )}
                            ItemSeparatorComponent={() => <View style={styles.resultSeparator} />}
                            ListFooterComponent={
                                <View style={styles.resultsFooter}>
                                    <Text style={styles.resultsFooterText}>
                                        Appuyez sur un membre pour sélectionner
                                    </Text>
                                </View>
                            }
                        />
                    </View>
                )}

                {selectedMember && (
                    <View style={[styles.validationResult, styles.validationSuccess]}>
                        <MaterialIcons name="check-circle" size={20} color={Colors.successColor} />
                        <Text style={styles.validationSuccessText}>
                            Membre sélectionné: {selectedMember.nom} {selectedMember.postnom} {selectedMember.prenom || ''}
                        </Text>
                    </View>
                )}
            </View>
        )
    }

    const renderHelpSection = () => {
        return (
            <View style={styles.infoSection}>
                <View style={styles.infoTitleRow}>
                    <Entypo name="help-with-circle" size={20} color={Colors.primaryColor} />
                    <Text style={styles.infoTitle}>Comment ça marche</Text>
                </View>
                <View style={styles.infoList}>
                    {MODES.map((mode, index) => (
                        <View key={mode.id} style={styles.infoItem}>
                            <View style={styles.infoItemIcon}>
                                <mode.icon name={mode.iconName} size={20} color={Colors.primaryColor} />
                            </View>
                            <View style={styles.infoItemContent}>
                                <Text style={styles.infoItemLabel}>{mode.label}</Text>
                                <Text style={styles.infoItemDesc}>{mode.desc}</Text>
                            </View>
                        </View>
                    ))}
                </View>
            </View>
        )
    }

    return (
        <>
            <Title
                title={"Approvisionnement"}
                subtitle={"Approvisionnement stock coopérative"}
                navigation={navigation}
            />
            <KeyboardAvoidingView
                style={styles.mainContainer}
                behavior={Platform.OS === 'web' ? 'padding' : 'height'}
                keyboardVerticalOffset={Platform.OS === 'web' ? 0 : 90}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    showsHorizontalScrollIndicator={false}
                    showsVerticalScrollIndicator={false}
                    keyboardDismissMode="interactive"
                    keyboardShouldPersistTaps="handled"
                >
                    <View style={[styles.contentContainer, responsiveStyle.container]}>
                        {/* Mode Selection Tabs */}
                        <View style={styles.modeSelector}>
                            {MODES.map(renderModeButton)}
                        </View>

                        {/* Active Mode Content */}
                        <View style={styles.activeContent}>
                            {scanMode === 'qr' && renderQRScannerView()}
                            {scanMode === 'code' && renderCodeSearchView()}
                            {scanMode === 'name' && renderNameSearchView()}
                        </View>

                        {/* Help/Info Section */}
                        {renderHelpSection()}
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
            <DialogBox ref={ref} isOverlayClickClose={false} />
        </>
    )
}

const styles = StyleSheet.create({
    mainContainer: {
        flex: 1,
        backgroundColor: Colors.whiteColor,
    },
    scrollContent: {
        flexGrow: 1,
        paddingBottom: 40,
    },
    contentContainer: {
        flex: 1,
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 24,
    },
    modeSelector: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        marginBottom: 24,
        gap: 10,
    },
    modeButton: {
        flex: 1,
        minWidth: 150,
        maxWidth: 180,
        backgroundColor: Colors.whiteColor,
        borderWidth: 2,
        borderColor: Colors.primaryColor,
        borderRadius: 14,
        padding: 18,
        alignItems: 'center',
        shadowColor: Colors.shadowColor || '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
        elevation: 2,
    },
    modeButtonActive: {
        backgroundColor: Colors.primaryColor,
        borderColor: Colors.primaryColor,
        shadowOpacity: 0.15,
        shadowRadius: 6,
        elevation: 4,
    },
    modeButtonContent: {
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
    },
    modeButtonLabel: {
        fontFamily: "mons-b",
        fontSize: 15,
        color: Colors.primaryColor,
        textAlign: 'center',
    },
    modeButtonLabelActive: {
        color: Colors.whiteColor,
    },
    modeButtonDesc: {
        fontFamily: "mons-e",
        fontSize: 11,
        color: Colors.greyColor,
        textAlign: 'center',
    },
    modeButtonDescActive: {
        color: 'rgba(255,255,255,0.85)',
    },
    activeContent: {
        minHeight: 320,
    },
    scannerSection: {
        flex: 1,
        minHeight: 400,
    },
    scannerPlaceholder: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 32,
        backgroundColor: Colors.pillColor,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: Colors.borderColor,
    },
    scannerPlaceholderTitle: {
        fontFamily: "mons-b",
        fontSize: 18,
        color: Colors.textColor,
        marginBottom: 8,
    },
    scannerPlaceholderMessage: {
        fontFamily: "mons-e",
        fontSize: 13,
        color: Colors.greyColor,
        textAlign: 'center',
    },
    scannerErrorContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 32,
        backgroundColor: '#FDEDEC',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: Colors.dangerColor,
    },
    scannerErrorTitle: {
        fontFamily: "mons-b",
        fontSize: 18,
        color: Colors.dangerColor,
        marginBottom: 8,
    },
    scannerErrorMessage: {
        fontFamily: "mons-e",
        fontSize: 13,
        color: Colors.textColor,
        textAlign: 'center',
        marginBottom: 20,
    },
    scannerErrorActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 12,
    },
    inputSection: {
        backgroundColor: Colors.pillColor,
        borderRadius: 14,
        padding: 24,
        borderWidth: 1,
        borderColor: Colors.borderColor,
    },
    sectionTitle: {
        fontFamily: "mons-b",
        fontSize: 20,
        color: Colors.primaryColor,
        marginBottom: 6,
    },
    sectionDesc: {
        fontFamily: "mons-e",
        fontSize: 14,
        color: Colors.greyColor,
        marginBottom: 20,
        lineHeight: 20,
    },
    textInput: {
        backgroundColor: Colors.whiteColor,
        borderWidth: 1,
        borderColor: Colors.borderColor,
        borderRadius: 10,
        paddingHorizontal: 16,
        paddingVertical: 16,
        fontFamily: "mons",
        fontSize: 16,
        color: Colors.textColor,
        marginBottom: 16,
    },
    textInputValid: {
        borderColor: Colors.successColor,
        borderWidth: 2,
    },
    textInputError: {
        borderColor: Colors.dangerColor,
        borderWidth: 2,
    },
    inputActions: {
        gap: 14,
    },
    actionButton: {
        backgroundColor: Colors.primaryColor,
        borderRadius: 10,
        paddingVertical: 16,
        paddingHorizontal: 24,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 8,
        shadowColor: Colors.shadowColor || '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 2,
    },
    actionButtonSecondary: {
        backgroundColor: Colors.secondaryColor,
    },
    buttonDisabled: {
        opacity: 0.5,
        backgroundColor: Colors.neutreColor,
    },
    actionButtonText: {
        fontFamily: "mons-b",
        fontSize: 16,
        color: Colors.whiteColor,
    },
    validationResult: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 14,
        borderRadius: 10,
    },
    validationSuccess: {
        backgroundColor: '#E8F5E9',
        borderWidth: 1,
        borderColor: Colors.successColor,
    },
    validationError: {
        backgroundColor: '#FDEDEC',
        borderWidth: 1,
        borderColor: Colors.dangerColor,
    },
    validationText: {
        fontFamily: "mons-e",
        fontSize: 13,
        flex: 1,
    },
    validationSuccessText: {
        color: Colors.successColor,
    },
    validationErrorText: {
        color: Colors.dangerColor,
    },
    resultsSection: {
        marginTop: 20,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: Colors.borderColor,
        backgroundColor: Colors.whiteColor,
        overflow: 'hidden',
    },
    resultsTitle: {
        fontFamily: "mons-b",
        fontSize: 14,
        color: Colors.textColor,
        padding: 14,
        borderBottomWidth: 1,
        borderBottomColor: Colors.borderColor,
        backgroundColor: Colors.pillColor,
    },
    resultItem: {
        padding: 14,
        flexDirection: 'row',
        alignItems: 'center',
    },
    resultItemContent: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    resultItemAvatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: Colors.pInRGBA,
        alignItems: 'center',
        justifyContent: 'center',
    },
    resultItemInfo: {
        flex: 1,
        gap: 2,
    },
    resultItemName: {
        fontFamily: "mons-b",
        fontSize: 15,
        color: Colors.textColor,
    },
    resultItemPhone: {
        fontFamily: "mons-e",
        fontSize: 12,
        color: Colors.greyColor,
    },
    resultSeparator: {
        height: 1,
        backgroundColor: Colors.borderColor,
        marginHorizontal: 14,
    },
    resultsFooter: {
        padding: 12,
        backgroundColor: Colors.pillColor,
    },
    resultsFooterText: {
        fontFamily: "mons-e",
        fontSize: 12,
        color: Colors.greyColor,
        textAlign: 'center',
    },
    infoSection: {
        marginTop: 28,
        padding: 20,
        backgroundColor: Colors.pillColor,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: Colors.borderColor,
    },
    infoTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 16,
    },
    infoTitle: {
        fontFamily: "mons-b",
        fontSize: 17,
        color: Colors.primaryColor,
    },
    infoList: {
        gap: 14,
    },
    infoItem: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
    },
    infoItemIcon: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: Colors.pInRGBA,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        marginTop: 2,
    },
    infoItemContent: {
        flex: 1,
        gap: 2,
    },
    infoItemLabel: {
        fontFamily: "mons-b",
        fontSize: 14,
        color: Colors.textColor,
    },
    infoItemDesc: {
        fontFamily: "mons-e",
        fontSize: 12,
        color: Colors.greyColor,
    },
    modeButtonWrapper: {
        flexDirection: 'column',
        alignItems: 'center',
    },
});

export default ApprovisionnemtScreen;