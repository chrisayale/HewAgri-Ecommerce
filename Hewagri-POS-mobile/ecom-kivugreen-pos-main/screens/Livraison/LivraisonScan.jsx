import * as React from 'react'
import { View, Text, ScrollView, TouchableOpacity, TextInput } from 'react-native'
import PosPrinter from 'react-native-pos-printer'
import { Title } from '../../components/Title/Title'
import { Loader } from '../../components/Loader/comp.loader'
import { Colors } from '../../assets/colors/Colors'
import { BarcodereaderComponenent } from '../../components/Scanner/ScannerComponent'
import { onRunExternalRQST } from '../../services/communications'
import Snackbar from 'react-native-snackbar'

// Livraison finale au client (entrepot/proximite/domicile) - voir
// controller.livraisons.ts. Le livreur scanne/saisit le code de remise
// (code_remise, pas un QR encodé spécifique - une simple référence) pour
// confirmer la remise, puis imprime le bon de livraison.

const cardStyle = { backgroundColor: Colors.whiteColor, borderRadius: 14, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: '#E8EDF2' }
const labelStyle = { fontFamily: 'mons-b', color: Colors.primaryColor, fontSize: 15, marginBottom: 10 }
const rowStyle = { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' }
const inputStyle = { borderWidth: 1, borderColor: '#E0E4E8', borderRadius: 8, padding: 12, marginBottom: 10 }
const MODE_LABELS = { entrepot: 'Retrait entrepôt', proximite: 'Proximité', domicile: 'Domicile' }
const STATUT_LABELS = { en_attente: 'En attente de remise', remise: 'Remise (en attente d\'ouverture)', ouverture_confirmee: 'Ouverture confirmée' }

export const LivraisonScanScreen = ({ navigation }) => {
  const [transaction, setTransaction] = React.useState('')
  const [livraison, setLivraison] = React.useState(null)
  const [isLoading, setIsLoading] = React.useState(false)
  const [showScanner, setShowScanner] = React.useState(false)
  const [scannerKey, setScannerKey] = React.useState(0)
  const [codeRemise, setCodeRemise] = React.useState('')

  const chercher = () => {
    if (!transaction.trim()) return
    setIsLoading(true)
    onRunExternalRQST({ method: 'GET', url: `/livraisons/${transaction.trim()}` }, (err, done) => {
      setIsLoading(false)
      if (done && done.status === 200) setLivraison(done.data)
      else {
        setLivraison(null)
        Snackbar.show({ text: "Aucune livraison trouvée pour cette référence", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
      }
    })
  }

  const handleScan = (d) => {
    setShowScanner(false)
    setCodeRemise(String(d.data || '').trim())
  }

  const confirmerRemise = () => {
    if (!codeRemise.trim()) {
      Snackbar.show({ text: 'Scannez ou saisissez le code de remise', duration: Snackbar.LENGTH_SHORT, backgroundColor: Colors.dangerColor })
      return
    }
    onRunExternalRQST({ method: 'PUT', url: `/livraisons/${transaction.trim()}/remise`, data: { code_remise: codeRemise.trim() } }, (err, done) => {
      if (done && done.status === 200) {
        Snackbar.show({ text: 'Remise confirmée', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.primaryColor })
        setLivraison(done.data)
        imprimerBonLivraison(done.data)
      } else {
        Snackbar.show({ text: done?.data?.message || 'Code de remise invalide', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
      }
    })
  }

  const imprimerBonLivraison = (data) => {
    try {
      PosPrinter.connectDevice(`IposPrinter-00:AA:11:BB:22:CC`)
        .then(() => {
          PosPrinter.printTestReceipt(JSON.stringify({
            'out-singgle-product': true,
            document: 'Bon de livraison',
            reference: data.transaction,
            mode: MODE_LABELS[data.mode] || data.mode,
            prix_livraison: `${data.prix_livraison} ${data.currency}`,
            statut: STATUT_LABELS[data.statut] || data.statut,
            code_remise: data.code_remise,
          })).catch(() => { })
        })
        .catch(() => Snackbar.show({ text: "Imprimante introuvable - la remise est bien confirmée", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.warningColor || '#F57F17' }))
    } catch (e) { }
  }

  return (
    <>
      <Title navigation={navigation} title="Livraison client" subtitle="Scan de remise & bon de livraison" />
      <ScrollView style={{ backgroundColor: Colors.whiteColor, flex: 1, padding: 14 }}>
        <View style={cardStyle}>
          <Text style={labelStyle}>Référence de la commande</Text>
          <TextInput placeholder="Numéro de transaction" value={transaction} onChangeText={setTransaction} style={inputStyle} />
          <TouchableOpacity onPress={chercher} style={{ backgroundColor: Colors.primaryColor, borderRadius: 8, padding: 12, alignItems: 'center' }}>
            <Text style={{ color: Colors.whiteColor, fontFamily: 'mons-b' }}>Rechercher</Text>
          </TouchableOpacity>
        </View>

        {isLoading && <Loader />}

        {livraison && (
          <>
            <View style={cardStyle}>
              <Text style={labelStyle}>Détail de la livraison</Text>
              <View style={rowStyle}><Text>Mode</Text><Text style={{ fontFamily: 'mons-b' }}>{MODE_LABELS[livraison.mode] || livraison.mode}</Text></View>
              <View style={rowStyle}><Text>Prix de livraison</Text><Text style={{ fontFamily: 'mons-b' }}>{livraison.prix_livraison} {livraison.currency}</Text></View>
              <View style={[rowStyle, { borderBottomWidth: 0 }]}><Text>Statut</Text><Text style={{ fontFamily: 'mons-b', color: Colors.primaryColor }}>{STATUT_LABELS[livraison.statut] || livraison.statut}</Text></View>
            </View>

            {livraison.statut === 'en_attente' ? (
              <View style={cardStyle}>
                <Text style={labelStyle}>Confirmer la remise</Text>
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
                  <TextInput placeholder="Code de remise" value={codeRemise} onChangeText={setCodeRemise} style={[inputStyle, { flex: 1, marginBottom: 0 }]} />
                  <TouchableOpacity onPress={() => { setShowScanner(true); setScannerKey((k) => k + 1) }} style={{ backgroundColor: Colors.primaryColor, borderRadius: 8, paddingHorizontal: 16, justifyContent: 'center' }}>
                    <Text style={{ color: Colors.whiteColor, fontFamily: 'mons-b' }}>Scanner</Text>
                  </TouchableOpacity>
                </View>
                {showScanner && (
                  <View style={{ height: 280, marginBottom: 10 }}>
                    <BarcodereaderComponenent navigation={navigation} key={scannerKey} rescann={false} instructionTitle="Scan de remise" instructionMessage="Scannez le code de remise du bon de livraison" cb={handleScan} />
                  </View>
                )}
                <TouchableOpacity onPress={confirmerRemise} style={{ backgroundColor: Colors.primaryColor, borderRadius: 8, padding: 12, alignItems: 'center' }}>
                  <Text style={{ color: Colors.whiteColor, fontFamily: 'mons-b' }}>Confirmer et imprimer le bon</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity onPress={() => imprimerBonLivraison(livraison)} style={{ backgroundColor: Colors.primaryColor, borderRadius: 10, padding: 14, alignItems: 'center', marginBottom: 14 }}>
                <Text style={{ color: Colors.whiteColor, fontFamily: 'mons-b' }}>Réimprimer le bon de livraison</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </ScrollView>
    </>
  )
}
