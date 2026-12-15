import * as React from 'react';
import { View, Text, TextInput, Pressable, SectionList, ScrollView, Platform, Image, ActivityIndicator, RefreshControl, useWindowDimensions } from 'react-native';
import { Title } from '../../components/Title/Title';
import { routes } from '../../assets/helper/helper.routes';
import { endpoint } from '../../assets/configs/configs';
import { onRunExternalRQST } from '../../services/communications';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import { ETATS_COMMANDE } from './Commandebystate';
import { useIsFocused } from '@react-navigation/native';
import { useNouvellesCommandes, marquerCommandesVues, autoriserNotifications, etatAutorisationNotifications } from '../../services/nouvellesCommandes';

/**
 * Toutes les commandes de la coopérative (POS) : une carte par transaction,
 * synthèse (chiffre d'affaires livré, en cours, panier moyen), filtres par
 * état et période, recherche. Le total d'une ligne inclut les frais de
 * livraison : on affiche séparément produits (qte × prix unitaire) et frais.
 */

const UI = { bg: '#F3F6F4', vert: '#048343', vertPale: '#E9F6EF', ink: '#17251D', muted: '#5F6B66', soft: '#8A968F', line: '#E3EAE6', champ: '#D5DED9', blanc: '#FFFFFF', piste: '#EDF2EF' };
const F = { r: 'mons-a', m: 'mons-m', b: 'mons' };
const ombre = Platform.OS === 'web' ? { boxShadow: '0 1px 2px rgba(16,40,28,0.05), 0 4px 14px rgba(16,40,28,0.04)' } : { elevation: 1 };
const STATUT = {
  bon: { fg: '#067647', bg: '#E7F6EC' },
  attention: { fg: '#B54708', bg: '#FEF3E2' },
  critique: { fg: '#B42318', bg: '#FDECEA' },
  info: { fg: '#1D4E89', bg: '#E6F0FA' },
  neutre: { fg: '#5F6B66', bg: '#EEF2F0' },
};
const FILTRES = [
  { id: 'toutes', label: 'Toutes' },
  { id: 3, label: 'À livrer' },
  { id: 2, label: 'En livraison' },
  { id: 4, label: 'Livrées' },
  { id: 0, label: 'Non payées' },
  { id: 1, label: 'Annulées' },
];
const PERIODES = [
  { id: 'tout', label: 'Toute période', jours: null },
  { id: '7', label: '7 jours', jours: 7 },
  { id: '30', label: '30 jours', jours: 30 },
  { id: '90', label: '3 mois', jours: 90 },
];
const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

const nombre = (n, dec = 0) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: dec });
const montant = (n, devise = 'CDF') => `${nombre(n)} ${devise}`;
const dateHeure = (d) => { const x = new Date(d); return isNaN(x.getTime()) ? '—' : `${x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })} · ${x.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`; };
const nomClient = (u, tel) => [u?.nom, u?.postnom].filter(Boolean).join(' ') || (tel ? `Client ${tel}` : 'Client invité');
const normaliser = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const imageUrl = (c) => { if (!c) return null; const s = String(c).trim(); return /^https?:\/\//i.test(s) || s.startsWith('data:') ? s : `${endpoint}/${s}`; };

/** Une transaction = ses lignes + montants dérivés. */
const grouper = (rows) => {
  const parTx = new Map();
  rows.forEach((l) => {
    const k = l.transaction || `#${l.id}`;
    if (!parTx.has(k)) parTx.set(k, []);
    parTx.get(k).push(l);
  });
  return [...parTx.entries()].map(([transaction, lignes]) => {
    const actives = lignes.filter((l) => Number(l.state) !== 1);
    const base = actives.length ? actives : lignes;
    const etats = base.map((l) => Number(l.state));
    const etat = !actives.length ? 1 : etats.includes(3) ? 3 : etats.includes(2) ? 2 : etats.includes(0) ? 0 : 4;
    const total = base.reduce((s, l) => s + (Number(l.prix_total) || 0), 0);
    const produits = base.reduce((s, l) => s + ((Number(l.prix_unit) > 0 ? Number(l.qte) * Number(l.prix_unit) : Number(l.prix_total)) || 0), 0);
    const date = new Date(Math.min(...lignes.map((l) => new Date(l.createdAt).getTime()).filter((t) => !isNaN(t))));
    const p = lignes[0];
    return {
      transaction, lignes, etat, total, produits, frais: Math.max(0, total - produits), date,
      devise: p.currency || 'CDF', client: p.__tbl_ecom_user, telephone: p.__tbl_ecom_user?.phone || p.payament_phone, livraison: p.__tbl_ecom_typelivraison?.type,
    };
  }).sort((a, b) => b.date - a.date);
};

const Pastille = ({ label, ton = 'neutre', icone }) => {
  const c = STATUT[ton];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 9, borderRadius: 999, backgroundColor: c.bg, alignSelf: 'flex-start' }}>
      {icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={12} color={c.fg} /> : null}
      <Text style={{ fontFamily: F.m, fontSize: 11.5, color: c.fg }}>{label}</Text>
    </View>
  );
};

const Kpi = ({ icone, label, valeur, detail, ton }) => (
  <View style={{ flexGrow: 1, flexBasis: '45%', minWidth: 150, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, padding: 14, ...ombre }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: ton ? STATUT[ton].bg : UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
        <SafeIcon IconComponent={Ionicons} name={icone} size={16} color={ton ? STATUT[ton].fg : UI.vert} />
      </View>
      <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: UI.muted }} numberOfLines={1}>{label}</Text>
    </View>
    <Text style={{ fontFamily: F.b, fontSize: 19, color: UI.ink, marginTop: 10 }} numberOfLines={1}>{valeur}</Text>
    {detail ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 2 }} numberOfLines={2}>{detail}</Text> : null}
  </View>
);

const Puce = ({ actif, label, n, onPress }) => (
  <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: actif ? UI.vert : UI.champ, backgroundColor: actif ? UI.vert : UI.blanc }}>
    <Text style={{ fontFamily: F.m, fontSize: 12.5, color: actif ? UI.blanc : UI.ink }}>{label}</Text>
    {n != null ? (
      <View style={{ minWidth: 20, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, backgroundColor: actif ? 'rgba(255,255,255,0.22)' : UI.piste, alignItems: 'center' }}>
        <Text style={{ fontFamily: F.b, fontSize: 11, color: actif ? UI.blanc : UI.muted }}>{n}</Text>
      </View>
    ) : null}
  </Pressable>
);

const Vignette = ({ uri }) => {
  const [echec, setEchec] = React.useState(false);
  const boite = { width: 38, height: 38, borderRadius: 10, backgroundColor: UI.vertPale };
  if (!uri || echec) return <View style={[boite, { alignItems: 'center', justifyContent: 'center' }]}><SafeIcon IconComponent={Ionicons} name="leaf-outline" size={17} color={UI.vert} /></View>;
  return <Image source={{ uri }} onError={() => setEchec(true)} style={boite} />;
};

const Montant = ({ label, valeur, fort }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 }}>
    <Text style={{ fontFamily: fort ? F.m : F.r, fontSize: fort ? 13 : 12.5, color: fort ? UI.ink : UI.muted }}>{label}</Text>
    <Text style={{ fontFamily: fort ? F.b : F.m, fontSize: fort ? 15 : 12.5, color: UI.ink }}>{valeur}</Text>
  </View>
);

const ACTION = { 3: 'À remettre au livreur', 2: 'Livraison à confirmer par le livreur', 0: 'En attente du paiement du client' };

const CarteCommande = ({ c, onPress, nouvelle }) => {
  const etat = ETATS_COMMANDE[c.etat] || ETATS_COMMANDE[0];
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flex: 1, backgroundColor: nouvelle ? '#FBFEFC' : UI.blanc, borderRadius: 16, borderWidth: nouvelle ? 1.5 : 1, borderColor: nouvelle ? UI.vert : UI.line, padding: 16, opacity: pressed ? 0.92 : 1, ...ombre })}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.ink }} numberOfLines={1}>{c.transaction}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 2 }}>{dateHeure(c.date)}</Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          {nouvelle ? <Pastille label="Nouvelle" ton="bon" icone="sparkles-outline" /> : null}
          <Pastille label={etat.label} ton={etat.ton} icone={etat.icone} />
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4, marginTop: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' }}>
          <SafeIcon IconComponent={Ionicons} name="person-outline" size={13} color={UI.muted} />
          <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.ink }} numberOfLines={1}>{nomClient(c.client, c.telephone)}{c.telephone && c.client ? ` · ${c.telephone}` : ''}</Text>
        </View>
        {c.livraison ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <SafeIcon IconComponent={Ionicons} name="navigate-outline" size={13} color={UI.muted} />
            <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>{c.livraison}</Text>
          </View>
        ) : null}
      </View>

      <View style={{ marginTop: 12, gap: 10 }}>
        {c.lignes.slice(0, 3).map((l) => (
          <View key={l.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, opacity: Number(l.state) === 1 ? 0.5 : 1 }}>
            <Vignette uri={imageUrl(l.__tbl_ecom_produit?.image)} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink }} numberOfLines={1}>{l.__tbl_ecom_produit?.produit || `Produit #${l.id_produit}`}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>
                {nombre(l.qte, 2)} {l.__tbl_ecom_unitesmesure?.unity || ''}{Number(l.prix_unit) > 0 ? ` × ${montant(l.prix_unit, l.currency || c.devise)}` : ''}
              </Text>
            </View>
            <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink }}>
              {montant(Number(l.prix_unit) > 0 ? Number(l.qte) * Number(l.prix_unit) : l.prix_total, l.currency || c.devise)}
            </Text>
          </View>
        ))}
        {c.lignes.length > 3 ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>+ {c.lignes.length - 3} autres produits</Text> : null}
      </View>

      <View style={{ borderTopWidth: 1, borderTopColor: UI.line, marginTop: 12, paddingTop: 8 }}>
        {c.frais > 0.5 ? (
          <>
            <Montant label="Produits" valeur={montant(c.produits, c.devise)} />
            <Montant label="Livraison et frais" valeur={montant(c.frais, c.devise)} />
          </>
        ) : null}
        <Montant label="Total payé par le client" valeur={montant(c.total, c.devise)} fort />
      </View>

      {ACTION[c.etat] ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, backgroundColor: STATUT[etat.ton].bg }}>
          <SafeIcon IconComponent={Ionicons} name="arrow-forward-circle-outline" size={16} color={STATUT[etat.ton].fg} />
          <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12, color: STATUT[etat.ton].fg }}>{ACTION[c.etat]}</Text>
        </View>
      ) : null}
    </Pressable>
  );
};

export const CommandeslisteScreen = ({ route, navigation }) => {
  const { width } = useWindowDimensions();
  const colonnes = width >= 1100 ? 3 : width >= 720 ? 2 : 1;
  const { id: idcooperative } = global.coopec || {};
  const [rows, setRows] = React.useState([]);
  const [chargement, setChargement] = React.useState(true);
  const [erreur, setErreur] = React.useState(null);
  const [filtre, setFiltre] = React.useState(route?.params?.etat ?? 'toutes');
  const [periode, setPeriode] = React.useState('tout');
  const [recherche, setRecherche] = React.useState('');

  const charger = React.useCallback(() => {
    if (!idcooperative) { setChargement(false); setErreur('Aucune coopérative active.'); return; }
    setChargement(true);
    onRunExternalRQST({ method: 'GET', url: `/commandes/list/bycooperative/${idcooperative}` }, (err, done) => {
      setChargement(false);
      if (done && done.status === 200) { setRows(done.data?.rows || []); setErreur(null); }
      else setErreur(done?.data?.message || 'Impossible de charger les commandes. Vérifiez la connexion.');
    });
  }, [idcooperative]);

  React.useEffect(() => {
    charger();
    return navigation.addListener?.('focus', charger);
  }, [charger, navigation]);

  const commandes = React.useMemo(() => grouper(rows), [rows]);

  // Nouvelles commandes (services/nouvellesCommandes.js) : mises en évidence
  // tant que l'écran reste ouvert, marquées vues dès qu'il est affiché.
  const focus = useIsFocused();
  const { nouvelles } = useNouvellesCommandes();
  const [mises, setMises] = React.useState(() => new Set());
  const [permission, setPermission] = React.useState(etatAutorisationNotifications());
  React.useEffect(() => {
    if (!focus || !nouvelles.length) return;
    setMises((prev) => new Set([...prev, ...nouvelles.map((t) => t.transaction)]));
    charger();
    marquerCommandesVues();
  }, [focus, nouvelles, charger]);
  const nbMises = commandes.filter((c) => mises.has(c.transaction)).length;

  // Période + recherche d'abord, puis comptage par état.
  const base = React.useMemo(() => {
    const jours = PERIODES.find((p) => p.id === periode)?.jours;
    const depuis = jours ? Date.now() - jours * 86400000 : null;
    const q = normaliser(recherche);
    return commandes.filter((c) => {
      if (depuis && c.date.getTime() < depuis) return false;
      if (!q) return true;
      const t = [c.transaction, nomClient(c.client), c.telephone, c.livraison, ...c.lignes.map((l) => l.__tbl_ecom_produit?.produit)].join(' ');
      return normaliser(t).includes(q);
    });
  }, [commandes, periode, recherche]);

  const compte = React.useMemo(() => {
    const n = { toutes: base.length };
    base.forEach((c) => { n[c.etat] = (n[c.etat] || 0) + 1; });
    return n;
  }, [base]);

  const devise = commandes[0]?.devise || 'CDF';
  const livrees = base.filter((c) => c.etat === 4);
  const enCours = base.filter((c) => c.etat === 2 || c.etat === 3);
  const payees = base.filter((c) => [2, 3, 4].includes(c.etat));
  const ca = livrees.reduce((s, c) => s + c.total, 0);
  const caEnCours = enCours.reduce((s, c) => s + c.total, 0);
  const panier = payees.length ? payees.reduce((s, c) => s + c.total, 0) / payees.length : 0;
  const clients = new Set(payees.map((c) => c.client?.phone || c.telephone || c.transaction)).size;
  const frais = payees.reduce((s, c) => s + c.frais, 0);

  const sections = React.useMemo(() => {
    const visibles = filtre === 'toutes' ? base : base.filter((c) => c.etat === filtre);
    const groupes = new Map();
    visibles.forEach((c) => {
      const cle = isNaN(c.date.getTime()) ? 'Sans date' : `${MOIS[c.date.getMonth()]} ${c.date.getFullYear()}`;
      if (!groupes.has(cle)) groupes.set(cle, []);
      groupes.get(cle).push(c);
    });
    return [...groupes.entries()].map(([titre, items]) => {
      const lignes = [];
      for (let i = 0; i < items.length; i += colonnes) lignes.push(items.slice(i, i + colonnes));
      return { titre, items, data: lignes };
    });
  }, [base, filtre, colonnes]);

  const ouvrir = (c) => navigation.navigate(routes['detailscommande'], { item: c.lignes[0], group: c.lignes, id_transaction: c.transaction });

  const entete = (
    <View style={{ gap: 14, paddingBottom: 4 }}>
      <View>
        <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink }}>Toutes les commandes</Text>
        <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 3 }}>Ventes de la coopérative, du paiement à la livraison.</Text>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Kpi icone="cash-outline" label="Chiffre d’affaires livré" valeur={montant(ca, devise)} detail={`${livrees.length} commande${livrees.length > 1 ? 's' : ''} livrée${livrees.length > 1 ? 's' : ''}`} />
        <Kpi icone="time-outline" label="En cours" valeur={montant(caEnCours, devise)} detail={enCours.length ? `${enCours.length} à livrer ou en livraison` : 'Rien en attente de livraison'} ton={enCours.length ? 'attention' : undefined} />
        <Kpi icone="basket-outline" label="Panier moyen" valeur={montant(panier, devise)} detail={`${clients} client${clients > 1 ? 's' : ''} · ${payees.length} commande${payees.length > 1 ? 's' : ''} payée${payees.length > 1 ? 's' : ''}`} />
        <Kpi icone="car-outline" label="Livraison et frais" valeur={montant(frais, devise)} detail="Inclus dans les totaux payés" />
      </View>

      <View style={{ backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, padding: 12, gap: 12, ...ombre }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingHorizontal: 12 }}>
          <SafeIcon IconComponent={Ionicons} name="search-outline" size={16} color={UI.muted} />
          <TextInput value={recherche} onChangeText={setRecherche} placeholder="Référence, client, téléphone ou produit…" placeholderTextColor={UI.soft}
            style={{ flex: 1, paddingVertical: 10, fontFamily: F.r, fontSize: 13, color: UI.ink, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) }} />
          {recherche ? <Pressable onPress={() => setRecherche('')}><SafeIcon IconComponent={Ionicons} name="close-circle" size={16} color={UI.soft} /></Pressable> : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTRES.filter((f) => f.id === 'toutes' || compte[f.id]).map((f) => <Puce key={String(f.id)} actif={filtre === f.id} label={f.label} n={compte[f.id] || 0} onPress={() => setFiltre(f.id)} />)}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {PERIODES.map((p) => <Puce key={p.id} actif={periode === p.id} label={p.label} onPress={() => setPeriode(p.id)} />)}
        </ScrollView>
      </View>

      {nbMises ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: STATUT.bon.bg }}>
          <SafeIcon IconComponent={Ionicons} name="notifications-outline" size={17} color={STATUT.bon.fg} />
          <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: STATUT.bon.fg }}>
            {nbMises} nouvelle{nbMises > 1 ? 's' : ''} commande{nbMises > 1 ? 's' : ''} payée{nbMises > 1 ? 's' : ''} depuis votre dernière visite, signalée{nbMises > 1 ? 's' : ''} par le badge « Nouvelle ».
          </Text>
          <Pressable onPress={() => setMises(new Set())}><Text style={{ fontFamily: F.b, fontSize: 12.5, color: STATUT.bon.fg }}>Masquer</Text></Pressable>
        </View>
      ) : null}
      {permission === 'default' ? (
        <Pressable onPress={async () => setPermission(await autoriserNotifications())} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: STATUT.info.bg }}>
          <SafeIcon IconComponent={Ionicons} name="notifications-circle-outline" size={18} color={STATUT.info.fg} />
          <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: STATUT.info.fg }}>Recevoir une notification du navigateur à chaque nouvelle commande, même quand l’onglet est en arrière-plan.</Text>
          <Text style={{ fontFamily: F.b, fontSize: 12.5, color: STATUT.info.fg }}>Activer</Text>
        </Pressable>
      ) : null}
      {erreur ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, backgroundColor: STATUT.critique.bg }}>
          <SafeIcon IconComponent={Ionicons} name="cloud-offline-outline" size={16} color={STATUT.critique.fg} />
          <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: STATUT.critique.fg }}>{erreur}</Text>
          <Pressable onPress={charger}><Text style={{ fontFamily: F.b, fontSize: 12.5, color: STATUT.critique.fg }}>Réessayer</Text></Pressable>
        </View>
      ) : null}
    </View>
  );

  const vide = chargement ? (
    <View style={{ paddingVertical: 50, alignItems: 'center' }}><ActivityIndicator color={UI.vert} /></View>
  ) : (
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 24, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, marginTop: 14 }}>
      <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
        <SafeIcon IconComponent={Ionicons} name={recherche ? 'search-outline' : 'cart-outline'} size={24} color={UI.vert} />
      </View>
      <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink, marginTop: 12 }}>{recherche ? 'Aucun résultat' : 'Aucune commande'}</Text>
      <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 4, textAlign: 'center' }}>
        {recherche ? 'Essayez une autre référence, un autre client ou produit.' : 'Aucune commande ne correspond à ces filtres.'}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Commandes" />
      <SectionList
        sections={sections}
        keyExtractor={(ligne) => ligne.map((c) => c.transaction).join('|')}
        contentContainerStyle={{ padding: 16, paddingBottom: 110, width: '100%', maxWidth: 1200, alignSelf: 'center' }}
        ListHeaderComponent={entete}
        ListEmptyComponent={vide}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={chargement && rows.length > 0} onRefresh={charger} colors={[UI.vert]} />}
        renderSectionHeader={({ section }) => (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 16, marginBottom: 10 }}>
            <Text style={{ fontFamily: F.b, fontSize: 14.5, color: UI.ink }}>{section.titre}</Text>
            <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>
              {section.items.length} commande{section.items.length > 1 ? 's' : ''} · {montant(section.items.filter((c) => c.etat !== 1).reduce((s, c) => s + c.total, 0), devise)}
            </Text>
          </View>
        )}
        renderItem={({ item: ligne }) => (
          <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
            {ligne.map((c) => <CarteCommande key={c.transaction} c={c} nouvelle={mises.has(c.transaction)} onPress={() => ouvrir(c)} />)}
            {Array.from({ length: colonnes - ligne.length }).map((_, i) => <View key={`v${i}`} style={{ flex: 1 }} />)}
          </View>
        )}
      />
    </View>
  );
};
