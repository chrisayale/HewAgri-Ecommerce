import * as React from 'react';
import { View, Text, TextInput, Pressable, SectionList, ScrollView, Platform, ActivityIndicator, RefreshControl, useWindowDimensions } from 'react-native';
import { Title } from '../../components/Title/Title';
import { routes } from '../../assets/helper/helper.routes';
import { onRunExternalRQST } from '../../services/communications';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';

/**
 * Commandes à traiter par la coopérative : une carte par transaction, bâtie
 * sur les vraies lignes de commande (backend : helper.commandesatraiter.ts),
 * que l'expédition vers KivuGreen existe ou non. Même source que le compteur
 * « Commandes à préparer ou livrer » de l'accueil.
 */

export const UI = { bg: '#F3F6F4', vert: '#048343', vertPale: '#E9F6EF', ink: '#17251D', muted: '#5F6B66', soft: '#8A968F', line: '#E3EAE6', champ: '#D5DED9', blanc: '#FFFFFF', piste: '#EDF2EF' };
export const F = { r: 'mons-a', m: 'mons-m', b: 'mons' };
export const ombre = Platform.OS === 'web' ? { boxShadow: '0 1px 2px rgba(16,40,28,0.05), 0 4px 14px rgba(16,40,28,0.04)' } : { elevation: 1 };
export const STATUT = {
  bon: { fg: '#067647', bg: '#E7F6EC' },
  attention: { fg: '#B54708', bg: '#FEF3E2' },
  critique: { fg: '#B42318', bg: '#FDECEA' },
  info: { fg: '#1D4E89', bg: '#E6F0FA' },
  neutre: { fg: '#5F6B66', bg: '#EEF2F0' },
};

export const PHASES = {
  nouvelle: { label: 'Nouvelle', court: 'Nouvelles', ton: 'attention', icone: 'notifications-outline' },
  preparation: { label: 'En préparation', court: 'En préparation', ton: 'info', icone: 'construct-outline' },
  transfert: { label: 'Transfert KivuGreen', court: 'Transfert', ton: 'info', icone: 'swap-horizontal-outline' },
  a_livrer: { label: 'Payée · à remettre', court: 'À remettre', ton: 'attention', icone: 'cube-outline' },
  livraison: { label: 'En livraison', court: 'En livraison', ton: 'info', icone: 'bicycle-outline' },
  livree: { label: 'Livrée', court: 'Livrées', ton: 'bon', icone: 'checkmark-circle-outline' },
  non_payee: { label: 'Non payée', court: 'Non payées', ton: 'neutre', icone: 'hourglass-outline' },
  refusee: { label: 'Refusée', court: 'Refusées', ton: 'critique', icone: 'ban-outline' },
  annulee: { label: 'Annulée', court: 'Annulées', ton: 'neutre', icone: 'close-circle-outline' },
};
const FILTRES = ['a_traiter', 'nouvelle', 'preparation', 'transfert', 'a_livrer', 'livraison', 'terminees'];
const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

export const nombre = (n, dec = 0) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: dec });
export const montant = (n, devise = 'CDF') => `${nombre(n)} ${devise}`;
export const dateHeure = (d) => {
  const x = new Date(d);
  return isNaN(x.getTime()) ? '—' : `${x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })} · ${x.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
};
export const nomClient = (u) => [u?.nom, u?.postnom].filter(Boolean).join(' ') || 'Client';
const normaliser = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Ce que la coopérative doit faire maintenant pour cette commande. */
export const prochaineAction = (r) => {
  switch (r?.phase) {
    case 'nouvelle': return 'Accepter ou refuser la commande';
    case 'preparation':
      if (r.statut_validation_preparation === 'en_attente') return 'Créneau proposé, en attente de KivuGreen';
      if (r.statut_validation_preparation === 'validee') return 'Confirmer que tout est prêt';
      return 'Proposer un créneau de préparation';
    case 'transfert':
      if (r.etape === 'prete_transfert') return 'Saisir le chauffeur et le véhicule';
      if (r.etape === 'transfert_prepare') return 'Enregistrer le départ';
      return 'Marchandise en route vers KivuGreen';
    case 'a_livrer': return 'Remettre au livreur (QR de transfert)';
    case 'livraison': return 'Le livreur doit confirmer la livraison';
    case 'non_payee': return 'En attente du paiement du client';
    default: return null;
  }
};

export const Pastille = ({ label, ton = 'neutre', icone }) => {
  const c = STATUT[ton];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 9, borderRadius: 999, backgroundColor: c.bg, alignSelf: 'flex-start' }}>
      {icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={12} color={c.fg} /> : null}
      <Text style={{ fontFamily: F.m, fontSize: 11.5, color: c.fg }}>{label}</Text>
    </View>
  );
};

const Kpi = ({ icone, label, valeur, detail, ton }) => (
  <View style={{ flexGrow: 1, flexBasis: '45%', minWidth: 140, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, padding: 14, ...ombre }}>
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
  <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: actif ? UI.vert : UI.champ, backgroundColor: actif ? UI.vert : UI.blanc }}>
    <Text style={{ fontFamily: F.m, fontSize: 12.5, color: actif ? UI.blanc : UI.ink }}>{label}</Text>
    <View style={{ minWidth: 20, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, backgroundColor: actif ? 'rgba(255,255,255,0.22)' : UI.piste, alignItems: 'center' }}>
      <Text style={{ fontFamily: F.b, fontSize: 11, color: actif ? UI.blanc : UI.muted }}>{n}</Text>
    </View>
  </Pressable>
);

const CarteCommande = ({ r, onPress }) => {
  const ph = PHASES[r.phase] || PHASES.a_livrer;
  const lignes = (r.lignes || []).filter((l) => Number(l.state) !== 1);
  const action = prochaineAction(r);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flex: 1, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: r.risque_penalite ? '#F4C7C3' : UI.line, padding: 16, opacity: pressed ? 0.92 : 1, ...ombre })}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: STATUT[ph.ton].bg, alignItems: 'center', justifyContent: 'center' }}>
          <SafeIcon IconComponent={Ionicons} name={ph.icone} size={19} color={STATUT[ph.ton].fg} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.ink }} numberOfLines={1}>{r.transaction}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 2 }}>{dateHeure(r.date_commande)}</Text>
        </View>
        <SafeIcon IconComponent={Ionicons} name="chevron-forward" size={18} color={UI.soft} />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
        <Pastille label={ph.label} ton={ph.ton} icone={ph.icone} />
        {r.type_livraison?.type ? <Pastille label={r.type_livraison.type} icone="navigate-outline" /> : null}
        {r.risque_penalite ? <Pastille label="Créneau dépassé" ton="critique" icone="alert-circle-outline" /> : null}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }}>
        <SafeIcon IconComponent={Ionicons} name="person-outline" size={14} color={UI.muted} />
        <Text style={{ flex: 1, fontFamily: F.r, fontSize: 12.5, color: UI.ink }} numberOfLines={1}>
          {nomClient(r.client)}{r.client?.phone ? ` · ${r.client.phone}` : ''}
        </Text>
      </View>

      <View style={{ marginTop: 10, gap: 6 }}>
        {lignes.slice(0, 3).map((l) => (
          <View key={l.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: UI.vert }} />
            <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: UI.ink }} numberOfLines={1}>{l.__tbl_ecom_produit?.produit || `Produit #${l.id_produit}`}</Text>
            <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{nombre(l.qte, 2)} {l.__tbl_ecom_unitesmesure?.unity || ''}</Text>
          </View>
        ))}
        {lignes.length > 3 ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>+ {lignes.length - 3} autre{lignes.length - 3 > 1 ? 's' : ''} produit{lignes.length - 3 > 1 ? 's' : ''}</Text> : null}
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: UI.line, marginTop: 12, paddingTop: 10 }}>
        <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>Total · {r.nb_produits} produit{r.nb_produits > 1 ? 's' : ''}</Text>
        <Text style={{ fontFamily: F.b, fontSize: 14.5, color: UI.ink }}>{montant(r.montant_total, r.currency)}</Text>
      </View>

      {action ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, backgroundColor: r.a_traiter ? UI.vertPale : UI.piste }}>
          <SafeIcon IconComponent={Ionicons} name="arrow-forward-circle-outline" size={16} color={r.a_traiter ? UI.vert : UI.muted} />
          <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12, color: r.a_traiter ? '#03622F' : UI.muted }} numberOfLines={2}>{action}</Text>
        </View>
      ) : null}
    </Pressable>
  );
};

export const PreparationsCommandeScreen = ({ navigation }) => {
  const { width } = useWindowDimensions();
  const colonnes = width >= 1100 ? 3 : width >= 720 ? 2 : 1;
  const [rows, setRows] = React.useState([]);
  const [chargement, setChargement] = React.useState(true);
  const [erreur, setErreur] = React.useState(null);
  const [filtre, setFiltre] = React.useState('a_traiter');
  const [recherche, setRecherche] = React.useState('');

  const charger = React.useCallback(() => {
    setChargement(true);
    onRunExternalRQST({ method: 'GET', url: `/preparationscommande/list` }, (err, done) => {
      setChargement(false);
      if (done && done.status === 200) { setRows(done.data?.rows || []); setErreur(null); }
      else setErreur(done?.data?.message || "Impossible de charger les commandes. Vérifiez la connexion.");
    });
  }, []);

  React.useEffect(() => {
    charger();
    // Rappels « quasi quotidiens » : au plus une fois par 24 h côté backend.
    onRunExternalRQST({ method: 'GET', url: `/preparationscommande/rappels` }, () => { });
    const off = navigation.addListener?.('focus', charger);
    return off;
  }, [charger, navigation]);

  const compte = React.useMemo(() => {
    const c = { a_traiter: 0, terminees: 0 };
    rows.forEach((r) => {
      c[r.phase] = (c[r.phase] || 0) + 1;
      if (r.a_traiter) c.a_traiter += 1; else c.terminees += 1;
    });
    return c;
  }, [rows]);

  const aTraiter = rows.filter((r) => r.a_traiter);
  const montantATraiter = aTraiter.reduce((s, r) => s + (Number(r.montant_total) || 0), 0);
  const devise = rows[0]?.currency || 'CDF';
  const enRetard = rows.filter((r) => r.risque_penalite).length;

  const sections = React.useMemo(() => {
    const q = normaliser(recherche);
    const visibles = rows.filter((r) => {
      if (filtre === 'a_traiter' && !r.a_traiter) return false;
      if (filtre === 'terminees' && r.a_traiter) return false;
      if (!['a_traiter', 'terminees'].includes(filtre) && r.phase !== filtre) return false;
      if (!q) return true;
      const texte = [r.transaction, nomClient(r.client), r.client?.phone, ...(r.lignes || []).map((l) => l.__tbl_ecom_produit?.produit)].join(' ');
      return normaliser(texte).includes(q);
    });
    const groupes = new Map();
    visibles.forEach((r) => {
      const d = new Date(r.date_commande);
      const cle = isNaN(d.getTime()) ? 'Sans date' : `${MOIS[d.getMonth()]} ${d.getFullYear()}`;
      if (!groupes.has(cle)) groupes.set(cle, []);
      groupes.get(cle).push(r);
    });
    return [...groupes.entries()].map(([titre, items]) => {
      const lignes = [];
      for (let i = 0; i < items.length; i += colonnes) lignes.push(items.slice(i, i + colonnes));
      return { titre, items, data: lignes };
    });
  }, [rows, filtre, recherche, colonnes]);

  const ouvrir = (r) => navigation.navigate(routes['detailspreparationcommande'], { preparation: r });
  const libelleFiltre = (f) => (f === 'a_traiter' ? 'À traiter' : f === 'terminees' ? 'Terminées' : PHASES[f].court);

  const entete = (
    <View style={{ gap: 14, paddingBottom: 6 }}>
      <View>
        <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink }}>Commandes à préparer ou livrer</Text>
        <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 3 }}>
          Acceptation, préparation, transfert vers KivuGreen et remise au livreur.
        </Text>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Kpi icone="list-outline" label="À traiter" valeur={nombre(compte.a_traiter)} detail={`${nombre(compte.terminees)} terminée${compte.terminees > 1 ? 's' : ''}`} />
        <Kpi icone="cash-outline" label="Montant en cours" valeur={montant(montantATraiter, devise)} detail="Commandes non livrées" />
        <Kpi icone="notifications-outline" label="Nouvelles" valeur={nombre(compte.nouvelle || 0)} detail="À accepter ou refuser" ton={compte.nouvelle ? 'attention' : undefined} />
        <Kpi icone="alert-circle-outline" label="En retard" valeur={nombre(enRetard)} detail={enRetard ? "Créneau dépassé · pénalité" : "Aucun créneau dépassé"} ton={enRetard ? 'critique' : undefined} />
      </View>

      <View style={{ backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, padding: 12, gap: 12, ...ombre }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingHorizontal: 12 }}>
          <SafeIcon IconComponent={Ionicons} name="search-outline" size={16} color={UI.muted} />
          <TextInput value={recherche} onChangeText={setRecherche} placeholder="Référence, client, téléphone ou produit…" placeholderTextColor={UI.soft}
            style={{ flex: 1, paddingVertical: 10, fontFamily: F.r, fontSize: 13, color: UI.ink, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) }} />
          {recherche ? <Pressable onPress={() => setRecherche('')}><SafeIcon IconComponent={Ionicons} name="close-circle" size={16} color={UI.soft} /></Pressable> : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTRES.filter((f) => ['a_traiter', 'terminees'].includes(f) || compte[f]).map((f) => (
            <Puce key={f} actif={filtre === f} label={libelleFiltre(f)} n={compte[f] || 0} onPress={() => setFiltre(f)} />
          ))}
        </ScrollView>
      </View>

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
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 24, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, marginTop: 6 }}>
      <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
        <SafeIcon IconComponent={Ionicons} name={filtre === 'a_traiter' && !recherche ? 'checkmark-done-outline' : 'search-outline'} size={24} color={UI.vert} />
      </View>
      <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink, marginTop: 12 }}>
        {recherche ? 'Aucun résultat' : filtre === 'a_traiter' ? 'Tout est à jour' : 'Aucune commande ici'}
      </Text>
      <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 4, textAlign: 'center' }}>
        {recherche ? 'Essayez une autre référence, un autre client ou produit.' : filtre === 'a_traiter' ? 'Aucune commande payée en attente de préparation ou de livraison.' : 'Aucune commande dans cette étape.'}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Commandes à traiter" />
      <SectionList
        sections={sections}
        keyExtractor={(ligne) => ligne.map((r) => r.transaction).join('|')}
        contentContainerStyle={{ padding: 16, paddingBottom: 40, width: '100%', maxWidth: 1200, alignSelf: 'center' }}
        ListHeaderComponent={entete}
        ListEmptyComponent={vide}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={chargement && rows.length > 0} onRefresh={charger} colors={[UI.vert]} />}
        renderSectionHeader={({ section }) => (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 14, marginBottom: 10 }}>
            <Text style={{ fontFamily: F.b, fontSize: 14.5, color: UI.ink }}>{section.titre}</Text>
            <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>
              {section.items.length} commande{section.items.length > 1 ? 's' : ''} · {montant(section.items.reduce((s, r) => s + (Number(r.montant_total) || 0), 0), devise)}
            </Text>
          </View>
        )}
        renderItem={({ item: ligne }) => (
          <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
            {ligne.map((r) => <CarteCommande key={r.transaction} r={r} onPress={() => ouvrir(r)} />)}
            {Array.from({ length: colonnes - ligne.length }).map((_, i) => <View key={`v${i}`} style={{ flex: 1 }} />)}
          </View>
        )}
      />
    </View>
  );
};
