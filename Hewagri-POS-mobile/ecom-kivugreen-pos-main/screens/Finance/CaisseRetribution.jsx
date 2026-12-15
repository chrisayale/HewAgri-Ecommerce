import * as React from 'react'
import { View, Text, ScrollView, Pressable, TextInput, Image, Platform, ActivityIndicator, RefreshControl, useWindowDimensions } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import PosPrinter from 'react-native-pos-printer'
import { Title } from '../../components/Title/Title'
import { BarcodereaderComponenent } from '../../components/Scanner/ScannerComponent'
import { decodeBase64, belongsToThisCooperative, checkIfExpired, unixToDate, formatDate } from '../../assets/helper/helper.all'
import { onRunExternalRQST } from '../../services/communications'
import { appname } from '../../assets/configs/configs'
import { SafeIcon, Ionicons } from '../../components/Icon/Icon'
import { UI, F, ombre, STATUT, Pastille, nombre, montant, dateCourte, nomComplet, normaliser } from '../Credits/creditUI'
import { Carte, EnTete, Kpi, Alerte, Avatar } from '../Approvisionnement/approUI'

// Caisse de rétribution (Coopérative -> Producteur) - voir controller.retributions.ts.
// Données : GET /retributions/cooperative/:id/synthese (soldes de tous les membres),
// GET /retributions/membre/:id/recapitulatif (détail et historique d'un membre),
// POST /retributions/membre/:id/cash | mobilemoney (multipart, preuves).

const DEVISES = ['CDF', 'USD']
const ETAT_MEMBRE = {
  a_payer: { label: 'À payer', ton: 'attention', icone: 'wallet-outline' },
  a_regulariser: { label: 'Montant non calculé', ton: 'info', icone: 'help-circle-outline' },
  a_jour: { label: 'À jour', ton: 'bon', icone: 'checkmark-circle-outline' },
  sans_livraison: { label: 'Aucune livraison', ton: 'neutre' },
}
const ETAT_PAIEMENT = { reussi: { label: 'Payé', ton: 'bon' }, en_attente: { label: 'En attente', ton: 'attention' }, echoue: { label: 'Échoué', ton: 'critique' } }
const MODES_ID = [['liste', 'Rechercher', 'search-outline'], ['qr', 'Scanner', 'qr-code-outline'], ['code', 'Code', 'keypad-outline']]
const texteDevises = (o, vide = '0 CDF') => DEVISES.filter((d) => (o?.[d] || 0) > 0.005).map((d) => montant(o[d], d)).join(' + ') || vide

const Champ = ({ label, requis, children, aide }) => (
  <View style={{ marginBottom: 12 }}>
    <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink, marginBottom: 6 }}>{label}{requis ? <Text style={{ color: STATUT.critique.fg }}> *</Text> : null}</Text>
    {children}
    {aide ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 4 }}>{aide}</Text> : null}
  </View>
)
const styleSaisie = { borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 12, fontFamily: F.m, fontSize: 14, color: UI.ink, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) }

export const CaisseRetributionScreen = ({ navigation }) => {
  const { width } = useWindowDimensions()
  const large = width >= 900
  const idCoop = global.idcooperative

  const [synthese, setSynthese] = React.useState(null)
  const [chargement, setChargement] = React.useState(false)
  const [erreur, setErreur] = React.useState(null)
  const [mode, setMode] = React.useState('liste')
  const [recherche, setRecherche] = React.useState('')
  const [filtre, setFiltre] = React.useState('tous')
  const [code, setCode] = React.useState('')
  const [scannerKey, setScannerKey] = React.useState(0)
  const [message, setMessage] = React.useState(null)

  const [membre, setMembre] = React.useState(null)
  const [recap, setRecap] = React.useState(null)
  const [chargementRecap, setChargementRecap] = React.useState(false)

  const [modePaiement, setModePaiement] = React.useState(null)
  const [montantSaisi, setMontantSaisi] = React.useState('')
  const [devise, setDevise] = React.useState('CDF')
  const [telephone, setTelephone] = React.useState('')
  const [numeroTransaction, setNumeroTransaction] = React.useState('')
  const [captureEcran, setCaptureEcran] = React.useState(null)
  const [pieceRecu, setPieceRecu] = React.useState(null)
  const [estRetraitTiers, setEstRetraitTiers] = React.useState(false)
  const [nomMandataire, setNomMandataire] = React.useState('')
  const [photoMandataire, setPhotoMandataire] = React.useState(null)
  const [imageProcuration, setImageProcuration] = React.useState(null)
  const [depassementAccepte, setDepassementAccepte] = React.useState(false)
  const [aConfirmer, setAConfirmer] = React.useState(false)
  const [envoi, setEnvoi] = React.useState(false)
  const [erreurForm, setErreurForm] = React.useState(null)
  const [succes, setSucces] = React.useState(null)

  const charger = React.useCallback(() => {
    setChargement(true)
    onRunExternalRQST({ method: 'GET', url: `/retributions/cooperative/${idCoop}/synthese` }, (err, done) => {
      setChargement(false)
      if (done && done.status === 200) { setSynthese(done.data); setErreur(null) } else setErreur('La situation de la caisse n’a pas pu être chargée. Vérifiez la connexion puis actualisez.')
    })
  }, [idCoop])
  React.useEffect(() => { charger() }, [charger])

  const chargerRecap = React.useCallback((id) => {
    setChargementRecap(true)
    onRunExternalRQST({ method: 'GET', url: `/retributions/membre/${id}/recapitulatif` }, (err, done) => {
      setChargementRecap(false)
      if (done && done.status === 200) setRecap(done.data)
      else setErreurForm('Le récapitulatif de ce membre n’a pas pu être chargé.')
    })
  }, [])

  const membres = React.useMemo(() => synthese?.membres || [], [synthese])
  const comptes = React.useMemo(() => {
    const c = { tous: membres.length }
    membres.forEach((m) => { c[m.statut] = (c[m.statut] || 0) + 1 })
    return c
  }, [membres])
  const liste = React.useMemo(() => {
    const q = normaliser(recherche.trim())
    return membres.filter((m) => (filtre === 'tous' || m.statut === filtre) && (!q || normaliser(`${nomComplet(m)} ${m.phone} ${m.carte} ${m.id}`).includes(q)))
  }, [membres, recherche, filtre])

  const reinitialiserFormulaire = () => {
    setModePaiement(null); setMontantSaisi(''); setTelephone(''); setNumeroTransaction('')
    setCaptureEcran(null); setPieceRecu(null); setEstRetraitTiers(false); setNomMandataire('')
    setPhotoMandataire(null); setImageProcuration(null); setDepassementAccepte(false); setAConfirmer(false); setErreurForm(null)
  }
  const ouvrirMembre = (m) => {
    reinitialiserFormulaire(); setSucces(null); setMessage(null)
    const ligne = membres.find((x) => Number(x.id) === Number(m.id)) || m
    setMembre(ligne)
    setTelephone(ligne.phone || '')
    setDevise((ligne.recapitulatif?.USD?.solde_restant || 0) > 0.005 && !((ligne.recapitulatif?.CDF?.solde_restant || 0) > 0.005) ? 'USD' : 'CDF')
    setRecap(null)
    chargerRecap(ligne.id)
  }
  const fermerMembre = () => { setMembre(null); setRecap(null); reinitialiserFormulaire(); setSucces(null) }

  // Carte membre ou reçu : base64("expiration.idMembre.idCoop").
  const traiterQr = (valeur) => {
    const str = decodeBase64({ string: String(valeur || '').trim() })
    const [expire, idM, idC] = str === false ? [] : String(str).split('.')
    if (!idM) return false
    if (idC && !belongsToThisCooperative({ id_cooperative: idC })) { setMessage({ titre: 'Autre coopérative', texte: 'Cette carte ou ce reçu appartient à une autre coopérative.' }); return true }
    if (expire && Number(expire) > 1e9 && checkIfExpired({ unix: expire })) { setMessage({ titre: 'Carte expirée', texte: `Carte expirée le ${unixToDate({ unix: expire })}. Recherchez le membre par son nom.` }); return true }
    const m = membres.find((x) => Number(x.id) === Number(idM))
    if (!m) { setMessage({ titre: 'Membre introuvable', texte: 'Ce membre ne figure pas dans la coopérative.' }); return true }
    ouvrirMembre(m)
    return true
  }
  const validerCode = () => {
    const v = code.trim()
    setMessage(null)
    if (!v || traiterQr(v)) return
    const m = membres.find((x) => String(x.carte) === v || String(x.id) === v || String(x.phone) === v)
    if (m) ouvrirMembre(m)
    else setMessage({ titre: 'Aucun membre trouvé', texte: `Aucun membre ne correspond à « ${v} ».` })
  }

  const choisirPhoto = async (setter, depuisGalerie = false) => {
    const permission = depuisGalerie ? await ImagePicker.requestMediaLibraryPermissionsAsync() : await ImagePicker.requestCameraPermissionsAsync()
    if (!permission.granted) { setErreurForm(`${appname} a besoin de l’accès ${depuisGalerie ? 'à la galerie' : 'à l’appareil photo'} pour joindre cette preuve.`); return }
    const r = depuisGalerie
      ? await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7 })
      : await ImagePicker.launchCameraAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7 })
    if (r.canceled) return
    const a = r.assets[0]
    setter({ uri: a.uri, type: a.mimeType || 'image/jpeg', name: `preuve-${Date.now()}.jpg` })
  }

  const imprimer = (ret) => {
    if (Platform.OS === 'web') return
    try {
      PosPrinter.connectDevice('IposPrinter-00:AA:11:BB:22:CC').then(() => {
        const base = { 'out-singgle-product': true, reference: ret.reference, membre: nomComplet(membre), montant: ret.montant, currency: ret.currency, mode: ret.mode === 'cash' ? 'Cash' : 'Mobile Money', date: formatDate({ date: ret.createdAt || new Date() }) }
        PosPrinter.printTestReceipt(JSON.stringify({ ...base, document: 'Facture payée' })).catch(() => {})
        PosPrinter.printTestReceipt(JSON.stringify({ ...base, document: 'Reçu de paiement' })).catch(() => {})
      }).catch(() => setErreurForm('Imprimante introuvable : le paiement est bien enregistré, réimprimez plus tard.'))
    } catch { /* impression facultative */ }
  }

  const r = recap?.recapitulatif || membre?.recapitulatif || {}
  const solde = Math.max(0, r[devise]?.solde_restant || 0)
  const montantNum = parseFloat(String(montantSaisi).replace(',', '.'))
  const depasse = montantNum > solde + 0.005
  const erreurSaisie = !modePaiement ? null
    : !(montantNum > 0) ? 'Indiquez un montant supérieur à 0.'
      : depasse && !depassementAccepte ? `Le montant dépasse le solde dû (${montant(solde, devise)}). Cochez la case pour confirmer une avance ou une régularisation.`
        : modePaiement === 'mobile_money' && !telephone.trim() ? 'Le numéro de téléphone du membre est obligatoire.'
          : modePaiement === 'mobile_money' && !numeroTransaction.trim() ? 'Le numéro de transaction Mobile Money est obligatoire.'
            : modePaiement === 'mobile_money' && !captureEcran ? 'La capture d’écran du message de paiement est obligatoire.'
              : modePaiement === 'cash' && estRetraitTiers && (!nomMandataire.trim() || !photoMandataire || !imageProcuration) ? 'Retrait par un tiers : nom, photo de la personne et procuration sont obligatoires.' : null

  const envoyer = () => {
    if (erreurSaisie) return
    setEnvoi(true); setErreurForm(null)
    const fd = new FormData()
    fd.append('id_cooperative', String(idCoop))
    fd.append('montant', String(montantNum))
    fd.append('currency', devise)
    if (modePaiement === 'mobile_money') {
      fd.append('telephone_destinataire', telephone.trim())
      fd.append('numero_transaction', numeroTransaction.trim())
      fd.append('capture_ecran', captureEcran)
    } else {
      fd.append('est_retrait_tiers', estRetraitTiers ? 'true' : 'false')
      if (estRetraitTiers) { fd.append('nom_mandataire', nomMandataire.trim()); fd.append('photo_mandataire', photoMandataire); fd.append('image_procuration', imageProcuration) }
    }
    if (pieceRecu) fd.append('piece_jointe_recu', pieceRecu)
    onRunExternalRQST({ method: 'POST', url: `/retributions/membre/${membre.id}/${modePaiement === 'cash' ? 'cash' : 'mobilemoney'}`, data: fd }, (err, done) => {
      setEnvoi(false)
      if (done && done.status === 200) {
        const ret = done.data || {}
        setSucces({ ...ret, montant: ret.montant ?? montantNum, currency: ret.currency || devise, mode: ret.mode || modePaiement, tiers: estRetraitTiers ? nomMandataire : null })
        imprimer(ret)
        reinitialiserFormulaire()
        chargerRecap(membre.id)
        charger()
      } else { setAConfirmer(false); setErreurForm(done?.data?.message || (typeof done?.data === 'string' ? done.data : 'Le paiement n’a pas pu être enregistré.')) }
    })
  }

  // ---------- Éléments ----------
  const Photo = ({ label, valeur, setter, galerie, requis }) => (
    <Champ label={label} requis={requis}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {valeur ? <Image source={{ uri: valeur.uri }} style={{ width: 54, height: 54, borderRadius: 10, backgroundColor: UI.piste }} />
          : <View style={{ width: 54, height: 54, borderRadius: 10, backgroundColor: UI.piste, alignItems: 'center', justifyContent: 'center' }}><SafeIcon IconComponent={Ionicons} name="image-outline" size={20} color={UI.soft} /></View>}
        <Pressable onPress={() => choisirPhoto(setter, galerie)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: UI.champ }}>
          <SafeIcon IconComponent={Ionicons} name={galerie ? 'images-outline' : 'camera-outline'} size={16} color={UI.vert} />
          <Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.ink }}>{valeur ? 'Remplacer' : galerie ? 'Choisir une image' : 'Prendre une photo'}</Text>
        </Pressable>
        {valeur ? <SafeIcon IconComponent={Ionicons} name="checkmark-circle" size={18} color={STATUT.bon.fg} /> : null}
      </View>
    </Champ>
  )

  const ligneMembre = (m, i, n) => {
    const e = ETAT_MEMBRE[m.statut] || ETAT_MEMBRE.sans_livraison
    const soldes = { CDF: m.recapitulatif?.CDF?.solde_restant, USD: m.recapitulatif?.USD?.solde_restant }
    return (
      <Pressable key={m.id} onPress={() => ouvrirMembre(m)} style={({ hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 10, backgroundColor: hovered ? UI.piste : 'transparent', borderBottomWidth: i === n - 1 ? 0 : 1, borderBottomColor: UI.line })}>
        <Avatar nom={nomComplet(m)} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: F.m, fontSize: 14, color: UI.ink }} numberOfLines={1}>{nomComplet(m) || `Membre #${m.id}`}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={1}>{m.phone || 'Sans téléphone'}{m.carte ? ` · carte ${m.carte}` : ''}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, marginTop: 2 }} numberOfLines={1}>
            {m.nb_livraisons} livraison(s){m.derniere_livraison ? ` · dernière le ${dateCourte(m.derniere_livraison)}` : ''}{m.dernier_paiement ? ` · payé le ${dateCourte(m.dernier_paiement)}` : ''}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          {m.statut === 'a_payer' ? <Text style={{ fontFamily: F.b, fontSize: 13.5, color: STATUT.attention.fg }}>{texteDevises(soldes)}</Text> : null}
          <Pastille label={e.label} ton={e.ton} />
        </View>
        <SafeIcon IconComponent={Ionicons} name="chevron-forward" size={17} color={UI.soft} />
      </Pressable>
    )
  }

  // ---------- Vue d'ensemble ----------
  const t = synthese?.totaux || {}
  const vueEnsemble = (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Kpi icone="wallet-outline" label="Reste à payer aux membres" valeur={texteDevises({ CDF: t.CDF?.solde_restant, USD: t.USD?.solde_restant })} detail={`${synthese?.membres_a_payer || 0} membre(s) à payer`} />
        <Kpi icone="calculator-outline" label="Total dû sur livraisons" valeur={texteDevises({ CDF: t.CDF?.total_du, USD: t.USD?.total_du })} detail="Net producteur, après déductions" />
        <Kpi icone="checkmark-done-outline" label="Déjà rétribué" valeur={texteDevises({ CDF: t.CDF?.total_deja_paye, USD: t.USD?.total_deja_paye })} detail={`Ce mois-ci : ${texteDevises(synthese?.paye_ce_mois)}`} />
        <Kpi icone="hourglass-outline" label="Paiements en attente" valeur={nombre(synthese?.paiements_en_attente || 0)} detail="Mobile Money non confirmés" />
      </View>
      {erreur ? <Alerte ton="critique" icone="cloud-offline-outline" titre="Chargement impossible" texte={erreur} /> : null}
      {succes && !membre ? <Alerte ton="bon" icone="checkmark-circle-outline" titre="Paiement enregistré" texte={`Réf. ${succes.reference || '—'} · ${montant(succes.montant, succes.currency)}.`} /> : null}
      {synthese?.livraisons_sans_net ? (
        <Alerte ton="info" icone="information-circle-outline" titre="Livraisons sans montant net"
          texte={`${synthese.livraisons_sans_net} livraison(s) de ${synthese.membres_a_regulariser} membre(s) ont été enregistrées avant le calcul automatique du net producteur : elles ne sont pas comptées dans les soldes. Elles apparaissent en « Montant non calculé ».`} />
      ) : null}
      {(() => {
        const blocId = (
          <Carte>
            <EnTete icone="person-circle-outline" titre="Payer un membre" sousTitre="Les membres avec un solde à payer apparaissent en premier" />
            <View style={{ flexDirection: 'row', gap: 6, padding: 4, borderRadius: 12, backgroundColor: UI.piste, marginBottom: 12 }}>
              {MODES_ID.map(([id, l, ic]) => {
                const actif = mode === id
                return (
                  <Pressable key={id} onPress={() => { setMode(id); setMessage(null); if (id === 'qr') setScannerKey((k) => k + 1) }} style={[{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: 9, backgroundColor: actif ? UI.blanc : 'transparent' }, actif ? ombre : null]}>
                    <SafeIcon IconComponent={Ionicons} name={ic} size={16} color={actif ? UI.vert : UI.muted} />
                    <Text style={{ fontFamily: actif ? F.b : F.m, fontSize: 12.5, color: actif ? UI.ink : UI.muted }}>{l}</Text>
                  </Pressable>
                )
              })}
            </View>
            {message ? <View style={{ marginBottom: 12 }}><Alerte ton="critique" icone="alert-circle-outline" titre={message.titre} texte={message.texte} /></View> : null}
            {mode === 'liste' ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingHorizontal: 12 }}>
                  <SafeIcon IconComponent={Ionicons} name="search-outline" size={17} color={UI.soft} />
                  <TextInput value={recherche} onChangeText={setRecherche} placeholder="Nom, téléphone, n° de carte" placeholderTextColor={UI.soft} style={{ flex: 1, paddingVertical: 11, fontFamily: F.r, fontSize: 13.5, color: UI.ink, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) }} />
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 10 }}>
                  {[['tous', 'Tous'], ['a_payer', 'À payer'], ['a_regulariser', 'Non calculé'], ['a_jour', 'À jour'], ['sans_livraison', 'Sans livraison']].filter(([id]) => id === 'tous' || comptes[id]).map(([id, l]) => {
                    const actif = filtre === id
                    return (
                      <Pressable key={id} onPress={() => setFiltre(id)} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', paddingVertical: 6, paddingHorizontal: 11, borderRadius: 999, borderWidth: 1, borderColor: actif ? UI.vert : UI.champ, backgroundColor: actif ? UI.vert : UI.blanc }}>
                        <Text style={{ fontFamily: F.m, fontSize: 12, color: actif ? UI.blanc : UI.ink }}>{l}</Text>
                        <Text style={{ fontFamily: F.b, fontSize: 11, color: actif ? UI.blanc : UI.muted }}>{comptes[id] || 0}</Text>
                      </Pressable>
                    )
                  })}
                </ScrollView>
                {chargement && !synthese ? <ActivityIndicator color={UI.vert} style={{ marginVertical: 20 }} />
                  : !liste.length ? <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, textAlign: 'center', paddingVertical: 18 }}>Aucun membre ne correspond.</Text>
                    : liste.map((m, i) => ligneMembre(m, i, liste.length))}
              </>
            ) : mode === 'qr' ? (
              <View>
                <View style={{ height: large ? 340 : 290, borderRadius: 14, overflow: 'hidden', backgroundColor: UI.ink }}>
                  <BarcodereaderComponenent navigation={navigation} key={scannerKey} rescann={true} instructionTitle="Caisse de rétribution" instructionMessage="Scannez la carte du membre ou son reçu de livraison."
                    cb={(d) => { setMessage(null); if (d?.type === 'manual') { setCode(String(d.data || '')); setMode('code'); return } if (!traiterQr(d?.data)) setMessage({ titre: 'QR code non reconnu', texte: 'Ce QR code n’est ni une carte membre ni un reçu KivuGreen.' }) }} />
                </View>
                <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 10 }}>Caméra indisponible ? Utilisez « Rechercher ».</Text>
              </View>
            ) : (
              <View>
                <TextInput value={code} onChangeText={(v) => { setCode(v); setMessage(null) }} onSubmitEditing={validerCode} placeholder="N° de carte, identifiant, téléphone ou contenu du QR" placeholderTextColor={UI.soft} autoCapitalize="none" style={styleSaisie} />
                <Pressable onPress={validerCode} disabled={!code.trim()} style={{ marginTop: 12, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: code.trim() ? UI.vert : UI.piste }}>
                  <Text style={{ fontFamily: F.b, fontSize: 13.5, color: code.trim() ? UI.blanc : UI.soft }}>Vérifier et continuer</Text>
                </Pressable>
              </View>
            )}
          </Carte>
        )
        const paiements = synthese?.derniers_paiements || []
        const blocDerniers = (
          <Carte>
            <EnTete icone="receipt-outline" titre="Derniers paiements" sousTitre={paiements.length ? `${paiements.length} plus récent(s)` : 'Historique de la caisse'} />
            {!paiements.length ? (
              <View style={{ alignItems: 'center', paddingVertical: 18, gap: 6 }}>
                <SafeIcon IconComponent={Ionicons} name="cash-outline" size={26} color={UI.soft} />
                <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink }}>Aucun paiement enregistré</Text>
                <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, textAlign: 'center' }}>Les rétributions versées aux membres apparaîtront ici.</Text>
              </View>
            ) : paiements.map((p, i) => {
              const e = ETAT_PAIEMENT[p.statut] || ETAT_PAIEMENT.en_attente
              return (
                <View key={p.id} style={{ paddingVertical: 10, borderBottomWidth: i === paiements.length - 1 ? 0 : 1, borderBottomColor: UI.line }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ flex: 1, fontFamily: F.m, fontSize: 13, color: UI.ink }} numberOfLines={1}>{p.membre}</Text>
                    <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }}>{montant(p.montant, p.currency)}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                    <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>{dateCourte(p.createdAt)} · {p.mode === 'cash' ? 'Cash' : 'Mobile Money'}{p.est_retrait_tiers ? ' · procuration' : ''}</Text>
                    <Pastille label={e.label} ton={e.ton} />
                  </View>
                </View>
              )
            })}
          </Carte>
        )
        return large ? (
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
            <View style={{ flex: 1.5 }}>{blocId}</View>
            <View style={{ flex: 1 }}>{blocDerniers}</View>
          </View>
        ) : <>{blocId}{blocDerniers}</>
      })()}
    </>
  )

  // ---------- Paiement d'un membre ----------
  const vueMembre = membre ? (() => {
    const hist = recap?.historique || []
    const e = ETAT_MEMBRE[membre.statut] || ETAT_MEMBRE.sans_livraison
    const situation = (
      <Carte>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar nom={nomComplet(membre)} taille={46} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: F.b, fontSize: 16, color: UI.ink }} numberOfLines={1}>{nomComplet(membre)}</Text>
            <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={1}>{membre.phone || 'Sans téléphone'}{membre.carte ? ` · carte ${membre.carte}` : ''} · {membre.nb_livraisons ?? 0} livraison(s)</Text>
          </View>
          <Pressable onPress={fermerMembre} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: UI.champ }}><Text style={{ fontFamily: F.b, fontSize: 12, color: UI.ink }}>Changer</Text></Pressable>
        </View>
        <View style={{ flexDirection: large ? 'row' : 'column', gap: 10, marginTop: 14 }}>
          {DEVISES.filter((d) => d === 'CDF' || (r[d]?.total_du || r[d]?.total_deja_paye)).map((d) => {
            const x = r[d] || {}
            const part = x.total_du > 0 ? Math.min(1, (x.total_deja_paye || 0) / x.total_du) : 0
            return (
              <View key={d} style={{ flex: 1, padding: 12, borderRadius: 12, backgroundColor: UI.piste }}>
                <Text style={{ fontFamily: F.b, fontSize: 12, color: UI.muted }}>{d === 'CDF' ? 'Franc congolais (CDF)' : 'Dollar (USD)'}</Text>
                <Text style={{ fontFamily: F.b, fontSize: 20, color: (x.solde_restant || 0) > 0.005 ? STATUT.attention.fg : UI.ink, marginTop: 4 }}>{montant(Math.max(0, x.solde_restant || 0), d)}</Text>
                <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>reste à payer</Text>
                <View style={{ height: 6, borderRadius: 999, backgroundColor: UI.blanc, overflow: 'hidden', marginTop: 8 }}>
                  <View style={{ width: `${part * 100}%`, height: '100%', backgroundColor: UI.vert }} />
                </View>
                <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 4 }}>Payé {montant(x.total_deja_paye || 0, d)} sur {montant(x.total_du || 0, d)} dus</Text>
              </View>
            )
          })}
        </View>
        {membre.livraisons_sans_net ? <View style={{ marginTop: 12 }}><Alerte ton="info" texte={`${membre.livraisons_sans_net} livraison(s) sans montant net enregistré ne sont pas comptées dans ce solde.`} /></View> : null}
        {membre.statut !== 'a_payer' && !succes ? <View style={{ marginTop: 12 }}><Pastille label={e.label} ton={e.ton} icone={e.icone} /></View> : null}
      </Carte>
    )

    const formulaire = succes ? (
      <Carte>
        <View style={{ alignItems: 'center', gap: 6, paddingVertical: 8 }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: STATUT.bon.bg, alignItems: 'center', justifyContent: 'center' }}><SafeIcon IconComponent={Ionicons} name="checkmark" size={28} color={STATUT.bon.fg} /></View>
          <Text style={{ fontFamily: F.b, fontSize: 16, color: UI.ink }}>Paiement enregistré</Text>
          <Text style={{ fontFamily: F.b, fontSize: 22, color: UI.vert }}>{montant(succes.montant, succes.currency)}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, textAlign: 'center' }}>Réf. {succes.reference || '—'} · {succes.mode === 'cash' ? 'Cash' : 'Mobile Money'}{succes.tiers ? ` · remis à ${succes.tiers}` : ''}</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            {Platform.OS !== 'web' ? <Pressable onPress={() => imprimer(succes)} style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: UI.champ }}><Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.ink }}>Réimprimer</Text></Pressable> : null}
            <Pressable onPress={() => setSucces(null)} style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: UI.champ }}><Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.ink }}>Autre paiement</Text></Pressable>
            <Pressable onPress={fermerMembre} style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, backgroundColor: UI.vert }}><Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.blanc }}>Autre membre</Text></Pressable>
          </View>
        </View>
      </Carte>
    ) : (
      <Carte>
        <EnTete icone="cash-outline" titre="Nouveau paiement" sousTitre="Choisissez le mode, puis joignez les preuves" />
        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
          {[['cash', 'Cash', 'cash-outline', 'Remise en main propre'], ['mobile_money', 'Mobile Money', 'phone-portrait-outline', 'Transfert vers le téléphone']].map(([id, l, ic, aide]) => {
            const actif = modePaiement === id
            return (
              <Pressable key={id} onPress={() => { setModePaiement(id); setAConfirmer(false); if (!montantSaisi && solde > 0) setMontantSaisi(String(Math.round(solde * 100) / 100)) }} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: actif ? UI.vert : UI.line, backgroundColor: actif ? UI.vertPale : UI.blanc }}>
                <SafeIcon IconComponent={Ionicons} name={ic} size={20} color={actif ? UI.vert : UI.muted} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.ink }}>{l}</Text>
                  <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }} numberOfLines={1}>{aide}</Text>
                </View>
              </Pressable>
            )
          })}
        </View>
        {modePaiement ? (
          <>
            <Champ label="Montant à verser" requis aide={solde > 0 ? `Solde dû : ${montant(solde, devise)}` : `Aucun solde dû en ${devise} : tout paiement est une avance ou une régularisation.`}>
              <View style={{ flexDirection: 'row' }}>
                <TextInput value={montantSaisi} onChangeText={(v) => { setMontantSaisi(v.replace(/[^0-9.,]/g, '')); setAConfirmer(false) }} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={UI.soft}
                  style={[styleSaisie, { flex: 1, minWidth: 0, borderTopRightRadius: 0, borderBottomRightRadius: 0, fontFamily: F.b, fontSize: 16 }]} />
                {DEVISES.map((d, i) => (
                  <Pressable key={d} onPress={() => { setDevise(d); setAConfirmer(false); setDepassementAccepte(false) }} style={{ paddingHorizontal: 14, justifyContent: 'center', borderWidth: 1, borderLeftWidth: 0, borderColor: UI.champ, backgroundColor: devise === d ? UI.vert : UI.piste, ...(i === 1 ? { borderTopRightRadius: 12, borderBottomRightRadius: 12 } : {}) }}>
                    <Text style={{ fontFamily: F.b, fontSize: 12.5, color: devise === d ? UI.blanc : UI.muted }}>{d}</Text>
                  </Pressable>
                ))}
              </View>
              {solde > 0 ? (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  {[[1, 'Tout le solde'], [0.5, 'Moitié']].map(([f, l]) => (
                    <Pressable key={l} onPress={() => { setMontantSaisi(String(Math.round(solde * f * 100) / 100)); setAConfirmer(false) }} style={{ paddingVertical: 6, paddingHorizontal: 11, borderRadius: 999, borderWidth: 1, borderColor: UI.champ }}>
                      <Text style={{ fontFamily: F.m, fontSize: 12, color: UI.ink }}>{l}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </Champ>
            {depasse && montantNum > 0 ? (
              <Pressable onPress={() => setDepassementAccepte(!depassementAccepte)} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', padding: 10, borderRadius: 10, backgroundColor: STATUT.attention.bg, marginBottom: 12 }}>
                <SafeIcon IconComponent={Ionicons} name={depassementAccepte ? 'checkbox' : 'square-outline'} size={18} color={STATUT.attention.fg} />
                <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12, color: STATUT.attention.fg }}>Je confirme verser {montant(montantNum - solde, devise)} de plus que le solde dû (avance ou régularisation).</Text>
              </Pressable>
            ) : null}

            {modePaiement === 'mobile_money' ? (
              <>
                <Champ label="Téléphone du membre" requis><TextInput value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" placeholder="08…" placeholderTextColor={UI.soft} style={styleSaisie} /></Champ>
                <Champ label="Numéro de transaction" requis aide="Référence figurant dans le SMS de confirmation de l’opérateur."><TextInput value={numeroTransaction} onChangeText={setNumeroTransaction} autoCapitalize="characters" placeholder="Ex. MP241215.1234.A56789" placeholderTextColor={UI.soft} style={styleSaisie} /></Champ>
                <Photo label="Capture d’écran du message de paiement" valeur={captureEcran} setter={setCaptureEcran} galerie requis />
              </>
            ) : (
              <>
                <Pressable onPress={() => setEstRetraitTiers(!estRetraitTiers)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <SafeIcon IconComponent={Ionicons} name={estRetraitTiers ? 'checkbox' : 'square-outline'} size={20} color={UI.vert} />
                  <Text style={{ flex: 1, fontFamily: F.m, fontSize: 13, color: UI.ink }}>Une autre personne récupère l’argent (procuration)</Text>
                </Pressable>
                {estRetraitTiers ? (
                  <>
                    <Champ label="Nom complet de la personne" requis><TextInput value={nomMandataire} onChangeText={setNomMandataire} placeholder="Nom, postnom, prénom" placeholderTextColor={UI.soft} style={styleSaisie} /></Champ>
                    <Photo label="Photo de la personne" valeur={photoMandataire} setter={setPhotoMandataire} requis />
                    <Photo label="Image de la procuration" valeur={imageProcuration} setter={setImageProcuration} galerie requis />
                  </>
                ) : null}
              </>
            )}
            <Photo label={modePaiement === 'cash' ? 'Reçu signé par le membre (facultatif)' : 'Reçu de paiement (facultatif)'} valeur={pieceRecu} setter={setPieceRecu} />

            {erreurForm ? <View style={{ marginBottom: 10 }}><Alerte ton="critique" icone="alert-circle-outline" texte={erreurForm} /></View> : null}
            {erreurSaisie && montantSaisi ? <Text style={{ fontFamily: F.r, fontSize: 12, color: STATUT.critique.fg, marginBottom: 10 }}>{erreurSaisie}</Text> : null}

            {aConfirmer && !erreurSaisie ? (
              <View style={{ padding: 12, borderRadius: 12, backgroundColor: UI.vertPale, gap: 4, marginBottom: 12 }}>
                <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }}>Vérifiez avant d’enregistrer</Text>
                <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.ink }}>{modePaiement === 'cash' ? 'Cash' : 'Mobile Money'} · {montant(montantNum, devise)} à {nomComplet(membre)}{estRetraitTiers && modePaiement === 'cash' ? `, remis à ${nomMandataire}` : ''}{modePaiement === 'mobile_money' ? ` · ${telephone} · trans. ${numeroTransaction}` : ''}</Text>
                <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>Solde après paiement : {montant(Math.max(0, solde - montantNum), devise)}</Text>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={reinitialiserFormulaire} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: UI.champ }}><Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }}>Annuler</Text></Pressable>
              <Pressable onPress={() => (aConfirmer ? envoyer() : setAConfirmer(true))} disabled={!!erreurSaisie || envoi} style={{ flex: 2, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: erreurSaisie || envoi ? UI.piste : UI.vert }}>
                {envoi ? <ActivityIndicator color={UI.blanc} /> : <SafeIcon IconComponent={Ionicons} name={aConfirmer ? 'checkmark-done-outline' : 'arrow-forward'} size={17} color={erreurSaisie ? UI.soft : UI.blanc} />}
                <Text style={{ fontFamily: F.b, fontSize: 13.5, color: erreurSaisie || envoi ? UI.soft : UI.blanc }}>{envoi ? 'Enregistrement…' : aConfirmer ? (Platform.OS === 'web' ? 'Confirmer le paiement' : 'Confirmer et imprimer') : 'Vérifier le paiement'}</Text>
              </Pressable>
            </View>
          </>
        ) : null}
      </Carte>
    )

    const historique = (
      <Carte>
        <EnTete icone="time-outline" titre="Historique des rétributions" sousTitre={hist.length ? `${hist.length} paiement(s)` : 'Aucun paiement pour ce membre'} />
        {chargementRecap && !recap ? <ActivityIndicator color={UI.vert} /> : !hist.length ? (
          <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>Les paiements versés à ce membre apparaîtront ici.</Text>
        ) : hist.map((h, i) => {
          const s = ETAT_PAIEMENT[h.statut] || ETAT_PAIEMENT.en_attente
          return (
            <View key={h.id} style={{ paddingVertical: 10, borderBottomWidth: i === hist.length - 1 ? 0 : 1, borderBottomColor: UI.line }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }}>{montant(h.montant, h.currency)}</Text>
                <Pastille label={s.label} ton={s.ton} />
              </View>
              <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 3 }}>
                {dateCourte(h.createdAt)} · {h.mode === 'cash' ? 'Cash' : 'Mobile Money'} · réf. {h.reference}{h.numero_transaction ? ` · trans. ${h.numero_transaction}` : ''}{h.est_retrait_tiers ? ` · retiré par ${h.nom_mandataire}` : ''}
              </Text>
            </View>
          )
        })}
      </Carte>
    )
    return large ? (
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
        <View style={{ flex: 1.4, gap: 14 }}>{situation}{formulaire}</View>
        <View style={{ flex: 1 }}>{historique}</View>
      </View>
    ) : <>{situation}{formulaire}{historique}</>
  })() : null

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Caisse de rétribution" subtitle="Paiement des membres pour leurs livraisons" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={chargement} onRefresh={() => { charger(); if (membre) chargerRecap(membre.id) }} colors={[UI.vert]} />}>
        <View style={{ width: '100%', maxWidth: 1120, alignSelf: 'center', gap: 14 }}>
          <View>
            <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink }}>{membre ? `Payer ${nomComplet(membre)}` : 'Caisse de rétribution'}</Text>
            <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 2 }}>{global.coopec?.cooperative || 'Coopérative'} · net producteur des livraisons, après commissions et retenues</Text>
          </View>
          {membre ? vueMembre : vueEnsemble}
        </View>
      </ScrollView>
    </View>
  )
}
