import * as React from 'react';
import { View, Text, TextInput, Pressable, SectionList, ScrollView, Platform, ActivityIndicator, RefreshControl, useWindowDimensions } from 'react-native';
import { Title } from '../../components/Title/Title';
import { routes } from '../../assets/helper/helper.routes';
import { onRunExternalRQST } from '../../services/communications';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import {
  UI, F, ombre, STATUT, ETATS_CREDIT, REMBOURSEMENT, Pastille, nombre, montant, dateCourte, duree, nomComplet, initiales, normaliser,
  estMembre, enListe, referenceCredit, motifsLisibles, useReferentielCredit,
} from './creditUI';

/**
 * Demandes de crédit de la coopérative (POS) : synthèse, filtres (étape,
 * bénéficiaire, saison, année), recherche, cartes détaillées. Ouverte depuis
 * l'accueil « Dossiers de crédit en attente » avec { filtre: 'en_cours' }.
 */

const FILTRES = [
  { id: 'tous', label: 'Toutes', test: () => true },
  { id: 'en_cours', label: 'À instruire', test: (c) => c.status === 0 || c.status === 2 },
  { id: 0, label: 'En attente', test: (c) => c.status === 0 },
  { id: 2, label: 'En examen', test: (c) => c.status === 2 },
  { id: 1, label: 'Validées', test: (c) => c.status === 1 },
  { id: 3, label: 'Rejetées', test: (c) => c.status === 3 },
];
const CIBLES = [{ id: 'toutes', label: 'Tous bénéficiaires' }, { id: 'membres', label: 'Membres' }, { id: 'cooperative', label: 'Coopérative' }];
const ORDRE = { 0: 0, 2: 1, 1: 2, 3: 3 };

/** Somme par devise : « 600 058 CDF · 215 USD » (jamais d'addition CDF + USD). */
const parDevise = (rows) => {
  const t = {};
  rows.forEach((c) => { const d = c.currency || 'CDF'; t[d] = (t[d] || 0) + (Number(c.montant) || 0); });
  const cles = Object.keys(t).sort((a, b) => (a === 'CDF' ? -1 : b === 'CDF' ? 1 : 0));
  return cles.length ? cles.map((d) => montant(t[d], d)).join(' · ') : '0 CDF';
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

const Info = ({ icone, texte }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
    <SafeIcon IconComponent={Ionicons} name={icone} size={13} color={UI.muted} />
    <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{texte}</Text>
  </View>
);

const CarteCredit = ({ c, referentiel, onPress }) => {
  const etat = ETATS_CREDIT[c.status] || ETATS_CREDIT[0];
  const membre = estMembre(c);
  const nom = membre ? nomComplet(c.__tbl_ecom_user) || 'Membre' : c.__tbl_ecom_cooperative?.cooperative || 'Coopérative';
  const motifs = motifsLisibles(referentiel, c);
  const garanties = enListe(c.garanties);
  const remb = c.status === 1 && c.statut_remboursement ? REMBOURSEMENT[c.statut_remboursement] : null;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flex: 1, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, padding: 16, opacity: pressed ? 0.92 : 1, ...ombre })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: membre ? UI.vertPale : '#EEE9F7', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.b, fontSize: 14, color: membre ? UI.vert : '#5B3A9A' }}>{initiales(nom)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: F.b, fontSize: 14, color: UI.ink }} numberOfLines={1}>{nom}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 1 }} numberOfLines={1}>{referenceCredit(c)} · {membre ? 'Membre' : 'Coopérative'}</Text>
        </View>
        <SafeIcon IconComponent={Ionicons} name="chevron-forward" size={18} color={UI.soft} />
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10, marginTop: 14 }}>
        <View>
          <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>Montant demandé</Text>
          <Text style={{ fontFamily: F.b, fontSize: 20, color: UI.ink, marginTop: 2 }}>{montant(c.montant, c.currency)}</Text>
        </View>
        <Pastille label={etat.label} ton={etat.ton} icone={etat.icone} />
      </View>

      {motifs.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
          {motifs.slice(0, 2).map((m) => (
            <View key={m} style={{ paddingVertical: 4, paddingHorizontal: 9, borderRadius: 8, backgroundColor: UI.piste, maxWidth: '100%' }}>
              <Text style={{ fontFamily: F.m, fontSize: 11.5, color: UI.ink }} numberOfLines={1}>{m}</Text>
            </View>
          ))}
          {motifs.length > 2 ? <Text style={{ fontFamily: F.m, fontSize: 11.5, color: UI.muted, alignSelf: 'center' }}>+{motifs.length - 2}</Text> : null}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: UI.line }}>
        <Info icone="calendar-outline" texte={dateCourte(c.createdat || c.created_at)} />
        <Info icone="time-outline" texte={duree(c.periode_remboursement)} />
        {c.campagne || c.annee ? <Info icone="leaf-outline" texte={`Saison ${c.campagne || '—'}${c.annee ? ` ${c.annee}` : ''}`} /> : null}
        <Info icone="shield-checkmark-outline" texte={c.a_garantie === false ? 'Sans garantie' : garanties.length ? `${garanties.length} garantie${garanties.length > 1 ? 's' : ''}` : 'Garantie non précisée'} />
      </View>
      {remb ? <View style={{ marginTop: 10 }}><Pastille label={remb.label} ton={remb.ton} icone={remb.icone} /></View> : null}
    </Pressable>
  );
};

export const ListeCreditScreen = ({ navigation, route }) => {
  const { width } = useWindowDimensions();
  const colonnes = width >= 1100 ? 3 : width >= 720 ? 2 : 1;
  const { id: idcooperative } = global.coopec || {};
  const referentiel = useReferentielCredit();
  const [rows, setRows] = React.useState([]);
  const [chargement, setChargement] = React.useState(true);
  const [erreur, setErreur] = React.useState(null);
  const [filtre, setFiltre] = React.useState(route?.params?.filtre || 'tous');
  const [cible, setCible] = React.useState('toutes');
  const [saison, setSaison] = React.useState(null);
  const [annee, setAnnee] = React.useState(null);
  const [recherche, setRecherche] = React.useState('');

  const charger = React.useCallback(() => {
    if (!idcooperative) { setChargement(false); setErreur('Aucune coopérative active.'); return; }
    setChargement(true);
    onRunExternalRQST({ method: 'GET', url: `/credits/bycooperative/${idcooperative}` }, (err, done) => {
      setChargement(false);
      if (done && done.status === 200) { setRows(done.data?.rows || []); setErreur(null); }
      else setErreur(done?.data?.message || 'Impossible de charger les demandes. Vérifiez la connexion.');
    });
  }, [idcooperative]);

  React.useEffect(() => {
    charger();
    return navigation.addListener?.('focus', charger);
  }, [charger, navigation]);

  // Filtres secondaires (cible, saison, année, recherche) puis comptage par étape.
  const base = React.useMemo(() => {
    const q = normaliser(recherche);
    return rows.filter((c) => {
      if (cible === 'membres' && !estMembre(c)) return false;
      if (cible === 'cooperative' && estMembre(c)) return false;
      if (saison && c.campagne !== saison) return false;
      if (annee && Number(c.annee) !== annee) return false;
      if (!q) return true;
      const t = [c.motif, referenceCredit(c), nomComplet(c.__tbl_ecom_user), c.__tbl_ecom_user?.phone, c.montant, ...motifsLisibles(referentiel, c)].join(' ');
      return normaliser(t).includes(q);
    });
  }, [rows, cible, saison, annee, recherche, referentiel]);

  const compte = React.useMemo(() => Object.fromEntries(FILTRES.map((f) => [f.id, base.filter(f.test).length])), [base]);
  const saisons = [...new Set(rows.map((c) => c.campagne).filter(Boolean))].sort();
  const annees = [...new Set(rows.map((c) => Number(c.annee)).filter(Boolean))].sort((a, b) => b - a);

  const enCours = rows.filter((c) => c.status === 0 || c.status === 2);
  const validees = rows.filter((c) => c.status === 1);
  const decidees = rows.filter((c) => c.status === 1 || c.status === 3).length;
  const enDefaut = validees.filter((c) => c.statut_remboursement === 'defaut').length;

  const sections = React.useMemo(() => {
    const test = (FILTRES.find((f) => f.id === filtre) || FILTRES[0]).test;
    const visibles = base.filter(test).sort((a, b) => (ORDRE[a.status] ?? 9) - (ORDRE[b.status] ?? 9)
      || new Date(b.createdat || b.created_at) - new Date(a.createdat || a.created_at));
    const groupes = new Map();
    visibles.forEach((c) => {
      const cle = ETATS_CREDIT[c.status] ? c.status : 0;
      if (!groupes.has(cle)) groupes.set(cle, []);
      groupes.get(cle).push(c);
    });
    return [...groupes.entries()].map(([status, items]) => {
      const lignes = [];
      for (let i = 0; i < items.length; i += colonnes) lignes.push(items.slice(i, i + colonnes));
      return { status, items, data: lignes };
    });
  }, [base, filtre, colonnes]);

  const ouvrir = (c) => navigation.navigate(routes['detailscredit'], { item: c });
  const filtresActifs = cible !== 'toutes' || saison || annee;

  const entete = (
    <View style={{ gap: 14, paddingBottom: 4 }}>
      <View>
        <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink }}>Demandes de crédit</Text>
        <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 3 }}>
          Dossiers des membres et de la coopérative, de la demande au remboursement.
        </Text>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Kpi icone="file-tray-full-outline" label="Demandes" valeur={nombre(rows.length)} detail={parDevise(rows)} />
        <Kpi icone="hourglass-outline" label="À instruire" valeur={nombre(enCours.length)} detail={enCours.length ? parDevise(enCours) : 'Aucune demande en attente'} ton={enCours.length ? 'attention' : undefined} />
        <Kpi icone="checkmark-circle-outline" label="Validées" valeur={nombre(validees.length)} detail={validees.length ? parDevise(validees) : 'Aucun crédit accordé'} />
        <Kpi icone="pie-chart-outline" label="Acceptation" valeur={decidees ? `${nombre((validees.length / decidees) * 100)} %` : '—'}
          detail={decidees ? `${validees.length} sur ${decidees} décidée${decidees > 1 ? 's' : ''}${enDefaut ? ` · ${enDefaut} en défaut` : ''}` : 'Aucune décision encore'} ton={enDefaut ? 'critique' : undefined} />
      </View>

      <View style={{ backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, padding: 12, gap: 12, ...ombre }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingHorizontal: 12 }}>
          <SafeIcon IconComponent={Ionicons} name="search-outline" size={16} color={UI.muted} />
          <TextInput value={recherche} onChangeText={setRecherche} placeholder="Membre, référence, motif ou montant…" placeholderTextColor={UI.soft}
            style={{ flex: 1, paddingVertical: 10, fontFamily: F.r, fontSize: 13, color: UI.ink, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) }} />
          {recherche ? <Pressable onPress={() => setRecherche('')}><SafeIcon IconComponent={Ionicons} name="close-circle" size={16} color={UI.soft} /></Pressable> : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTRES.map((f) => <Puce key={String(f.id)} actif={filtre === f.id} label={f.label} n={compte[f.id]} onPress={() => setFiltre(f.id)} />)}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
          {CIBLES.map((c) => <Puce key={c.id} actif={cible === c.id} label={c.label} onPress={() => setCible(c.id)} />)}
          {saisons.length ? <View style={{ width: 1, height: 22, backgroundColor: UI.line }} /> : null}
          {saisons.map((s) => <Puce key={s} actif={saison === s} label={`Saison ${s}`} onPress={() => setSaison(saison === s ? null : s)} />)}
          {annees.length ? <View style={{ width: 1, height: 22, backgroundColor: UI.line }} /> : null}
          {annees.map((a) => <Puce key={a} actif={annee === a} label={String(a)} onPress={() => setAnnee(annee === a ? null : a)} />)}
          {filtresActifs ? (
            <Pressable onPress={() => { setCible('toutes'); setSaison(null); setAnnee(null); }} style={{ paddingHorizontal: 8 }}>
              <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.vert }}>Réinitialiser</Text>
            </Pressable>
          ) : null}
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
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 24, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, marginTop: 14 }}>
      <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
        <SafeIcon IconComponent={Ionicons} name={recherche ? 'search-outline' : 'document-text-outline'} size={24} color={UI.vert} />
      </View>
      <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink, marginTop: 12 }}>{recherche ? 'Aucun résultat' : filtre === 'en_cours' ? 'Aucun dossier à instruire' : 'Aucune demande'}</Text>
      <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 4, textAlign: 'center' }}>
        {recherche ? 'Essayez un autre nom, une autre référence ou un autre motif.' : 'Aucune demande de crédit ne correspond à ces filtres.'}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Demandes de crédit" />
      <SectionList
        sections={sections}
        keyExtractor={(ligne) => ligne.map((c) => c.id).join('|')}
        contentContainerStyle={{ padding: 16, paddingBottom: 40, width: '100%', maxWidth: 1200, alignSelf: 'center' }}
        ListHeaderComponent={entete}
        ListEmptyComponent={vide}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={chargement && rows.length > 0} onRefresh={charger} colors={[UI.vert]} />}
        renderSectionHeader={({ section }) => {
          const e = ETATS_CREDIT[section.status];
          return (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, marginBottom: 10, gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: STATUT[e.ton].fg }} />
                <Text style={{ fontFamily: F.b, fontSize: 14.5, color: UI.ink }}>{e.label}</Text>
              </View>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={1}>
                {section.items.length} demande{section.items.length > 1 ? 's' : ''} · {parDevise(section.items)}
              </Text>
            </View>
          );
        }}
        renderItem={({ item: ligne }) => (
          <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
            {ligne.map((c) => <CarteCredit key={c.id} c={c} referentiel={referentiel} onPress={() => ouvrir(c)} />)}
            {Array.from({ length: colonnes - ligne.length }).map((_, i) => <View key={`v${i}`} style={{ flex: 1 }} />)}
          </View>
        )}
      />
    </View>
  );
};
