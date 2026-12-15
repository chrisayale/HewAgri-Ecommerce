import * as React from 'react'
import { View, Text, Pressable, Platform } from 'react-native'
import { SafeIcon, Ionicons } from '../Icon/Icon'
import { useNouvellesCommandes, fermerArrivee } from '../../services/nouvellesCommandes'

// Bannière affichée au-dessus de l'application à l'arrivée d'une commande
// payée (voir services/nouvellesCommandes.js). Disparaît après 15 s.
const UI = { vert: '#048343', ink: '#17251D', muted: '#5F6B66', blanc: '#FFFFFF', vertPale: '#E9F6EF' }
const F = { r: 'mons-a', m: 'mons-m', b: 'mons' }
const montant = (n, d) => `${Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: d === 'USD' ? 2 : 0 })} ${d}`

export const BanniereNouvelleCommande = ({ onVoir }) => {
  const { arrivee } = useNouvellesCommandes()
  React.useEffect(() => {
    if (!arrivee) return undefined
    const t = globalThis.setTimeout(fermerArrivee, 15000)
    return () => globalThis.clearTimeout(t)
  }, [arrivee])
  if (!arrivee) return null
  const cmds = arrivee.commandes
  const c = cmds[0]
  const plusieurs = cmds.length > 1
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: Platform.OS === 'web' ? 12 : 44, left: 0, right: 0, alignItems: 'center', zIndex: 1000, paddingHorizontal: 12 }}>
      <View style={{ width: '100%', maxWidth: 520, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: UI.blanc, borderLeftWidth: 4, borderLeftColor: UI.vert, ...(Platform.OS === 'web' ? { boxShadow: '0 10px 30px rgba(16,40,28,0.18)' } : { elevation: 8 }) }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
          <SafeIcon IconComponent={Ionicons} name="cart" size={20} color={UI.vert} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.ink }}>{plusieurs ? `${cmds.length} nouvelles commandes payées` : 'Nouvelle commande payée'}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 1 }} numberOfLines={2}>
            {plusieurs
              ? `Total ${montant(cmds.reduce((s, x) => s + x.total, 0), c.devise)} · ${cmds.map((x) => x.client).filter((v, i, a) => a.indexOf(v) === i).join(', ')}`
              : `${c.client} · ${c.produits.join(', ')} · ${montant(c.total, c.devise)}${c.livraison ? ` · ${c.livraison}` : ''}`}
          </Text>
        </View>
        <Pressable onPress={() => { fermerArrivee(); onVoir?.() }} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: UI.vert }}>
          <Text style={{ fontFamily: F.b, fontSize: 12, color: UI.blanc }}>Voir</Text>
        </Pressable>
        <Pressable onPress={fermerArrivee} hitSlop={10}>
          <SafeIcon IconComponent={Ionicons} name="close" size={18} color={UI.muted} />
        </Pressable>
      </View>
    </View>
  )
}

export const PastilleCompteur = ({ n }) => (n > 0 ? (
  <View style={{ position: 'absolute', top: -4, right: -10, minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, backgroundColor: '#D92D20', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' }}>
    <Text style={{ fontFamily: F.b, fontSize: 10, color: '#FFFFFF' }}>{n > 99 ? '99+' : n}</Text>
  </View>
) : null)
