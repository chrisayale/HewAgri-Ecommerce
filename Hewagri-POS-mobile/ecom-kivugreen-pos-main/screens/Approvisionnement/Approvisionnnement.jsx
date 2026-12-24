import * as React from 'react'
import { View, Text, TextInput, ScrollView, Pressable, Platform, KeyboardAvoidingView, ActivityIndicator, Image, useWindowDimensions } from 'react-native'
import { Title } from '../../components/Title/Title'
import { onRunExternalRQST } from '../../services/communications'
import { addDays, formatDate } from '../../assets/helper/helper.all'
import DialogBox from 'react-native-dialogbox'
import DatePicker from 'react-native-date-picker'
import PosPrinter from 'react-native-pos-printer'
import { SafeIcon, Ionicons } from '../../components/Icon/Icon'
import { UI, F, STATUT, nombre, montant, dateCourte, nomComplet, normaliser } from '../Credits/creditUI'
import { Carte, EnTete, Alerte, Avatar, Etapes, unite } from './approUI'
import { ParcellesOrigine, ORIGINE_VIDE, calculerOrigine, origineVersServeur, repartirAuProrata, texteOrigine } from './ParcellesOrigine'

// Approvisionnement - étape 2 : saisie des produits livrés par un membre,
// puis validation (POST /stocks/stock/in) et impression du reçu.

const isWeb = Platform.OS === 'web'

// Même convention de saison agricole que ParcellesManager.jsx (campagne A/B/C + année).
const SAISON_OPTIONS = [
  { id: 'A', label: 'Saison A', mois: 'septembre à janvier' },
  { id: 'B', label: 'Saison B', mois: 'février à juin' },
  { id: 'C', label: 'Saison C', mois: 'juillet à août' },
]
const ANNEE_COURANTE = new Date().getFullYear()
const ANNEES_OPTIONS = [0, 1, 2, 3, 4].map((o) => ANNEE_COURANTE - o)
const saisonDuMois = (m) => (m >= 8 ? 'A' : m === 0 ? 'A' : m <= 5 ? 'B' : 'C')
const QTE_MAX = 49999
const aujourdhuiISO = () => new Date().toISOString().split('T')[0]
const isoVersFr = (iso) => { const [y, m, d] = String(iso || '').split('-'); return y && m && d ? `${d}-${m}-${y}` : '' }
const nombreSaisi = (v) => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : NaN }
const prixU = (v, d = 'CDF') => `${nombre(v, 2)} ${d}`
const FORM_VIDE = () => ({ produit: null, qte: '', prix: '', currency: 'CDF', date: aujourdhuiISO() })


export const ApprovionnementScreen = ({ route, navigation }) => {
  const { item, products: produitsRoute, customer: membreRoute } = route.params || {}
  const ref = React.useRef()
  const { width } = useWindowDimensions()
  const large = width >= 900
  const { idcooperative, user = {}, token } = global
  const { nom, postnom, phone, realid } = user
  const [, id_customer] = String(item || '').split('.')

  const [products, setProducts] = React.useState(produitsRoute || [])
  const [customer, setCustomer] = React.useState(membreRoute && membreRoute.nom ? membreRoute : {})
  const [chargementMembre, setChargementMembre] = React.useState(false)
  const [historiqueMembre, setHistoriqueMembre] = React.useState([])
  const [saison, setSaison] = React.useState(saisonDuMois(new Date().getMonth()))
  const [anneeSaison, setAnneeSaison] = React.useState(String(ANNEE_COURANTE))
  const [form, setForm] = React.useState(FORM_VIDE())
  const [origine, setOrigine] = React.useState(ORIGINE_VIDE())
  const [parcelles, setParcelles] = React.useState([])
  const [etatParcelles, setEtatParcelles] = React.useState('chargement')
  const [tente, setTente] = React.useState(false)
  const [rechercheProduit, setRechercheProduit] = React.useState('')
  const [items, setItems] = React.useState([])
  const [envoi, setEnvoi] = React.useState(false)
  const [message, setMessage] = React.useState(null)
  const [resultat, setResultat] = React.useState(null)
  const [dateOuverte, setDateOuverte] = React.useState(false)

  const idMembre = customer?.id || id_customer

  // Une seule parcelle : elle est proposée d'office.
  const origineParDefaut = (liste) => ({ ...ORIGINE_VIDE(), ids: liste.length === 1 ? [Number(liste[0].id)] : [] })
  const chargerParcelles = React.useCallback(() => {
    if (!idMembre) return
    setEtatParcelles('chargement')
    onRunExternalRQST({ method: 'GET', url: `/parcelles/byuser/${idMembre}` }, (err, done) => {
      if (!done || done.status !== 200) return setEtatParcelles('erreur')
      // Parcelles exploitées d'abord ; les autres restent proposées (production d'une saison passée).
      const liste = (done.data?.rows || []).slice().sort((a, b) => ((a.statut || 'active') === 'active' ? 0 : 1) - ((b.statut || 'active') === 'active' ? 0 : 1) || String(a.code_parcelle).localeCompare(String(b.code_parcelle)))
      setParcelles(liste)
      setEtatParcelles('pret')
      setOrigine((o) => (o.ids.length ? o : origineParDefaut(liste)))
    })
  }, [idMembre])
  React.useEffect(() => { chargerParcelles() }, [chargerParcelles])

  React.useEffect(() => {
    if (!customer?.nom && id_customer) {
      setChargementMembre(true)
      onRunExternalRQST({ method: 'GET', url: `/users/user/${id_customer}` }, (err, done) => {
        setChargementMembre(false)
        if (done && done.status === 200) setCustomer(done.data)
        else setMessage({ ton: 'critique', titre: 'Membre introuvable', texte: 'Impossible de charger le producteur. Revenez à l’étape précédente et sélectionnez-le à nouveau.' })
      })
    }
    if (!products.length) {
      onRunExternalRQST({ method: 'GET', url: '/produits/list?scope=production' }, (err, done) => {
        if (done && done.status === 200) setProducts(done.data?.rows || [])
      })
    }
    if (id_customer) {
      onRunExternalRQST({ method: 'GET', url: `/stocks/byuser/historiques/${id_customer}` }, (err, done) => {
        if (done && done.status === 200) setHistoriqueMembre(done.data?.rows || [])
      })
    }
    if (!isWeb) PosPrinter.init(false).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---------- Données dérivées ----------
  const produitChoisi = products.find((p) => Number(p.id) === Number(form.produit)) || null
  // Vente en gros : un produit rattaché à un emballage (ex. « Sac bande rouge » de
  // 170 kg) est déposé, stocké et vendu PAR EMBALLAGE.
  const uniteChoisie = (produitChoisi?.id_emballage && produitChoisi?.unite_mesure) || produitChoisi?.__tbl_ecom_unitesmesure?.unity || produitChoisi?.unite_mesure || 'unité'
  const kgParUnite = produitChoisi?.id_emballage ? Number(produitChoisi?.equivalence_kg) || null : null
  const dernierDuProduit = React.useMemo(() => {
    if (!produitChoisi) return null
    return historiqueMembre.filter((h) => Number(h.TblEcomProduitId) === Number(produitChoisi.id)).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0] || null
  }, [produitChoisi, historiqueMembre])
  const produitsHabituels = React.useMemo(() => {
    const c = {}
    historiqueMembre.forEach((h) => { c[h.TblEcomProduitId] = (c[h.TblEcomProduitId] || 0) + 1 })
    return Object.keys(c).map(Number).sort((a, b) => c[b] - c[a])
  }, [historiqueMembre])
  const produitsFiltres = React.useMemo(() => {
    const q = normaliser(rechercheProduit.trim())
    const l = products.filter((p) => !q || normaliser(`${p.produit} ${p.__tbl_ecom_category?.category || ''}`).includes(q))
    return l.sort((a, b) => {
      const ia = produitsHabituels.indexOf(Number(a.id)), ib = produitsHabituels.indexOf(Number(b.id))
      if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib)
      return String(a.produit).localeCompare(String(b.produit))
    })
  }, [products, rechercheProduit, produitsHabituels])

  const qte = nombreSaisi(form.qte)
  const prix = nombreSaisi(form.prix)
  const repartition = calculerOrigine(origine, parcelles, qte)
  const erreurs = {
    parcelles: etatParcelles === 'pret' ? repartition.erreur : 'Les parcelles du membre ne sont pas encore chargées.',
    produit: !form.produit ? 'Choisissez le produit livré.' : null,
    qte: !form.qte ? 'Indiquez la quantité.' : !(qte > 0) ? 'La quantité doit être supérieure à 0.' : qte > QTE_MAX ? `Maximum ${nombre(QTE_MAX)} par ligne.` : null,
    prix: !form.prix ? 'Indiquez le prix unitaire.' : !(prix > 0) ? 'Le prix doit être supérieur à 0.' : null,
    date: !form.date ? 'Indiquez la date de production.' : form.date > aujourdhuiISO() ? 'La date ne peut pas être dans le futur.' : null,
  }
  const formValide = !Object.values(erreurs).some(Boolean)
  const sousTotal = qte > 0 && prix > 0 ? qte * prix : 0

  const totaux = React.useMemo(() => {
    const parDevise = {}, parUnite = {}
    items.forEach((i) => {
      parDevise[i.currency] = (parDevise[i.currency] || 0) + i.qte * i.prix_unitaire
      parUnite[i.unity] = (parUnite[i.unity] || 0) + i.qte
    })
    return { parDevise, parUnite }
  }, [items])
  // Produits de cette livraison déjà rattachés à chaque parcelle.
  const produitsParParcelle = React.useMemo(() => {
    const r = {}
    items.forEach((i) => i.parcelles.forEach((p) => { r[p.id_parcelle] = [...(r[p.id_parcelle] || []), i.produit_name] }))
    return r
  }, [items])
  const texteTotaux = Object.entries(totaux.parDevise).map(([d, v]) => montant(v, d)).join(' + ') || montant(0)
  const texteQuantites = Object.entries(totaux.parUnite).map(([u, v]) => `${nombre(v, 2)} ${u}`).join(' · ')

  // Une seule devise par approvisionnement : le reçu, la valorisation serveur
  // et les déductions additionnent les montants sans conversion.
  const deviseVerrouillee = items[0]?.currency || null
  React.useEffect(() => { if (deviseVerrouillee && form.currency !== deviseVerrouillee) setForm((f) => ({ ...f, currency: deviseVerrouillee })) }, [deviseVerrouillee, form.currency])
  const majForm = (champ, valeur) => setForm((f) => ({ ...f, [champ]: valeur }))
  const choisirProduit = (p) => {
    const dernier = historiqueMembre.filter((h) => Number(h.TblEcomProduitId) === Number(p.id) && h.prix_unitaire).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0]
    const reprendre = dernier && (!deviseVerrouillee || (dernier.currency || 'CDF') === deviseVerrouillee)
    setForm((f) => ({ ...f, produit: p.id, prix: f.prix || (reprendre ? String(dernier.prix_unitaire) : ''), currency: deviseVerrouillee || (reprendre ? dernier.currency || 'CDF' : f.currency) }))
    setRechercheProduit('')
  }

  const ajouter = () => {
    setTente(true)
    if (!formValide) return
    const ligne = {
      id: `${Date.now()}-${Math.random()}`,
      id_produit: Number(form.produit),
      produit_name: produitChoisi?.produit || `Produit #${form.produit}`,
      image: produitChoisi?.image,
      qte,
      prix_unitaire: prix,
      currency: form.currency,
      date_production: isoVersFr(form.date),
      unity: uniteChoisie,
      id_member: parseInt(idMembre),
      parcelles: repartition.lignes,
    }
    // Deux lignes identiques ne fusionnent que si leur origine peut être cumulée
    // (mêmes parcelles, sans quantités saisies à la main).
    const cleOrigine = (x) => x.parcelles.map((p) => p.id_parcelle).sort((a, b) => a - b).join(',')
    const cumulable = (x) => x.parcelles.length === 1 || x.parcelles.every((p) => p.repartition === 'estimee')
    const surface = (id) => parcelles.find((p) => Number(p.id) === id)?.superficie_ha
    const cumuler = (x) => {
      const total = x.qte + ligne.qte
      const parts = x.parcelles.length === 1 ? [total] : repartirAuProrata(total, x.parcelles.map((p) => surface(p.id_parcelle)))
      return { ...x, qte: total, parcelles: x.parcelles.map((p, i) => ({ ...p, qte: parts[i] })) }
    }
    setItems((l) => {
      const idem = l.find((x) => x.id_produit === ligne.id_produit && x.prix_unitaire === ligne.prix_unitaire && x.currency === ligne.currency && x.date_production === ligne.date_production && cumulable(x) && cumulable(ligne) && cleOrigine(x) === cleOrigine(ligne))
      if (idem) return l.map((x) => (x === idem ? cumuler(x) : x))
      return [...l, ligne]
    })
    setMessage({ ton: 'bon', texte: `${ligne.produit_name} ajouté : ${nombre(qte, 2)} ${uniteChoisie} × ${prixU(prix, form.currency)}.` })
    setForm((f) => ({ ...FORM_VIDE(), currency: f.currency, date: f.date }))
    // Les parcelles restent choisies : une parcelle donne souvent plusieurs produits.
    setOrigine((o) => ({ ...ORIGINE_VIDE(), ids: o.ids }))
    setTente(false)
  }
  const retirer = (id) => setItems((l) => l.filter((x) => x.id !== id))
  const modifier = (ligne) => {
    retirer(ligne.id)
    const [d, m, y] = ligne.date_production.split('-')
    setForm({ produit: ligne.id_produit, qte: String(ligne.qte), prix: String(ligne.prix_unitaire), currency: ligne.currency, date: `${y}-${m}-${d}` })
    const saisie = ligne.parcelles.length > 1 && ligne.parcelles[0].repartition === 'saisie'
    setOrigine({ ids: ligne.parcelles.map((p) => p.id_parcelle), mode: saisie ? 'saisie' : 'estimee', qtes: saisie ? Object.fromEntries(ligne.parcelles.map((p) => [p.id_parcelle, String(p.qte)])) : {} })
  }

  const valider = () => {
    if (!idMembre || !items.length) return
    ref.current.confirm({
      title: 'Valider l’approvisionnement',
      content: `${items.length} ligne(s) · ${texteQuantites} · ${texteTotaux}\nProducteur : ${nomComplet(customer) || `membre #${idMembre}`}\nSaison ${saison} ${anneeSaison}`,
      ok: { text: 'Valider', style: { color: UI.vert, fontFamily: F.b }, callback: envoyer },
      cancel: { text: 'Annuler', style: { color: UI.muted, fontFamily: F.m } },
    })
  }

  const envoyer = () => {
    const payload = {
      id_ccoperative: idcooperative,
      id_cooperative: idcooperative,
      date_production: formatDate({ date: new Date() }),
      date_expiration: formatDate({ date: addDays({ plusDays: 5 }) }),
      campagne: saison,
      annee: parseInt(anneeSaison),
      approv_by: realid,
      description: `Approvisonnement par ${nom}-${postnom}-${phone} de ${items.length} produits pour le membre ${customer?.nom || ''} ${customer?.postnom || ''} en date du ${formatDate({ date: new Date() })}`,
      items: items.map(({ id_produit, qte: q, prix_unitaire, currency, date_production, unity, parcelles: origines }) => ({ id_produit, qte: q, prix_unitaire, currency, date_production, unity, id_member: parseInt(idMembre), parcelles: origineVersServeur(origines) })),
      token,
    }
    setEnvoi(true)
    setMessage(null)
    onRunExternalRQST({ data: payload, method: 'POST', url: '/stocks/stock/in' }, (err, done) => {
      setEnvoi(false)
      if (done && done.status === 200) {
        const recu = { ...done.data, campagne: saison, annee: anneeSaison, __tbl_ecom_cooperative: global.coopec, 'derictly-printed': true, membre: customer }
        setResultat({ recu, lignes: items, rejetees: Math.max(0, items.length - (done.data?.produits || []).length) })
        setItems([])
        confirmAndPrint({ item: recu }).catch(() => {})
      } else {
        setMessage({ ton: 'critique', titre: 'Approvisionnement refusé', texte: (typeof err?.data?.data === 'string' && err.data.data) || done?.data?.message || done?.message || 'Le serveur n’a pas pu enregistrer l’approvisionnement. Vérifiez la connexion et réessayez.' })
      }
    })
  }

  // QR code du reçu : généré en pur JS (paquet `qrcode`, entrée navigateur
  // explicitement ciblée - lib/browser.js - pour ne jamais embarquer le
  // moteur serveur basé sur `fs`/canvas, incompatible avec Metro/Hermes).
  const genererQrCodeSvg = (donnees, taille = 110) => new Promise((resolve) => {
    try {
      // eslint-disable-next-line global-require
      const QRCode = require('qrcode/lib/browser.js')
      QRCode.toString(donnees, { type: 'svg', width: taille, margin: 1 }, (e, svg) => resolve(e ? '' : svg))
    } catch {
      resolve('')
    }
  })

  // Generate HTML receipt for Web printing
  // Construit le contenu d'UNE copie du reçu (appelé 2 fois - Agriculteur
  // puis Coopérative - voir generateReceiptHTML). `qrSvg` est un <svg>...</svg>
  // déjà généré (voir genererQrCodeSvg), identique sur les 2 copies.
  const construireCopieRecu = ({ titreCopie, infos, lignesProduits, qrSvg, dernierePage }) => {
    const {
      coopName, coopAddress, coopPhone, coopNumEnreg,
      memberName, memberPhone, memberCard, date, transaction,
      saisonLabel, operateur,
      totalBrut, totalCommissionKivugreen, totalCommissionCooperative, totalRetenue, totalNet,
    } = infos;

    return `
  <div class="copie" style="${dernierePage ? '' : 'page-break-after: always;'}">
    <div class="copie-tag">${titreCopie}</div>
    <div class="header">
      <h2>${coopName}</h2>
      ${coopAddress ? `<p>${coopAddress}</p>` : ''}
      ${coopPhone ? `<p>Tél: ${coopPhone}</p>` : ''}
      ${coopNumEnreg ? `<p>N° Enreg: ${coopNumEnreg}</p>` : ''}
    </div>

    <div class="divider"></div>

    <div class="info-row"><span class="info-label">REÇU APPROVISIONNEMENT</span><span class="info-value">#${transaction || 'N/A'}</span></div>
    <div class="info-row"><span class="info-label">Date</span><span class="info-value">${date}</span></div>
    <div class="info-row"><span class="info-label">Saison</span><span class="info-value">${saisonLabel}</span></div>
    <div class="info-row"><span class="info-label">Membre</span><span class="info-value">${memberName}</span></div>
    ${memberPhone ? `<div class="info-row"><span class="info-label">Tél</span><span class="info-value">${memberPhone}</span></div>` : ''}
    ${memberCard ? `<div class="info-row"><span class="info-label">Carte</span><span class="info-value">#${memberCard}</span></div>` : ''}
    <div class="info-row"><span class="info-label">Opérateur</span><span class="info-value">${operateur}</span></div>

    <div class="divider"></div>

    <table>
      <thead><tr><th>#</th><th>Produit</th><th>Qté</th><th>P.U.</th><th>Total</th></tr></thead>
      <tbody>${lignesProduits || '<tr><td colspan="5" style="text-align:center;padding:10px;">Aucun produit</td></tr>'}</tbody>
    </table>

    <div class="divider"></div>

    <div class="info-row"><span class="info-label">Montant brut</span><span class="info-value">${totalBrut.toLocaleString()} CDF</span></div>
    <div class="info-row"><span class="info-label">- Commission KivuGreen-HewAgri</span><span class="info-value">- ${totalCommissionKivugreen.toLocaleString()} CDF</span></div>
    <div class="info-row"><span class="info-label">- Commission coopérative</span><span class="info-value">- ${totalCommissionCooperative.toLocaleString()} CDF</span></div>
    ${totalRetenue > 0 ? `<div class="info-row"><span class="info-label">- Retenue(s) éventuelle(s)</span><span class="info-value">- ${totalRetenue.toLocaleString()} CDF</span></div>` : ''}

    <div class="total-row"><span>MONTANT NET À PERCEVOIR</span><span>${totalNet.toLocaleString()} CDF</span></div>

    <div class="divider"></div>

    <div class="mention">
      KivuGreen procède au paiement après réception des produits et validation de la qualité et de la quantité, dans un délai maximum d'une semaine (7 jours) après validation.
    </div>
    <div class="mention mention-nb">
      NB : Lors du paiement, présentez-vous avec ce reçu à la coopérative. La coopérative est responsable du paiement à l'agriculteur. KivuGreen-HewAgri est responsable du paiement à la coopérative ainsi que des frais de transfert ou de retrait.
    </div>

    ${qrSvg ? `<div class="qr-wrap">${qrSvg}</div>` : ''}

    <div class="divider"></div>

    <div class="signatures">
      <div class="signature-box">
        <div class="signature-line"></div>
        <div class="signature-label">Signature Agriculteur</div>
      </div>
      <div class="signature-box">
        <div class="signature-line"></div>
        <div class="signature-label">Signature Coopérative</div>
      </div>
    </div>

    <div class="footer">
      <p>Merci pour votre confiance</p>
      <p>Powered by KivuGreen-HewAgri</p>
    </div>
  </div>
    `;
  };

  const generateReceiptHTML = async ({ item }) => {
    const {
      createdAt,
      transaction,
      produits,
      __tbl_ecom_cooperative,
      membre,
      campagne,
      annee,
    } = item;

    const coopec = __tbl_ecom_cooperative || {};
    const memberName = membre
      ? `${membre.nom || ''} ${membre.postnom || ''} ${membre.prenom || ''}`.trim()
      : 'Client non identifié';

    const date = createdAt ? new Date(createdAt).toLocaleString('fr-FR') : new Date().toLocaleString('fr-FR');
    const saisonOpt = SAISON_OPTIONS.find((o) => o.id === campagne);
    const saisonLabel = campagne ? `${campagne} ${annee || ''} (${saisonOpt?.mois || ''})` : 'Non renseignée';

    const lignesProduits = (produits || []).map((p, idx) => {
      const name = p.produit || `Produit #${p.id_produit}`;
      const qte = Number(p.qte || 0);
      const unity = p.unity || p.__tbl_ecom_unitesmesure?.unity || 'UN';
      const unitPrice = Number(p.prix_unitaire || 0);
      const total = qte * unitPrice;
      return `
        <tr>
          <td style="padding: 4px 8px; border-bottom: 1px solid #eee; text-align: center;">${idx + 1}</td>
          <td style="padding: 4px 8px; border-bottom: 1px solid #eee;">${name}${p.parcelles?.length ? `<br><span style="font-size:8px;">Parcelle${p.parcelles.length > 1 ? 's' : ''} ${texteOrigine(p.parcelles, unity)}</span>` : ''}</td>
          <td style="padding: 4px 8px; border-bottom: 1px solid #eee; text-align: center;">${qte} ${unity}</td>
          <td style="padding: 4px 8px; border-bottom: 1px solid #eee; text-align: right;">${unitPrice.toLocaleString()} ${p.currency || 'CDF'}</td>
          <td style="padding: 4px 8px; border-bottom: 1px solid #eee; text-align: right; font-weight: bold;">${total.toLocaleString()} ${p.currency || 'CDF'}</td>
        </tr>
      `;
    }).join('');

    // Déductions : sommées depuis `deductions` calculé par le backend pour
    // CHAQUE produit (voir controller.stocks.ts in() /
    // helper.deductionsapprovisionnement.ts) - jamais recalculées côté mobile.
    const sommeDeduction = (champ) => (produits || []).reduce((s, p) => s + Number(p.deductions?.[champ] || 0), 0);
    const totalBrut = sommeDeduction('montant_brut');
    const totalCommissionKivugreen = sommeDeduction('montant_commission_kivugreen');
    const totalCommissionCooperative = sommeDeduction('montant_commission_cooperative');
    const totalRetenue = sommeDeduction('retenue');
    const totalNet = sommeDeduction('montant_net');

    const infos = {
      coopName: coopec.cooperative || coopec.sigle || 'COOPÉRATIVE',
      coopAddress: coopec.adresse || '',
      coopPhone: coopec.phone || '',
      coopNumEnreg: coopec.num_enregistrement || '',
      memberName,
      memberPhone: membre?.phone || '',
      memberCard: membre?.__tbl_ecom_hasmember?.id || '',
      date,
      transaction,
      saisonLabel,
      operateur: `${global.user?.nom || ''} ${global.user?.postnom || ''}`,
      totalBrut, totalCommissionKivugreen, totalCommissionCooperative, totalRetenue, totalNet,
    };

    // QR du reçu : référence compacte, pas la totalité des données sensibles.
    const qrSvg = await genererQrCodeSvg(`${transaction}.${membre?.id || ''}.${coopec.id || ''}.${Math.round(totalNet)}`);

    const copieAgriculteur = construireCopieRecu({ titreCopie: 'COPIE AGRICULTEUR', infos, lignesProduits, qrSvg, dernierePage: false });
    const copieCooperative = construireCopieRecu({ titreCopie: 'COPIE COOPÉRATIVE', infos, lignesProduits, qrSvg, dernierePage: true });

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Reçu Approvisionnement - ${transaction}</title>
  <style>
    @media print {
      @page { margin: 0; size: 80mm auto; }
      body { margin: 0; padding: 10px; }
      .no-print { display: none !important; }
    }
    body {
      font-family: 'Courier New', Courier, monospace;
      font-size: 11px;
      line-height: 1.4;
      max-width: 300px;
      margin: 0 auto;
      padding: 10px;
    }
    .copie { margin-bottom: 20px; }
    .copie-tag {
      text-align: center;
      font-weight: bold;
      font-size: 12px;
      background: #000;
      color: #fff;
      padding: 4px;
      margin-bottom: 8px;
      letter-spacing: 1px;
    }
    .header { text-align: center; margin-bottom: 10px; }
    .header h2 { margin: 0 0 4px 0; font-size: 14px; font-weight: bold; }
    .header p { margin: 2px 0; font-size: 10px; }
    .divider { border-top: 1px dashed #000; margin: 8px 0; }
    .info-row { display: flex; justify-content: space-between; margin: 4px 0; font-size: 10px; gap: 8px; }
    .info-label { color: #666; }
    .info-value { font-weight: bold; text-align: right; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0; }
    th {
      text-align: left;
      padding: 4px 8px;
      border-bottom: 1px solid #000;
      font-size: 10px;
      font-weight: bold;
    }
    th:nth-child(1), td:nth-child(1) { width: 30px; text-align: center; }
    th:nth-child(3), td:nth-child(3) { width: 60px; text-align: center; }
    th:nth-child(4), td:nth-child(4) { width: 80px; text-align: right; }
    th:nth-child(5), td:nth-child(5) { width: 80px; text-align: right; }
    .total-row {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      font-weight: bold;
      margin-top: 10px;
      padding-top: 8px;
      border-top: 2px solid #000;
    }
    .mention { font-size: 9px; color: #333; margin-top: 8px; line-height: 1.5; text-align: justify; }
    .mention-nb { font-weight: bold; margin-top: 6px; }
    .qr-wrap { text-align: center; margin: 12px 0; }
    .signatures { display: flex; justify-content: space-between; margin-top: 24px; gap: 16px; }
    .signature-box { flex: 1; text-align: center; }
    .signature-line { border-top: 1px solid #000; margin-bottom: 4px; height: 36px; }
    .signature-label { font-size: 9px; color: #333; }
    .footer { text-align: center; margin-top: 15px; font-size: 9px; color: #666; }
    .btn-print {
      display: block;
      width: 100%;
      padding: 12px;
      background: #2E7D32;
      color: white;
      border: none;
      border-radius: 4px;
      font-size: 14px;
      font-weight: bold;
      cursor: pointer;
      margin-top: 20px;
    }
    .btn-print:hover { background: #1B5E20; }
  </style>
</head>
<body>
  ${copieAgriculteur}
  ${copieCooperative}

  <button class="btn-print no-print" onclick="window.print()">🖨 Imprimer / Enregistrer PDF (2 copies)</button>

  <script>
    // Auto-trigger print dialog on load
    window.addEventListener('load', () => {
      setTimeout(() => window.print(), 300);
    });
  </script>
</body>
</html>
    `;
  };

  const confirmAndPrint = async ({ item }) => {
    // Web platform: generate HTML receipt and use window.print()
    if (Platform.OS === 'web') {
      try {
        const html = await generateReceiptHTML({ item });

        // Open new window for printing
        const printWindow = window.open('', '_blank', 'width=400,height=600');
        if (!printWindow) {
          console.warn('[confirmAndPrint] Popup blocked, falling back to current window');
          // Fallback: replace current document (less ideal but works)
          document.write(html);
          document.close();
          window.print();
          // Restore original content after print
          setTimeout(() => location.reload(), 1000);
          return Promise.resolve('Reçu généré dans la fenêtre actuelle (fallback)');
        }

        printWindow.document.write(html);
        printWindow.document.close();

        // Handle case where print dialog is cancelled
        return new Promise((resolve) => {
          const checkPrint = setInterval(() => {
            if (printWindow.closed) {
              clearInterval(checkPrint);
              resolve('Fenêtre d\'impression fermée');
            }
          }, 500);

          // Also resolve after a reasonable time (print dialog shown)
          setTimeout(() => {
            clearInterval(checkPrint);
            resolve('Reçu ouvert pour impression (Web)');
          }, 2000);
        });
      } catch (e) {
        console.warn('[confirmAndPrint] Web print failed:', e);
        return Promise.resolve('Erreur impression Web (non-bloquant)');
      }
    }

    // Native platform: use PosPrinter
    return new Promise((resolve, reject) => {
      try {
        PosPrinter.connectDevice('IposPrinter-00:AA:11:BB:22:CC')
          .then((res) => {
            // Clean up item for printing
            const printItem = { ...item };
            delete printItem.__tbl_ecom_cooperative?.__tbl_ecom_users;
            delete printItem.__tbl_ecom_cooperative?.__tbl_ecom_territoire;
            delete printItem.__tbl_ecom_cooperative?.__tbl_ecom_province;

            let current_item = JSON.stringify(printItem);
            PosPrinter.printTestReceipt(current_item)
              .then((res) => resolve('Printer MACADDRESSE: `IposPrinter-00:AA:11:BB:22:CC`'))
              .catch((err) => {
                console.warn('[confirmAndPrint] Print failed:', err);
                reject(err);
              });
          })
          .catch((err) => {
            console.warn('[confirmAndPrint] Connect failed:', err);
            reject(err);
          });
      } catch (e) {
        console.warn('[confirmAndPrint] Unexpected error:', e);
        reject(e);
      }
    });
  };


  // ---------- Rendu ----------
  const champ = (erreur) => ({ borderWidth: 1, borderColor: tente && erreur ? STATUT.critique.fg : UI.champ, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 12, fontFamily: F.m, fontSize: 15, color: UI.ink, backgroundColor: UI.blanc, ...(isWeb ? { outlineStyle: 'none' } : {}) })
  const Label = ({ children, aide }) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6, gap: 8 }}>
      <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink }}>{children} <Text style={{ color: STATUT.critique.fg }}>*</Text></Text>
      {aide ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft }}>{aide}</Text> : null}
    </View>
  )
  const Erreur = ({ e }) => (tente && e ? <Text style={{ fontFamily: F.r, fontSize: 12, color: STATUT.critique.fg, marginTop: 5 }}>{e}</Text> : null)
  const Choix = ({ label, actif, onPress, detail }) => (
    <Pressable onPress={onPress} style={{ flexGrow: 1, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: actif ? UI.vert : UI.champ, backgroundColor: actif ? UI.vertPale : UI.blanc, alignItems: 'center' }}>
      <Text style={{ fontFamily: actif ? F.b : F.m, fontSize: 13, color: actif ? UI.vert : UI.ink }}>{label}</Text>
      {detail ? <Text style={{ fontFamily: F.r, fontSize: 11, color: UI.muted, marginTop: 1 }}>{detail}</Text> : null}
    </Pressable>
  )

  const dernierApport = historiqueMembre.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0]
  const blocMembre = (
    <Carte>
      {chargementMembre ? <ActivityIndicator color={UI.vert} /> : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar nom={nomComplet(customer) || '?'} taille={46} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>Producteur</Text>
            <Text style={{ fontFamily: F.b, fontSize: 16, color: UI.ink }} numberOfLines={1}>{nomComplet(customer) || `Membre #${idMembre || '—'}`}</Text>
            <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={2}>
              {customer?.phone || 'Sans téléphone'}{Number(customer?.hectare_cultive) > 0 ? ` · ${nombre(customer.hectare_cultive, 1)} ha cultivés` : ''}
              {` · ${historiqueMembre.length} apport(s)`}{dernierApport ? `, dernier le ${dateCourte(dernierApport.createdAt)}` : ''}
            </Text>
          </View>
          <Pressable onPress={() => navigation.goBack()} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: UI.champ }}>
            <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink }}>Changer</Text>
          </Pressable>
        </View>
      )}
    </Carte>
  )

  const blocSaison = (
    <Carte>
      <EnTete icone="calendar-outline" titre="Saison agricole" sousTitre={`Saison ${saison} ${anneeSaison} · ${SAISON_OPTIONS.find((o) => o.id === saison)?.mois}`} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {SAISON_OPTIONS.map((o) => <Choix key={o.id} label={o.label} detail={o.mois} actif={saison === o.id} onPress={() => setSaison(o.id)} />)}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        {ANNEES_OPTIONS.map((a) => <Choix key={a} label={a === ANNEE_COURANTE ? `${a} · en cours` : String(a)} actif={anneeSaison === String(a)} onPress={() => setAnneeSaison(String(a))} />)}
      </View>
      <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, marginTop: 8 }}>La saison est proposée selon la date du jour ; une année passée permet de rattraper une production déjà écoulée.</Text>
    </Carte>
  )

  const blocSaisie = (
    <Carte>
      <EnTete icone="add-circle-outline" titre="Ajouter un produit" sousTitre="Une ligne par produit livré"
        droite={sousTotal > 0 ? <View style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, backgroundColor: UI.vertPale }}><Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.vert }}>{montant(sousTotal, form.currency)}</Text></View> : null} />

      <Label aide={produitsHabituels.length ? 'Ses produits habituels en premier' : `${products.length} produits ouverts`}>Produit</Label>
      {produitChoisi ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: UI.vert, backgroundColor: UI.vertPale }}>
          {produitChoisi.image ? <Image source={{ uri: produitChoisi.image }} style={{ width: 40, height: 40, borderRadius: 8 }} /> : null}
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.b, fontSize: 14, color: UI.ink }}>{produitChoisi.produit}</Text>
            <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{produitChoisi.__tbl_ecom_category?.category || 'Catégorie'} · vendu au {uniteChoisie}</Text>
          </View>
          <Pressable onPress={() => majForm('produit', null)} hitSlop={8}><Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.vert }}>Changer</Text></Pressable>
        </View>
      ) : (
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, ...champ(erreurs.produit), paddingVertical: 0 }}>
            <SafeIcon IconComponent={Ionicons} name="search-outline" size={16} color={UI.soft} />
            <TextInput value={rechercheProduit} onChangeText={setRechercheProduit} placeholder="Rechercher un produit ou une catégorie" placeholderTextColor={UI.soft}
              style={{ flex: 1, paddingVertical: 11, fontFamily: F.r, fontSize: 13.5, color: UI.ink, ...(isWeb ? { outlineStyle: 'none' } : {}) }} />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            {produitsFiltres.slice(0, rechercheProduit ? 24 : 12).map((p) => {
              const habituel = produitsHabituels.includes(Number(p.id))
              return (
                <Pressable key={p.id} onPress={() => choisirProduit(p)} style={{ flexGrow: 1, flexBasis: large ? '30%' : '45%', flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 10, borderWidth: 1, borderColor: habituel ? UI.vert : UI.line, backgroundColor: UI.blanc }}>
                  {p.image ? <Image source={{ uri: p.image }} style={{ width: 30, height: 30, borderRadius: 6 }} /> : <SafeIcon IconComponent={Ionicons} name="leaf-outline" size={18} color={UI.vert} />}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink }} numberOfLines={1}>{p.produit}</Text>
                    <Text style={{ fontFamily: F.r, fontSize: 11, color: habituel ? UI.vert : UI.soft }} numberOfLines={1}>{habituel ? 'Déjà livré par ce membre' : (p.id_emballage && p.unite_mesure ? `${p.unite_mesure} · ${p.equivalence_kg} kg` : null) || p.__tbl_ecom_unitesmesure?.unity || p.unite_mesure || ''}</Text>
                  </View>
                </Pressable>
              )
            })}
          </View>
          {!produitsFiltres.length ? <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.soft, marginTop: 8 }}>Aucun produit ouvert à la production ne correspond.</Text> : null}
          {produitsFiltres.length > (rechercheProduit ? 24 : 12) ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, marginTop: 8 }}>{produitsFiltres.length - (rechercheProduit ? 24 : 12)} autre(s) produit(s) : affinez la recherche.</Text> : null}
          <Erreur e={erreurs.produit} />
        </View>
      )}

      {dernierDuProduit ? (
        <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 8 }}>
          Dernier apport de ce produit : {nombre(dernierDuProduit.qte)} {unite(dernierDuProduit)} le {dateCourte(dernierDuProduit.createdAt)}{dernierDuProduit.prix_unitaire ? ` à ${prixU(dernierDuProduit.prix_unitaire, dernierDuProduit.currency || 'CDF')} / ${unite(dernierDuProduit)} (prix repris)` : ', sans prix'}.
        </Text>
      ) : null}

      <View style={{ flexDirection: width >= 600 ? 'row' : 'column', gap: 12, marginTop: 14 }}>
        <View style={{ flex: 1 }}>
          <Label aide={`max ${nombre(QTE_MAX)}`}>Quantité ({uniteChoisie})</Label>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TextInput value={form.qte} onChangeText={(t) => majForm('qte', t.replace(/[^0-9.,]/g, ''))} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={UI.soft} style={[champ(erreurs.qte), { flex: 1, minWidth: 0, borderTopRightRadius: 0, borderBottomRightRadius: 0 }]} />
            <View style={{ paddingHorizontal: 12, paddingVertical: 11, borderWidth: 1, borderLeftWidth: 0, borderColor: UI.champ, borderTopRightRadius: 12, borderBottomRightRadius: 12, backgroundColor: UI.piste }}>
              <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.muted }}>{uniteChoisie}</Text>
            </View>
          </View>
          <Erreur e={erreurs.qte} />
        </View>
        <View style={{ flex: 1 }}>
          <Label aide={`par ${uniteChoisie}`}>Prix unitaire</Label>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TextInput value={form.prix} onChangeText={(t) => majForm('prix', t.replace(/[^0-9.,]/g, ''))} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={UI.soft} style={[champ(erreurs.prix), { flex: 1, minWidth: 0, borderTopRightRadius: 0, borderBottomRightRadius: 0 }]} />
            {['CDF', 'USD'].map((d, i) => (
              <Pressable key={d} disabled={!!deviseVerrouillee && d !== deviseVerrouillee} onPress={() => majForm('currency', d)} style={{ opacity: deviseVerrouillee && d !== deviseVerrouillee ? 0.4 : 1, paddingHorizontal: 11, paddingVertical: 11, borderWidth: 1, borderLeftWidth: 0, borderColor: UI.champ, backgroundColor: form.currency === d ? UI.vert : UI.piste, ...(i === 1 ? { borderTopRightRadius: 12, borderBottomRightRadius: 12 } : {}) }}>
                <Text style={{ fontFamily: F.b, fontSize: 12.5, color: form.currency === d ? UI.blanc : UI.muted }}>{d}</Text>
              </Pressable>
            ))}
          </View>
          <Erreur e={erreurs.prix} />
          {deviseVerrouillee ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, marginTop: 5 }}>Devise de cet approvisionnement : {deviseVerrouillee}. Enregistrez séparément un apport dans l’autre devise.</Text> : null}
        </View>
      </View>
      <View style={{ marginTop: 12 }}>
        <View>
          <Label aide="ne peut pas être dans le futur">Date de production</Label>
          {isWeb ? (
            <input type="date" value={form.date} max={aujourdhuiISO()} onChange={(e) => majForm('date', e.target.value || '')}
              style={{ width: '100%', boxSizing: 'border-box', padding: '11px 12px', borderRadius: 12, border: `1px solid ${tente && erreurs.date ? STATUT.critique.fg : UI.champ}`, fontFamily: 'inherit', fontSize: 15, color: UI.ink, backgroundColor: UI.blanc, outline: 'none' }} />
          ) : (
            <>
              <DatePicker modal mode="date" open={dateOuverte} date={form.date ? new Date(form.date) : new Date()} maximumDate={new Date()} title={null} cancelText="Annuler" confirmText="Confirmer"
                onConfirm={(d) => { setDateOuverte(false); majForm('date', d.toISOString().split('T')[0]) }} onCancel={() => setDateOuverte(false)} />
              <Pressable onPress={() => setDateOuverte(true)} style={[champ(erreurs.date), { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
                <Text style={{ fontFamily: F.m, fontSize: 15, color: form.date ? UI.ink : UI.soft }}>{form.date ? dateCourte(form.date) : 'Choisir une date'}</Text>
                <SafeIcon IconComponent={Ionicons} name="calendar-outline" size={18} color={UI.muted} />
              </Pressable>
            </>
          )}
          <Erreur e={erreurs.date} />
        </View>
      </View>

      {sousTotal > 0 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 12, borderRadius: 12, backgroundColor: UI.piste, marginTop: 14 }}>
          <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted }}>{nombre(qte, 2)} {uniteChoisie}{kgParUnite ? ` (${nombre(qte * kgParUnite, 0)} kg)` : ''} × {prixU(prix, form.currency)}</Text>
          <Text style={{ fontFamily: F.b, fontSize: 14, color: UI.ink }}>{montant(sousTotal, form.currency)}</Text>
        </View>
      ) : null}

      <View style={{ marginTop: 14 }}>
        <Label aide="une ou plusieurs">Parcelle(s) d’origine</Label>
        <ParcellesOrigine etat={etatParcelles} parcelles={parcelles} origine={origine} onChange={setOrigine} qte={qte} unity={uniteChoisie} idMembre={idMembre}
          onRecharger={chargerParcelles} onParcelleCreee={(p) => setParcelles((l) => [...l, p])} utilisees={produitsParParcelle} erreur={tente ? erreurs.parcelles : null} />
      </View>

      <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
        <Pressable onPress={() => { setForm((f) => ({ ...FORM_VIDE(), currency: f.currency })); setOrigine(origineParDefaut(parcelles)); setTente(false) }} style={{ paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: UI.champ, alignItems: 'center' }}>
          <Text style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink }}>Effacer</Text>
        </Pressable>
        <Pressable onPress={ajouter} style={{ flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: tente && !formValide ? UI.piste : UI.vert }}>
          <SafeIcon IconComponent={Ionicons} name="add" size={18} color={tente && !formValide ? UI.soft : UI.blanc} />
          <Text style={{ fontFamily: F.b, fontSize: 13.5, color: tente && !formValide ? UI.soft : UI.blanc }}>Ajouter à la liste</Text>
        </Pressable>
      </View>
    </Carte>
  )

  const blocListe = (
    <Carte>
      <EnTete icone="list-outline" titre="Produits à enregistrer" sousTitre={items.length ? `${items.length} ligne(s) · ${texteQuantites}` : 'Aucune ligne pour l’instant'} />
      {!items.length ? (
        <View style={{ alignItems: 'center', paddingVertical: 22, gap: 6, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: UI.champ }}>
          <SafeIcon IconComponent={Ionicons} name="cube-outline" size={26} color={UI.soft} />
          <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink }}>Aucun produit ajouté</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, textAlign: 'center', maxWidth: 300 }}>Choisissez un produit, saisissez la quantité et le prix, puis « Ajouter à la liste ».</Text>
        </View>
      ) : (
        <>
          {items.map((l, i) => (
            <View key={l.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: i === items.length - 1 ? 0 : 1, borderBottomColor: UI.line }}>
              {l.image ? <Image source={{ uri: l.image }} style={{ width: 38, height: 38, borderRadius: 8 }} /> : <View style={{ width: 38, height: 38, borderRadius: 8, backgroundColor: UI.piste }} />}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink }} numberOfLines={1}>{l.produit_name}</Text>
                <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{nombre(l.qte, 2)} {l.unity} × {prixU(l.prix_unitaire, l.currency)} · produit le {l.date_production.replace(/-/g, '/')}</Text>
                <Text style={{ fontFamily: F.m, fontSize: 11.5, color: UI.vert, marginTop: 1 }}>Parcelle{l.parcelles.length > 1 ? 's' : ''} {texteOrigine(l.parcelles, l.unity)}</Text>
              </View>
              <Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.ink }}>{montant(l.qte * l.prix_unitaire, l.currency)}</Text>
              <Pressable onPress={() => modifier(l)} hitSlop={6} style={{ padding: 7, borderRadius: 8, backgroundColor: UI.piste }}><SafeIcon IconComponent={Ionicons} name="create-outline" size={16} color={UI.ink} /></Pressable>
              <Pressable onPress={() => retirer(l.id)} hitSlop={6} style={{ padding: 7, borderRadius: 8, backgroundColor: STATUT.critique.bg }}><SafeIcon IconComponent={Ionicons} name="trash-outline" size={16} color={STATUT.critique.fg} /></Pressable>
            </View>
          ))}
          <View style={{ marginTop: 12, padding: 14, borderRadius: 12, backgroundColor: UI.piste, gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted }}>Quantités</Text><Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink }}>{texteQuantites}</Text></View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted }}>Saison</Text><Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink }}>{saison} {anneeSaison}</Text></View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 8, marginTop: 2, borderTopWidth: 1, borderTopColor: UI.line }}>
              <Text style={{ fontFamily: F.b, fontSize: 14, color: UI.ink }}>Valeur brute</Text>
              <Text style={{ fontFamily: F.b, fontSize: 17, color: UI.vert }}>{texteTotaux}</Text>
            </View>
            <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft }}>Les commissions coopérative et KivuGreen sont calculées par le serveur à l’enregistrement et figurent sur le reçu.</Text>
          </View>
          <Pressable onPress={valider} disabled={envoi} style={{ marginTop: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: 12, backgroundColor: UI.vert }}>
            {envoi ? <ActivityIndicator color={UI.blanc} /> : <SafeIcon IconComponent={Ionicons} name="checkmark-circle-outline" size={18} color={UI.blanc} />}
            <Text style={{ fontFamily: F.b, fontSize: 14, color: UI.blanc }}>{envoi ? 'Enregistrement…' : 'Valider et imprimer le reçu'}</Text>
          </Pressable>
        </>
      )}
    </Carte>
  )

  const blocResultat = resultat ? (() => {
    const produits = resultat.recu?.produits || []
    const somme = (k) => produits.reduce((s, p) => s + (Number(p.deductions?.[k]) || 0), 0)
    const devise = produits[0]?.currency || 'CDF'
    const avecDeductions = produits.some((p) => p.deductions)
    return (
      <Carte style={{ borderColor: STATUT.bon.fg }}>
        <View style={{ alignItems: 'center', gap: 6, marginBottom: 14 }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: STATUT.bon.bg, alignItems: 'center', justifyContent: 'center' }}>
            <SafeIcon IconComponent={Ionicons} name="checkmark" size={28} color={STATUT.bon.fg} />
          </View>
          <Text style={{ fontFamily: F.b, fontSize: 17, color: UI.ink }}>Approvisionnement enregistré</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, textAlign: 'center' }}>
            {resultat.recu?.transaction ? `Transaction ${resultat.recu.transaction} · ` : ''}{nomComplet(customer)} · saison {saison} {anneeSaison}
          </Text>
        </View>
        {resultat.rejetees ? <View style={{ marginBottom: 12 }}><Alerte ton="attention" texte={`${resultat.rejetees} ligne(s) n’ont pas été acceptées par le serveur (produit ou données invalides). Vérifiez le reçu.`} /></View> : null}
        {produits.map((p, i) => (
          <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: UI.line }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink }} numberOfLines={1}>{p.produit_name || p.produit?.produit || p.produit || `Produit #${p.id_produit}`}</Text>
              {p.parcelles?.length ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>Parcelle{p.parcelles.length > 1 ? 's' : ''} {texteOrigine(p.parcelles, p.unity)}</Text> : null}
            </View>
            <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>{nombre(p.qte, 2)} {p.unity || ''} · {montant((Number(p.qte) || 0) * (Number(p.prix_unitaire) || 0), p.currency || devise)}</Text>
          </View>
        ))}
        {avecDeductions ? (
          <View style={{ marginTop: 10, gap: 2 }}>
            {[['Valeur brute', somme('montant_brut')], ['Commission coopérative', somme('montant_commission_cooperative')], ['Commission KivuGreen', somme('montant_commission_kivugreen')], ['Net producteur', somme('montant_net')]].map(([l, v], i) => (
              <View key={l} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 }}>
                <Text style={{ fontFamily: i === 3 ? F.b : F.r, fontSize: 13, color: i === 3 ? UI.ink : UI.muted }}>{i === 1 || i === 2 ? `− ${l}` : l}</Text>
                <Text style={{ fontFamily: F.b, fontSize: 13, color: i === 3 ? UI.vert : UI.ink }}>{montant(v, devise)}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <View style={{ flexDirection: large ? 'row' : 'column', gap: 10, marginTop: 14 }}>
          <Pressable onPress={() => confirmAndPrint({ item: resultat.recu }).catch(() => {})} style={{ flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: UI.champ }}>
            <SafeIcon IconComponent={Ionicons} name="print-outline" size={17} color={UI.ink} /><Text style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink }}>Réimprimer le reçu</Text>
          </Pressable>
          <Pressable onPress={() => { setResultat(null); setMessage(null) }} style={{ flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: UI.champ }}>
            <SafeIcon IconComponent={Ionicons} name="add-outline" size={17} color={UI.ink} /><Text style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink }}>Autre apport de ce membre</Text>
          </Pressable>
          <Pressable onPress={() => navigation.goBack()} style={{ flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: UI.vert }}>
            <SafeIcon IconComponent={Ionicons} name="people-outline" size={17} color={UI.blanc} /><Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.blanc }}>Autre producteur</Text>
          </Pressable>
        </View>
      </Carte>
    )
  })() : null

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Nouvel approvisionnement" subtitle={nomComplet(customer) ? `Producteur : ${nomComplet(customer)}` : 'Saisie des produits'} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={isWeb ? undefined : 'height'} keyboardVerticalOffset={isWeb ? 0 : 90}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 80 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          <View style={{ width: '100%', maxWidth: 1120, alignSelf: 'center', gap: 14 }}>
            <Carte style={{ paddingVertical: 12 }}><Etapes courante={resultat ? 2 : 1} compact={width < 600} /></Carte>
            {message ? <Alerte ton={message.ton} icone={message.ton === 'bon' ? 'checkmark-circle-outline' : 'alert-circle-outline'} titre={message.titre} texte={message.texte} /> : null}
            {resultat ? blocResultat : large ? (
              <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
                <View style={{ flex: 1.35, gap: 14 }}>{blocMembre}{blocSaison}{blocSaisie}</View>
                <View style={{ flex: 1, gap: 14 }}>{blocListe}</View>
              </View>
            ) : <>{blocMembre}{blocSaison}{blocSaisie}{blocListe}</>}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <DialogBox ref={ref} isOverlayClickClose={false} />
    </View>
  )
}

export default ApprovionnementScreen
