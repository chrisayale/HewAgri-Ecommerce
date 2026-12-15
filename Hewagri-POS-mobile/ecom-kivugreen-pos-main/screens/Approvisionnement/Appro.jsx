import * as React from 'react'
import { View, Text, TextInput, ScrollView, Pressable, Platform, RefreshControl, ActivityIndicator, useWindowDimensions } from 'react-native'
import { Title } from '../../components/Title/Title'
import { onRunExternalRQST } from '../../services/communications'
import { belongsToThisCooperative, checkIfExpired, decodeBase64, unixToDate } from '../../assets/helper/helper.all'
import { routes } from '../../assets/helper/helper.routes'
import { BarcodereaderComponenent } from '../../components/Scanner/ScannerComponent'
import PosPrinter from 'react-native-pos-printer'
import { SafeIcon, Ionicons } from '../../components/Icon/Icon'
import { UI, F, ombre, STATUT, Pastille, nombre, montant, dateCourte, nomComplet, normaliser } from '../Credits/creditUI'
import { Carte, EnTete, Kpi, Alerte, Avatar, Etapes, debutMois, unite } from './approUI'

// Approvisionnement - étape 1 : identifier le producteur (membre de la
// coopérative) avant la saisie des produits (écran storagemaker).
// Données : GET /members/list/bycooperative/:id et GET /stocks/historiques/:id.

const MODES = [
  { id: 'liste', label: 'Rechercher', court: 'Rechercher', icone: 'search-outline' },
  { id: 'qr', label: 'Scanner la carte', court: 'Scanner', icone: 'qr-code-outline' },
  { id: 'code', label: 'Saisir un code', court: 'Code', icone: 'keypad-outline' },
]
const VALIDATION = {
  en_attente: { label: 'Qualité en attente', ton: 'attention' },
  validee: { label: 'Validé', ton: 'info' },
  payee: { label: 'Commission payée', ton: 'bon' },
}
export const ApprovisionnemtScreen = ({ navigation }) => {
  const { width } = useWindowDimensions()
  const large = width >= 900
  const [mode, setMode] = React.useState('liste')
  const [chargement, setChargement] = React.useState(false)
  const [membres, setMembres] = React.useState([])
  const [historique, setHistorique] = React.useState([])
  const [products, setProducts] = React.useState([])
  const [recherche, setRecherche] = React.useState('')
  const [code, setCode] = React.useState('')
  const [message, setMessage] = React.useState(null) // { ton, titre, texte }
  const [scannerKey, setScannerKey] = React.useState(0)
  const [rescann, setRescann] = React.useState(false)
  const [voirTout, setVoirTout] = React.useState(false)

  const charger = React.useCallback(() => {
    setChargement(true)
    let restant = 3
    const fin = () => { restant -= 1; if (!restant) setChargement(false) }
    onRunExternalRQST({ method: 'GET', url: `/members/list/bycooperative/${global.idcooperative}` }, (err, done) => {
      fin()
      if (done && done.status === 200) {
        setMembres((done.data?.rows || [])
          .filter((m) => (m.__tbl_ecom_user || {}).typeaccount !== 2)
          .map((m) => {
            const u = m.__tbl_ecom_user || {}
            return { ...u, id: u.id ?? m.TblEcomUserId, carte: m.carte || '', statut_membre: m.statut, date_expiration_unix: m.date_expiration_unix }
          }))
      } else setMessage({ ton: 'critique', titre: 'Membres indisponibles', texte: 'La liste des membres n’a pas pu être chargée. Vérifiez la connexion puis tirez pour actualiser.' })
    })
    onRunExternalRQST({ method: 'GET', url: `/stocks/historiques/${global.idcooperative}` }, (err, done) => {
      fin()
      if (done && done.status === 200) setHistorique(done.data?.rows || [])
    })
    // scope=production : uniquement les produits ouverts à la production (controller.produits.ts).
    onRunExternalRQST({ method: 'GET', url: '/produits/list?scope=production' }, (err, done) => {
      fin()
      if (done && done.status === 200) setProducts(done.data?.rows || [])
    })
  }, [])

  React.useEffect(() => {
    charger()
    if (Platform.OS !== 'web') PosPrinter.init(false).catch(() => {})
  }, [charger])

  // Dernier approvisionnement et cumul du mois par membre.
  const parMembre = React.useMemo(() => {
    const m = {}
    historique.forEach((h) => {
      const id = h.TblEcomUserId
      if (!m[id]) m[id] = { dernier: h, nb: 0 }
      m[id].nb += 1
      if (new Date(h.createdAt) > new Date(m[id].dernier.createdAt)) m[id].dernier = h
    })
    return m
  }, [historique])

  const stats = React.useMemo(() => {
    const d = debutMois()
    const mois = historique.filter((h) => new Date(h.createdAt) >= d)
    const quantites = {}
    mois.forEach((h) => { const u = unite(h); quantites[u] = (quantites[u] || 0) + (Number(h.qte) || 0) })
    const principale = Object.entries(quantites).sort((a, b) => b[1] - a[1])[0]
    const aujourdHui = new Date().toDateString()
    return {
      mois: mois.length,
      aujourdhui: historique.filter((h) => new Date(h.createdAt).toDateString() === aujourdHui).length,
      producteurs: new Set(mois.map((h) => h.TblEcomUserId)).size,
      quantite: principale ? `${nombre(principale[1])} ${principale[0]}` : '0',
      autresUnites: Object.keys(quantites).length - 1,
      sansPrix: historique.filter((h) => !h.prix_unitaire).length,
      dernier: historique[0]?.createdAt,
    }
  }, [historique])

  const liste = React.useMemo(() => {
    const q = normaliser(recherche.trim())
    const tri = [...membres].sort((a, b) => {
      const da = parMembre[a.id]?.dernier?.createdAt, db = parMembre[b.id]?.dernier?.createdAt
      if (da && db) return new Date(db) - new Date(da)
      if (da || db) return da ? -1 : 1
      return nomComplet(a).localeCompare(nomComplet(b))
    })
    if (!q) return tri
    return tri.filter((m) => normaliser(`${nomComplet(m)} ${m.phone || ''} ${m.carte || ''} ${m.id}`).includes(q))
  }, [membres, recherche, parMembre])

  const ouvrirSaisie = (membre, item) => {
    navigation.navigate(routes['storagemaker'], {
      customer: membre,
      item: item || `${Date.now()}.${membre.id}.${global.idcooperative}`,
      cooperative: global.coopec,
      products,
    })
  }

  const refus = (titre, texte) => setMessage({ ton: 'critique', titre, texte })

  // QR de la carte membre : base64("expiration.idMembre.idCoop").
  const traiterQr = (valeur, depuisScanner) => {
    const str = decodeBase64({ string: String(valeur || '').trim() })
    const [expire, idMembre, idCoop] = str === false ? [] : String(str).split('.')
    if (!expire || !idMembre || !idCoop) return false
    if (!belongsToThisCooperative({ id_cooperative: idCoop })) { refus('Carte d’une autre coopérative', 'Cette carte n’appartient pas à votre coopérative. Utilisez la carte du producteur membre.'); return true }
    if (checkIfExpired({ unix: expire })) { refus('Carte expirée', `Cette carte a expiré le ${unixToDate({ unix: expire })}. Faites renouveler la carte ou recherchez le membre par son nom.`); return true }
    const m = membres.find((x) => Number(x.id) === Number(idMembre))
    if (!m && membres.length) { refus('Membre introuvable', 'Ce producteur ne figure pas parmi les membres de la coopérative.'); return true }
    ouvrirSaisie(m || { id: Number(idMembre) }, str)
    if (depuisScanner) setRescann(false)
    return true
  }

  const validerCode = () => {
    const v = code.trim()
    setMessage(null)
    if (!v) return
    if (traiterQr(v)) return
    const m = membres.find((x) => String(x.carte) === v || String(x.id) === v || String(x.phone || '') === v)
    if (m) ouvrirSaisie(m)
    else refus('Aucun membre trouvé', `Aucun membre ne correspond à « ${v} » (n° de carte, identifiant ou téléphone).`)
  }

  const surScan = (d) => {
    setMessage(null)
    if (d?.type === 'manual') { setCode(String(d.data || '')); setMode('code'); return }
    if (!traiterQr(d?.data, true)) refus('QR code non reconnu', 'Ce QR code n’est pas une carte membre KivuGreen. Réessayez ou recherchez le membre par son nom.')
  }

  const changerMode = (id) => {
    setMode(id)
    setMessage(null)
    if (id === 'qr') { setScannerKey((k) => k + 1); setRescann(true) }
  }

  // ---------- Rendu ----------
  const ligneMembre = (m, i, n) => {
    const info = parMembre[m.id]
    const d = info?.dernier
    return (
      <Pressable key={m.id} onPress={() => ouvrirSaisie(m)} style={({ hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 10, backgroundColor: hovered ? UI.piste : 'transparent', borderBottomWidth: i === n - 1 ? 0 : 1, borderBottomColor: UI.line })}>
        <Avatar nom={nomComplet(m)} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: F.m, fontSize: 14, color: UI.ink }} numberOfLines={1}>{nomComplet(m) || `Membre #${m.id}`}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={1}>
            {m.phone || 'Sans téléphone'}{m.carte ? ` · carte ${m.carte}` : ''}{Number(m.hectare_cultive) > 0 ? ` · ${nombre(m.hectare_cultive, 1)} ha` : ''}
          </Text>
          <Text style={{ fontFamily: F.r, fontSize: 11.5, color: d ? UI.vert : UI.soft, marginTop: 2 }} numberOfLines={1}>
            {d ? `Dernier apport : ${d.__tbl_ecom_produit?.produit || 'produit'} · ${nombre(d.qte)} ${unite(d)} · ${dateCourte(d.createdAt)}${info.nb > 1 ? ` · ${info.nb} apports` : ''}` : 'Aucun apport enregistré'}
          </Text>
        </View>
        {m.statut_membre && m.statut_membre !== 'actif' ? <Pastille label={m.statut_membre} ton="attention" /> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 10, backgroundColor: UI.vertPale }}>
          <Text style={{ fontFamily: F.b, fontSize: 12, color: UI.vert }}>{large ? 'Approvisionner' : ''}</Text>
          <SafeIcon IconComponent={Ionicons} name="arrow-forward" size={15} color={UI.vert} />
        </View>
      </Pressable>
    )
  }

  const blocIdentification = (
    <Carte>
      <EnTete icone="person-circle-outline" titre="Identifier le producteur" sousTitre="Choisissez le membre qui livre sa production" />
      <View style={{ flexDirection: 'row', gap: 6, padding: 4, borderRadius: 12, backgroundColor: UI.piste, marginBottom: 14 }}>
        {MODES.map((x) => {
          const actif = mode === x.id
          return (
            <Pressable key={x.id} onPress={() => changerMode(x.id)} style={[{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: 9, backgroundColor: actif ? UI.blanc : 'transparent' }, actif ? ombre : null]}>
              <SafeIcon IconComponent={Ionicons} name={x.icone} size={16} color={actif ? UI.vert : UI.muted} />
              <Text style={{ fontFamily: actif ? F.b : F.m, fontSize: 12.5, color: actif ? UI.ink : UI.muted }} numberOfLines={1}>{width < 600 ? x.court : x.label}</Text>
            </Pressable>
          )
        })}
      </View>

      {message ? <View style={{ marginBottom: 12 }}><Alerte ton={message.ton} icone="alert-circle-outline" titre={message.titre} texte={message.texte} /></View> : null}

      {mode === 'liste' ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingHorizontal: 12 }}>
            <SafeIcon IconComponent={Ionicons} name="search-outline" size={17} color={UI.soft} />
            <TextInput value={recherche} onChangeText={setRecherche} placeholder="Nom, téléphone, n° de carte ou identifiant" placeholderTextColor={UI.soft}
              style={{ flex: 1, paddingVertical: 11, fontFamily: F.r, fontSize: 13.5, color: UI.ink, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) }} />
            {recherche ? <Pressable onPress={() => setRecherche('')} hitSlop={8}><SafeIcon IconComponent={Ionicons} name="close-circle" size={17} color={UI.soft} /></Pressable> : null}
          </View>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 10, marginBottom: 4 }}>
            {recherche ? `${liste.length} membre(s) trouvé(s)` : `${membres.length} membre(s) · les derniers producteurs livrés apparaissent en premier`}
          </Text>
          {chargement && !membres.length ? <ActivityIndicator color={UI.vert} style={{ marginVertical: 20 }} />
            : !liste.length ? (
              <View style={{ alignItems: 'center', paddingVertical: 20, gap: 6 }}>
                <SafeIcon IconComponent={Ionicons} name="people-outline" size={26} color={UI.soft} />
                <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink }}>{membres.length ? 'Aucun membre ne correspond' : 'Aucun membre dans la coopérative'}</Text>
                <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, textAlign: 'center' }}>{membres.length ? 'Vérifiez l’orthographe, ou scannez la carte du producteur.' : 'Enrôlez d’abord les producteurs pour enregistrer leurs apports.'}</Text>
              </View>
            ) : (
              <>
                {(voirTout || recherche ? liste : liste.slice(0, 8)).map((m, i, arr) => ligneMembre(m, i, arr.length))}
                {!recherche && liste.length > 8 ? (
                  <Pressable onPress={() => setVoirTout(!voirTout)} style={{ alignItems: 'center', paddingTop: 12 }}>
                    <Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.vert }}>{voirTout ? 'Réduire la liste' : `Voir les ${liste.length} membres`}</Text>
                  </Pressable>
                ) : null}
              </>
            )}
        </>
      ) : mode === 'qr' ? (
        <View>
          <View style={{ height: large ? 360 : 300, borderRadius: 14, overflow: 'hidden', backgroundColor: UI.ink }}>
            <BarcodereaderComponenent navigation={navigation} key={scannerKey} rescann={rescann}
              instructionTitle="Carte du producteur" instructionMessage="Présentez le QR code de la carte membre devant la caméra." cb={surScan} />
          </View>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 10 }}>La carte doit appartenir à votre coopérative et ne pas être expirée. Caméra indisponible ? Utilisez « Rechercher ».</Text>
        </View>
      ) : (
        <View>
          <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink, marginBottom: 6 }}>N° de carte, identifiant membre, téléphone ou contenu du QR code</Text>
          <TextInput value={code} onChangeText={(t) => { setCode(t); setMessage(null) }} onSubmitEditing={validerCode} placeholder="Ex. 518045404513" placeholderTextColor={UI.soft} autoCapitalize="none"
            style={{ borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 12, fontFamily: F.m, fontSize: 15, color: UI.ink, letterSpacing: 0.5 }} />
          <Pressable onPress={validerCode} disabled={!code.trim()} style={{ marginTop: 12, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: code.trim() ? UI.vert : UI.piste }}>
            <SafeIcon IconComponent={Ionicons} name="checkmark-circle-outline" size={17} color={code.trim() ? UI.blanc : UI.soft} />
            <Text style={{ fontFamily: F.b, fontSize: 13.5, color: code.trim() ? UI.blanc : UI.soft }}>Vérifier et continuer</Text>
          </Pressable>
        </View>
      )}
    </Carte>
  )

  const recents = historique.slice(0, large ? 8 : 5)
  const blocRecents = (
    <Carte>
      <EnTete icone="time-outline" titre="Derniers apports" sousTitre={historique.length ? `${nombre(historique.length)} apport(s) enregistré(s) au total` : 'Historique de la coopérative'} />
      {!recents.length ? (
        <View style={{ alignItems: 'center', paddingVertical: 18, gap: 6 }}>
          <SafeIcon IconComponent={Ionicons} name="cube-outline" size={26} color={UI.soft} />
          <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink }}>Aucun apport enregistré</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, textAlign: 'center' }}>Le premier approvisionnement apparaîtra ici.</Text>
        </View>
      ) : recents.map((h, i) => {
        const v = VALIDATION[h.statut_validation_kivugreen] || VALIDATION.en_attente
        const m = membres.find((x) => Number(x.id) === Number(h.TblEcomUserId)) || h.__tbl_ecom_user
        return (
          <Pressable key={h.id} onPress={() => m && ouvrirSaisie(m)} style={{ paddingVertical: 11, borderBottomWidth: i === recents.length - 1 ? 0 : 1, borderBottomColor: UI.line }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ flex: 1, fontFamily: F.m, fontSize: 13.5, color: UI.ink }} numberOfLines={1}>{h.__tbl_ecom_produit?.produit || `Produit #${h.TblEcomProduitId}`}</Text>
              <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }}>{nombre(h.qte)} {unite(h)}</Text>
            </View>
            <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 2 }} numberOfLines={1}>
              {h.__tbl_ecom_user ? nomComplet(h.__tbl_ecom_user) : 'Producteur'} · {dateCourte(h.createdAt)}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6 }}>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: h.prix_unitaire ? UI.ink : STATUT.attention.fg }}>
                {h.prix_unitaire ? `${montant(h.prix_unitaire, h.currency || 'CDF')} / ${unite(h)} · ${montant((Number(h.qte) || 0) * h.prix_unitaire, h.currency || 'CDF')}` : 'Prix non renseigné'}
              </Text>
              <Pastille label={v.label} ton={v.ton} />
            </View>
          </Pressable>
        )
      })}
    </Carte>
  )

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Approvisionnement" subtitle="Enregistrer la production d’un membre" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={chargement} onRefresh={charger} colors={[UI.vert]} />}>
        <View style={{ width: '100%', maxWidth: 1120, alignSelf: 'center', gap: 14 }}>
          <View>
            <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink }}>Nouvel approvisionnement</Text>
            <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 2 }}>{global.coopec?.cooperative || 'Coopérative'}{stats.dernier ? ` · dernier apport le ${dateCourte(stats.dernier)}` : ''}</Text>
          </View>
          <Carte style={{ paddingVertical: 12 }}><Etapes courante={0} compact={width < 600} /></Carte>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Kpi icone="today-outline" label="Apports aujourd’hui" valeur={nombre(stats.aujourdhui)} detail={`${nombre(stats.mois)} ce mois-ci`} />
            <Kpi icone="cube-outline" label="Volume du mois" valeur={stats.quantite} detail={stats.autresUnites > 0 ? `+ ${stats.autresUnites} autre(s) unité(s)` : 'Toutes productions confondues'} />
            <Kpi icone="people-outline" label="Producteurs livrés" valeur={`${nombre(stats.producteurs)} / ${nombre(membres.length)}`} detail="Membres ayant livré ce mois-ci" />
            <Kpi icone="leaf-outline" label="Produits ouverts" valeur={nombre(products.length)} detail="Produits autorisés à la production" />
          </View>
          {stats.sansPrix ? (
            <Alerte titre="Apports sans prix" texte={`${nombre(stats.sansPrix)} apport(s) sur ${nombre(historique.length)} n’ont pas de prix unitaire : leur valeur et les commissions ne peuvent pas être calculées. Le prix est désormais obligatoire à la saisie.`} />
          ) : null}
          {large ? (
            <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
              <View style={{ flex: 1.5 }}>{blocIdentification}</View>
              <View style={{ flex: 1 }}>{blocRecents}</View>
            </View>
          ) : <>{blocIdentification}{blocRecents}</>}
        </View>
      </ScrollView>
    </View>
  )
}

export default ApprovisionnemtScreen
