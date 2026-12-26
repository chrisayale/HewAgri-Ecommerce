import * as React from 'react';
import { View, Text, Image, TouchableOpacity, Modal, TextInput, ActivityIndicator, Platform, ScrollView, Pressable, useWindowDimensions } from 'react-native';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import * as ImagePicker from 'expo-image-picker';
import { Colors } from '../../assets/colors/Colors';
import { Title } from '../../components/Title/Title';
import { onRunExternalRQST } from '../../services/communications';
import { endpoint } from '../../assets/configs/configs';
import { routes } from '../../assets/helper/helper.routes';
import Snackbar from 'react-native-snackbar';
import { CompleterProfil, manquants } from './CompleterProfil';
import { Spacing, btnPrimary, btnPrimaryLg, btnOutline } from '../../assets/styles/Styles';
import { CooperativeCardPreview, generateCooperativeCardHTML } from '../../components/CooperativeCard/CooperativeCardComponent';

// Même convention que l'e-commerce (resolveImageUrl.ts) : chemin déjà
// absolu renvoyé tel quel, sinon préfixé par la racine backend (`endpoint`,
// pas `/api` - ajouté par onRunExternalRQST lui-même).
const resolveImageUrl = (chemin) => {
    if (!chemin) return null
    const c = String(chemin).trim()
    if (/^https?:\/\//i.test(c) || c.startsWith('data:')) return c
    return `${endpoint}/${c}`
}

// ---------------------------------------------------------------------------
// Profil & santé de la coopérative. Les indices (digitalisation /100,
// formalisation /100) sont calculés par le backend (helper.digitalisation.ts,
// helper.formalisation.ts) : cet écran ne fait qu'expliquer leur détail.
// ---------------------------------------------------------------------------
const UI = { bg: '#F3F6F4', vert: '#048343', vertPale: '#E9F6EF', ink: '#17251D', muted: '#5F6B66', soft: '#8A968F', line: '#E3EAE6', champ: '#D5DED9', blanc: '#FFFFFF', piste: '#EDF2EF' }
const F = { r: 'mons-a', m: 'mons-m', b: 'mons' }
const ombre = Platform.OS === 'web' ? { boxShadow: '0 1px 2px rgba(16,40,28,0.05), 0 4px 14px rgba(16,40,28,0.04)' } : { elevation: 1 }
const STATUT = {
    bon: { fg: '#067647', bg: '#E7F6EC' },
    attention: { fg: '#B54708', bg: '#FEF3E2' },
    critique: { fg: '#B42318', bg: '#FDECEA' },
    info: { fg: '#1D4E89', bg: '#E6F0FA' },
    neutre: { fg: '#5F6B66', bg: '#EEF2F0' },
}
const tonScore = (s) => (s >= 75 ? 'bon' : s >= 50 ? 'info' : s >= 25 ? 'attention' : 'critique')
const nombre = (n, dec = 0) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: dec })
const pct = (n) => (n === null || n === undefined ? '—' : `${nombre(n, 1)} %`)
const FORMES = {
    scoops: 'Société coopérative simplifiée (SCOOPS)',
    scoop_ca: "Société coopérative avec conseil d'administration (SCOOP-CA)",
    faitiere: 'Société coopérative faîtière',
    societe: 'Société (SARL/SA - OHADA)',
    gie: "Groupement d'Intérêt Économique (GIE)",
    asbl_ong: 'ASBL / ONG',
}
const COMPLETUDE = {
    paiements: 'Compte Mobile Money renseigné',
    comite_gestion: 'Comité de gestion renseigné',
    cultures_cultivees: 'Cultures pratiquées renseignées',
    parcelles_communautaires: 'Parcelles communautaires',
    frais_adhesion_commission: 'Frais d’adhésion et commission fixés',
}
const A_FAIRE = {
    paiements: 'Renseigner le compte Mobile Money de la coopérative.',
    comite_gestion: 'Renseigner les membres du comité de gestion.',
    cultures_cultivees: 'Indiquer les cultures pratiquées par la coopérative.',
    parcelles_communautaires: 'Décrire les parcelles communautaires déclarées.',
    frais_adhesion_commission: 'Fixer les frais d’adhésion et le taux de commission sur les ventes.',
}
const ACTIVITE = { approvisionnements: 'Approvisionnements enregistrés', commandes: 'Ventes sur la plateforme' }
const STATUT_COOP = { active: { l: 'Active', t: 'bon' }, en_attente: { l: 'En attente de validation', t: 'attention' }, suspendue: { l: 'Suspendue', t: 'critique' }, rejetee: { l: 'Rejetée', t: 'critique' } }

const Pastille = ({ label, ton = 'neutre', icone }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 9, borderRadius: 999, backgroundColor: STATUT[ton].bg, alignSelf: 'flex-start' }}>
        {icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={12} color={STATUT[ton].fg} /> : null}
        <Text style={{ fontFamily: F.m, fontSize: 11.5, color: STATUT[ton].fg }}>{label}</Text>
    </View>
)

const Carte = ({ icone, titre, sousTitre, droite, children }) => (
    <View style={{ backgroundColor: UI.blanc, borderRadius: 18, borderWidth: 1, borderColor: UI.line, padding: 18, ...ombre }}>
        {titre ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
                    <SafeIcon IconComponent={Ionicons} name={icone} size={16} color={UI.vert} />
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink }}>{titre}</Text>
                    {sousTitre ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 1 }}>{sousTitre}</Text> : null}
                </View>
                {droite}
            </View>
        ) : null}
        {children}
    </View>
)

const Ligne = ({ icone, label, valeur, vide }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
        <SafeIcon IconComponent={Ionicons} name={icone} size={15} color={UI.muted} />
        <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted }}>{label}</Text>
        <Text style={{ flex: 1, textAlign: 'right', fontFamily: F.m, fontSize: 13, color: vide ? UI.soft : UI.ink }} numberOfLines={2}>{valeur}</Text>
    </View>
)

const Jauge = ({ valeur, max = 100, ton, hauteur = 8 }) => {
    const c = STATUT[ton || tonScore((valeur / max) * 100)].fg
    return (
        <View style={{ height: hauteur, borderRadius: hauteur / 2, backgroundColor: UI.piste, overflow: 'hidden' }}>
            <View style={{ width: `${Math.min(100, Math.max(0, (Number(valeur) || 0) / max * 100))}%`, height: hauteur, borderRadius: hauteur / 2, backgroundColor: c }} />
        </View>
    )
}

/** Indice /100 : grand score + composantes pondérées. */
const Indice = ({ icone, titre, score, palier, composantes, note }) => {
    const ton = tonScore(score || 0)
    return (
        <Carte icone={icone} titre={titre} droite={<Pastille label={palier} ton={ton} />}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
                <Text style={{ fontFamily: F.b, fontSize: 34, color: STATUT[ton].fg }}>{nombre(score)}</Text>
                <Text style={{ fontFamily: F.m, fontSize: 14, color: UI.muted, marginBottom: 6 }}>/ 100</Text>
            </View>
            <View style={{ marginTop: 6 }}><Jauge valeur={score} ton={ton} hauteur={10} /></View>
            <View style={{ marginTop: 16, gap: 12 }}>
                {composantes.map((c) => (
                    <View key={c.label}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                            <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink }}>{c.label}</Text>
                            <Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.ink }}>{nombre(c.valeur, 1)} <Text style={{ fontFamily: F.r, color: UI.muted }}>/ {c.max}</Text></Text>
                        </View>
                        <Jauge valeur={c.valeur} max={c.max} />
                        {c.detail ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 4 }}>{c.detail}</Text> : null}
                    </View>
                ))}
            </View>
            {note ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, marginTop: 12 }}>{note}</Text> : null}
        </Carte>
    )
}

const Critere = ({ ok, label, detail }) => (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 6 }}>
        <View style={{ width: 20, height: 20, borderRadius: 10, marginTop: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: ok ? STATUT.bon.bg : STATUT.neutre.bg }}>
            <SafeIcon IconComponent={Ionicons} name={ok ? 'checkmark' : 'remove'} size={12} color={ok ? STATUT.bon.fg : UI.soft} />
        </View>
        <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.m, fontSize: 13, color: ok ? UI.ink : UI.muted }}>{label}</Text>
            {detail ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, marginTop: 1 }}>{detail}</Text> : null}
        </View>
    </View>
)

const Repartition = ({ titre, a, b, la, lb, ca = UI.vert, cb = '#8E6CC9' }) => {
    const total = (a || 0) + (b || 0)
    return (
        <View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink }}>{titre}</Text>
                <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{total ? `${total} renseigné${total > 1 ? 's' : ''}` : 'Aucune donnée'}</Text>
            </View>
            <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: UI.piste, gap: total && a && b ? 2 : 0 }}>
                {total ? <View style={{ flex: a || 0, backgroundColor: ca }} /> : null}
                {total ? <View style={{ flex: b || 0, backgroundColor: cb }} /> : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 16, marginTop: 8 }}>
                {[[la, a, ca], [lb, b, cb]].map(([l, v, c]) => (
                    <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c }} />
                        <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>{l}</Text>
                        <Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.ink }}>{nombre(v)}{total ? ` · ${nombre((v / total) * 100)} %` : ''}</Text>
                    </View>
                ))}
            </View>
        </View>
    )
}

export const AboutcoopScreen = ({ navigation, route }) => {
    const idcooperative = global.coopec?.id || global.idcooperative

    const [profil, setProfil] = React.useState(global.coopec || {})
    const [isLoading, setIsLoading] = React.useState(true)

    const fetchProfil = React.useCallback(() => {
        if (!idcooperative) {
            setIsLoading(false)
            return
        }
        onRunExternalRQST({ method: 'GET', url: `/cooperatives/cooperative/${idcooperative}` }, (err, done) => {
            setIsLoading(false)
            if (done && done.status === 200) {
                setProfil(done.data)
            } else {
                console.warn('[AboutcoopScreen] Failed to fetch cooperative profile:', done?.data?.message)
            }
        })
    }, [idcooperative])

    React.useEffect(() => { fetchProfil() }, [fetchProfil])

    // Carte coopérative PVC (achat payant, 1 an de validité) - voir
    // controller.cartecooperative.ts. Même pattern que la carte membre
    // (screens/MemberDashboard/MemberMiniDashboard.jsx).
    const [carteStatut, setCarteStatut] = React.useState(null)
    const [showCardModal, setShowCardModal] = React.useState(false)
    const [cardFace, setCardFace] = React.useState('recto')
    const [cardOrientation, setCardOrientation] = React.useState('horizontal')
    const [showCommanderModal, setShowCommanderModal] = React.useState(false)
    const [devise, setDevise] = React.useState('CDF')
    const [modeNumero, setModeNumero] = React.useState('moi')
    const [numeroAutre, setNumeroAutre] = React.useState('')
    const [isCommanding, setIsCommanding] = React.useState(false)
    const [enAttenteConfirmation, setEnAttenteConfirmation] = React.useState(false)

    const fetchCarteStatut = React.useCallback(() => {
        onRunExternalRQST({ method: 'GET', url: `/cartecooperative/statut` }, (err, done) => {
            if (done && done.status === 200) setCarteStatut(done.data)
        })
    }, [])

    React.useEffect(() => { if (idcooperative) fetchCarteStatut() }, [idcooperative, fetchCarteStatut])

    const __onLancerCommandeCarte = () => {
        if (modeNumero === 'autre' && !numeroAutre.trim()) {
            Snackbar.show({ text: 'Précisez le numéro à utiliser pour ce paiement.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
            return
        }
        setIsCommanding(true)
        onRunExternalRQST({
            method: 'POST',
            url: `/cartecooperative/commander`,
            data: { devise, mode_numero: modeNumero, numero_autre: numeroAutre.trim() || undefined }
        }, (err, done) => {
            setIsCommanding(false)
            if (done && done.status === 200) {
                setEnAttenteConfirmation(true)
                Snackbar.show({ text: done?.data?.message || 'Paiement lancé, veuillez valider sur le téléphone concerné.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.successColor })
            } else {
                Snackbar.show({ text: done?.data?.message || 'Erreur lors du lancement du paiement.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
            }
        })
    }

    const __onVerifierPaiementCarte = () => {
        onRunExternalRQST({ method: 'GET', url: `/cartecooperative/verifierpaiement` }, (err, done) => {
            if (done && done.status === 200 && done.data?.statut_paiement_carte === 'payee') {
                setEnAttenteConfirmation(false)
                setShowCommanderModal(false)
                fetchCarteStatut()
                Snackbar.show({ text: 'Carte coopérative activée (valide 1 an) !', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.successColor })
            } else {
                Snackbar.show({ text: 'Paiement toujours en attente, réessayez dans un instant.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.warningColor || Colors.primaryColor })
            }
        })
    }

    const __onImprimerCarte = async () => {
        if (Platform.OS !== 'web') {
            Snackbar.show({ text: "Impression disponible depuis la version web du POS pour l'instant.", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.primaryColor })
            return
        }
        const html = await generateCooperativeCardHTML({
            sigle: profil?.sigle, cooperative: profil?.cooperative,
            carte_qr: carteStatut?.carte_qr,
            date_achat: carteStatut?.date_achat_carte,
            date_expiration: carteStatut?.date_expiration_carte,
            orientation: cardOrientation,
        })
        const fenetre = window.open('', '_blank')
        if (fenetre) {
            fenetre.document.write(html)
            fenetre.document.close()
        }
    }

    // Centre de la coopérative : CHOISI dans la liste définie par
    // l'administrateur (nom, ville ou cité, adresse exacte - GET /centres).
    // Le panier e-commerce propose les transporteurs qui ont fixé un prix sur
    // les trajets de HewAgri partant de ce centre (backend helper.trajets.ts).
    const TYPES_CENTRE = { collecte: 'Collecte', recuperation: 'Récupération', dechargement: 'Déchargement' }
    const [showCollecte, setShowCollecte] = React.useState(false)
    const [centres, setCentres] = React.useState(null)
    const [centreChoisi, setCentreChoisi] = React.useState(null)
    const [rechercheCentre, setRechercheCentre] = React.useState('')
    const [isSavingCollecte, setIsSavingCollecte] = React.useState(false)

    const __onOuvrirCollecte = () => {
        setCentreChoisi(profil.id_centre_collecte || null)
        setRechercheCentre('')
        setCentres(null)
        setShowCollecte(true)
        onRunExternalRQST({ method: 'GET', url: `/centres` }, (err, done) => {
            const rows = done && done.status === 200 ? (done.data?.rows || []) : []
            // Les centres de déchargement sont des points d'arrivée, pas de départ.
            setCentres(rows.filter((c) => c.type !== 'dechargement'))
        })
    }

    const __onEnregistrerCollecte = () => {
        if (!centreChoisi) {
            Snackbar.show({ text: 'Choisissez votre centre dans la liste.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
            return
        }
        setIsSavingCollecte(true)
        onRunExternalRQST({
            method: 'PUT',
            url: `/cooperatives/cooperative/${idcooperative}/centrecollecte`,
            data: { id_centre: centreChoisi },
        }, (err, done) => {
            setIsSavingCollecte(false)
            if (done && done.status === 200) {
                setProfil((p) => ({ ...p, ...(done.data || {}) }))
                setShowCollecte(false)
                Snackbar.show({ text: 'Centre de collecte enregistré.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.successColor || '#2E7D32' })
            } else {
                Snackbar.show({ text: done?.data?.message || "Erreur lors de l'enregistrement.", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
            }
        })
    }

    const centresFiltres = (centres || []).filter((c) => {
        const q = rechercheCentre.trim().toLowerCase()
        return !q || `${c.nom} ${c.ville} ${c.province || ''} ${c.adresse}`.toLowerCase().includes(q)
    })

    const [showProfil, setShowProfil] = React.useState(false)
    const [isUploadingLogo, setIsUploadingLogo] = React.useState(false)

    const __onChangerLogo = async () => {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
        if (!permission.granted) {
            Snackbar.show({ text: "Autorisez l'accès à la galerie pour choisir un logo.", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
            return
        }
        const resultat = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.8, allowsEditing: true, aspect: [1, 1] })
        if (resultat.canceled || !resultat.assets?.[0]) return

        const asset = resultat.assets[0]
        const nomFichier = asset.fileName || `logo_${Date.now()}.jpg`
        const formData = new FormData()
        formData.append('logo', { uri: asset.uri, type: asset.mimeType || 'image/jpeg', name: nomFichier })

        setIsUploadingLogo(true)
        onRunExternalRQST({ method: 'PUT', url: `/cooperatives/cooperative/${idcooperative}/logo`, data: formData }, (err, done) => {
            setIsUploadingLogo(false)
            if (done && done.status === 200) {
                setProfil((p) => ({ ...p, logo: done.data?.logo || done.data?.data?.logo }))
                Snackbar.show({ text: 'Logo mis à jour avec succès.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.successColor || '#2E7D32' })
            } else {
                Snackbar.show({ text: done?.data?.message || "Erreur lors de l'envoi du logo.", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
            }
        })
    }

    const {
        sigle, cooperative, email, phone, adresse, isformel, forme_juridique,
        membres_digitalises, nombre_membres_declares, taux_digitalisation_membres,
        digitalisation, composition_genre, formalisation, logo, statistiques_telephone,
    } = profil

    const { width } = useWindowDimensions()
    const large = width >= 900
    const aCompleter = isLoading ? [] : manquants(profil)
    // Depuis la tâche de l'accueil : le formulaire s'ouvre dès que le profil est chargé.
    React.useEffect(() => { if (route?.params?.completer && profil.id) { setShowProfil(true); navigation.setParams({ completer: undefined }) } }, [route?.params?.completer, profil.id])
    const responsable = profil.__tbl_ecom_user
    const statutCoop = STATUT_COOP[profil.statut] || null
    const declares = Number(nombre_membres_declares) || 0
    const enregistres = Number(membres_digitalises) || 0
    const genre = composition_genre || {}
    const tel = statistiques_telephone || {}
    const dig = digitalisation || {}
    const form = formalisation || {}
    const listeTexte = (v) => {
        const l = Array.isArray(v) ? v : (typeof v === 'string' && v.trim().startsWith('[') ? (() => { try { return JSON.parse(v) } catch { return [] } })() : (v ? [v] : []))
        return l.map((x) => (typeof x === 'string' ? x : x?.nom || x?.culture || x?.libelle || x?.numero || x?.operateur || '')).filter(Boolean)
    }
    const cultures = listeTexte(profil.cultures_cultivees)
    const comptes = listeTexte(profil.comptes_bancaires)
    const momo = listeTexte(profil.mobile_money)
    const lieu = [profil.__tbl_ecom_territoire?.territoire, profil.__tbl_ecom_province?.province].filter(Boolean).join(', ')
    const actions = [
        ...(!declares ? ['Déclarer l’effectif total de la coopérative : sans lui, les 60 points « membres » de la digitalisation restent à 0.'] : declares > enregistres ? [`Enregistrer les ${declares - enregistres} membres déclarés manquants sur la plateforme.`] : []),
        ...(form.recommandations || []),
        ...Object.entries(dig.completude || {}).filter(([, ok]) => !ok).map(([k]) => A_FAIRE[k] || `Compléter : ${COMPLETUDE[k] || k}.`),
    ]

    const blocIdentite = (
        <Carte icone="business-outline" titre="Identité">
            <Ligne icone="ribbon-outline" label="Sigle" valeur={sigle || '—'} vide={!sigle} />
            <Ligne icone="document-text-outline" label="N° d’enregistrement" valeur={profil.num_enregistrement || 'Non renseigné'} vide={!profil.num_enregistrement} />
            <Ligne icone="shield-outline" label="Forme juridique" valeur={FORMES[forme_juridique] || 'Non précisée'} vide={!forme_juridique} />
            <Ligne icone="flag-outline" label="Statut déclaré" valeur={isformel ? 'Formelle' : 'Informelle'} />
            <Ligne icone="calendar-outline" label="Création" valeur={profil.date_creation ? new Date(profil.date_creation).toLocaleDateString('fr-FR') : 'Non renseignée'} vide={!profil.date_creation} />
            <Ligne icone="person-outline" label="Responsable" valeur={responsable ? [responsable.prenom, responsable.nom, responsable.postnom].filter(Boolean).join(' ') : '—'} />
        </Carte>
    )

    const blocContact = (
        <Carte icone="call-outline" titre="Contact & localisation">
            <Ligne icone="call-outline" label="Téléphone" valeur={phone || '—'} vide={!phone} />
            <Ligne icone="mail-outline" label="E-mail" valeur={email || '—'} vide={!email} />
            <Ligne icone="home-outline" label="Adresse" valeur={adresse || '—'} vide={!adresse} />
            <Ligne icone="map-outline" label="Province / territoire" valeur={lieu || 'Non renseigné'} vide={!lieu} />
            <Ligne icone="locate-outline" label="Coordonnées GPS" valeur={profil.coordonnees_gps ? 'Renseignées' : 'Non renseignées'} vide={!profil.coordonnees_gps} />
        </Carte>
    )

    const blocCollecte = (
        <Carte icone="cube-outline" titre="Centre de collecte" sousTitre="Lieu d’où partent vos produits vers les acheteurs" droite={
            <Pressable onPress={__onOuvrirCollecte} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: UI.vert }}>
                <Text style={{ fontFamily: F.m, fontSize: 12, color: UI.vert }}>{profil.id_centre_collecte ? 'Changer' : 'Choisir'}</Text>
            </Pressable>
        }>
            {profil.centre?.nom ? <Ligne icone="business-outline" label="Centre" valeur={profil.centre.nom} /> : null}
            <Ligne icone="location-outline" label="Ville / cité" valeur={(profil.id_centre_collecte && profil.centre_collecte_ville) || 'Non choisi'} vide={!profil.id_centre_collecte} />
            <Ligne icone="home-outline" label="Adresse" valeur={(profil.id_centre_collecte && profil.centre_collecte_adresse) || '—'} vide={!profil.id_centre_collecte} />
            {!profil.id_centre_collecte ? (
                <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 4 }}>
                    Choisissez votre centre dans la liste de HewAgri. Sans centre, les acheteurs ne voient pas les transporteurs : le tarif KivuGreen s’applique.
                </Text>
            ) : null}
        </Carte>
    )

    const blocMembres = (
        <Carte icone="people-outline" titre="Membres" sousTitre="Composition calculée sur les membres enregistrés">
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16 }}>
                {[[nombre(enregistres), 'Enregistrés'], [declares ? nombre(declares) : '—', 'Déclarés'], [pct(dig.ratio_membres_pct), 'Couverture']].map(([v, l]) => (
                    <View key={l} style={{ flex: 1, padding: 12, borderRadius: 12, backgroundColor: UI.piste }}>
                        <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink }}>{v}</Text>
                        <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 2 }}>{l}</Text>
                    </View>
                ))}
            </View>
            <View style={{ gap: 16 }}>
                <Repartition titre="Genre" a={genre.hommes} b={genre.femmes} la="Hommes" lb="Femmes" />
                <Repartition titre="Téléphone personnel" a={tel.avec_telephone} b={tel.sans_telephone} la="Avec" lb="Sans" cb="#C9D3CE" />
            </View>
            {genre.non_renseigne > 0 ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, marginTop: 10 }}>{genre.non_renseigne} membre{genre.non_renseigne > 1 ? 's' : ''} sans sexe renseigné.</Text> : null}
        </Carte>
    )

    const ex = profil.exploitation || null
    const NIVEAUX_ZONE = [['province', 'Provinces'], ['territoire', 'Territoires'], ['chefferie', 'Chefferies / secteurs'], ['groupement', 'Groupements'], ['village', 'Villages']]
    const Classement = ({ items, unite }) => (
        <View style={{ gap: 10 }}>
            {items.map((x) => (
                <View key={x.libelle}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 5 }}>
                        <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: UI.ink }} numberOfLines={1}>{x.libelle}</Text>
                        <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>
                            <Text style={{ fontFamily: F.b, color: UI.ink }}>{nombre(x.membres)}</Text> membre{x.membres > 1 ? 's' : ''}{x.hectares ? ` · ${nombre(x.hectares, 1)} ${unite}` : ''}
                        </Text>
                    </View>
                    <Jauge valeur={x.membres} max={Math.max(1, ex.membres_total)} ton="bon" hauteur={6} />
                </View>
            ))}
        </View>
    )
    const Vide = ({ children }) => <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.soft }}>{children}</Text>
    const SousTitre = ({ children }) => <Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.muted, marginTop: 16, marginBottom: 8 }}>{children}</Text>

    const blocExploitation = ex ? (
        <Carte icone="leaf-outline" titre="Exploitation agricole & ménages" sousTitre={`Agrégé sur les ${nombre(ex.membres_total)} membres enregistrés`}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {[
                    [`${nombre(ex.surface.hectares_total, 2)} ha`, 'Surface cultivée totale', ex.surface.moyenne_par_membre != null ? `≈ ${nombre(ex.surface.moyenne_par_membre, 1)} ha par exploitant` : 'Aucune surface déclarée'],
                    [nombre(ex.menages.nombre), 'Ménages agricoles', 'Un membre = un ménage'],
                    [nombre(ex.menages.personnes_total), 'Personnes dans les ménages', ex.menages.moyenne_par_menage != null ? `${nombre(ex.menages.moyenne_par_menage, 1)} personnes par ménage en moyenne` : 'Taille non renseignée'],
                    [nombre(ex.cultures.length), 'Cultures pratiquées', ex.types_agriculture.length ? `${ex.types_agriculture.length} type(s) d’agriculture` : 'Types non renseignés'],
                ].map(([v, l, d]) => (
                    <View key={l} style={{ flexGrow: 1, flexBasis: '45%', minWidth: 140, padding: 12, borderRadius: 12, backgroundColor: UI.piste }}>
                        <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink }}>{v}</Text>
                        <Text style={{ fontFamily: F.m, fontSize: 12, color: UI.ink, marginTop: 2 }}>{l}</Text>
                        <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 2 }}>{d}</Text>
                    </View>
                ))}
            </View>
            <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, marginTop: 8 }}>
                {ex.surface.nb_parcelles ? `${nombre(ex.surface.hectares_parcelles, 2)} ha mesurés sur ${ex.surface.nb_parcelles} parcelle(s) enregistrée(s), ${nombre(ex.surface.hectares_declares, 2)} ha déclarés par les membres sans parcelle.` : 'Surfaces déclarées par les membres à l’enrôlement (aucune parcelle enregistrée).'}
                {' '}{ex.surface.membres_avec_surface}/{ex.membres_total} membres ont une surface renseignée.
            </Text>

            <SousTitre>Zone couverte</SousTitre>
            {ex.membres_localises ? (
                <View style={{ gap: 8 }}>
                    {NIVEAUX_ZONE.filter(([n]) => (ex.zones[n] || []).length).map(([n, l]) => (
                        <View key={n} style={{ flexDirection: 'row', gap: 10 }}>
                            <Text style={{ width: 130, fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>{l}</Text>
                            <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                                {ex.zones[n].map((z) => (
                                    <View key={z.id} style={{ paddingVertical: 4, paddingHorizontal: 9, borderRadius: 8, backgroundColor: UI.vertPale }}>
                                        <Text style={{ fontFamily: F.m, fontSize: 12, color: UI.vert }}>{z.nom} · {z.membres}</Text>
                                    </View>
                                ))}
                            </View>
                        </View>
                    ))}
                    <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft }}>{ex.membres_localises}/{ex.membres_total} membres localisés (adresse ou parcelles).</Text>
                </View>
            ) : <Vide>Aucun membre localisé : renseignez province, territoire, chefferie, groupement et village à l’enrôlement.</Vide>}

            <SousTitre>Cultures pratiquées</SousTitre>
            {ex.cultures.length && !ex.surface.nb_parcelles ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, marginBottom: 8 }}>Surfaces estimées : la surface d’un membre est répartie à parts égales entre ses cultures déclarées.</Text> : null}
            {ex.cultures.length ? <Classement unite="ha" items={ex.cultures.map((c) => ({ libelle: c.culture, membres: c.membres, hectares: c.hectares }))} />
                : <Vide>Aucune culture renseignée par les membres (parcelles ou cultures phares).</Vide>}

            <SousTitre>Types d’agriculture</SousTitre>
            {ex.types_agriculture.length ? <Classement unite="ha" items={ex.types_agriculture.map((t) => ({ libelle: t.type, membres: t.membres, hectares: t.hectares }))} />
                : <Vide>Aucun type d’agriculture renseigné (pluviale, irrigative, adaptée au climat, sous serre).</Vide>}
        </Carte>
    ) : null

    const blocEconomie = (
        <Carte icone="wallet-outline" titre="Règles économiques & paiements">
            <Ligne icone="cash-outline" label="Frais d’adhésion" valeur={Number(profil.frais_adhesion_montant) > 0 ? `${nombre(profil.frais_adhesion_montant)} CDF · ${profil.frais_adhesion_periodicite || 'annuelle'}` : 'Non fixés'} vide={!(Number(profil.frais_adhesion_montant) > 0)} />
            <Ligne icone="trending-up-outline" label="Commission sur ventes" valeur={Number(profil.taux_commission_vente) > 0 ? `${nombre(profil.taux_commission_vente, 2)} %` : 'Non fixée'} vide={!(Number(profil.taux_commission_vente) > 0)} />
            <Ligne icone="phone-portrait-outline" label="Mobile Money" valeur={momo.length ? momo.join(', ') : 'Aucun compte'} vide={!momo.length} />
            <Ligne icone="business-outline" label="Comptes bancaires" valeur={comptes.length ? `${comptes.length} compte${comptes.length > 1 ? 's' : ''}` : 'Aucun'} vide={!comptes.length} />
            <Ligne icone="leaf-outline" label="Cultures (fiche coopérative)" valeur={cultures.length ? cultures.join(', ') : 'Non renseignées'} vide={!cultures.length} />
        </Carte>
    )

    const blocCarte = carteStatut ? (
        <Carte icone="card-outline" titre="Carte coopérative" droite={
            <Pastille label={carteStatut.statut_carte === 'active' ? 'Active' : carteStatut.statut_carte === 'expiree' ? 'Expirée' : 'Non achetée'} ton={carteStatut.statut_carte === 'active' ? 'bon' : carteStatut.statut_carte === 'expiree' ? 'critique' : 'attention'} />
        }>
            <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>
                {carteStatut.date_expiration_carte ? `Valide jusqu’au ${new Date(carteStatut.date_expiration_carte).toLocaleDateString('fr-FR')}.` : 'Carte PVC avec QR code, valable 1 an à partir de l’achat.'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                {carteStatut.statut_carte === 'active' ? (
                    <Pressable onPress={() => setShowCardModal(true)} style={{ flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 12, borderWidth: 1, borderColor: UI.vert }}>
                        <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.vert }}>Voir la carte</Text>
                    </Pressable>
                ) : null}
                {carteStatut.peut_commander ? (
                    <Pressable onPress={() => setShowCommanderModal(true)} style={{ flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 12, backgroundColor: UI.vert }}>
                        <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.blanc }}>Commander la carte</Text>
                    </Pressable>
                ) : null}
            </View>
        </Carte>
    ) : null

    const blocDigitalisation = (
        <Indice icone="phone-portrait-outline" titre="Digitalisation" score={dig.score_total ?? taux_digitalisation_membres ?? 0}
            palier={(dig.score_total || 0) >= 75 ? 'Avancée' : (dig.score_total || 0) >= 50 ? 'Intermédiaire' : (dig.score_total || 0) >= 25 ? 'Débutante' : 'Faible'}
            composantes={[
                { label: 'Membres sur la plateforme', valeur: dig.score_membres || 0, max: 60, detail: declares ? `${enregistres} enregistrés sur ${declares} déclarés (${pct(dig.ratio_membres_pct)})` : 'Effectif déclaré manquant : score non calculable' },
                { label: 'Complétude du profil', valeur: dig.score_completude || 0, max: 20, detail: `${Object.values(dig.completude || {}).filter(Boolean).length} critère(s) sur ${Object.keys(dig.completude || {}).length || 5}` },
                { label: 'Activité', valeur: dig.score_activite || 0, max: 20, detail: Object.entries(dig.activite || {}).map(([k, v]) => `${ACTIVITE[k] || k} ${v ? '✓' : '✗'}`).join(' · ') },
            ]}
            note="Même calcul que l’administration et la boutique en ligne." />
    )

    const blocFormalisation = (
        <Indice icone="shield-checkmark-outline" titre="Formalisation" score={form.score_total || 0} palier={form.palier || 'Informel'}
            composantes={[
                { label: 'Statut juridique', valeur: form.score_statut || 0, max: 30, detail: isformel ? (forme_juridique ? FORMES[forme_juridique] || forme_juridique : 'Déclarée formelle, forme juridique non précisée') : 'Coopérative informelle' },
                { label: 'Documents', valeur: form.score_documents || 0, max: 40, detail: (form.documents_obligatoires || []).length ? `${form.documents_obligatoires.filter((d) => d.satisfait).length}/${form.documents_obligatoires.length} obligatoires · ${form.nb_documents_additionnels || 0} complémentaire(s)` : `Forme juridique à préciser pour connaître les documents requis · ${form.nb_documents_additionnels || 0} complémentaire(s)` },
                { label: 'Import-export', valeur: form.score_import_export || 0, max: 15, detail: `${form.nb_documents_import_export || 0} document(s)` },
                { label: 'Compte bancaire / Mobile Money pro', valeur: form.score_rib || 0, max: 15 },
            ]} />
    )

    const blocCriteres = (
        <Carte icone="list-outline" titre="Critères vérifiés">
            {(form.documents_obligatoires || []).length ? (
                <>
                    <Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.muted, marginBottom: 2 }}>Documents obligatoires</Text>
                    {form.documents_obligatoires.map((d) => <Critere key={d.categorie} ok={d.satisfait} label={d.libelle} />)}
                    <View style={{ height: 1, backgroundColor: UI.line, marginVertical: 8 }} />
                </>
            ) : null}
            <Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.muted, marginBottom: 2 }}>Profil</Text>
            {Object.entries(dig.completude || {}).map(([k, ok]) => (
                <Critere key={k} ok={ok} label={COMPLETUDE[k] || k} detail={k === 'parcelles_communautaires' && !profil.a_parcelles_communautaires ? 'Non applicable (aucune parcelle déclarée)' : null} />
            ))}
            <View style={{ height: 1, backgroundColor: UI.line, marginVertical: 8 }} />
            <Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.muted, marginBottom: 2 }}>Activité</Text>
            {Object.entries(dig.activite || {}).map(([k, ok]) => <Critere key={k} ok={ok} label={ACTIVITE[k] || k} />)}
        </Carte>
    )

    const blocActions = actions.length ? (
        <Carte icone="rocket-outline" titre="Pour progresser" sousTitre={`${actions.length} action${actions.length > 1 ? 's' : ''} recommandée${actions.length > 1 ? 's' : ''}`}>
            {actions.map((a, i) => (
                <View key={a} style={{ flexDirection: 'row', gap: 10, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: UI.line }}>
                    <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: i === 0 ? UI.vert : UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ fontFamily: F.b, fontSize: 11, color: i === 0 ? UI.blanc : UI.vert }}>{i + 1}</Text>
                    </View>
                    <Text style={{ flex: 1, fontFamily: i === 0 ? F.m : F.r, fontSize: 13, color: UI.ink, lineHeight: 19 }}>{a}</Text>
                </View>
            ))}
        </Carte>
    ) : null

    return (
        <View style={{ backgroundColor: UI.bg, flex: 1 }}>
            <Title title="Profil de la coopérative" navigation={navigation} />
            <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 14, width: '100%', maxWidth: 1150, alignSelf: 'center' }}>
                {/* En-tête */}
                <Carte>
                    <View style={{ flexDirection: large ? 'row' : 'column', alignItems: large ? 'center' : 'flex-start', gap: 16 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1 }}>
                            <Pressable onPress={__onChangerLogo} disabled={isUploadingLogo} style={{ alignItems: 'center' }}>
                                {logo ? (
                                    <Image source={{ uri: resolveImageUrl(logo) }} style={{ width: 72, height: 72, borderRadius: 20, backgroundColor: UI.piste }} />
                                ) : (
                                    <View style={{ width: 72, height: 72, borderRadius: 20, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
                                        <Text style={{ fontFamily: F.b, fontSize: 22, color: UI.vert }}>{String(sigle || cooperative || '?').replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase()}</Text>
                                    </View>
                                )}
                                <Text style={{ fontFamily: F.m, fontSize: 11, color: UI.vert, marginTop: 6 }}>{isUploadingLogo ? 'Envoi…' : logo ? 'Changer le logo' : 'Ajouter un logo'}</Text>
                            </Pressable>
                            <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink }}>{cooperative || '—'}</Text>
                                <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 2 }} numberOfLines={2}>{profil.description || [sigle, profil.num_enregistrement].filter(Boolean).join(' · ')}</Text>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                                    {statutCoop ? <Pastille label={statutCoop.l} ton={statutCoop.t} icone="ellipse" /> : null}
                                    <Pastille label={isformel ? 'Formelle' : 'Informelle'} ton={isformel ? 'info' : 'neutre'} icone="shield-outline" />
                                    <Pastille label={`${nombre(enregistres)} membre${enregistres > 1 ? 's' : ''}`} icone="people-outline" />
                                </View>
                            </View>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 10, alignSelf: large ? 'center' : 'stretch' }}>
                            {[['Digitalisation', dig.score_total ?? 0], ['Formalisation', form.score_total ?? 0]].map(([l, v]) => (
                                <View key={l} style={{ flex: large ? 0 : 1, minWidth: 130, padding: 12, borderRadius: 14, backgroundColor: STATUT[tonScore(v)].bg }}>
                                    <Text style={{ fontFamily: F.r, fontSize: 12, color: STATUT[tonScore(v)].fg }}>{l}</Text>
                                    <Text style={{ fontFamily: F.b, fontSize: 22, color: STATUT[tonScore(v)].fg, marginTop: 2 }}>{nombre(v)}<Text style={{ fontSize: 13 }}> / 100</Text></Text>
                                </View>
                            ))}
                        </View>
                    </View>
                    {isLoading ? <ActivityIndicator color={UI.vert} style={{ marginTop: 12 }} /> : null}
                </Carte>

                {!isLoading ? (
                    <Pressable onPress={() => setShowProfil(true)} accessibilityRole="button" style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: aCompleter.length ? STATUT.attention.bg : UI.blanc, borderWidth: 1, borderColor: aCompleter.length ? '#F5D9B0' : UI.line }, pressed && { opacity: 0.85 }]}>
                        <SafeIcon IconComponent={Ionicons} name="create-outline" size={20} color={aCompleter.length ? STATUT.attention.fg : UI.vert} />
                        <View style={{ flex: 1 }}>
                            <Text style={{ fontFamily: F.b, fontSize: 14, color: UI.ink }}>{aCompleter.length ? 'Compléter le profil' : 'Modifier le profil'}</Text>
                            <Text style={{ fontFamily: F.r, fontSize: 12.5, color: aCompleter.length ? STATUT.attention.fg : UI.muted }}>{aCompleter.length ? `Il manque : ${aCompleter.join(', ')}.` : 'Identité, localisation, cultures, comité, comptes'}</Text>
                        </View>
                        <SafeIcon IconComponent={Ionicons} name="chevron-forward" size={18} color={aCompleter.length ? STATUT.attention.fg : UI.muted} />
                    </Pressable>
                ) : null}

                {isformel && (form.score_statut || 0) < 30 ? (
                    <View style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, backgroundColor: STATUT.attention.bg }}>
                        <SafeIcon IconComponent={Ionicons} name="information-circle-outline" size={17} color={STATUT.attention.fg} />
                        <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: STATUT.attention.fg }}>
                            Déclarée formelle, mais sans forme juridique ni documents vérifiés : le palier de formalisation reste « {form.palier || 'Informel'} ».
                        </Text>
                    </View>
                ) : null}

                <Pressable onPress={() => navigation.navigate(routes['formalisation'])} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: '#EEF0FF', borderWidth: 1, borderColor: '#DCDFFB' }, pressed && { opacity: 0.85 }]}>
                    <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                        <SafeIcon IconComponent={Ionicons} name="document-text-outline" size={19} color="#3730A3" />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: F.b, fontSize: 14, color: UI.ink }}>Documents légaux et formalisation</Text>
                        <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>Joindre un document, suivre sa vérification, demander des documents au Guichet unique</Text>
                    </View>
                    <SafeIcon IconComponent={Ionicons} name="chevron-forward" size={18} color="#3730A3" />
                </Pressable>

                {/* Santé */}
                <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink, marginTop: 4 }}>Santé de la coopérative</Text>
                <View style={{ flexDirection: large ? 'row' : 'column', gap: 14, alignItems: large ? 'flex-start' : 'stretch' }}>
                    <View style={{ flex: large ? 1 : undefined, gap: 14 }}>{blocDigitalisation}{blocActions}</View>
                    <View style={{ flex: large ? 1 : undefined, gap: 14 }}>{blocFormalisation}{blocCriteres}</View>
                </View>

                {/* Profil */}
                <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink, marginTop: 4 }}>Profil</Text>
                <View style={{ flexDirection: large ? 'row' : 'column', gap: 14, alignItems: large ? 'flex-start' : 'stretch' }}>
                    <View style={{ flex: large ? 1 : undefined, gap: 14 }}>{blocMembres}{blocExploitation}{blocEconomie}</View>
                    <View style={{ flex: large ? 1 : undefined, gap: 14 }}>{blocIdentite}{blocContact}{blocCollecte}{blocCarte}</View>
                </View>
            </ScrollView>

            <CompleterProfil visible={showProfil} profil={profil} idcooperative={idcooperative} onFermer={() => setShowProfil(false)} onEnregistre={() => {
                setShowProfil(false)
                fetchProfil()
                global.accueilARafraichir = true // l'accueil relit ses tâches au retour
                Snackbar.show({ text: 'Profil enregistré.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.successColor || '#2E7D32' })
            }} />

            {/* Centre de collecte / d'embarquement */}
            <Modal visible={showCollecte} transparent animationType="slide" onRequestClose={() => setShowCollecte(false)}>
                <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' }}>
                    <View style={{ backgroundColor: Colors.whiteColor, borderRadius: 16, padding: Spacing.lg, width: '92%', maxWidth: 420 }}>
                        <Text style={{ fontFamily: F.b, fontSize: 16, color: UI.ink }}>Centre de collecte</Text>
                        <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 4 }}>
                            Choisissez le centre où vos produits sont rassemblés et embarqués. Les centres sont définis par HewAgri ; les transporteurs de ses trajets sont proposés aux acheteurs avec leur prix.
                        </Text>
                        {(centres || []).length > 5 ? (
                            <TextInput
                                value={rechercheCentre}
                                onChangeText={setRechercheCentre}
                                placeholder="Rechercher un centre, une ville…"
                                style={{ borderWidth: 1, borderColor: '#D5DDD8', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, marginTop: 12, fontFamily: F.r, fontSize: 14, color: UI.ink }}
                            />
                        ) : null}
                        {centres === null ? (
                            <ActivityIndicator color={UI.vert} style={{ marginVertical: 24 }} />
                        ) : centres.length === 0 ? (
                            <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted, marginTop: 14, padding: 12, borderRadius: 10, backgroundColor: '#FFF7E6' }}>
                                Aucun centre n’est encore défini par HewAgri. Contactez l’équipe HewAgri pour faire ajouter le vôtre.
                            </Text>
                        ) : (
                            <ScrollView style={{ maxHeight: 340, marginTop: 12 }} contentContainerStyle={{ gap: 8 }}>
                                {centresFiltres.map((c) => {
                                    const actif = Number(centreChoisi) === Number(c.id)
                                    return (
                                        <Pressable key={c.id} onPress={() => setCentreChoisi(c.id)} accessibilityRole="radio" accessibilityState={{ checked: actif }}
                                            style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, borderWidth: actif ? 2 : 1, borderColor: actif ? UI.vert : '#D5DDD8', backgroundColor: actif ? '#EEF5F0' : Colors.whiteColor }}>
                                            <SafeIcon IconComponent={Ionicons} name={actif ? 'radio-button-on' : 'radio-button-off'} size={20} color={actif ? UI.vert : '#9AA5A0'} />
                                            <View style={{ flex: 1 }}>
                                                <Text style={{ fontFamily: F.b, fontSize: 14, color: UI.ink }}>{c.nom}</Text>
                                                <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.vert, marginTop: 2 }}>{c.ville}{c.province ? ` · ${c.province}` : ''} · {TYPES_CENTRE[c.type] || c.type}</Text>
                                                <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 2 }}>{c.adresse}</Text>
                                            </View>
                                        </Pressable>
                                    )
                                })}
                                {centresFiltres.length === 0 ? <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted }}>Aucun centre ne correspond.</Text> : null}
                            </ScrollView>
                        )}
                        <TouchableOpacity onPress={__onEnregistrerCollecte} disabled={isSavingCollecte || !centreChoisi} style={[btnPrimaryLg, { marginTop: Spacing.lg, width: '100%', opacity: centreChoisi ? 1 : 0.5 }]}>
                            {isSavingCollecte ? <ActivityIndicator color={Colors.whiteColor} /> : <Text style={{ fontFamily: 'mons-b', color: Colors.whiteColor }}>Enregistrer</Text>}
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => setShowCollecte(false)} style={{ marginTop: Spacing.sm, alignItems: 'center' }}>
                            <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor }}>Annuler</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Aperçu carte coopérative - recto/verso, vertical/horizontal + impression */}
            <Modal visible={showCardModal} transparent animationType="slide" onRequestClose={() => setShowCardModal(false)}>
                <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' }}>
                    <View style={{ backgroundColor: Colors.whiteColor, borderRadius: 16, padding: Spacing.lg, width: '92%', maxWidth: 420, alignItems: 'center' }}>
                        <CooperativeCardPreview
                            cooperative={profil?.cooperative}
                            sigle={profil?.sigle}
                            carteInfo={{ carte_qr: carteStatut?.carte_qr, date_achat_carte: carteStatut?.date_achat_carte, date_expiration_carte: carteStatut?.date_expiration_carte }}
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
                        <Text style={{ fontFamily: 'mons-b', fontSize: 16, marginBottom: Spacing.sm }}>Commander la carte coopérative</Text>
                        <Text style={{ fontFamily: 'mons', fontSize: 12, color: Colors.greyColor, marginBottom: Spacing.md }}>
                            Prix : {carteStatut?.prix?.CDF?.montant} CDF (≈ {carteStatut?.prix?.USD?.montant} USD) - validité 1 an à partir de la date d'achat.
                        </Text>

                        <Text style={{ fontFamily: 'mons-b', fontSize: 13, marginBottom: 6 }}>Devise</Text>
                        <View style={{ flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.md }}>
                            {['CDF', 'USD'].map((d) => (
                                <TouchableOpacity key={d} onPress={() => setDevise(d)} style={[devise === d ? btnPrimary : btnOutline, { flex: 1 }]}>
                                    <Text style={{ fontFamily: 'mons-b', color: devise === d ? Colors.whiteColor : Colors.primaryColor, textAlign: 'center' }}>{d}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <Text style={{ fontFamily: 'mons-b', fontSize: 13, marginBottom: 6 }}>Numéro à débiter</Text>
                        <View style={{ flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.sm }}>
                            <TouchableOpacity onPress={() => setModeNumero('moi')} style={[modeNumero === 'moi' ? btnPrimary : btnOutline, { flex: 1 }]}>
                                <Text style={{ fontFamily: 'mons-b', color: modeNumero === 'moi' ? Colors.whiteColor : Colors.primaryColor, textAlign: 'center' }}>Mon numéro</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => setModeNumero('autre')} style={[modeNumero === 'autre' ? btnPrimary : btnOutline, { flex: 1 }]}>
                                <Text style={{ fontFamily: 'mons-b', color: modeNumero === 'autre' ? Colors.whiteColor : Colors.primaryColor, textAlign: 'center' }}>Autre numéro</Text>
                            </TouchableOpacity>
                        </View>
                        {modeNumero === 'autre' && (
                            <TextInput
                                placeholder="ex: +243800000000"
                                value={numeroAutre}
                                onChangeText={setNumeroAutre}
                                keyboardType="phone-pad"
                                style={{ borderColor: Colors.primaryColor, borderWidth: 1, borderRadius: 8, padding: Spacing.sm, marginBottom: Spacing.md }}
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
        </View>
    )
}
