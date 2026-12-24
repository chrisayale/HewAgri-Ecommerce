import * as React from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Platform,
  ActivityIndicator,
  RefreshControl,
  Image,
  Modal,
  TextInput,
  useWindowDimensions,
  Linking,
} from 'react-native';
import { MemberCardPreview, generateMemberCardHTML } from '../../components/MemberCard/MemberCardComponent';
import { Title } from '../../components/Title/Title';
import { routes } from '../../assets/helper/helper.routes';
import { onRunExternalRQST } from '../../services/communications';
import Snackbar from 'react-native-snackbar';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import { Colors } from '../../assets/styles/Styles';
import { ageDepuis, urlMedia } from '../Members/Listmembers';

// ---------------------------------------------------------------------------
// Profil agriculteur - même langage visuel que Home / Liste / Ajout membre.
// ---------------------------------------------------------------------------
const UI = { bg: '#F3F6F4', vert: '#048343', vertFonce: '#03622F', vertPale: '#E9F6EF', ink: '#17251D', muted: '#5F6B66', soft: '#8A968F', line: '#E3EAE6', champ: '#D5DED9', blanc: '#FFFFFF' };
const F = { r: 'mons-a', m: 'mons-m', b: 'mons' };
const ombre = Platform.OS === 'web' ? { boxShadow: '0 1px 2px rgba(16,40,28,0.05), 0 4px 14px rgba(16,40,28,0.04)' } : { elevation: 1 };

const nombre = (n, dec = 1) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: dec });
const montant = (n, devise = 'CDF') => `${nombre(n, 0)} ${devise}`;
const dateLongue = (d) => { if (!d) return null; const x = new Date(d); return isNaN(x.getTime()) ? null : x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }); };
const dateCourte = (d) => { if (!d) return null; const x = new Date(d); return isNaN(x.getTime()) ? null : x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }); };
// date_production des approvisionnements : 'JJ-MM-AAAA'
const dateProduction = (r) => {
  const m = String(r?.date_production || '').match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  return m ? new Date(+m[3], +m[2] - 1, +m[1]) : new Date(r?.createdAt);
};
const listeOuVide = (v) => {
  if (!v) return [];
  if (Array.isArray(v)) return v.filter(Boolean);
  try { const p = JSON.parse(v); return Array.isArray(p) ? p.filter(Boolean) : [String(v)]; } catch (e) { return [String(v)]; }
};

// Crédits : 0 en attente, 1 validé, 2 en examen, 3 rejeté (enum backend).
const STATUT_CREDIT = {
  0: { label: 'En attente', fg: '#B54708', bg: '#FEF3E2' },
  1: { label: 'Validé', fg: '#067647', bg: '#E7F6EC' },
  2: { label: 'En examen', fg: '#1D4E89', bg: '#E6F0FA' },
  3: { label: 'Rejeté', fg: '#B42318', bg: '#FDECEA' },
};
const LIB_ETAT_CIVIL = { celibataire: 'Célibataire', marie: 'Marié(e)', mariee: 'Mariée', divorce: 'Divorcé(e)', veuf: 'Veuf / veuve', union_libre: 'Union libre' };
// Statut d'adhésion accordé au féminin (« adhésion active »).
const ADHESION = { actif: 'active', active: 'active', inactif: 'inactive', suspendu: 'suspendue', resilie: 'résiliée', en_attente: 'en attente' };
const adhesionLib = (v) => ADHESION[String(v || 'actif').toLowerCase()] || String(v);
const libelle = (v) => (v ? (LIB_ETAT_CIVIL[String(v).toLowerCase()] || String(v).charAt(0).toUpperCase() + String(v).slice(1).replace(/_/g, ' ')) : null);

// ---------------------------------------------------------------------------
// Briques d'interface
// ---------------------------------------------------------------------------
const Carte = ({ titre, sousTitre, icone, droite, children, style }) => (
  <View style={[{ backgroundColor: UI.blanc, borderRadius: 18, borderWidth: 1, borderColor: UI.line, padding: 18, marginBottom: 16, ...ombre }, style]}>
    {titre ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        {icone ? (
          <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
            <SafeIcon IconComponent={Ionicons} name={icone} size={17} color={UI.vert} />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.b, fontSize: 15.5, color: UI.ink }}>{titre}</Text>
          {sousTitre ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 1 }}>{sousTitre}</Text> : null}
        </View>
        {droite}
      </View>
    ) : null}
    {children}
  </View>
);

const Pastille = ({ label, fg, bg, icone }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 9, borderRadius: 999, backgroundColor: bg }}>
    {icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={12} color={fg} /> : null}
    <Text style={{ fontFamily: F.m, fontSize: 11.5, color: fg }}>{label}</Text>
  </View>
);

// Ligne « libellé : valeur » - une donnée absente est signalée, jamais masquée.
const Info = ({ label, valeur, icone, dernier }) => (
  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 10, borderBottomWidth: dernier ? 0 : 1, borderBottomColor: '#F0F3F1' }}>
    {icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={15} color={UI.soft} style={{ marginTop: 2 }} /> : null}
    <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted, flexBasis: '42%', flexShrink: 0 }}>{label}</Text>
    <Text style={{ flex: 1, fontFamily: valeur ? F.m : F.r, fontSize: 13, color: valeur ? UI.ink : '#9AA59F', textAlign: 'right' }}>{valeur || 'Non renseigné'}</Text>
  </View>
);

const Kpi = ({ icone, teinte, valeur, label, detail }) => (
  <View style={{ flex: 1, minWidth: 150, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, padding: 14, ...ombre }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: teinte.bg, alignItems: 'center', justifyContent: 'center' }}>
        <SafeIcon IconComponent={Ionicons} name={icone} size={16} color={teinte.fg} />
      </View>
      <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.muted }}>{label}</Text>
    </View>
    <Text style={{ fontFamily: F.b, fontSize: 21, color: UI.ink, marginTop: 10 }} numberOfLines={1}>{valeur}</Text>
    {detail ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 2 }} numberOfLines={1}>{detail}</Text> : null}
  </View>
);

const Bouton = ({ label, icone, onPress, variante = 'plein', disabled, chargement }) => {
  const plein = variante === 'plein';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || chargement}
      style={({ pressed }) => ({
        height: 40, paddingHorizontal: 14, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        backgroundColor: plein ? UI.vert : UI.blanc, borderWidth: plein ? 0 : 1, borderColor: UI.champ,
        opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
      })}
    >
      {chargement ? <ActivityIndicator size="small" color={plein ? '#FFFFFF' : UI.vert} /> : icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={16} color={plein ? '#FFFFFF' : UI.vertFonce} /> : null}
      <Text style={{ fontFamily: F.b, fontSize: 13, color: plein ? '#FFFFFF' : UI.vertFonce }}>{label}</Text>
    </Pressable>
  );
};

const Vide = ({ icone, texte }) => (
  <View style={{ alignItems: 'center', paddingVertical: 18 }}>
    <SafeIcon IconComponent={Ionicons} name={icone} size={24} color={UI.soft} />
    <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 6, textAlign: 'center' }}>{texte}</Text>
  </View>
);

const Choix = ({ options, valeur, onChange }) => (
  <View style={{ flexDirection: 'row', gap: 8 }}>
    {options.map(o => {
      const actif = valeur === o.cle;
      return (
        <Pressable key={o.cle} onPress={() => onChange(o.cle)} style={{ flex: 1, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: actif ? 1.5 : 1, borderColor: actif ? UI.vert : UI.champ, backgroundColor: actif ? UI.vertPale : UI.blanc }}>
          <Text style={{ fontFamily: actif ? F.m : F.r, fontSize: 13, color: actif ? UI.vertFonce : UI.muted }}>{o.label}</Text>
        </Pressable>
      );
    })}
  </View>
);

const requete = (url) => new Promise((resolve) => onRunExternalRQST({ method: 'GET', url }, (err, done) => resolve(done && done.status === 200 ? done.data : null)));

// ---------------------------------------------------------------------------
// Écran
// ---------------------------------------------------------------------------
export const MemberMiniDashboard = ({ route, navigation }) => {
  const { width } = useWindowDimensions();
  const large = width >= 1024;
  const mobile = width < 560;
  const { memberData } = route.params || {};

  const [profil, setProfil] = React.useState(memberData || null);
  const [donnees, setDonnees] = React.useState({ approvisionnements: [], ventes: [], valorisation: null, credits: [], parcelles: [] });
  const [chargement, setChargement] = React.useState(true);
  const [rafraichit, setRafraichit] = React.useState(false);
  const [erreur, setErreur] = React.useState(null);

  // Coopérative (principale/secondaire) + carte membre PVC - voir
  // /members/:id/profilcooperatif et /cartesmembres/:id/statut (backend),
  // isolés de la coopérative de l'appelant (multi-appartenance).
  const [profilCooperatif, setProfilCooperatif] = React.useState(null);
  const [carteStatut, setCarteStatut] = React.useState(null);
  const [showCardModal, setShowCardModal] = React.useState(false);
  const [cardFace, setCardFace] = React.useState('recto');
  const [cardOrientation, setCardOrientation] = React.useState('horizontal');
  const [showCommanderModal, setShowCommanderModal] = React.useState(false);
  const [devise, setDevise] = React.useState('CDF');
  const [modeNumero, setModeNumero] = React.useState('moi');
  const [numeroAutre, setNumeroAutre] = React.useState('');
  const [isCommanding, setIsCommanding] = React.useState(false);
  const [enAttenteConfirmation, setEnAttenteConfirmation] = React.useState(false);

  const idMembre = memberData?.id;

  const tout = React.useCallback(async () => {
    if (!idMembre) { setChargement(false); setErreur('Aucun membre sélectionné.'); return; }
    setErreur(null);
    const [u, appro, ventes, credits, parcelles, pc, carte] = await Promise.all([
      requete(`/users/user/${idMembre}`),
      requete(`/statistiques/approvionnements/bymember/${idMembre}`),
      requete(`/statistiques/ventes/bymember/${idMembre}`),
      requete(`/credits/bymember/${idMembre}`),
      requete(`/parcelles/byuser/${idMembre}`),
      requete(`/members/${idMembre}/profilcooperatif`),
      requete(`/cartesmembres/${idMembre}/statut`),
    ]);
    if (u) setProfil(prev => ({ ...(prev || {}), ...u }));
    else if (!memberData) setErreur("Impossible de charger le profil de ce membre.");
    setDonnees({
      approvisionnements: appro?.rows || [],
      ventes: ventes?.rows || [],
      valorisation: ventes?.valorisation || null,
      credits: credits?.rows || [],
      parcelles: parcelles?.rows || [],
    });
    setProfilCooperatif(pc);
    setCarteStatut(carte);
    setChargement(false);
    setRafraichit(false);
  }, [idMembre]);

  React.useEffect(() => { tout(); }, [tout]);

  const rechargerCarte = () => {
    requete(`/members/${idMembre}/profilcooperatif`).then(setProfilCooperatif);
    requete(`/cartesmembres/${idMembre}/statut`).then(setCarteStatut);
  };

  // ----------------------------------------------------- Carte membre PVC
  const __onLancerCommandeCarte = () => {
    if (modeNumero === 'autre' && !numeroAutre.trim()) {
      Snackbar.show({ text: 'Précisez le numéro à utiliser pour ce paiement.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor });
      return;
    }
    setIsCommanding(true);
    onRunExternalRQST({
      method: 'POST',
      url: `/cartesmembres/commander`,
      data: { id_membre: idMembre, devise, mode_numero: modeNumero, numero_autre: numeroAutre.trim() || undefined }
    }, (err, done) => {
      setIsCommanding(false);
      if (done && done.status === 200) {
        setEnAttenteConfirmation(true);
        Snackbar.show({ text: done?.data?.message || 'Paiement lancé, veuillez valider sur le téléphone concerné.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.successColor });
      } else {
        Snackbar.show({ text: done?.data?.message || (typeof done?.data === 'string' ? done.data : 'Erreur lors du lancement du paiement.'), duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor });
      }
    });
  };

  const __onVerifierPaiementCarte = () => {
    onRunExternalRQST({ method: 'GET', url: `/cartesmembres/${idMembre}/verifierpaiement` }, (err, done) => {
      if (done && done.status === 200 && done.data?.statut_paiement_carte === 'payee') {
        setEnAttenteConfirmation(false);
        setShowCommanderModal(false);
        rechargerCarte();
        Snackbar.show({ text: 'Carte membre activée (valide 1 an) !', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.successColor });
      } else {
        Snackbar.show({ text: 'Paiement toujours en attente, réessayez dans un instant.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.warningColor || UI.vert });
      }
    });
  };

  const __onImprimerCarte = async () => {
    if (Platform.OS !== 'web') {
      Snackbar.show({ text: "Impression disponible depuis la version web du POS pour l'instant.", duration: Snackbar.LENGTH_LONG, backgroundColor: UI.vert });
      return;
    }
    const html = await generateMemberCardHTML({
      nom: profil.nom, postnom: profil.postnom, prenom: profil.prenom,
      carte_qr: profilCooperatif?.carte_qr,
      date_achat: carteStatut?.date_achat_carte,
      date_expiration: carteStatut?.date_expiration_carte,
      orientation: cardOrientation,
    });
    const fenetre = window.open('', '_blank');
    if (fenetre) { fenetre.document.write(html); fenetre.document.close(); }
  };

  // ----------------------------------------------------- Calculs
  const calc = React.useMemo(() => {
    const { approvisionnements, ventes, valorisation, credits, parcelles } = donnees;
    const debutMois = new Date(); debutMois.setDate(1); debutMois.setHours(0, 0, 0, 0);

    // Production : volumes par produit (unités d'origine) + valeur nette producteur
    const parProduit = {};
    approvisionnements.forEach(r => {
      const nom = r.__tbl_ecom_produit?.produit || 'Produit';
      const unite = r.__tbl_ecom_unitesmesure?.unity || '';
      const cle = `${nom}|${unite}`;
      if (!parProduit[cle]) parProduit[cle] = { nom, unite, qte: 0, livraisons: 0 };
      parProduit[cle].qte += parseFloat(r.qte) || 0;
      parProduit[cle].livraisons += 1;
    });
    const produits = Object.values(parProduit).sort((a, b) => b.qte - a.qte);
    const maxQte = produits.reduce((m, p) => Math.max(m, p.qte), 0);
    const valeurNette = approvisionnements.reduce((s, r) => s + (parseFloat(r.montant_net_producteur) || 0), 0);
    const apprMois = approvisionnements.filter(r => dateProduction(r) >= debutMois).length;
    const enAttenteQualite = approvisionnements.filter(r => r.statut_validation_kivugreen === 'en_attente').length;
    const volumeKg = approvisionnements.reduce((s, r) => s + (parseFloat(r.qte) || 0) * (parseFloat(r.__tbl_ecom_unitesmesure?.equival_kgs) || 0), 0);

    // Ventes : valorisation renvoyée par devise ({ USD: 0, CDF: … })
    const valeurs = valorisation && typeof valorisation === 'object'
      ? Object.entries(valorisation).filter(([, v]) => Number(v) > 0).map(([d, v]) => montant(v, d))
      : (Number(valorisation) > 0 ? [montant(valorisation)] : []);

    // Crédits
    const creditsParDevise = {};
    credits.forEach(c => { const d = c.currency || 'CDF'; creditsParDevise[d] = (creditsParDevise[d] || 0) + (parseFloat(c.montant) || 0); });
    const creditsValides = credits.filter(c => c.status === 1);

    // Exploitation
    const surfaceParcelles = parcelles.reduce((s, p) => s + (parseFloat(p.superficie_ha) || 0), 0);
    const hectares = surfaceParcelles || parseFloat(profil?.hectare_cultive) || 0;
    const cultures = [...new Set([...listeOuVide(profil?.culturesPhares), ...parcelles.map(p => p.culture_libre || p.culture).filter(Boolean)])];

    // Activité (fil chronologique)
    const activite = [
      ...approvisionnements.map(r => ({ id: `a${r.id}`, date: dateProduction(r), icone: 'leaf', teinte: { fg: UI.vert, bg: UI.vertPale }, titre: `Livraison · ${r.__tbl_ecom_produit?.produit || 'Produit'}`, detail: `${nombre(r.qte)} ${r.__tbl_ecom_unitesmesure?.unity || ''}`.trim(), etat: r.statut_validation_kivugreen === 'en_attente' ? 'Contrôle qualité en attente' : null })),
      ...ventes.map(r => ({ id: `v${r.id}`, date: new Date(r.createdAt), icone: 'cart', teinte: { fg: '#1D4E89', bg: '#E6F0FA' }, titre: `Vente · ${r.__tbl_ecom_produit?.produit || 'Produit'}`, detail: `${nombre(r.qte)} ${r.__tbl_ecom_unitesmesure?.unity || r.__tbl_ecom_unite?.unity || ''} · ${montant(r.prix_total, r.currency || 'CDF')}` })),
      ...credits.map(c => ({ id: `c${c.id}`, date: new Date(c.createdAt || c.created_at || c.createdat), icone: 'wallet', teinte: { fg: '#B54708', bg: '#FEF3E2' }, titre: `Crédit · ${montant(c.montant, c.currency)}`, detail: (c.motif || '').replace(/^CRD-\w+\s*\|\s*/, '') || 'Sans motif', etat: STATUT_CREDIT[c.status]?.label })),
    ].filter(a => !isNaN(a.date.getTime())).sort((a, b) => b.date - a.date).slice(0, 8);

    return { produits, maxQte, valeurNette, apprMois, enAttenteQualite, volumeKg, valeurs, creditsParDevise, creditsValides, hectares, surfaceParcelles, cultures, activite };
  }, [donnees, profil]);

  // Complétude du profil (données de l'enrôlement)
  const completude = React.useMemo(() => {
    if (!profil) return { pct: 0, manquants: [] };
    const p = profil;
    const champs = [
      ['Photo KYC', !!p.extra?.photo_kyc],
      ['Date de naissance', !!p.date_naiss],
      ['Sexe', !!p.sexe],
      ['État civil', !!p.etat_civil],
      ["Pièce d'identité", !!(p.type_piece_identite && p.numero_piece_identite)],
      ['Mobile Money', !!p.telephone_mobile_money],
      ['Localisation (village)', !!(p.__tbl_ecom_village || p.idvillage)],
      ['Adresse / lieu-dit', !!p.adresse_lieu_dit],
      ['Parcelles', donnees.parcelles.length > 0],
      ['Consentement KYC', !!p.consent_kyc],
    ];
    const ok = champs.filter(c => c[1]).length;
    return { pct: Math.round((ok / champs.length) * 100), manquants: champs.filter(c => !c[1]).map(c => c[0]) };
  }, [profil, donnees.parcelles]);

  // ----------------------------------------------------- États
  if (chargement && !profil) {
    return (
      <View style={{ flex: 1, backgroundColor: UI.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={UI.vert} />
        <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted, marginTop: 12 }}>Chargement du profil…</Text>
      </View>
    );
  }
  if (!profil) {
    return (
      <View style={{ flex: 1, backgroundColor: UI.bg }}>
        <Title navigation={navigation} title="Profil agriculteur" />
        <View style={{ padding: 24 }}><Vide icone="alert-circle-outline" texte={erreur || 'Membre introuvable.'} /></View>
      </View>
    );
  }

  const p = profil;
  const nomComplet = `${p.nom || ''} ${p.postnom || ''} ${p.prenom || ''}`.replace(/\s+/g, ' ').trim();
  const age = ageDepuis(p.date_naiss);
  const photo = urlMedia(p.extra?.photo_kyc) || memberData?.photo || null;
  const adhesion = profilCooperatif?.date_adhesion || memberData?.adhesion || p.__tbl_ecom_hasmember?.createdAt || memberData?.__tbl_ecom_hasmember?.createdAt;
  const numeroMembre = memberData?.numero || p.__tbl_ecom_hasmember?.id;
  const carteQr = profilCooperatif?.carte_qr || p.__tbl_ecom_hasmember?.carte || memberData?.carte_qr;
  const kycOk = p.statut_verification === 'verifie';
  const statutCarte = carteStatut?.statut_carte;
  const carteBadge = statutCarte === 'active' ? { label: 'Carte active', fg: '#067647', bg: '#E7F6EC', icone: 'card' }
    : statutCarte === 'expiree' ? { label: 'Carte expirée', fg: '#B42318', bg: '#FDECEA', icone: 'card' }
      : { label: 'Carte à commander', fg: '#B54708', bg: '#FEF3E2', icone: 'card-outline' };
  const secondaire = profilCooperatif && profilCooperatif.est_principale === false && profilCooperatif.cooperative_principale;
  const telephone = p.a_telephone === false ? null : p.phone;
  const localisation = [p.__tbl_ecom_village?.village, p.__tbl_ecom_territoire?.territoire, p.__tbl_ecom_province?.province].filter(Boolean).join(', ');

  const actions = [
    { cle: 'appro', label: 'Approvisionner', icone: 'archive-outline', go: () => navigation.navigate(routes['bonentree'], { preselectedMember: p }) },
    { cle: 'credit', label: 'Demande de crédit', icone: 'wallet-outline', go: () => navigation.navigate(routes['credit'], { preselectedMember: p }) },
    { cle: 'stats', label: 'Statistiques', icone: 'stats-chart-outline', go: () => navigation.navigate(routes['memberdetailedstats'], { memberData: p }) },
    { cle: 'depenses', label: 'Dépenses & cash flow', icone: 'receipt-outline', go: () => navigation.navigate(routes['depensesproduction'], { memberId: p.id, memberName: nomComplet, hectares: calc.hectares || 0 }) },
    { cle: 'histo', label: 'Historique', icone: 'time-outline', go: () => navigation.navigate(routes['historiques'], { memberId: p.id, memberName: nomComplet }) },
    { cle: 'ventes', label: 'Ventes', icone: 'cart-outline', go: () => navigation.navigate(routes['commandesdone'], { memberId: p.id, memberName: nomComplet }) },
  ];

  // ----------------------------------------------------- Blocs
  const enTete = (
    <View style={{ backgroundColor: UI.blanc, borderRadius: 20, borderWidth: 1, borderColor: UI.line, overflow: 'hidden', marginBottom: 16, ...ombre }}>
      <View style={{ height: mobile ? 56 : 72, backgroundColor: UI.vert }}>
        <View style={{ position: 'absolute', right: -30, top: -40, width: 160, height: 160, borderRadius: 80, backgroundColor: 'rgba(255,255,255,0.07)' }} />
      </View>
      <View style={{ paddingHorizontal: mobile ? 16 : 22, paddingBottom: 18 }}>
        <View style={{ flexDirection: mobile ? 'column' : 'row', alignItems: mobile ? 'flex-start' : 'flex-end', gap: 14, marginTop: mobile ? -36 : -44 }}>
          <View style={{ borderRadius: 999, borderWidth: 4, borderColor: UI.blanc, backgroundColor: UI.blanc }}>
            {photo ? (
              <Image source={{ uri: photo }} style={{ width: mobile ? 76 : 92, height: mobile ? 76 : 92, borderRadius: 999 }} />
            ) : (
              <View style={{ width: mobile ? 76 : 92, height: mobile ? 76 : 92, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: p.sexe === 'F' ? '#FCE7F0' : '#E6F0FA' }}>
                <Text style={{ fontFamily: F.b, fontSize: mobile ? 26 : 32, color: p.sexe === 'F' ? '#A3245C' : '#1D4E89' }}>{`${(p.nom || '?')[0]}${(p.postnom || '')[0] || ''}`.toUpperCase()}</Text>
              </View>
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0, paddingBottom: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={{ fontFamily: F.b, fontSize: mobile ? 20 : 23, color: UI.ink }}>{nomComplet || 'Membre'}</Text>
              {kycOk ? <SafeIcon IconComponent={Ionicons} name="shield-checkmark" size={18} color={UI.vert} /> : null}
            </View>
            <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted, marginTop: 2 }}>
              {[p.sexe ? (p.sexe === 'F' ? 'Agricultrice' : 'Agriculteur') : 'Agriculteur', age !== null ? `${age} ans` : null, localisation || null].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {!mobile ? (
            <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 4 }}>
              {telephone && Platform.OS !== 'web' ? <Bouton variante="contour" icone="call-outline" label="Appeler" onPress={() => Linking.openURL(`tel:${telephone}`)} /> : null}
              <Bouton icone="archive-outline" label="Approvisionner" onPress={actions[0].go} />
            </View>
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 }}>
          <Pastille icone="checkmark-circle" label={`Adhésion ${adhesionLib(profilCooperatif?.statut_adhesion)}`} fg="#067647" bg="#E7F6EC" />
          <Pastille icone={carteBadge.icone} label={carteBadge.label} fg={carteBadge.fg} bg={carteBadge.bg} />
          <Pastille icone={kycOk ? 'shield-checkmark' : 'shield-outline'} label={kycOk ? 'KYC vérifié' : 'KYC à vérifier'} fg={kycOk ? '#067647' : '#6941C6'} bg={kycOk ? '#E7F6EC' : '#F4F0FD'} />
          {secondaire ? <Pastille icone="git-branch-outline" label={`Principale : ${profilCooperatif.cooperative_principale.cooperative}`} fg="#1D4E89" bg="#E6F0FA" /> : null}
          {p.a_telephone === false ? <Pastille icone="people-outline" label="Sans téléphone" fg="#B54708" bg="#FEF3E2" /> : null}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 16, borderTopWidth: 1, borderTopColor: '#F0F3F1', paddingTop: 14, rowGap: 12 }}>
          {[
            { icone: 'id-card-outline', label: 'N° membre', valeur: numeroMembre ? `#${numeroMembre}` : '—' },
            { icone: 'qr-code-outline', label: 'Carte QR', valeur: carteQr || '—' },
            { icone: p.a_telephone === false ? 'people-outline' : 'call-outline', label: p.a_telephone === false ? 'Proche' : 'Téléphone', valeur: p.a_telephone === false ? `${p.telephone_proche || '—'}` : (p.phone || '—') },
            { icone: 'calendar-outline', label: 'Membre depuis', valeur: dateCourte(adhesion) || '—' },
          ].map(x => (
            <View key={x.label} style={{ width: mobile ? '50%' : '25%', flexDirection: 'row', gap: 8, paddingRight: 8 }}>
              <SafeIcon IconComponent={Ionicons} name={x.icone} size={16} color={UI.soft} style={{ marginTop: 2 }} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>{x.label}</Text>
                <Text numberOfLines={1} style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink }}>{x.valeur}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>
    </View>
  );

  const kpis = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
      <Kpi icone="leaf" teinte={{ fg: '#3B7D23', bg: '#EEF7E8' }} label="Superficie" valeur={`${nombre(calc.hectares)} ha`} detail={donnees.parcelles.length ? `${donnees.parcelles.length} parcelle${donnees.parcelles.length > 1 ? 's' : ''}` : 'Déclarée à l\'adhésion'} />
      <Kpi icone="archive" teinte={{ fg: UI.vert, bg: UI.vertPale }} label="Livraisons" valeur={donnees.approvisionnements.length} detail={calc.volumeKg ? `${nombre(calc.volumeKg / 1000, 1)} t livrées · ${calc.apprMois} ce mois` : `${calc.apprMois} ce mois`} />
      <Kpi icone="cash" teinte={{ fg: '#1D4E89', bg: '#E6F0FA' }} label="Revenus" valeur={calc.valeurNette ? montant(calc.valeurNette) : (calc.valeurs[0] || '0 CDF')} detail={calc.valeurNette ? 'Net producteur (livraisons)' : `${donnees.ventes.length} vente${donnees.ventes.length > 1 ? 's' : ''}`} />
      <Kpi icone="wallet" teinte={{ fg: '#B54708', bg: '#FEF3E2' }} label="Crédits" valeur={donnees.credits.length} detail={donnees.credits.length ? Object.entries(calc.creditsParDevise).map(([d, v]) => montant(v, d)).join(' · ') : 'Aucun crédit'} />
    </View>
  );

  const actionsRapides = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
      {actions.filter(a => mobile || a.cle !== 'appro').map(a => (
        <Pressable key={a.cle} onPress={a.go} style={({ hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: 7, height: 38, paddingHorizontal: 13, borderRadius: 999, backgroundColor: hovered ? UI.vertPale : UI.blanc, borderWidth: 1, borderColor: UI.line })}>
          <SafeIcon IconComponent={Ionicons} name={a.icone} size={15} color={UI.vertFonce} />
          <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink }}>{a.label}</Text>
        </Pressable>
      ))}
    </View>
  );

  const blocCompletude = (
    <Carte titre="Complétude du profil" sousTitre="Données collectées à l'enrôlement" icone="checkmark-done-outline"
      droite={<Text style={{ fontFamily: F.b, fontSize: 18, color: completude.pct >= 80 ? UI.vert : completude.pct >= 50 ? '#B54708' : '#B42318' }}>{completude.pct}%</Text>}>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: '#EEF2EF', overflow: 'hidden' }}>
        <View style={{ width: `${completude.pct}%`, height: '100%', borderRadius: 4, backgroundColor: completude.pct >= 80 ? UI.vert : completude.pct >= 50 ? '#F79009' : '#F04438' }} />
      </View>
      {completude.manquants.length ? (
        <>
          <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink, marginTop: 14, marginBottom: 8 }}>À compléter</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {completude.manquants.map(m => <Pastille key={m} label={m} fg="#5F6B66" bg="#F1F4F2" />)}
          </View>
        </>
      ) : <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.vertFonce, marginTop: 10 }}>Profil complet.</Text>}
    </Carte>
  );

  const blocCarte = (
    <Carte titre="Adhésion & carte membre" sousTitre={profilCooperatif?.cooperative_active?.cooperative || 'Coopérative'} icone="card-outline">
      <View style={{ borderRadius: 14, padding: 16, backgroundColor: statutCarte === 'active' ? UI.vert : '#24352C', marginBottom: 12 }}>
        <Text style={{ fontFamily: F.m, fontSize: 10.5, letterSpacing: 1, color: 'rgba(255,255,255,0.75)' }}>CARTE MEMBRE AGRICULTEUR</Text>
        <Text style={{ fontFamily: F.b, fontSize: 16, color: '#FFFFFF', marginTop: 10 }} numberOfLines={1}>{nomComplet}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 12 }}>
          <View>
            <Text style={{ fontFamily: F.r, fontSize: 11, color: 'rgba(255,255,255,0.75)' }}>N° {carteQr || '—'}</Text>
            <Text style={{ fontFamily: F.r, fontSize: 11, color: 'rgba(255,255,255,0.75)' }}>
              {carteStatut?.date_expiration_carte ? `Valide jusqu'au ${dateCourte(carteStatut.date_expiration_carte)}` : 'Carte PVC non achetée'}
            </Text>
          </View>
          <SafeIcon IconComponent={Ionicons} name="qr-code" size={34} color="#FFFFFF" />
        </View>
      </View>
      <Info label="Statut de la carte" valeur={carteBadge.label} icone="card-outline" />
      <Info label="Adhésion" valeur={profilCooperatif?.statut_adhesion ? libelle(adhesionLib(profilCooperatif.statut_adhesion)) : null} icone="people-outline" />
      <Info label="Type de coopérative" valeur={profilCooperatif ? (profilCooperatif.est_principale || !profilCooperatif.cooperative_principale ? 'Principale' : 'Secondaire') : null} icone="git-branch-outline" />
      <Info label="Année d'adhésion" valeur={p.annee_adhesion ? `${p.annee_adhesion}${p.anciennete_cooperative ? ` · ${p.anciennete_cooperative} an${p.anciennete_cooperative > 1 ? 's' : ''}` : ''}` : null} icone="calendar-outline" dernier />
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        {statutCarte === 'active' ? <View style={{ flex: 1 }}><Bouton variante="contour" icone="eye-outline" label="Voir la carte" onPress={() => setShowCardModal(true)} /></View> : null}
        {carteStatut?.peut_commander ? <View style={{ flex: 1 }}><Bouton icone="card-outline" label={statutCarte === 'expiree' ? 'Renouveler la carte' : 'Commander la carte'} onPress={() => setShowCommanderModal(true)} /></View> : null}
      </View>
    </Carte>
  );

  const blocIdentite = (
    <Carte titre="Identité & KYC" sousTitre="Pièce, état civil et paiement mobile" icone="person-outline">
      <Info label="Sexe" valeur={p.sexe ? (p.sexe === 'F' ? 'Femme' : 'Homme') : null} icone="male-female-outline" />
      <Info label="Date de naissance" valeur={p.date_naiss ? `${dateLongue(/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(p.date_naiss) ? p.date_naiss.split('/').reverse().join('-') : p.date_naiss) || p.date_naiss}${age !== null ? ` (${age} ans)` : ''}` : null} icone="gift-outline" />
      <Info label="État civil" valeur={libelle(p.etat_civil)} icone="heart-outline" />
      <Info label="Taille du ménage" valeur={p.taille_menage ? `${p.taille_menage} personne${p.taille_menage > 1 ? 's' : ''}` : null} icone="home-outline" />
      <Info label="Pièce d'identité" valeur={p.type_piece_identite ? `${p.type_piece_identite}${p.numero_piece_identite ? ` · ${p.numero_piece_identite}` : ''}` : null} icone="document-text-outline" />
      <Info label="Zone de délivrance" valeur={p.zone_delivrance_piece} icone="location-outline" />
      <Info label="Mobile Money" valeur={p.telephone_mobile_money ? `${p.telephone_mobile_money}${p.operateur_mobile_money ? ` · ${p.operateur_mobile_money}` : ''}` : null} icone="phone-portrait-outline" />
      {p.a_telephone === false ? (
        <Info label="Proche à contacter" valeur={[p.nom_proche, p.lien_proche === 'Autre' ? p.lien_proche_autre : p.lien_proche, p.telephone_proche].filter(Boolean).join(' · ')} icone="people-outline" />
      ) : null}
      <Info label="Email" valeur={p.email} icone="mail-outline" />
      <Info label="Consentement KYC" valeur={p.consent_kyc ? `Accordé${p.consent_at ? ` le ${dateCourte(p.consent_at)}` : ''}` : null} icone="checkmark-circle-outline" />
      <Info label="Vérification" valeur={kycOk ? `Vérifié${p.date_verification ? ` le ${dateCourte(p.date_verification)}` : ''}` : 'En attente de vérification'} icone="shield-outline" dernier />
    </Carte>
  );

  const blocLocalisation = (
    <Carte titre="Localisation" sousTitre="Adresse administrative" icone="location-outline">
      <Info label="Province" valeur={p.__tbl_ecom_province?.province} icone="map-outline" />
      <Info label="Territoire" valeur={p.__tbl_ecom_territoire?.territoire} icone="navigate-outline" />
      <Info label="Village / ville" valeur={p.__tbl_ecom_village?.village} icone="home-outline" />
      <Info label="Adresse / lieu-dit" valeur={p.adresse_lieu_dit} icone="pin-outline" dernier />
    </Carte>
  );

  const blocExploitation = (
    <Carte titre="Exploitation agricole" sousTitre="Parcelles et cultures" icone="leaf-outline"
      droite={<Text style={{ fontFamily: F.b, fontSize: 15, color: UI.vertFonce }}>{nombre(calc.hectares)} ha</Text>}>
      {calc.cultures.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
          {calc.cultures.map(c => <Pastille key={c} icone="leaf-outline" label={c} fg={UI.vertFonce} bg={UI.vertPale} />)}
        </View>
      ) : null}
      {listeOuVide(p.typeAgriculture).length ? <Info label="Type d'agriculture" valeur={listeOuVide(p.typeAgriculture).join(', ')} icone="options-outline" /> : null}
      {donnees.parcelles.length ? donnees.parcelles.map((pa, i) => (
        <View key={pa.id || i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, backgroundColor: '#F8FAF9', borderWidth: 1, borderColor: '#EEF2EF', marginTop: 8 }}>
          <View style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: '#EEF7E8', alignItems: 'center', justifyContent: 'center' }}>
            <SafeIcon IconComponent={Ionicons} name="map" size={18} color="#3B7D23" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink }} numberOfLines={1}>{pa.code_parcelle || `Parcelle ${i + 1}`} · {pa.culture_libre || pa.culture || 'Culture non précisée'}</Text>
            <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={1}>
              {[pa.tenure_fonciere ? libelle(pa.tenure_fonciere) : null, pa.campagne || null, pa.gps_latitude && pa.gps_longitude ? 'GPS relevé' : 'Sans GPS'].filter(Boolean).join(' · ')}
            </Text>
            {(pa.productions || []).map((x, k) => (
              <Text key={k} style={{ fontFamily: F.m, fontSize: 12, color: UI.vertFonce, marginTop: 2 }} numberOfLines={1}>
                {x.produit} : {x.estimee ? '≈ ' : ''}{nombre(x.qte)} {x.unite || ''}{x.campagne ? ` · saison ${x.campagne} ${x.annee || ''}` : ''}
              </Text>
            ))}
          </View>
          <Text style={{ fontFamily: F.b, fontSize: 14, color: UI.ink }}>{nombre(pa.superficie_ha)} ha</Text>
        </View>
      )) : <Vide icone="map-outline" texte={parseFloat(p.hectare_cultive) > 0 ? `${nombre(p.hectare_cultive)} ha déclarés, aucune parcelle détaillée.` : 'Aucune parcelle enregistrée.'} />}
    </Carte>
  );

  const blocProduction = (
    <Carte titre="Production livrée" sousTitre="Volumes par produit" icone="bar-chart-outline"
      droite={calc.enAttenteQualite ? <Pastille label={`${calc.enAttenteQualite} en contrôle qualité`} fg="#B54708" bg="#FEF3E2" /> : null}>
      {calc.produits.length ? calc.produits.map(pr => (
        <View key={`${pr.nom}${pr.unite}`} style={{ marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
            <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink, flex: 1 }} numberOfLines={1}>{pr.nom}</Text>
            <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }}>{nombre(pr.qte)} {pr.unite}<Text style={{ fontFamily: F.r, color: UI.muted }}>{`  · ${pr.livraisons} livr.`}</Text></Text>
          </View>
          <View style={{ height: 7, borderRadius: 4, backgroundColor: '#EEF2EF', overflow: 'hidden' }}>
            <View style={{ width: `${calc.maxQte ? Math.max(4, (pr.qte / calc.maxQte) * 100) : 0}%`, height: '100%', borderRadius: 4, backgroundColor: UI.vert }} />
          </View>
        </View>
      )) : <Vide icone="archive-outline" texte="Aucune livraison enregistrée pour ce membre." />}
    </Carte>
  );

  const blocCredits = (
    <Carte titre="Crédits" sousTitre={donnees.credits.length ? `${calc.creditsValides.length} validé${calc.creditsValides.length > 1 ? 's' : ''} sur ${donnees.credits.length}` : 'Financement du membre'} icone="wallet-outline">
      {donnees.credits.length ? donnees.credits.slice(0, 4).map(c => {
        const s = STATUT_CREDIT[c.status] || STATUT_CREDIT[0];
        return (
          <Pressable key={c.id} onPress={() => navigation.navigate(routes['detailscredit'], { creditId: c.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F0F3F1' }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink }}>{montant(c.montant, c.currency)}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={1}>{(c.motif || '').replace(/^CRD-\w+\s*\|\s*/, '') || 'Sans motif'}{c.periode_remboursement ? ` · ${c.periode_remboursement} mois` : ''}</Text>
            </View>
            <Pastille label={s.label} fg={s.fg} bg={s.bg} />
          </Pressable>
        );
      }) : <Vide icone="wallet-outline" texte="Aucune demande de crédit." />}
      <View style={{ marginTop: 12 }}><Bouton variante="contour" icone="add" label="Nouvelle demande de crédit" onPress={actions[1].go} /></View>
    </Carte>
  );

  const blocActivite = (
    <Carte titre="Activité récente" sousTitre="Livraisons, ventes et crédits" icone="pulse-outline">
      {calc.activite.length ? calc.activite.map((a, i) => (
        <View key={a.id} style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ alignItems: 'center' }}>
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: a.teinte.bg, alignItems: 'center', justifyContent: 'center' }}>
              <SafeIcon IconComponent={Ionicons} name={a.icone} size={15} color={a.teinte.fg} />
            </View>
            {i < calc.activite.length - 1 ? <View style={{ width: 2, flex: 1, backgroundColor: '#EEF2EF', marginVertical: 3 }} /> : null}
          </View>
          <View style={{ flex: 1, paddingBottom: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink, flex: 1 }} numberOfLines={1}>{a.titre}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>{dateCourte(a.date)}</Text>
            </View>
            <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={1}>{a.detail}</Text>
            {a.etat ? <Text style={{ fontFamily: F.m, fontSize: 11.5, color: '#B54708', marginTop: 2 }}>{a.etat}</Text> : null}
          </View>
        </View>
      )) : <Vide icone="time-outline" texte="Aucune activité pour l'instant." />}
    </Carte>
  );

  // Colonnes équilibrées : profil (gauche) / activité économique (droite)
  const colGauche = [blocIdentite, blocExploitation, blocLocalisation, blocCredits];
  const colDroite = [blocCarte, blocCompletude, blocProduction, blocActivite];

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Profil agriculteur" subtitle={nomComplet} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ width: '100%', maxWidth: 1120, alignSelf: 'center', padding: mobile ? 12 : 20, paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={rafraichit} onRefresh={() => { setRafraichit(true); tout(); }} colors={[UI.vert]} />}
        showsVerticalScrollIndicator={false}
      >
        {enTete}
        {chargement ? <ActivityIndicator color={UI.vert} style={{ marginBottom: 12 }} /> : null}
        {kpis}
        {actionsRapides}
        {large ? (
          <View style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
            <View style={{ flex: 1.1 }}>{colGauche.map((b, i) => <React.Fragment key={i}>{b}</React.Fragment>)}</View>
            <View style={{ flex: 1 }}>{colDroite.map((b, i) => <React.Fragment key={i}>{b}</React.Fragment>)}</View>
          </View>
        ) : (
          [blocCarte, blocCompletude, blocIdentite, blocExploitation, blocProduction, blocCredits, blocLocalisation, blocActivite].map((b, i) => <React.Fragment key={i}>{b}</React.Fragment>)
        )}
        <Pressable onPress={() => navigation.navigate(routes['qrcodemember'])} style={{ height: 48, borderRadius: 14, backgroundColor: UI.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 }}>
          <SafeIcon IconComponent={Ionicons} name="qr-code-outline" size={18} color="#FFFFFF" />
          <Text style={{ fontFamily: F.b, fontSize: 14, color: '#FFFFFF' }}>Scanner une autre carte membre</Text>
        </Pressable>
      </ScrollView>

      {/* Aperçu carte membre - recto/verso, vertical/horizontal + impression */}
      <Modal visible={showCardModal} transparent animationType="fade" onRequestClose={() => setShowCardModal(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(16,28,22,0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ backgroundColor: UI.blanc, borderRadius: 20, padding: 20, width: '100%', maxWidth: 420, alignItems: 'center' }}>
            <Text style={{ fontFamily: F.b, fontSize: 16, color: UI.ink, marginBottom: 14 }}>Carte membre</Text>
            <MemberCardPreview
              member={p}
              carteInfo={{ carte_qr: profilCooperatif?.carte_qr, date_achat_carte: carteStatut?.date_achat_carte, date_expiration_carte: carteStatut?.date_expiration_carte }}
              orientation={cardOrientation}
              face={cardFace}
              onToggleFace={() => setCardFace(cardFace === 'recto' ? 'verso' : 'recto')}
              onToggleOrientation={() => setCardOrientation(cardOrientation === 'horizontal' ? 'vertical' : 'horizontal')}
            />
            <View style={{ width: '100%', marginTop: 18, gap: 8 }}>
              <Bouton icone="print-outline" label="Imprimer la carte" onPress={__onImprimerCarte} />
              <Bouton variante="contour" label="Fermer" onPress={() => setShowCardModal(false)} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Commande de carte - devise CDF/USD + mon numéro / autre numéro + FlexPay */}
      <Modal visible={showCommanderModal} transparent animationType="fade" onRequestClose={() => setShowCommanderModal(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(16,28,22,0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ backgroundColor: UI.blanc, borderRadius: 20, padding: 20, width: '100%', maxWidth: 440 }}>
            <Text style={{ fontFamily: F.b, fontSize: 17, color: UI.ink }}>Commander la carte membre</Text>
            <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 4, marginBottom: 16 }}>
              {carteStatut?.prix ? `${montant(carteStatut.prix.CDF?.montant, 'CDF')} (≈ ${carteStatut.prix.USD?.montant} USD) · ` : ''}valable 1 an à partir de l'achat.
            </Text>
            <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink, marginBottom: 8 }}>Devise</Text>
            <Choix options={[{ cle: 'CDF', label: 'CDF' }, { cle: 'USD', label: 'USD' }]} valeur={devise} onChange={setDevise} />
            <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink, marginTop: 16, marginBottom: 8 }}>Numéro à débiter</Text>
            <Choix options={[{ cle: 'moi', label: 'Numéro du membre' }, { cle: 'autre', label: 'Autre numéro' }]} valeur={modeNumero} onChange={setModeNumero} />
            {modeNumero === 'autre' ? (
              <TextInput
                placeholder="Ex : 0810000000"
                placeholderTextColor={UI.muted}
                value={numeroAutre}
                onChangeText={setNumeroAutre}
                keyboardType="phone-pad"
                style={{ height: 46, borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingHorizontal: 14, marginTop: 10, fontFamily: F.r, fontSize: 14, color: UI.ink }}
              />
            ) : null}
            <View style={{ marginTop: 20, gap: 8 }}>
              {!enAttenteConfirmation ? (
                <Bouton icone="phone-portrait-outline" label="Lancer le paiement FlexPay" onPress={__onLancerCommandeCarte} chargement={isCommanding} />
              ) : (
                <>
                  <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, textAlign: 'center' }}>En attente de la confirmation sur le téléphone…</Text>
                  <Bouton icone="refresh" label="Vérifier le paiement" onPress={__onVerifierPaiementCarte} />
                </>
              )}
              <Bouton variante="contour" label="Fermer" onPress={() => { setShowCommanderModal(false); setEnAttenteConfirmation(false); }} />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

export default MemberMiniDashboard;
