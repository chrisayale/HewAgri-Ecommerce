import * as React from 'react';
import { View, Text, TextInput, Pressable, SectionList, Platform, ActivityIndicator, RefreshControl, useWindowDimensions } from 'react-native';
import { Title } from '../../components/Title/Title';
import { routes } from '../../assets/helper/helper.routes';
import { onRunExternalRQST } from '../../services/communications';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';

// ---------------------------------------------------------------------------
// Ventes / commandes livrées.
//  - Coopérative (accueil « Effectuées ») : GET /commandes/list/bycooperativeandstate/:coop/4
//    -> une carte par commande (transaction), toutes ses lignes, commissions et net.
//  - Membre (profil « Ventes »)          : GET /commandes/ventes/bymember/:id
//    -> uniquement les ventes servies depuis SES lots de livraison (traçabilité
//       FIFO/FEFO), montants au prorata de sa quantité. Jamais estimé.
// ---------------------------------------------------------------------------
const UI = { bg: '#F3F6F4', vert: '#048343', vertFonce: '#03622F', vertPale: '#E9F6EF', ink: '#17251D', muted: '#5F6B66', soft: '#8A968F', line: '#E3EAE6', champ: '#D5DED9', blanc: '#FFFFFF', piste: '#EDF2EF' };
const F = { r: 'mons-a', m: 'mons-m', b: 'mons' };
const ombre = Platform.OS === 'web' ? { boxShadow: '0 1px 2px rgba(16,40,28,0.05), 0 4px 14px rgba(16,40,28,0.04)' } : { elevation: 1 };
const STATUT = {
  bon: { fg: '#067647', bg: '#E7F6EC' },
  attention: { fg: '#B54708', bg: '#FEF3E2' },
  critique: { fg: '#B42318', bg: '#FDECEA' },
  info: { fg: '#1D4E89', bg: '#E6F0FA' },
  neutre: { fg: '#5F6B66', bg: '#EEF2F0' },
};
export const ETATS_COMMANDE = {
  0: { label: 'Non payée', ton: 'critique', icone: 'alert-circle-outline' },
  1: { label: 'Annulée', ton: 'neutre', icone: 'close-circle-outline' },
  2: { label: 'En livraison', ton: 'info', icone: 'bicycle-outline' },
  3: { label: 'Payée · à livrer', ton: 'attention', icone: 'cube-outline' },
  4: { label: 'Livrée', ton: 'bon', icone: 'checkmark-circle-outline' },
};
const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

const nombre = (n, dec = 0) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: dec });
const montant = (n, devise = 'CDF') => `${nombre(n)} ${devise}`;
const dateHeure = (d) => { const x = new Date(d); return isNaN(x.getTime()) ? '—' : `${x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })} · ${x.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`; };
const dateLongue = (d) => { const x = new Date(d); return isNaN(x.getTime()) ? '—' : x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }); };
const nomClient = (u) => [u?.nom, u?.postnom].filter(Boolean).join(' ') || 'Client';
const normaliser = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// ---------------------------------------------------------------------------
const Pastille = ({ label, ton = 'neutre', icone }) => {
  const c = STATUT[ton];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 9, borderRadius: 999, backgroundColor: c.bg, alignSelf: 'flex-start' }}>
      {icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={12} color={c.fg} /> : null}
      <Text style={{ fontFamily: F.m, fontSize: 11.5, color: c.fg }}>{label}</Text>
    </View>
  );
};

const Kpi = ({ icone, label, valeur, detail }) => (
  <View style={{ flexGrow: 1, flexBasis: '45%', minWidth: 140, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, padding: 14, ...ombre }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
        <SafeIcon IconComponent={Ionicons} name={icone} size={16} color={UI.vert} />
      </View>
      <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: UI.muted }} numberOfLines={1}>{label}</Text>
    </View>
    <Text style={{ fontFamily: F.b, fontSize: 19, color: UI.ink, marginTop: 10 }} numberOfLines={1}>{valeur}</Text>
    {detail ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 2 }} numberOfLines={2}>{detail}</Text> : null}
  </View>
);

const Montant = ({ label, valeur, fort, negatif }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingVertical: 2 }}>
    <Text style={{ fontFamily: fort ? F.m : F.r, fontSize: 12, color: fort ? UI.ink : UI.muted }}>{label}</Text>
    <Text style={{ fontFamily: fort ? F.b : F.m, fontSize: fort ? 13.5 : 12.5, color: UI.ink }}>{negatif ? '−' : ''}{valeur}</Text>
  </View>
);

const CarteBase = ({ onPress, children, label }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
    style={({ hovered, pressed }) => ({ flex: 1, minWidth: 0, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: hovered ? UI.champ : UI.line, padding: 16, opacity: pressed ? 0.85 : 1, ...ombre })}>
    {children}
  </Pressable>
);

const EnteteCarte = ({ reference, date, etat }) => (
  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
    <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
      <SafeIcon IconComponent={Ionicons} name="receipt-outline" size={19} color={UI.vert} />
    </View>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.ink }} numberOfLines={1}>{reference}</Text>
      <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 1 }}>{dateHeure(date)}</Text>
    </View>
    <SafeIcon IconComponent={Ionicons} name="chevron-forward" size={18} color={UI.soft} />
  </View>
);

// Commande de la coopérative (une transaction, une ou plusieurs lignes).
const CarteCommande = ({ c, onPress }) => {
  const etat = ETATS_COMMANDE[c.state] || ETATS_COMMANDE[4];
  const t = c.lignes[0];
  return (
    <CarteBase onPress={onPress} label={`Commande ${c.transaction}`}>
      <EnteteCarte reference={c.transaction} date={c.date} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        <Pastille {...etat} />
        <Pastille label={t.__tbl_ecom_typelivraison?.type || 'Livraison'} ton="neutre" icone="navigate-outline" />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
        <SafeIcon IconComponent={Ionicons} name="person-outline" size={14} color={UI.muted} />
        <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: UI.ink }} numberOfLines={1}>{nomClient(t.__tbl_ecom_user)}{t.__tbl_ecom_user?.phone ? <Text style={{ fontFamily: F.r, color: UI.muted }}> · {t.__tbl_ecom_user.phone}</Text> : null}</Text>
      </View>
      <View style={{ marginTop: 10, gap: 6 }}>
        {c.lignes.map((l) => (
          <View key={l.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: UI.vert }} />
            <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: UI.ink }} numberOfLines={1}>{l.__tbl_ecom_produit?.produit || 'Produit'}</Text>
            <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{nombre(l.qte, 2)} {l.__tbl_ecom_unitesmesure?.unity || ''} × {nombre(l.prix_unit)}</Text>
          </View>
        ))}
      </View>
      <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: UI.line }}>
        {(() => {
          // prix_total inclut les frais de livraison : produits = qte × prix unitaire.
          const produits = c.lignes.reduce((t, l) => t + (Number(l.prix_unit) > 0 ? Number(l.qte) * Number(l.prix_unit) : Number(l.prix_total) || 0), 0);
          const frais = c.total - produits;
          return frais > 0.5 ? (<>
            <Montant label="Produits" valeur={montant(produits, c.devise)} />
            <Montant label="Livraison et frais" valeur={montant(frais, c.devise)} />
          </>) : null;
        })()}
        <Montant label="Total payé par le client" valeur={montant(c.total, c.devise)} fort />
        {c.commissionCoop > 0 ? <Montant label="Commission coopérative" valeur={montant(c.commissionCoop, c.devise)} /> : null}
        {c.netProducteur !== null ? <Montant label="Net producteurs" valeur={montant(c.netProducteur, c.devise)} /> : null}
      </View>
    </CarteBase>
  );
};

// Vente attribuée à un membre (part de la commande servie depuis ses lots).
const CarteVente = ({ v, onPress }) => {
  const c = v.commande || {};
  const etat = ETATS_COMMANDE[v.state] || ETATS_COMMANDE[4];
  const unite = c.__tbl_ecom_unitesmesure?.unity || '';
  return (
    <CarteBase onPress={onPress} label={`Vente ${v.transaction || ''}`}>
      <EnteteCarte reference={c.__tbl_ecom_produit?.produit || 'Produit'} date={c.createdAt} />
      <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 6 }} numberOfLines={1}>Commande {v.transaction || `#${v.id_commande}`}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        <Pastille {...etat} />
        <Pastille label={`${nombre(v.part * 100)} % de la commande`} ton="neutre" icone="pie-chart-outline" />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10, marginTop: 12 }}>
        <View>
          <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>Vendu depuis vos lots</Text>
          <Text style={{ fontFamily: F.b, fontSize: 19, color: UI.ink, marginTop: 1 }}>{nombre(v.qte_membre, 2)} <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.muted }}>{unite}</Text></Text>
          <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>sur {nombre(v.qte_commande, 2)} {unite} commandés</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>Client</Text>
          <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink, marginTop: 1, maxWidth: 160 }} numberOfLines={1}>{nomClient(c.__tbl_ecom_user)}</Text>
        </View>
      </View>
      <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: UI.line }}>
        <Montant label={`Prix : ${nombre(v.prix_unit)} ${v.currency} / ${unite || 'unité'}`} valeur={montant(v.montant_brut, v.currency)} />
        {v.commission_cooperative + v.commission_kivugreen > 0 ? <Montant label="Commissions" valeur={montant(v.commission_cooperative + v.commission_kivugreen, v.currency)} negatif /> : null}
        <Montant label="Net producteur" valeur={v.net_producteur === null ? 'Non calculé' : montant(v.net_producteur, v.currency)} fort />
      </View>
    </CarteBase>
  );
};

// ---------------------------------------------------------------------------
export const CommandeslistebystateScreen = ({ route, navigation }) => {
  const { width } = useWindowDimensions();
  const colonnes = width >= 1100 ? 3 : width >= 700 ? 2 : 1;
  const idcooperative = global.idcooperative;
  const memberId = route?.params?.memberId;
  const memberName = route?.params?.memberName;
  const modeMembre = !!memberId;
  const etatListe = 4;

  const [donnees, setDonnees] = React.useState({ rows: [], synthese: null, tracabilite_depuis: null });
  const [chargement, setChargement] = React.useState(true);
  const [rafraichir, setRafraichir] = React.useState(false);
  const [erreur, setErreur] = React.useState(null);
  const [recherche, setRecherche] = React.useState('');
  const [filtre, setFiltre] = React.useState('tout');

  const charger = React.useCallback(() => {
    const url = modeMembre ? `/commandes/ventes/bymember/${memberId}` : `/commandes/list/bycooperativeandstate/${idcooperative}/${etatListe}`;
    onRunExternalRQST({ method: 'GET', url }, (err, done) => {
      if (done?.status === 200) {
        setDonnees({ rows: done.data?.rows || [], synthese: done.data?.synthese || null, tracabilite_depuis: done.data?.tracabilite_depuis || null });
        setErreur(null);
      } else {
        setErreur(done?.data?.message || 'Impossible de charger les ventes. Vérifiez la connexion puis réessayez.');
      }
      setChargement(false);
      setRafraichir(false);
    });
  }, [modeMembre, memberId, idcooperative]);

  React.useEffect(() => { charger(); }, [charger]);

  // Coopérative : regroupe les lignes par transaction (une commande = une carte).
  const commandes = React.useMemo(() => {
    if (modeMembre) return [];
    const m = new Map();
    donnees.rows.forEach((l) => {
      const cle = l.transaction || `#${l.id}`;
      if (!m.has(cle)) m.set(cle, { cle, transaction: l.transaction || `Commande #${l.id}`, state: l.state, date: l.createdAt, devise: l.currency || 'CDF', lignes: [], total: 0, commissionCoop: 0, netProducteur: null });
      const c = m.get(cle);
      c.lignes.push(l);
      c.total += Number(l.prix_total) || 0;
      c.commissionCoop += Number(l.montant_commission_cooperative) || 0;
      if (l.montant_net_producteur !== null && l.montant_net_producteur !== undefined) c.netProducteur = (c.netProducteur || 0) + Number(l.montant_net_producteur);
      if (new Date(l.createdAt) > new Date(c.date)) c.date = l.createdAt;
    });
    return [...m.values()];
  }, [donnees.rows, modeMembre]);

  const elements = modeMembre ? donnees.rows : commandes;

  // Synthèse
  const synthese = React.useMemo(() => {
    if (modeMembre) return donnees.synthese;
    const clients = new Set(donnees.rows.map((l) => l.createdby));
    const produits = {};
    donnees.rows.forEach((l) => { const p = l.__tbl_ecom_produit?.produit || 'Produit'; produits[p] = (produits[p] || 0) + (Number(l.prix_total) || 0); });
    return {
      nb: commandes.length,
      ca: commandes.reduce((s, c) => s + c.total, 0),
      commission: commandes.reduce((s, c) => s + c.commissionCoop, 0),
      commissionConnue: donnees.rows.some((l) => l.montant_commission_cooperative !== null && l.montant_commission_cooperative !== undefined),
      net: commandes.reduce((s, c) => s + (c.netProducteur || 0), 0),
      netConnu: commandes.some((c) => c.netProducteur !== null),
      clients: clients.size,
      produits: Object.entries(produits).map(([produit, m]) => ({ produit, montant: m })).sort((a, b) => b.montant - a.montant),
    };
  }, [modeMembre, donnees, commandes]);

  const netMembreConnu = modeMembre && donnees.rows.some((v) => v.realisee && v.net_producteur !== null);
  const unitesMembre = [...new Set(donnees.rows.filter((v) => v.realisee).map((v) => v.commande?.__tbl_ecom_unitesmesure?.unity).filter(Boolean))];

  // Filtres (mode membre : par état de commande)
  const filtres = modeMembre ? [
    { cle: 'tout', label: 'Toutes', n: donnees.rows.length },
    ...[4, 2, 3, 0, 1].map((s) => ({ cle: String(s), label: ETATS_COMMANDE[s].label, n: donnees.rows.filter((v) => v.state === s).length })).filter((f) => f.n > 0),
  ] : [];

  const sections = React.useMemo(() => {
    const dateDe = (e) => (modeMembre ? e.commande?.createdAt : e.date);
    const q = normaliser(recherche.trim());
    const texte = (e) => (modeMembre
      ? `${e.transaction} ${e.commande?.__tbl_ecom_produit?.produit} ${nomClient(e.commande?.__tbl_ecom_user)} ${e.commande?.__tbl_ecom_user?.phone}`
      : `${e.transaction} ${e.lignes.map((l) => l.__tbl_ecom_produit?.produit).join(' ')} ${nomClient(e.lignes[0].__tbl_ecom_user)} ${e.lignes[0].__tbl_ecom_user?.phone}`);
    const liste = elements
      .filter((e) => filtre === 'tout' || String(e.state) === filtre)
      .filter((e) => !q || normaliser(texte(e)).includes(q))
      .sort((a, b) => new Date(dateDe(b)) - new Date(dateDe(a)));
    const groupes = new Map();
    liste.forEach((e) => {
      const d = new Date(dateDe(e));
      const cle = isNaN(d.getTime()) ? 'x' : `${d.getFullYear()}-${String(d.getMonth()).padStart(2, '0')}`;
      if (!groupes.has(cle)) groupes.set(cle, { cle, titre: isNaN(d.getTime()) ? 'Date inconnue' : `${MOIS[d.getMonth()]} ${d.getFullYear()}`, items: [], montant: 0 });
      const g = groupes.get(cle);
      g.items.push(e);
      g.montant += modeMembre ? (e.realisee ? e.montant_brut : 0) : e.total;
    });
    return [...groupes.values()].map((g) => {
      const data = [];
      for (let i = 0; i < g.items.length; i += colonnes) data.push(g.items.slice(i, i + colonnes));
      return { ...g, data, total: g.items.length };
    });
  }, [elements, filtre, recherche, colonnes, modeMembre]);
  const nbAffiches = sections.reduce((s, g) => s + g.total, 0);

  const ouvrir = (e) => {
    if (modeMembre) {
      navigation.navigate(routes['detailscommande'], { item: e.commande, group: [], id_transaction: e.transaction, partMembre: { nom: memberName, qte: e.qte_membre, unite: e.commande?.__tbl_ecom_unitesmesure?.unity || '', part: e.part, montant_brut: e.montant_brut, net_producteur: e.net_producteur, devise: e.currency } });
    } else {
      navigation.navigate(routes['detailscommande'], { item: e.lignes[0], group: e.lignes, id_transaction: e.transaction });
    }
  };

  // ----------------------------------------------------- En-tête
  const maxProduit = Math.max(...(synthese?.par_produit || synthese?.produits || []).map((p) => p.montant), 1);
  const produits = (modeMembre ? synthese?.par_produit : synthese?.produits) || [];

  const entete = (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
          <SafeIcon IconComponent={Ionicons} name={modeMembre ? 'person-outline' : 'business-outline'} size={18} color={UI.vert} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.b, fontSize: 16, color: UI.ink }} numberOfLines={1}>{modeMembre ? memberName || 'Ventes du membre' : 'Toute la coopérative'}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{modeMembre ? 'Ventes servies depuis ses livraisons' : 'Commandes livrées aux clients'}</Text>
        </View>
      </View>

      {modeMembre ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
          <Kpi icone="cash-outline" label="Chiffre d'affaires" valeur={montant(synthese?.chiffre_affaires)} detail={`${nombre(synthese?.nb_ventes)} vente${(synthese?.nb_ventes || 0) > 1 ? 's' : ''} réalisée${(synthese?.nb_ventes || 0) > 1 ? 's' : ''}`} />
          <Kpi icone="wallet-outline" label="Net producteur" valeur={netMembreConnu ? montant(synthese?.net_producteur) : '—'} detail={netMembreConnu ? `Après ${montant(synthese?.commissions)} de commissions` : 'Non calculé sur ces commandes'} />
          <Kpi icone="scale-outline" label="Quantité vendue" valeur={`${nombre(synthese?.qte_vendue, 2)}${unitesMembre.length === 1 ? ` ${unitesMembre[0]}` : ''}`} detail={`${produits.length} produit${produits.length > 1 ? 's' : ''}`} />
          <Kpi icone="people-outline" label="Commandes" valeur={nombre(synthese?.nb_transactions)} detail={(synthese?.nb_en_attente_paiement || synthese?.nb_annulees) ? `${synthese.nb_en_attente_paiement} non payée(s) · ${synthese.nb_annulees} annulée(s)` : 'Toutes payées'} />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
          <Kpi icone="cash-outline" label="Chiffre d'affaires" valeur={montant(synthese?.ca)} detail={`${nombre(synthese?.nb)} commande${(synthese?.nb || 0) > 1 ? 's' : ''} livrée${(synthese?.nb || 0) > 1 ? 's' : ''}`} />
          <Kpi icone="business-outline" label="Commission coopérative" valeur={synthese?.commissionConnue ? montant(synthese?.commission) : '—'} detail={!synthese?.commissionConnue ? 'Non enregistrée sur ces commandes' : synthese?.ca ? `${nombre((synthese.commission / synthese.ca) * 100, 1)} % du chiffre d'affaires` : '—'} />
          <Kpi icone="wallet-outline" label="Net producteurs" valeur={synthese?.netConnu ? montant(synthese?.net) : '—'} detail={synthese?.netConnu ? 'À reverser aux agriculteurs' : 'Non snapshoté sur ces commandes'} />
          <Kpi icone="people-outline" label="Clients" valeur={nombre(synthese?.clients)} detail={`Panier moyen ${montant(synthese?.nb ? synthese.ca / synthese.nb : 0)}`} />
        </View>
      )}

      {modeMembre ? (
        <View style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, backgroundColor: STATUT.info.bg, marginBottom: 16 }}>
          <SafeIcon IconComponent={Ionicons} name="git-network-outline" size={17} color={STATUT.info.fg} />
          <Text style={{ flex: 1, fontFamily: F.r, fontSize: 12.5, lineHeight: 18, color: UI.ink }}>
            {donnees.tracabilite_depuis
              ? `Chaque vente est rattachée aux lots livrés par ce membre (méthode FIFO/FEFO). Traçabilité active depuis le ${dateLongue(donnees.tracabilite_depuis)} : les ventes antérieures ne peuvent pas lui être attribuées.`
              : "Chaque vente sera rattachée aux lots livrés par ce membre (méthode FIFO/FEFO). Aucune vente n'a encore été tracée dans cette coopérative : les commandes antérieures ne peuvent pas être attribuées à un producteur."}
          </Text>
        </View>
      ) : null}

      {produits.length > 0 ? (
        <View style={{ backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, padding: 16, marginBottom: 16, ...ombre }}>
          <Text style={{ fontFamily: F.b, fontSize: 14.5, color: UI.ink, marginBottom: 6 }}>Ventes par produit</Text>
          {produits.slice(0, 6).map((p) => (
            <View key={p.produit} style={{ paddingVertical: 7 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 5 }}>
                <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: UI.ink }} numberOfLines={1}>{p.produit}</Text>
                <Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.ink }}>{montant(p.montant)}</Text>
              </View>
              <View style={{ height: 7, borderRadius: 4, backgroundColor: UI.piste, overflow: 'hidden' }}>
                <View style={{ width: `${(p.montant / maxProduit) * 100}%`, height: 7, borderRadius: 4, backgroundColor: UI.vert }} />
              </View>
            </View>
          ))}
        </View>
      ) : null}

      <View style={{ backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, padding: 12, marginBottom: 4, ...ombre }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingHorizontal: 12 }}>
          <SafeIcon IconComponent={Ionicons} name="search-outline" size={17} color={UI.muted} />
          <TextInput
            value={recherche}
            onChangeText={setRecherche}
            maxLength={60}
            placeholder="Référence, produit, client ou téléphone…"
            placeholderTextColor={UI.muted}
            style={{ flex: 1, minWidth: 0, paddingVertical: 11, fontFamily: F.r, fontSize: 13.5, color: UI.ink, outlineStyle: 'none' }}
          />
          {recherche ? (
            <Pressable onPress={() => setRecherche('')} hitSlop={8} accessibilityLabel="Effacer la recherche">
              <SafeIcon IconComponent={Ionicons} name="close-circle" size={17} color={UI.soft} />
            </Pressable>
          ) : null}
        </View>
        {filtres.length > 1 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 10 }}>
            {filtres.map((f) => {
              const actif = filtre === f.cle;
              return (
                <Pressable key={f.cle} onPress={() => setFiltre(f.cle)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, borderColor: actif ? UI.vert : UI.champ, backgroundColor: actif ? UI.vert : UI.blanc }}>
                  <Text style={{ fontFamily: F.m, fontSize: 12.5, color: actif ? '#FFFFFF' : UI.ink }}>{f.label}</Text>
                  <Text style={{ fontFamily: F.m, fontSize: 11, color: actif ? '#FFFFFF' : UI.muted }}>{f.n}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
      {elements.length > 0 && (recherche || filtre !== 'tout') ? (
        <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 6 }}>{nbAffiches} résultat{nbAffiches > 1 ? 's' : ''} sur {elements.length}</Text>
      ) : null}
    </View>
  );

  const vide = (
    <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 20 }}>
      <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
        <SafeIcon IconComponent={Ionicons} name={elements.length ? 'search-outline' : 'cart-outline'} size={26} color={UI.vert} />
      </View>
      <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink, marginTop: 12 }}>{elements.length ? 'Aucun résultat' : modeMembre ? 'Aucune vente attribuée' : 'Aucune commande livrée'}</Text>
      <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 4, textAlign: 'center', maxWidth: 420 }}>
        {elements.length ? 'Modifiez la recherche ou le filtre.' : modeMembre ? "Dès qu'une commande sera servie depuis les lots de ce membre, elle apparaîtra ici avec sa part exacte." : 'Les commandes livrées aux clients apparaîtront ici.'}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title={modeMembre ? 'Ventes du membre' : 'Commandes livrées'} subtitle={modeMembre ? memberName : 'Coopérative'} />
      {chargement ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={UI.vert} />
          <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted, marginTop: 10 }}>Chargement des ventes…</Text>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(rangee) => rangee.map((e) => (modeMembre ? e.id_commande : e.cle)).join('-')}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ padding: 16, paddingBottom: 60, width: '100%', maxWidth: 1180, alignSelf: 'center' }}
          refreshControl={<RefreshControl refreshing={rafraichir} onRefresh={() => { setRafraichir(true); charger(); }} colors={[UI.vert]} />}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <>
              {erreur ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: STATUT.critique.bg, marginBottom: 14 }}>
                  <SafeIcon IconComponent={Ionicons} name="cloud-offline-outline" size={17} color={STATUT.critique.fg} />
                  <Text style={{ flex: 1, fontFamily: F.r, fontSize: 12.5, color: UI.ink }}>{erreur}</Text>
                  <Pressable onPress={() => { setChargement(true); charger(); }} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, backgroundColor: UI.blanc }}>
                    <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink }}>Réessayer</Text>
                  </Pressable>
                </View>
              ) : null}
              {entete}
            </>
          }
          renderSectionHeader={({ section }) => (
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 18, marginBottom: 10 }}>
              <Text style={{ fontFamily: F.b, fontSize: 14.5, color: UI.ink }}>{section.titre}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{section.total} {modeMembre ? 'vente' : 'commande'}{section.total > 1 ? 's' : ''} · {montant(section.montant)}</Text>
            </View>
          )}
          renderItem={({ item: rangee }) => (
            <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
              {rangee.map((e) => (modeMembre
                ? <CarteVente key={e.id_commande} v={e} onPress={() => ouvrir(e)} />
                : <CarteCommande key={e.cle} c={e} onPress={() => ouvrir(e)} />))}
              {Array.from({ length: colonnes - rangee.length }).map((_, i) => <View key={`v${i}`} style={{ flex: 1 }} />)}
            </View>
          )}
          ListEmptyComponent={erreur ? null : vide}
        />
      )}
    </View>
  );
};
