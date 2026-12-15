import * as React from 'react';
import { View, Text, TextInput, ScrollView, Pressable, Platform, ActivityIndicator, RefreshControl, useWindowDimensions } from 'react-native';
import { Title } from '../../components/Title/Title';
import { onRunExternalRQST } from '../../services/communications';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';

// ---------------------------------------------------------------------------
// Dépenses de production & cash flow saisonnier d'un agriculteur.
//   cash flow  GET    /depensesproduction/cashflow/:id   (revenus nets, dépenses par poste,
//                                                       crédits validés, état des livraisons)
//   dépenses   GET    /depensesproduction/liste/:id
//   saisie     POST   /depensesproduction/depense/add
//   annulation DELETE /depensesproduction/depense/:id
// Cash flow = revenus nets des livraisons valorisées − dépenses − crédits VALIDÉS de la saison.
// ---------------------------------------------------------------------------
const UI = { bg: '#F3F6F4', vert: '#048343', vertFonce: '#03622F', vertPale: '#E9F6EF', ink: '#17251D', muted: '#5F6B66', soft: '#8A968F', line: '#E3EAE6', champ: '#D5DED9', blanc: '#FFFFFF', piste: '#EDF2EF', charge: '#5F6B66' };
const F = { r: 'mons-a', m: 'mons-m', b: 'mons' };
const ombre = Platform.OS === 'web' ? { boxShadow: '0 1px 2px rgba(16,40,28,0.05), 0 4px 14px rgba(16,40,28,0.04)' } : { elevation: 1 };
const STATUT = {
  bon: { fg: '#067647', bg: '#E7F6EC' },
  attention: { fg: '#B54708', bg: '#FEF3E2' },
  critique: { fg: '#B42318', bg: '#FDECEA' },
  info: { fg: '#1D4E89', bg: '#E6F0FA' },
  neutre: { fg: '#5F6B66', bg: '#EEF2F0' },
};

const nombre = (n, dec = 0) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: dec });
const montant = (n) => `${nombre(n, Math.abs(n) > 0 && Math.abs(n) < 100 ? 1 : 0)} CDF`;
const moins = (n) => (n > 0 ? `−${montant(n)}` : montant(0));
const signe = (n) => (n > 0 ? `+${montant(n)}` : n < 0 ? `−${montant(Math.abs(n))}` : montant(0));
const poids = (kg) => (Math.abs(kg) >= 1000 ? `${nombre(kg / 1000, 1)} t` : `${nombre(kg)} kg`);
const dateLongue = (d) => { const x = new Date(d); return isNaN(x.getTime()) ? '—' : x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }); };

// Saisons agricoles (Kivu) - période indicative.
const SAISONS = [
  { id: 'A', label: 'Saison A', periode: 'sept. – janv.' },
  { id: 'B', label: 'Saison B', periode: 'févr. – juin' },
  { id: 'C', label: 'Saison C', periode: 'juil. – août' },
];
const saisonCourante = () => {
  const d = new Date(); const m = d.getMonth() + 1;
  if (m === 1) return { campagne: 'A', annee: d.getFullYear() - 1 };
  if (m >= 9) return { campagne: 'A', annee: d.getFullYear() };
  return { campagne: m <= 6 ? 'B' : 'C', annee: d.getFullYear() };
};
const ANNEES = [0, 1, 2, 3, 4].map((o) => new Date().getFullYear() - o);

// Mêmes 8 postes que helper.cashflowsaison.ts (POSTES_DEPENSE).
const POSTES = [
  { id: 'semences_plants', label: 'Semences / plants', icone: 'leaf-outline' },
  { id: 'preparation_sol', label: 'Préparation du sol', icone: 'construct-outline' },
  { id: 'engrais_amendements', label: 'Engrais / amendements', icone: 'flask-outline' },
  { id: 'protection_phytosanitaire', label: 'Protection phytosanitaire', icone: 'shield-checkmark-outline' },
  { id: 'main_oeuvre', label: "Main-d'œuvre", icone: 'people-outline' },
  { id: 'irrigation_eau', label: 'Irrigation / eau', icone: 'water-outline' },
  { id: 'recolte_transport_conditionnement', label: 'Récolte / transport', icone: 'cube-outline' },
  { id: 'autres_charges', label: 'Autres charges', icone: 'ellipsis-horizontal-circle-outline' },
];
const posteDe = (id) => POSTES.find((p) => p.id === id) || { id, label: id, icone: 'receipt-outline' };

const requete = (method, url, data) => new Promise((resolve) => onRunExternalRQST({ method, url, data }, (err, done) => resolve(done || null)));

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

const Pastille = ({ label, ton = 'neutre', icone }) => {
  const c = STATUT[ton];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 9, borderRadius: 999, backgroundColor: c.bg, alignSelf: 'flex-start' }}>
      {icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={12} color={c.fg} /> : null}
      <Text style={{ fontFamily: F.m, fontSize: 11.5, color: c.fg }}>{label}</Text>
    </View>
  );
};

const Bandeau = ({ ton = 'info', icone, children }) => {
  const c = STATUT[ton];
  return (
    <View style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, backgroundColor: c.bg, marginTop: 12 }}>
      <SafeIcon IconComponent={Ionicons} name={icone} size={17} color={c.fg} />
      <Text style={{ flex: 1, fontFamily: F.r, fontSize: 12.5, lineHeight: 18, color: UI.ink }}>{children}</Text>
    </View>
  );
};

const Barre = ({ part, couleur = UI.vert, h = 8 }) => (
  <View style={{ height: h, borderRadius: h / 2, backgroundColor: UI.piste, overflow: 'hidden' }}>
    <View style={{ width: `${Math.max(0, Math.min(100, part))}%`, height: h, borderRadius: h / 2, backgroundColor: couleur }} />
  </View>
);

const Indicateur = ({ icone, label, valeur, detail }) => (
  <View style={{ flexGrow: 1, flexBasis: '45%', minWidth: 150, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, padding: 14, ...ombre }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
        <SafeIcon IconComponent={Ionicons} name={icone} size={16} color={UI.vert} />
      </View>
      <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: UI.muted }} numberOfLines={2}>{label}</Text>
    </View>
    <Text style={{ fontFamily: F.b, fontSize: 18, color: valeur === null ? UI.soft : UI.ink, marginTop: 10 }} numberOfLines={2}>{valeur === null ? '—' : valeur}</Text>
    {detail ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 2 }} numberOfLines={2}>{detail}</Text> : null}
  </View>
);

const Segment = ({ options, valeur, onChange }) => (
  <View style={{ flexDirection: 'row', backgroundColor: UI.piste, borderRadius: 14, padding: 4, gap: 4 }}>
    {options.map((o) => {
      const actif = valeur === o.id;
      return (
        <Pressable key={o.id} onPress={() => onChange(o.id)} style={{ flex: 1, paddingVertical: 9, borderRadius: 11, alignItems: 'center', backgroundColor: actif ? UI.blanc : 'transparent', ...(actif ? ombre : {}) }}>
          <Text style={{ fontFamily: actif ? F.b : F.m, fontSize: 13, color: actif ? UI.vert : UI.muted }}>{o.label}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 10.5, color: UI.soft, marginTop: 1 }}>{o.periode}</Text>
        </Pressable>
      );
    })}
  </View>
);

const Chips = ({ options, valeur, onChange }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
    {options.map((a) => {
      const actif = valeur === a;
      return (
        <Pressable key={a} onPress={() => onChange(a)} style={{ height: 34, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: actif ? UI.vert : UI.champ, backgroundColor: actif ? UI.vert : UI.blanc }}>
          <Text style={{ fontFamily: F.m, fontSize: 12.5, color: actif ? '#FFFFFF' : UI.ink }}>{a}</Text>
        </Pressable>
      );
    })}
  </ScrollView>
);

// Ligne de la décomposition du cash flow.
const LigneFlux = ({ icone, label, detail, valeur, fort }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: fort ? 1 : 0, borderTopColor: UI.line, marginTop: fort ? 4 : 0 }}>
    <SafeIcon IconComponent={Ionicons} name={icone} size={16} color={fort ? UI.ink : UI.muted} />
    <View style={{ flex: 1 }}>
      <Text style={{ fontFamily: fort ? F.b : F.m, fontSize: 13.5, color: UI.ink }}>{label}</Text>
      {detail ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 1 }}>{detail}</Text> : null}
    </View>
    <Text style={{ fontFamily: F.b, fontSize: fort ? 15 : 13.5, color: UI.ink }}>{valeur}</Text>
  </View>
);

// ---------------------------------------------------------------------------
export const DepensesProductionScreen = ({ navigation, route }) => {
  const { width } = useWindowDimensions();
  const large = width >= 900;
  const { memberId, memberName, hectares, idcooperative: idCoopParam } = route?.params || {};
  const idcooperative = idCoopParam || global.idcooperative || global.coopec?.id;

  const initiale = React.useMemo(saisonCourante, []);
  const [campagne, setCampagne] = React.useState(initiale.campagne);
  const [annee, setAnnee] = React.useState(initiale.annee);
  const [cashflow, setCashflow] = React.useState(null);
  const [depenses, setDepenses] = React.useState([]);
  const [chargement, setChargement] = React.useState(true);
  const [rafraichir, setRafraichir] = React.useState(false);
  const [erreurChargement, setErreurChargement] = React.useState(null);

  const [poste, setPoste] = React.useState('');
  const [saisie, setSaisie] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [envoi, setEnvoi] = React.useState(false);
  const [retour, setRetour] = React.useState(null); // { ton, texte }
  const [aSupprimer, setASupprimer] = React.useState(null);

  const valeur = parseInt(saisie || '0', 10) || 0;
  const params = `campagne=${campagne}&annee=${annee}&id_cooperative=${idcooperative}`;

  const charger = React.useCallback(async () => {
    if (!memberId) { setChargement(false); return; }
    const [cf, li] = await Promise.all([
      requete('GET', `/depensesproduction/cashflow/${memberId}?${params}`),
      requete('GET', `/depensesproduction/liste/${memberId}?${params}`),
    ]);
    const ok = cf?.status === 200 && li?.status === 200;
    setCashflow(cf?.status === 200 ? cf.data : null);
    setDepenses(li?.status === 200 ? li.data?.rows || [] : []);
    setErreurChargement(ok ? null : (cf?.data?.message || li?.data?.message || 'Impossible de charger les données de la saison.'));
    setChargement(false);
    setRafraichir(false);
  }, [memberId, params]);

  React.useEffect(() => { setChargement(true); charger(); }, [charger]);

  const enregistrer = async () => {
    if (!poste) { setRetour({ ton: 'attention', texte: 'Choisissez le poste de la dépense.' }); return; }
    if (valeur <= 0) { setRetour({ ton: 'attention', texte: 'Saisissez un montant supérieur à 0.' }); return; }
    setEnvoi(true); setRetour(null);
    const r = await requete('POST', '/depensesproduction/depense/add', {
      id_user: memberId, id_cooperative: idcooperative, poste, montant: valeur, currency: 'CDF',
      campagne, annee, description: description.trim() || undefined,
    });
    setEnvoi(false);
    if (r?.status === 200) {
      setRetour({ ton: 'bon', texte: `${posteDe(poste).label} · ${montant(valeur)} enregistrée sur la ${saisonLabel}.` });
      setPoste(''); setSaisie(''); setDescription('');
      charger();
    } else {
      setRetour({ ton: 'critique', texte: r?.data?.message || "La dépense n'a pas pu être enregistrée." });
    }
  };

  const supprimer = async (id) => {
    const r = await requete('DELETE', `/depensesproduction/depense/${id}`);
    setASupprimer(null);
    if (r?.status === 200) { setRetour({ ton: 'bon', texte: 'Dépense supprimée.' }); charger(); }
    else setRetour({ ton: 'critique', texte: r?.data?.message || "La dépense n'a pas pu être supprimée." });
  };

  // ----------------------------------------------------- Calculs d'affichage
  const cf = cashflow || {};
  const revenus = Number(cf.total_revenus_net) || 0;
  const totalDepenses = Number(cf.total_depenses) || 0;
  const creditsEngages = Number(cf.credits?.total_engages ?? cf.total_credits_saison) || 0;
  const net = Number(cf.cash_flow_net) || 0;
  const charges = totalDepenses + creditsEngages;
  const liv = cf.livraisons || {};
  const activite = revenus > 0 || charges > 0 || (liv.nb_livraisons || 0) > 0;

  const etat = !activite ? { label: 'Aucune activité enregistrée', ton: 'neutre', icone: 'remove-circle-outline' }
    : net > 0 ? { label: 'Excédentaire', ton: 'bon', icone: 'trending-up' }
      : net === 0 ? { label: "À l'équilibre", ton: 'info', icone: 'swap-horizontal' }
        : (liv.nb_en_attente || 0) > 0 ? { label: 'Déficit provisoire', ton: 'attention', icone: 'time-outline' }
          : { label: 'Déficitaire', ton: 'critique', icone: 'trending-down' };

  const repartition = POSTES
    .map((p) => ({ ...p, total: Number(cf.depenses_par_poste?.[p.id]) || 0 }))
    .filter((p) => p.total > 0)
    .sort((a, b) => b.total - a.total);
  const principal = repartition[0];
  const maxEchelle = Math.max(revenus, charges, 1);

  const couverture = charges > 0 ? (revenus / charges) * 100 : null;
  const coutHa = hectares > 0 && totalDepenses > 0 ? totalDepenses / hectares : null;
  const coutKg = (liv.kg_livres || 0) > 0 && totalDepenses > 0 ? totalDepenses / liv.kg_livres : null;

  const saisonLabel = `${SAISONS.find((s) => s.id === campagne)?.label} ${annee}`;

  // ----------------------------------------------------- Blocs
  const blocSaison = (
    <Carte titre={memberName || 'Saison agricole'} sousTitre="Choisissez la saison : toutes les données ci-dessous s'y rapportent" icone={memberName ? 'person-outline' : 'calendar-outline'}>
      <Segment options={SAISONS} valeur={campagne} onChange={setCampagne} />
      <View style={{ marginTop: 12 }}><Chips options={ANNEES} valeur={annee} onChange={setAnnee} /></View>
    </Carte>
  );

  const blocCashflow = (
    <Carte titre={`Cash flow · ${saisonLabel}`} sousTitre="Revenus − dépenses − crédits validés" icone="pulse-outline">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>Solde de la saison</Text>
        <Pastille {...etat} />
      </View>
      <Text style={{ fontFamily: F.b, fontSize: 30, color: net < 0 ? STATUT.critique.fg : net > 0 ? STATUT.bon.fg : UI.ink, marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>{signe(net)}</Text>

      <View style={{ marginTop: 16, gap: 12 }}>
        <View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink }}>Ressources</Text>
            <Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.ink }}>{montant(revenus)}</Text>
          </View>
          <Barre part={(revenus / maxEchelle) * 100} couleur={UI.vert} h={10} />
        </View>
        <View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink }}>Charges</Text>
            <Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.ink }}>{montant(charges)}</Text>
          </View>
          <Barre part={(charges / maxEchelle) * 100} couleur={UI.charge} h={10} />
        </View>
      </View>

      <View style={{ marginTop: 14 }}>
        <LigneFlux icone="add-circle-outline" label="Revenus nets des livraisons" detail={`${liv.nb_valorisees || 0} livraison${(liv.nb_valorisees || 0) > 1 ? 's' : ''} valorisée${(liv.nb_valorisees || 0) > 1 ? 's' : ''}, après commissions`} valeur={montant(revenus)} />
        <LigneFlux icone="remove-circle-outline" label="Dépenses de production" detail={`${cf.nb_depenses ?? depenses.length} dépense${(cf.nb_depenses ?? depenses.length) > 1 ? 's' : ''} déclarée${(cf.nb_depenses ?? depenses.length) > 1 ? 's' : ''}`} valeur={moins(totalDepenses)} />
        <LigneFlux icone="remove-circle-outline" label="Crédits validés à rembourser" detail={`${cf.credits?.nb_engages || 0} crédit${(cf.credits?.nb_engages || 0) > 1 ? 's' : ''} de la saison`} valeur={moins(creditsEngages)} />
        <LigneFlux icone="wallet-outline" label="Cash flow net" valeur={signe(net)} fort />
      </View>

      {(liv.nb_en_attente || 0) > 0 ? (
        <Bandeau ton="attention" icone="time-outline">
          {liv.nb_en_attente} livraison{liv.nb_en_attente > 1 ? 's' : ''} ({poids(liv.kg_en_attente)}) en contrôle qualité : leur valeur n'est pas encore comptée dans les revenus. Le solde s'améliorera après valorisation.
        </Bandeau>
      ) : null}
      {(cf.credits?.nb_en_cours || 0) > 0 ? (
        <Bandeau ton="info" icone="hourglass-outline">
          {cf.credits.nb_en_cours} demande{cf.credits.nb_en_cours > 1 ? 's' : ''} de crédit en cours ({montant(cf.credits.total_en_cours)}) : non comptée{cf.credits.nb_en_cours > 1 ? 's' : ''} tant qu'elle{cf.credits.nb_en_cours > 1 ? 's ne sont' : " n'est"} pas validée{cf.credits.nb_en_cours > 1 ? 's' : ''}.
        </Bandeau>
      ) : null}
    </Carte>
  );

  const blocIndicateurs = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
      <Indicateur icone="shield-half-outline" label="Couverture des charges" valeur={couverture === null ? null : `${nombre(couverture)} %`} detail={couverture === null ? 'Aucune charge sur la saison' : 'Revenus nets ÷ charges'} />
      <Indicateur icone="resize-outline" label="Coût par hectare" valeur={coutHa === null ? null : montant(coutHa)} detail={hectares > 0 ? `Sur ${nombre(hectares, 1)} ha cultivés` : 'Superficie non renseignée'} />
      <Indicateur icone="scale-outline" label="Coût par kg livré" valeur={coutKg === null ? null : montant(coutKg)} detail={(liv.kg_livres || 0) > 0 ? `${poids(liv.kg_livres)} livrés sur la saison` : 'Aucune livraison sur la saison'} />
      <Indicateur icone={principal?.icone || 'pie-chart-outline'} label="Poste principal" valeur={principal ? principal.label : null} detail={principal ? `${nombre((principal.total / totalDepenses) * 100)} % des dépenses` : 'Aucune dépense'} />
    </View>
  );

  const blocRepartition = (
    <Carte titre="Répartition des dépenses" sousTitre={`${montant(totalDepenses)} sur ${repartition.length} poste${repartition.length > 1 ? 's' : ''}`} icone="pie-chart-outline">
      {repartition.length === 0 ? (
        <View style={{ alignItems: 'center', paddingVertical: 14 }}>
          <SafeIcon IconComponent={Ionicons} name="receipt-outline" size={24} color={UI.soft} />
          <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 6, textAlign: 'center' }}>Aucune dépense déclarée pour la {saisonLabel}.</Text>
        </View>
      ) : repartition.map((p) => (
        <View key={p.id} style={{ paddingVertical: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <SafeIcon IconComponent={Ionicons} name={p.icone} size={15} color={UI.muted} />
            <Text style={{ flex: 1, fontFamily: F.m, fontSize: 13, color: UI.ink }} numberOfLines={1}>{p.label}</Text>
            <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }}>{montant(p.total)}</Text>
            <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, minWidth: 40, textAlign: 'right' }}>{nombre((p.total / totalDepenses) * 100)} %</Text>
          </View>
          <Barre part={(p.total / repartition[0].total) * 100} />
        </View>
      ))}
    </Carte>
  );

  const apres = net - valeur;
  const blocSaisie = (
    <Carte titre="Nouvelle dépense" sousTitre={`Sera enregistrée sur la ${saisonLabel}`} icone="add-circle-outline">
      <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink, marginBottom: 8 }}>Poste de dépense <Text style={{ color: STATUT.critique.fg }}>*</Text></Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {POSTES.map((p) => {
          const actif = poste === p.id;
          return (
            <Pressable key={p.id} onPress={() => { setPoste(p.id); setRetour(null); }} accessibilityRole="button" accessibilityState={{ selected: actif }}
              style={{ flexGrow: 1, flexBasis: '46%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1.5, borderColor: actif ? UI.vert : UI.line, backgroundColor: actif ? UI.vertPale : UI.blanc }}>
              <SafeIcon IconComponent={Ionicons} name={actif ? 'checkmark-circle' : p.icone} size={17} color={actif ? UI.vert : UI.muted} />
              <Text style={{ flex: 1, fontFamily: actif ? F.b : F.m, fontSize: 12.5, color: UI.ink }} numberOfLines={2}>{p.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink, marginTop: 16, marginBottom: 8 }}>Montant <Text style={{ color: STATUT.critique.fg }}>*</Text></Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: UI.champ, borderRadius: 12, backgroundColor: UI.blanc, paddingHorizontal: 14 }}>
        <TextInput
          value={valeur > 0 ? nombre(valeur) : ''}
          onChangeText={(t) => { setSaisie(t.replace(/\D/g, '').slice(0, 12)); setRetour(null); }}
          placeholder="0"
          placeholderTextColor={UI.muted}
          keyboardType="numeric"
          style={{ flex: 1, minWidth: 0, fontFamily: F.b, fontSize: 20, color: UI.ink, paddingVertical: 12, outlineStyle: 'none' }}
        />
        <Text style={{ fontFamily: F.m, fontSize: 14, color: UI.muted }}>CDF</Text>
      </View>
      {valeur > 0 && cashflow ? (
        <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 6 }}>
          Cash flow après saisie : <Text style={{ fontFamily: F.b, color: apres < 0 ? STATUT.critique.fg : UI.ink }}>{signe(apres)}</Text>
        </Text>
      ) : null}

      <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink, marginTop: 16, marginBottom: 8 }}>Description <Text style={{ fontFamily: F.r, color: UI.muted }}>(facultatif)</Text></Text>
      <TextInput
        value={description}
        onChangeText={setDescription}
        maxLength={200}
        placeholder="Ex. 2 sacs de NPK 17-17-17, fournisseur, parcelle…"
        placeholderTextColor={UI.muted}
        style={{ borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontFamily: F.r, fontSize: 13.5, color: UI.ink, outlineStyle: 'none' }}
      />

      {retour ? <Bandeau ton={retour.ton} icone={retour.ton === 'bon' ? 'checkmark-circle-outline' : 'alert-circle-outline'}>{retour.texte}</Bandeau> : null}

      <Pressable onPress={enregistrer} disabled={envoi}
        style={{ marginTop: 16, height: 50, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: poste && valeur > 0 ? UI.vert : UI.soft, opacity: envoi ? 0.7 : 1 }}>
        {envoi ? <ActivityIndicator color="#FFFFFF" /> : <SafeIcon IconComponent={Ionicons} name="save-outline" size={18} color="#FFFFFF" />}
        <Text style={{ fontFamily: F.b, fontSize: 14.5, color: '#FFFFFF' }}>{envoi ? 'Enregistrement…' : 'Enregistrer la dépense'}</Text>
      </Pressable>
    </Carte>
  );

  const blocHistorique = (
    <Carte titre="Historique de la saison" sousTitre={depenses.length ? `${depenses.length} dépense${depenses.length > 1 ? 's' : ''} · ${montant(depenses.reduce((s, d) => s + (Number(d.montant) || 0), 0))}` : saisonLabel} icone="list-outline">
      {depenses.length === 0 ? (
        <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, textAlign: 'center', paddingVertical: 10 }}>Aucune dépense enregistrée pour cette saison.</Text>
      ) : depenses.map((d, i) => {
        const p = posteDe(d.poste);
        const confirmer = aSupprimer === d.id;
        return (
          <View key={d.id} style={{ paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: UI.line }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
                <SafeIcon IconComponent={Ionicons} name={p.icone} size={18} color={UI.vert} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.ink }} numberOfLines={1}>{p.label}</Text>
                <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 1 }} numberOfLines={2}>
                  {dateLongue(d.createdAt)}{d.description ? ` · ${d.description}` : ''}
                </Text>
              </View>
              <Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.ink }}>{nombre(d.montant)} {d.currency || 'CDF'}</Text>
              <Pressable onPress={() => setASupprimer(confirmer ? null : d.id)} hitSlop={8} accessibilityLabel="Supprimer la dépense" style={{ padding: 4 }}>
                <SafeIcon IconComponent={Ionicons} name="trash-outline" size={17} color={confirmer ? STATUT.critique.fg : UI.soft} />
              </Pressable>
            </View>
            {confirmer ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: STATUT.critique.bg }}>
                <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: STATUT.critique.fg }}>Supprimer cette dépense ?</Text>
                <Pressable onPress={() => setASupprimer(null)} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, backgroundColor: UI.blanc }}>
                  <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink }}>Annuler</Text>
                </Pressable>
                <Pressable onPress={() => supprimer(d.id)} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, backgroundColor: STATUT.critique.fg }}>
                  <Text style={{ fontFamily: F.b, fontSize: 12.5, color: '#FFFFFF' }}>Supprimer</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        );
      })}
    </Carte>
  );

  // ----------------------------------------------------- Rendu
  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Dépenses & cash flow" subtitle={memberName || 'Saison agricole'} />
      {!memberId ? (
        <View style={{ padding: 24 }}><Bandeau ton="critique" icone="alert-circle-outline">Aucun membre sélectionné.</Bandeau></View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 60, width: '100%', maxWidth: 1180, alignSelf: 'center' }}
          refreshControl={<RefreshControl refreshing={rafraichir} onRefresh={() => { setRafraichir(true); charger(); }} colors={[UI.vert]} />}
          keyboardShouldPersistTaps="handled"
        >
          {blocSaison}
          {erreurChargement ? <View style={{ marginBottom: 16 }}><Bandeau ton="critique" icone="cloud-offline-outline">{erreurChargement}</Bandeau></View> : null}
          {chargement ? (
            <View style={{ paddingVertical: 40, alignItems: 'center' }}>
              <ActivityIndicator size="large" color={UI.vert} />
              <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted, marginTop: 10 }}>Chargement de la {saisonLabel}…</Text>
            </View>
          ) : large ? (
            <View style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
              <View style={{ flex: 1.1, minWidth: 0 }}>{blocCashflow}{blocIndicateurs}{blocRepartition}</View>
              <View style={{ flex: 1, minWidth: 0 }}>{blocSaisie}{blocHistorique}</View>
            </View>
          ) : (
            <>{blocCashflow}{blocIndicateurs}{blocSaisie}{blocRepartition}{blocHistorique}</>
          )}
        </ScrollView>
      )}
    </View>
  );
};
