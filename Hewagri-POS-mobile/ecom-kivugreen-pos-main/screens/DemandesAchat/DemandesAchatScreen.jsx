import * as React from 'react';
import { View, Text, TextInput, Pressable, FlatList, ScrollView, Modal, Platform, ActivityIndicator, RefreshControl, KeyboardAvoidingView, useWindowDimensions } from 'react-native';
import { Title } from '../../components/Title/Title';
import { onRunExternalRQST } from '../../services/communications';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import { UI, F, ombre, STATUT, Pastille, nombre } from '../PreparationsCommande/PreparationsCommandeScreen';

/**
 * Demandes d'achat des clients (appels d'offres) : toutes les coopératives
 * voient les demandes ouvertes, sont prévenues par WhatsApp / SMS, et peuvent
 * répondre par une offre (quantité, prix unitaire, délai, message).
 * Backend : controller.demandesachat.ts (routes /demandesachat/pos/*).
 */

const FILTRES = [
  { id: 'ouvertes', label: 'Ouvertes' },
  { id: 'nouvelles', label: 'Nouvelles' },
  { id: 'mes_offres', label: 'Mes offres' },
  { id: 'gagnees', label: 'Gagnées' },
  { id: 'closes', label: 'Closes' },
];
const PLURIELS = { tonne: 'tonnes', sac: 'sacs', caisse: 'caisses', 'pièce': 'pièces', litre: 'litres', 'régime': 'régimes' };
const qte = (q, u) => `${nombre(q, 2)} ${Number(q) > 1 ? PLURIELS[u] || u : u}`;
const argent = (n, d) => `${nombre(n, 2)} ${d}`;
const normaliser = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const num = (v) => Number(String(v || '').replace(/\s/g, '').replace(',', '.'));
const dateCourte = (d) => { const x = new Date(d); return isNaN(x.getTime()) ? '—' : x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }); };

const restant = (limite) => {
  const ms = new Date(limite).getTime() - Date.now();
  if (ms <= 0) return { texte: 'Fermée', ton: 'neutre' };
  const h = Math.floor(ms / 3600000);
  if (h < 24) return { texte: `Plus que ${Math.max(1, h)} h`, ton: 'critique' };
  const j = Math.ceil(ms / 86400000);
  return { texte: `${j} jour${j > 1 ? 's' : ''} restant${j > 1 ? 's' : ''}`, ton: j <= 2 ? 'attention' : 'info' };
};

const ETAT_OFFRE = {
  envoyee: { label: 'Offre envoyée', ton: 'info', icone: 'paper-plane-outline' },
  retenue: { label: 'Offre retenue', ton: 'bon', icone: 'trophy-outline' },
  non_retenue: { label: 'Non retenue', ton: 'neutre', icone: 'close-circle-outline' },
  retiree: { label: 'Offre retirée', ton: 'neutre', icone: 'arrow-undo-outline' },
};

const Kpi = ({ icone, label, valeur, detail, ton, onPress, actif }) => (
  <Pressable onPress={onPress} style={({ pressed }) => ({ flexGrow: 1, flexBasis: '45%', minWidth: 140, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: actif ? 2 : 1, borderColor: actif ? UI.vert : UI.line, padding: actif ? 13 : 14, opacity: pressed ? 0.9 : 1, ...ombre })}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: ton ? STATUT[ton].bg : UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
        <SafeIcon IconComponent={Ionicons} name={icone} size={16} color={ton ? STATUT[ton].fg : UI.vert} />
      </View>
      <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: UI.muted }} numberOfLines={1}>{label}</Text>
    </View>
    <Text style={{ fontFamily: F.b, fontSize: 22, color: UI.ink, marginTop: 8 }}>{valeur}</Text>
    {detail ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 2 }} numberOfLines={1}>{detail}</Text> : null}
  </Pressable>
);

const Ligne = ({ icone, children }) => (
  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
    <View style={{ paddingTop: 1 }}><SafeIcon IconComponent={Ionicons} name={icone} size={14} color={UI.muted} /></View>
    <Text style={{ flex: 1, fontFamily: F.r, fontSize: 12.5, lineHeight: 17, color: UI.ink }}>{children}</Text>
  </View>
);

const Bloc = ({ label, valeur, suffixe }) => (
  <View style={{ flex: 1, minWidth: 0, backgroundColor: UI.piste, borderRadius: 12, padding: 10 }}>
    <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>{label}</Text>
    <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink, marginTop: 2 }} numberOfLines={1}>
      {valeur}{suffixe ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{suffixe}</Text> : null}
    </Text>
  </View>
);

const CarteDemande = ({ d, refs, onOffre }) => {
  const u = refs.unites?.[d.unite] || d.unite;
  const r = restant(d.date_limite);
  const mo = d.ma_offre;
  const etat = mo ? ETAT_OFFRE[mo.statut] : null;
  const ouverte = d.statut === 'ouverte';
  const modifier = mo?.statut === 'envoyee';
  const paiement = `${refs.conditions_paiement?.[d.conditions_paiement] || ''}${d.acompte_pct ? ` (${d.acompte_pct} %)` : ''}${d.delai_paiement_jours ? ` (${d.delai_paiement_jours} j)` : ''}`;
  return (
    <View style={{ flex: 1, minWidth: 0, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: d.nouvelle ? 2 : 1, borderColor: d.nouvelle ? '#F2B66D' : mo?.statut === 'retenue' ? '#9AD8B5' : UI.line, padding: d.nouvelle ? 15 : 16, ...ombre }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
          <SafeIcon IconComponent={Ionicons} name="basket-outline" size={20} color={UI.vert} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink }} numberOfLines={2}>{d.produit}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 2 }} numberOfLines={1}>{d.reference} · {d.client?.nom || 'Client'} · {dateCourte(d.createdAt)}</Text>
        </View>
        {d.nouvelle ? <Pastille label="Nouvelle" ton="attention" icone="sparkles-outline" /> : null}
      </View>

      <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
        <Bloc label="Quantité" valeur={qte(d.quantite, u)} />
        <Bloc label="Prix proposé" valeur={argent(d.prix_unitaire, d.devise)} suffixe={` /${u}`} />
      </View>
      <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.muted, marginTop: 8 }}>Budget du client : <Text style={{ fontFamily: F.b, color: UI.ink }}>{argent(d.quantite * d.prix_unitaire, d.devise)}</Text></Text>

      <View style={{ gap: 6, marginTop: 12 }}>
        <Ligne icone="navigate-outline">{refs.conditions_livraison?.[d.conditions_livraison]} · {d.lieu_livraison}{d.date_livraison ? ` · vers le ${dateCourte(d.date_livraison)}` : ''}</Ligne>
        <Ligne icone="wallet-outline">{paiement} · {(d.modes_paiement || []).map((m) => refs.modes_paiement?.[m]).filter(Boolean).join(', ')}</Ligne>
        {d.description ? <Ligne icone="document-text-outline">{d.description}</Ligne> : null}
        {mo?.statut === 'retenue' && d.client?.telephone ? <Ligne icone="call-outline">{d.client.nom} · {d.client.telephone}{d.client.adresse ? ` · ${d.client.adresse}` : ''}</Ligne> : null}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
        {ouverte ? <Pastille label={r.texte} ton={r.ton} icone="time-outline" /> : <Pastille label={d.statut === 'attribuee' ? 'Attribuée' : d.statut === 'annulee' ? 'Annulée' : 'Fermée'} icone="lock-closed-outline" />}
        <Pastille label={`${d.nb_offres} offre${d.nb_offres > 1 ? 's' : ''}`} icone="people-outline" />
        {etat ? <Pastille label={etat.label} ton={etat.ton} icone={etat.icone} /> : null}
      </View>

      {mo && mo.statut !== 'retiree' ? (
        <View style={{ marginTop: 12, padding: 10, borderRadius: 12, backgroundColor: mo.statut === 'retenue' ? STATUT.bon.bg : UI.piste }}>
          <Text style={{ fontFamily: F.m, fontSize: 12.5, color: mo.statut === 'retenue' ? STATUT.bon.fg : UI.ink }}>
            Votre offre : {qte(mo.quantite, u)} à {argent(mo.prix_unitaire, d.devise)}/{u} · livraison sous {mo.delai_livraison_jours} j
          </Text>
          {mo.statut === 'retenue' ? <Text style={{ fontFamily: F.r, fontSize: 12, color: STATUT.bon.fg, marginTop: 3 }}>Le client a choisi votre offre : contactez-le pour organiser la livraison et le paiement.</Text> : null}
        </View>
      ) : null}

      {ouverte ? (
        <Pressable onPress={() => onOffre(d)} style={({ pressed }) => ({ marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 11, borderRadius: 12, backgroundColor: modifier ? UI.blanc : UI.vert, borderWidth: 1, borderColor: UI.vert, opacity: pressed ? 0.85 : 1 })}>
          <SafeIcon IconComponent={Ionicons} name={modifier ? 'create-outline' : 'paper-plane-outline'} size={16} color={modifier ? UI.vert : UI.blanc} />
          <Text style={{ fontFamily: F.b, fontSize: 13.5, color: modifier ? UI.vert : UI.blanc }}>{modifier ? 'Modifier mon offre' : 'Faire une offre'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
};

const Champ = ({ label, suffixe, aide, ...props }) => (
  <View style={{ flexGrow: 1, flexBasis: 200, minWidth: 0 }}>
    <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink, marginBottom: 6 }}>{label}</Text>
    <View style={{ flexDirection: 'row', alignItems: props.multiline ? 'flex-start' : 'center', borderWidth: 1, borderColor: UI.champ, borderRadius: 12, backgroundColor: UI.blanc }}>
      <TextInput placeholderTextColor={UI.soft} {...props}
        style={{ flex: 1, minWidth: 0, paddingVertical: 11, paddingHorizontal: 12, fontFamily: F.r, fontSize: 14, color: UI.ink, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}), ...(props.multiline ? { minHeight: 70, textAlignVertical: 'top' } : {}) }} />
      {suffixe ? <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.muted, paddingHorizontal: 12 }}>{suffixe}</Text> : null}
    </View>
    {aide ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 4 }}>{aide}</Text> : null}
  </View>
);

const FenetreOffre = ({ d, refs, onFermer, onEnvoyee }) => {
  const mo = d?.ma_offre?.statut === 'envoyee' ? d.ma_offre : null;
  const [quantite, setQuantite] = React.useState('');
  const [prix, setPrix] = React.useState('');
  const [delai, setDelai] = React.useState('7');
  const [message, setMessage] = React.useState('');
  const [envoi, setEnvoi] = React.useState(false);
  const [erreur, setErreur] = React.useState(null);

  React.useEffect(() => {
    if (!d) return;
    setQuantite(String(mo ? mo.quantite : d.quantite));
    setPrix(String(mo ? mo.prix_unitaire : d.prix_unitaire));
    setDelai(String(mo ? mo.delai_livraison_jours : 7));
    setMessage(mo?.message || '');
    setErreur(null);
  }, [d]);

  if (!d) return null;
  const u = refs.unites?.[d.unite] || d.unite;
  const total = num(quantite) * num(prix);
  const ecart = d.prix_unitaire > 0 && num(prix) > 0 ? Math.round(((num(prix) - d.prix_unitaire) / d.prix_unitaire) * 100) : 0;

  const appeler = (method) => {
    if (method === 'PUT') {
      if (!(num(quantite) > 0)) return setErreur('Indiquez la quantité que vous pouvez fournir.');
      if (num(quantite) > d.quantite) return setErreur(`Au plus ${qte(d.quantite, u)} (quantité demandée).`);
      if (!(num(prix) > 0)) return setErreur('Indiquez votre prix unitaire.');
      if (!(num(delai) >= 1)) return setErreur('Indiquez le délai de livraison en jours.');
    }
    setEnvoi(true); setErreur(null);
    onRunExternalRQST({
      method, url: `/demandesachat/pos/demande/${d.id}/offre`,
      data: method === 'PUT' ? { quantite: num(quantite), prix_unitaire: num(prix), delai_livraison_jours: Math.round(num(delai)), message } : undefined,
    }, (err, done) => {
      setEnvoi(false);
      if (done && (done.status === 200 || done.status === 201)) return onEnvoyee(method === 'PUT' ? (mo ? 'Offre modifiée.' : 'Offre envoyée : le client est prévenu.') : 'Offre retirée.');
      const m = err?.data?.data;
      setErreur(typeof m === 'string' ? m : err?.isNetworkError ? 'Pas de connexion. Réessayez.' : "L'offre n'a pas pu être envoyée.");
    });
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onFermer}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: 'rgba(16,40,28,0.45)', justifyContent: 'flex-end', alignItems: 'center' }}>
        <View style={{ width: '100%', maxWidth: 560, maxHeight: '92%', backgroundColor: UI.bg, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, backgroundColor: UI.blanc, borderBottomWidth: 1, borderBottomColor: UI.line }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: F.b, fontSize: 16, color: UI.ink }}>{mo ? 'Modifier mon offre' : 'Faire une offre'}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 2 }} numberOfLines={1}>{d.reference} · {qte(d.quantite, u)} de {d.produit}</Text>
            </View>
            <Pressable onPress={onFermer} hitSlop={10} accessibilityLabel="Fermer"><SafeIcon IconComponent={Ionicons} name="close" size={22} color={UI.muted} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, backgroundColor: STATUT.info.bg }}>
              <SafeIcon IconComponent={Ionicons} name="information-circle-outline" size={16} color={STATUT.info.fg} />
              <Text style={{ flex: 1, fontFamily: F.r, fontSize: 12.5, color: STATUT.info.fg }}>
                Le client propose {argent(d.prix_unitaire, d.devise)}/{u}. Paiement : {String(refs.conditions_paiement?.[d.conditions_paiement] || '').toLowerCase()}.
              </Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              <Champ label="Quantité que vous fournissez" value={quantite} onChangeText={(t) => setQuantite(t.replace(/[^\d.,]/g, ''))} keyboardType="decimal-pad" suffixe={u} aide={`Demandé : ${qte(d.quantite, u)}`} />
              <Champ label="Votre prix unitaire" value={prix} onChangeText={(t) => setPrix(t.replace(/[^\d.,]/g, ''))} keyboardType="decimal-pad" suffixe={`${d.devise}/${u}`}
                aide={num(prix) > 0 ? (ecart === 0 ? 'Le prix du client' : `${ecart > 0 ? '+' : ''}${ecart} % par rapport au prix du client`) : null} />
            </View>
            <Champ label="Délai de livraison" value={delai} onChangeText={(t) => setDelai(t.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" suffixe="jours" />
            <Champ label="Message au client (facultatif)" value={message} onChangeText={setMessage} maxLength={500} multiline placeholder="Qualité, variété, emballage, conditions…" />

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, borderRadius: 14, backgroundColor: UI.blanc, borderWidth: 1, borderColor: UI.line }}>
              <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.muted }}>Montant de votre offre</Text>
              <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink }}>{total > 0 ? argent(total, d.devise) : '—'}</Text>
            </View>

            {erreur ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, backgroundColor: STATUT.critique.bg }}>
                <SafeIcon IconComponent={Ionicons} name="alert-circle-outline" size={16} color={STATUT.critique.fg} />
                <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: STATUT.critique.fg }}>{erreur}</Text>
              </View>
            ) : null}

            <Pressable disabled={envoi} onPress={() => appeler('PUT')} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 14, backgroundColor: UI.vert, opacity: envoi ? 0.6 : pressed ? 0.85 : 1 })}>
              {envoi ? <ActivityIndicator color={UI.blanc} /> : <SafeIcon IconComponent={Ionicons} name="paper-plane" size={16} color={UI.blanc} />}
              <Text style={{ fontFamily: F.b, fontSize: 14.5, color: UI.blanc }}>{mo ? 'Enregistrer les modifications' : "Envoyer l'offre au client"}</Text>
            </Pressable>
            {mo ? (
              <Pressable disabled={envoi} onPress={() => appeler('DELETE')} style={{ alignItems: 'center', paddingVertical: 8 }}>
                <Text style={{ fontFamily: F.m, fontSize: 13, color: STATUT.critique.fg }}>Retirer mon offre</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export const DemandesAchatScreen = ({ navigation }) => {
  const { width } = useWindowDimensions();
  const colonnes = width >= 1100 ? 3 : width >= 720 ? 2 : 1;
  const [rows, setRows] = React.useState([]);
  const [refs, setRefs] = React.useState({});
  const [synthese, setSynthese] = React.useState({});
  const [chargement, setChargement] = React.useState(true);
  const [erreur, setErreur] = React.useState(null);
  const [filtre, setFiltre] = React.useState('ouvertes');
  const [recherche, setRecherche] = React.useState('');
  const [enCours, setEnCours] = React.useState(null);
  const [info, setInfo] = React.useState(null);
  const premier = React.useRef(true);

  const charger = React.useCallback(() => {
    setChargement(true);
    onRunExternalRQST({ method: 'GET', url: '/demandesachat/pos/list' }, (err, done) => {
      setChargement(false);
      if (done && done.status === 200) {
        const d = done.data || {};
        setRows(d.rows || []);
        setSynthese(d.synthese || {});
        setRefs({ unites: d.unites, conditions_livraison: d.conditions_livraison, conditions_paiement: d.conditions_paiement, modes_paiement: d.modes_paiement });
        setErreur(null);
        // Première ouverture avec des nouveautés : on les montre d'abord.
        if (premier.current && d.synthese?.nouvelles) setFiltre('nouvelles');
        premier.current = false;
        // Les demandes affichées ne comptent plus comme « nouvelles » sur l'accueil.
        onRunExternalRQST({ method: 'PUT', url: '/demandesachat/pos/vues' }, () => { });
      } else {
        const m = err?.data?.data;
        setErreur(typeof m === 'string' ? m : "Impossible de charger les demandes d'achat. Vérifiez la connexion.");
      }
    });
  }, []);

  React.useEffect(() => {
    charger();
    const off = navigation.addListener?.('focus', charger);
    return off;
  }, [charger, navigation]);

  const visibles = React.useMemo(() => {
    const q = normaliser(recherche);
    return rows.filter((r) => {
      if (filtre === 'ouvertes' && r.statut !== 'ouverte') return false;
      if (filtre === 'nouvelles' && !r.nouvelle) return false;
      if (filtre === 'mes_offres' && !(r.ma_offre && r.ma_offre.statut !== 'retiree')) return false;
      if (filtre === 'gagnees' && r.ma_offre?.statut !== 'retenue') return false;
      if (filtre === 'closes' && r.statut === 'ouverte') return false;
      if (!q) return true;
      return normaliser([r.produit, r.reference, r.lieu_livraison, r.description].join(' ')).includes(q);
    });
  }, [rows, filtre, recherche]);

  const lignes = React.useMemo(() => {
    const l = [];
    for (let i = 0; i < visibles.length; i += colonnes) l.push(visibles.slice(i, i + colonnes));
    return l;
  }, [visibles, colonnes]);

  const compte = {
    ouvertes: synthese.ouvertes || 0,
    nouvelles: synthese.nouvelles || 0,
    mes_offres: rows.filter((r) => r.ma_offre && r.ma_offre.statut !== 'retiree').length,
    gagnees: synthese.gagnees || 0,
    closes: rows.filter((r) => r.statut !== 'ouverte').length,
  };

  const entete = (
    <View style={{ gap: 14, paddingBottom: 12 }}>
      <View>
        <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink }}>Demandes d'achat des clients</Text>
        <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 3 }}>
          Des acheteurs cherchent des produits : faites votre offre avant la date limite. Le client compare et choisit.
        </Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Kpi icone="megaphone-outline" label="Ouvertes" valeur={nombre(compte.ouvertes)} detail="Acceptent des offres" onPress={() => setFiltre('ouvertes')} actif={filtre === 'ouvertes'} />
        <Kpi icone="sparkles-outline" label="Nouvelles" valeur={nombre(compte.nouvelles)} detail="Sans réponse de votre part" ton={compte.nouvelles ? 'attention' : undefined} onPress={() => setFiltre('nouvelles')} actif={filtre === 'nouvelles'} />
        <Kpi icone="paper-plane-outline" label="Mes offres" valeur={nombre(synthese.mes_offres || 0)} detail="En attente du client" ton="info" onPress={() => setFiltre('mes_offres')} actif={filtre === 'mes_offres'} />
        <Kpi icone="trophy-outline" label="Gagnées" valeur={nombre(compte.gagnees)} detail="Offres retenues" ton={compte.gagnees ? 'bon' : undefined} onPress={() => setFiltre('gagnees')} actif={filtre === 'gagnees'} />
      </View>

      <View style={{ backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, padding: 12, gap: 12, ...ombre }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingHorizontal: 12 }}>
          <SafeIcon IconComponent={Ionicons} name="search-outline" size={16} color={UI.muted} />
          <TextInput value={recherche} onChangeText={setRecherche} placeholder="Produit, référence ou ville…" placeholderTextColor={UI.soft}
            style={{ flex: 1, paddingVertical: 10, fontFamily: F.r, fontSize: 13, color: UI.ink, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) }} />
          {recherche ? <Pressable onPress={() => setRecherche('')}><SafeIcon IconComponent={Ionicons} name="close-circle" size={16} color={UI.soft} /></Pressable> : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTRES.map((f) => {
            const actif = filtre === f.id;
            return (
              <Pressable key={f.id} onPress={() => setFiltre(f.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: actif ? UI.vert : UI.champ, backgroundColor: actif ? UI.vert : UI.blanc }}>
                <Text style={{ fontFamily: F.m, fontSize: 12.5, color: actif ? UI.blanc : UI.ink }}>{f.label}</Text>
                <View style={{ minWidth: 20, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, backgroundColor: actif ? 'rgba(255,255,255,0.22)' : UI.piste, alignItems: 'center' }}>
                  <Text style={{ fontFamily: F.b, fontSize: 11, color: actif ? UI.blanc : UI.muted }}>{compte[f.id]}</Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {info ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, backgroundColor: STATUT.bon.bg }}>
          <SafeIcon IconComponent={Ionicons} name="checkmark-circle-outline" size={16} color={STATUT.bon.fg} />
          <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: STATUT.bon.fg }}>{info}</Text>
          <Pressable onPress={() => setInfo(null)}><SafeIcon IconComponent={Ionicons} name="close" size={16} color={STATUT.bon.fg} /></Pressable>
        </View>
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
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 24, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line }}>
      <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
        <SafeIcon IconComponent={Ionicons} name={recherche ? 'search-outline' : 'file-tray-outline'} size={24} color={UI.vert} />
      </View>
      <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink, marginTop: 12 }}>{recherche ? 'Aucun résultat' : 'Aucune demande ici'}</Text>
      <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 4, textAlign: 'center' }}>
        {recherche ? 'Essayez un autre produit ou une autre ville.' : filtre === 'ouvertes' || filtre === 'nouvelles' ? 'Vous serez prévenu par WhatsApp ou SMS dès qu’un client publie une demande.' : 'Rien dans cette catégorie pour le moment.'}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Demandes d'achat" />
      <FlatList
        data={lignes}
        keyExtractor={(l) => l.map((r) => r.id).join('|')}
        contentContainerStyle={{ padding: 16, paddingBottom: 40, width: '100%', maxWidth: 1200, alignSelf: 'center' }}
        ListHeaderComponent={entete}
        ListEmptyComponent={vide}
        refreshControl={<RefreshControl refreshing={chargement && rows.length > 0} onRefresh={charger} colors={[UI.vert]} />}
        renderItem={({ item: ligne }) => (
          <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
            {ligne.map((d) => <CarteDemande key={d.id} d={d} refs={refs} onOffre={setEnCours} />)}
            {Array.from({ length: colonnes - ligne.length }).map((_, i) => <View key={`v${i}`} style={{ flex: 1 }} />)}
          </View>
        )}
      />
      <FenetreOffre d={enCours} refs={refs} onFermer={() => setEnCours(null)} onEnvoyee={(m) => { setEnCours(null); setInfo(m); charger(); }} />
    </View>
  );
};
