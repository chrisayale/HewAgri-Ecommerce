import * as React from 'react'
import { View, Text, TextInput, ScrollView, Pressable, ActivityIndicator, RefreshControl, Image, Platform, useWindowDimensions } from 'react-native'
import { Title } from '../../components/Title/Title'
import { onRunExternalRQST } from '../../services/communications'
import { routes } from '../../assets/helper/helper.routes'
import { SafeIcon, Ionicons } from '../../components/Icon/Icon'
import { UI, F, STATUT, Pastille, nombre, montant, normaliser } from '../Credits/creditUI'
import { Carte, EnTete, Kpi, Alerte } from '../Approvisionnement/approUI'
import { Puce, Info, Bouton, jourCourt, qteTxt } from './Stocklisteproduits'

// Écoulement du stock : ruptures, seuils, couverture et rotation par produit.
// Données : GET /stocks/stock/ecoulement/:id (helper.ecoulementstock.ts).

const STATUT_ECOUL = {
  rupture: { label: 'Rupture', ton: 'critique', icone: 'close-circle-outline' },
  critique: { label: 'Sous le seuil', ton: 'attention', icone: 'warning-outline' },
  surveiller: { label: 'À surveiller', ton: 'info', icone: 'eye-outline' },
  ok: { label: 'Couverture suffisante', ton: 'bon', icone: 'checkmark-circle-outline' },
}
const FILTRES = [['tous', 'Tous'], ['rupture', 'Ruptures'], ['critique', 'Sous le seuil'], ['surveiller', 'À surveiller'], ['sans_vente', 'Sans vente 90 j']]
const TRIS = [['priorite', 'Priorité'], ['taux', 'Taux d’écoulement'], ['couverture', 'Couverture'], ['nom', 'Nom']]
const SOURCE = { ventes: "selon les ventes (90 j)", estimee: "estimée sur les sorties", aucune: "aucune sortie" }

const couvertureTxt = (j) => (j === null || j === undefined ? 'Non calculable' : j > 365 ? `> 1 an` : j > 60 ? `${Math.round(j / 30)} mois` : `${j} jour(s)`)
const tonTaux = (t) => (t === null ? 'neutre' : t >= 80 ? 'bon' : t >= 40 ? 'info' : 'attention')

export const StockFinishedScreen = ({ navigation }) => {
  const { width } = useWindowDimensions()
  const large = width >= 900
  const { idcooperative } = global
  const [donnees, setDonnees] = React.useState(null)
  const [chargement, setChargement] = React.useState(false)
  const [erreur, setErreur] = React.useState(null)
  const [recherche, setRecherche] = React.useState('')
  const [filtre, setFiltre] = React.useState('tous')
  const [tri, setTri] = React.useState('priorite')

  const charger = React.useCallback(() => {
    setChargement(true)
    onRunExternalRQST({ method: 'GET', url: `/stocks/stock/ecoulement/${idcooperative}` }, (err, done) => {
      setChargement(false)
      if (done && done.status === 200) { setDonnees(done.data); setErreur(null) } else setErreur('L’analyse d’écoulement n’a pas pu être chargée. Vérifiez la connexion puis actualisez.')
    })
  }, [idcooperative])
  React.useEffect(() => { charger() }, [charger])

  const rows = React.useMemo(() => donnees?.rows || [], [donnees])
  const s = donnees?.synthese || {}
  const sansVente = (p) => p.qte_actuelle > 0 && !p.ventes?.qte_90j
  const comptes = { tous: rows.length, rupture: s.rupture || 0, critique: s.critique || 0, surveiller: s.surveiller || 0, sans_vente: s.sans_vente_90j || 0 }
  const aTraiter = rows.filter((p) => p.statut !== 'ok')

  const liste = React.useMemo(() => {
    const q = normaliser(recherche.trim())
    const l = rows.filter((p) => {
      if (q && !normaliser(`${p.produit} ${p.categorie || ''}`).includes(q)) return false
      if (filtre === 'sans_vente') return sansVente(p)
      return filtre === 'tous' || p.statut === filtre
    })
    if (tri === 'priorite') return l
    return [...l].sort((a, b) => tri === 'nom' ? String(a.produit).localeCompare(String(b.produit))
      : tri === 'taux' ? (b.taux_ecoulement ?? -1) - (a.taux_ecoulement ?? -1)
        : (a.couverture_jours ?? 1e9) - (b.couverture_jours ?? 1e9))
  }, [rows, recherche, filtre, tri])

  const approvisionner = () => navigation.navigate(routes['bonentree'])

  const carteProduit = (p) => {
    const st = STATUT_ECOUL[p.statut] || STATUT_ECOUL.ok
    const taux = p.taux_ecoulement
    const ca = Object.entries(p.ventes?.chiffre_affaires || {}).map(([d, v]) => montant(v, d)).join(' + ')
    return (
      <Carte style={{ flex: 1, padding: 0, overflow: 'hidden' }}>
        <View style={{ height: 3, backgroundColor: STATUT[st.ton].fg, opacity: p.statut === 'ok' ? 0.35 : 1 }} />
        <View style={{ padding: 16 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {p.image ? <Image source={{ uri: p.image }} style={{ width: 48, height: 48, borderRadius: 12, backgroundColor: UI.piste }} />
              : <View style={{ width: 48, height: 48, borderRadius: 12, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}><SafeIcon IconComponent={Ionicons} name="cube-outline" size={22} color={UI.vert} /></View>}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink }} numberOfLines={1}>{p.produit}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={1}>{p.categorie || 'Sans catégorie'}</Text>
              <View style={{ marginTop: 6 }}><Pastille {...st} /></View>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>En stock</Text>
              <Text style={{ fontFamily: F.b, fontSize: 18, color: p.statut === 'ok' ? UI.ink : STATUT[st.ton].fg }}>{qteTxt(p.qte_actuelle, p.unity)}</Text>
              {p.seuil_critique ? <Text style={{ fontFamily: F.r, fontSize: 11, color: UI.soft }}>seuil {qteTxt(p.seuil_critique, p.unity)}</Text> : null}
            </View>
          </View>

          <View style={{ marginTop: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
              <Text style={{ fontFamily: F.m, fontSize: 12, color: UI.ink }}>Écoulé : {qteTxt(p.ecoule_total, p.unity)} sur {qteTxt(p.entre_total, p.unity)} entrés</Text>
              <Text style={{ fontFamily: F.b, fontSize: 12, color: STATUT[tonTaux(taux)].fg }}>{taux === null ? '—' : `${nombre(taux, 1)} %`}</Text>
            </View>
            <View style={{ height: 8, borderRadius: 999, backgroundColor: UI.piste, overflow: 'hidden', flexDirection: 'row' }}>
              <View style={{ width: `${p.entre_total ? (p.ventes.qte / p.entre_total) * 100 : 0}%`, backgroundColor: UI.vert }} />
              <View style={{ width: `${p.entre_total ? (p.sorties_hors_ventes / p.entre_total) * 100 : 0}%`, backgroundColor: '#8FBFA3', marginLeft: p.ventes.qte && p.sorties_hors_ventes ? 2 : 0 }} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 6 }}>
              {[[UI.vert, `Vendu ${qteTxt(p.ventes.qte, p.unity)}`], ['#8FBFA3', `Autres sorties ${qteTxt(p.sorties_hors_ventes, p.unity)}`], [UI.piste, `Restant ${qteTxt(p.qte_actuelle, p.unity)}`]].map(([c, l]) => (
                <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: c, borderWidth: c === UI.piste ? 1 : 0, borderColor: UI.champ }} />
                  <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>{l}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: UI.line }}>
            <Info label="Couverture" valeur={couvertureTxt(p.couverture_jours)} ton={p.statut === 'surveiller' || p.statut === 'critique' ? 'attention' : p.statut === 'rupture' ? 'critique' : undefined}
              sous={p.date_rupture_estimee ? `rupture vers le ${jourCourt(p.date_rupture_estimee)}` : p.statut === 'rupture' ? (p.jours_en_rupture !== null ? `en rupture depuis ${p.jours_en_rupture} j` : 'stock épuisé') : 'pas de rythme de sortie'} />
            <Info label="Vitesse de sortie" valeur={p.vitesse_jour ? `${nombre(p.vitesse_jour, 2)} ${p.unity}/j` : '—'} sous={SOURCE[p.source_vitesse]} />
            <Info label="Ventes payées" valeur={p.ventes.nb ? `${p.ventes.nb} vente(s)` : 'Aucune'} sous={p.ventes.nb ? `30 j : ${qteTxt(p.ventes.qte_30j, p.unity)} · 90 j : ${qteTxt(p.ventes.qte_90j, p.unity)}` : null} />
            <Info label="Dernière vente" valeur={p.ventes.derniere ? jourCourt(p.ventes.derniere) : '—'} sous={p.ventes.jours_depuis !== null ? `il y a ${p.ventes.jours_depuis} j` : null} ton={sansVente(p) ? 'attention' : undefined} />
            <Info label="Dernière entrée" valeur={jourCourt(p.derniere_entree)} sous={`${p.nb_entrees} apport(s) · ${p.nb_producteurs} producteur(s)`} />
            <Info label="Chiffre d’affaires" valeur={ca || '—'} sous={p.valeur_stock ? `stock : ${montant(p.valeur_stock, p.currency_cout || 'CDF')}` : null} />
          </View>

          {p.a_commander > 0 ? (
            <View style={{ marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: STATUT[st.ton].bg, flexDirection: large ? 'row' : 'column', alignItems: large ? 'center' : 'stretch', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: F.b, fontSize: 12.5, color: STATUT[st.ton].fg }}>À réapprovisionner : {qteTxt(p.a_commander, p.unity)}</Text>
                <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 2 }}>Pour couvrir {donnees?.horizon_reappro_jours || 30} jours de sorties{p.seuil_critique ? ' et reconstituer le seuil critique' : ''}.</Text>
              </View>
              <Bouton label="Approvisionner" icone="add-circle-outline" onPress={approvisionner} />
            </View>
          ) : sansVente(p) && p.jours_depuis_entree > 60 ? (
            <View style={{ marginTop: 12 }}><Alerte ton="info" icone="pricetag-outline" texte={`Aucune vente depuis 90 jours alors que le stock est entré il y a ${p.jours_depuis_entree} j : envisager une mise en ligne ou une promotion.`} /></View>
          ) : null}
        </View>
      </Carte>
    )
  }

  const colonnes = width >= 1300 ? 3 : large ? 2 : 1
  const rangees = []
  for (let i = 0; i < liste.length; i += colonnes) rangees.push(liste.slice(i, i + colonnes))

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Stock écoulé" subtitle="Ruptures, seuils et rotation" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={chargement} onRefresh={charger} colors={[UI.vert]} />}>
        <View style={{ width: '100%', maxWidth: 1240, alignSelf: 'center', gap: 14 }}>
          <View style={{ flexDirection: large ? 'row' : 'column', justifyContent: 'space-between', alignItems: large ? 'center' : 'stretch', gap: 10 }}>
            <View>
              <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink }}>Écoulement du stock</Text>
              <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 2 }}>{global.coopec?.cooperative || 'Coopérative'} · {nombre(rows.length)} produit(s) suivis · ventes analysées sur {donnees?.fenetre_ventes_jours || 90} jours</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Bouton label="Stock disponible" icone="cube-outline" variante="contour" onPress={() => navigation.navigate(routes['storage'])} style={large ? null : { flex: 1 }} />
              <Bouton label="Approvisionner" icone="add-circle-outline" onPress={approvisionner} style={large ? null : { flex: 1 }} />
            </View>
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Kpi icone="close-circle-outline" label="En rupture" valeur={nombre(s.rupture || 0)} detail={s.rupture ? 'Stock épuisé, ventes bloquées' : 'Aucun produit épuisé'} />
            <Kpi icone="warning-outline" label="Sous le seuil critique" valeur={nombre(s.critique || 0)} detail={`${s.surveiller || 0} à surveiller (≤ ${donnees?.seuil_surveillance_jours || 14} j de couverture)`} />
            <Kpi icone="trending-up-outline" label="Taux d’écoulement moyen" valeur={s.taux_ecoulement_moyen === null || s.taux_ecoulement_moyen === undefined ? '—' : `${nombre(s.taux_ecoulement_moyen, 1)} %`} detail={`${s.ventes_nb || 0} vente(s) payée(s) au total`} />
            <Kpi icone="hourglass-outline" label="Sans vente depuis 90 j" valeur={nombre(s.sans_vente_90j || 0)} detail="Produits en stock qui ne tournent pas" />
          </View>

          {erreur ? <Alerte ton="critique" icone="alert-circle-outline" titre="Chargement impossible" texte={erreur} /> : null}
          {donnees && !aTraiter.length ? (
            <Alerte ton="bon" icone="checkmark-circle-outline" titre="Aucune rupture ni alerte de seuil"
              texte={`Les ${rows.length} produits sont en stock, au-dessus de leur seuil critique, avec plus de ${donnees.seuil_surveillance_jours} jours de couverture au rythme actuel.`} />
          ) : null}
          {aTraiter.length ? (
            <Carte>
              <EnTete icone="alert-circle-outline" titre="À traiter en priorité" sousTitre={`${aTraiter.length} produit(s) · ${s.a_reapprovisionner || 0} à réapprovisionner`} />
              {aTraiter.map((p, i) => {
                const st = STATUT_ECOUL[p.statut]
                return (
                  <View key={p.id_produit} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: UI.line }}>
                    <SafeIcon IconComponent={Ionicons} name={st.icone} size={18} color={STATUT[st.ton].fg} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }} numberOfLines={1}>{p.produit}</Text>
                      <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }} numberOfLines={1}>
                        {st.label} · {qteTxt(p.qte_actuelle, p.unity)}{p.statut === 'rupture' && p.jours_en_rupture !== null ? ` depuis ${p.jours_en_rupture} j` : p.couverture_jours !== null ? ` · ${couvertureTxt(p.couverture_jours)} de couverture` : ''}
                      </Text>
                    </View>
                    {p.a_commander > 0 ? <Text style={{ fontFamily: F.b, fontSize: 12.5, color: STATUT[st.ton].fg }}>+{qteTxt(p.a_commander, p.unity)}</Text> : null}
                  </View>
                )
              })}
            </Carte>
          ) : null}

          <Carte style={{ paddingVertical: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingHorizontal: 12 }}>
              <SafeIcon IconComponent={Ionicons} name="search-outline" size={17} color={UI.soft} />
              <TextInput value={recherche} onChangeText={setRecherche} placeholder="Rechercher un produit ou une catégorie" placeholderTextColor={UI.soft}
                style={{ flex: 1, paddingVertical: 10, fontFamily: F.r, fontSize: 13.5, color: UI.ink, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) }} />
              {recherche ? <Pressable onPress={() => setRecherche('')} hitSlop={8}><SafeIcon IconComponent={Ionicons} name="close-circle" size={17} color={UI.soft} /></Pressable> : null}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              {FILTRES.map(([id, l]) => <Puce key={id} label={l} compte={comptes[id]} actif={filtre === id} onPress={() => setFiltre(id)} />)}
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

          {chargement && !donnees ? <ActivityIndicator color={UI.vert} style={{ marginTop: 30 }} />
            : !liste.length ? (
              <Carte>
                <View style={{ alignItems: 'center', paddingVertical: 24, gap: 6 }}>
                  <SafeIcon IconComponent={Ionicons} name={rows.length ? 'funnel-outline' : 'cube-outline'} size={30} color={UI.soft} />
                  <Text style={{ fontFamily: F.m, fontSize: 14, color: UI.ink }}>{rows.length ? (filtre === 'rupture' ? 'Aucun produit en rupture' : 'Aucun produit ne correspond') : 'Aucun produit suivi'}</Text>
                  <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, textAlign: 'center' }}>{rows.length ? 'Modifiez la recherche ou le filtre.' : 'Le suivi commence avec le premier approvisionnement.'}</Text>
                </View>
              </Carte>
            ) : rangees.map((r, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 14, alignItems: 'stretch' }}>
                {r.map((p) => <React.Fragment key={p.id_produit}>{carteProduit(p)}</React.Fragment>)}
                {r.length < colonnes ? Array.from({ length: colonnes - r.length }).map((_, k) => <View key={`v${k}`} style={{ flex: 1 }} />) : null}
              </View>
            ))}

          {donnees ? (
            <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, lineHeight: 17 }}>
              Méthode : écoulé = total entré − stock actuel (ventes et autres sorties). Vitesse = ventes payées des {donnees.fenetre_ventes_jours} derniers jours ; sans vente récente, sorties moyennes depuis la première entrée. Couverture = stock ÷ vitesse. Réapprovisionnement suggéré = {donnees.horizon_reappro_jours} jours de sorties + seuil critique − stock.
            </Text>
          ) : null}
        </View>
      </ScrollView>
    </View>
  )
}
