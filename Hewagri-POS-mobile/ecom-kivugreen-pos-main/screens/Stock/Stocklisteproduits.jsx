import * as React from 'react'
import { View, Text, TextInput, ScrollView, Pressable, Modal, ActivityIndicator, RefreshControl, Image, Platform, useWindowDimensions } from 'react-native'
import { Title } from '../../components/Title/Title'
import { onRunExternalRQST } from '../../services/communications'
import { routes } from '../../assets/helper/helper.routes'
import { SafeIcon, Ionicons } from '../../components/Icon/Icon'
import { UI, F, ombre, STATUT, Pastille, nombre, montant, normaliser } from '../Credits/creditUI'
import { Carte, EnTete, Kpi, Alerte } from '../Approvisionnement/approUI'

// Stock de la coopérative regroupé par produit (lots FIFO/FEFO).
// Données : GET /stocks/stock/parproduit/:id (controller.stocks.ts parProduit).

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

const STATUT_STOCK = {
  ok: { label: 'Disponible', ton: 'bon', icone: 'checkmark-circle-outline' },
  critique: { label: 'Sous le seuil', ton: 'attention', icone: 'warning-outline' },
  rupture: { label: 'Rupture', ton: 'critique', icone: 'close-circle-outline' },
}
const METHODE = {
  FIFO: { label: 'FIFO', aide: 'Premier entré, premier sorti', ton: 'info' },
  FEFO: { label: 'FEFO', aide: 'Premier périmé, premier sorti', ton: 'attention' },
}
const FILTRES = [
  ['tous', 'Tous'], ['ok', 'Disponibles'], ['critique', 'Sous le seuil'], ['rupture', 'Ruptures'], ['en_ligne', 'En ligne'], ['hors_ligne', 'Non publiés'],
]
const TRIS = [['valeur', 'Valeur'], ['quantite', 'Quantité'], ['age', 'Ancienneté'], ['nom', 'Nom']]

// Dates du stock : JJ-MM-AAAA (saisie POS) ou ISO.
export const versDate = (d) => {
  if (!d) return null
  const m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(String(d).trim())
  const x = m ? new Date(+m[3], +m[2] - 1, +m[1]) : new Date(d)
  return isNaN(x.getTime()) ? null : x
}
export const jourCourt = (d) => { const x = versDate(d); return x ? x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—' }
export const age = (j) => (j === null || j === undefined ? '—' : j < 1 ? 'aujourd’hui' : j < 31 ? `${j} j` : j < 365 ? `${Math.round(j / 30)} mois` : `${(j / 365).toFixed(1).replace('.', ',')} an(s)`)
export const qteTxt = (q, u) => `${nombre(q, 2)} ${u || ''}`.trim()

export const Puce = ({ label, actif, onPress, compte }) => (
  <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: actif ? UI.vert : UI.champ, backgroundColor: actif ? UI.vert : UI.blanc }}>
    <Text style={{ fontFamily: F.m, fontSize: 12.5, color: actif ? UI.blanc : UI.ink }}>{label}</Text>
    {compte !== undefined ? (
      <View style={{ minWidth: 20, paddingHorizontal: 5, borderRadius: 999, backgroundColor: actif ? 'rgba(255,255,255,0.22)' : UI.piste, alignItems: 'center' }}>
        <Text style={{ fontFamily: F.b, fontSize: 11, color: actif ? UI.blanc : UI.muted }}>{compte}</Text>
      </View>
    ) : null}
  </Pressable>
)
export const Info = ({ label, valeur, ton, sous }) => (
  <View style={{ flexGrow: 1, flexBasis: '30%', minWidth: 96 }}>
    <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>{label}</Text>
    <Text style={{ fontFamily: F.b, fontSize: 13.5, color: ton ? STATUT[ton].fg : UI.ink, marginTop: 1 }} numberOfLines={1}>{valeur}</Text>
    {sous ? <Text style={{ fontFamily: F.r, fontSize: 11, color: UI.soft }} numberOfLines={2}>{sous}</Text> : null}
  </View>
)
export const Bouton = ({ label, icone, onPress, variante = 'plein', style, desactive }) => {
  const c = variante === 'plein' ? { bg: UI.vert, fg: UI.blanc, bd: UI.vert } : variante === 'danger' ? { bg: UI.blanc, fg: STATUT.critique.fg, bd: STATUT.critique.bg } : { bg: UI.blanc, fg: UI.ink, bd: UI.champ }
  return (
    <Pressable onPress={desactive ? undefined : onPress} style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: c.bd, backgroundColor: desactive ? UI.piste : c.bg }, style]}>
      {icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={16} color={desactive ? UI.soft : c.fg} /> : null}
      <Text style={{ fontFamily: F.b, fontSize: 12.5, color: desactive ? UI.soft : c.fg }}>{label}</Text>
    </Pressable>
  )
}

export const StockScreen = ({ navigation }) => {
  const { width } = useWindowDimensions()
  const large = width >= 900
  const { idcooperative } = global
  const [produits, setProduits] = React.useState([])
  const [chargement, setChargement] = React.useState(false)
  const [erreur, setErreur] = React.useState(null)
  const [message, setMessage] = React.useState(null)
  const [recherche, setRecherche] = React.useState('')
  const [filtre, setFiltre] = React.useState('tous')
  const [tri, setTri] = React.useState('valeur')
  const [ouverts, setOuverts] = React.useState({})

  // Mise en ligne - modal partagé (publication initiale ou modification)
  const [modalProduit, setModalProduit] = React.useState(null)
  const [modeModal, setModeModal] = React.useState('publier')
  const [prixVente, setPrixVente] = React.useState('')
  const [qteEnLigne, setQteEnLigne] = React.useState('')
  const [devise, setDevise] = React.useState('CDF')
  const [tauxKivugreen, setTauxKivugreen] = React.useState(0)
  const [tauxCooperative, setTauxCooperative] = React.useState(0)
  const [coutReference, setCoutReference] = React.useState(0)
  const [prixPropose, setPrixPropose] = React.useState(null)
  const [envoi, setEnvoi] = React.useState(false)
  const [erreurModal, setErreurModal] = React.useState(null)

  const charger = React.useCallback(() => {
    setChargement(true)
    onRunExternalRQST({ method: 'GET', url: `/stocks/stock/parproduit/${idcooperative}` }, (err, done) => {
      setChargement(false)
      if (done && done.status === 200) { setProduits(done.data?.rows || []); setErreur(null) } else setErreur('Le stock n’a pas pu être chargé. Vérifiez la connexion puis actualisez.')
    })
  }, [idcooperative])
  React.useEffect(() => { charger() }, [charger])

  // ---------- Synthèse ----------
  const synthese = React.useMemo(() => {
    const valeur = {}
    let lots = 0, perimes = 0, proches = 0, ecarts = 0, reconstitues = 0, sansCout = 0
    const c = { tous: produits.length, ok: 0, critique: 0, rupture: 0, en_ligne: 0, hors_ligne: 0 }
    produits.forEach((p) => {
      c[p.statut] = (c[p.statut] || 0) + 1
      if (p.est_en_ligne) c.en_ligne += 1; else if (p.qte_totale_disponible > 0) c.hors_ligne += 1
      if (p.valeur_stock) { const d = p.currency_cout || 'CDF'; valeur[d] = (valeur[d] || 0) + p.valeur_stock } else if (p.qte_totale_disponible > 0) sansCout += 1
      lots += (p.lots || []).length
      if (p.methode === 'FEFO') { perimes += p.lots_perimes || 0; proches += p.lots_a_peremption_proche || 0 }
      if (p.ecart_stock_agrege) ecarts += 1
      if (p.lots_reconstitues) reconstitues += 1
    })
    return { valeur, lots, perimes, proches, ecarts, reconstitues, sansCout, comptes: c }
  }, [produits])

  const liste = React.useMemo(() => {
    const q = normaliser(recherche.trim())
    const l = produits.filter((p) => {
      if (q && !normaliser(`${p.produit} ${p.categorie || ''}`).includes(q)) return false
      if (filtre === 'en_ligne') return p.est_en_ligne
      if (filtre === 'hors_ligne') return !p.est_en_ligne && p.qte_totale_disponible > 0
      return filtre === 'tous' || p.statut === filtre
    })
    const rang = { rupture: 0, critique: 1, ok: 2 }
    return l.sort((a, b) => {
      if (tri === 'nom') return String(a.produit).localeCompare(String(b.produit))
      if (tri === 'quantite') return (b.qte_totale_disponible_kg || b.qte_totale_disponible) - (a.qte_totale_disponible_kg || a.qte_totale_disponible)
      if (tri === 'age') return (b.age_plus_ancien_jours ?? -1) - (a.age_plus_ancien_jours ?? -1)
      return (rang[a.statut] - rang[b.statut]) || (b.valeur_stock || 0) - (a.valeur_stock || 0)
    })
  }, [produits, recherche, filtre, tri])

  // ---------- Mise en ligne ----------
  const ouvrirPublication = (p) => {
    if (!p.id_hasproduct) { setMessage({ ton: 'critique', texte: 'Ce produit n’a pas de fiche de stock publiable.' }); return }
    setModalProduit(p)
    setErreurModal(null)
    setModeModal(p.est_en_ligne ? 'modifier' : 'publier')
    setQteEnLigne(String(p.est_en_ligne ? p.qte_en_ligne : p.qte_totale_disponible))
    setDevise(p.currency_en_ligne || 'CDF')
    setPrixVente(p.est_en_ligne ? String(p.prix_en_ligne || '') : '')
    setPrixPropose(null)
    onRunExternalRQST({ method: 'GET', url: `/stocks/stock/proposerprixvente/${p.id_hasproduct}` }, (err, done) => {
      if (done && done.status === 200) {
        setTauxKivugreen(done.data.taux_commission_kivugreen || 0)
        setTauxCooperative(done.data.taux_commission_cooperative || 0)
        setCoutReference(done.data.cout_approvisionnement || 0)
        setPrixPropose(done.data.prix_propose || null)
        if (!p.est_en_ligne) setPrixVente(String(done.data.prix_propose || ''))
      }
    })
  }
  const fermerModal = () => { setModalProduit(null); setPrixVente(''); setQteEnLigne('') }
  const qtePub = parseFloat(String(qteEnLigne).replace(',', '.'))
  const prixPub = parseFloat(String(prixVente).replace(',', '.'))
  const erreurPub = !modalProduit ? null
    : !(prixPub > 0) ? 'Indiquez un prix de vente supérieur à 0.'
      : !(qtePub > 0) ? 'Indiquez une quantité à publier supérieure à 0.'
        : qtePub > modalProduit.qte_totale_disponible ? `La quantité publiée dépasse le stock disponible (${qteTxt(modalProduit.qte_totale_disponible, modalProduit.unity)}).` : null

  const confirmerPublication = () => {
    if (!modalProduit || erreurPub) return
    setEnvoi(true)
    const publier = modeModal === 'publier'
    onRunExternalRQST({
      method: publier ? 'POST' : 'PUT',
      url: publier ? '/stocks/stock/mettreenligne' : '/stocks/stock/modifierenligne',
      data: { id_hasproduct: modalProduit.id_hasproduct, prix_vente: prixPub, qte_en_ligne: qtePub, currency: devise },
    }, (err, done) => {
      setEnvoi(false)
      if (done && done.status === 200) {
        setMessage({ ton: 'bon', texte: `${modalProduit.produit} : ${publier ? 'mis en ligne' : 'publication mise à jour'} (${qteTxt(qtePub, modalProduit.unity)} à ${montant(prixPub, devise)}).` })
        fermerModal()
        charger()
      } else setErreurModal(done?.data?.message || 'L’opération a échoué.')
    })
  }
  const retirerDeLigne = (p) => {
    onRunExternalRQST({ method: 'PUT', url: '/stocks/stock/retirerdeligne', data: { id_hasproduct: p.id_hasproduct } }, (err, done) => {
      if (done && done.status === 200) { setMessage({ ton: 'bon', texte: `${p.produit} retiré de la boutique en ligne.` }); charger() } else setMessage({ ton: 'critique', texte: done?.data?.message || 'Le retrait a échoué.' })
    })
  }
  const ventilation = modalProduit ? calculerVentilation({ prix_vente: prixVente, cout_unitaire: coutReference, taux_commission_kivugreen: tauxKivugreen, taux_commission_cooperative: tauxCooperative }) : null

  // ---------- Carte produit ----------
  const carteProduit = (p) => {
    const s = STATUT_STOCK[p.statut] || STATUT_STOCK.ok
    const m = METHODE[p.methode] || METHODE.FIFO
    const ouvert = !!ouverts[p.id_produit]
    const lp = p.lot_prioritaire
    const seuil = p.seuil_critique || 0
    const lots = p.lots || []
    return (
      <Carte style={{ flex: 1, padding: 0, overflow: 'hidden' }}>
        <View style={{ height: 3, backgroundColor: STATUT[s.ton].fg, opacity: p.statut === 'ok' ? 0.35 : 1 }} />
        <View style={{ padding: 16 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {p.image ? <Image source={{ uri: p.image }} style={{ width: 54, height: 54, borderRadius: 12, backgroundColor: UI.piste }} />
              : <View style={{ width: 54, height: 54, borderRadius: 12, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}><SafeIcon IconComponent={Ionicons} name="cube-outline" size={24} color={UI.vert} /></View>}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink }} numberOfLines={1}>{p.produit}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={1}>{p.categorie || 'Sans catégorie'}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                <Pastille {...s} />
                <Pastille label={`${m.label} · ${m.aide}`} ton={m.ton} />
                {p.est_en_ligne ? <Pastille label="En ligne" ton="bon" icone="globe-outline" /> : null}
              </View>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 14, gap: 10 }}>
            <View>
              <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>Disponible</Text>
              <Text style={{ fontFamily: F.b, fontSize: 22, color: p.statut === 'ok' ? UI.ink : STATUT[s.ton].fg }}>{qteTxt(p.qte_totale_disponible, p.unity)}</Text>
              {p.unity && p.unity !== 'kg' && p.qte_totale_disponible_kg ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft }}>≈ {nombre(p.qte_totale_disponible_kg, 2)} kg</Text> : null}
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>Valeur au coût</Text>
              <Text style={{ fontFamily: F.b, fontSize: 15, color: p.valeur_stock ? UI.ink : UI.soft }}>{p.valeur_stock ? montant(p.valeur_stock, p.currency_cout || 'CDF') : 'Coût inconnu'}</Text>
              {p.cout_unitaire ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft }}>{nombre(p.cout_unitaire, 2)} {p.currency_cout || 'CDF'} / {p.unity}</Text> : null}
            </View>
          </View>

          {seuil > 0 ? (
            <View style={{ marginTop: 10 }}>
              <View style={{ height: 6, borderRadius: 999, backgroundColor: UI.piste, overflow: 'hidden' }}>
                <View style={{ width: `${Math.min(100, (p.qte_totale_disponible / (seuil * 3)) * 100)}%`, height: '100%', backgroundColor: STATUT[s.ton].fg, borderRadius: 999 }} />
              </View>
              <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 4 }}>Seuil critique : {qteTxt(seuil, p.unity)}{p.statut === 'ok' ? ` · marge ${qteTxt(p.qte_totale_disponible - seuil, p.unity)}` : ' · à réapprovisionner'}</Text>
            </View>
          ) : <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, marginTop: 8 }}>Aucun seuil critique défini pour ce produit.</Text>}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: UI.line }}>
            <Info label="Lots en stock" valeur={nombre(lots.length)} sous={`${p.nb_producteurs || 0} producteur(s)`} />
            <Info label="Plus ancien lot" valeur={age(p.age_plus_ancien_jours)} ton={p.age_plus_ancien_jours > 180 ? 'attention' : undefined} sous={p.age_plus_ancien_jours > 180 ? 'stock dormant' : null} />
            <Info label="Dernière entrée" valeur={jourCourt(p.derniere_entree)} />
          </View>

          {lp ? (
            <View style={{ marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: UI.piste }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <SafeIcon IconComponent={Ionicons} name="arrow-redo-outline" size={14} color={UI.vert} />
                <Text style={{ fontFamily: F.b, fontSize: 12, color: UI.vert }}>À sortir en premier ({p.methode === 'FEFO' ? 'péremption la plus proche' : 'entrée la plus ancienne'})</Text>
              </View>
              <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink, marginTop: 4 }}>
                {qteTxt(lp.qte, p.unity)}{lp.producteur?.nom ? ` · ${lp.producteur.nom}` : ''}
              </Text>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>
                Entré le {jourCourt(lp.date_entree)}{lp.campagne ? ` · saison ${lp.campagne} ${lp.annee || ''}` : ''}{p.methode === 'FEFO' && lp.date_expiration ? ` · périme le ${jourCourt(lp.date_expiration)}` : ''}
              </Text>
            </View>
          ) : p.sans_lot ? (
            <View style={{ marginTop: 12 }}><Alerte texte="Stock sans lot d’entrée traçable : la provenance par producteur n’est pas connue." /></View>
          ) : p.statut === 'rupture' ? (
            <View style={{ marginTop: 12 }}><Alerte ton="critique" icone="close-circle-outline" texte="Plus aucune quantité en stock. Enregistrez un approvisionnement pour réalimenter ce produit." /></View>
          ) : null}

          {p.methode === 'FEFO' && (p.lots_perimes || p.lots_a_peremption_proche) ? (
            <View style={{ marginTop: 10 }}>
              <Alerte ton={p.lots_perimes ? 'critique' : 'attention'} icone="time-outline" texte={`${p.lots_perimes ? `${p.lots_perimes} lot(s) périmé(s) à retirer` : ''}${p.lots_perimes && p.lots_a_peremption_proche ? ' · ' : ''}${p.lots_a_peremption_proche ? `${p.lots_a_peremption_proche} lot(s) périment dans les 7 jours` : ''}.`} />
            </View>
          ) : null}
          {p.ecart_stock_agrege ? (
            <View style={{ marginTop: 10 }}>
              <Alerte ton="attention" icone="git-compare-outline" texte={`Écart d’inventaire : le stock global indique ${qteTxt(p.stock_agrege, p.unity)}, le détail des lots ${qteTxt(p.qte_totale_disponible, p.unity)} (${p.ecart_stock_agrege > 0 ? '+' : ''}${nombre(p.ecart_stock_agrege, 2)}).`} />
            </View>
          ) : null}

          {lots.length ? (
            <Pressable onPress={() => setOuverts((o) => ({ ...o, [p.id_produit]: !o[p.id_produit] }))} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 12 }}>
              <SafeIcon IconComponent={Ionicons} name={ouvert ? 'chevron-up' : 'chevron-down'} size={15} color={UI.vert} />
              <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.vert }}>{ouvert ? 'Masquer' : 'Voir'} les {lots.length} lot(s) dans l’ordre de sortie</Text>
            </Pressable>
          ) : null}
          {ouvert ? (
            <View style={{ marginTop: 8 }}>
              {lots.map((l, i) => {
                const consomme = l.qte_entree > 0 ? Math.max(0, Math.min(1, 1 - l.qte / l.qte_entree)) : 0
                return (
                  <View key={l.id || i} style={{ paddingVertical: 9, borderTopWidth: 1, borderTopColor: UI.line }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                      <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: UI.ink }} numberOfLines={1}>{i + 1}. {l.producteur?.nom || 'Producteur inconnu'}</Text>
                      <Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.ink }}>{qteTxt(l.qte, p.unity)}<Text style={{ fontFamily: F.r, color: UI.soft }}> / {nombre(l.qte_entree, 2)}</Text></Text>
                    </View>
                    <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 2 }}>
                      Entré le {jourCourt(l.date_entree)}{l.campagne ? ` · saison ${l.campagne} ${l.annee || ''}` : ''}{l.prix_unitaire ? ` · ${nombre(l.prix_unitaire, 2)} ${l.currency || 'CDF'}/${p.unity}` : ' · prix non renseigné'}{p.methode === 'FEFO' && l.date_expiration ? ` · périme le ${jourCourt(l.date_expiration)}` : ''}
                    </Text>
                    <View style={{ height: 4, borderRadius: 999, backgroundColor: UI.vertPale, overflow: 'hidden', marginTop: 6 }}>
                      <View style={{ width: `${(1 - consomme) * 100}%`, height: '100%', backgroundColor: UI.vert }} />
                    </View>
                    <Text style={{ fontFamily: F.r, fontSize: 11, color: UI.soft, marginTop: 3 }}>{Math.round(consomme * 100)} % vendu{l.reconstitue ? ' · reste estimé (lot antérieur au suivi par lot)' : ''}</Text>
                  </View>
                )
              })}
            </View>
          ) : null}

          <View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: UI.line }}>
            {p.est_en_ligne ? (
              <>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
                  <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>Boutique en ligne</Text>
                  <Text style={{ fontFamily: F.b, fontSize: 12.5, color: STATUT.bon.fg }}>{qteTxt(p.qte_en_ligne, p.unity)} à {montant(p.prix_en_ligne, p.currency_en_ligne || 'CDF')}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Bouton label="Modifier" icone="create-outline" variante="contour" onPress={() => ouvrirPublication(p)} style={{ flex: 1 }} />
                  <Bouton label="Retirer" icone="eye-off-outline" variante="danger" onPress={() => retirerDeLigne(p)} style={{ flex: 1 }} />
                </View>
              </>
            ) : (
              <Bouton label={p.qte_totale_disponible > 0 ? 'Mettre en ligne' : 'Rien à publier'} icone="globe-outline" desactive={!(p.qte_totale_disponible > 0)} onPress={() => ouvrirPublication(p)} />
            )}
          </View>
        </View>
      </Carte>
    )
  }

  const texteValeur = Object.entries(synthese.valeur).map(([d, v]) => montant(v, d)).join(' + ') || '—'
  const colonnes = width >= 1300 ? 3 : large ? 2 : 1
  const rangees = []
  for (let i = 0; i < liste.length; i += colonnes) rangees.push(liste.slice(i, i + colonnes))

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Stock" subtitle="Stock par produit · lots FIFO/FEFO" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={chargement} onRefresh={charger} colors={[UI.vert]} />}>
        <View style={{ width: '100%', maxWidth: 1240, alignSelf: 'center', gap: 14 }}>
          <View style={{ flexDirection: large ? 'row' : 'column', justifyContent: 'space-between', alignItems: large ? 'center' : 'stretch', gap: 10 }}>
            <View>
              <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink }}>Gestion du stock</Text>
              <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 2 }}>{global.coopec?.cooperative || 'Coopérative'} · {nombre(synthese.comptes.tous)} produit(s) · {nombre(synthese.lots)} lot(s)</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Bouton label="Historique" icone="time-outline" variante="contour" onPress={() => navigation.navigate(routes['historiques'])} style={large ? null : { flex: 1 }} />
              <Bouton label="Approvisionner" icone="add-circle-outline" onPress={() => navigation.navigate(routes['bonentree'])} style={large ? null : { flex: 1 }} />
            </View>
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Kpi icone="wallet-outline" label="Valeur du stock" valeur={texteValeur} detail={synthese.sansCout ? `${synthese.sansCout} produit(s) sans coût connu` : 'Au coût d’approvisionnement'} />
            <Kpi icone="cube-outline" label="Produits disponibles" valeur={`${nombre(synthese.comptes.ok + synthese.comptes.critique)} / ${nombre(synthese.comptes.tous)}`} detail={`${synthese.comptes.critique} sous le seuil critique`} />
            <Kpi icone="close-circle-outline" label="Ruptures" valeur={nombre(synthese.comptes.rupture)} detail={synthese.comptes.rupture ? 'À réapprovisionner' : 'Aucune rupture'} />
            <Kpi icone="globe-outline" label="En ligne" valeur={`${nombre(synthese.comptes.en_ligne)} / ${nombre(synthese.comptes.tous)}`} detail={`${synthese.comptes.hors_ligne} produit(s) en stock non publié(s)`} />
          </View>

          {erreur ? <Alerte ton="critique" icone="alert-circle-outline" titre="Chargement impossible" texte={erreur} /> : null}
          {message ? <Alerte ton={message.ton} icone={message.ton === 'bon' ? 'checkmark-circle-outline' : 'alert-circle-outline'} texte={message.texte} /> : null}
          {synthese.perimes || synthese.proches ? <Alerte ton="critique" icone="time-outline" titre="Péremption" texte={`${synthese.perimes} lot(s) périmé(s) et ${synthese.proches} lot(s) proches de la péremption sur les produits gérés en FEFO.`} /> : null}
          {synthese.ecarts ? <Alerte icone="git-compare-outline" titre="Écarts d’inventaire" texte={`${synthese.ecarts} produit(s) ont un écart entre le stock global et le détail des lots : à vérifier par un inventaire physique.`} /> : null}
          {synthese.reconstitues ? (
            <Alerte ton="info" titre="Lots antérieurs au suivi par lot" texte={`Pour ${synthese.reconstitues} produit(s), la quantité restante par lot n’était pas enregistrée. Elle est déduite du stock réel selon la règle FIFO (les ventes ont consommé les lots les plus anciens). Le total par produit est exact.`} />
          ) : null}

          <Carte style={{ paddingVertical: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingHorizontal: 12 }}>
              <SafeIcon IconComponent={Ionicons} name="search-outline" size={17} color={UI.soft} />
              <TextInput value={recherche} onChangeText={setRecherche} placeholder="Rechercher un produit ou une catégorie" placeholderTextColor={UI.soft}
                style={{ flex: 1, paddingVertical: 10, fontFamily: F.r, fontSize: 13.5, color: UI.ink, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) }} />
              {recherche ? <Pressable onPress={() => setRecherche('')} hitSlop={8}><SafeIcon IconComponent={Ionicons} name="close-circle" size={17} color={UI.soft} /></Pressable> : null}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              {FILTRES.map(([id, l]) => <Puce key={id} label={l} compte={synthese.comptes[id]} actif={filtre === id} onPress={() => setFiltre(id)} />)}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 }}>
              <Text style={{ fontFamily: F.m, fontSize: 12, color: UI.muted }}>Trier par</Text>
              {TRIS.map(([id, l]) => (
                <Pressable key={id} onPress={() => setTri(id)} style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 8, backgroundColor: tri === id ? UI.vertPale : 'transparent' }}>
                  <Text style={{ fontFamily: tri === id ? F.b : F.m, fontSize: 12, color: tri === id ? UI.vert : UI.muted }}>{l}</Text>
                </Pressable>
              ))}
            </View>
          </Carte>

          {chargement && !produits.length ? <ActivityIndicator color={UI.vert} style={{ marginTop: 30 }} />
            : !liste.length ? (
              <Carte>
                <View style={{ alignItems: 'center', paddingVertical: 24, gap: 6 }}>
                  <SafeIcon IconComponent={Ionicons} name="cube-outline" size={30} color={UI.soft} />
                  <Text style={{ fontFamily: F.m, fontSize: 14, color: UI.ink }}>{produits.length ? 'Aucun produit ne correspond' : 'Aucun produit en stock'}</Text>
                  <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, textAlign: 'center' }}>{produits.length ? 'Modifiez la recherche ou le filtre.' : 'Le stock se constitue à partir des approvisionnements des membres.'}</Text>
                  {!produits.length ? <Bouton label="Enregistrer un approvisionnement" icone="add-circle-outline" onPress={() => navigation.navigate(routes['bonentree'])} style={{ marginTop: 8 }} /> : null}
                </View>
              </Carte>
            ) : rangees.map((r, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 14, alignItems: 'stretch' }}>
                {r.map((p) => <React.Fragment key={p.id_produit}>{carteProduit(p)}</React.Fragment>)}
                {r.length < colonnes ? Array.from({ length: colonnes - r.length }).map((_, k) => <View key={`v${k}`} style={{ flex: 1 }} />) : null}
              </View>
            ))}
        </View>
      </ScrollView>

      <Modal visible={!!modalProduit} transparent animationType="fade" onRequestClose={fermerModal}>
        <View style={{ flex: 1, backgroundColor: 'rgba(16,28,22,0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={[{ backgroundColor: UI.blanc, borderRadius: 18, padding: 18, width: '100%', maxWidth: 460 }, ombre]}>
            <EnTete icone="globe-outline" titre={modeModal === 'publier' ? 'Mettre en ligne' : 'Modifier la publication'} sousTitre={modalProduit?.produit}
              droite={<Pressable onPress={fermerModal} hitSlop={10}><SafeIcon IconComponent={Ionicons} name="close" size={20} color={UI.muted} /></Pressable>} />
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
              <Info label="En stock" valeur={qteTxt(modalProduit?.qte_totale_disponible, modalProduit?.unity)} />
              <Info label="Coût de référence" valeur={coutReference ? `${nombre(coutReference, 2)} / ${modalProduit?.unity || 'u'}` : '—'} />
              <Info label="Prix proposé" valeur={prixPropose ? nombre(prixPropose, 2) : '—'} />
            </View>
            <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink, marginBottom: 6 }}>Prix de vente par {modalProduit?.unity || 'unité'}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <TextInput value={prixVente} onChangeText={(t) => setPrixVente(t.replace(/[^0-9.,]/g, ''))} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={UI.soft}
                style={{ flex: 1, minWidth: 0, borderWidth: 1, borderColor: UI.champ, borderTopLeftRadius: 12, borderBottomLeftRadius: 12, paddingVertical: 11, paddingHorizontal: 12, fontFamily: F.b, fontSize: 15, color: UI.ink }} />
              {['CDF', 'USD'].map((d, i) => (
                <Pressable key={d} onPress={() => setDevise(d)} style={{ paddingHorizontal: 12, paddingVertical: 11, borderWidth: 1, borderLeftWidth: 0, borderColor: UI.champ, backgroundColor: devise === d ? UI.vert : UI.piste, ...(i === 1 ? { borderTopRightRadius: 12, borderBottomRightRadius: 12 } : {}) }}>
                  <Text style={{ fontFamily: F.b, fontSize: 12.5, color: devise === d ? UI.blanc : UI.muted }}>{d}</Text>
                </Pressable>
              ))}
            </View>
            {prixPropose && String(prixPropose) !== String(prixVente) ? (
              <Pressable onPress={() => setPrixVente(String(prixPropose))} style={{ marginTop: 6 }}><Text style={{ fontFamily: F.m, fontSize: 12, color: UI.vert }}>Reprendre le prix proposé ({nombre(prixPropose, 2)})</Text></Pressable>
            ) : null}
            <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink, marginTop: 14, marginBottom: 6 }}>Quantité à publier ({modalProduit?.unity})</Text>
            <TextInput value={qteEnLigne} onChangeText={(t) => setQteEnLigne(t.replace(/[^0-9.,]/g, ''))} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={UI.soft}
              style={{ borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 12, fontFamily: F.b, fontSize: 15, color: UI.ink }} />
            {modalProduit ? (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                {[1, 0.5, 0.25].map((f) => <Puce key={f} label={f === 1 ? 'Tout le stock' : `${f * 100} %`} actif={qtePub === Math.round(modalProduit.qte_totale_disponible * f * 100) / 100} onPress={() => setQteEnLigne(String(Math.round(modalProduit.qte_totale_disponible * f * 100) / 100))} />)}
              </View>
            ) : null}
            {ventilation && prixPub > 0 ? (
              <View style={{ marginTop: 14, padding: 12, borderRadius: 12, backgroundColor: ventilation.sous_le_cout ? STATUT.critique.bg : UI.piste, gap: 4 }}>
                {[[`Commission KivuGreen (${nombre(tauxKivugreen * 100, 1)} %)`, ventilation.montant_commission_kivugreen], [`Commission coopérative (${nombre(tauxCooperative, 1)} %)`, ventilation.montant_commission_cooperative]].map(([l, v]) => (
                  <View key={l} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>− {l}</Text><Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink }}>{nombre(v, 2)} {devise}</Text></View>
                ))}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 6, borderTopWidth: 1, borderTopColor: UI.line }}>
                  <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }}>Net par {modalProduit?.unity || 'unité'}</Text>
                  <Text style={{ fontFamily: F.b, fontSize: 13, color: ventilation.sous_le_cout ? STATUT.critique.fg : UI.vert }}>{nombre(ventilation.montant_net, 2)} {devise}</Text>
                </View>
                {qtePub > 0 ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>Chiffre d’affaires si tout est vendu : {montant(prixPub * qtePub, devise)} · net {montant(ventilation.montant_net * qtePub, devise)}</Text> : null}
                {ventilation.sous_le_cout ? <Text style={{ fontFamily: F.b, fontSize: 12, color: STATUT.critique.fg }}>Ce prix ne couvre pas le coût d’approvisionnement ({nombre(coutReference, 2)}).</Text> : null}
              </View>
            ) : null}
            {erreurModal || (erreurPub && (prixVente || qteEnLigne)) ? <Text style={{ fontFamily: F.r, fontSize: 12, color: STATUT.critique.fg, marginTop: 10 }}>{erreurModal || erreurPub}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <Bouton label="Annuler" variante="contour" onPress={fermerModal} style={{ flex: 1 }} />
              <Pressable onPress={confirmerPublication} disabled={envoi || !!erreurPub} style={{ flex: 1.6, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, borderRadius: 10, backgroundColor: envoi || erreurPub ? UI.piste : UI.vert }}>
                {envoi ? <ActivityIndicator color={UI.blanc} /> : null}
                <Text style={{ fontFamily: F.b, fontSize: 13, color: envoi || erreurPub ? UI.soft : UI.blanc }}>{modeModal === 'publier' ? 'Mettre en ligne' : 'Enregistrer'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  )
}
