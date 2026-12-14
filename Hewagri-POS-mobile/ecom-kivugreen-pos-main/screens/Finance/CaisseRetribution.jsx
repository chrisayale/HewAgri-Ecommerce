import * as React from 'react'
import { View, Text, ScrollView, TouchableOpacity, TextInput, Image, Platform } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import PosPrinter from 'react-native-pos-printer'
import { Title } from '../../components/Title/Title'
import { Loader } from '../../components/Loader/comp.loader'
import { Colors } from '../../assets/colors/Colors'
import { MaterialIcons } from '@expo/vector-icons'
import { BarcodereaderComponenent } from '../../components/Scanner/ScannerComponent'
import { decodeBase64, belongsToThisCooperative, normalizeString, formatDate } from '../../assets/helper/helper.all'
import { onRunExternalRQST } from '../../services/communications'
import Snackbar from 'react-native-snackbar'
import DialogBox from 'react-native-dialogbox'
import { appname } from '../../assets/configs/configs'

// Caisse de rétribution membre (Coopérative -> Producteur/Agriculteur) - voir
// controller.retributions.ts côté backend. Identification par scan de la
// carte membre (même format QR que l'adhésion, voir FinanceCooperative.jsx)
// avec repli par recherche ; affichage du solde dû (CDF principal / USD
// secondaire) et paiement Cash ou Mobile Money avec preuves obligatoires.

const cardStyle = { backgroundColor: Colors.whiteColor, borderRadius: 14, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: '#E8EDF2' }
const labelStyle = { fontFamily: 'mons-b', color: Colors.primaryColor, fontSize: 15, marginBottom: 10 }
const rowStyle = { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' }
const inputStyle = { borderWidth: 1, borderColor: '#E0E4E8', borderRadius: 8, padding: 12, marginBottom: 10 }
const STATUT_COLORS = { en_attente: Colors.warningColor || '#F57F17', reussi: Colors.successColor || '#2E7D32', echoue: Colors.dangerColor }

const PHOTO_PLACEHOLDER = { width: 64, height: 64, borderRadius: 8, backgroundColor: '#F0F0F0', marginBottom: 8 }

export const CaisseRetributionScreen = ({ navigation }) => {
  const dialog = React.useRef(null)

  // Identification membre
  const [membre, setMembre] = React.useState(null)
  const [modeRecherche, setModeRecherche] = React.useState('recherche')
  const [requete, setRequete] = React.useState('')
  const [membres, setMembres] = React.useState([])
  const [showScanner, setShowScanner] = React.useState(false)
  const [scannerKey, setScannerKey] = React.useState(0)

  // Récapitulatif
  const [recap, setRecap] = React.useState(null)
  const [isLoading, setIsLoading] = React.useState(false)

  // Formulaire de paiement
  const [modePaiement, setModePaiement] = React.useState(null) // 'cash' | 'mobile_money'
  const [montant, setMontant] = React.useState('')
  const [currency, setCurrency] = React.useState('CDF')
  const [telephone, setTelephone] = React.useState('')
  const [numeroTransaction, setNumeroTransaction] = React.useState('')
  const [captureEcran, setCaptureEcran] = React.useState(null)
  const [pieceRecu, setPieceRecu] = React.useState(null)
  const [estRetraitTiers, setEstRetraitTiers] = React.useState(false)
  const [nomMandataire, setNomMandataire] = React.useState('')
  const [photoMandataire, setPhotoMandataire] = React.useState(null)
  const [imageProcuration, setImageProcuration] = React.useState(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const loadMembres = React.useCallback(() => {
    onRunExternalRQST({ method: 'GET', url: `/members/list/bycooperative/${global.idcooperative}` }, (err, done) => {
      if (done && done.status === 200 && done.data?.rows?.length > 0) {
        setMembres(done.data.rows.map((m) => {
          const user = m.__tbl_ecom_user || m
          const info = m.__tbl_ecom_hasmembers || m
          return { id: user.id, nom: user.nom || '', postnom: user.postnom || '', prenom: user.prenom || '', phone: user.phone || '', carte: info.carte || '' }
        }))
      }
    })
  }, [])
  React.useEffect(() => { loadMembres() }, [loadMembres])

  const resultatsRecherche = React.useMemo(() => {
    if (!requete.trim()) return []
    const q = normalizeString(requete.trim().toLowerCase())
    return membres.filter((m) => ['nom', 'postnom', 'prenom', 'phone', 'carte'].some((f) => normalizeString(String(m[f] || '').toLowerCase()).includes(q)))
  }, [requete, membres])

  const fetchRecap = React.useCallback((idMembre) => {
    setIsLoading(true)
    onRunExternalRQST({ method: 'GET', url: `/retributions/membre/${idMembre}/recapitulatif` }, (err, done) => {
      setIsLoading(false)
      if (done && done.status === 200) setRecap(done.data)
      else Snackbar.show({ text: "Impossible de charger le récapitulatif de ce membre", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
    })
  }, [])

  const selectionnerMembre = (m) => {
    setMembre(m)
    fetchRecap(m.id)
  }

  const handleQrScan = (d) => {
    setShowScanner(false)
    const str = decodeBase64({ string: d.data })
    if (str === false) {
      Snackbar.show({ text: 'QR code invalide (carte ou reçu)', duration: Snackbar.LENGTH_SHORT, backgroundColor: Colors.dangerColor })
      return
    }
    const [, id_customer, id_coopec] = String(str).split('.')
    if (!id_customer) {
      Snackbar.show({ text: 'QR code invalide (carte ou reçu)', duration: Snackbar.LENGTH_SHORT, backgroundColor: Colors.dangerColor })
      return
    }
    if (id_coopec && !belongsToThisCooperative({ id_cooperative: id_coopec })) {
      Snackbar.show({ text: 'Cette carte/reçu appartient à une autre coopérative', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
      return
    }
    onRunExternalRQST({ method: 'GET', url: `/users/user/${id_customer}` }, (err, done) => {
      if (done && done.status === 200) selectionnerMembre(done.data)
      else Snackbar.show({ text: 'Membre introuvable', duration: Snackbar.LENGTH_SHORT, backgroundColor: Colors.dangerColor })
    })
  }

  const reinitialiserFormulaire = () => {
    setModePaiement(null); setMontant(''); setCurrency('CDF'); setTelephone(''); setNumeroTransaction('')
    setCaptureEcran(null); setPieceRecu(null); setEstRetraitTiers(false); setNomMandataire('')
    setPhotoMandataire(null); setImageProcuration(null)
  }

  const retourIdentification = () => {
    setMembre(null); setRecap(null); setRequete(''); reinitialiserFormulaire()
  }

  const choisirPhoto = async (setter, depuisGalerie = false) => {
    const permission = depuisGalerie
      ? await ImagePicker.requestMediaLibraryPermissionsAsync()
      : await ImagePicker.requestCameraPermissionsAsync()
    if (!permission.granted) {
      Snackbar.show({ text: `${appname} a besoin de cet accès pour continuer`, duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
      return
    }
    const resultat = depuisGalerie
      ? await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7 })
      : await ImagePicker.launchCameraAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7 })
    if (resultat.canceled) return
    const asset = resultat.assets[0]
    setter({ uri: asset.uri, type: asset.mimeType || 'image/jpeg', name: `preuve-${Date.now()}.jpg` })
  }

  const imprimerDocuments = (retribution) => {
    try {
      PosPrinter.connectDevice(`IposPrinter-00:AA:11:BB:22:CC`)
        .then(() => {
          const base = {
            'out-singgle-product': true,
            reference: retribution.reference,
            membre: `${membre.nom} ${membre.postnom || ''}`.trim(),
            montant: retribution.montant,
            currency: retribution.currency,
            mode: retribution.mode === 'cash' ? 'Cash' : 'Mobile Money',
            date: formatDate({ date: retribution.createdAt || new Date() }),
          }
          PosPrinter.printTestReceipt(JSON.stringify({ ...base, document: 'Facture payée' })).catch(() => {})
          PosPrinter.printTestReceipt(JSON.stringify({ ...base, document: 'Reçu de paiement' })).catch(() => {})
        })
        .catch(() => Snackbar.show({ text: "Imprimante introuvable - le paiement est bien enregistré", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.warningColor || '#F57F17' }))
    } catch (e) { }
  }

  const soumettre = () => {
    if (!montant || !(parseFloat(montant) > 0)) {
      Snackbar.show({ text: 'Montant invalide', duration: Snackbar.LENGTH_SHORT, backgroundColor: Colors.dangerColor })
      return
    }
    if (modePaiement === 'mobile_money' && (!telephone.trim() || !numeroTransaction.trim() || !captureEcran)) {
      Snackbar.show({ text: 'Téléphone, numéro de transaction et capture d\'écran sont obligatoires', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
      return
    }
    if (modePaiement === 'cash' && estRetraitTiers && (!nomMandataire.trim() || !photoMandataire || !imageProcuration)) {
      Snackbar.show({ text: 'Nom, photo du mandataire et procuration sont obligatoires pour un retrait par un tiers', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
      return
    }

    dialog.current.confirm({
      title: 'Confirmer la rétribution',
      content: `Enregistrer un paiement ${modePaiement === 'cash' ? 'Cash' : 'Mobile Money'} de ${montant} ${currency} pour ${membre.nom} ${membre.postnom || ''} ?`,
      ok: {
        text: 'Confirmer',
        style: { color: Colors.primaryColor, fontFamily: 'mons-b' },
        callback: () => {
          setIsSubmitting(true)
          const formData = new FormData()
          formData.append('id_cooperative', String(global.idcooperative))
          formData.append('montant', montant)
          formData.append('currency', currency)

          if (modePaiement === 'mobile_money') {
            formData.append('telephone_destinataire', telephone)
            formData.append('numero_transaction', numeroTransaction)
            formData.append('capture_ecran', captureEcran)
            if (pieceRecu) formData.append('piece_jointe_recu', pieceRecu)
          } else {
            formData.append('est_retrait_tiers', estRetraitTiers ? 'true' : 'false')
            if (estRetraitTiers) {
              formData.append('nom_mandataire', nomMandataire)
              formData.append('photo_mandataire', photoMandataire)
              formData.append('image_procuration', imageProcuration)
            }
            if (pieceRecu) formData.append('piece_jointe_recu', pieceRecu)
          }

          const suffixe = modePaiement === 'cash' ? 'cash' : 'mobilemoney'
          onRunExternalRQST({ method: 'POST', url: `/retributions/membre/${membre.id}/${suffixe}`, data: formData }, (err, done) => {
            setIsSubmitting(false)
            if (done && done.status === 200) {
              Snackbar.show({ text: `Rétribution enregistrée - Réf #${done.data?.reference || ''}`, duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.primaryColor })
              imprimerDocuments(done.data)
              reinitialiserFormulaire()
              fetchRecap(membre.id)
            } else {
              Snackbar.show({ text: done?.data?.message || "Erreur lors de l'enregistrement de la rétribution", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
            }
          })
        },
      },
      cancel: { text: 'Annuler', style: { color: Colors.darkColor, fontFamily: 'mons-e' } },
    })
  }

  const renderPhotoPicker = (label, value, setter, depuisGalerie = false) => (
    <View style={{ marginBottom: 10 }}>
      <Text style={{ fontFamily: 'mons-e', fontSize: 12, color: Colors.greyColor, marginBottom: 4 }}>{label}</Text>
      {value && <Image source={{ uri: value.uri }} style={PHOTO_PLACEHOLDER} />}
      <TouchableOpacity onPress={() => choisirPhoto(setter, depuisGalerie)} style={{ borderWidth: 1, borderColor: Colors.primaryColor, borderRadius: 8, padding: 10, alignItems: 'center' }}>
        <Text style={{ color: Colors.primaryColor, fontFamily: 'mons-b' }}>{value ? 'Reprendre' : (depuisGalerie ? 'Choisir dans la galerie' : 'Prendre une photo')}</Text>
      </TouchableOpacity>
    </View>
  )

  const renderIdentification = () => (
    <>
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
        <TouchableOpacity onPress={() => setModeRecherche('recherche')} style={{ flex: 1, padding: 10, borderRadius: 8, alignItems: 'center', backgroundColor: modeRecherche === 'recherche' ? Colors.primaryColor : '#F0F0F0' }}>
          <Text style={{ color: modeRecherche === 'recherche' ? Colors.whiteColor : Colors.textColor, fontFamily: 'mons-b' }}>Recherche</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => { setModeRecherche('qr'); setShowScanner(true); setScannerKey((k) => k + 1) }} style={{ flex: 1, padding: 10, borderRadius: 8, alignItems: 'center', backgroundColor: modeRecherche === 'qr' ? Colors.primaryColor : '#F0F0F0' }}>
          <Text style={{ color: modeRecherche === 'qr' ? Colors.whiteColor : Colors.textColor, fontFamily: 'mons-b' }}>Scanner carte / reçu</Text>
        </TouchableOpacity>
      </View>

      {modeRecherche === 'recherche' ? (
        <>
          <TextInput placeholder="Nom, téléphone ou carte" value={requete} onChangeText={setRequete} style={inputStyle} />
          {resultatsRecherche.map((m) => (
            <TouchableOpacity key={m.id} onPress={() => selectionnerMembre(m)} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' }}>
              <Text style={{ fontFamily: 'mons-b' }}>{m.nom} {m.postnom} {m.prenom}</Text>
              <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, fontSize: 12 }}>{m.phone} {m.carte ? `• Carte #${m.carte}` : ''}</Text>
            </TouchableOpacity>
          ))}
        </>
      ) : (
        showScanner && (
          <View style={{ height: 320 }}>
            <BarcodereaderComponenent
              navigation={navigation}
              key={scannerKey}
              rescann={false}
              instructionTitle="Caisse de rétribution"
              instructionMessage="Scannez le QR code du reçu ou de la carte du membre"
              cb={handleQrScan}
            />
          </View>
        )
      )}
    </>
  )

  const renderRecap = () => {
    const r = recap?.recapitulatif || {}
    return (
      <>
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
            <Text style={labelStyle}>{membre.nom} {membre.postnom || ''} {membre.prenom || ''}</Text>
            <TouchableOpacity onPress={retourIdentification}><MaterialIcons name="close" size={20} color={Colors.greyColor} /></TouchableOpacity>
          </View>
          <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, fontSize: 12, marginBottom: 10 }}>{membre.phone}</Text>
          {['CDF', 'USD'].map((devise) => {
            const d = r[devise] || {}
            if (!d.total_du && !d.total_deja_paye) return null
            return (
              <View key={devise} style={{ marginBottom: 8 }}>
                <Text style={{ fontFamily: 'mons-b', fontSize: 13 }}>{devise === 'CDF' ? 'CDF (principal)' : 'USD (secondaire)'}</Text>
                <View style={rowStyle}><Text>Total dû</Text><Text style={{ fontFamily: 'mons-b' }}>{d.total_du} {devise}</Text></View>
                <View style={rowStyle}><Text>Déjà rétribué</Text><Text style={{ fontFamily: 'mons-b', color: Colors.successColor }}>{d.total_deja_paye} {devise}</Text></View>
                <View style={[rowStyle, { borderBottomWidth: 0 }]}>
                  <Text style={{ fontFamily: 'mons-b' }}>Solde restant dû</Text>
                  <Text style={{ fontFamily: 'mons-b', color: d.solde_restant > 0 ? Colors.dangerColor : Colors.successColor }}>{d.solde_restant} {devise}</Text>
                </View>
              </View>
            )
          })}
        </View>

        {!modePaiement ? (
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
            <TouchableOpacity onPress={() => setModePaiement('cash')} style={{ flex: 1, backgroundColor: Colors.primaryColor, borderRadius: 10, padding: 14, alignItems: 'center' }}>
              <Text style={{ color: Colors.whiteColor, fontFamily: 'mons-b' }}>Payer en Cash</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setModePaiement('mobile_money')} style={{ flex: 1, backgroundColor: Colors.primaryColor, borderRadius: 10, padding: 14, alignItems: 'center' }}>
              <Text style={{ color: Colors.whiteColor, fontFamily: 'mons-b' }}>Payer en Mobile Money</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={cardStyle}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
              <Text style={labelStyle}>{modePaiement === 'cash' ? 'Paiement Cash' : 'Paiement Mobile Money'}</Text>
              <TouchableOpacity onPress={reinitialiserFormulaire}><MaterialIcons name="close" size={20} color={Colors.greyColor} /></TouchableOpacity>
            </View>

            <TextInput placeholder="Montant à payer" keyboardType="numeric" value={montant} onChangeText={setMontant} style={inputStyle} />
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
              {['CDF', 'USD'].map((d) => (
                <TouchableOpacity key={d} onPress={() => setCurrency(d)} style={{ flex: 1, padding: 10, borderRadius: 8, alignItems: 'center', backgroundColor: currency === d ? Colors.primaryColor : '#F0F0F0' }}>
                  <Text style={{ color: currency === d ? Colors.whiteColor : Colors.textColor, fontFamily: 'mons-b' }}>{d}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {modePaiement === 'mobile_money' ? (
              <>
                <TextInput placeholder="Numéro de téléphone du membre" keyboardType="phone-pad" value={telephone} onChangeText={setTelephone} style={inputStyle} />
                <TextInput placeholder="Numéro de transaction" value={numeroTransaction} onChangeText={setNumeroTransaction} style={inputStyle} />
                {renderPhotoPicker("Capture d'écran du message de paiement (obligatoire)", captureEcran, setCaptureEcran, true)}
                {renderPhotoPicker('Photo du reçu de paiement (facultatif)', pieceRecu, setPieceRecu)}
              </>
            ) : (
              <>
                <TouchableOpacity onPress={() => setEstRetraitTiers(!estRetraitTiers)} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
                  <MaterialIcons name={estRetraitTiers ? 'check-box' : 'check-box-outline-blank'} size={22} color={Colors.primaryColor} />
                  <Text style={{ fontFamily: 'mons-e', marginLeft: 8, flex: 1 }}>Une autre personne récupère l'argent (procuration)</Text>
                </TouchableOpacity>
                {estRetraitTiers && (
                  <>
                    <TextInput placeholder="Nom complet de la personne" value={nomMandataire} onChangeText={setNomMandataire} style={inputStyle} />
                    {renderPhotoPicker('Photo de la personne (obligatoire)', photoMandataire, setPhotoMandataire)}
                    {renderPhotoPicker('Image de la procuration (obligatoire)', imageProcuration, setImageProcuration, true)}
                  </>
                )}
                {renderPhotoPicker('Photo du reçu signé par l\'agriculteur (facultatif)', pieceRecu, setPieceRecu)}
              </>
            )}

            <TouchableOpacity onPress={soumettre} disabled={isSubmitting} style={{ backgroundColor: Colors.primaryColor, borderRadius: 8, padding: 12, alignItems: 'center', marginTop: 4 }}>
              <Text style={{ color: Colors.whiteColor, fontFamily: 'mons-b' }}>{isSubmitting ? 'Enregistrement...' : 'Confirmer et imprimer'}</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={cardStyle}>
          <Text style={labelStyle}>Historique des rétributions</Text>
          {(recap?.historique || []).length === 0 && <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor }}>Aucune rétribution enregistrée.</Text>}
          {(recap?.historique || []).map((h) => (
            <View key={h.id} style={[rowStyle, { flexDirection: 'column', alignItems: 'flex-start', gap: 4 }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%' }}>
                <Text style={{ fontFamily: 'mons-b' }}>{h.montant} {h.currency} - {h.mode === 'cash' ? 'Cash' : 'Mobile Money'}</Text>
                <Text style={{ fontFamily: 'mons-b', color: STATUT_COLORS[h.statut] }}>{h.statut}</Text>
              </View>
              <Text style={{ fontFamily: 'mons-e', fontSize: 11, color: Colors.greyColor }}>Réf: {h.reference} {h.numero_transaction ? `• Trans: ${h.numero_transaction}` : ''}{h.est_retrait_tiers ? ` • Retiré par ${h.nom_mandataire}` : ''}</Text>
            </View>
          ))}
        </View>
      </>
    )
  }

  return (
    <>
      <Title navigation={navigation} title="Caisse de rétribution" subtitle="Paiement des membres (récoltes/approvisionnements)" />
      <ScrollView style={{ backgroundColor: Colors.whiteColor, flex: 1, padding: 14 }}>
        {isLoading && !recap ? <Loader /> : (membre ? renderRecap() : renderIdentification())}
      </ScrollView>
      <DialogBox ref={dialog} />
    </>
  )
}
