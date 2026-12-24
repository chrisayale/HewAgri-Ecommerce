import * as React from 'react'
import { View, Text, TextInput, Pressable, ActivityIndicator, Platform } from 'react-native'
import { SafeIcon, Ionicons } from '../../components/Icon/Icon'
import { onRunExternalRQST } from '../../services/communications'
import { formatHa } from '../../components/ParcellesManager/geometrie'
import { UI, F, STATUT, nombre } from '../Credits/creditUI'
import { Alerte } from './approUI'

// Origine d'un produit livré : une ou plusieurs parcelles du membre. Une même
// parcelle peut être choisie pour plusieurs produits. La répartition est
// recalculée et contrôlée par le serveur (helper.productionparcelles.ts).

const isWeb = Platform.OS === 'web'
const nombreSaisi = (v) => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : NaN }
const centimes = (n) => Math.round(n * 100)

/** « M42-PAR-001 » → « PAR-001 » (le préfixe du membre n'aide pas l'agent). */
export const codeCourt = (code) => String(code || 'Parcelle').replace(/^M\d+-/, '')
export const culture = (p) => (p?.culture === 'autre' && p?.culture_libre) || p?.culture_libre || p?.culture || null
const STATUTS = { en_jachere: 'en jachère', abandonnee: 'abandonnée', vendue: 'vendue' }

/** Même calcul que repartirAuProrata() côté serveur. */
export const repartirAuProrata = (qte, surfaces) => {
  const connues = surfaces.every((s) => Number(s) > 0)
  const poids = surfaces.map((s) => (connues ? Number(s) : 1))
  const total = poids.reduce((a, b) => a + b, 0)
  let cumul = 0, attribue = 0
  return poids.map((p, i) => {
    cumul += p
    const jusquIci = i === poids.length - 1 ? centimes(qte) : Math.round((centimes(qte) * cumul) / total)
    const part = jusquIci - attribue
    attribue = jusquIci
    return part / 100
  })
}

/** origine = { ids: [], mode: 'estimee' | 'saisie', qtes: { [id]: texte } } */
export const ORIGINE_VIDE = () => ({ ids: [], mode: 'estimee', qtes: {} })

/** Quantités par parcelle, et message d'erreur s'il manque quelque chose. */
export const calculerOrigine = (origine, parcelles, qte) => {
  const choisies = origine.ids.map((id) => parcelles.find((p) => Number(p.id) === id)).filter(Boolean)
  if (!choisies.length) return { erreur: 'Choisissez la ou les parcelles d’où vient ce produit.', lignes: [] }
  const ligne = (p, q, repartition) => ({ id_parcelle: Number(p.id), code_parcelle: p.code_parcelle, qte: q, repartition })
  if (!(qte > 0)) return { erreur: null, lignes: choisies.map((p) => ligne(p, 0, 'estimee')) }
  if (choisies.length === 1) return { erreur: null, lignes: [ligne(choisies[0], qte, 'saisie')] }
  if (origine.mode !== 'saisie') {
    const parts = repartirAuProrata(qte, choisies.map((p) => p.superficie_ha))
    return { erreur: null, lignes: choisies.map((p, i) => ligne(p, parts[i], 'estimee')) }
  }
  const qtes = choisies.map((p) => nombreSaisi(origine.qtes[p.id]))
  const lignes = choisies.map((p, i) => ligne(p, qtes[i] > 0 ? qtes[i] : 0, 'saisie'))
  if (qtes.some((q) => !(q > 0))) return { erreur: 'Indiquez la quantité de chaque parcelle choisie.', lignes }
  const ecart = centimes(qte) - qtes.reduce((s, q) => s + centimes(q), 0)
  if (ecart) return { erreur: `${ecart > 0 ? 'Il reste' : 'Il y a en trop'} ${nombre(Math.abs(ecart) / 100, 2)} à répartir entre les parcelles.`, lignes }
  return { erreur: null, lignes }
}

/** Champ envoyé au serveur : sans quantité quand elle est estimée. */
export const origineVersServeur = (lignes) => lignes.map((l) => (l.repartition === 'estimee' ? { id_parcelle: l.id_parcelle } : { id_parcelle: l.id_parcelle, qte: l.qte }))
export const texteOrigine = (lignes, unity = '') => (lignes || []).map((l) => (lignes.length === 1 ? codeCourt(l.code_parcelle) : `${codeCourt(l.code_parcelle)} : ${l.repartition === 'estimee' ? '≈ ' : ''}${nombre(l.qte, 2)} ${unity}`.trim())).join(' · ')

const styleChamp = { borderWidth: 1, borderColor: UI.champ, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 11, fontFamily: F.m, fontSize: 14, color: UI.ink, backgroundColor: UI.blanc, minWidth: 0, ...(isWeb ? { outlineStyle: 'none' } : {}) }

/** Ajout rapide d'une parcelle (surface déclarée) sans quitter la livraison. */
const NouvelleParcelle = ({ idMembre, parcelles, onCree, onAnnuler }) => {
  const [f, setF] = React.useState({ ha: '', culture: '', adresse: '' })
  const [envoi, setEnvoi] = React.useState(false)
  const [erreur, setErreur] = React.useState(null)
  const creer = () => {
    const ha = nombreSaisi(f.ha)
    if (!(ha > 0)) return setErreur('Indiquez la surface en hectares (ex. 0,5).')
    const rang = parcelles.reduce((m, p) => Math.max(m, Number(String(p.code_parcelle || '').match(/PAR-(\d+)$/)?.[1]) || 0), 0) + 1
    setEnvoi(true)
    setErreur(null)
    onRunExternalRQST({
      method: 'POST', url: '/parcelles/add',
      data: {
        id_user: Number(idMembre), code_parcelle: `PAR-${String(rang).padStart(3, '0')}`, superficie_ha: ha, adresse: f.adresse.trim() || undefined,
        ...(f.culture.trim() ? { culture: 'autre', culture_libre: f.culture.trim() } : {}),
      },
    }, (err, done) => {
      setEnvoi(false)
      if (done && (done.status === 201 || done.status === 200) && done.data?.id) onCree(done.data)
      else setErreur((typeof err?.data?.data === 'string' && err.data.data) || 'La parcelle n’a pas pu être enregistrée. Vérifiez la connexion et réessayez.')
    })
  }
  return (
    <View style={{ marginTop: 10, padding: 12, borderRadius: 12, backgroundColor: UI.piste, gap: 8 }}>
      <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }}>Nouvelle parcelle du membre</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={f.ha} onChangeText={(t) => setF((x) => ({ ...x, ha: t.replace(/[^0-9.,]/g, '') }))} keyboardType="decimal-pad" placeholder="Surface (ha) *" placeholderTextColor={UI.soft} style={[styleChamp, { flex: 1 }]} />
        <TextInput value={f.culture} onChangeText={(t) => setF((x) => ({ ...x, culture: t }))} maxLength={80} placeholder="Culture principale" placeholderTextColor={UI.soft} style={[styleChamp, { flex: 1.4 }]} />
      </View>
      <TextInput value={f.adresse} onChangeText={(t) => setF((x) => ({ ...x, adresse: t }))} maxLength={200} placeholder="Lieu ou repère (facultatif)" placeholderTextColor={UI.soft} style={styleChamp} />
      <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>Surface déclarée par l’agriculteur, non mesurée au GPS.</Text>
      {erreur ? <Text style={{ fontFamily: F.r, fontSize: 12, color: STATUT.critique.fg }}>{erreur}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={onAnnuler} disabled={envoi} style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: UI.champ, backgroundColor: UI.blanc }}>
          <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink }}>Annuler</Text>
        </Pressable>
        <Pressable onPress={creer} disabled={envoi} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: 10, backgroundColor: UI.vert }}>
          {envoi ? <ActivityIndicator color={UI.blanc} size="small" /> : <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.blanc }}>Enregistrer la parcelle</Text>}
        </Pressable>
      </View>
    </View>
  )
}

/**
 * etat : 'chargement' | 'pret' | 'erreur' ; utilisees : { [id_parcelle]: [produits
 * déjà dans la liste] } pour montrer qu'une parcelle donne plusieurs produits.
 */
export const ParcellesOrigine = ({ etat, parcelles, origine, onChange, qte, unity, idMembre, onRecharger, onParcelleCreee, utilisees = {}, erreur }) => {
  const [ajout, setAjout] = React.useState(false)
  if (etat === 'chargement') return <View style={{ paddingVertical: 14 }}><ActivityIndicator color={UI.vert} /></View>
  if (etat === 'erreur') return (
    <View style={{ gap: 8 }}>
      <Alerte ton="critique" texte="Les parcelles du membre n’ont pas pu être chargées." />
      <Pressable onPress={onRecharger} style={{ alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: UI.champ }}>
        <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink }}>Réessayer</Text>
      </Pressable>
    </View>
  )
  const { lignes } = calculerOrigine(origine, parcelles, qte)
  const basculer = (id) => onChange({ ...origine, ids: origine.ids.includes(id) ? origine.ids.filter((x) => x !== id) : [...origine.ids, id] })
  const passerEnSaisie = () => onChange({ ...origine, mode: 'saisie', qtes: Object.fromEntries(lignes.map((l) => [l.id_parcelle, l.qte > 0 ? String(l.qte) : ''])) })
  const plusieurs = origine.ids.length > 1

  return (
    <View>
      {!parcelles.length && !ajout ? <Alerte ton="attention" texte="Ce membre n’a aucune parcelle enregistrée. Ajoutez celle d’où vient la production." /> : null}
      <View style={{ gap: 8 }}>
        {parcelles.map((p) => {
          const id = Number(p.id)
          const actif = origine.ids.includes(id)
          const produits = [...new Set([...(utilisees[id] || []), ...(p.productions || []).map((x) => x.produit)])]
          return (
            <Pressable key={id} onPress={() => basculer(id)} accessibilityRole="checkbox" accessibilityState={{ checked: actif }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: actif ? UI.vert : erreur ? STATUT.critique.fg : UI.champ, backgroundColor: actif ? UI.vertPale : UI.blanc }}>
              <SafeIcon IconComponent={Ionicons} name={actif ? 'checkbox' : 'square-outline'} size={20} color={actif ? UI.vert : UI.soft} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.ink }} numberOfLines={1}>{codeCourt(p.code_parcelle)}{culture(p) ? ` · ${culture(p)}` : ''}</Text>
                <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }} numberOfLines={2}>
                  {[formatHa(Number(p.superficie_ha)), STATUTS[p.statut], p.adresse, produits.length ? `déjà récolté : ${produits.slice(0, 4).join(', ')}${produits.length > 4 ? '…' : ''}` : null].filter(Boolean).join(' · ')}
                </Text>
              </View>
              {actif && plusieurs && origine.mode !== 'saisie' && qte > 0 ? (
                <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.vert }}>≈ {nombre(lignes.find((l) => l.id_parcelle === id)?.qte, 2)} {unity}</Text>
              ) : null}
            </Pressable>
          )
        })}
      </View>

      {plusieurs ? (
        <View style={{ marginTop: 10, padding: 12, borderRadius: 12, backgroundColor: UI.piste }}>
          <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink, marginBottom: 8 }}>Quantité par parcelle</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[['estimee', 'Estimer selon la surface'], ['saisie', 'Saisir les quantités']].map(([cle, label]) => {
              const actif = origine.mode === cle
              return (
                <Pressable key={cle} onPress={() => { if (!actif) (cle === 'saisie' ? passerEnSaisie() : onChange({ ...origine, mode: 'estimee' })) }}
                  style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 9, paddingHorizontal: 8, borderRadius: 10, borderWidth: 1, borderColor: actif ? UI.vert : UI.champ, backgroundColor: actif ? UI.vertPale : UI.blanc }}>
                  <Text style={{ fontFamily: actif ? F.b : F.m, fontSize: 12.5, color: actif ? UI.vert : UI.ink, textAlign: 'center' }}>{label}</Text>
                </Pressable>
              )
            })}
          </View>
          {origine.mode === 'saisie' ? origine.ids.map((id) => {
            const p = parcelles.find((x) => Number(x.id) === id)
            return p ? (
              <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
                <Text style={{ flex: 1, fontFamily: F.m, fontSize: 13, color: UI.ink }} numberOfLines={1}>{codeCourt(p.code_parcelle)}</Text>
                <TextInput value={origine.qtes[id] || ''} onChangeText={(t) => onChange({ ...origine, qtes: { ...origine.qtes, [id]: t.replace(/[^0-9.,]/g, '') } })} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={UI.soft} style={[styleChamp, { width: 110, textAlign: 'right' }]} />
                <Text style={{ width: 60, fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={1}>{unity}</Text>
              </View>
            ) : null
          }) : <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 8 }}>Si la récolte est déjà mélangée : la quantité est répartie selon la surface et marquée « estimée ».</Text>}
        </View>
      ) : null}

      {ajout ? (
        <NouvelleParcelle idMembre={idMembre} parcelles={parcelles} onAnnuler={() => setAjout(false)}
          onCree={(p) => { setAjout(false); onParcelleCreee(p); onChange({ ...origine, ids: [...origine.ids, Number(p.id)] }) }} />
      ) : (
        <Pressable onPress={() => setAjout(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 10, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: UI.champ }}>
          <SafeIcon IconComponent={Ionicons} name="add" size={16} color={UI.vert} />
          <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.vert }}>Nouvelle parcelle</Text>
        </Pressable>
      )}
      {erreur ? <Text style={{ fontFamily: F.r, fontSize: 12, color: STATUT.critique.fg, marginTop: 6 }}>{erreur}</Text> : null}
    </View>
  )
}
