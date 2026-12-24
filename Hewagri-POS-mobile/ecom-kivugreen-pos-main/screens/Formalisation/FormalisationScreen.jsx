import * as React from 'react';
import { View, Text, TouchableOpacity, Modal, TextInput, ActivityIndicator, Platform, ScrollView, Pressable, Linking, RefreshControl, useWindowDimensions } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Snackbar from 'react-native-snackbar';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import { Colors } from '../../assets/colors/Colors';
import { Title } from '../../components/Title/Title';
import { onRunExternalRQST } from '../../services/communications';
import { endpoint } from '../../assets/configs/configs';

// ---------------------------------------------------------------------------
// Formalisation de la coopérative :
//  - documents légaux joints depuis le POS, vérifiés (validés ou rejetés) par
//    l'administration avant de compter dans l'indice de formalisation ;
//  - demandes de formalisation au Guichet unique (service de l'État), qui
//    délivre les documents demandés depuis son espace sur le site HewAgri.
// API : /formalisation/* (controller.formalisation.ts) et
// /cooperatives/cooperative/:id/documents (ajout d'un document).
// ---------------------------------------------------------------------------
const UI = { bg: '#F3F6F4', vert: '#048343', vertPale: '#E9F6EF', ink: '#17251D', muted: '#5F6B66', soft: '#8A968F', line: '#E3EAE6', champ: '#D5DED9', blanc: '#FFFFFF', piste: '#EDF2EF', indigo: '#3730A3', indigoPale: '#EEF0FF' }
const F = { r: 'mons-a', m: 'mons-m', b: 'mons' }
const ombre = Platform.OS === 'web' ? { boxShadow: '0 1px 2px rgba(16,40,28,0.05), 0 4px 14px rgba(16,40,28,0.04)' } : { elevation: 1 }
const TON = {
    valide: { fg: '#067647', bg: '#E7F6EC', l: 'Validé', i: 'checkmark-circle' },
    en_attente: { fg: '#B54708', bg: '#FEF3E2', l: 'En vérification', i: 'time' },
    rejete: { fg: '#B42318', bg: '#FDECEA', l: 'Rejeté', i: 'close-circle' },
    manquant: { fg: '#5F6B66', bg: '#EEF2F0', l: 'À fournir', i: 'ellipse-outline' },
}
const DEMANDE = {
    soumise: { fg: '#1D4E89', bg: '#E6F0FA', l: 'Envoyée au Guichet' },
    en_cours: { fg: '#3730A3', bg: '#EEF0FF', l: 'En traitement' },
    complement_demande: { fg: '#B54708', bg: '#FEF3E2', l: 'Complément demandé' },
    completee: { fg: '#067647', bg: '#E7F6EC', l: 'Terminée' },
    rejetee: { fg: '#B42318', bg: '#FDECEA', l: 'Rejetée' },
    annulee: { fg: '#5F6B66', bg: '#EEF2F0', l: 'Annulée' },
}
const ACTIONS = { soumettre: 'Demande envoyée', prendre_en_charge: 'Prise en charge par le Guichet', demander_complement: 'Complément demandé', repondre: 'Réponse envoyée', delivrer: 'Document délivré', terminer: 'Demande terminée', rejeter: 'Demande rejetée', annuler: 'Demande annulée' }

const lienFichier = (f) => (!f ? null : /^https?:\/\//i.test(f) ? f : `${endpoint}/${String(f).replace(/^\/+/, '')}`)
const dateFr = (iso, heure) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', ...(heure ? { hour: '2-digit', minute: '2-digit' } : {}) }) : '—')
const messageErreur = (err, done, defaut) => (typeof err?.data?.data === 'string' && err.data.data) || (typeof done?.data === 'string' && done.status !== 200 && done.data) || defaut
const toast = (text, ok = true) => Snackbar.show({ text, duration: Snackbar.LENGTH_LONG, backgroundColor: ok ? (Colors.successColor || '#2E7D32') : Colors.dangerColor })
const ouvrir = (f) => { const u = lienFichier(f); if (!u) return; if (Platform.OS === 'web') window.open(u, '_blank'); else Linking.openURL(u) }

const Pastille = ({ ton }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: ton.bg }}>
        {ton.i ? <SafeIcon IconComponent={Ionicons} name={ton.i} size={12} color={ton.fg} /> : null}
        <Text style={{ fontFamily: F.b, fontSize: 11, color: ton.fg }}>{ton.l}</Text>
    </View>
)

const Carte = ({ icone, titre, sousTitre, droite, children, couleur = UI.vert, pale = UI.vertPale }) => (
    <View style={{ backgroundColor: UI.blanc, borderRadius: 18, borderWidth: 1, borderColor: UI.line, padding: 16, ...ombre }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: pale, alignItems: 'center', justifyContent: 'center' }}>
                <SafeIcon IconComponent={Ionicons} name={icone} size={17} color={couleur} />
            </View>
            <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink }}>{titre}</Text>
                {sousTitre ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 1 }}>{sousTitre}</Text> : null}
            </View>
            {droite}
        </View>
        {children}
    </View>
)

const Bouton = ({ label, icone, onPress, disabled, plein = true, couleur = UI.vert, petit }) => (
    <TouchableOpacity disabled={disabled} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: petit ? 10 : 14, paddingVertical: petit ? 7 : 10, borderRadius: 10, backgroundColor: plein ? couleur : UI.blanc, borderWidth: 1, borderColor: couleur, opacity: disabled ? 0.45 : 1 }}>
        {icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={petit ? 14 : 16} color={plein ? '#fff' : couleur} /> : null}
        <Text style={{ fontFamily: F.b, fontSize: petit ? 12 : 13, color: plein ? '#fff' : couleur }}>{label}</Text>
    </TouchableOpacity>
)

const Fenetre = ({ visible, titre, onClose, children, pied }) => (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <View style={{ flex: 1, backgroundColor: 'rgba(10,25,18,0.45)', justifyContent: 'center', padding: 16 }}>
            <View style={{ backgroundColor: UI.blanc, borderRadius: 18, maxHeight: '92%', width: '100%', maxWidth: 560, alignSelf: 'center', overflow: 'hidden' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: UI.line }}>
                    <Text style={{ flex: 1, fontFamily: F.b, fontSize: 16, color: UI.ink }}>{titre}</Text>
                    <Pressable onPress={onClose} hitSlop={10}><SafeIcon IconComponent={Ionicons} name="close" size={22} color={UI.muted} /></Pressable>
                </View>
                <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>{children}</ScrollView>
                {pied ? <View style={{ padding: 14, borderTopWidth: 1, borderTopColor: UI.line, flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>{pied}</View> : null}
            </View>
        </View>
    </Modal>
)

const Choix = ({ actif, label, onPress, multi }) => (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: actif ? UI.vert : UI.champ, backgroundColor: actif ? UI.vertPale : UI.blanc }}>
        <SafeIcon IconComponent={Ionicons} name={multi ? (actif ? 'checkbox' : 'square-outline') : (actif ? 'radio-button-on' : 'radio-button-off')} size={18} color={actif ? UI.vert : UI.soft} />
        <Text style={{ flex: 1, fontFamily: actif ? F.b : F.m, fontSize: 13, color: UI.ink }}>{label}</Text>
    </Pressable>
)

export const FormalisationScreen = ({ navigation }) => {
    const idcooperative = global.coopec?.id || global.idcooperative
    const { width } = useWindowDimensions()
    const large = width >= 900
    const [espace, setEspace] = React.useState(null)
    const [catalogue, setCatalogue] = React.useState(null)
    const [chargement, setChargement] = React.useState(true)

    // Ajout de document
    const [ajout, setAjout] = React.useState(null) // { categorie, libelle }
    const [fichier, setFichier] = React.useState(null) // { part, nom, type, apercu }
    const [envoi, setEnvoi] = React.useState(false)
    // Demande au Guichet
    const [nouvelle, setNouvelle] = React.useState(false)
    const [selection, setSelection] = React.useState([])
    const [formeVisee, setFormeVisee] = React.useState(null)
    const [messageDemande, setMessageDemande] = React.useState('')
    const [reponse, setReponse] = React.useState(null) // { demande, texte }

    const charger = React.useCallback(() => {
        if (!idcooperative) { setChargement(false); return }
        setChargement(true)
        onRunExternalRQST({ method: 'GET', url: `/formalisation/cooperative/${idcooperative}` }, (err, done) => {
            setChargement(false)
            if (done && done.status === 200) setEspace(done.data)
            else toast(messageErreur(err, done, 'Impossible de charger les documents.'), false)
        })
    }, [idcooperative])

    React.useEffect(() => {
        charger()
        onRunExternalRQST({ method: 'GET', url: '/formalisation/catalogue' }, (err, done) => { if (done && done.status === 200) setCatalogue(done.data) })
    }, [charger])

    const coop = espace?.cooperative || {}
    const documents = espace?.documents || []
    const compteurs = espace?.compteurs || { en_attente: 0, valide: 0, rejete: 0 }
    const indice = espace?.indice || {}
    const demandes = espace?.demandes || []
    const forme = (catalogue?.formes || []).find((f) => f.code === coop.forme_juridique)
    const libelles = React.useMemo(() => {
        const m = {}
        ;(catalogue?.categories_documents || []).forEach((c) => { m[c.categorie] = c.libelle })
        ;(catalogue?.documents_etat || []).forEach((c) => { m[c.categorie] = c.libelle })
        return m
    }, [catalogue])

    // Statut de chaque document obligatoire (le plus favorable des dépôts).
    const obligatoires = (forme?.obligatoires || []).map((cat) => {
        const deposes = documents.filter((d) => d.categorie === cat)
        const statut = deposes.some((d) => d.statut === 'valide') ? 'valide' : deposes.some((d) => d.statut === 'en_attente') ? 'en_attente' : deposes.some((d) => d.statut === 'rejete') ? 'rejete' : 'manquant'
        return { categorie: cat, libelle: libelles[cat] || cat, statut }
    })

    // ----- choix du fichier -----
    const choisirImage = async (camera) => {
        const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync()
        if (!perm.granted) { toast(camera ? "Autorisez l'appareil photo." : "Autorisez l'accès à la galerie.", false); return }
        const r = camera
            ? await ImagePicker.launchCameraAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.8 })
            : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.8 })
        if (r.canceled || !r.assets?.[0]) return
        const a = r.assets[0]
        const type = a.mimeType || 'image/jpeg'
        // L'API contrôle l'extension : elle doit suivre le type réel (un JPEG
        // d'iPhone peut garder un nom en .HEIC).
        const ext = { 'image/png': 'png', 'image/webp': 'webp' }[type] || 'jpg'
        const nom = `${(a.fileName || `document_${Date.now()}`).replace(/\.[^.]*$/, '')}.${ext}`
        if (Platform.OS === 'web') {
            const part = a.file || await (await fetch(a.uri)).blob()
            setFichier({ part, nom, type, apercu: a.uri })
        } else {
            setFichier({ part: { uri: a.uri, type, name: nom }, nom, type, apercu: a.uri })
        }
    }

    const choisirPdf = () => {
        if (Platform.OS !== 'web' || typeof document === 'undefined') return
        const input = document.createElement('input')
        input.type = 'file'
        input.accept = 'application/pdf,image/jpeg,image/png,image/webp'
        input.onchange = () => {
            const f = input.files?.[0]
            if (!f) return
            if (f.size > 20 * 1024 * 1024) { toast('Le fichier dépasse 20 Mo.', false); return }
            setFichier({ part: f, nom: f.name, type: f.type, apercu: null })
        }
        input.click()
    }

    const envoyerDocument = () => {
        if (!ajout?.categorie || !fichier) return
        const fd = new FormData()
        if (Platform.OS === 'web') fd.append('fichier', fichier.part, fichier.nom)
        else fd.append('fichier', fichier.part)
        fd.append('categorie', ajout.categorie)
        fd.append('type', (forme?.obligatoires || []).includes(ajout.categorie) ? 'obligatoire' : 'additionnel')
        if (ajout.libelle) fd.append('libelle', ajout.libelle)
        setEnvoi(true)
        onRunExternalRQST({ method: 'POST', url: `/cooperatives/cooperative/${idcooperative}/documents`, data: fd }, (err, done) => {
            setEnvoi(false)
            if (done && done.status === 200) {
                toast("Document envoyé : l'administration HewAgri va le vérifier.")
                setAjout(null); setFichier(null); charger()
            } else toast(messageErreur(err, done, "Échec de l'envoi du document."), false)
        })
    }

    // ----- demandes -----
    const envoyerDemande = () => {
        if (!selection.length) return
        setEnvoi(true)
        onRunExternalRQST({ method: 'POST', url: `/formalisation/cooperative/${idcooperative}/demandes`, data: { documents_demandes: selection, forme_juridique_visee: formeVisee, message: messageDemande } }, (err, done) => {
            setEnvoi(false)
            if (done && done.status === 200) {
                toast(done.data?.message || 'Demande envoyée au Guichet unique.')
                setNouvelle(false); setSelection([]); setFormeVisee(null); setMessageDemande(''); charger()
            } else toast(messageErreur(err, done, "Échec de l'envoi de la demande."), false)
        })
    }

    const actionDemande = (d, action, texte) => {
        setEnvoi(true)
        onRunExternalRQST({ method: 'PUT', url: `/formalisation/cooperative/${idcooperative}/demandes/${d.id}/${action}`, data: { message: texte } }, (err, done) => {
            setEnvoi(false)
            if (done && done.status === 200) { toast(done.data?.message || 'Demande mise à jour.'); setReponse(null); charger() }
            else toast(messageErreur(err, done, 'Action impossible.'), false)
        })
    }

    const toutesCategories = React.useMemo(() => {
        const vues = new Set()
        const liste = []
        ;(forme?.obligatoires || []).forEach((c) => { vues.add(c); liste.push({ categorie: c, libelle: libelles[c] || c, groupe: 'Obligatoires pour votre forme juridique' }) })
        ;[...(catalogue?.categories_documents || []), ...(catalogue?.documents_etat || [])].forEach((c) => { if (!vues.has(c.categorie)) { vues.add(c.categorie); liste.push({ ...c, groupe: 'Autres documents' }) } })
        liste.push({ categorie: 'autre', libelle: 'Autre document…', groupe: 'Autres documents' })
        return liste
    }, [catalogue, forme, libelles])

    // ----- rendu -----
    const blocResume = (
        <View style={{ backgroundColor: UI.vert, borderRadius: 20, padding: 18, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <View style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 5, borderColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontFamily: F.b, fontSize: 19, color: '#fff' }}>{Math.round(indice.score_total || 0)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.m, fontSize: 12, color: 'rgba(255,255,255,0.8)' }}>Indice de formalisation /100</Text>
                    <Text style={{ fontFamily: F.b, fontSize: 18, color: '#fff' }}>{indice.palier || 'Informel'}</Text>
                    <Text style={{ fontFamily: F.r, fontSize: 12, color: 'rgba(255,255,255,0.85)' }}>{coop.isformel ? (forme?.libelle || 'Forme juridique à préciser') : 'Coopérative informelle'}</Text>
                </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
                {[['valide', 'Validés'], ['en_attente', 'En vérification'], ['rejete', 'Rejetés']].map(([k, l]) => (
                    <View key={k} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 12, padding: 10 }}>
                        <Text style={{ fontFamily: F.b, fontSize: 18, color: '#fff' }}>{compteurs[k] || 0}</Text>
                        <Text style={{ fontFamily: F.m, fontSize: 11, color: 'rgba(255,255,255,0.85)' }}>{l}</Text>
                    </View>
                ))}
            </View>
            <Text style={{ fontFamily: F.r, fontSize: 11.5, color: 'rgba(255,255,255,0.85)' }}>Seuls les documents validés par l’administration comptent dans l’indice.</Text>
        </View>
    )

    const blocObligatoires = obligatoires.length ? (
        <Carte icone="list-outline" titre="Documents obligatoires" sousTitre={forme?.libelle}>
            <View style={{ gap: 8 }}>
                {obligatoires.map((o) => (
                    <View key={o.categorie} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <Text style={{ flex: 1, fontFamily: F.m, fontSize: 13, color: UI.ink }}>{o.libelle}</Text>
                        {o.statut === 'manquant' || o.statut === 'rejete'
                            ? <Bouton petit plein={false} icone="cloud-upload-outline" label={o.statut === 'rejete' ? 'Remplacer' : 'Ajouter'} onPress={() => setAjout({ categorie: o.categorie })} />
                            : <Pastille ton={TON[o.statut]} />}
                    </View>
                ))}
            </View>
        </Carte>
    ) : null

    const blocDocuments = (
        <Carte icone="document-text-outline" titre="Documents légaux" sousTitre={`${documents.length} document(s) joint(s)`}
            droite={<Bouton petit icone="add" label="Ajouter" onPress={() => setAjout({ categorie: null })} />}>
            {!documents.length ? (
                <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted }}>Aucun document. Ajoutez vos statuts, PV de l’assemblée constitutive, certificat… : ils seront vérifiés par l’administration HewAgri.</Text>
            ) : (
                <View style={{ gap: 10 }}>
                    {documents.map((d) => {
                        const ton = TON[d.statut] || TON.en_attente
                        return (
                            <View key={d.id} style={{ borderWidth: 1, borderColor: d.statut === 'rejete' ? '#F7C9C4' : UI.line, borderRadius: 14, padding: 12, gap: 6 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                                    <SafeIcon IconComponent={Ionicons} name={/\.pdf$/i.test(d.fichier) ? 'document-outline' : 'image-outline'} size={20} color={ton.fg} />
                                    <View style={{ flex: 1 }}>
                                        <Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.ink }}>{d.libelle}</Text>
                                        <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>
                                            {d.source === 'guichet' ? `Délivré par le Guichet unique${d.numero ? ` · n° ${d.numero}` : ''}` : `Ajouté le ${dateFr(d.date_ajout)}`}
                                        </Text>
                                    </View>
                                    <Pastille ton={ton} />
                                </View>
                                {d.statut === 'rejete' && d.motif_rejet ? <Text style={{ fontFamily: F.m, fontSize: 12, color: TON.rejete.fg, backgroundColor: TON.rejete.bg, borderRadius: 8, padding: 8 }}>Motif : {d.motif_rejet}</Text> : null}
                                <View style={{ flexDirection: 'row', gap: 8 }}>
                                    <Bouton petit plein={false} icone="open-outline" label="Voir" onPress={() => ouvrir(d.fichier)} />
                                    {d.statut === 'rejete' ? <Bouton petit plein={false} icone="refresh" label="Envoyer un nouveau document" onPress={() => setAjout({ categorie: d.categorie, libelle: d.categorie === 'autre' ? d.libelle : undefined })} /> : null}
                                </View>
                            </View>
                        )
                    })}
                </View>
            )}
        </Carte>
    )

    const blocDemandes = (
        <Carte icone="business-outline" couleur={UI.indigo} pale={UI.indigoPale} titre="Demandes au Guichet unique" sousTitre="Demandez à l’État les documents dont la coopérative a besoin"
            droite={<Bouton petit couleur={UI.indigo} icone="send" label="Nouvelle demande" disabled={espace?.demande_active} onPress={() => setNouvelle(true)} />}>
            {espace?.demande_active ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginBottom: 8 }}>Une demande est en cours : vous pourrez en lancer une autre après sa clôture.</Text> : null}
            {!demandes.length ? (
                <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted }}>Aucune demande. Sélectionnez les documents à obtenir (RCCM, Id. Nat., certificat SNCOOP…) : le Guichet unique les traite et les dépose ici.</Text>
            ) : (
                <View style={{ gap: 12 }}>
                    {demandes.map((d) => {
                        const ton = DEMANDE[d.statut] || DEMANDE.soumise
                        return (
                            <View key={d.id} style={{ borderWidth: 1, borderColor: UI.line, borderRadius: 14, padding: 12, gap: 8 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                    <Text style={{ flex: 1, fontFamily: F.b, fontSize: 13.5, color: UI.ink }}>{d.reference}</Text>
                                    <Pastille ton={ton} />
                                </View>
                                <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>Envoyée le {dateFr(d.createdAt)}{d.agent ? ` · ${d.agent.service}` : ''}{d.libelle_forme_visee ? ` · ${d.libelle_forme_visee}` : ''}</Text>
                                <View style={{ height: 6, borderRadius: 3, backgroundColor: UI.piste, overflow: 'hidden' }}>
                                    <View style={{ height: 6, width: `${d.avancement?.pourcentage || 0}%`, backgroundColor: UI.vert }} />
                                </View>
                                {(d.avancement?.pieces || []).map((p) => (
                                    <View key={p.categorie} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                        <SafeIcon IconComponent={Ionicons} name={p.delivre ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={p.delivre ? TON.valide.fg : UI.soft} />
                                        <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: UI.ink }}>{p.libelle}{p.document?.numero ? ` · n° ${p.document.numero}` : ''}</Text>
                                        {p.delivre && p.document ? <Pressable onPress={() => ouvrir(p.document.fichier)}><Text style={{ fontFamily: F.b, fontSize: 12, color: UI.vert }}>Voir</Text></Pressable> : null}
                                    </View>
                                ))}
                                {d.motif && (d.statut === 'complement_demande' || d.statut === 'rejetee') ? (
                                    <Text style={{ fontFamily: F.m, fontSize: 12, color: ton.fg, backgroundColor: ton.bg, borderRadius: 8, padding: 8 }}>{d.statut === 'rejetee' ? 'Motif du rejet' : 'Le Guichet demande'} : {d.motif}</Text>
                                ) : null}
                                {d.historique?.length ? (
                                    <Text style={{ fontFamily: F.r, fontSize: 11, color: UI.soft }}>Dernière étape : {ACTIONS[d.historique[d.historique.length - 1].action] || d.historique[d.historique.length - 1].action} · {dateFr(d.historique[d.historique.length - 1].date, true)}</Text>
                                ) : null}
                                {d.statut === 'complement_demande' || d.statut === 'soumise' ? (
                                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                                        {d.statut === 'complement_demande' ? <Bouton petit couleur={UI.indigo} icone="chatbubble-ellipses-outline" label="Répondre" onPress={() => setReponse({ demande: d, texte: '' })} /> : null}
                                        <Bouton petit plein={false} couleur={Colors.dangerColor || '#B42318'} icone="close" label="Annuler la demande" disabled={envoi} onPress={() => actionDemande(d, 'annuler')} />
                                    </View>
                                ) : null}
                            </View>
                        )
                    })}
                </View>
            )}
        </Carte>
    )

    const groupes = toutesCategories.reduce((acc, c) => { (acc[c.groupe] = acc[c.groupe] || []).push(c); return acc }, {})

    return (
        <View style={{ flex: 1, backgroundColor: UI.bg }}>
            <Title title="Formalisation" navigation={navigation} />
            {!idcooperative ? (
                <Text style={{ margin: 20, fontFamily: F.m, color: UI.muted }}>Aucune coopérative associée à ce compte.</Text>
            ) : (
                <ScrollView contentContainerStyle={{ padding: large ? 24 : 14, gap: 14, maxWidth: 1180, width: '100%', alignSelf: 'center' }}
                    refreshControl={<RefreshControl refreshing={chargement} onRefresh={charger} />}>
                    {chargement && !espace ? <ActivityIndicator color={UI.vert} style={{ marginTop: 40 }} /> : (
                        <View style={{ flexDirection: large ? 'row' : 'column', gap: 14, alignItems: large ? 'flex-start' : 'stretch' }}>
                            <View style={{ flex: large ? 1 : undefined, gap: 14 }}>{blocResume}{blocObligatoires}{blocDocuments}</View>
                            <View style={{ flex: large ? 1 : undefined, gap: 14 }}>{blocDemandes}</View>
                        </View>
                    )}
                </ScrollView>
            )}

            {/* Ajout d'un document */}
            <Fenetre visible={!!ajout} titre="Ajouter un document légal" onClose={() => { setAjout(null); setFichier(null) }}
                pied={<>
                    <Bouton plein={false} label="Annuler" onPress={() => { setAjout(null); setFichier(null) }} />
                    <Bouton icone="cloud-upload-outline" label={envoi ? 'Envoi…' : 'Envoyer pour vérification'} disabled={envoi || !ajout?.categorie || !fichier || (ajout?.categorie === 'autre' && !ajout?.libelle)} onPress={envoyerDocument} />
                </>}>
                <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.muted }}>1. Type de document</Text>
                {Object.entries(groupes).map(([g, liste]) => (
                    <View key={g} style={{ gap: 6 }}>
                        <Text style={{ fontFamily: F.m, fontSize: 11.5, color: UI.soft, textTransform: 'uppercase' }}>{g}</Text>
                        {liste.map((c) => <Choix key={c.categorie} actif={ajout?.categorie === c.categorie} label={c.libelle} onPress={() => setAjout((a) => ({ ...a, categorie: c.categorie }))} />)}
                    </View>
                ))}
                {ajout?.categorie === 'autre' ? (
                    <TextInput value={ajout?.libelle || ''} onChangeText={(t) => setAjout((a) => ({ ...a, libelle: t }))} placeholder="Nom du document (ex. : règlement intérieur signé)"
                        style={{ borderWidth: 1, borderColor: UI.champ, borderRadius: 10, padding: 10, fontFamily: F.m, fontSize: 13, color: UI.ink }} />
                ) : null}
                <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.muted, marginTop: 4 }}>2. Fichier (PDF ou photo lisible)</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    <Bouton plein={false} icone="camera-outline" label="Prendre une photo" onPress={() => choisirImage(true)} />
                    <Bouton plein={false} icone="images-outline" label="Galerie" onPress={() => choisirImage(false)} />
                    {Platform.OS === 'web' ? <Bouton plein={false} icone="document-attach-outline" label="Fichier PDF" onPress={choisirPdf} /> : null}
                </View>
                {fichier ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, backgroundColor: UI.vertPale }}>
                        <SafeIcon IconComponent={Ionicons} name="checkmark-circle" size={18} color={UI.vert} />
                        <Text numberOfLines={1} style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: UI.ink }}>{fichier.nom}</Text>
                    </View>
                ) : null}
                <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>Le document sera vérifié par l’administration HewAgri. S’il est rejeté, le motif s’affichera ici et vous pourrez en envoyer un nouveau.</Text>
            </Fenetre>

            {/* Nouvelle demande */}
            <Fenetre visible={nouvelle} titre="Demande de formalisation" onClose={() => setNouvelle(false)}
                pied={<>
                    <Bouton plein={false} label="Annuler" onPress={() => setNouvelle(false)} />
                    <Bouton couleur={UI.indigo} icone="send" label={envoi ? 'Envoi…' : `Envoyer (${selection.length})`} disabled={envoi || !selection.length} onPress={envoyerDemande} />
                </>}>
                <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>Votre demande est transmise au Guichet unique. Ses agents examinent votre dossier (documents déjà validés, comité, membres) et déposent ici les documents délivrés.</Text>
                <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.muted }}>Documents à obtenir</Text>
                {(catalogue?.documents_etat || []).map((c) => (
                    <Choix key={c.categorie} multi actif={selection.includes(c.categorie)} label={c.libelle}
                        onPress={() => setSelection((s) => (s.includes(c.categorie) ? s.filter((x) => x !== c.categorie) : [...s, c.categorie]))} />
                ))}
                <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.muted, marginTop: 4 }}>Forme juridique visée (facultatif)</Text>
                {(catalogue?.formes || []).slice(0, 3).map((f) => (
                    <Choix key={f.code} actif={formeVisee === f.code} label={`${f.libelle}${f.membres_min ? ` · ${f.membres_min} membres min.` : ''}`} onPress={() => setFormeVisee(formeVisee === f.code ? null : f.code)} />
                ))}
                <TextInput value={messageDemande} onChangeText={setMessageDemande} multiline maxLength={1000} placeholder="Message au Guichet unique (facultatif)"
                    style={{ minHeight: 80, borderWidth: 1, borderColor: UI.champ, borderRadius: 10, padding: 10, fontFamily: F.m, fontSize: 13, color: UI.ink, textAlignVertical: 'top' }} />
            </Fenetre>

            {/* Réponse à un complément */}
            <Fenetre visible={!!reponse} titre={reponse ? `Répondre — ${reponse.demande.reference}` : ''} onClose={() => setReponse(null)}
                pied={<>
                    <Bouton plein={false} label="Annuler" onPress={() => setReponse(null)} />
                    <Bouton couleur={UI.indigo} icone="send" label="Envoyer la réponse" disabled={envoi || !(reponse?.texte || '').trim()} onPress={() => actionDemande(reponse.demande, 'repondre', reponse.texte)} />
                </>}>
                {reponse?.demande?.motif ? <Text style={{ fontFamily: F.m, fontSize: 12.5, color: DEMANDE.complement_demande.fg, backgroundColor: DEMANDE.complement_demande.bg, borderRadius: 8, padding: 10 }}>Le Guichet demande : {reponse.demande.motif}</Text> : null}
                <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>Si une pièce est demandée, ajoutez-la d’abord dans « Documents légaux », puis répondez ici.</Text>
                <TextInput value={reponse?.texte || ''} onChangeText={(t) => setReponse((r) => ({ ...r, texte: t }))} multiline maxLength={1000} placeholder="Votre réponse"
                    style={{ minHeight: 90, borderWidth: 1, borderColor: UI.champ, borderRadius: 10, padding: 10, fontFamily: F.m, fontSize: 13, color: UI.ink, textAlignVertical: 'top' }} />
            </Fenetre>
        </View>
    )
}
