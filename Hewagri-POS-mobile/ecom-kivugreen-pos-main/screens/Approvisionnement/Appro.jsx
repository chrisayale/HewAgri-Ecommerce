import * as React from 'react'
import { Title } from '../../components/Title/Title';
import { TouchableOpacity, View, TextInput, Text, ScrollView, StyleSheet, Platform, Alert, KeyboardAvoidingView, Keyboard, Dimensions, FlatList, ActivityIndicator } from 'react-native';
import { Colors } from '../../assets/colors/Colors';
import { Dims } from '../../assets/dimensions/Dimemensions';
import Snackbar from 'react-native-snackbar';
import { onRunExternalRQST } from '../../services/communications';
import { addDays, belongsToThisCooperative, checkIfExpired, decodeBase64, formatDate, randomLongNumber, randomString, unixToDate, normalizeString } from '../../assets/helper/helper.all';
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
    const [codeSearchResults, setCodeSearchResults] = React.useState([])
    const [isSearchingCode, setIsSearchingCode] = React.useState(false)
    const [codeSearchDebounceTimer, setCodeSearchDebounceTimer] = React.useState(null)

    // State for name search (mode: 'name')
    const [searchName, setSearchName] = React.useState('')
    const [nameSearchResults, setNameSearchResults] = React.useState([])
    const [isSearchingNames, setIsSearchingNames] = React.useState(false)
    const [selectedMember, setSelectedMember] = React.useState(null)
    const [nameSearchDebounceTimer, setNameSearchDebounceTimer] = React.useState(null)

    // State for scan mode selection
    const [scanMode, setScanMode] = React.useState('qr') // 'qr', 'code', 'name'

    // Member cache state (loaded from API, used for instant search)
    const [memberCache, setMemberCache] = React.useState([])
    const [isLoadingMembers, setIsLoadingMembers] = React.useState(false)

    // Mode configuration
    const MODES = [
        { id: 'qr', label: 'Scanner QR', icon: Ionicons, iconName: 'qr-code', desc: 'Caméra / Webcam' },
        { id: 'code', label: 'Recherche par code', icon: Entypo, iconName: 'keyboard', desc: 'QR / ID / Carte' },
        { id: 'name', label: 'Recherche par nom', icon: Feather, iconName: 'user-check', desc: 'Nom / Prénom' },
    ]

    // Load cooperative members from API into local cache
    const loadMemberCache = async () => {
        if (memberCache.length > 0) return // Already loaded

        setIsLoadingMembers(true)
        try {
            onRunExternalRQST({
                method: "GET",
                url: `/members/list/bycooperative/${global.idcooperative}`,
            }, (err, done) => {
                setIsLoadingMembers(false)
                if (done && done.status === 200 && done.data?.rows?.length > 0) {
                    const { rows: members } = done.data

                    // Transform to flat member objects with all needed fields
                    // Filter out admin accounts (typeaccount === 2)
                    const transformed = members
                        .filter(m => {
                            const user = m.__tbl_ecom_user || m
                            return user.typeaccount !== 2 // Exclude Coop Admin
                        })
                        .map(m => {
                            const user = m.__tbl_ecom_user || m
                            const memberInfo = m.__tbl_ecom_hasmembers || m
                            return {
                                id: user.id,
                                nom: user.nom || '',
                                postnom: user.postnom || '',
                                prenom: user.prenom || '',
                                phone: user.phone || '',
                                email: user.email || '',
                                code: memberInfo.carte || '', // member card number
                                qrcode: memberInfo.qrcode || '',
                                idcooperative: global.idcooperative,
                                typeaccount: user.typeaccount || 0
                            }
                        })

                    setMemberCache(transformed)
                    console.log('[Approvisionnement] Member cache loaded:', transformed.length, 'members')
                } else {
                    console.warn('[Approvisionnement] Failed to load member cache:', done?.message)
                }
            })
        } catch (error) {
            console.error('[Approvisionnement] Error loading member cache:', error)
            setIsLoadingMembers(false)
        }
    }

    // Sort and filter members based on query
    const filterAndSortMembers = (members, query, searchFields) => {
        if (!query || !query.trim()) return []

        const normalizedQuery = normalizeString(query.trim().toLowerCase())
        if (!normalizedQuery) return []

        // Score each member for relevance
        const scored = members.map(member => {
            let score = 0
            let matchType = 'none'

            searchFields.forEach(field => {
                // Convert to string first to handle numbers (id, code, phone stored as numbers)
                const fieldValue = String(member[field] ?? '').toLowerCase()
                const value = normalizeString(fieldValue)
                if (!value) return

                if (value.startsWith(normalizedQuery)) {
                    score += 1000 // Highest priority: starts with
                    matchType = 'startsWith'
                } else if (value.includes(normalizedQuery)) {
                    score += 100 // Medium priority: contains
                    if (matchType !== 'startsWith') matchType = 'includes'
                }
            })

            return { member, score, matchType }
        })

        // Filter scored > 0 and sort
        return scored
            .filter(item => item.score > 0)
            .sort((a, b) => {
                // Primary: startsWith before includes
                if (a.matchType !== b.matchType) {
                    return a.matchType === 'startsWith' ? -1 : 1
                }
                // Secondary: alphabetical by nom, postnom
                const nameA = `${a.member.nom} ${a.member.postnom} ${a.member.prenom}`.toLowerCase()
                const nameB = `${b.member.nom} ${b.member.postnom} ${b.member.prenom}`.toLowerCase()
                return nameA.localeCompare(nameB)
            })
            .map(item => item.member)
    }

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
        // Load member cache on mount for instant search
        if (memberCache.length === 0 && !isLoadingMembers) {
            loadMemberCache()
        }
    }, [])

    // Cleanup scanner when mode changes away from QR
    React.useEffect(() => {
        if (scanMode !== 'qr') {
            setShowScanner(false)
            setScannerError(null)
        }
    }, [scanMode])

    // Cleanup debounce timers on unmount
    React.useEffect(() => {
        return () => {
            if (codeSearchDebounceTimer) clearTimeout(codeSearchDebounceTimer)
            if (nameSearchDebounceTimer) clearTimeout(nameSearchDebounceTimer)
        }
    }, [])

    // Handle mode change
    const handleModeChange = (modeId) => {
        setScanMode(modeId)
        // Reset all states
        setSearchCode('')
        setSearchCodeValid(null)
        setSearchCodeMember({})
        setCodeSearchResults([])
        setSearchName('')
        setNameSearchResults([])
        setSelectedMember(null)
        setScannerError(null)
        if (codeSearchDebounceTimer) clearTimeout(codeSearchDebounceTimer)
        if (nameSearchDebounceTimer) clearTimeout(nameSearchDebounceTimer)

        if (modeId === 'qr') {
            setShowScanner(true)
            setScannerKey(prev => prev + 1) // Remount scanner
        } else {
            setShowScanner(false)
        }
    }

    // Debounced search for code (partial matching)
    const debouncedCodeSearch = (query) => {
        if (codeSearchDebounceTimer) clearTimeout(codeSearchDebounceTimer)
        const timer = setTimeout(() => {
            performCodeSearch(query)
        }, 300)
        setCodeSearchDebounceTimer(timer)
    }

    // Debounced search for name (partial matching)
    const debouncedNameSearch = (query) => {
        if (nameSearchDebounceTimer) clearTimeout(nameSearchDebounceTimer)
        const timer = setTimeout(() => {
            performNameSearch(query)
        }, 300)
        setNameSearchDebounceTimer(timer)
    }

    // Perform code search (partial matching on ID, card, QR)
    const performCodeSearch = async (query) => {
        const trimmedQuery = query.trim()
        if (!trimmedQuery || trimmedQuery.length < 1) {
            setCodeSearchResults([])
            return
        }

        setIsSearchingCode(true)

        // Ensure member cache is loaded
        if (memberCache.length === 0 && !isLoadingMembers) {
            await loadMemberCache()
        }

        // Search in member cache
        const results = filterAndSortMembers(memberCache, trimmedQuery, ['code', 'id'])
        setCodeSearchResults(results)
        setIsSearchingCode(false)

        // If no results in cache and not loading, try API as fallback
        if (results.length === 0 && !isLoadingMembers) {
            try {
                onRunExternalRQST({
                    method: "GET",
                    url: `/members/list/bycooperative/${global.idcooperative}`,
                }, (err, done) => {
                    if (done && done.status === 200 && done.data?.rows?.length > 0) {
                        const { rows: members } = done.data
                        const transformed = members
                            .filter(m => {
                                const user = m.__tbl_ecom_user || m
                                return user.typeaccount !== 2
                            })
                            .map(m => {
                                const user = m.__tbl_ecom_user || m
                                const memberInfo = m.__tbl_ecom_hasmembers || m
                                return {
                                    id: user.id,
                                    nom: user.nom || '',
                                    postnom: user.postnom || '',
                                    prenom: user.prenom || '',
                                    phone: user.phone || '',
                                    email: user.email || '',
                                    code: memberInfo.carte || '',
                                    qrcode: memberInfo.qrcode || '',
                                    idcooperative: global.idcooperative,
                                    typeaccount: user.typeaccount || 0
                                }
                            })

                        const apiResults = filterAndSortMembers(transformed, trimmedQuery, ['code', 'id'])
                        if (apiResults.length > 0) {
                            setCodeSearchResults(apiResults)
                        }
                    }
                })
            } catch (error) {
                console.error('[performCodeSearch] API fallback error:', error)
            }
        }
    }

    // Perform name search (partial matching on nom, postnom, prenom, phone)
    const performNameSearch = async (query) => {
        const trimmedQuery = query.trim()
        if (!trimmedQuery || trimmedQuery.length < 1) {
            setNameSearchResults([])
            return
        }

        setIsSearchingNames(true)

        // Ensure member cache is loaded
        if (memberCache.length === 0 && !isLoadingMembers) {
            await loadMemberCache()
        }

        // Search in member cache
        const results = filterAndSortMembers(memberCache, trimmedQuery, ['nom', 'postnom', 'prenom', 'phone'])
        setNameSearchResults(results)
        setIsSearchingNames(false)

        // If no results in cache and not loading, try API as fallback
        if (results.length === 0 && !isLoadingMembers) {
            try {
                onRunExternalRQST({
                    method: "GET",
                    url: `/members/list/bycooperative/${global.idcooperative}`,
                }, (err, done) => {
                    if (done && done.status === 200 && done.data?.rows?.length > 0) {
                        const { rows: members } = done.data
                        const transformed = members
                            .filter(m => {
                                const user = m.__tbl_ecom_user || m
                                return user.typeaccount !== 2
                            })
                            .map(m => {
                                const user = m.__tbl_ecom_user || m
                                const memberInfo = m.__tbl_ecom_hasmembers || m
                                return {
                                    id: user.id,
                                    nom: user.nom || '',
                                    postnom: user.postnom || '',
                                    prenom: user.prenom || '',
                                    phone: user.phone || '',
                                    email: user.email || '',
                                    code: memberInfo.carte || '',
                                    qrcode: memberInfo.qrcode || '',
                                    idcooperative: global.idcooperative,
                                    typeaccount: user.typeaccount || 0
                                }
                            })

                        const apiResults = filterAndSortMembers(transformed, trimmedQuery, ['nom', 'postnom', 'prenom', 'phone'])
                        if (apiResults.length > 0) {
                            setNameSearchResults(apiResults)
                        }
                    }
                })
            } catch (error) {
                console.error('[performNameSearch] API fallback error:', error)
            }
        }
    }

    // Validate exact code input (for direct validation on submit)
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
                    Saisissez un ID membre, un numéro de carte ou un code QR (base64) pour rechercher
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
                        // Trigger debounced partial search
                        debouncedCodeSearch(text)
                    }}
                    placeholder="ID Membre / N° Carte / Code QR"
                    placeholderTextColor={Colors.greyColor}
                    maxLength={200}
                    autoCapitalize="none"
                    autoCompleteType="off"
                    onSubmitEditing={() => validateSearchCode(searchCode)}
                />

                <View style={styles.inputActions}>
                    <TouchableOpacity
                        onPress={() => validateSearchCode(searchCode)}
                        disabled={isloading || !searchCode.trim()}
                        activeOpacity={0.85}
                        style={[styles.actionButton, !searchCode.trim() && styles.buttonDisabled]}
                    >
                        <Text style={styles.actionButtonText}>
                            {isloading ? 'Validation...' : 'Valider le code exact'}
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

                {/* Partial search results - Suggestions list */}
                {(codeSearchResults.length > 0 || (isSearchingCode && searchCode.trim().length >= 1)) && (
                    <View style={styles.resultsSection}>
                        {isSearchingCode ? (
                            <View style={styles.resultsLoading}>
                                <ActivityIndicator size="small" color={Colors.primaryColor} />
                                <Text style={styles.resultsLoadingText}>Recherche en cours...</Text>
                            </View>
                        ) : codeSearchResults.length > 0 ? (
                            <>
                                <Text style={styles.resultsTitle}>
                                    {codeSearchResults.length} correspondance{codeSearchResults.length > 1 ? 's' : ''} trouvée{codeSearchResults.length > 1 ? 's' : ''}
                                </Text>
                                <View style={styles.resultsListContainer}>
                                    {codeSearchResults.map((item, index) => (
                                        <TouchableOpacity
                                            key={String(item.id)}
                                            onPress={() => {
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
                                            style={[styles.resultItem, index < codeSearchResults.length - 1 && styles.resultSeparator]}
                                        >
                                            <View style={styles.resultItemContent}>
                                                <View style={styles.resultItemAvatar}>
                                                    <MaterialIcons name="person" size={24} color={Colors.primaryColor} />
                                                </View>
                                                <View style={styles.resultItemInfo}>
                                                    <Text style={styles.resultItemName}>
                                                        {item.nom || ''} {item.postnom || ''} {item.prenom || ''}
                                                    </Text>
                                                    <Text style={styles.resultItemPhone}>
                                                        {item.phone || '—'}
                                                    </Text>
                                                    <Text style={styles.resultItemMeta}>
                                                        ID: {item.id} {item.code && `• Carte: ${item.code}`}
                                                    </Text>
                                                </View>
                                                <MaterialIcons name="chevron-right" size={20} color={Colors.greyColor} />
                                            </View>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                                <View style={styles.resultsFooter}>
                                    <Text style={styles.resultsFooterText}>
                                        Appuyez sur un membre pour ouvrir l'approvisionnement
                                    </Text>
                                </View>
                            </>
                        ) : (
                            <View style={styles.resultsEmpty}>
                                <MaterialIcons name="search-off" size={32} color={Colors.greyColor} style={{ marginBottom: 8 }} />
                                <Text style={styles.resultsEmptyText}>
                                    Aucune correspondance trouvée pour « {searchCode} »
                                </Text>
                            </View>
                        )}
                    </View>
                )}
            </View>
        )
    }

    const renderNameSearchView = () => {
        return (
            <View style={[styles.inputSection, responsiveStyle.inputContainer]}>
                <Text style={styles.sectionTitle}>Recherche par nom</Text>
                <Text style={styles.sectionDesc}>
                    Saisissez le nom, postnom, prénom ou téléphone du membre pour le retrouver
                </Text>

                <TextInput
                    style={styles.textInput}
                    value={searchName}
                    onChangeText={(text) => {
                        setSearchName(text)
                        setSelectedMember(null)
                        // Trigger debounced partial search
                        debouncedNameSearch(text)
                    }}
                    placeholder="Nom, postnom, prénom ou téléphone"
                    placeholderTextColor={Colors.greyColor}
                    maxLength={50}
                    autoCapitalize="words"
                    autoCompleteType="off"
                    onSubmitEditing={() => performNameSearch(searchName)}
                />

                <View style={styles.inputActions}>
                    <TouchableOpacity
                        onPress={() => performNameSearch(searchName)}
                        disabled={isSearchingNames || !searchName.trim()}
                        activeOpacity={0.85}
                        style={[styles.actionButton, !searchName.trim() && styles.buttonDisabled]}
                    >
                        <Text style={styles.actionButtonText}>
                            {isSearchingNames ? (
                                <>
                                    <ActivityIndicator size="small" color={Colors.whiteColor} style={{ marginRight: 8 }} />
                                    <Text>Recherche...</Text>
                                </>
                            ) : 'Rechercher'}
                        </Text>
                    </TouchableOpacity>
                </View>

                {/* Partial search results - Suggestions list */}
                {(nameSearchResults.length > 0 || (isSearchingNames && searchName.trim().length >= 1)) && (
                    <View style={styles.resultsSection}>
                        {isSearchingNames ? (
                            <View style={styles.resultsLoading}>
                                <ActivityIndicator size="small" color={Colors.primaryColor} />
                                <Text style={styles.resultsLoadingText}>Recherche en cours...</Text>
                            </View>
                        ) : nameSearchResults.length > 0 ? (
                            <>
                                <Text style={styles.resultsTitle}>
                                    {nameSearchResults.length} membre{nameSearchResults.length > 1 ? 's' : ''} trouvé{nameSearchResults.length > 1 ? 's' : ''}
                                </Text>
                                <View style={styles.resultsListContainer}>
                                    {nameSearchResults.map((item, index) => (
                                        <TouchableOpacity
                                            key={String(item.id)}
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
                                            style={[styles.resultItem, index < nameSearchResults.length - 1 && styles.resultSeparator]}
                                        >
                                            <View style={styles.resultItemContent}>
                                                <View style={styles.resultItemAvatar}>
                                                    <MaterialIcons name="person" size={24} color={Colors.primaryColor} />
                                                </View>
                                                <View style={styles.resultItemInfo}>
                                                    <Text style={styles.resultItemName}>
                                                        {item.nom || ''} {item.postnom || ''} {item.prenom || ''}
                                                    </Text>
                                                    <Text style={styles.resultItemPhone}>
                                                        {item.phone || '—'}
                                                    </Text>
                                                    <Text style={styles.resultItemMeta}>
                                                        ID: {item.id} {item.code && `• Carte: ${item.code}`}
                                                    </Text>
                                                </View>
                                                <MaterialIcons name="chevron-right" size={20} color={Colors.greyColor} />
                                            </View>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                                <View style={styles.resultsFooter}>
                                    <Text style={styles.resultsFooterText}>
                                        Appuyez sur un membre pour sélectionner
                                    </Text>
                                </View>
                            </>
                        ) : (
                            <View style={styles.resultsEmpty}>
                                <MaterialIcons name="search-off" size={32} color={Colors.greyColor} style={{ marginBottom: 8 }} />
                                <Text style={styles.resultsEmptyText}>
                                    Aucun membre trouvé pour « {searchName} »
                                </Text>
                            </View>
                        )}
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
                    {MODES.map((mode, index) => {
                        const IconComponent = mode.icon
                        return (
                            <View key={mode.id} style={styles.infoItem}>
                                <View style={styles.infoItemIcon}>
                                    <IconComponent name={mode.iconName} size={20} color={Colors.primaryColor} />
                                </View>
                                <View style={styles.infoItemContent}>
                                    <Text style={styles.infoItemLabel}>{mode.label}</Text>
                                    <Text style={styles.infoItemDesc}>{mode.desc}</Text>
                                </View>
                            </View>
                        )
                    })}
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
        borderWidth: 2,
        borderColor: Colors.primaryColor,
        backgroundColor: Colors.whiteColor,
        // Removed overflow: 'hidden' to allow resultsListContainer to scroll
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
    },
    resultsListContainer: {
        maxHeight: 280,
        overflow: 'auto',
        backgroundColor: Colors.whiteColor,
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
    resultsLoading: {
        padding: 20,
        alignItems: 'center',
        gap: 8,
    },
    resultsLoadingText: {
        fontFamily: "mons-e",
        fontSize: 13,
        color: Colors.greyColor,
    },
    resultsEmpty: {
        padding: 24,
        alignItems: 'center',
    },
    resultsEmptyText: {
        fontFamily: "mons-e",
        fontSize: 13,
        color: Colors.greyColor,
        textAlign: 'center',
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
    resultItemMeta: {
        fontFamily: "mons-e",
        fontSize: 11,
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