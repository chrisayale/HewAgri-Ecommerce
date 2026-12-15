import * as React from 'react'
import { View, Text, TextInput, ScrollView, Pressable, ActivityIndicator, RefreshControl, Image, Platform, Share, useWindowDimensions } from 'react-native'
import { Title } from '../../components/Title/Title'
import { onRunExternalRQST } from '../../services/communications'
import { routes } from '../../assets/helper/helper.routes'
import { SafeIcon, Ionicons } from '../../components/Icon/Icon'
import { UI, F, STATUT, Pastille, nombre, montant, normaliser } from '../Credits/creditUI'
import { Carte, EnTete, Kpi, Alerte } from '../Approvisionnement/approUI'
import { Puce, Bouton, jourCourt, qteTxt } from './Stocklisteproduits'

// État de stock valorisé (inventaire théorique) de la coopérative.
// Croise GET /stocks/stock/parproduit/:id (quantités, coût, prix du marché)
// et GET /stocks/stock/ecoulement/:id (entrées, sorties, ventes).

const STATUT_LIGNE = {
  rupture: { label: 'Rupture', ton: 'critique', icone: 'close-circle-outline' },
  critique: { label: 'Sous le seuil', ton: 'attention', icone: 'warning-outline' },
  surveiller: { label: 'À surveiller', ton: 'info', icone: 'eye-outline' },
  ok: { label: 'Suffisant', ton: 'bon', icone: 'checkmark-circle-outline' },
}
const TRIS = [['valeur', 'Valeur'], ['marge', 'Marge'], ['quantite', 'Quantité'], ['ecoulement', 'Écoulement'], ['nom', 'Nom']]
const parDevise = (lignes, cle, devise) => lignes.reduce((acc, l) => {
  const v = l[cle]; const d = l[devise] || 'CDF'
  if (v !== null && v !== undefined) acc[d] = (acc[d] || 0) + v
  return acc
}, {})
const texteDevises = (o) => Object.entries(o).map(([d, v]) => montant(v, d)).join(' + ') || '—'

export const StoreStateScreen = ({ navigation }) => {
  const { width } = useWindowDimensions()
  const large = width >= 900
  const tableau = width >= 1100
  const { idcooperative } = global
  const [stock, setStock] = React.useState(null)
  const [ecoul, setEcoul] = React.useState(null)
  const [chargement, setChargement] = React.useState(false)
  const [erreur, setErreur] = React.useState(null)
  const [message, setMessage] = React.useState(null)
  const [maj, setMaj] = React.useState(null)
  const [recherche, setRecherche] = React.useState('')
  const [categorie, setCategorie] = React.useState('toutes')
  const [tri, setTri] = React.useState('valeur')

  const charger = React.useCallback(() => {
    setChargement(true)
    let restant = 2
    const fin = () => { restant -= 1; if (!restant) { setChargement(false); setMaj(new Date()) } }
    onRunExternalRQST({ method: 'GET', url: `/stocks/stock/parproduit/${idcooperative}` }, (err, done) => {
      if (done && done.status === 200) { setStock(done.data?.rows || []); setErreur(null) } else setErreur('L’état de stock n’a pas pu être chargé. Vérifiez la connexion puis actualisez.')
      fin()
    })
    onRunExternalRQST({ method: 'GET', url: `/stocks/stock/ecoulement/${idcooperative}` }, (err, done) => {
      if (done && done.status === 200) setEcoul(done.data); fin()
    })
  }, [idcooperative])
  React.useEffect(() => { charger() }, [charger])

  // Une ligne d'inventaire par produit.
  const lignes = React.useMemo(() => {
    const flux = new Map((ecoul?.rows || []).map((e) => [e.id_produit, e]))
    return (stock || []).map((p) => {
      const e = flux.get(p.id_produit) || {}
      const qte = Number(p.qte_totale_disponible) || 0
      const cout = Number(p.cout_unitaire) || null
      const prix = Number(p.prix_en_ligne) || null
      const memeDevise = cout && prix && (p.currency_cout || 'CDF') === (p.currency_en_ligne || 'CDF')
      return {
        id: p.id_produit, produit: p.produit, image: p.image, categorie: p.categorie || 'Sans catégorie', unity: p.unity || 'kg',
        qte, qte_kg: Number(p.qte_totale_disponible_kg) || null, seuil: p.seuil_critique || 0,
        statut: e.statut || p.statut || 'ok', entre: e.entre_total ?? null, ecoule: e.ecoule_total ?? null, vendu: e.ventes?.qte ?? null, taux: e.taux_ecoulement ?? null,
        cout, devise_cout: p.currency_cout || 'CDF', valeur_cout: p.valeur_stock ?? (cout ? qte * cout : null),
        prix, devise_prix: p.currency_en_ligne || 'CDF', valeur_marche: prix ? qte * prix : null,
        marge_unitaire: memeDevise ? prix - cout : null, marge_pct: memeDevise ? ((prix - cout) / cout) * 100 : null,
        marge_totale: memeDevise ? (prix - cout) * qte : null,
        en_ligne: !!p.est_en_ligne, qte_en_ligne: p.qte_en_ligne || 0,
        lots: (p.lots || []).length, producteurs: p.nb_producteurs || 0, derniere_entree: p.derniere_entree, age: p.age_plus_ancien_jours,
      }
    })
  }, [stock, ecoul])

  const categories = React.useMemo(() => {
    const m = new Map()
    lignes.forEach((l) => {
      const c = m.get(l.categorie) || { nom: l.categorie, produits: 0, valeur: {}, qte_kg: 0 }
      c.produits += 1; c.qte_kg += l.qte_kg || 0
      if (l.valeur_cout) c.valeur[l.devise_cout] = (c.valeur[l.devise_cout] || 0) + l.valeur_cout
      m.set(l.categorie, c)
    })
    return [...m.values()].sort((a, b) => (b.valeur.CDF || 0) - (a.valeur.CDF || 0))
  }, [lignes])

  const totaux = React.useMemo(() => ({
    cout: parDevise(lignes, 'valeur_cout', 'devise_cout'),
    marche: parDevise(lignes, 'valeur_marche', 'devise_prix'),
    marge: parDevise(lignes, 'marge_totale', 'devise_prix'),
    kg: lignes.reduce((s, l) => s + (l.qte_kg || 0), 0),
    sansCout: lignes.filter((l) => l.qte > 0 && !l.cout).length,
    sansPrix: lignes.filter((l) => l.qte > 0 && !l.prix).length,
    sousCout: lignes.filter((l) => l.marge_unitaire !== null && l.marge_unitaire < 0),
    alertes: lignes.filter((l) => l.statut !== 'ok').length,
    enLigne: lignes.filter((l) => l.en_ligne).length,
    lots: lignes.reduce((s, l) => s + l.lots, 0),
  }), [lignes])
  const margePct = totaux.cout.CDF ? ((totaux.marge.CDF || 0) / totaux.cout.CDF) * 100 : null

  const liste = React.useMemo(() => {
    const q = normaliser(recherche.trim())
    const l = lignes.filter((x) => (categorie === 'toutes' || x.categorie === categorie) && (!q || normaliser(`${x.produit} ${x.categorie}`).includes(q)))
    const v = (x, k) => (x[k] === null || x[k] === undefined ? -Infinity : x[k])
    return l.sort((a, b) => tri === 'nom' ? a.produit.localeCompare(b.produit)
      : tri === 'marge' ? v(b, 'marge_totale') - v(a, 'marge_totale')
        : tri === 'quantite' ? (b.qte_kg || b.qte) - (a.qte_kg || a.qte)
          : tri === 'ecoulement' ? v(b, 'taux') - v(a, 'taux')
            : v(b, 'valeur_cout') - v(a, 'valeur_cout'))
  }, [lignes, recherche, categorie, tri])

  const horodatage = maj ? `${maj.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })} à ${maj.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : '…'

  const exporter = async () => {
    const entete = ['Produit', 'Catégorie', 'Unité', 'Entré', 'Écoulé', 'Stock', 'Seuil critique', 'Statut', 'Coût unitaire', 'Devise coût', 'Valeur au coût', 'Prix marché', 'Devise prix', 'Valeur marché', 'Marge unitaire', 'Marge %', 'Lots', 'Producteurs', 'Dernière entrée']
    const cel = (x) => { const s = x === null || x === undefined ? '' : String(x); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
    const dec = (n, d = 2) => (n === null || n === undefined ? '' : String(Math.round(n * 10 ** d) / 10 ** d).replace('.', ','))
    const csv = [entete, ...liste.map((l) => [l.produit, l.categorie, l.unity, dec(l.entre), dec(l.ecoule), dec(l.qte), dec(l.seuil), STATUT_LIGNE[l.statut]?.label, dec(l.cout), l.devise_cout, dec(l.valeur_cout), dec(l.prix), l.devise_prix, dec(l.valeur_marche), dec(l.marge_unitaire), dec(l.marge_pct, 1), l.lots, l.producteurs, jourCourt(l.derniere_entree)])]
      .map((r) => r.map(cel).join(';')).join('\n')
    const nom = `etat-de-stock-${new Date().toISOString().slice(0, 10)}.csv`
    try {
      if (Platform.OS === 'web') {
        const { URL: Url, Blob: Fichier, document: doc } = globalThis
        const url = Url.createObjectURL(new Fichier(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
        const a = doc.createElement('a'); a.href = url; a.download = nom; a.click(); Url.revokeObjectURL(url)
      } else await Share.share({ title: nom, message: csv })
      setMessage({ ton: 'bon', texte: `État de stock exporté (${liste.length} produit(s)) : ${nom}` })
    } catch { setMessage({ ton: 'critique', texte: 'L’export a échoué.' }) }
  }

  // ---------- Cellules ----------
  const Vignette = ({ l, taille = 40 }) => (l.image
    ? <Image source={{ uri: l.image }} style={{ width: taille, height: taille, borderRadius: 10, backgroundColor: UI.piste }} />
    : <View style={{ width: taille, height: taille, borderRadius: 10, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}><SafeIcon IconComponent={Ionicons} name="cube-outline" size={taille / 2} color={UI.vert} /></View>)
  const Marge = ({ l }) => (l.marge_pct === null ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.soft }}>—</Text>
    : <Text style={{ fontFamily: F.b, fontSize: 12.5, color: l.marge_pct < 0 ? STATUT.critique.fg : UI.vert }}>{l.marge_pct > 0 ? '+' : ''}{nombre(l.marge_pct, 1)} %</Text>)

  const COLS = [
    ['Produit', 2.4, 'left'], ['Entré', 1], ['Écoulé', 1], ['Stock', 1.1], ['Statut', 1.1, 'center'], ['Coût unit.', 0.9], ['Valeur au coût', 1.3], ['Prix marché', 0.9], ['Valeur marché', 1.3], ['Marge', 1.1],
  ]
  const Cellule = ({ i, children }) => (
    <View style={{ flex: COLS[i][1], alignItems: COLS[i][2] === 'left' ? 'flex-start' : COLS[i][2] === 'center' ? 'center' : 'flex-end', paddingHorizontal: 6, minWidth: 0 }}>{children}</View>
  )
  const T = ({ children, b, c, s = 12.5 }) => <Text style={{ fontFamily: b ? F.b : F.r, fontSize: s, color: c || UI.ink }} numberOfLines={1}>{children}</Text>

  const ligneTableau = (l, i) => {
    const st = STATUT_LIGNE[l.statut] || STATUT_LIGNE.ok
    return (
      <View key={l.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, backgroundColor: i % 2 ? UI.blanc : '#FAFCFB', borderTopWidth: 1, borderTopColor: UI.line }}>
        <Cellule i={0}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%' }}>
            <Vignette l={l} taille={34} />
            <View style={{ minWidth: 0, flex: 1 }}>
              <T b>{l.produit}</T>
              <T s={11} c={UI.muted}>{l.categorie} · {l.lots} lot(s) · {l.producteurs} prod.{l.en_ligne ? ' · en ligne' : ''}</T>
            </View>
          </View>
        </Cellule>
        <Cellule i={1}><T c={UI.muted}>{l.entre === null ? '—' : nombre(l.entre, 2)}</T></Cellule>
        <Cellule i={2}><T c={UI.muted}>{l.ecoule === null ? '—' : nombre(l.ecoule, 2)}</T>{l.taux !== null ? <T s={10.5} c={UI.soft}>{nombre(l.taux, 1)} %</T> : null}</Cellule>
        <Cellule i={3}><T b>{qteTxt(l.qte, l.unity)}</T>{l.seuil ? <T s={10.5} c={UI.soft}>seuil {nombre(l.seuil, 2)}</T> : null}</Cellule>
        <Cellule i={4}><Pastille label={st.label} ton={st.ton} /></Cellule>
        <Cellule i={5}><T>{l.cout ? nombre(l.cout, 2) : '—'}</T></Cellule>
        <Cellule i={6}><T b>{l.valeur_cout ? montant(l.valeur_cout, l.devise_cout) : '—'}</T></Cellule>
        <Cellule i={7}><T>{l.prix ? nombre(l.prix, 2) : '—'}</T></Cellule>
        <Cellule i={8}><T>{l.valeur_marche ? montant(l.valeur_marche, l.devise_prix) : '—'}</T></Cellule>
        <Cellule i={9}><Marge l={l} /></Cellule>
      </View>
    )
  }

  const carteMobile = (l) => {
    const st = STATUT_LIGNE[l.statut] || STATUT_LIGNE.ok
    const champs = [
      ['Entré', l.entre === null ? '—' : qteTxt(l.entre, l.unity)], ['Écoulé', l.ecoule === null ? '—' : `${qteTxt(l.ecoule, l.unity)}${l.taux !== null ? ` (${nombre(l.taux, 1)} %)` : ''}`],
      ['Coût unitaire', l.cout ? `${nombre(l.cout, 2)} ${l.devise_cout}` : '—'], ['Valeur au coût', l.valeur_cout ? montant(l.valeur_cout, l.devise_cout) : '—'],
      ['Prix marché', l.prix ? `${nombre(l.prix, 2)} ${l.devise_prix}` : '—'], ['Valeur marché', l.valeur_marche ? montant(l.valeur_marche, l.devise_prix) : '—'],
      ['Dernière entrée', jourCourt(l.derniere_entree)], ['Lots · producteurs', `${l.lots} · ${l.producteurs}`],
    ]
    return (
      <Carte key={l.id} style={{ padding: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Vignette l={l} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: F.b, fontSize: 14.5, color: UI.ink }} numberOfLines={1}>{l.produit}</Text>
            <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }} numberOfLines={1}>{l.categorie}{l.en_ligne ? ' · en ligne' : ''}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontFamily: F.b, fontSize: 16, color: UI.ink }}>{qteTxt(l.qte, l.unity)}</Text>
            <Pastille label={st.label} ton={st.ton} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: UI.line }}>
          {champs.map(([k, v]) => (
            <View key={k} style={{ width: '50%', paddingVertical: 4, paddingRight: 6 }}>
              <Text style={{ fontFamily: F.r, fontSize: 11, color: UI.muted }}>{k}</Text>
              <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink }} numberOfLines={1}>{v}</Text>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: UI.line }}>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>Marge brute potentielle</Text>
          <Text style={{ fontFamily: F.b, fontSize: 12.5, color: l.marge_totale === null ? UI.soft : l.marge_totale < 0 ? STATUT.critique.fg : UI.vert }}>
            {l.marge_totale === null ? '—' : `${montant(l.marge_totale, l.devise_prix)} (${l.marge_pct > 0 ? '+' : ''}${nombre(l.marge_pct, 1)} %)`}
          </Text>
        </View>
      </Carte>
    )
  }

  const maxCat = Math.max(1, ...categories.map((c) => c.valeur.CDF || 0))

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="État de stock" subtitle="Inventaire valorisé par produit" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={chargement} onRefresh={charger} colors={[UI.vert]} />}>
        <View style={{ width: '100%', maxWidth: 1240, alignSelf: 'center', gap: 14 }}>
          <View style={{ flexDirection: large ? 'row' : 'column', justifyContent: 'space-between', alignItems: large ? 'center' : 'stretch', gap: 10 }}>
            <View style={{ flexShrink: 1 }}>
              <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink }}>État de stock au {horodatage}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 2 }}>{global.coopec?.cooperative || 'Coopérative'} · {nombre(lignes.length)} produit(s) · {nombre(totaux.lots)} lot(s) · inventaire théorique</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Bouton label="Actualiser" icone="refresh-outline" variante="contour" onPress={charger} desactive={chargement} style={large ? null : { flex: 1 }} />
              <Bouton label="Exporter (CSV)" icone="download-outline" onPress={exporter} desactive={!liste.length} style={large ? null : { flex: 1 }} />
            </View>
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Kpi icone="wallet-outline" label="Valeur au coût" valeur={texteDevises(totaux.cout)} detail={totaux.sansCout ? `${totaux.sansCout} produit(s) sans coût connu` : 'Coût d’approvisionnement'} />
            <Kpi icone="pricetags-outline" label="Valeur au prix du marché" valeur={texteDevises(totaux.marche)} detail={totaux.sansPrix ? `${totaux.sansPrix} produit(s) sans prix` : 'Prix affiché, commissions incluses'} />
            <Kpi icone="trending-up-outline" label="Marge brute potentielle" valeur={texteDevises(totaux.marge)} detail={margePct !== null ? `${margePct >= 0 ? '+' : ''}${nombre(margePct, 1)} % du coût, avant commissions` : 'Avant commissions'} />
            <Kpi icone="scale-outline" label="Volume en magasin" valeur={`${nombre(totaux.kg, 0)} kg`} detail={`${totaux.alertes} alerte(s) · ${totaux.enLigne} produit(s) en ligne`} />
          </View>

          {erreur ? <Alerte ton="critique" icone="alert-circle-outline" titre="Chargement impossible" texte={erreur} /> : null}
          {message ? <Alerte ton={message.ton} icone={message.ton === 'bon' ? 'checkmark-circle-outline' : 'alert-circle-outline'} texte={message.texte} /> : null}
          {totaux.sousCout.length ? (
            <Alerte ton="critique" icone="trending-down-outline" titre="Prix sous le coût d’approvisionnement"
              texte={`${totaux.sousCout.map((l) => l.produit).join(', ')} : le prix du marché ne couvre pas le coût d’achat.`}
              action={<Pressable onPress={() => navigation.navigate(routes['storage'])}><Text style={{ fontFamily: F.b, fontSize: 12.5, color: STATUT.critique.fg, marginTop: 6 }}>Revoir les prix →</Text></Pressable>} />
          ) : null}
          {totaux.alertes ? (
            <Alerte icone="warning-outline" titre={`${totaux.alertes} produit(s) en alerte`} texte="Ruptures, seuils critiques ou couverture inférieure à 14 jours."
              action={<Pressable onPress={() => navigation.navigate(routes['storagefinished'])}><Text style={{ fontFamily: F.b, fontSize: 12.5, color: STATUT.attention.fg, marginTop: 6 }}>Voir l’écoulement →</Text></Pressable>} />
          ) : null}

          {categories.length > 1 ? (
            <Carte>
              <EnTete icone="pie-chart-outline" titre="Répartition par catégorie" sousTitre="Part de la valeur au coût (CDF)" />
              <View style={{ gap: 10 }}>
                {categories.map((c) => {
                  const v = c.valeur.CDF || 0
                  const part = totaux.cout.CDF ? (v / totaux.cout.CDF) * 100 : 0
                  return (
                    <Pressable key={c.nom} onPress={() => setCategorie(categorie === c.nom ? 'toutes' : c.nom)} style={{ flexDirection: large ? 'row' : 'column', alignItems: large ? 'center' : 'stretch', gap: large ? 12 : 4 }}>
                      <View style={{ width: large ? 220 : '100%', flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={{ fontFamily: categorie === c.nom ? F.b : F.m, fontSize: 12.5, color: UI.ink }} numberOfLines={1}>{c.nom}</Text>
                        {!large ? <Text style={{ fontFamily: F.b, fontSize: 12, color: UI.ink }}>{nombre(part, 1)} %</Text> : null}
                      </View>
                      <View style={{ flex: large ? 1 : undefined, height: 10, borderRadius: 4, backgroundColor: UI.piste, overflow: 'hidden' }}>
                        <View style={{ width: `${(v / maxCat) * 100}%`, height: '100%', borderRadius: 4, backgroundColor: UI.vert, opacity: categorie === 'toutes' || categorie === c.nom ? 1 : 0.35 }} />
                      </View>
                      <Text style={{ width: large ? 300 : undefined, fontFamily: F.r, fontSize: 12, color: UI.muted, textAlign: large ? 'right' : 'left' }}>
                        {large ? <Text style={{ fontFamily: F.b, color: UI.ink }}>{nombre(part, 1)} % · </Text> : null}{texteDevises(c.valeur)} · {c.produits} produit(s) · {nombre(c.qte_kg, 0)} kg
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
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
              <Puce label="Toutes" compte={lignes.length} actif={categorie === 'toutes'} onPress={() => setCategorie('toutes')} />
              {categories.map((c) => <Puce key={c.nom} label={c.nom} compte={c.produits} actif={categorie === c.nom} onPress={() => setCategorie(c.nom)} />)}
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

          {chargement && !stock ? <ActivityIndicator color={UI.vert} style={{ marginTop: 30 }} />
            : !liste.length ? (
              <Carte>
                <View style={{ alignItems: 'center', paddingVertical: 24, gap: 6 }}>
                  <SafeIcon IconComponent={Ionicons} name="clipboard-outline" size={30} color={UI.soft} />
                  <Text style={{ fontFamily: F.m, fontSize: 14, color: UI.ink }}>{lignes.length ? 'Aucun produit ne correspond' : 'Aucun produit en stock'}</Text>
                  <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, textAlign: 'center' }}>{lignes.length ? 'Modifiez la recherche ou la catégorie.' : 'L’état de stock se remplit avec les approvisionnements.'}</Text>
                </View>
              </Carte>
            ) : tableau ? (
              <Carte style={{ padding: 0, overflow: 'hidden' }}>
                <View style={{ flexDirection: 'row', paddingVertical: 10, backgroundColor: UI.piste }}>
                  {COLS.map(([t], i) => <Cellule key={t} i={i}><T b s={11.5} c={UI.muted}>{t}</T></Cellule>)}
                </View>
                {liste.map(ligneTableau)}
                <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderTopWidth: 2, borderTopColor: UI.champ, backgroundColor: UI.vertPale }}>
                  <Cellule i={0}><T b>Total · {liste.length} produit(s)</T></Cellule>
                  <Cellule i={1}><T> </T></Cellule><Cellule i={2}><T> </T></Cellule>
                  <Cellule i={3}><T b>{nombre(liste.reduce((s, l) => s + (l.qte_kg || 0), 0), 0)} kg</T></Cellule>
                  <Cellule i={4}><T> </T></Cellule><Cellule i={5}><T> </T></Cellule>
                  <Cellule i={6}><T b>{texteDevises(parDevise(liste, 'valeur_cout', 'devise_cout'))}</T></Cellule>
                  <Cellule i={7}><T> </T></Cellule>
                  <Cellule i={8}><T b>{texteDevises(parDevise(liste, 'valeur_marche', 'devise_prix'))}</T></Cellule>
                  <Cellule i={9}><T b c={UI.vert}>{texteDevises(parDevise(liste, 'marge_totale', 'devise_prix'))}</T></Cellule>
                </View>
              </Carte>
            ) : (
              <View style={{ gap: 10 }}>
                {liste.map(carteMobile)}
                <Carte style={{ backgroundColor: UI.vertPale }}>
                  <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }}>Total · {liste.length} produit(s) · {nombre(liste.reduce((s, l) => s + (l.qte_kg || 0), 0), 0)} kg</Text>
                  <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 4 }}>Valeur au coût : <Text style={{ fontFamily: F.b, color: UI.ink }}>{texteDevises(parDevise(liste, 'valeur_cout', 'devise_cout'))}</Text></Text>
                  <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>Valeur marché : <Text style={{ fontFamily: F.b, color: UI.ink }}>{texteDevises(parDevise(liste, 'valeur_marche', 'devise_prix'))}</Text></Text>
                  <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>Marge brute potentielle : <Text style={{ fontFamily: F.b, color: UI.vert }}>{texteDevises(parDevise(liste, 'marge_totale', 'devise_prix'))}</Text></Text>
                </Carte>
              </View>
            )}

          <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, lineHeight: 17 }}>
            Inventaire théorique (stock enregistré, sans comptage physique). Entré = total des approvisionnements ; écoulé = entré − stock (ventes et autres sorties). Valeur au coût = stock × coût d’approvisionnement de référence. Valeur marché = stock × prix affiché sur la boutique (commissions KivuGreen et coopérative incluses) ; la marge brute potentielle est calculée avant ces commissions.
          </Text>
        </View>
      </ScrollView>
    </View>
  )
}
