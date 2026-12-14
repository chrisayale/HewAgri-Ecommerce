import * as React from 'react'
import { Title } from '../../components/Title/Title'
import { View, Text, ScrollView, TouchableOpacity, TextInput, RefreshControl, Platform } from 'react-native'
import { onRunExternalRQST } from '../../services/communications'
import Snackbar from 'react-native-snackbar'
import { Colors } from '../../assets/colors/Colors'
import { Loader } from '../../components/Loader/comp.loader'
import { Entypo, MaterialIcons } from '@expo/vector-icons'
import { BarcodereaderComponenent } from '../../components/Scanner/ScannerComponent'
import { decodeBase64, belongsToThisCooperative, normalizeString } from '../../assets/helper/helper.all'
import DialogBox from 'react-native-dialogbox'

// Mêmes saisons que Approvisionnnement.jsx (campagne A/B/C + année) - filtre
// optionnel de la synthèse (pas de saison sélectionnée = tout l'historique).
const SAISON_OPTIONS = [
  { id: 'A', label: 'A' },
  { id: 'B', label: 'B' },
  { id: 'C', label: 'C' },
]
const ANNEE_COURANTE = new Date().getFullYear()
const ANNEES_OPTIONS = [0, 1, 2, 3, 4].map((o) => ANNEE_COURANTE - o)

const STATUT_LABELS = { en_attente: 'En attente', validee: 'Validée', payee: 'Payée' }
const STATUT_COLORS = { en_attente: Colors.warningColor || '#F57F17', validee: Colors.primaryColor, payee: Colors.successColor || '#2E7D32' }

const cardStyle = { backgroundColor: Colors.whiteColor, borderRadius: 14, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: '#E8EDF2' }
const labelStyle = { fontFamily: 'mons-b', color: Colors.primaryColor, fontSize: 15, marginBottom: 10 }
const rowStyle = { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' }

const TABS = [
  { id: 'adhesions', label: "Frais d'adhésion", icon: 'card-membership' },
  { id: 'commission_coop', label: 'Commission Coopérative', icon: 'percent' },
  { id: 'commission_kivugreen', label: 'Commission KivuGreen', icon: 'verified' },
  { id: 'reversements', label: 'Reversements', icon: 'account-balance-wallet' },
]

export const FinanceCooperativeScreen = ({ navigation }) => {
  const ref = React.useRef()
  const [activeTab, setActiveTab] = React.useState('adhesions')
  const [isloading, setisloading] = React.useState(false)
  const [data, setData] = React.useState(null)
  const [campagne, setCampagne] = React.useState(null)
  const [annee, setAnnee] = React.useState(null)

  // Enregistrement d'un paiement d'adhésion (recherche ou scan QR du membre).
  const [modePaiement, setModePaiement] = React.useState(false)
  const [modeRecherche, setModeRecherche] = React.useState('recherche') // 'recherche' | 'qr'
  const [requete, setRequete] = React.useState('')
  const [membres, setMembres] = React.useState([])
  const [membreSelectionne, setMembreSelectionne] = React.useState(null)
  const [montant, setMontant] = React.useState('')
  const [showScanner, setShowScanner] = React.useState(false)
  const [scannerKey, setScannerKey] = React.useState(0)

  // Règlement KivuGreen-HewAgri -> Coopérative - lecture seule côté POS
  // (les actions de paiement/reversement restent réservées à l'Admin, voir
  // controller.reversements.ts).
  const [recapReversements, setRecapReversements] = React.useState(null)
  const fetchRecapReversements = React.useCallback(() => {
    onRunExternalRQST({ method: 'GET', url: `/reversements/cooperative/${global.idcooperative}/recapitulatif` }, (err, done) => {
      if (done && done.status === 200) setRecapReversements(done.data)
    })
  }, [])
  React.useEffect(() => { fetchRecapReversements() }, [fetchRecapReversements])

  const fetchSynthese = () => {
    setisloading(true)
    const qs = []
    if (campagne) qs.push(`campagne=${campagne}`)
    if (annee) qs.push(`annee=${annee}`)
    onRunExternalRQST({
      method: 'GET',
      url: `/cooperatives/cooperative/${global.idcooperative}/synthese-financiere${qs.length ? `?${qs.join('&')}` : ''}`,
    }, (err, done) => {
      setisloading(false)
      if (done && done.status === 200) {
        setData(done.data)
      } else {
        Snackbar.show({ text: done?.data?.message || 'Erreur lors du chargement de la synthèse financière', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
      }
    })
  }

  React.useEffect(() => { fetchSynthese() }, [campagne, annee])

  const loadMembres = () => {
    onRunExternalRQST({ method: 'GET', url: `/members/list/bycooperative/${global.idcooperative}` }, (err, done) => {
      if (done && done.status === 200 && done.data?.rows?.length > 0) {
        const transformed = done.data.rows.map((m) => {
          const user = m.__tbl_ecom_user || m
          const info = m.__tbl_ecom_hasmembers || m
          return { id: user.id, nom: user.nom || '', postnom: user.postnom || '', prenom: user.prenom || '', phone: user.phone || '', carte: info.carte || '' }
        })
        setMembres(transformed)
      }
    })
  }

  React.useEffect(() => { if (modePaiement) loadMembres() }, [modePaiement])

  const resultatsRecherche = React.useMemo(() => {
    if (!requete.trim()) return []
    const q = normalizeString(requete.trim().toLowerCase())
    return membres.filter((m) => ['nom', 'postnom', 'prenom', 'phone', 'carte'].some((f) => normalizeString(String(m[f] || '').toLowerCase()).includes(q)))
  }, [requete, membres])

  const handleQrScan = (d) => {
    setShowScanner(false)
    const str = decodeBase64({ string: d.data })
    if (str === false) {
      Snackbar.show({ text: 'QR code invalide', duration: Snackbar.LENGTH_SHORT, backgroundColor: Colors.dangerColor })
      return
    }
    const [, id_customer, id_coopec] = String(str).split('.')
    if (!id_customer) {
      Snackbar.show({ text: 'QR code invalide', duration: Snackbar.LENGTH_SHORT, backgroundColor: Colors.dangerColor })
      return
    }
    if (id_coopec && !belongsToThisCooperative({ id_cooperative: id_coopec })) {
      Snackbar.show({ text: 'Cette carte appartient à une autre coopérative', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
      return
    }
    onRunExternalRQST({ method: 'GET', url: `/users/user/${id_customer}` }, (err, done) => {
      if (done && done.status === 200) {
        setMembreSelectionne(done.data)
      } else {
        Snackbar.show({ text: 'Membre introuvable', duration: Snackbar.LENGTH_SHORT, backgroundColor: Colors.dangerColor })
      }
    })
  }

  const confirmerPaiement = () => {
    if (!membreSelectionne || !montant || !(parseFloat(montant) > 0)) {
      Snackbar.show({ text: 'Sélectionnez un membre et un montant valide', duration: Snackbar.LENGTH_SHORT, backgroundColor: Colors.dangerColor })
      return
    }
    ref.current.confirm({
      title: "Confirmer le paiement d'adhésion",
      content: `Enregistrer ${montant} pour ${membreSelectionne.nom} ${membreSelectionne.postnom || ''} (période ${data?.adhesions?.periode_active || '—'}) ?`,
      ok: {
        text: 'Confirmer',
        style: { color: Colors.primaryColor, fontFamily: 'mons-b' },
        callback: () => {
          setisloading(true)
          onRunExternalRQST({
            method: 'POST',
            url: `/cooperatives/cooperative/${global.idcooperative}/adhesion/payer`,
            data: { id_membre: membreSelectionne.id, montant: parseFloat(montant) },
          }, (err, done) => {
            setisloading(false)
            if (done && done.status === 200) {
              Snackbar.show({ text: `Paiement enregistré - Reçu #${done.data?.id || ''}`, duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.primaryColor })
              setModePaiement(false)
              setMembreSelectionne(null)
              setMontant('')
              setRequete('')
              fetchSynthese()
            } else {
              Snackbar.show({ text: done?.data?.message || "Erreur lors de l'enregistrement du paiement", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor })
            }
          })
        },
      },
      cancel: { text: 'Annuler', style: { color: Colors.darkColor, fontFamily: 'mons-e' } },
    })
  }

  const renderFiltreSaison = () => (
    <View style={[cardStyle, { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }]}>
      <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, fontSize: 12, marginRight: 4 }}>Filtre saison :</Text>
      {SAISON_OPTIONS.map((o) => (
        <TouchableOpacity key={o.id} onPress={() => setCampagne(campagne === o.id ? null : o.id)}
          style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, backgroundColor: campagne === o.id ? Colors.primaryColor : Colors.whiteColor, borderColor: campagne === o.id ? Colors.primaryColor : '#E0E4E8' }}>
          <Text style={{ fontFamily: 'mons-b', color: campagne === o.id ? Colors.whiteColor : Colors.textColor }}>{o.label}</Text>
        </TouchableOpacity>
      ))}
      {ANNEES_OPTIONS.map((a) => (
        <TouchableOpacity key={a} onPress={() => setAnnee(annee === a ? null : a)}
          style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, backgroundColor: annee === a ? Colors.primaryColor : Colors.whiteColor, borderColor: annee === a ? Colors.primaryColor : '#E0E4E8' }}>
          <Text style={{ fontFamily: 'mons-b', color: annee === a ? Colors.whiteColor : Colors.textColor }}>{a}</Text>
        </TouchableOpacity>
      ))}
      {(campagne || annee) && (
        <TouchableOpacity onPress={() => { setCampagne(null); setAnnee(null) }}>
          <Text style={{ fontFamily: 'mons-e', color: Colors.dangerColor, fontSize: 12 }}>Réinitialiser</Text>
        </TouchableOpacity>
      )}
    </View>
  )

  const renderAdhesions = () => {
    const a = data?.adhesions || {}
    return (
      <>
        <View style={cardStyle}>
          <Text style={labelStyle}>Barème & période en cours</Text>
          <View style={rowStyle}><Text>Tarif d'adhésion</Text><Text style={{ fontFamily: 'mons-b' }}>{a.tarif ?? 0} CDF</Text></View>
          <View style={rowStyle}><Text>Périodicité</Text><Text style={{ fontFamily: 'mons-b' }}>{a.periodicite || '—'}</Text></View>
          <View style={rowStyle}><Text>Période active</Text><Text style={{ fontFamily: 'mons-b' }}>{a.periode_active || 'Non configurée'}</Text></View>
          <View style={rowStyle}><Text>Membres à jour</Text><Text style={{ fontFamily: 'mons-b', color: Colors.successColor || '#2E7D32' }}>{a.membres_a_jour ?? 0} / {a.total_membres ?? 0}</Text></View>
          <View style={rowStyle}><Text>Membres en attente</Text><Text style={{ fontFamily: 'mons-b', color: Colors.dangerColor }}>{a.membres_en_attente ?? 0}</Text></View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 6 }}><Text style={{ fontFamily: 'mons-b' }}>Total encaissé (période)</Text><Text style={{ fontFamily: 'mons-b', color: Colors.primaryColor }}>{a.total_encaisse ?? 0} CDF</Text></View>
        </View>

        {!modePaiement ? (
          <TouchableOpacity onPress={() => setModePaiement(true)} style={{ backgroundColor: Colors.primaryColor, borderRadius: 10, padding: 14, alignItems: 'center', marginBottom: 14 }}>
            <Text style={{ color: Colors.whiteColor, fontFamily: 'mons-b' }}>+ Encaisser un paiement d'adhésion</Text>
          </TouchableOpacity>
        ) : (
          <View style={cardStyle}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
              <Text style={labelStyle}>Encaissement rapide</Text>
              <TouchableOpacity onPress={() => { setModePaiement(false); setMembreSelectionne(null) }}>
                <MaterialIcons name="close" size={20} color={Colors.greyColor} />
              </TouchableOpacity>
            </View>

            {!membreSelectionne && (
              <>
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
                  <TouchableOpacity onPress={() => setModeRecherche('recherche')} style={{ flex: 1, padding: 10, borderRadius: 8, alignItems: 'center', backgroundColor: modeRecherche === 'recherche' ? Colors.primaryColor : '#F0F0F0' }}>
                    <Text style={{ color: modeRecherche === 'recherche' ? Colors.whiteColor : Colors.textColor, fontFamily: 'mons-b' }}>Recherche</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => { setModeRecherche('qr'); setShowScanner(true); setScannerKey((k) => k + 1) }} style={{ flex: 1, padding: 10, borderRadius: 8, alignItems: 'center', backgroundColor: modeRecherche === 'qr' ? Colors.primaryColor : '#F0F0F0' }}>
                    <Text style={{ color: modeRecherche === 'qr' ? Colors.whiteColor : Colors.textColor, fontFamily: 'mons-b' }}>Scanner QR</Text>
                  </TouchableOpacity>
                </View>

                {modeRecherche === 'recherche' ? (
                  <>
                    <TextInput
                      placeholder="Nom, téléphone ou carte"
                      value={requete}
                      onChangeText={setRequete}
                      style={{ borderWidth: 1, borderColor: '#E0E4E8', borderRadius: 8, padding: 12, marginBottom: 10 }}
                    />
                    {resultatsRecherche.map((m) => (
                      <TouchableOpacity key={m.id} onPress={() => setMembreSelectionne(m)} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' }}>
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
                        instructionTitle="Paiement d'adhésion"
                        instructionMessage="Scannez le QR code du membre."
                        cb={handleQrScan}
                      />
                    </View>
                  )
                )}
              </>
            )}

            {membreSelectionne && (
              <>
                <View style={{ backgroundColor: '#E8F5E9', borderRadius: 8, padding: 12, marginBottom: 10 }}>
                  <Text style={{ fontFamily: 'mons-b' }}>{membreSelectionne.nom} {membreSelectionne.postnom} {membreSelectionne.prenom || ''}</Text>
                  <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, fontSize: 12 }}>{membreSelectionne.phone}</Text>
                </View>
                <TextInput
                  placeholder={`Montant (tarif : ${a.tarif ?? 0})`}
                  keyboardType="numeric"
                  value={montant}
                  onChangeText={setMontant}
                  style={{ borderWidth: 1, borderColor: '#E0E4E8', borderRadius: 8, padding: 12, marginBottom: 10 }}
                />
                <TouchableOpacity onPress={confirmerPaiement} style={{ backgroundColor: Colors.primaryColor, borderRadius: 8, padding: 12, alignItems: 'center' }}>
                  <Text style={{ color: Colors.whiteColor, fontFamily: 'mons-b' }}>Confirmer et enregistrer le reçu</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setMembreSelectionne(null)} style={{ padding: 10, alignItems: 'center' }}>
                  <Text style={{ color: Colors.greyColor, fontFamily: 'mons-e' }}>Changer de membre</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        )}

        <View style={cardStyle}>
          <Text style={labelStyle}>Historique des paiements (période {a.periode_active || '—'})</Text>
          {(a.historique || []).length === 0 && <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor }}>Aucun paiement enregistré pour cette période.</Text>}
          {(a.historique || []).map((p) => (
            <View key={p.id} style={rowStyle}>
              <Text>{p.__tbl_ecom_user ? `${p.__tbl_ecom_user.nom} ${p.__tbl_ecom_user.postnom || ''}` : `Membre #${p.TblEcomUserId}`}</Text>
              <Text style={{ fontFamily: 'mons-b' }}>{p.montant} CDF</Text>
            </View>
          ))}
        </View>
      </>
    )
  }

  const renderCommissionCoop = () => {
    const cc = data?.commissions_cooperative || {}
    return (
      <>
        <View style={cardStyle}>
          <Text style={labelStyle}>Synthèse (saison/année sélectionnée)</Text>
          <View style={rowStyle}><Text>Sur approvisionnements</Text><Text style={{ fontFamily: 'mons-b' }}>{cc.cumul?.approvisionnements ?? 0} CDF</Text></View>
          <View style={rowStyle}><Text>Sur ventes</Text><Text style={{ fontFamily: 'mons-b' }}>{cc.cumul?.ventes ?? 0} CDF</Text></View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 6 }}><Text style={{ fontFamily: 'mons-b' }}>Total</Text><Text style={{ fontFamily: 'mons-b', color: Colors.primaryColor }}>{cc.cumul?.total ?? 0} CDF</Text></View>
        </View>
        <View style={cardStyle}>
          <Text style={labelStyle}>Détail - Approvisionnements</Text>
          {(cc.historique_approvisionnements || []).length === 0 && <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor }}>Aucune donnée pour ce filtre.</Text>}
          {(cc.historique_approvisionnements || []).map((d) => (
            <View key={d.id} style={rowStyle}>
              <View>
                <Text style={{ fontFamily: 'mons-b' }}>{d.produit || `#${d.id}`}</Text>
                <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, fontSize: 11 }}>Brut {d.montant_brut} • Saison {d.campagne || '—'} {d.annee || ''}</Text>
              </View>
              <Text style={{ fontFamily: 'mons-b' }}>{d.montant_commission_cooperative} CDF</Text>
            </View>
          ))}
        </View>
        <View style={cardStyle}>
          <Text style={labelStyle}>Détail - Ventes</Text>
          {(cc.historique_ventes || []).length === 0 && <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor }}>Aucune vente payée.</Text>}
          {(cc.historique_ventes || []).map((d) => (
            <View key={d.id} style={rowStyle}>
              <View>
                <Text style={{ fontFamily: 'mons-b' }}>Commande #{d.id}</Text>
                <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, fontSize: 11 }}>Brut {d.montant_brut} • Taux {((d.taux_commission_applique || 0))}%</Text>
              </View>
              <Text style={{ fontFamily: 'mons-b' }}>{d.montant_commission_cooperative} CDF</Text>
            </View>
          ))}
        </View>
      </>
    )
  }

  const renderCommissionKivugreen = () => {
    const ck = data?.commissions_kivugreen || {}
    return (
      <>
        <View style={cardStyle}>
          <Text style={labelStyle}>Synthèse par statut</Text>
          {Object.entries(ck.cumul || {}).map(([statut, montantC]) => (
            <View key={statut} style={rowStyle}>
              <Text style={{ color: STATUT_COLORS[statut] }}>{STATUT_LABELS[statut] || statut}</Text>
              <Text style={{ fontFamily: 'mons-b' }}>{montantC} CDF</Text>
            </View>
          ))}
        </View>
        <View style={cardStyle}>
          <Text style={labelStyle}>Détail par transaction / reçu</Text>
          {(ck.historique || []).length === 0 && <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor }}>Aucune donnée pour ce filtre.</Text>}
          {(ck.historique || []).map((d) => (
            <View key={d.id} style={[rowStyle, { flexDirection: 'column', alignItems: 'flex-start', gap: 4 }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%' }}>
                <Text style={{ fontFamily: 'mons-b' }}>{d.produit || `#${d.id}`}</Text>
                <Text style={{ fontFamily: 'mons-b' }}>{d.montant_commission_kivugreen} CDF</Text>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%' }}>
                <Text style={{ fontFamily: 'mons-e', fontSize: 11, color: STATUT_COLORS[d.statut_validation_kivugreen] }}>{STATUT_LABELS[d.statut_validation_kivugreen] || d.statut_validation_kivugreen}</Text>
                {d.date_limite_paiement && <Text style={{ fontFamily: 'mons-e', fontSize: 11, color: Colors.greyColor }}>Délai paiement : {d.date_limite_paiement}</Text>}
              </View>
            </View>
          ))}
        </View>
      </>
    )
  }

  const renderReversements = () => {
    const recap = recapReversements?.recapitulatif || {}
    const OPERATEUR_LABEL = { automatique_api: 'Paiement automatique (API)', manuel: 'Paiement manuel' }
    const STATUT_REVERSEMENT_COLORS = { en_attente: Colors.warningColor || '#F57F17', reussi: Colors.successColor || '#2E7D32', echoue: Colors.dangerColor }
    return (
      <>
        {['CDF', 'USD'].map((devise) => {
          const r = recap[devise] || {}
          if (!r.total_ventes_encaissees && !r.total_deja_paye) return null
          return (
            <View key={devise} style={cardStyle}>
              <Text style={labelStyle}>Récapitulatif {devise}</Text>
              <View style={rowStyle}><Text>Total ventes encaissées</Text><Text style={{ fontFamily: 'mons-b' }}>{r.total_ventes_encaissees} {devise}</Text></View>
              <View style={rowStyle}><Text>Commission KivuGreen retenue</Text><Text style={{ fontFamily: 'mons-b' }}>{r.total_commission_kivugreen} {devise}</Text></View>
              <View style={rowStyle}><Text>Net dû à la coopérative</Text><Text style={{ fontFamily: 'mons-b' }}>{r.total_net_cooperative} {devise}</Text></View>
              <View style={rowStyle}><Text>Déjà payé</Text><Text style={{ fontFamily: 'mons-b', color: Colors.successColor }}>{r.total_deja_paye} {devise}</Text></View>
              <View style={[rowStyle, { borderBottomWidth: 0 }]}>
                <Text style={{ fontFamily: 'mons-b' }}>Solde restant dû</Text>
                <Text style={{ fontFamily: 'mons-b', color: r.solde_restant > 0 ? Colors.dangerColor : Colors.successColor }}>{r.solde_restant} {devise}</Text>
              </View>
            </View>
          )
        })}
        <View style={cardStyle}>
          <Text style={labelStyle}>Historique des reversements</Text>
          {(recapReversements?.historique || []).length === 0 && <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor }}>Aucun reversement enregistré.</Text>}
          {(recapReversements?.historique || []).map((h) => (
            <View key={h.id} style={[rowStyle, { flexDirection: 'column', alignItems: 'flex-start', gap: 4 }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%' }}>
                <Text style={{ fontFamily: 'mons-b' }}>{h.montant} {h.currency} - {OPERATEUR_LABEL[h.mode]}</Text>
                <Text style={{ fontFamily: 'mons-b', color: STATUT_REVERSEMENT_COLORS[h.statut] }}>{h.statut}</Text>
              </View>
              <Text style={{ fontFamily: 'mons-e', fontSize: 11, color: Colors.greyColor }}>{h.operateur} · Réf: {h.numero_transaction}</Text>
            </View>
          ))}
        </View>
      </>
    )
  }

  return (
    <>
      <Title navigation={navigation} title="Finance Coopérative" subtitle="Adhésions & commissions" />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 60 }}
        refreshControl={<RefreshControl refreshing={isloading} onRefresh={fetchSynthese} colors={[Colors.primaryColor]} />}
      >
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
          {TABS.map((t) => (
            <TouchableOpacity key={t.id} onPress={() => setActiveTab(t.id)} style={{ flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center', backgroundColor: activeTab === t.id ? Colors.primaryColor : Colors.whiteColor, borderWidth: 1, borderColor: activeTab === t.id ? Colors.primaryColor : '#E0E4E8' }}>
              <MaterialIcons name={t.icon} size={18} color={activeTab === t.id ? Colors.whiteColor : Colors.primaryColor} />
              <Text style={{ fontFamily: 'mons-b', fontSize: 11, color: activeTab === t.id ? Colors.whiteColor : Colors.textColor, textAlign: 'center', marginTop: 4 }}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {renderFiltreSaison()}

        {isloading && !data ? <Loader /> : (
          <>
            {activeTab === 'adhesions' && renderAdhesions()}
            {activeTab === 'commission_coop' && renderCommissionCoop()}
            {activeTab === 'commission_kivugreen' && renderCommissionKivugreen()}
            {activeTab === 'reversements' && renderReversements()}
          </>
        )}
      </ScrollView>
      <DialogBox ref={ref} isOverlayClickClose={false} />
    </>
  )
}

export default FinanceCooperativeScreen
