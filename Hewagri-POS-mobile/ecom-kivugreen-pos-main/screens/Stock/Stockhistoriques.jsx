import * as React from 'react';
import { View, Text, TextInput, Pressable, SectionList, ScrollView, Platform, ActivityIndicator, RefreshControl, useWindowDimensions } from 'react-native';
import { Title } from '../../components/Title/Title';
import { routes } from '../../assets/helper/helper.routes';
import { onRunExternalRQST } from '../../services/communications';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import { texteOrigine } from '../Approvisionnement/ParcellesOrigine';

// ---------------------------------------------------------------------------
// Historique des livraisons (approvisionnements).
//   un membre          GET /stocks/byuser/historiques/:id   (route.params.memberId)
//   toute la coopérative GET /stocks/historiques/:idcooperative
// Chaque ligne = une livraison (Historiquesmembersstocks) : quantité, lot,
// statut qualité/paiement et, une fois valorisée, prix, commissions et net
// producteur. Une valeur inconnue est affichée comme telle, jamais estimée.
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
const ETATS = {
  en_attente: { label: 'En contrôle qualité', court: 'En contrôle', ton: 'attention', icone: 'time-outline' },
  validee: { label: 'Validée · paiement en attente', court: 'Validées', ton: 'info', icone: 'checkmark-circle-outline' },
  payee: { label: 'Payée', court: 'Payées', ton: 'bon', icone: 'cash-outline' },
};
const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

const nombre = (n, dec = 0) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: dec });
const montant = (n, devise = 'CDF') => `${nombre(n)} ${devise}`;
const poids = (kg) => (Math.abs(kg) >= 1000 ? `${nombre(kg / 1000, 1)} t` : `${nombre(kg)} kg`);
const dateLongue = (d) => (d && !isNaN(d.getTime()) ? d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
// date_production : 'JJ-MM-AAAA' (repli : createdAt)
const dateLivraison = (r) => {
  const m = String(r?.date_production || '').match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  return m ? new Date(+m[3], +m[2] - 1, +m[1]) : new Date(r?.createdAt);
};
const nomMembre = (u) => [u?.nom, u?.postnom, u?.prenom].filter(Boolean).join(' ');
const normaliser = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// ---------------------------------------------------------------------------
// Briques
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

const Valeur = ({ label, valeur, fort }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingVertical: 3 }}>
    <Text style={{ fontFamily: fort ? F.m : F.r, fontSize: 12, color: fort ? UI.ink : UI.muted }}>{label}</Text>
    <Text style={{ fontFamily: fort ? F.b : F.m, fontSize: 12.5, color: UI.ink }}>{valeur}</Text>
  </View>
);

// Carte d'une livraison.
const CarteLivraison = ({ r, modeCooperative, onPress }) => {
  const etat = ETATS[r.statut_validation_kivugreen] || ETATS.en_attente;
  const unite = r.__tbl_ecom_unitesmesure?.unity || '';
  const equiv = Number(r.__tbl_ecom_unitesmesure?.equival_kgs) || 1;
  const qte = Number(r.qte) || 0;
  const reste = r.qte_restante === null || r.qte_restante === undefined ? null : Number(r.qte_restante);
  const devise = r.currency || 'CDF';
  const valorisee = Number(r.montant_cdf) > 0;
  const commissions = (Number(r.montant_commission_kivugreen) || 0) + (Number(r.montant_commission_cooperative) || 0);
  const net = r.montant_net_producteur !== null && r.montant_net_producteur !== undefined ? Number(r.montant_net_producteur) : (Number(r.montant_cdf) || 0) - commissions;
  const partEcoulee = reste !== null && qte > 0 ? Math.max(0, Math.min(100, ((qte - reste) / qte) * 100)) : null;

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Livraison ${r.__tbl_ecom_produit?.produit || ''}`}
      style={({ hovered, pressed }) => ({ flex: 1, minWidth: 0, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: hovered ? UI.champ : UI.line, padding: 16, opacity: pressed ? 0.85 : 1, ...ombre })}>
      {/* En-tête : produit, catégorie, statut */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
          <SafeIcon IconComponent={Ionicons} name="leaf-outline" size={20} color={UI.vert} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink }} numberOfLines={1}>{r.__tbl_ecom_produit?.produit || 'Produit'}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 1 }} numberOfLines={2}>
            {[r.__tbl_ecom_category?.category, `Réf.\u00A0LIV\u2011${String(r.id).padStart(5, '0')}`].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <SafeIcon IconComponent={Ionicons} name="chevron-forward" size={18} color={UI.soft} />
      </View>

      {modeCooperative ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }}>
          <SafeIcon IconComponent={Ionicons} name="person-outline" size={14} color={UI.muted} />
          <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: UI.ink }} numberOfLines={1}>{nomMembre(r.__tbl_ecom_user) || 'Membre'}</Text>
        </View>
      ) : null}

      {/* Origine : null = lecture impossible, liste vide = livraison sans parcelle */}
      {Array.isArray(r.parcelles) ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 10 }}>
          <SafeIcon IconComponent={Ionicons} name="map-outline" size={14} color={UI.muted} />
          <Text style={{ flex: 1, fontFamily: r.parcelles.length ? F.m : F.r, fontSize: 12.5, color: r.parcelles.length ? UI.ink : UI.muted }}>
            {r.parcelles.length ? `Parcelle${r.parcelles.length > 1 ? 's' : ''} ${texteOrigine(r.parcelles, unite)}` : 'Parcelle non renseignée'}
          </Text>
        </View>
      ) : null}

      {/* Quantité + date */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10, marginTop: 12 }}>
        <View>
          <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>Quantité livrée</Text>
          <Text style={{ fontFamily: F.b, fontSize: 20, color: UI.ink, marginTop: 1 }}>{nombre(qte, 2)} <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.muted }}>{unite}</Text></Text>
          {equiv !== 1 ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>≈ {poids(qte * equiv)}</Text> : null}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>Livrée le</Text>
          <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink, marginTop: 1 }}>{dateLongue(dateLivraison(r))}</Text>
        </View>
      </View>

      {/* Écoulement du lot */}
      {partEcoulee !== null ? (
        <View style={{ marginTop: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
            <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>Écoulé : {nombre(partEcoulee)} %</Text>
            <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>Reste en stock : {nombre(reste, 2)} {unite}</Text>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: UI.piste, overflow: 'hidden' }}>
            <View style={{ width: `${partEcoulee}%`, height: 6, borderRadius: 3, backgroundColor: UI.vert }} />
          </View>
        </View>
      ) : null}

      {/* Statut + valeur */}
      <View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: UI.line }}>
        <Pastille label={etat.label} ton={etat.ton} icone={etat.icone} />
        {valorisee ? (
          <View style={{ marginTop: 8 }}>
            <Valeur label={`Prix : ${nombre(r.prix_unitaire, 2)} ${devise} / ${unite || 'unité'}`} valeur={montant(r.montant_cdf)} />
            {commissions > 0 ? <Valeur label="Commissions (KivuGreen + coopérative)" valeur={`−${montant(commissions)}`} /> : null}
            <Valeur label="Net producteur" valeur={montant(net)} fort />
            {r.date_paiement_kivugreen ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 2 }}>Payée le {dateLongue(new Date(r.date_paiement_kivugreen))}</Text> : null}
          </View>
        ) : (
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 8 }}>
            {r.statut_validation_kivugreen === 'en_attente' ? 'Valeur fixée après le contrôle qualité.' : 'Prix non renseigné pour cette livraison.'}
          </Text>
        )}
      </View>
    </Pressable>
  );
};

// ---------------------------------------------------------------------------
export const StockhistoriquesScreen = ({ navigation, route }) => {
  const { width } = useWindowDimensions();
  const colonnes = width >= 1100 ? 3 : width >= 700 ? 2 : 1;
  const idcooperative = global.idcooperative;
  // Ouvert depuis le profil d'un membre : uniquement ses livraisons.
  const memberId = route?.params?.memberId;
  const memberName = route?.params?.memberName;
  const modeCooperative = !memberId;

  const [lignes, setLignes] = React.useState([]);
  const [chargement, setChargement] = React.useState(true);
  const [rafraichir, setRafraichir] = React.useState(false);
  const [erreur, setErreur] = React.useState(null);
  const [recherche, setRecherche] = React.useState('');
  const [filtre, setFiltre] = React.useState('tout');

  const charger = React.useCallback(() => {
    onRunExternalRQST({ method: 'GET', url: memberId ? `/stocks/byuser/historiques/${memberId}` : `/stocks/historiques/${idcooperative}` }, (err, done) => {
      if (done?.status === 200) {
        setLignes((done.data?.rows || []).map((r) => ({
          ...r,
          // Champs attendus par l'écran de détail / reçu.
          membre: nomMembre(r.__tbl_ecom_user),
          produit: r.__tbl_ecom_produit?.produit,
        })));
        setErreur(null);
      } else {
        setErreur(done?.data?.message || "Impossible de charger l'historique. Vérifiez la connexion puis réessayez.");
      }
      setChargement(false);
      setRafraichir(false);
    });
  }, [memberId, idcooperative]);

  React.useEffect(() => { charger(); }, [charger]);

  // Synthèse sur l'ensemble (indépendante des filtres).
  const synthese = React.useMemo(() => {
    const kgDe = (r) => (Number(r.qte) || 0) * (Number(r.__tbl_ecom_unitesmesure?.equival_kgs) || 1);
    const parEtat = { en_attente: 0, validee: 0, payee: 0 };
    let kg = 0; let net = 0; let nbValeur = 0;
    const produits = {};
    lignes.forEach((r) => {
      parEtat[r.statut_validation_kivugreen in parEtat ? r.statut_validation_kivugreen : 'en_attente'] += 1;
      kg += kgDe(r);
      if (Number(r.montant_cdf) > 0) {
        nbValeur += 1;
        net += r.montant_net_producteur != null ? Number(r.montant_net_producteur) : Number(r.montant_cdf) - (Number(r.montant_commission_kivugreen) || 0) - (Number(r.montant_commission_cooperative) || 0);
      }
      const p = r.__tbl_ecom_produit?.produit || 'Autre';
      produits[p] = (produits[p] || 0) + kgDe(r);
    });
    const dates = lignes.map(dateLivraison).filter((d) => !isNaN(d.getTime())).sort((a, b) => a - b);
    const membres = new Set(lignes.map((r) => r.TblEcomUserId)).size;
    return { parEtat, kg, net, nbValeur, nbProduits: Object.keys(produits).length, membres, premiere: dates[0], derniere: dates[dates.length - 1] };
  }, [lignes]);

  // Filtrage + regroupement par mois.
  const sections = React.useMemo(() => {
    const q = normaliser(recherche.trim());
    const filtrees = lignes
      .filter((r) => filtre === 'tout' || r.statut_validation_kivugreen === filtre)
      .filter((r) => !q || normaliser(`${r.produit} ${r.membre} ${r.__tbl_ecom_category?.category} LIV-${String(r.id).padStart(5, '0')}`).includes(q))
      .sort((a, b) => dateLivraison(b) - dateLivraison(a) || b.id - a.id);
    const groupes = new Map();
    filtrees.forEach((r) => {
      const d = dateLivraison(r);
      const cle = isNaN(d.getTime()) ? 'sans-date' : `${d.getFullYear()}-${String(d.getMonth()).padStart(2, '0')}`;
      if (!groupes.has(cle)) groupes.set(cle, { cle, titre: isNaN(d.getTime()) ? 'Date inconnue' : `${MOIS[d.getMonth()]} ${d.getFullYear()}`, items: [], kg: 0 });
      const g = groupes.get(cle);
      g.items.push(r);
      g.kg += (Number(r.qte) || 0) * (Number(r.__tbl_ecom_unitesmesure?.equival_kgs) || 1);
    });
    // Chaque section en rangées de `colonnes` cartes.
    return [...groupes.values()].map((g) => {
      const rangees = [];
      for (let i = 0; i < g.items.length; i += colonnes) rangees.push(g.items.slice(i, i + colonnes));
      return { ...g, data: rangees, total: g.items.length };
    });
  }, [lignes, filtre, recherche, colonnes]);
  const nbAffichees = sections.reduce((s, g) => s + g.total, 0);

  const filtres = [
    { cle: 'tout', label: 'Toutes', n: lignes.length },
    ...Object.entries(ETATS).map(([cle, e]) => ({ cle, label: e.court, n: synthese.parEtat[cle] })),
  ];

  const entete = (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
          <SafeIcon IconComponent={Ionicons} name={modeCooperative ? 'business-outline' : 'person-outline'} size={18} color={UI.vert} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.b, fontSize: 16, color: UI.ink }} numberOfLines={1}>{modeCooperative ? 'Toute la coopérative' : memberName || 'Livraisons du membre'}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>Livraisons, statut qualité et paiement</Text>
        </View>
      </View>
      {/* Synthèse */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <Kpi icone="archive-outline" label="Livraisons" valeur={nombre(lignes.length)}
          detail={synthese.premiere ? `Du ${dateLongue(synthese.premiere)} au ${dateLongue(synthese.derniere)}` : 'Aucune livraison'} />
        <Kpi icone="scale-outline" label="Volume livré" valeur={poids(synthese.kg)}
          detail={`${synthese.nbProduits} produit${synthese.nbProduits > 1 ? 's' : ''}${modeCooperative ? ` · ${synthese.membres} membre${synthese.membres > 1 ? 's' : ''}` : ''}`} />
        <Kpi icone="cash-outline" label="Net producteur" valeur={montant(synthese.net)}
          detail={`${synthese.nbValeur} livraison${synthese.nbValeur > 1 ? 's' : ''} valorisée${synthese.nbValeur > 1 ? 's' : ''}`} />
        <Kpi icone="time-outline" label="En contrôle qualité" valeur={nombre(synthese.parEtat.en_attente)}
          detail={synthese.parEtat.en_attente ? 'Valeur fixée après contrôle' : 'Tout est contrôlé'} />
      </View>

      {/* Recherche + filtres */}
      <View style={{ backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, padding: 12, marginBottom: 8, ...ombre }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingHorizontal: 12 }}>
          <SafeIcon IconComponent={Ionicons} name="search-outline" size={17} color={UI.muted} />
          <TextInput
            value={recherche}
            onChangeText={setRecherche}
            maxLength={60}
            placeholder={modeCooperative ? 'Rechercher un membre, un produit, une référence…' : 'Rechercher un produit, une référence…'}
            placeholderTextColor={UI.muted}
            style={{ flex: 1, minWidth: 0, paddingVertical: 11, fontFamily: F.r, fontSize: 13.5, color: UI.ink, outlineStyle: 'none' }}
          />
          {recherche ? (
            <Pressable onPress={() => setRecherche('')} hitSlop={8} accessibilityLabel="Effacer la recherche">
              <SafeIcon IconComponent={Ionicons} name="close-circle" size={17} color={UI.soft} />
            </Pressable>
          ) : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 10 }}>
          {filtres.map((f) => {
            const actif = filtre === f.cle;
            return (
              <Pressable key={f.cle} onPress={() => setFiltre(f.cle)} accessibilityState={{ selected: actif }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, borderColor: actif ? UI.vert : UI.champ, backgroundColor: actif ? UI.vert : UI.blanc }}>
                <Text style={{ fontFamily: F.m, fontSize: 12.5, color: actif ? '#FFFFFF' : UI.ink }}>{f.label}</Text>
                <View style={{ minWidth: 20, paddingHorizontal: 6, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: actif ? 'rgba(255,255,255,0.22)' : UI.piste }}>
                  <Text style={{ fontFamily: F.m, fontSize: 11, color: actif ? '#FFFFFF' : UI.muted }}>{f.n}</Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      {lignes.length > 0 && (recherche || filtre !== 'tout') ? (
        <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 4 }}>{nbAffichees} résultat{nbAffichees > 1 ? 's' : ''} sur {lignes.length}</Text>
      ) : null}
    </View>
  );

  const vide = (
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 20 }}>
      <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
        <SafeIcon IconComponent={Ionicons} name={lignes.length ? 'search-outline' : 'archive-outline'} size={26} color={UI.vert} />
      </View>
      <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink, marginTop: 12 }}>{lignes.length ? 'Aucun résultat' : 'Aucune livraison'}</Text>
      <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 4, textAlign: 'center' }}>
        {lignes.length ? 'Modifiez la recherche ou le filtre de statut.' : modeCooperative ? "Aucun approvisionnement n'a encore été enregistré." : "Ce membre n'a encore livré aucun produit."}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Historique des livraisons" subtitle={modeCooperative ? 'Toute la coopérative' : 'Livraisons du membre'} />
      {chargement ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={UI.vert} />
          <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted, marginTop: 10 }}>Chargement de l'historique…</Text>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(rangee) => rangee.map((r) => r.id).join('-')}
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
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{section.total} livraison{section.total > 1 ? 's' : ''} · {poids(section.kg)}</Text>
            </View>
          )}
          renderItem={({ item: rangee }) => (
            <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
              {rangee.map((r) => (
                <CarteLivraison key={r.id} r={r} modeCooperative={modeCooperative} onPress={() => navigation.navigate(routes['detailshistoriques'], { item: r })} />
              ))}
              {Array.from({ length: colonnes - rangee.length }).map((_, i) => <View key={`v${i}`} style={{ flex: 1 }} />)}
            </View>
          )}
          ListEmptyComponent={erreur ? null : vide}
        />
      )}
    </View>
  );
};
