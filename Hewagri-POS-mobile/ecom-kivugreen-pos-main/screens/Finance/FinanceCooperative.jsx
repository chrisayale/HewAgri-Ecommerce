import * as React from 'react'
import { View, Text, ScrollView, Pressable, TextInput, RefreshControl, useWindowDimensions } from 'react-native'
import { Title } from '../../components/Title/Title'
import { onRunExternalRQST } from '../../services/communications'
import { Loader } from '../../components/Loader/comp.loader'
import { SafeIcon, Ionicons } from '../../components/Icon/Icon'
import { BarcodereaderComponenent } from '../../components/Scanner/ScannerComponent'
import { decodeBase64, belongsToThisCooperative } from '../../assets/helper/helper.all'
import DialogBox from 'react-native-dialogbox'
import { UI, F, ombre, STATUT, Pastille, nombre, montant, dateCourte, nomComplet, initiales, normaliser } from '../Credits/creditUI'

// Synthèse financière de la coopérative (POS, lecture + encaissement des
// adhésions). Données : GET /cooperatives/cooperative/:id/synthese-financiere
// et GET /reversements/cooperative/:id/recapitulatif.

const ONGLETS = [
  { id: 'adhesions', label: 'Adhésions', icone: 'people-outline' },
  { id: 'encaissements', label: 'Ventes encaissées', icone: 'cash-outline' },
  { id: 'commission_coop', label: 'Commission coopérative', icone: 'pie-chart-outline' },
  { id: 'commission_kivugreen', label: 'Commission KivuGreen', icone: 'shield-checkmark-outline' },
  { id: 'reversements', label: 'Reversements', icone: 'wallet-outline' },
]
const PERIODES_ENC = [['mois', 'Ce mois'], ['douze_mois', '12 mois'], ['tout', 'Tout']]
const MODES_ENC = [
  { cle: 'en_ligne', label: 'Boutique en ligne', detail: 'Mobile Money, payé à KivuGreen', icone: 'cart-outline', couleur: '#079455' },
  { cle: 'comptoir_mobile_money', label: 'Comptoir, Mobile Money', detail: 'Payé sur vos comptes', icone: 'phone-portrait-outline', couleur: '#2E90FA' },
  { cle: 'comptoir_cash', label: 'Comptoir, espèces', detail: 'Payé en caisse', icone: 'cash-outline', couleur: '#F79009' },
]
const pctFr = (v) => (v == null ? '—' : `${nombre(v, 1)} %`)
const SAISONS = ['A', 'B', 'C']
const ANNEE = new Date().getFullYear()
const ANNEES = [0, 1, 2, 3, 4].map((o) => ANNEE - o)

const ADHESION = {
  a_jour: { label: 'À jour', ton: 'bon', icone: 'checkmark-circle-outline', couleur: '#079455' },
  partiel: { label: 'Partiel', ton: 'attention', icone: 'time-outline', couleur: '#F79009' },
  en_attente: { label: 'En attente', ton: 'critique', icone: 'alert-circle-outline', couleur: '#D92D20' },
  non_configure: { label: 'Barème non fixé', ton: 'neutre', icone: 'remove-circle-outline', couleur: '#C3CCC7' },
}
const VALIDATION_KG = {
  en_attente: { label: 'En attente', ton: 'attention', icone: 'time-outline' },
  validee: { label: 'Validée', ton: 'info', icone: 'checkmark-outline' },
  payee: { label: 'Payée', ton: 'bon', icone: 'checkmark-done-outline' },
}
const REVERSEMENT = {
  en_attente: { label: 'En attente', ton: 'attention' },
  reussi: { label: 'Réussi', ton: 'bon' },
  echoue: { label: 'Échoué', ton: 'critique' },
}
const MODE_REVERSEMENT = { automatique_api: 'Paiement automatique (API)', manuel: 'Paiement manuel' }
const PERIODICITE = { annuelle: 'Annuelle', semestrielle: 'Semestrielle', trimestrielle: 'Trimestrielle', mensuelle: 'Mensuelle', unique: 'Unique' }

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0)
const montantOu = (v, devise = 'CDF', vide = 'Non calculée') => (v === null || v === undefined ? vide : montant(v, devise))

// ---------- Composants ----------
const Carte = ({ children, style }) => (
  <View style={[{ backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, padding: 16 }, ombre, style]}>{children}</View>
)
const EnTete = ({ icone, titre, sousTitre, droite }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 }}>
    <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
      <SafeIcon IconComponent={Ionicons} name={icone} size={17} color={UI.vert} />
    </View>
    <View style={{ flex: 1 }}>
      <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink }}>{titre}</Text>
      {sousTitre ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 1 }}>{sousTitre}</Text> : null}
    </View>
    {droite}
  </View>
)
const Kpi = ({ icone, valeur, label, detail, ton }) => (
  <View style={[{ flexGrow: 1, flexBasis: '22%', minWidth: 150, backgroundColor: UI.blanc, borderRadius: 14, borderWidth: 1, borderColor: UI.line, padding: 14 }, ombre]}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
      <SafeIcon IconComponent={Ionicons} name={icone} size={15} color={ton ? STATUT[ton].fg : UI.vert} />
      <Text style={{ fontFamily: F.m, fontSize: 12, color: UI.muted }} numberOfLines={1}>{label}</Text>
    </View>
    <Text style={{ fontFamily: F.b, fontSize: 19, color: ton ? STATUT[ton].fg : UI.ink }} numberOfLines={1}>{valeur}</Text>
    {detail ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, marginTop: 3 }} numberOfLines={2}>{detail}</Text> : null}
  </View>
)
const Ligne = ({ label, valeur, fort, ton, dernier, vide }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderBottomWidth: dernier ? 0 : 1, borderBottomColor: UI.line }}>
    <Text style={{ fontFamily: fort ? F.b : F.r, fontSize: 13, color: fort ? UI.ink : UI.muted }}>{label}</Text>
    <Text style={{ fontFamily: fort ? F.b : F.m, fontSize: 13, color: vide ? UI.soft : ton ? STATUT[ton].fg : UI.ink, textAlign: 'right', flexShrink: 1 }}>{valeur}</Text>
  </View>
)
const Puce = ({ label, actif, onPress, compte }) => (
  <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: actif ? UI.vert : UI.champ, backgroundColor: actif ? UI.vert : UI.blanc }}>
    <Text style={{ fontFamily: F.m, fontSize: 12.5, color: actif ? UI.blanc : UI.ink }}>{label}</Text>
    {compte !== undefined ? (
      <View style={{ minWidth: 20, paddingHorizontal: 5, borderRadius: 999, backgroundColor: actif ? 'rgba(255,255,255,0.22)' : UI.piste, alignItems: 'center' }}>
        <Text style={{ fontFamily: F.b, fontSize: 11, color: actif ? UI.blanc : UI.muted }}>{compte}</Text>
      </View>
    ) : null}
  </Pressable>
)
const Vide = ({ icone = 'document-text-outline', titre, texte }) => (
  <View style={{ alignItems: 'center', paddingVertical: 22, gap: 6 }}>
    <SafeIcon IconComponent={Ionicons} name={icone} size={26} color={UI.soft} />
    <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink, textAlign: 'center' }}>{titre}</Text>
    {texte ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, textAlign: 'center', maxWidth: 420 }}>{texte}</Text> : null}
  </View>
)
const Alerte = ({ ton = 'attention', icone = 'information-circle-outline', titre, texte }) => (
  <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 14, backgroundColor: STATUT[ton].bg }}>
    <SafeIcon IconComponent={Ionicons} name={icone} size={18} color={STATUT[ton].fg} />
    <View style={{ flex: 1 }}>
      {titre ? <Text style={{ fontFamily: F.b, fontSize: 13, color: STATUT[ton].fg }}>{titre}</Text> : null}
      <Text style={{ fontFamily: F.r, fontSize: 12.5, color: STATUT[ton].fg, marginTop: titre ? 2 : 0, lineHeight: 18 }}>{texte}</Text>
    </View>
  </View>
)
// Barre empilée (segments séparés de 2px), légende textuelle sous la barre.
const BarreRepartition = ({ segments, total }) => (
  <View>
    <View style={{ flexDirection: 'row', height: 10, borderRadius: 999, overflow: 'hidden', backgroundColor: UI.piste, gap: 2 }}>
      {total > 0 && segments.filter((s) => s.valeur > 0).map((s) => <View key={s.label} style={{ flex: s.valeur, backgroundColor: s.couleur }} />)}
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 10 }}>
      {segments.map((s) => (
        <View key={s.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: s.couleur }} />
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{s.label} <Text style={{ fontFamily: F.b, color: UI.ink }}>{nombre(s.valeur)}</Text>{total > 0 ? ` · ${pct(s.valeur, total)} %` : ''}</Text>
        </View>
      ))}
    </View>
  </View>
)
const Avatar = ({ nom }) => (
  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.vert }}>{initiales(nom)}</Text>
  </View>
)
const Bouton = ({ label, icone, onPress, desactive, secondaire, style }) => (
  <Pressable onPress={desactive ? undefined : onPress} style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, backgroundColor: desactive ? UI.piste : secondaire ? UI.blanc : UI.vert, borderWidth: secondaire ? 1 : 0, borderColor: UI.champ }, style]}>
    {icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={17} color={desactive ? UI.soft : secondaire ? UI.ink : UI.blanc} /> : null}
    <Text style={{ fontFamily: F.b, fontSize: 13.5, color: desactive ? UI.soft : secondaire ? UI.ink : UI.blanc }}>{label}</Text>
  </Pressable>
)

export const FinanceCooperativeScreen = ({ navigation }) => {
  const ref = React.useRef()
  const { width } = useWindowDimensions()
  const large = width >= 900
  const [onglet, setOnglet] = React.useState('adhesions')
  const [chargement, setChargement] = React.useState(false)
  const [data, setData] = React.useState(null)
  const [erreur, setErreur] = React.useState(null)
  const [message, setMessage] = React.useState(null) // { ton, texte }
  const [campagne, setCampagne] = React.useState(null)
  const [annee, setAnnee] = React.useState(null)
  const [recap, setRecap] = React.useState(null)

  const [periodeEnc, setPeriodeEnc] = React.useState('douze_mois')

  // Adhésions : filtre de la liste + encaissement.
  const [filtreMembres, setFiltreMembres] = React.useState('tous')
  const [rechercheListe, setRechercheListe] = React.useState('')
  const [encaissement, setEncaissement] = React.useState(false)
  const [modeRecherche, setModeRecherche] = React.useState('recherche')
  const [requete, setRequete] = React.useState('')
  const [membre, setMembre] = React.useState(null)
  const [saisie, setSaisie] = React.useState('')
  const [scannerKey, setScannerKey] = React.useState(0)

  const chargerRecap = React.useCallback(() => {
    onRunExternalRQST({ method: 'GET', url: `/reversements/cooperative/${global.idcooperative}/recapitulatif` }, (err, done) => {
      if (done && done.status === 200) setRecap(done.data)
    })
  }, [])

  const charger = React.useCallback(() => {
    setChargement(true)
    const qs = []
    if (campagne) qs.push(`campagne=${campagne}`)
    if (annee) qs.push(`annee=${annee}`)
    onRunExternalRQST({ method: 'GET', url: `/cooperatives/cooperative/${global.idcooperative}/synthese-financiere${qs.length ? `?${qs.join('&')}` : ''}` }, (err, done) => {
      setChargement(false)
      if (done && done.status === 200) { setData(done.data); setErreur(null) } else setErreur(done?.data?.message || 'Impossible de charger la synthèse financière.')
    })
  }, [campagne, annee])

  React.useEffect(() => { charger() }, [charger])
  React.useEffect(() => { chargerRecap() }, [chargerRecap])
  const rafraichir = () => { charger(); chargerRecap() }

  const a = data?.adhesions || {}
  const membresAdh = React.useMemo(() => data?.adhesions?.membres || [], [data])
  const comptes = React.useMemo(() => {
    const c = { tous: membresAdh.length, a_jour: 0, partiel: 0, en_attente: 0 }
    membresAdh.forEach((m) => { if (c[m.statut] !== undefined) c[m.statut] += 1 })
    return c
  }, [membresAdh])

  const choisirMembre = (m) => {
    const ligne = membresAdh.find((x) => Number(x.id) === Number(m.id)) || m
    setMembre(ligne)
    setSaisie(ligne.reste > 0 ? String(ligne.reste) : '')
    setMessage(null)
  }
  const ouvrirEncaissement = (m) => {
    setEncaissement(true)
    setModeRecherche('recherche')
    setRequete('')
    if (m) choisirMembre(m); else { setMembre(null); setSaisie('') }
  }
  const fermerEncaissement = () => { setEncaissement(false); setMembre(null); setSaisie(''); setRequete('') }

  const resultats = React.useMemo(() => {
    const q = normaliser(requete.trim())
    if (!q) return []
    return membresAdh.filter((m) => normaliser(`${nomComplet(m)} ${m.phone || ''}`).includes(q)).slice(0, 8)
  }, [requete, membresAdh])

  const scanQr = (d) => {
    const str = decodeBase64({ string: d.data })
    const [, idClient, idCoop] = str === false ? [] : String(str).split('.')
    if (!idClient) { setMessage({ ton: 'critique', texte: 'QR code invalide.' }); return }
    if (idCoop && !belongsToThisCooperative({ id_cooperative: idCoop })) { setMessage({ ton: 'critique', texte: 'Cette carte appartient à une autre coopérative.' }); return }
    const connu = membresAdh.find((m) => Number(m.id) === Number(idClient))
    if (connu) { choisirMembre(connu); setModeRecherche('recherche'); return }
    setMessage({ ton: 'critique', texte: 'Ce membre n’est pas enregistré dans la coopérative.' })
  }

  const valeurSaisie = parseFloat(String(saisie).replace(',', '.'))
  const erreurSaisie = !membre ? null
    : membre.statut === 'a_jour' ? 'Ce membre est déjà à jour pour cette période.'
      : !(valeurSaisie > 0) ? 'Saisissez un montant supérieur à 0.'
        : valeurSaisie > membre.reste ? `Le montant dépasse le reste dû (${montant(membre.reste)}).` : null

  const confirmer = () => {
    if (!membre || erreurSaisie) return
    ref.current.confirm({
      title: 'Confirmer l’encaissement',
      content: `Enregistrer ${montant(valeurSaisie)} pour ${nomComplet(membre)} (période ${a.periode_active}) ?`,
      ok: {
        text: 'Confirmer',
        style: { color: UI.vert, fontFamily: F.b },
        callback: () => {
          setChargement(true)
          onRunExternalRQST({ method: 'POST', url: `/cooperatives/cooperative/${global.idcooperative}/adhesion/payer`, data: { id_membre: membre.id, montant: valeurSaisie } }, (err, done) => {
            setChargement(false)
            if (done && done.status === 200) {
              setMessage({ ton: 'bon', texte: `Paiement enregistré pour ${nomComplet(membre)} · reçu n° ${done.data?.id || '—'}.` })
              fermerEncaissement()
              charger()
            } else setMessage({ ton: 'critique', texte: done?.data?.message || 'L’enregistrement du paiement a échoué.' })
          })
        },
      },
      cancel: { text: 'Annuler', style: { color: UI.muted, fontFamily: F.m } },
    })
  }

  // ---------- Onglet Adhésions ----------
  const renderEncaissement = () => (
    <Carte>
      <EnTete icone="cash-outline" titre="Encaisser un paiement d’adhésion" sousTitre={`Période ${a.periode_active} · tarif ${montant(a.tarif)}`}
        droite={<Pressable onPress={fermerEncaissement} hitSlop={10}><SafeIcon IconComponent={Ionicons} name="close" size={20} color={UI.muted} /></Pressable>} />
      {!membre ? (
        <>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            {[['recherche', 'Rechercher', 'search-outline'], ['qr', 'Scanner la carte', 'qr-code-outline']].map(([id, l, ic]) => (
              <Pressable key={id} onPress={() => { setModeRecherche(id); if (id === 'qr') setScannerKey((k) => k + 1) }}
                style={{ flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: 10, backgroundColor: modeRecherche === id ? UI.vert : UI.piste }}>
                <SafeIcon IconComponent={Ionicons} name={ic} size={16} color={modeRecherche === id ? UI.blanc : UI.ink} />
                <Text style={{ fontFamily: F.m, fontSize: 13, color: modeRecherche === id ? UI.blanc : UI.ink }}>{l}</Text>
              </Pressable>
            ))}
          </View>
          {modeRecherche === 'recherche' ? (
            <>
              <TextInput placeholder="Nom ou téléphone du membre" placeholderTextColor={UI.soft} value={requete} onChangeText={setRequete} autoFocus
                style={{ borderWidth: 1, borderColor: UI.champ, borderRadius: 10, paddingVertical: 11, paddingHorizontal: 12, fontFamily: F.r, fontSize: 13.5, color: UI.ink }} />
              {requete.trim() && !resultats.length ? <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.soft, marginTop: 10 }}>Aucun membre ne correspond.</Text> : null}
              {resultats.map((m) => (
                <Pressable key={m.id} onPress={() => choisirMembre(m)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: UI.line }}>
                  <Avatar nom={nomComplet(m)} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink }}>{nomComplet(m)}</Text>
                    <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{m.phone || 'Sans téléphone'}{m.reste > 0 ? ` · reste ${montant(m.reste)}` : ''}</Text>
                  </View>
                  <Pastille {...ADHESION[m.statut]} />
                </Pressable>
              ))}
            </>
          ) : (
            <View style={{ height: 320, borderRadius: 12, overflow: 'hidden' }}>
              <BarcodereaderComponenent navigation={navigation} key={scannerKey} rescann={false} instructionTitle="Paiement d’adhésion" instructionMessage="Scannez le QR code de la carte du membre." cb={scanQr} />
            </View>
          )}
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: UI.piste, marginBottom: 12 }}>
            <Avatar nom={nomComplet(membre)} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.b, fontSize: 14, color: UI.ink }}>{nomComplet(membre)}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{membre.phone || 'Sans téléphone'}</Text>
            </View>
            <Pastille {...ADHESION[membre.statut]} />
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
            {[['Dû pour la période', montant(a.tarif)], ['Déjà payé', montant(membre.paye)], ['Reste à payer', montant(membre.reste)]].map(([l, v], i) => (
              <View key={l} style={{ flex: 1, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: UI.line }}>
                <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>{l}</Text>
                <Text style={{ fontFamily: F.b, fontSize: 14, color: i === 2 && membre.reste > 0 ? STATUT.critique.fg : UI.ink, marginTop: 2 }}>{v}</Text>
              </View>
            ))}
          </View>
          <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink, marginBottom: 6 }}>Montant encaissé (CDF)</Text>
          <TextInput keyboardType="numeric" value={saisie} onChangeText={setSaisie} placeholder="0" placeholderTextColor={UI.soft}
            style={{ borderWidth: 1, borderColor: erreurSaisie && saisie ? STATUT.critique.fg : UI.champ, borderRadius: 10, paddingVertical: 11, paddingHorizontal: 12, fontFamily: F.b, fontSize: 16, color: UI.ink }} />
          {membre.reste > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              <Puce label={`Solder : ${montant(membre.reste)}`} actif={valeurSaisie === membre.reste} onPress={() => setSaisie(String(membre.reste))} />
              {membre.reste >= 2 ? <Puce label={`Moitié : ${montant(Math.round(membre.reste / 2))}`} actif={valeurSaisie === Math.round(membre.reste / 2)} onPress={() => setSaisie(String(Math.round(membre.reste / 2)))} /> : null}
            </View>
          ) : null}
          {erreurSaisie && (saisie || membre.statut === 'a_jour') ? <Text style={{ fontFamily: F.r, fontSize: 12, color: STATUT.critique.fg, marginTop: 8 }}>{erreurSaisie}</Text> : null}
          {!erreurSaisie && valeurSaisie < membre.reste ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 8 }}>Paiement partiel : il restera {montant(membre.reste - valeurSaisie)} à payer.</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <Bouton label="Changer de membre" secondaire onPress={() => { setMembre(null); setSaisie('') }} style={{ flex: 1 }} />
            <Bouton label="Enregistrer le reçu" icone="receipt-outline" desactive={!!erreurSaisie} onPress={confirmer} style={{ flex: 1.3 }} />
          </View>
        </>
      )}
    </Carte>
  )

  const renderAdhesions = () => {
    const taux = pct(a.membres_a_jour || 0, a.total_membres || 0)
    const recouvrement = pct(a.total_encaisse || 0, a.total_attendu || 0)
    const q = normaliser(rechercheListe.trim())
    const liste = membresAdh.filter((m) => (filtreMembres === 'tous' || m.statut === filtreMembres) && (!q || normaliser(`${nomComplet(m)} ${m.phone || ''}`).includes(q)))
    const historique = a.historique || []

    const bareme = (
      <Carte>
        <EnTete icone="document-text-outline" titre="Barème d’adhésion" sousTitre="Fixé par l’administration de la coopérative" />
        <Ligne label="Tarif par membre" valeur={a.tarif > 0 ? montant(a.tarif) : 'Non fixé'} vide={!(a.tarif > 0)} />
        <Ligne label="Périodicité" valeur={PERIODICITE[a.periodicite] || a.periodicite || 'Non précisée'} vide={!a.periodicite} />
        <Ligne label="Période active" valeur={a.periode_active || 'Non ouverte'} vide={!a.periode_active} />
        <Ligne label="Membres concernés" valeur={nombre(a.total_membres)} />
        <Ligne label="Montant attendu" valeur={a.configure ? montant(a.total_attendu) : '—'} vide={!a.configure} fort dernier />
      </Carte>
    )
    const situation = (
      <Carte>
        <EnTete icone="stats-chart-outline" titre="Situation des membres" sousTitre={a.configure ? `Période ${a.periode_active}` : 'En attente d’un barème'} />
        <BarreRepartition total={a.total_membres || 0} segments={a.configure
          ? [{ label: 'À jour', valeur: comptes.a_jour, couleur: ADHESION.a_jour.couleur }, { label: 'Partiel', valeur: comptes.partiel, couleur: ADHESION.partiel.couleur }, { label: 'En attente', valeur: comptes.en_attente, couleur: ADHESION.en_attente.couleur }]
          : [{ label: 'Sans barème', valeur: a.total_membres || 0, couleur: ADHESION.non_configure.couleur }]} />
        {a.configure ? (
          <View style={{ marginTop: 14 }}>
            <Ligne label="Encaissé" valeur={montant(a.total_encaisse)} ton="bon" />
            <Ligne label="Reste à encaisser" valeur={montant(a.reste_a_encaisser)} ton={a.reste_a_encaisser > 0 ? 'critique' : undefined} />
            <Ligne label="Taux de recouvrement" valeur={`${recouvrement} %`} fort dernier />
          </View>
        ) : null}
      </Carte>
    )

    return (
      <View style={{ gap: 14 }}>
        {!a.configure ? (
          <Alerte titre="Adhésions non configurées" texte={`${!(a.tarif > 0) ? 'Aucun tarif d’adhésion n’est fixé' : 'Aucune période d’adhésion n’est ouverte'}. Tant que le barème et la période active ne sont pas définis par l’administration, aucun paiement ne peut être encaissé et aucun membre n’est compté « en attente ».`} />
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Kpi icone="people-outline" label="Membres à jour" valeur={a.configure ? `${nombre(a.membres_a_jour)} / ${nombre(a.total_membres)}` : '—'} detail={a.configure ? `${taux} % des membres` : 'Barème non fixé'} ton={a.configure ? (taux >= 75 ? 'bon' : taux >= 40 ? 'attention' : 'critique') : undefined} />
          <Kpi icone="cash-outline" label="Encaissé" valeur={montant(a.total_encaisse)} detail={`${historique.length} paiement(s) sur la période`} />
          <Kpi icone="hourglass-outline" label="Reste à encaisser" valeur={a.configure ? montant(a.reste_a_encaisser) : '—'} detail={a.configure ? `${comptes.en_attente + comptes.partiel} membre(s) concernés` : 'Rien n’est attendu'} ton={a.reste_a_encaisser > 0 ? 'critique' : undefined} />
          <Kpi icone="trending-up-outline" label="Recouvrement" valeur={a.configure ? `${recouvrement} %` : '—'} detail={a.configure ? `sur ${montant(a.total_attendu)} attendus` : 'Période non ouverte'} />
        </View>

        {message ? <Alerte ton={message.ton} icone={message.ton === 'bon' ? 'checkmark-circle-outline' : 'alert-circle-outline'} texte={message.texte} /> : null}
        {encaissement ? renderEncaissement() : (
          <Bouton label="Encaisser un paiement d’adhésion" icone="add-circle-outline" desactive={!a.configure} onPress={() => ouvrirEncaissement()} />
        )}

        {large ? <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}><View style={{ flex: 1 }}>{bareme}</View><View style={{ flex: 1 }}>{situation}</View></View> : <>{bareme}{situation}</>}

        <Carte>
          <EnTete icone="list-outline" titre="Membres" sousTitre={a.configure ? 'Les membres qui doivent encore payer sont listés en premier' : 'Liste des membres de la coopérative'} />
          <TextInput placeholder="Rechercher un membre" placeholderTextColor={UI.soft} value={rechercheListe} onChangeText={setRechercheListe}
            style={{ borderWidth: 1, borderColor: UI.champ, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, fontFamily: F.r, fontSize: 13, color: UI.ink, marginBottom: 10 }} />
          {a.configure ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
              {[['tous', 'Tous'], ['en_attente', 'En attente'], ['partiel', 'Partiel'], ['a_jour', 'À jour']].map(([id, l]) => (
                <Puce key={id} label={l} compte={comptes[id]} actif={filtreMembres === id} onPress={() => setFiltreMembres(id)} />
              ))}
            </View>
          ) : null}
          {!liste.length ? <Vide icone="people-outline" titre="Aucun membre" texte={q ? 'Aucun membre ne correspond à la recherche.' : 'Aucun membre dans cette catégorie.'} /> : liste.map((m, i) => (
            <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: i === liste.length - 1 ? 0 : 1, borderBottomColor: UI.line }}>
              <Avatar nom={nomComplet(m)} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink }} numberOfLines={1}>{nomComplet(m) || `Membre #${m.id}`}</Text>
                <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={2}>
                  {m.phone || 'Sans téléphone'}{a.configure ? ` · payé ${montant(m.paye)}` : ''}{m.dernier_paiement ? ` · le ${dateCourte(m.dernier_paiement)}` : ''}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 5 }}>
                <Pastille {...ADHESION[m.statut]} />
                {m.reste > 0 ? <Text style={{ fontFamily: F.b, fontSize: 12, color: STATUT.critique.fg }}>reste {montant(m.reste)}</Text> : null}
              </View>
              {a.configure && m.statut !== 'a_jour' ? (
                <Pressable onPress={() => ouvrirEncaissement(m)} hitSlop={6} style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
                  <SafeIcon IconComponent={Ionicons} name="cash-outline" size={17} color={UI.vert} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </Carte>

        <Carte>
          <EnTete icone="receipt-outline" titre="Historique des paiements" sousTitre={a.periode_active ? `Période ${a.periode_active}` : 'Aucune période ouverte'}
            droite={historique.length ? <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }}>{montant(a.total_encaisse)}</Text> : null} />
          {!historique.length ? <Vide icone="receipt-outline" titre="Aucun paiement enregistré" texte={a.configure ? 'Les reçus d’adhésion encaissés pour cette période apparaîtront ici.' : 'Les paiements seront possibles dès qu’une période d’adhésion sera ouverte.'} />
            : historique.map((p, i) => (
              <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: i === historique.length - 1 ? 0 : 1, borderBottomColor: UI.line }}>
                <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: STATUT.bon.bg, alignItems: 'center', justifyContent: 'center' }}>
                  <SafeIcon IconComponent={Ionicons} name="arrow-down-outline" size={16} color={STATUT.bon.fg} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink }}>{p.__tbl_ecom_user ? nomComplet(p.__tbl_ecom_user) : `Membre #${p.TblEcomUserId}`}</Text>
                  <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>Reçu n° {p.id} · {dateCourte(p.date_paiement || p.createdAt)}</Text>
                </View>
                <Text style={{ fontFamily: F.b, fontSize: 13.5, color: STATUT.bon.fg }}>+ {montant(p.montant)}</Text>
              </View>
            ))}
        </Carte>
      </View>
    )
  }

  // ---------- Filtre saison (commissions uniquement) ----------
  const renderFiltreSaison = () => (
    <Carte style={{ paddingVertical: 12 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.muted, marginRight: 2 }}>Saison</Text>
        {SAISONS.map((s) => <Puce key={s} label={s} actif={campagne === s} onPress={() => setCampagne(campagne === s ? null : s)} />)}
        <View style={{ width: 1, height: 22, backgroundColor: UI.line, marginHorizontal: 4 }} />
        <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.muted, marginRight: 2 }}>Année</Text>
        {ANNEES.map((y) => <Puce key={y} label={String(y)} actif={annee === y} onPress={() => setAnnee(annee === y ? null : y)} />)}
        {campagne || annee ? (
          <Pressable onPress={() => { setCampagne(null); setAnnee(null) }} style={{ paddingHorizontal: 6 }}>
            <Text style={{ fontFamily: F.m, fontSize: 12.5, color: STATUT.critique.fg }}>Réinitialiser</Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, marginTop: 8 }}>
        {campagne || annee ? `Approvisionnements filtrés : ${[campagne && `saison ${campagne}`, annee].filter(Boolean).join(' ')}. Les ventes ne sont pas rattachées à une saison.` : 'Tout l’historique. Le filtre s’applique aux approvisionnements ; les ventes ne sont pas rattachées à une saison.'}
      </Text>
    </Carte>
  )

  const ligneAppro = (d, i, n, droite) => (
    <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: i === n - 1 ? 0 : 1, borderBottomColor: UI.line }}>
      <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: UI.piste, alignItems: 'center', justifyContent: 'center' }}>
        <SafeIcon IconComponent={Ionicons} name="leaf-outline" size={16} color={UI.vert} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink }} numberOfLines={1}>{d.produit || `Approvisionnement #${d.id}`}</Text>
        <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={2}>
          {d.membre ? nomComplet(d.membre) : 'Producteur inconnu'} · {nombre(d.qte)} unités{d.prix_unitaire ? ` × ${montant(d.prix_unitaire, d.currency || 'CDF')}` : ' · prix non renseigné'}
          {d.campagne ? ` · saison ${d.campagne} ${d.annee || ''}` : ''} · {dateCourte(d.date)}
        </Text>
      </View>
      {droite}
    </View>
  )

  // ---------- Onglet Commission coopérative ----------
  const renderCommissionCoop = () => {
    const cc = data?.commissions_cooperative || {}
    const appro = cc.historique_approvisionnements || []
    const ventes = cc.historique_ventes || []
    const sansPrix = appro.filter((d) => !d.prix_unitaire).length
    const nonCalculees = appro.filter((d) => d.montant_commission_cooperative === null || d.montant_commission_cooperative === undefined).length
    const brutAppro = appro.reduce((s, d) => s + (Number(d.montant_brut) || 0), 0)
    const brutVentes = ventes.reduce((s, d) => s + (Number(d.montant_brut) || 0), 0)
    const tauxVente = Number(data?.profil?.taux_commission_vente) || 0
    return (
      <View style={{ gap: 14 }}>
        {renderFiltreSaison()}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Kpi icone="wallet-outline" label="Commission totale" valeur={montant(cc.cumul?.total)} detail="Approvisionnements + ventes" />
          <Kpi icone="leaf-outline" label="Sur approvisionnements" valeur={montant(cc.cumul?.approvisionnements)} detail={`${appro.length} entrée(s) · brut ${montant(brutAppro)}`} />
          <Kpi icone="cart-outline" label="Sur ventes" valeur={montant(cc.cumul?.ventes)} detail={`${ventes.length} commande(s) payée(s) · brut ${montant(brutVentes)}`} />
          <Kpi icone="pricetag-outline" label="Taux sur ventes" valeur={`${nombre(tauxVente, 2)} %`} detail={tauxVente > 0 ? 'Fixé dans la fiche coopérative' : 'Aucune commission sur les ventes'} ton={tauxVente > 0 ? undefined : 'attention'} />
        </View>
        {sansPrix || nonCalculees ? (
          <Alerte titre="Commissions incomplètes" texte={`${sansPrix ? `${sansPrix} approvisionnement(s) sur ${appro.length} sans prix unitaire` : ''}${sansPrix && nonCalculees ? ' et ' : ''}${nonCalculees ? `${nonCalculees} sans commission calculée` : ''} : leur valeur et leur commission ne sont pas comptées. Renseignez le prix à la validation qualité de l’approvisionnement.`} />
        ) : null}
        <View style={large ? { flexDirection: 'row', gap: 14, alignItems: 'flex-start' } : { gap: 14 }}>
          <Carte style={large ? { flex: 1.4 } : null}>
            <EnTete icone="leaf-outline" titre="Détail des approvisionnements" sousTitre={`${appro.length} entrée(s)`} />
            {!appro.length ? <Vide titre="Aucun approvisionnement" texte="Aucune entrée en stock pour ce filtre." />
              : appro.map((d, i) => ligneAppro(d, i, appro.length, (
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontFamily: F.b, fontSize: 13, color: d.montant_commission_cooperative == null ? UI.soft : UI.ink }}>{montantOu(d.montant_commission_cooperative, d.currency || 'CDF', '—')}</Text>
                  <Text style={{ fontFamily: F.r, fontSize: 11, color: UI.soft }}>{d.montant_brut ? `brut ${montant(d.montant_brut, d.currency || 'CDF')}` : 'non valorisé'}</Text>
                </View>
              )))}
          </Carte>
          <Carte style={large ? { flex: 1 } : null}>
            <EnTete icone="cart-outline" titre="Détail des ventes" sousTitre="Commandes payées" />
            {!ventes.length ? <Vide icone="cart-outline" titre="Aucune vente payée" texte={tauxVente > 0 ? 'Les commissions sur les commandes payées apparaîtront ici.' : 'Le taux de commission sur les ventes est de 0 % : aucune commission n’est prélevée.'} />
              : ventes.map((d, i) => (
                <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: i === ventes.length - 1 ? 0 : 1, borderBottomColor: UI.line }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink }}>Commande n° {d.id}</Text>
                    <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>Brut {montant(d.montant_brut)} · taux {nombre(d.taux_commission_applique || 0, 2)} % · {dateCourte(d.date)}</Text>
                  </View>
                  <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }}>{montantOu(d.montant_commission_cooperative, 'CDF', '—')}</Text>
                </View>
              ))}
          </Carte>
        </View>
      </View>
    )
  }

  // ---------- Onglet Commission KivuGreen ----------
  const renderCommissionKivugreen = () => {
    const ck = data?.commissions_kivugreen || {}
    const hist = ck.historique || []
    const cumul = ck.cumul || {}
    const compte = (s) => hist.filter((d) => d.statut_validation_kivugreen === s).length
    const aujourdhui = new Date().toISOString().slice(0, 10)
    const enRetard = hist.filter((d) => d.statut_validation_kivugreen !== 'payee' && d.date_limite_paiement && d.date_limite_paiement < aujourdhui).length
    const total = Object.values(cumul).reduce((s, v) => s + (Number(v) || 0), 0)
    return (
      <View style={{ gap: 14 }}>
        {renderFiltreSaison()}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Kpi icone="time-outline" label="En attente" valeur={montant(cumul.en_attente)} detail={`${compte('en_attente')} approvisionnement(s)`} ton="attention" />
          <Kpi icone="checkmark-outline" label="Validée" valeur={montant(cumul.validee)} detail={`${compte('validee')} à payer à KivuGreen`} ton="info" />
          <Kpi icone="checkmark-done-outline" label="Payée" valeur={montant(cumul.payee)} detail={`${compte('payee')} réglée(s)`} ton="bon" />
          <Kpi icone="alert-circle-outline" label="Délai dépassé" valeur={nombre(enRetard)} detail="Plus de 7 jours après la validation qualité" ton={enRetard ? 'critique' : undefined} />
        </View>
        {hist.some((d) => d.montant_commission_kivugreen == null) ? (
          <Alerte titre="Commissions non calculées" texte={`${hist.filter((d) => d.montant_commission_kivugreen == null).length} approvisionnement(s) sur ${hist.length} n’ont pas encore de commission KivuGreen calculée (prix non renseigné ou validation qualité non faite) : ils sont comptés mais à 0 CDF.`} />
        ) : null}
        <Carte>
          <EnTete icone="stats-chart-outline" titre="Répartition par statut" sousTitre={`Total ${montant(total)}`} />
          <BarreRepartition total={hist.length} segments={[
            { label: 'En attente', valeur: compte('en_attente'), couleur: '#F79009' },
            { label: 'Validée', valeur: compte('validee'), couleur: '#2E90FA' },
            { label: 'Payée', valeur: compte('payee'), couleur: '#079455' },
          ]} />
          <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, marginTop: 10 }}>La commission KivuGreen est due dans les 7 jours suivant la validation qualité de l’approvisionnement.</Text>
        </Carte>
        <Carte>
          <EnTete icone="receipt-outline" titre="Détail par approvisionnement" sousTitre={`${hist.length} entrée(s)`} />
          {!hist.length ? <Vide titre="Aucune commission" texte="Aucun approvisionnement pour ce filtre." />
            : hist.map((d, i) => {
              const retard = d.statut_validation_kivugreen !== 'payee' && d.date_limite_paiement && d.date_limite_paiement < aujourdhui
              const v = VALIDATION_KG[d.statut_validation_kivugreen] || VALIDATION_KG.en_attente
              return ligneAppro(d, i, hist.length, (
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={{ fontFamily: F.b, fontSize: 13, color: d.montant_commission_kivugreen == null ? UI.soft : UI.ink }}>{montantOu(d.montant_commission_kivugreen, d.currency || 'CDF', '—')}</Text>
                  <Pastille {...(retard ? { label: `Échue le ${dateCourte(d.date_limite_paiement)}`, ton: 'critique', icone: 'alert-circle-outline' } : v)} />
                  {!retard && d.date_limite_paiement && d.statut_validation_kivugreen !== 'payee' ? <Text style={{ fontFamily: F.r, fontSize: 11, color: UI.soft }}>avant le {dateCourte(d.date_limite_paiement)}</Text> : null}
                  {d.date_paiement_kivugreen ? <Text style={{ fontFamily: F.r, fontSize: 11, color: UI.soft }}>payée le {dateCourte(d.date_paiement_kivugreen)}</Text> : null}
                </View>
              ))
            })}
        </Carte>
      </View>
    )
  }

  // ---------- Onglet Ventes encaissées ----------
  const renderEncaissements = () => {
    const e = data?.encaissements?.[periodeEnc]
    if (!e) return null
    return (
      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {PERIODES_ENC.map(([id, l]) => <Puce key={id} label={l} actif={periodeEnc === id} onPress={() => setPeriodeEnc(id)} />)}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Kpi icone="trending-up-outline" label="Total encaissé" valeur={montant(e.total.montant_cdf)} detail={`${nombre(e.total.nombre)} vente${e.total.nombre > 1 ? 's' : ''}`} />
          <Kpi icone="phone-portrait-outline" label="Part Mobile Money" valeur={pctFr(e.mobile_money.pct)} detail={montant(e.mobile_money.montant_cdf)} />
          <Kpi icone="cash-outline" label="Part espèces" valeur={pctFr(e.cash.pct)} detail={montant(e.cash.montant_cdf)} />
        </View>
        <Carte>
          <EnTete icone="stats-chart-outline" titre="Répartition par mode de paiement" sousTitre="Montants en CDF ; les ventes en USD sont converties au taux du jour" />
          {!e.total.nombre ? <Vide icone="cash-outline" titre="Aucune vente encaissée sur cette période" texte="Les commandes payées en ligne et les ventes directes au comptoir apparaîtront ici." /> : (
            <>
              <View style={{ flexDirection: 'row', height: 12, borderRadius: 999, overflow: 'hidden', backgroundColor: UI.piste, gap: 2, marginBottom: 6 }}>
                {MODES_ENC.filter((m) => e.detail[m.cle].montant_cdf > 0).map((m) => <View key={m.cle} style={{ flex: e.detail[m.cle].montant_cdf, backgroundColor: m.couleur }} />)}
              </View>
              {MODES_ENC.map((m, i) => (
                <View key={m.cle} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: i === MODES_ENC.length - 1 ? 0 : 1, borderBottomColor: UI.line }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: m.couleur }} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink }}>{m.label}</Text>
                    <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{`${m.detail} · ${nombre(e.detail[m.cle].nombre)} vente${e.detail[m.cle].nombre > 1 ? 's' : ''}`}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.ink }}>{pctFr(e.detail[m.cle].pct)}</Text>
                    <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{montant(e.detail[m.cle].montant_cdf)}</Text>
                  </View>
                </View>
              ))}
            </>
          )}
        </Carte>
        <Alerte ton="info" titre="Pour votre dossier de crédit" texte="La banque voit cette répartition sur les 12 derniers mois. Une vente payée par Mobile Money rapporte plus de points qu’une vente en espèces, car l’opérateur en garde la trace." />
      </View>
    )
  }

  // ---------- Onglet Reversements ----------
  const renderReversements = () => {
    const r = recap?.recapitulatif || {}
    const hist = recap?.historique || []
    const devises = ['CDF', 'USD'].filter((dv) => r[dv] && (r[dv].total_ventes_encaissees || r[dv].total_deja_paye || r[dv].solde_restant))
    return (
      <View style={{ gap: 14 }}>
        <Alerte ton="info" icone="information-circle-outline" texte={`KivuGreen encaisse les ventes en ligne, retient sa commission et reverse le net à la coopérative. ${recap?.reversement_api_actif ? 'Les reversements automatiques (API) sont actifs.' : 'Les reversements sont faits manuellement par l’administration.'} Cet écran est en lecture seule.`} />
        {!devises.length ? (
          <Carte><Vide icone="wallet-outline" titre="Aucune vente encaissée par KivuGreen" texte="Dès qu’une vente en ligne sera payée, le net dû à la coopérative et les reversements apparaîtront ici, séparément en CDF et en USD." /></Carte>
        ) : (
          <View style={large ? { flexDirection: 'row', gap: 14, alignItems: 'flex-start' } : { gap: 14 }}>
            {devises.map((dv) => {
              const x = r[dv]
              const regle = pct(x.total_deja_paye, x.total_net_cooperative)
              return (
                <Carte key={dv} style={large ? { flex: 1 } : null}>
                  <EnTete icone="cash-outline" titre={`Compte en ${dv}`} droite={<Pastille label={x.solde_restant > 0 ? 'Solde dû' : 'Soldé'} ton={x.solde_restant > 0 ? 'attention' : 'bon'} />} />
                  <Ligne label="Ventes encaissées" valeur={montant(x.total_ventes_encaissees, dv)} />
                  <Ligne label="− Commission KivuGreen" valeur={montant(x.total_commission_kivugreen, dv)} />
                  <Ligne label="= Net dû à la coopérative" valeur={montant(x.total_net_cooperative, dv)} fort />
                  <Ligne label="Déjà reversé" valeur={montant(x.total_deja_paye, dv)} ton="bon" />
                  <Ligne label="Solde restant dû" valeur={montant(x.solde_restant, dv)} ton={x.solde_restant > 0 ? 'critique' : 'bon'} fort dernier />
                  <View style={{ height: 8, borderRadius: 999, backgroundColor: UI.piste, overflow: 'hidden', marginTop: 10 }}>
                    <View style={{ width: `${Math.min(100, regle)}%`, height: '100%', backgroundColor: UI.vert, borderRadius: 999 }} />
                  </View>
                  <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 6 }}>{regle} % du net déjà reversé</Text>
                </Carte>
              )
            })}
          </View>
        )}
        <Carte>
          <EnTete icone="swap-horizontal-outline" titre="Historique des reversements" sousTitre={`${hist.length} opération(s)`} />
          {!hist.length ? <Vide icone="swap-horizontal-outline" titre="Aucun reversement" texte="Aucun reversement n’a encore été effectué vers la coopérative." />
            : hist.map((h, i) => (
              <View key={h.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: i === hist.length - 1 ? 0 : 1, borderBottomColor: UI.line }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.ink }}>{montant(h.montant, h.currency)}</Text>
                  <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{MODE_REVERSEMENT[h.mode] || h.mode}{h.operateur ? ` · ${h.operateur}` : ''}{h.numero_transaction ? ` · réf. ${h.numero_transaction}` : ''}{h.createdAt ? ` · ${dateCourte(h.createdAt)}` : ''}</Text>
                </View>
                <Pastille {...(REVERSEMENT[h.statut] || { label: h.statut, ton: 'neutre' })} />
              </View>
            ))}
        </Carte>
      </View>
    )
  }

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Finance coopérative" subtitle="Adhésions, ventes, commissions et reversements" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} refreshControl={<RefreshControl refreshing={chargement} onRefresh={rafraichir} colors={[UI.vert]} />}>
        <View style={{ width: '100%', maxWidth: 1120, alignSelf: 'center', gap: 14 }}>
          {data?.profil ? (
            <View>
              <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink }}>{data.profil.cooperative}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 2 }}>{data.profil.sigle ? `${data.profil.sigle} · ` : ''}Montants en CDF{data.taux_change ? ` · 1 USD = ${nombre(data.taux_change)} CDF` : ''}</Text>
            </View>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, flexGrow: 1 }}>
            {ONGLETS.map((t) => {
              const actif = onglet === t.id
              return (
                <Pressable key={t.id} onPress={() => setOnglet(t.id)} style={{ flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 12, backgroundColor: actif ? UI.vert : UI.blanc, borderWidth: 1, borderColor: actif ? UI.vert : UI.line }}>
                  <SafeIcon IconComponent={Ionicons} name={t.icone} size={16} color={actif ? UI.blanc : UI.vert} />
                  <Text style={{ fontFamily: F.m, fontSize: 13, color: actif ? UI.blanc : UI.ink }}>{t.label}</Text>
                </Pressable>
              )
            })}
          </ScrollView>
          {erreur ? <Alerte ton="critique" icone="alert-circle-outline" titre="Chargement impossible" texte={erreur} /> : null}
          {chargement && !data ? <Loader /> : data ? (
            <>
              {onglet === 'adhesions' && renderAdhesions()}
              {onglet === 'encaissements' && renderEncaissements()}
              {onglet === 'commission_coop' && renderCommissionCoop()}
              {onglet === 'commission_kivugreen' && renderCommissionKivugreen()}
              {onglet === 'reversements' && renderReversements()}
            </>
          ) : null}
        </View>
      </ScrollView>
      <DialogBox ref={ref} isOverlayClickClose={false} />
    </View>
  )
}

export default FinanceCooperativeScreen
