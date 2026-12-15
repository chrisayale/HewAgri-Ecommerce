import * as React from 'react'
import { View, Text } from 'react-native'
import { SafeIcon, Ionicons } from '../../components/Icon/Icon'
import { UI, F, ombre, STATUT, initiales } from '../Credits/creditUI'

// Composants partagés par les deux étapes de l'approvisionnement
// (Appro.jsx : choix du producteur, Approvisionnnement.jsx : saisie).

export const debutMois = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) }
export const unite = (h) => h.__tbl_ecom_unitesmesure?.unity || 'unité'

export const Carte = ({ children, style }) => (
  <View style={[{ backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, padding: 16 }, ombre, style]}>{children}</View>
)
export const EnTete = ({ icone, titre, sousTitre, droite }) => (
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
export const Kpi = ({ icone, valeur, label, detail }) => (
  <View style={[{ flexGrow: 1, flexBasis: '22%', minWidth: 150, backgroundColor: UI.blanc, borderRadius: 14, borderWidth: 1, borderColor: UI.line, padding: 14 }, ombre]}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
      <SafeIcon IconComponent={Ionicons} name={icone} size={15} color={UI.vert} />
      <Text style={{ fontFamily: F.m, fontSize: 12, color: UI.muted }} numberOfLines={1}>{label}</Text>
    </View>
    <Text style={{ fontFamily: F.b, fontSize: 19, color: UI.ink }} numberOfLines={1}>{valeur}</Text>
    {detail ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, marginTop: 3 }} numberOfLines={2}>{detail}</Text> : null}
  </View>
)
export const Alerte = ({ ton = 'attention', icone = 'information-circle-outline', titre, texte, action }) => (
  <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 14, backgroundColor: STATUT[ton].bg }}>
    <SafeIcon IconComponent={Ionicons} name={icone} size={18} color={STATUT[ton].fg} />
    <View style={{ flex: 1 }}>
      {titre ? <Text style={{ fontFamily: F.b, fontSize: 13, color: STATUT[ton].fg }}>{titre}</Text> : null}
      <Text style={{ fontFamily: F.r, fontSize: 12.5, color: STATUT[ton].fg, marginTop: titre ? 2 : 0, lineHeight: 18 }}>{texte}</Text>
      {action}
    </View>
  </View>
)
export const Avatar = ({ nom, taille = 38 }) => (
  <View style={{ width: taille, height: taille, borderRadius: taille / 2, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ fontFamily: F.b, fontSize: taille * 0.34, color: UI.vert }}>{initiales(nom)}</Text>
  </View>
)
export const Etapes = ({ courante, compact }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
    {['Producteur', 'Produits & quantités', 'Validation & reçu'].map((l, i) => {
      const fait = i < courante, actif = i === courante
      return (
        <React.Fragment key={l}>
          {i > 0 ? <View style={{ flex: 1, height: 2, borderRadius: 1, backgroundColor: fait || actif ? UI.vert : UI.line }} /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: actif || fait ? UI.vert : UI.piste }}>
              <Text style={{ fontFamily: F.b, fontSize: 11, color: actif || fait ? UI.blanc : UI.muted }}>{i + 1}</Text>
            </View>
            {!compact || actif ? <Text style={{ fontFamily: actif ? F.b : F.m, fontSize: 12, color: actif ? UI.ink : UI.muted }} numberOfLines={1}>{l}</Text> : null}
          </View>
        </React.Fragment>
      )
    })}
  </View>
)

