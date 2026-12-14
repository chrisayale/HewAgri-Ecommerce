import * as React from 'react';
import { View, Text, Image, TouchableOpacity, Modal, TextInput, ActivityIndicator, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Colors } from '../../assets/colors/Colors';
import { Dims } from '../../assets/dimensions/Dimemensions';
import { Footer } from '../../components/Footer/comp.footer';
import { Title } from '../../components/Title/Title';
import { Divider } from 'react-native-elements';
import { onRunExternalRQST } from '../../services/communications';
import { endpoint } from '../../assets/configs/configs';
import Snackbar from 'react-native-snackbar';
import { Spacing, btnPrimary, btnPrimaryLg, btnOutline, cardElevated, badgeSuccess, badgeWarning, badgeDanger } from '../../assets/styles/Styles';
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

// Barre de progression de digitalisation - même formule partagée que
// l'Admin web/E-commerce (voir helper.digitalisation.ts côté backend,
// controller.cooperatives.ts getonebyid()). Jamais recalculée ici : affiche
// simplement ce que le backend a déjà calculé.
const BarreDigitalisation = ({ score }) => {
    const couleur = score >= 70 ? (Colors.successColor || '#2E7D32') : score >= 40 ? (Colors.warningColor || '#F57F17') : Colors.dangerColor
    return (
        <View style={{ marginTop: 6 }}>
            <View style={{ height: 14, borderRadius: 7, backgroundColor: '#E8EDF2', overflow: 'hidden' }}>
                <View style={{ height: '100%', width: `${Math.min(Math.max(score || 0, 0), 100)}%`, backgroundColor: couleur, borderRadius: 7 }} />
            </View>
            <Text style={{ fontFamily: 'mons-b', color: couleur, marginTop: 4 }}>{score ?? 0}%</Text>
        </View>
    )
}

export const AboutcoopScreen = ({ navigation }) => {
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

    return (
        <View style={{ backgroundColor: Colors.whiteColor, flex: 1 }}>
            <Title
                title={`A propos de ${cooperative || '---'}`}
                subtitle={`Ce qu'il faut savoir sur ${cooperative || 'cette coopérative'}`}
                navigation={navigation}
            />
            <View style={{ padding: 20, alignSelf: 'stretch' }}>
                <View style={{ alignItems: 'center', marginBottom: 12 }}>
                    <TouchableOpacity onPress={__onChangerLogo} disabled={isUploadingLogo} style={{ alignItems: 'center' }}>
                        {logo ? (
                            <Image source={{ uri: resolveImageUrl(logo) }} style={{ width: 90, height: 90, borderRadius: 45, backgroundColor: '#eee' }} />
                        ) : (
                            <View style={{ width: 90, height: 90, borderRadius: 45, backgroundColor: '#E8EDF2', alignItems: 'center', justifyContent: 'center' }}>
                                <Text style={{ fontFamily: 'mons-b', color: Colors.greyColor, fontSize: 11, textAlign: 'center' }}>Pas de logo</Text>
                            </View>
                        )}
                        <Text style={{ fontFamily: 'mons-e', color: Colors.primaryColor, fontSize: 12, marginTop: 6 }}>
                            {isUploadingLogo ? 'Envoi en cours...' : 'Modifier le logo'}
                        </Text>
                    </TouchableOpacity>
                </View>
                <Text style={{ fontFamily: 'mons-b', fontSize: Dims.bigtitletextsize, textAlign: 'center' }}>A propos de {cooperative || '---'}</Text>
                <Divider />
                <View style={{ paddingVertical: 10, paddingHorizontal: 1 }}>
                    <View style={{ paddingTop: 10 }}>
                        <Text style={{ fontFamily: 'mons-e' }}>Coopérative</Text>
                        <Text style={{ fontFamily: 'mons' }}>{cooperative || '---'}</Text>
                    </View>
                    <View style={{ paddingTop: 10 }}>
                        <Text style={{ fontFamily: 'mons-e' }}>Sigle</Text>
                        <Text style={{ fontFamily: 'mons' }}>{sigle || '---'}</Text>
                    </View>
                    <View style={{ paddingTop: 10 }}>
                        <Text style={{ fontFamily: 'mons-e' }}>Adresse</Text>
                        <Text style={{ fontFamily: 'mons' }}>{adresse || '---'}</Text>
                    </View>
                    <View style={{ paddingTop: 10 }}>
                        <Text style={{ fontFamily: 'mons-e' }}>Email</Text>
                        <Text style={{ fontFamily: 'mons' }}>{email || '---'}</Text>
                    </View>
                    <View style={{ paddingTop: 10 }}>
                        <Text style={{ fontFamily: 'mons-e' }}>Téléphone</Text>
                        <Text style={{ fontFamily: 'mons' }}>{phone || '---'}</Text>
                    </View>

                    {!isLoading && (
                        <>
                            <View style={{ paddingTop: 16 }}>
                                <Text style={{ fontFamily: 'mons-e' }}>Niveau de digitalisation</Text>
                                <BarreDigitalisation score={taux_digitalisation_membres} />
                                <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, fontSize: 11, marginTop: 4 }}>
                                    60% du score = membres réellement enregistrés / membres déclarés
                                    {' '}({membres_digitalises ?? 0} / {nombre_membres_declares ?? '—'}
                                    {digitalisation?.ratio_membres_pct !== null && digitalisation?.ratio_membres_pct !== undefined ? ` = ${digitalisation.ratio_membres_pct}%` : ''})
                                    . 40% restants : complétude du profil et activité/traçabilité.
                                </Text>
                            </View>

                            <View style={{ paddingTop: 16 }}>
                                <Text style={{ fontFamily: 'mons-e' }}>Répartition des membres enregistrés</Text>
                                <View style={{ flexDirection: 'row', gap: 20, marginTop: 6 }}>
                                    <Text style={{ fontFamily: 'mons-b' }}>
                                        Hommes : {composition_genre?.hommes ?? 0}
                                        {composition_genre?.pourcentage_hommes !== null && composition_genre?.pourcentage_hommes !== undefined ? ` (${composition_genre.pourcentage_hommes}%)` : ''}
                                    </Text>
                                    <Text style={{ fontFamily: 'mons-b' }}>
                                        Femmes : {composition_genre?.femmes ?? 0}
                                        {composition_genre?.pourcentage_femmes !== null && composition_genre?.pourcentage_femmes !== undefined ? ` (${composition_genre.pourcentage_femmes}%)` : ''}
                                    </Text>
                                </View>
                                {!!composition_genre?.non_renseigne && (
                                    <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, fontSize: 11, marginTop: 4 }}>
                                        {composition_genre.non_renseigne} membre(s) sans genre renseigné (exclu du calcul des %).
                                    </Text>
                                )}
                            </View>

                            {!!statistiques_telephone && (
                                <View style={{ paddingTop: 16 }}>
                                    <Text style={{ fontFamily: 'mons-e' }}>Membres avec / sans téléphone personnel</Text>
                                    <View style={{ flexDirection: 'row', gap: 20, marginTop: 6 }}>
                                        <Text style={{ fontFamily: 'mons-b' }}>
                                            Avec : {statistiques_telephone.avec_telephone ?? 0}
                                            {statistiques_telephone.pourcentage_avec_telephone != null ? ` (${statistiques_telephone.pourcentage_avec_telephone}%)` : ''}
                                        </Text>
                                        <Text style={{ fontFamily: 'mons-b' }}>
                                            Sans : {statistiques_telephone.sans_telephone ?? 0}
                                            {statistiques_telephone.pourcentage_sans_telephone != null ? ` (${statistiques_telephone.pourcentage_sans_telephone}%)` : ''}
                                        </Text>
                                    </View>
                                </View>
                            )}

                            <View style={{ paddingTop: 16 }}>
                                <Text style={{ fontFamily: 'mons-e' }}>
                                    Niveau de formalisation — {isformel ? 'Formelle' : 'Informelle'}
                                    {forme_juridique ? ` (${forme_juridique})` : ''}
                                </Text>
                                <BarreDigitalisation score={formalisation?.score_total} />
                                <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, fontSize: 11, marginTop: 4 }}>
                                    Palier : {formalisation?.palier || 'Informel'} · Documents additionnels : {formalisation?.nb_documents_additionnels ?? 0} · Import-export : {formalisation?.nb_documents_import_export ?? 0}
                                </Text>
                                {!!formalisation?.documents_obligatoires?.length && (
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                                        {formalisation.documents_obligatoires.map((d) => (
                                            <View key={d.categorie} style={{ paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6, backgroundColor: d.satisfait ? '#E8F5E9' : '#FDEDEC' }}>
                                                <Text style={{ fontFamily: 'mons-e', fontSize: 11, color: d.satisfait ? (Colors.successColor || '#2E7D32') : Colors.dangerColor }}>
                                                    {d.satisfait ? '✓' : '✗'} {d.libelle}
                                                </Text>
                                            </View>
                                        ))}
                                    </View>
                                )}
                            </View>
                        </>
                    )}

                    <View style={{ paddingTop: 16 }}>
                        <Text style={{ fontFamily: 'mons-e' }}>Nombre des membres</Text>
                        {isLoading ? (
                            <Text style={{ fontFamily: 'mons', color: Colors.textColor }}>Chargement...</Text>
                        ) : (
                            <Text style={{ fontFamily: 'mons' }}>{membres_digitalises ?? 0} Membre{(membres_digitalises ?? 0) > 1 ? 's' : ''}</Text>
                        )}
                    </View>

                    {carteStatut && (
                        <View style={[cardElevated, { marginTop: 20, padding: Spacing.lg }]}>
                            <Text style={{ fontFamily: 'mons-b', fontSize: 14 }}>Carte coopérative</Text>
                            <View style={{ marginTop: Spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: Spacing.sm }}>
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
                                            <Text style={{ fontFamily: 'mons-b', fontSize: 12, color: Colors.primaryColor }}>Voir la carte</Text>
                                        </TouchableOpacity>
                                    )}
                                    {carteStatut.peut_commander && (
                                        <TouchableOpacity onPress={() => setShowCommanderModal(true)} style={[btnPrimary, { paddingHorizontal: Spacing.md }]}>
                                            <Text style={{ fontFamily: 'mons-b', fontSize: 12, color: Colors.whiteColor }}>Commander la carte</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </View>
                        </View>
                    )}
                </View>
            </View>
            <Footer />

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
