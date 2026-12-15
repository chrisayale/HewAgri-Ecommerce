import * as React from 'react';
import { View, Text, ScrollView, Pressable, Platform, ActivityIndicator, RefreshControl, Image, useWindowDimensions } from 'react-native';
import { Title } from '../../components/Title/Title';
import { onRunExternalRQST } from '../../services/communications';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import { urlMedia } from '../Members/Listmembers';

// ---------------------------------------------------------------------------
// Statistiques & performance d'un agriculteur.
// Toutes les valeurs sont calculées à partir des données réelles :
//   livraisons  GET /statistiques/approvionnements/bymember/:id
//   commandes   GET /statistiques/ventes/bymember/:id   (commandes payées du membre)
//   crédits     GET /credits/bymember/:id
//   parcelles   GET /parcelles/byuser/:id
//   dépenses    GET /depensesproduction/liste/:id
//   profil      GET /users/user/:id
// Une donnée absente est affichée comme telle (« non mesurable »), jamais inventée.
// ---------------------------------------------------------------------------
const UI = { bg: '#F3F6F4', vert: '#048343', vertFonce: '#03622F', vertPale: '#E9F6EF', ink: '#17251D', muted: '#5F6B66', soft: '#8A968F', line: '#E3EAE6', champ: '#D5DED9', blanc: '#FFFFFF', piste: '#EDF2EF' };
const F = { r: 'mons-a', m: 'mons-m', b: 'mons' };
const ombre = Platform.OS === 'web' ? { boxShadow: '0 1px 2px rgba(16,40,28,0.05), 0 4px 14px rgba(16,40,28,0.04)' } : { elevation: 1 };
// Statuts réservés (jamais réutilisés comme couleur de série), toujours avec icône + libellé.
const STATUT = {
  bon: { fg: '#067647', bg: '#E7F6EC' },
  attention: { fg: '#B54708', bg: '#FEF3E2' },
  critique: { fg: '#B42318', bg: '#FDECEA' },
  info: { fg: '#1D4E89', bg: '#E6F0FA' },
  neutre: { fg: '#5F6B66', bg: '#EEF2F0' },
};

const nombre = (n, dec = 1) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: dec });
const montant = (n, devise = 'CDF') => `${nombre(n, 0)} ${devise}`;
const poids = (kg) => (Math.abs(kg) >= 1000 ? `${nombre(kg / 1000, 1)} t` : `${nombre(kg, 0)} kg`);
const pct = (v) => `${nombre(v, 0)} %`;
const dateCourte = (d) => { if (!d) return '—'; const x = new Date(d); return isNaN(x.getTime()) ? '—' : x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }); };
const MOIS_COURT = ['jan', 'fév', 'mar', 'avr', 'mai', 'juin', 'juil', 'août', 'sep', 'oct', 'nov', 'déc'];
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
// date_production des livraisons : 'JJ-MM-AAAA' (repli : createdAt)
const dateLivraison = (r) => {
  const m = String(r?.date_production || '').match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  return m ? new Date(+m[3], +m[2] - 1, +m[1]) : new Date(r?.createdAt);
};
const kgDe = (r) => (Number(r.qte) || 0) * (Number(r.__tbl_ecom_unitesmesure?.equival_kgs) || 1);
const QUALITE = {
  en_attente: { label: 'En contrôle qualité', ton: 'attention', icone: 'time-outline' },
  validee: { label: 'Validée', ton: 'info', icone: 'checkmark-circle-outline' },
  payee: { label: 'Payée', ton: 'bon', icone: 'cash-outline' },
};
const CREDIT = {
  0: { label: 'En attente', ton: 'attention' },
  1: { label: 'Validé', ton: 'bon' },
  2: { label: 'En examen', ton: 'info' },
  3: { label: 'Rejeté', ton: 'critique' },
};
const POSTES = {
  semences_plants: 'Semences / plants', preparation_sol: 'Préparation du sol', engrais_amendements: 'Engrais / amendements',
  protection_phytosanitaire: 'Protection phytosanitaire', main_oeuvre: "Main-d'œuvre", irrigation_eau: 'Irrigation / eau',
  recolte_transport_conditionnement: 'Récolte / transport', autres_charges: 'Autres charges',
};

const requete = (url) => new Promise((resolve) => onRunExternalRQST({ method: 'GET', url }, (err, done) => resolve(done && done.status === 200 ? done.data : null)));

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

// Indicateur de performance : valeur, définition et repère.
const Indicateur = ({ icone, label, valeur, detail, ton, note }) => (
  <View style={{ flexGrow: 1, flexBasis: 160, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, padding: 14, ...ombre }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
        <SafeIcon IconComponent={Ionicons} name={icone} size={16} color={UI.vert} />
      </View>
      <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: UI.muted }} numberOfLines={2}>{label}</Text>
    </View>
    <Text style={{ fontFamily: F.b, fontSize: 19, color: valeur === null ? UI.soft : UI.ink, marginTop: 10 }} numberOfLines={2}>
      {valeur === null ? '—' : valeur}
    </Text>
    {detail ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 2 }} numberOfLines={2}>{detail}</Text> : null}
    {note ? <View style={{ marginTop: 8 }}><Pastille {...note} ton={ton || 'neutre'} /></View> : null}
  </View>
);

// Barre horizontale (une seule teinte, piste neutre, extrémité arrondie).
const Barre = ({ part, couleur = UI.vert }) => (
  <View style={{ height: 8, borderRadius: 4, backgroundColor: UI.piste, overflow: 'hidden' }}>
    <View style={{ width: `${Math.max(0, Math.min(100, part))}%`, height: 8, borderRadius: 4, backgroundColor: couleur }} />
  </View>
);

const LigneBarre = ({ label, valeur, sous, part }) => (
  <View style={{ paddingVertical: 9 }}>
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginBottom: 6 }}>
      <Text style={{ flex: 1, fontFamily: F.m, fontSize: 13, color: UI.ink }} numberOfLines={1}>{label}</Text>
      <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }}>{valeur}</Text>
      {sous ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, minWidth: 44, textAlign: 'right' }}>{sous}</Text> : null}
    </View>
    <Barre part={part} />
  </View>
);

const Vide = ({ icone, texte }) => (
  <View style={{ alignItems: 'center', paddingVertical: 18 }}>
    <SafeIcon IconComponent={Ionicons} name={icone} size={24} color={UI.soft} />
    <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 6, textAlign: 'center' }}>{texte}</Text>
  </View>
);

const Chips = ({ options, valeur, onChange }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
    {options.map((o) => {
      const actif = valeur === o.cle;
      return (
        <Pressable key={o.cle} onPress={() => onChange(o.cle)} style={{ height: 36, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: actif ? UI.vert : UI.champ, backgroundColor: actif ? UI.vert : UI.blanc }}>
          <Text style={{ fontFamily: F.m, fontSize: 12.5, color: actif ? '#FFFFFF' : UI.ink }}>{o.label}</Text>
        </Pressable>
      );
    })}
  </ScrollView>
);

// Histogramme mensuel (12 mois) - une série, une teinte ; toucher une barre
// affiche sa valeur exacte (remplace le survol sur mobile).
const HistogrammeMensuel = ({ mois }) => {
  const [sel, setSel] = React.useState(null);
  const max = Math.max(...mois.map((m) => m.kg), 1);
  const H = 140;
  const actif = sel !== null ? mois[sel] : null;
  return (
    <View>
      <View style={{ minHeight: 40, marginBottom: 8 }}>
        {actif ? (
          <>
            <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{actif.libelleLong}</Text>
            <Text style={{ fontFamily: F.b, fontSize: 16, color: UI.ink }}>
              {poids(actif.kg)} <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>· {actif.n} livraison{actif.n > 1 ? 's' : ''}</Text>
            </Text>
          </>
        ) : (
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>Touchez une barre pour voir le détail du mois.</Text>
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: H, gap: 4, borderBottomWidth: 1, borderBottomColor: UI.line }}>
        {mois.map((m, i) => {
          const h = m.kg > 0 ? Math.max(4, (m.kg / max) * (H - 8)) : 0;
          return (
            <Pressable
              key={m.cle}
              onPress={() => setSel(sel === i ? null : i)}
              onHoverIn={() => setSel(i)}
              style={{ flex: 1, height: H, justifyContent: 'flex-end', alignItems: 'center' }}
              accessibilityLabel={`${m.libelleLong} : ${poids(m.kg)}`}
            >
              <View style={{ width: '70%', maxWidth: 28, height: h, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: sel === i ? UI.vertFonce : UI.vert, opacity: sel === null || sel === i ? 1 : 0.55 }} />
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 4, marginTop: 6 }}>
        {mois.map((m) => (
          <Text key={m.cle} style={{ flex: 1, textAlign: 'center', fontFamily: F.r, fontSize: 10, color: UI.soft }} numberOfLines={1}>{m.court}</Text>
        ))}
      </View>
    </View>
  );
};

// ---------------------------------------------------------------------------
export const MemberDetailedStats = ({ route, navigation }) => {
  const { width } = useWindowDimensions();
  const large = width >= 900;
  const memberData = route?.params?.memberData || null;
  const idMembre = memberData?.id;

  const [profil, setProfil] = React.useState(memberData);
  const [d, setD] = React.useState(null);
  const [chargement, setChargement] = React.useState(true);
  const [rafraichir, setRafraichir] = React.useState(false);
  const [periode, setPeriode] = React.useState('12m');

  const charger = React.useCallback(async () => {
    if (!idMembre) { setChargement(false); return; }
    const [p, appro, ventes, credits, parcelles, depenses, pc] = await Promise.all([
      requete(`/users/user/${idMembre}`),
      requete(`/statistiques/approvionnements/bymember/${idMembre}`),
      requete(`/statistiques/ventes/bymember/${idMembre}`),
      requete(`/credits/bymember/${idMembre}`),
      requete(`/parcelles/byuser/${idMembre}`),
      requete(`/depensesproduction/liste/${idMembre}`),
      requete(`/members/${idMembre}/profilcooperatif`),
    ]);
    if (p) setProfil((x) => ({ ...(x || {}), ...p, carte_qr: pc?.carte_qr || x?.carte_qr }));
    else if (pc?.carte_qr) setProfil((x) => ({ ...(x || {}), carte_qr: pc.carte_qr }));
    setD({
      livraisons: appro?.rows || [],
      commandes: ventes?.rows || [],
      credits: credits?.rows || [],
      parcelles: Array.isArray(parcelles) ? parcelles : parcelles?.rows || [],
      depenses: depenses?.rows || [],
      erreur: !appro && !ventes && !credits,
    });
    setChargement(false);
    setRafraichir(false);
  }, [idMembre]);

  React.useEffect(() => { charger(); }, [charger]);

  // Périodes : 12 derniers mois, chaque année présente dans les données, tout.
  const annees = React.useMemo(() => {
    if (!d) return [];
    const s = new Set();
    d.livraisons.forEach((r) => s.add(dateLivraison(r).getFullYear()));
    d.depenses.forEach((r) => r.annee && s.add(Number(r.annee)));
    return [...s].filter((a) => a > 2000).sort((a, b) => b - a);
  }, [d]);
  const options = [{ cle: '12m', label: '12 derniers mois' }, ...annees.map((a) => ({ cle: String(a), label: String(a) })), { cle: 'tout', label: 'Tout' }];

  const s = React.useMemo(() => {
    if (!d) return null;
    const maintenant = new Date();
    const debut12 = new Date(maintenant.getFullYear(), maintenant.getMonth() - 11, 1);
    const dansPeriode = (date, annee) => {
      if (periode === 'tout') return true;
      if (periode === '12m') return date >= debut12;
      return (annee ?? date.getFullYear()) === Number(periode);
    };

    const liv = d.livraisons.filter((r) => dansPeriode(dateLivraison(r)));
    const kgTotal = liv.reduce((t, r) => t + kgDe(r), 0);
    const produits = {};
    liv.forEach((r) => {
      const nom = r.__tbl_ecom_produit?.produit || 'Produit';
      const p = (produits[nom] = produits[nom] || { nom, kg: 0, n: 0, dernier: null, revenu: 0 });
      p.kg += kgDe(r); p.n += 1;
      p.revenu += Number(r.montant_net_producteur) || 0;
      const dt = dateLivraison(r);
      if (!p.dernier || dt > p.dernier) p.dernier = dt;
    });
    const parProduit = Object.values(produits).sort((a, b) => b.kg - a.kg);

    const qualite = { en_attente: 0, validee: 0, payee: 0 };
    liv.forEach((r) => { const k = r.statut_validation_kivugreen || 'en_attente'; qualite[k] = (qualite[k] || 0) + 1; });
    const controlees = qualite.validee + qualite.payee;

    // Revenus réels : net producteur des livraisons valorisées (prix fixé au contrôle qualité).
    const valorisees = liv.filter((r) => r.montant_net_producteur !== null && r.montant_net_producteur !== undefined);
    const revenus = valorisees.reduce((t, r) => t + (Number(r.montant_net_producteur) || 0), 0);
    const kgValorises = valorisees.reduce((t, r) => t + kgDe(r), 0);
    const brut = valorisees.reduce((t, r) => t + (Number(r.montant_cdf) || 0), 0);
    const commissions = valorisees.reduce((t, r) => t + (Number(r.montant_commission_kivugreen) || 0) + (Number(r.montant_commission_cooperative) || 0), 0);

    // 12 mois glissants (indépendants du filtre : tendance).
    const mois = [];
    for (let i = 11; i >= 0; i--) {
      const x = new Date(maintenant.getFullYear(), maintenant.getMonth() - i, 1);
      mois.push({ cle: `${x.getFullYear()}-${x.getMonth()}`, court: MOIS_COURT[x.getMonth()], libelleLong: `${MOIS[x.getMonth()]} ${x.getFullYear()}`, kg: 0, n: 0, a: x.getFullYear(), m: x.getMonth() });
    }
    d.livraisons.forEach((r) => {
      const dt = dateLivraison(r);
      const m = mois.find((x) => x.a === dt.getFullYear() && x.m === dt.getMonth());
      if (m) { m.kg += kgDe(r); m.n += 1; }
    });
    const moisActifs = mois.filter((m) => m.n > 0).length;

    const superficieParcelles = d.parcelles.reduce((t, p) => t + (Number(p.superficie_ha) || 0), 0);
    const superficie = superficieParcelles || Number(profil?.hectare_cultive) || 0;

    const dep = d.depenses.filter((r) => dansPeriode(new Date(r.createdAt), r.annee ? Number(r.annee) : undefined));
    const depensesCdf = dep.filter((r) => String(r.currency || 'CDF').toUpperCase() === 'CDF');
    const totalDepenses = depensesCdf.reduce((t, r) => t + (Number(r.montant) || 0), 0);
    const parPoste = {};
    depensesCdf.forEach((r) => { parPoste[r.poste] = (parPoste[r.poste] || 0) + (Number(r.montant) || 0); });
    const postes = Object.entries(parPoste).map(([k, v]) => ({ k, label: POSTES[k] || k, v })).sort((a, b) => b.v - a.v);
    const depensesAutresDevises = dep.length - depensesCdf.length;

    const credits = d.credits;
    const enCours = credits.filter((c) => c.status === 1 && c.statut_remboursement === 'en_cours');
    const clotures = credits.filter((c) => c.statut_remboursement === 'solde' || c.statut_remboursement === 'defaut');
    const soldesSansDefaut = clotures.filter((c) => c.statut_remboursement === 'solde');
    const retardMax = credits.reduce((m, c) => Math.max(m, Number(c.retard_max_jours) || 0), 0);
    const encoursParDevise = {};
    enCours.forEach((c) => { const k = String(c.currency || 'CDF').toUpperCase(); encoursParDevise[k] = (encoursParDevise[k] || 0) + (Number(c.montant) || 0); });

    // Indice de performance : moyenne des seules composantes mesurables.
    const composantes = [
      { cle: 'reg', label: 'Régularité des livraisons', def: 'Mois avec au moins une livraison, sur les 12 derniers', score: d.livraisons.length ? (moisActifs / 12) * 100 : null, valeur: `${moisActifs} / 12 mois` },
      // Les livraisons encore en contrôle ne comptent pas comme un échec :
      // composante non mesurable tant qu'aucune n'a été contrôlée.
      { cle: 'qua', label: 'Validation qualité', def: 'Livraisons validées ou payées après contrôle', score: controlees ? (controlees / liv.length) * 100 : null, valeur: controlees ? `${controlees} / ${liv.length} livraisons` : liv.length ? `${qualite.en_attente} en contrôle` : null },
      { cle: 'div', label: 'Diversification', def: 'Produits différents livrés (3 et plus = maximum)', score: liv.length ? Math.min(parProduit.length / 3, 1) * 100 : null, valeur: `${parProduit.length} produit${parProduit.length > 1 ? 's' : ''}` },
      { cle: 'rem', label: 'Remboursement des crédits', def: 'Crédits clôturés soldés sans défaut', score: clotures.length ? (soldesSansDefaut.length / clotures.length) * 100 : null, valeur: clotures.length ? `${soldesSansDefaut.length} / ${clotures.length} soldés` : null },
      { cle: 'ren', label: 'Rentabilité', def: 'Marge des revenus après dépenses de production', score: revenus > 0 && totalDepenses > 0 ? Math.max(0, Math.min(1, (revenus - totalDepenses) / revenus)) * 100 : null, valeur: revenus > 0 && totalDepenses > 0 ? pct(((revenus - totalDepenses) / revenus) * 100) : null },
    ];
    const mesurables = composantes.filter((c) => c.score !== null);
    // Note globale seulement à partir de 3 composantes mesurables : en dessous,
    // une moyenne sur 1 ou 2 critères serait trompeuse.
    const indice = mesurables.length >= 3 ? mesurables.reduce((t, c) => t + c.score, 0) / mesurables.length : null;

    return {
      liv, kgTotal, parProduit, qualite, controlees, revenus, kgValorises, brut, commissions, valorisees,
      mois, moisActifs, superficie, superficieParcelles, totalDepenses, postes, depensesAutresDevises,
      credits, enCours, encoursParDevise, clotures, retardMax, composantes, mesurables, indice,
      commandes: d.commandes.filter((c) => dansPeriode(new Date(c.createdAt))),
    };
  }, [d, periode, profil]);

  const nomComplet = `${profil?.nom || ''} ${profil?.postnom || ''} ${profil?.prenom || ''}`.trim() || 'Membre';
  const initiales = nomComplet.split(' ').filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
  const photo = urlMedia(profil?.extra?.photo_kyc || profil?.photo);

  if (!idMembre) {
    return (
      <View style={{ flex: 1, backgroundColor: UI.bg }}>
        <Title navigation={navigation} title="Statistiques & performance" />
        <Vide icone="person-outline" texte="Aucun membre sélectionné." />
      </View>
    );
  }

  const tonIndice = (v) => (v === null ? 'neutre' : v >= 70 ? 'bon' : v >= 45 ? 'attention' : 'critique');
  const libIndice = (v) => (v === null ? 'Données insuffisantes' : v >= 70 ? 'Bonne performance' : v >= 45 ? 'Performance moyenne' : 'À renforcer');

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Statistiques & performance" subtitle={nomComplet} />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40, width: '100%', maxWidth: 1100, alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={rafraichir} onRefresh={() => { setRafraichir(true); charger(); }} />}
      >
        {/* En-tête membre + période */}
        <Carte>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            {photo ? (
              <Image source={{ uri: photo }} style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: UI.vertPale }} />
            ) : (
              <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.vertFonce }}>{initiales}</Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.b, fontSize: 17, color: UI.ink }} numberOfLines={1}>{nomComplet}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 2 }} numberOfLines={2}>
                {[
                  profil?.carte_qr ? `Carte ${profil.carte_qr}` : null,
                  s ? `${nombre(s.superficie)} ha ${s.superficieParcelles ? 'en parcelles' : 'déclarés'}` : null,
                  profil?.createdAt ? `Membre depuis ${dateCourte(profil.createdAt)}` : null,
                ].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </View>
          <View style={{ height: 1, backgroundColor: UI.line, marginVertical: 14 }} />
          <Text style={{ fontFamily: F.m, fontSize: 12, color: UI.muted, marginBottom: 8 }}>Période analysée</Text>
          <Chips options={options} valeur={periode} onChange={setPeriode} />
        </Carte>

        {chargement || !s ? (
          <View style={{ alignItems: 'center', paddingVertical: 40 }}>
            <ActivityIndicator color={UI.vert} />
            <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted, marginTop: 10 }}>Calcul des indicateurs…</Text>
          </View>
        ) : (
          <>
            {d.erreur ? (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: STATUT.critique.bg, borderRadius: 12, padding: 12, marginBottom: 16 }}>
                <SafeIcon IconComponent={Ionicons} name="alert-circle" size={16} color={STATUT.critique.fg} />
                <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: STATUT.critique.fg }}>Les données n'ont pas pu être chargées. Tirez vers le bas pour réessayer.</Text>
              </View>
            ) : null}

            {/* Indice de performance */}
            <Carte
              titre="Indice de performance"
              sousTitre="Synthèse des composantes mesurables"
              icone="speedometer-outline"
              droite={<Pastille label={libIndice(s.indice)} ton={tonIndice(s.indice)} icone={s.indice === null ? 'remove-circle-outline' : s.indice >= 70 ? 'trending-up' : s.indice >= 45 ? 'remove' : 'trending-down'} />}
            >
              <View style={{ flexDirection: large ? 'row' : 'column', gap: 18 }}>
                <View style={{ alignItems: large ? 'flex-start' : 'center', minWidth: 160 }}>
                  <Text style={{ fontFamily: F.b, fontSize: 44, color: UI.ink, lineHeight: 50 }}>{s.indice === null ? '—' : Math.round(s.indice)}<Text style={{ fontFamily: F.r, fontSize: 16, color: UI.muted }}> / 100</Text></Text>
                  <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 4, textAlign: large ? 'left' : 'center' }}>
                    {s.mesurables.length} composante{s.mesurables.length > 1 ? 's' : ''} sur {s.composantes.length} mesurable{s.mesurables.length > 1 ? 's' : ''}
                    {s.indice === null ? ' · note calculée à partir de 3' : ''}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  {s.composantes.map((c, i) => (
                    <View key={c.cle} style={{ paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: '#F0F3F1' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
                        <Text style={{ flex: 1, fontFamily: F.m, fontSize: 13, color: UI.ink }}>{c.label}</Text>
                        <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>{c.valeur || 'Non mesurable'}</Text>
                        <Text style={{ fontFamily: F.b, fontSize: 13, color: c.score === null ? UI.soft : UI.ink, minWidth: 34, textAlign: 'right' }}>{c.score === null ? '—' : Math.round(c.score)}</Text>
                      </View>
                      {c.score === null ? <View style={{ height: 8, borderRadius: 4, backgroundColor: UI.piste }} /> : <Barre part={c.score} />}
                      <Text style={{ fontFamily: F.r, fontSize: 11, color: UI.soft, marginTop: 4 }}>{c.def}</Text>
                    </View>
                  ))}
                </View>
              </View>
              <Text style={{ fontFamily: F.r, fontSize: 11, color: UI.soft, marginTop: 10 }}>
                Indice indicatif calculé sur les données de la plateforme ; il ne remplace pas l'analyse de la banque.
              </Text>
            </Carte>

            {/* Indicateurs clés */}
            <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink, marginBottom: 10 }}>Indicateurs clés</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
              <Indicateur icone="cube-outline" label="Volume livré" valeur={poids(s.kgTotal)} detail={`${s.liv.length} livraison${s.liv.length > 1 ? 's' : ''} · ${s.parProduit.length} produit${s.parProduit.length > 1 ? 's' : ''}`} />
              <Indicateur
                icone="leaf-outline"
                label="Productivité"
                valeur={s.superficie > 0 ? `${nombre(s.kgTotal / s.superficie, 0)} kg/ha` : null}
                detail={s.superficie > 0 ? `Volume livré ÷ ${nombre(s.superficie)} ha` : 'Superficie non renseignée'}
              />
              <Indicateur
                icone="wallet-outline"
                label="Revenus nets"
                valeur={s.valorisees.length ? montant(s.revenus) : null}
                detail={s.valorisees.length ? `${s.valorisees.length} livraison${s.valorisees.length > 1 ? 's' : ''} valorisée${s.valorisees.length > 1 ? 's' : ''}` : 'Aucune livraison encore valorisée'}
              />
              <Indicateur
                icone="pricetag-outline"
                label="Prix moyen obtenu"
                valeur={s.kgValorises > 0 ? `${nombre(s.revenus / s.kgValorises, 0)} CDF/kg` : null}
                detail={s.kgValorises > 0 ? 'Net producteur, après commissions' : 'Prix fixé au contrôle qualité'}
              />
              <Indicateur
                icone="shield-checkmark-outline"
                label="Validation qualité"
                valeur={s.controlees ? pct((s.controlees / s.liv.length) * 100) : null}
                detail={s.liv.length ? `${s.qualite.en_attente} en contrôle · ${s.controlees} validée${s.controlees > 1 ? 's' : ''}` : 'Aucune livraison'}
              />
              <Indicateur icone="calendar-outline" label="Régularité" valeur={`${s.moisActifs} / 12 mois`} detail="Mois actifs sur les 12 derniers" />
              <Indicateur
                icone="trending-up-outline"
                label="Marge de production"
                valeur={s.revenus > 0 || s.totalDepenses > 0 ? montant(s.revenus - s.totalDepenses) : null}
                detail={`Revenus ${montant(s.revenus)} − dépenses ${montant(s.totalDepenses)}`}
              />
              <Indicateur
                icone="card-outline"
                label="Encours de crédit"
                valeur={s.enCours.length ? Object.entries(s.encoursParDevise).map(([k, v]) => montant(v, k)).join(' + ') : '0'}
                detail={`${s.credits.length} demande${s.credits.length > 1 ? 's' : ''} · retard max ${s.retardMax} j`}
              />
            </View>

            {/* Tendance mensuelle */}
            <Carte titre="Livraisons mois par mois" sousTitre="Volume livré sur les 12 derniers mois" icone="bar-chart-outline" droite={<Text style={{ fontFamily: F.m, fontSize: 12, color: UI.muted }}>{poids(s.mois.reduce((t, m) => t + m.kg, 0))}</Text>}>
              {s.mois.some((m) => m.kg > 0) ? <HistogrammeMensuel mois={s.mois} /> : <Vide icone="bar-chart-outline" texte="Aucune livraison sur les 12 derniers mois." />}
            </Carte>

            <View style={{ flexDirection: large ? 'row' : 'column', gap: large ? 16 : 0, alignItems: 'flex-start' }}>
              {/* Production par produit */}
              <Carte titre="Production par produit" sousTitre="Part du volume livré sur la période" icone="nutrition-outline" style={{ flex: 1, alignSelf: 'stretch' }}>
                {s.parProduit.length ? s.parProduit.map((p) => (
                  <LigneBarre
                    key={p.nom}
                    label={p.nom}
                    valeur={poids(p.kg)}
                    sous={pct(s.kgTotal ? (p.kg / s.kgTotal) * 100 : 0)}
                    part={s.kgTotal ? (p.kg / s.kgTotal) * 100 : 0}
                  />
                )) : <Vide icone="nutrition-outline" texte="Aucune livraison sur cette période." />}
                {s.parProduit.length ? (
                  <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 6 }}>
                    Produit principal : {s.parProduit[0].nom} ({pct(s.kgTotal ? (s.parProduit[0].kg / s.kgTotal) * 100 : 0)} du volume)
                  </Text>
                ) : null}
              </Carte>

              {/* Qualité & paiement */}
              <Carte titre="Qualité et paiement" sousTitre="Où en sont les livraisons" icone="shield-checkmark-outline" style={{ flex: 1, alignSelf: 'stretch' }}>
                {s.liv.length ? (
                  <>
                    {['en_attente', 'validee', 'payee'].map((k) => (
                      <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
                        <View style={{ width: 150 }}><Pastille label={QUALITE[k].label} ton={QUALITE[k].ton} icone={QUALITE[k].icone} /></View>
                        <View style={{ flex: 1 }}><Barre part={(s.qualite[k] / s.liv.length) * 100} couleur={STATUT[QUALITE[k].ton].fg} /></View>
                        <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink, minWidth: 24, textAlign: 'right' }}>{s.qualite[k]}</Text>
                      </View>
                    ))}
                    <View style={{ height: 1, backgroundColor: UI.line, marginVertical: 10 }} />
                    {[
                      ['Valeur brute des livraisons valorisées', s.valorisees.length ? montant(s.brut) : 'Pas encore valorisées'],
                      ['Commissions (plateforme + coopérative)', s.valorisees.length ? montant(s.commissions) : '—'],
                      ['Net versé ou à verser au producteur', s.valorisees.length ? montant(s.revenus) : '—'],
                    ].map(([l, v]) => (
                      <View key={l} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 5 }}>
                        <Text style={{ flex: 1, fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>{l}</Text>
                        <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink }}>{v}</Text>
                      </View>
                    ))}
                  </>
                ) : <Vide icone="shield-outline" texte="Aucune livraison sur cette période." />}
              </Carte>
            </View>

            {/* Économie de l'exploitation */}
            <Carte titre="Dépenses de production" sousTitre="Coûts déclarés par poste" icone="receipt-outline" droite={<Text style={{ fontFamily: F.b, fontSize: 14, color: UI.ink }}>{montant(s.totalDepenses)}</Text>}>
              {s.postes.length ? s.postes.map((p) => (
                <LigneBarre key={p.k} label={p.label} valeur={montant(p.v)} sous={pct(s.totalDepenses ? (p.v / s.totalDepenses) * 100 : 0)} part={s.totalDepenses ? (p.v / s.totalDepenses) * 100 : 0} />
              )) : <Vide icone="receipt-outline" texte="Aucune dépense de production déclarée sur cette période." />}
              {s.depensesAutresDevises > 0 ? (
                <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 6 }}>{s.depensesAutresDevises} dépense(s) en devise étrangère non incluse(s) dans le total CDF.</Text>
              ) : null}
              {s.superficie > 0 && s.totalDepenses > 0 ? (
                <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 6 }}>Coût de production : {montant(s.totalDepenses / s.superficie)} par hectare.</Text>
              ) : null}
            </Carte>

            {/* Crédits */}
            <Carte titre="Historique de crédit" sousTitre="Demandes et remboursements" icone="card-outline" droite={<Text style={{ fontFamily: F.m, fontSize: 12, color: UI.muted }}>{s.credits.length} demande{s.credits.length > 1 ? 's' : ''}</Text>}>
              {s.credits.length ? s.credits.slice().sort((a, b) => b.id - a.id).map((c, i) => {
                const st = CREDIT[c.status] || CREDIT[0];
                const remb = c.statut_remboursement === 'solde' ? { label: 'Soldé', ton: 'bon' } : c.statut_remboursement === 'defaut' ? { label: 'En défaut', ton: 'critique' } : c.statut_remboursement === 'en_cours' ? { label: 'En remboursement', ton: 'info' } : null;
                return (
                  <View key={c.id} style={{ paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: '#F0F3F1' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Text style={{ flex: 1, fontFamily: F.b, fontSize: 14, color: UI.ink }}>{montant(c.montant, String(c.currency || 'CDF').toUpperCase())}</Text>
                      <Pastille label={st.label} ton={st.ton} />
                      {remb ? <Pastille label={remb.label} ton={remb.ton} /> : null}
                    </View>
                    <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 4 }} numberOfLines={2}>{c.motif || 'Motif non renseigné'}</Text>
                    <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, marginTop: 2 }}>
                      {[dateCourte(c.created_at || c.createdat), c.periode_remboursement ? `${c.periode_remboursement} mois` : null, c.campagne ? `Saison ${c.campagne} ${c.annee || ''}` : null, c.retard_max_jours ? `retard max ${c.retard_max_jours} j` : null].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                );
              }) : <Vide icone="card-outline" texte="Aucune demande de crédit pour ce membre." />}
            </Carte>

            {/* Livraisons détaillées */}
            <Carte titre="Livraisons détaillées" sousTitre={`${s.liv.length} livraison${s.liv.length > 1 ? 's' : ''} sur la période`} icone="list-outline">
              {s.liv.length ? s.liv.slice().sort((a, b) => dateLivraison(b) - dateLivraison(a)).map((r, i) => {
                const q = QUALITE[r.statut_validation_kivugreen] || QUALITE.en_attente;
                const unite = r.__tbl_ecom_unitesmesure?.unity || 'kg';
                return (
                  <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: '#F0F3F1' }}>
                    <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
                      <SafeIcon IconComponent={Ionicons} name="leaf-outline" size={17} color={UI.vert} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink }} numberOfLines={1}>{r.__tbl_ecom_produit?.produit || 'Produit'}</Text>
                      <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 2 }} numberOfLines={1}>
                        {[dateCourte(dateLivraison(r)), r.__tbl_ecom_category?.category].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.ink }}>{nombre(r.qte, 2)} {unite}</Text>
                      {r.montant_net_producteur !== null && r.montant_net_producteur !== undefined
                        ? <Text style={{ fontFamily: F.m, fontSize: 11.5, color: UI.vertFonce }}>{montant(r.montant_net_producteur)}</Text>
                        : <Pastille label={q.label} ton={q.ton} icone={q.icone} />}
                    </View>
                  </View>
                );
              }) : <Vide icone="list-outline" texte="Aucune livraison sur cette période." />}
            </Carte>

            {/* Commandes marketplace (achats du membre) */}
            <Carte titre="Commandes payées" sousTitre="Achats du membre sur la marketplace" icone="cart-outline" droite={<Text style={{ fontFamily: F.m, fontSize: 12, color: UI.muted }}>{s.commandes.length}</Text>}>
              {s.commandes.length ? s.commandes.map((c, i) => (
                <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: '#F0F3F1' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink }} numberOfLines={1}>{c.__tbl_ecom_produit?.produit || 'Produit'}</Text>
                    <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 2 }}>{dateCourte(c.createdAt)} · {nombre(c.qte, 2)} {c.__tbl_ecom_unitesmesure?.unity || ''}</Text>
                  </View>
                  <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }}>{montant(c.prix_total, String(c.currency || 'CDF').toUpperCase())}</Text>
                </View>
              )) : <Vide icone="cart-outline" texte="Aucune commande payée sur cette période." />}
            </Carte>
          </>
        )}
      </ScrollView>
    </View>
  );
};

export default MemberDetailedStats;
