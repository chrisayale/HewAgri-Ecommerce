import * as React from 'react'
import { Platform, Vibration } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { onRunExternalRQST } from './communications'

/**
 * Surveillance des nouvelles commandes de la coopérative (POS).
 *
 * Interroge GET /commandes/list/bycooperative/:id toutes les 30 s. Une
 * commande (= une transaction) est « nouvelle » si elle est payée
 * (état 2, 3 ou 4) et créée après la dernière consultation de l'écran
 * Commandes (horodatage conservé par coopérative dans AsyncStorage).
 * Au premier lancement, l'existant est considéré comme déjà vu.
 *
 * Les écrans s'abonnent via useNouvellesCommandes() ; chaque arrivée
 * déclenche aussi une notification (navigateur ou locale) et une vibration.
 */

const INTERVALLE = 30000
const ETATS_PAYES = [2, 3, 4]
const cle = (id) => `kivugreen-commandes-vues-${id}`

let etat = { nouvelles: [], arrivee: null, vuJusqua: null, actif: false }
let idCoop = null
let minuterie = null
let connues = new Set()
const abonnes = new Set()

const publier = (patch) => {
  etat = { ...etat, ...patch }
  abonnes.forEach((f) => f(etat))
}

const grouperTransactions = (rows) => {
  const m = new Map()
  rows.forEach((l) => {
    const k = l.transaction || `#${l.id}`
    if (!m.has(k)) m.set(k, [])
    m.get(k).push(l)
  })
  return [...m.entries()].map(([transaction, lignes]) => {
    const actives = lignes.filter((l) => Number(l.state) !== 1)
    const p = lignes[0]
    return {
      transaction,
      date: Math.min(...lignes.map((l) => new Date(l.createdAt).getTime()).filter((t) => !isNaN(t))),
      payee: actives.some((l) => ETATS_PAYES.includes(Number(l.state))),
      total: actives.reduce((s, l) => s + (Number(l.prix_total) || 0), 0),
      devise: p.currency || 'CDF',
      client: [p.__tbl_ecom_user?.nom, p.__tbl_ecom_user?.postnom].filter(Boolean).join(' ') || (p.payament_phone ? `Client ${p.payament_phone}` : 'Client'),
      produits: actives.map((l) => `${l.__tbl_ecom_produit?.produit || 'Produit'} (${Number(l.qte) || 0} ${l.__tbl_ecom_unitesmesure?.unity || ''})`.replace(' )', ')')),
      livraison: p.__tbl_ecom_typelivraison?.type || null,
    }
  })
}

const montantTxt = (n, d) => `${Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: d === 'USD' ? 2 : 0 })} ${d}`

const notifier = async (cmds) => {
  const c = cmds[0]
  const titre = cmds.length > 1 ? `${cmds.length} nouvelles commandes` : 'Nouvelle commande'
  const corps = cmds.length > 1
    ? cmds.map((x) => `${x.transaction} · ${montantTxt(x.total, x.devise)}`).join('\n')
    : `${c.client} · ${c.produits.join(', ')} · ${montantTxt(c.total, c.devise)}`
  try {
    if (Platform.OS === 'web') {
      const N = globalThis.Notification
      if (N && N.permission === 'granted') new N(titre, { body: corps, tag: 'kivugreen-commande' })
    } else {
      Vibration.vibrate(400)
      const Notifications = require('expo-notifications')
      const { status } = await Notifications.getPermissionsAsync()
      if (status === 'granted') await Notifications.scheduleNotificationAsync({ content: { title: titre, body: corps, sound: true }, trigger: null })
    }
  } catch { /* notification système indisponible : la bannière in-app suffit */ }
}

const verifier = () => {
  if (!idCoop) return
  onRunExternalRQST({ method: 'GET', url: `/commandes/list/bycooperative/${idCoop}` }, async (err, done) => {
    if (!(done && done.status === 200)) return
    const txs = grouperTransactions(done.data?.rows || []).filter((t) => t.payee)
    let vu = etat.vuJusqua
    if (vu === null) {
      vu = txs.reduce((m, t) => Math.max(m, t.date), 0) || Date.now()
      await AsyncStorage.setItem(cle(idCoop), String(vu)).catch(() => {})
    }
    const nouvelles = txs.filter((t) => t.date > vu).sort((a, b) => b.date - a.date)
    const arrivees = connues.size || etat.vuJusqua !== null ? nouvelles.filter((t) => !connues.has(t.transaction)) : []
    txs.forEach((t) => connues.add(t.transaction))
    publier({ nouvelles, vuJusqua: vu, ...(arrivees.length ? { arrivee: { commandes: arrivees, a: Date.now() } } : {}) })
    if (arrivees.length) notifier(arrivees)
  })
}

export const demarrerSurveillanceCommandes = async (idcooperative) => {
  if (!idcooperative || (idCoop === idcooperative && minuterie)) return
  arreterSurveillanceCommandes()
  idCoop = idcooperative
  connues = new Set()
  const v = await AsyncStorage.getItem(cle(idcooperative)).catch(() => null)
  publier({ vuJusqua: v ? Number(v) : null, nouvelles: [], arrivee: null, actif: true })
  verifier()
  minuterie = globalThis.setInterval(verifier, INTERVALLE)
}

export const arreterSurveillanceCommandes = () => {
  if (minuterie) globalThis.clearInterval(minuterie)
  minuterie = null
  publier({ actif: false })
}

/** L'utilisateur a consulté la liste : tout ce qui est arrivé est vu. */
export const marquerCommandesVues = () => {
  if (!idCoop) return
  const vu = Math.max(etat.vuJusqua || 0, ...etat.nouvelles.map((t) => t.date))
  AsyncStorage.setItem(cle(idCoop), String(vu)).catch(() => {})
  publier({ vuJusqua: vu, nouvelles: [], arrivee: null })
}

export const fermerArrivee = () => publier({ arrivee: null })
export const verifierCommandesMaintenant = verifier

/** Demande l'autorisation des notifications (web : à appeler sur un clic). */
export const autoriserNotifications = async () => {
  try {
    if (Platform.OS === 'web') {
      const N = globalThis.Notification
      if (!N) return 'indisponible'
      return N.permission === 'default' ? await N.requestPermission() : N.permission
    }
    const Notifications = require('expo-notifications')
    const { status } = await Notifications.requestPermissionsAsync()
    return status
  } catch { return 'indisponible' }
}
export const etatAutorisationNotifications = () => {
  if (Platform.OS !== 'web') return 'inconnu'
  return globalThis.Notification ? globalThis.Notification.permission : 'indisponible'
}

export const useNouvellesCommandes = () => {
  const [e, setE] = React.useState(etat)
  React.useEffect(() => {
    abonnes.add(setE)
    setE(etat)
    return () => { abonnes.delete(setE) }
  }, [])
  return e
}
