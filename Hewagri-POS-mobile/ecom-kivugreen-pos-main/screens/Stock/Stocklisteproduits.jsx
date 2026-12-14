import * as React from 'react'
import { Colors } from '../../assets/colors/Colors'
import { FlatList, RefreshControl, Text, TextInput, TouchableOpacity, View, Modal, ActivityIndicator } from 'react-native'
import { Title } from '../../components/Title/Title'
import { Ionicons } from '@expo/vector-icons'
import { btnPrimary, btnPrimaryLg, btnOutline, Spacing } from '../../assets/styles/Styles'
import { formatDate } from '../../assets/helper/helper.all'
import { onRunExternalRQST } from '../../services/communications'
import Snackbar from 'react-native-snackbar'
import { EmptyList } from '../../components/Emptylist/com.emptylist'

/**
 * Ventilation en temps réel - MIROIR de helper.marketplacepricing.ts
 * (calculerVentilationPrixVente) côté backend. Recalculée localement à
 * chaque frappe pour un affichage instantané, sans aller-retour serveur ;
 * le backend reste la source de vérité à l'enregistrement.
 */
const calculerVentilation = ({ prix_vente, cout_unitaire, taux_commission_kivugreen, taux_commission_cooperative }) => {
  const prix = parseFloat(prix_vente) || 0
  const cout = parseFloat(cout_unitaire) || 0
  const montant_commission_kivugreen = prix * (taux_commission_kivugreen || 0)
  const montant_commission_cooperative = prix * (taux_commission_cooperative || 0) / 100
  const montant_net = prix - montant_commission_kivugreen - montant_commission_cooperative
  return { montant_commission_kivugreen, montant_commission_cooperative, montant_net, sous_le_cout: montant_net < cout }
}

const MethodeBadge = ({ methode }) => (
  <View style={{ paddingVertical: 3, paddingHorizontal: 8, borderRadius: 6, backgroundColor: methode === 'FEFO' ? '#FFF3E0' : '#E3F2FD' }}>
    <Text style={{ fontFamily: 'mons-b', fontSize: 11, color: methode === 'FEFO' ? '#E65100' : '#1565C0' }}>{methode}</Text>
  </View>
)

export const StockScreen = ({ navigation, route }) => {
  const [keyword, setkeyword] = React.useState("")
  const [list, setlist] = React.useState([])
  const [temps, settemps] = React.useState([])
  const [isloading, setisloading] = React.useState(false)
  const [expanded, setExpanded] = React.useState({})
  const { idcooperative } = global;

  // Mise en ligne - modal partagé (publication initiale ou modification)
  const [modalProduit, setModalProduit] = React.useState(null) // le produit regroupé concerné
  const [modeModal, setModeModal] = React.useState('publier') // 'publier' | 'modifier'
  const [prixVente, setPrixVente] = React.useState("")
  const [qteEnLigne, setQteEnLigne] = React.useState("")
  const [devise, setDevise] = React.useState("CDF")
  const [tauxKivugreen, setTauxKivugreen] = React.useState(0)
  const [tauxCooperative, setTauxCooperative] = React.useState(0)
  const [coutReference, setCoutReference] = React.useState(0)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const __onSearch = ({ k }) => {
    setkeyword(k)
    const kw = (k || '').trim().toLowerCase()
    setlist(!kw ? temps : temps.filter((p) => String(p.produit || '').toLowerCase().includes(kw)))
  }

  const __onLoad = async () => {
    setisloading(true)
    onRunExternalRQST({ method: "GET", url: `/stocks/stock/parproduit/${idcooperative}` }, (err, done) => {
      setisloading(false)
      if (done && done.status === 200) {
        const rows = done.data?.rows || []
        setlist(rows)
        settemps(rows)
      } else {
        setlist([]); settemps([])
        Snackbar.show({ text: "Erreur de chargement du stock, veuillez réessayer.", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
      }
    })
  }

  React.useEffect(() => { __onLoad() }, [])

  const __ouvrirPublication = (produit) => {
    if (!produit.id_hasproduct) {
      Snackbar.show({ text: "Aucune fiche marketplace pour ce produit.", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
      return
    }
    setModalProduit(produit)
    setModeModal(produit.est_en_ligne ? 'modifier' : 'publier')
    setQteEnLigne(String(produit.est_en_ligne ? produit.qte_en_ligne : produit.qte_totale_disponible))
    setDevise(produit.currency_en_ligne || 'CDF')
    if (produit.est_en_ligne) {
      setPrixVente(String(produit.prix_en_ligne || ''))
      setIsSubmitting(false)
    }
    onRunExternalRQST({ method: 'GET', url: `/stocks/stock/proposerprixvente/${produit.id_hasproduct}` }, (err, done) => {
      if (done && done.status === 200) {
        setTauxKivugreen(done.data.taux_commission_kivugreen || 0)
        setTauxCooperative(done.data.taux_commission_cooperative || 0)
        setCoutReference(done.data.cout_approvisionnement || 0)
        if (!produit.est_en_ligne) setPrixVente(String(done.data.prix_propose || ''))
      }
    })
  }

  const __fermerModal = () => { setModalProduit(null); setPrixVente(""); setQteEnLigne("") }

  const __confirmerPublication = () => {
    if (!modalProduit) return
    setIsSubmitting(true)
    const url = modeModal === 'publier' ? `/stocks/stock/mettreenligne` : `/stocks/stock/modifierenligne`
    const method = modeModal === 'publier' ? 'POST' : 'PUT'
    onRunExternalRQST({
      method, url,
      data: { id_hasproduct: modalProduit.id_hasproduct, prix_vente: parseFloat(prixVente), qte_en_ligne: parseFloat(qteEnLigne), currency: devise }
    }, (err, done) => {
      setIsSubmitting(false)
      if (done && done.status === 200) {
        Snackbar.show({ text: modeModal === 'publier' ? 'Produit mis en ligne avec succès !' : 'Mise à jour effectuée.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.successColor || '#2E7D32' })
        __fermerModal()
        __onLoad()
      } else {
        Snackbar.show({ text: done?.data?.message || "Erreur lors de l'opération.", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
      }
    })
  }

  const __retirerDeLigne = (produit) => {
    onRunExternalRQST({ method: 'PUT', url: `/stocks/stock/retirerdeligne`, data: { id_hasproduct: produit.id_hasproduct } }, (err, done) => {
      if (done && done.status === 200) {
        Snackbar.show({ text: 'Produit retiré de la ligne.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.successColor || '#2E7D32' })
        __onLoad()
      } else {
        Snackbar.show({ text: "Erreur lors du retrait.", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
      }
    })
  }

  const ventilation = modalProduit ? calculerVentilation({ prix_vente: prixVente, cout_unitaire: coutReference, taux_commission_kivugreen: tauxKivugreen, taux_commission_cooperative: tauxCooperative }) : null

  const renderItem = ({ item }) => {
    const isOuvert = !!expanded[item.id_produit]
    return (
      <View style={{ width: "100%", backgroundColor: Colors.pillColor, borderRadius: 10, padding: 15, marginTop: 15 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ color: Colors.darkColor, fontFamily: "mons-b", fontSize: 16 }}>{item.produit}</Text>
            <Text style={{ color: Colors.primaryColor, fontFamily: "mons", fontSize: 14, marginTop: 2 }}>
              {item.qte_totale_disponible} {item.unity} (≈ {item.qte_totale_disponible_kg} kg)
            </Text>
          </View>
          <MethodeBadge methode={item.methode} />
        </View>

        {item.lot_prioritaire && (
          <View style={{ marginTop: 8, padding: 8, borderRadius: 8, backgroundColor: '#fff' }}>
            <Text style={{ fontFamily: 'mons-e', fontSize: 11, color: Colors.greyColor }}>
              Lot prioritaire à sortir ({item.methode === 'FEFO' ? 'expiration la plus proche' : 'le plus ancien'})
            </Text>
            <Text style={{ fontFamily: 'mons-b', fontSize: 12, marginTop: 2 }}>
              {item.lot_prioritaire.qte} {item.unity}
              {item.lot_prioritaire.campagne ? ` · Saison ${item.lot_prioritaire.campagne}` : ''}
              {item.lot_prioritaire.annee ? ` ${item.lot_prioritaire.annee}` : ''}
              {item.methode === 'FEFO' && item.lot_prioritaire.date_expiration ? ` · Exp: ${formatDate({ date: item.lot_prioritaire.date_expiration })}` : ''}
            </Text>
          </View>
        )}

        <TouchableOpacity onPress={() => setExpanded((e) => ({ ...e, [item.id_produit]: !e[item.id_produit] }))} style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name={isOuvert ? 'chevron-up' : 'chevron-down'} size={16} color={Colors.primaryColor} />
          <Text style={{ fontFamily: 'mons-e', fontSize: 12, color: Colors.primaryColor, marginLeft: 4 }}>
            {isOuvert ? 'Masquer' : 'Voir'} le détail des lots ({item.lots?.length || 0})
          </Text>
        </TouchableOpacity>

        {isOuvert && (
          <View style={{ marginTop: 8 }}>
            {(item.lots || []).map((lot, idx) => (
              <View key={lot.id || idx} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderBottomWidth: idx < item.lots.length - 1 ? 0.5 : 0, borderBottomColor: '#ddd' }}>
                <Text style={{ fontFamily: 'mons', fontSize: 12 }}>
                  {lot.campagne ? `Saison ${lot.campagne}` : '---'}{lot.annee ? ` ${lot.annee}` : ''}
                </Text>
                <Text style={{ fontFamily: 'mons-b', fontSize: 12 }}>{lot.qte} {item.unity}</Text>
                {lot.date_expiration && <Text style={{ fontFamily: 'mons', fontSize: 11, color: Colors.greyColor }}>Exp: {formatDate({ date: lot.date_expiration })}</Text>}
              </View>
            ))}
          </View>
        )}

        <View style={{ marginTop: 12, flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {item.est_en_ligne ? (
            <>
              <View style={{ flex: 1, minWidth: 140 }}>
                <Text style={{ fontFamily: 'mons-e', fontSize: 11, color: Colors.greyColor }}>En ligne</Text>
                <Text style={{ fontFamily: 'mons-b', fontSize: 13, color: Colors.successColor || '#2E7D32' }}>
                  {item.qte_en_ligne} {item.unity} à {item.prix_en_ligne} {item.currency_en_ligne}
                </Text>
              </View>
              <TouchableOpacity onPress={() => __ouvrirPublication(item)} style={[btnOutline, { paddingHorizontal: 12 }]}>
                <Text style={{ fontFamily: 'mons-b', fontSize: 12, color: Colors.primaryColor }}>Modifier</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => __retirerDeLigne(item)} style={[btnOutline, { paddingHorizontal: 12, borderColor: Colors.dangerColor }]}>
                <Text style={{ fontFamily: 'mons-b', fontSize: 12, color: Colors.dangerColor }}>Retirer</Text>
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity onPress={() => __ouvrirPublication(item)} style={[btnPrimary, { flex: 1 }]}>
              <Text style={{ fontFamily: 'mons-b', fontSize: 13, color: Colors.whiteColor, textAlign: 'center' }}>Mettre en ligne</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    )
  }

  return (
    <>
      <View style={{ backgroundColor: Colors.whiteColor, flex: 1 }}>
        <Title title={"Stock"} subtitle={"Stock regroupé par produit - FIFO/FEFO"} navigation={navigation} />
        <View style={{ paddingHorizontal: 12, paddingTop: 8, backgroundColor: Colors.primaryColor }}>
          <TextInput
            placeholder="Rechercher un produit"
            value={keyword}
            maxLength={60}
            onChangeText={(text) => __onSearch({ k: text })}
            style={{ backgroundColor: Colors.whiteColor, paddingHorizontal: 20, height: 50, borderRadius: 5, fontFamily: "mons-b", width: "100%", marginBottom: 12, color: Colors.primaryColor }}
          />
        </View>
        <View style={{ paddingHorizontal: 10, marginVertical: 10, flex: 1 }}>
          <FlatList
            data={list}
            keyExtractor={(item) => String(item.id_produit)}
            renderItem={renderItem}
            ListEmptyComponent={<EmptyList />}
            contentContainerStyle={{ paddingBottom: 40 }}
            refreshControl={<RefreshControl refreshing={isloading} onRefresh={__onLoad} colors={[Colors.primaryColor]} />}
          />
        </View>
      </View>

      <Modal visible={!!modalProduit} transparent animationType="slide" onRequestClose={__fermerModal}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' }}>
          <View style={{ backgroundColor: Colors.whiteColor, borderRadius: 16, padding: Spacing.lg, width: '92%', maxWidth: 420 }}>
            <Text style={{ fontFamily: 'mons-b', fontSize: 16, marginBottom: 4 }}>
              {modeModal === 'publier' ? 'Mettre en ligne' : 'Modifier la publication'} - {modalProduit?.produit}
            </Text>
            <Text style={{ fontFamily: 'mons', fontSize: 12, color: Colors.greyColor, marginBottom: Spacing.md }}>
              Stock disponible : {modalProduit?.qte_totale_disponible} {modalProduit?.unity} · Coût de référence : {coutReference} {devise}
            </Text>

            <Text style={{ fontFamily: 'mons-b', fontSize: 13, marginBottom: 6 }}>Devise</Text>
            <View style={{ flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.md }}>
              {['CDF', 'USD'].map((d) => (
                <TouchableOpacity key={d} onPress={() => setDevise(d)} style={[devise === d ? btnPrimary : btnOutline, { flex: 1 }]}>
                  <Text style={{ fontFamily: 'mons-b', color: devise === d ? Colors.whiteColor : Colors.primaryColor, textAlign: 'center' }}>{d}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={{ fontFamily: 'mons-b', fontSize: 13, marginBottom: 6 }}>Prix de vente (proposé automatiquement, modifiable)</Text>
            <TextInput
              value={prixVente}
              onChangeText={setPrixVente}
              keyboardType="numeric"
              placeholder="ex: 1000"
              style={{ borderColor: Colors.primaryColor, borderWidth: 1, borderRadius: 8, padding: Spacing.sm, marginBottom: Spacing.md }}
            />

            <Text style={{ fontFamily: 'mons-b', fontSize: 13, marginBottom: 6 }}>Quantité à publier (≤ stock disponible)</Text>
            <TextInput
              value={qteEnLigne}
              onChangeText={setQteEnLigne}
              keyboardType="numeric"
              style={{ borderColor: Colors.primaryColor, borderWidth: 1, borderRadius: 8, padding: Spacing.sm, marginBottom: Spacing.md }}
            />

            {ventilation && (
              <View style={{ padding: Spacing.sm, borderRadius: 8, backgroundColor: ventilation.sous_le_cout ? '#FDEDEC' : '#E8F5E9', marginBottom: Spacing.md }}>
                <Text style={{ fontFamily: 'mons-e', fontSize: 11 }}>
                  Commission KivuGreen-HewAgri ({(tauxKivugreen * 100).toFixed(1)}%) : <Text style={{ fontFamily: 'mons-b' }}>{ventilation.montant_commission_kivugreen.toFixed(2)} {devise}</Text>
                </Text>
                <Text style={{ fontFamily: 'mons-e', fontSize: 11 }}>
                  Commission coopérative ({tauxCooperative}%) : <Text style={{ fontFamily: 'mons-b' }}>{ventilation.montant_commission_cooperative.toFixed(2)} {devise}</Text>
                </Text>
                <Text style={{ fontFamily: 'mons-e', fontSize: 11 }}>
                  Net estimé : <Text style={{ fontFamily: 'mons-b' }}>{ventilation.montant_net.toFixed(2)} {devise}</Text>
                </Text>
                {ventilation.sous_le_cout && (
                  <Text style={{ fontFamily: 'mons-b', fontSize: 11, color: Colors.dangerColor, marginTop: 4 }}>
                    ⚠ Ce prix ne couvre pas le coût d'approvisionnement ({coutReference} {devise}) !
                  </Text>
                )}
              </View>
            )}

            <TouchableOpacity onPress={__confirmerPublication} disabled={isSubmitting} style={[btnPrimaryLg]}>
              {isSubmitting ? <ActivityIndicator color={Colors.whiteColor} /> : (
                <Text style={{ fontFamily: 'mons-b', color: Colors.whiteColor, textAlign: 'center' }}>
                  {modeModal === 'publier' ? 'Mettre en ligne' : 'Enregistrer les modifications'}
                </Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={__fermerModal} style={{ marginTop: Spacing.sm }}>
              <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, textAlign: 'center' }}>Fermer</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  )
}
