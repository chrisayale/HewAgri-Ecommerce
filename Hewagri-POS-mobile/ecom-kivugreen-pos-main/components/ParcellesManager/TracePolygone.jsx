import * as React from 'react'
import { View, Text, TouchableOpacity, StyleSheet, Modal, ScrollView, Alert, Platform, ActivityIndicator } from 'react-native'
import Svg, { Polygon, Polyline, Circle, Line } from 'react-native-svg'
import * as Location from 'expo-location'
import { SafeIcon, Ionicons } from '../Icon/Icon'
import { Colors, Typography, Spacing, BorderRadius } from '../../assets/styles/Styles'
import {
  distanceM, formatHa, formatM, projeter, resumerReleve, PAS_MIN_M, PRECISION_FIABLE_M, PRECISION_MAX_AUTO_M,
} from './geometrie'

/**
 * Relevé du contour réel d'une parcelle : l'agent marche le long des limites,
 * le téléphone enregistre un point tous les quelques mètres (ou à chaque
 * angle, en mode « angles »). La surface en hectares est calculée en direct ;
 * le serveur la recalcule à l'enregistrement (helper.parcellesgeo.ts).
 *
 * Fonctionne sans connexion : aucun fond de carte, le tracé est dessiné en SVG.
 */

const VERT = '#048343'
const ORANGE = '#F57C00'
const ROUGE = '#D32F2F'
const couleurPrecision = (m) => (m == null ? Colors.text.tertiary : m <= 5 ? VERT : m <= PRECISION_FIABLE_M ? ORANGE : ROUGE)
const libellePrecision = (m) => (m == null ? 'Recherche du signal GPS…' : m <= 5 ? 'Excellente' : m <= PRECISION_FIABLE_M ? 'Correcte' : 'Faible : attendez ou sortez à découvert')

/** Dessin du contour (aussi utilisé en aperçu dans la carte parcelle). */
export const ApercuContour = ({ points, position, largeur = 300, hauteur = 220, ferme = true, fond = '#F1F8F4' }) => {
  const sommets = (points || []).map((p) => [p[0], p[1]])
  const extra = position ? [[position.lat, position.lng]] : []
  const { pts, extra: ex } = projeter(sommets, largeur, hauteur, 16, extra)
  const chaine = pts.map((p) => p.join(',')).join(' ')
  return (
    <Svg width={largeur} height={hauteur} style={{ backgroundColor: fond, borderRadius: 12 }}>
      {/* quadrillage léger */}
      {[1, 2, 3].map((i) => <Line key={`h${i}`} x1={0} x2={largeur} y1={(hauteur / 4) * i} y2={(hauteur / 4) * i} stroke="#DDEBE2" strokeWidth={1} />)}
      {[1, 2, 3].map((i) => <Line key={`v${i}`} y1={0} y2={hauteur} x1={(largeur / 4) * i} x2={(largeur / 4) * i} stroke="#DDEBE2" strokeWidth={1} />)}
      {pts.length >= 3 && ferme && <Polygon points={chaine} fill="rgba(4,131,67,0.22)" stroke={VERT} strokeWidth={2.5} strokeLinejoin="round" />}
      {pts.length >= 2 && !ferme && <Polyline points={chaine} fill="none" stroke={VERT} strokeWidth={2.5} strokeLinejoin="round" />}
      {/* retour vers le départ, en pointillés */}
      {pts.length >= 2 && !ferme && <Line x1={pts[pts.length - 1][0]} y1={pts[pts.length - 1][1]} x2={pts[0][0]} y2={pts[0][1]} stroke={VERT} strokeWidth={1.5} strokeDasharray="5,5" />}
      {pts.map((p, i) => <Circle key={i} cx={p[0]} cy={p[1]} r={i === 0 ? 6 : 2.5} fill={i === 0 ? '#FFFFFF' : VERT} stroke={VERT} strokeWidth={i === 0 ? 3 : 0} />)}
      {ex[0] && <Circle cx={ex[0][0]} cy={ex[0][1]} r={7} fill="#1E88E5" stroke="#FFFFFF" strokeWidth={3} />}
    </Svg>
  )
}

const Chiffre = ({ label, valeur, couleur }) => (
  <View style={styles.chiffre}>
    <Text style={styles.chiffreLabel}>{label}</Text>
    <Text style={[styles.chiffreValeur, couleur && { color: couleur }]} numberOfLines={1}>{valeur}</Text>
  </View>
)

export const TracePolygone = ({ visible, onFermer, onTermine, titre = 'Mesurer la parcelle' }) => {
  const [points, setPoints] = React.useState([]) // [lat, lng, précision]
  const [position, setPosition] = React.useState(null) // { lat, lng, acc }
  const [mode, setMode] = React.useState('marche') // 'marche' | 'angles'
  const [enCours, setEnCours] = React.useState(false)
  const [erreur, setErreur] = React.useState(null)
  const [debut, setDebut] = React.useState(null)
  const abonnement = React.useRef(null)
  const etat = React.useRef({ enCours: false, mode: 'marche' })
  etat.current = { enCours, mode }

  const arreterSuivi = React.useCallback(() => {
    try { abonnement.current?.remove?.() } catch (e) { /* déjà arrêté */ }
    abonnement.current = null
  }, [])

  // Suivi continu de la position dès l'ouverture : position, précision et,
  // en mode « marche » démarré, enregistrement automatique des points.
  React.useEffect(() => {
    if (!visible) { arreterSuivi(); return }
    let annule = false
    setPoints([]); setPosition(null); setEnCours(false); setErreur(null); setDebut(null)
    ;(async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync()
        if (status !== 'granted') { setErreur("L'accès à la position est refusé. Autorisez la localisation pour mesurer la parcelle."); return }
        if (annule) return
        abonnement.current = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 1 },
          (loc) => {
            const { latitude, longitude, accuracy } = loc.coords
            const acc = accuracy != null ? Math.round(accuracy * 10) / 10 : null
            setPosition({ lat: latitude, lng: longitude, acc })
            const { enCours: actif, mode: m } = etat.current
            if (!actif || m !== 'marche' || acc == null || acc > PRECISION_MAX_AUTO_M) return
            setPoints((prev) => {
              const dernier = prev[prev.length - 1]
              if (dernier && distanceM(dernier, [latitude, longitude]) < Math.max(PAS_MIN_M, acc / 2)) return prev
              return [...prev, [latitude, longitude, acc]]
            })
          }
        )
      } catch (e) {
        setErreur('GPS indisponible. Activez la localisation du téléphone puis réessayez.')
      }
    })()
    return () => { annule = true; arreterSuivi() }
  }, [visible, arreterSuivi])

  const r = resumerReleve(points)
  const versDepart = points.length >= 2 && position ? distanceM([position.lat, position.lng], points[0]) : null
  const peutTerminer = points.length >= 3 && r.surface_ha > 0.001 && !r.croise

  const demarrer = () => {
    if (!position) return Alert.alert('GPS', 'Attendez que la position soit trouvée.')
    if (!debut) setDebut(new Date().toISOString())
    if (mode === 'marche' && !points.length && position.acc != null && position.acc <= PRECISION_MAX_AUTO_M) {
      setPoints([[position.lat, position.lng, position.acc]])
    }
    setEnCours(true)
  }
  const marquerAngle = () => {
    if (!position) return
    if (position.acc != null && position.acc > 30) {
      return Alert.alert('Signal GPS faible', `Précision actuelle : ${Math.round(position.acc)} m. Attendez quelques secondes pour un point plus précis.`)
    }
    if (!debut) setDebut(new Date().toISOString())
    setPoints((prev) => [...prev, [position.lat, position.lng, position.acc]])
  }
  const annulerDernier = () => setPoints((prev) => prev.slice(0, -1))
  const recommencer = () => {
    const faire = () => { setPoints([]); setEnCours(false); setDebut(null) }
    if (Platform.OS === 'web') return faire()
    Alert.alert('Recommencer la mesure', 'Tous les points relevés seront effacés.', [{ text: 'Annuler', style: 'cancel' }, { text: 'Recommencer', style: 'destructive', onPress: faire }])
  }
  const terminer = () => {
    if (!peutTerminer) return
    setEnCours(false)
    onTermine?.({
      points: points.map((p) => [Number(p[0].toFixed(7)), Number(p[1].toFixed(7)), p[2]]),
      surface_ha: r.surface_ha,
      perimetre_m: r.perimetre_m,
      nb_points: r.nb_points,
      precision_moy: r.precision_moy,
      fiable: r.fiable,
      captured_at: debut || new Date().toISOString(),
    })
  }
  const fermer = () => {
    if (!points.length) return onFermer?.()
    if (Platform.OS === 'web') return onFermer?.()
    Alert.alert('Abandonner la mesure ?', `${points.length} point(s) relevé(s) seront perdus.`, [{ text: 'Continuer la mesure', style: 'cancel' }, { text: 'Abandonner', style: 'destructive', onPress: onFermer }])
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={fermer} presentationStyle="fullScreen">
      <View style={styles.ecran}>
        <View style={styles.entete}>
          <TouchableOpacity onPress={fermer} style={styles.iconeBtn} accessibilityLabel="Fermer"><SafeIcon IconComponent={Ionicons} name="close" size={24} color={Colors.text.primary} /></TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.titre}>{titre}</Text>
            <Text style={styles.sousTitre}>Faites le tour de la parcelle en suivant ses limites</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.contenu}>
          {erreur ? (
            <View style={styles.alerte}><SafeIcon IconComponent={Ionicons} name="warning-outline" size={18} color={ROUGE} /><Text style={styles.alerteTexte}>{erreur}</Text></View>
          ) : (
            <View style={[styles.gps, { borderColor: couleurPrecision(position?.acc) }]}>
              {position ? <View style={[styles.pastille, { backgroundColor: couleurPrecision(position.acc) }]} /> : <ActivityIndicator size="small" color={VERT} />}
              <View style={{ flex: 1 }}>
                <Text style={styles.gpsTitre}>Signal GPS : {libellePrecision(position?.acc)}</Text>
                <Text style={styles.gpsTexte}>{position ? `Précision ± ${Math.round(position.acc ?? 0)} m · ${position.lat.toFixed(6)}, ${position.lng.toFixed(6)}` : 'Restez à découvert, loin des grands arbres et des toits.'}</Text>
              </View>
            </View>
          )}

          {/* Mode de relevé */}
          <View style={styles.modes}>
            {[{ id: 'marche', icone: 'walk-outline', t: 'En marchant', d: 'un point tous les 3 m' }, { id: 'angles', icone: 'flag-outline', t: 'Aux angles', d: 'un point par coin' }].map((m) => (
              <TouchableOpacity key={m.id} onPress={() => !enCours && setMode(m.id)} disabled={enCours} style={[styles.mode, mode === m.id && styles.modeActif, enCours && mode !== m.id && { opacity: 0.4 }]}>
                <SafeIcon IconComponent={Ionicons} name={m.icone} size={18} color={mode === m.id ? '#FFFFFF' : VERT} />
                <View><Text style={[styles.modeTitre, mode === m.id && { color: '#FFFFFF' }]}>{m.t}</Text><Text style={[styles.modeTexte, mode === m.id && { color: '#E8F5E9' }]}>{m.d}</Text></View>
              </TouchableOpacity>
            ))}
          </View>

          {/* Dessin */}
          <View style={styles.dessin}>
            {points.length ? (
              <ApercuContour points={points} position={position} largeur={320} hauteur={240} ferme={!enCours && points.length >= 3} />
            ) : (
              <View style={styles.vide}>
                <SafeIcon IconComponent={Ionicons} name="footsteps-outline" size={34} color={VERT} />
                <Text style={styles.videTitre}>Placez-vous à un angle de la parcelle</Text>
                <Text style={styles.videTexte}>{mode === 'marche' ? 'Appuyez sur « Démarrer », marchez le long de la limite jusqu\'à revenir au point de départ, puis « Terminer ».' : 'À chaque angle, appuyez sur « Marquer cet angle ». Revenez au premier angle puis « Terminer ».'}</Text>
              </View>
            )}
          </View>

          {/* Chiffres en direct */}
          <View style={styles.chiffres}>
            <Chiffre label="Surface" valeur={points.length >= 3 ? formatHa(r.surface_ha) : '—'} couleur={VERT} />
            <Chiffre label="Périmètre" valeur={points.length >= 2 ? formatM(r.perimetre_m) : '—'} />
            <Chiffre label="Points" valeur={String(points.length)} />
            <Chiffre label="Précision moy." valeur={r.precision_moy != null ? `± ${Math.round(r.precision_moy)} m` : '—'} couleur={couleurPrecision(r.precision_moy)} />
          </View>
          {versDepart != null && (
            <Text style={[styles.info, versDepart <= 10 && { color: VERT, fontFamily: Typography.fontFamily.bold }]}>
              {versDepart <= 10 ? '✓ Vous êtes revenu au point de départ : vous pouvez terminer.' : `Point de départ à ${formatM(versDepart)}.`}
            </Text>
          )}
          {r.croise && <Text style={[styles.info, { color: ROUGE }]}>Le tracé se croise : annulez les derniers points ou recommencez dans un seul sens.</Text>}
          {points.length >= 3 && !r.fiable && <Text style={[styles.info, { color: ORANGE }]}>Précision moyenne faible (plus de {PRECISION_FIABLE_M} m) : la surface sera signalée comme peu fiable.</Text>}
        </ScrollView>

        {/* Commandes */}
        <View style={styles.pied}>
          <View style={styles.ligne}>
            <TouchableOpacity onPress={annulerDernier} disabled={!points.length} style={[styles.secondaire, !points.length && styles.inactif]}>
              <SafeIcon IconComponent={Ionicons} name="arrow-undo-outline" size={16} color={VERT} /><Text style={styles.secondaireTexte}>Dernier point</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={recommencer} disabled={!points.length} style={[styles.secondaire, !points.length && styles.inactif]}>
              <SafeIcon IconComponent={Ionicons} name="refresh-outline" size={16} color={VERT} /><Text style={styles.secondaireTexte}>Recommencer</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.ligne}>
            {mode === 'marche' ? (
              <TouchableOpacity onPress={enCours ? () => setEnCours(false) : demarrer} disabled={!!erreur} style={[styles.principal, { backgroundColor: enCours ? ORANGE : VERT }, erreur && styles.inactif]}>
                <SafeIcon IconComponent={Ionicons} name={enCours ? 'pause' : 'play'} size={18} color="#FFFFFF" />
                <Text style={styles.principalTexte}>{enCours ? 'Pause' : points.length ? 'Reprendre' : 'Démarrer'}</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity onPress={marquerAngle} disabled={!position} style={[styles.principal, !position && styles.inactif]}>
                <SafeIcon IconComponent={Ionicons} name="flag" size={18} color="#FFFFFF" /><Text style={styles.principalTexte}>Marquer cet angle</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={terminer} disabled={!peutTerminer} style={[styles.principal, styles.terminer, !peutTerminer && styles.inactif]}>
              <SafeIcon IconComponent={Ionicons} name="checkmark" size={18} color="#FFFFFF" /><Text style={styles.principalTexte}>Terminer</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: '#F6F8F7' },
  entete: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.md, paddingTop: Spacing.lg, paddingBottom: Spacing.sm, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: Colors.border.light },
  iconeBtn: { padding: Spacing.xs },
  titre: { fontFamily: Typography.fontFamily.bold, fontSize: Typography.fontSize.lg, color: Colors.text.primary },
  sousTitre: { fontFamily: Typography.fontFamily.regular, fontSize: Typography.fontSize.xs, color: Colors.text.tertiary },
  contenu: { padding: Spacing.md, gap: Spacing.md },
  alerte: { flexDirection: 'row', gap: Spacing.sm, padding: Spacing.md, borderRadius: BorderRadius.md, backgroundColor: '#FDECEA' },
  alerteTexte: { flex: 1, fontFamily: Typography.fontFamily.medium, fontSize: Typography.fontSize.sm, color: ROUGE },
  gps: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md, borderRadius: BorderRadius.md, backgroundColor: '#FFFFFF', borderWidth: 1.5 },
  pastille: { width: 12, height: 12, borderRadius: 6 },
  gpsTitre: { fontFamily: Typography.fontFamily.bold, fontSize: Typography.fontSize.sm, color: Colors.text.primary },
  gpsTexte: { fontFamily: Typography.fontFamily.regular, fontSize: Typography.fontSize.xs, color: Colors.text.tertiary, marginTop: 2 },
  modes: { flexDirection: 'row', gap: Spacing.sm },
  mode: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.sm, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: '#A5D6A7', backgroundColor: '#FFFFFF' },
  modeActif: { backgroundColor: VERT, borderColor: VERT },
  modeTitre: { fontFamily: Typography.fontFamily.bold, fontSize: Typography.fontSize.sm, color: Colors.text.primary },
  modeTexte: { fontFamily: Typography.fontFamily.regular, fontSize: 11, color: Colors.text.tertiary },
  dessin: { alignItems: 'center', padding: Spacing.sm, borderRadius: BorderRadius.lg, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: Colors.border.light },
  vide: { height: 240, width: '100%', alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.lg, gap: Spacing.sm },
  videTitre: { fontFamily: Typography.fontFamily.bold, fontSize: Typography.fontSize.md, color: Colors.text.primary, textAlign: 'center' },
  videTexte: { fontFamily: Typography.fontFamily.regular, fontSize: Typography.fontSize.sm, color: Colors.text.tertiary, textAlign: 'center' },
  chiffres: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  chiffre: { flexGrow: 1, flexBasis: '45%', padding: Spacing.sm, borderRadius: BorderRadius.md, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: Colors.border.light },
  chiffreLabel: { fontFamily: Typography.fontFamily.regular, fontSize: 11, color: Colors.text.tertiary },
  chiffreValeur: { fontFamily: Typography.fontFamily.bold, fontSize: Typography.fontSize.xl, color: Colors.text.primary, marginTop: 2 },
  info: { fontFamily: Typography.fontFamily.medium, fontSize: Typography.fontSize.sm, color: Colors.text.secondary, textAlign: 'center' },
  pied: { padding: Spacing.md, gap: Spacing.sm, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: Colors.border.light },
  ligne: { flexDirection: 'row', gap: Spacing.sm },
  principal: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.xs, paddingVertical: 14, borderRadius: BorderRadius.button, backgroundColor: VERT },
  terminer: { backgroundColor: '#1B5E20' },
  principalTexte: { fontFamily: Typography.fontFamily.bold, fontSize: Typography.fontSize.md, color: '#FFFFFF' },
  secondaire: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.xs, paddingVertical: 10, borderRadius: BorderRadius.button, borderWidth: 1, borderColor: '#A5D6A7', backgroundColor: '#F1F8F4' },
  secondaireTexte: { fontFamily: Typography.fontFamily.medium, fontSize: Typography.fontSize.sm, color: VERT },
  inactif: { opacity: 0.4 },
})

export default TracePolygone
