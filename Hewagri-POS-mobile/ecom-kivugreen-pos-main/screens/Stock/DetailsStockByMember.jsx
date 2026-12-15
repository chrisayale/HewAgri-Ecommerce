import * as React from 'react'
import { Text, View, ScrollView, Pressable, PermissionsAndroid, Platform, ActivityIndicator } from 'react-native'
import { Title } from '../../components/Title/Title'
import { SafeIcon, Ionicons } from '../../components/Icon/Icon'
import PosPrinter from 'react-native-pos-printer';
import { appname } from '../../assets/configs/configs'
import BleManager from 'react-native-ble-manager';

// ---------------------------------------------------------------------------
// Détail d'une livraison (ouvert depuis l'historique) + impression du reçu.
// Toutes les valeurs viennent de la ligne d'historique (route.params.item).
// ---------------------------------------------------------------------------
const UI = { bg: '#F3F6F4', vert: '#048343', vertPale: '#E9F6EF', ink: '#17251D', muted: '#5F6B66', soft: '#8A968F', line: '#E3EAE6', blanc: '#FFFFFF', piste: '#EDF2EF' };
const F = { r: 'mons-a', m: 'mons-m', b: 'mons' };
const ombre = Platform.OS === 'web' ? { boxShadow: '0 1px 2px rgba(16,40,28,0.05), 0 4px 14px rgba(16,40,28,0.04)' } : { elevation: 1 };
const STATUT = {
  bon: { fg: '#067647', bg: '#E7F6EC' },
  attention: { fg: '#B54708', bg: '#FEF3E2' },
  critique: { fg: '#B42318', bg: '#FDECEA' },
  info: { fg: '#1D4E89', bg: '#E6F0FA' },
};
const ETATS = {
  en_attente: { label: 'En contrôle qualité', ton: 'attention', icone: 'time-outline' },
  validee: { label: 'Validée · paiement en attente', ton: 'info', icone: 'checkmark-circle-outline' },
  payee: { label: 'Payée', ton: 'bon', icone: 'cash-outline' },
};

const nombre = (n, dec = 0) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: dec });
const montant = (n, devise = 'CDF') => `${nombre(n)} ${devise}`;
const poids = (kg) => (Math.abs(kg) >= 1000 ? `${nombre(kg / 1000, 1)} t` : `${nombre(kg)} kg`);
const dateLongue = (d) => { const x = d instanceof Date ? d : new Date(d); return d && !isNaN(x.getTime()) ? x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) : null; };
const dateLivraison = (r) => {
  const m = String(r?.date_production || '').match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  return m ? new Date(+m[3], +m[2] - 1, +m[1]) : new Date(r?.createdAt);
};

const Carte = ({ titre, icone, children }) => (
  <View style={{ backgroundColor: UI.blanc, borderRadius: 18, borderWidth: 1, borderColor: UI.line, padding: 18, marginBottom: 16, ...ombre }}>
    {titre ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
          <SafeIcon IconComponent={Ionicons} name={icone} size={16} color={UI.vert} />
        </View>
        <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink }}>{titre}</Text>
      </View>
    ) : null}
    {children}
  </View>
);

const Ligne = ({ label, valeur, fort, icone }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: fort ? 1 : 0, borderTopColor: UI.line }}>
    {icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={15} color={UI.muted} /> : null}
    <Text style={{ flex: 1, fontFamily: fort ? F.m : F.r, fontSize: 13, color: fort ? UI.ink : UI.muted }}>{label}</Text>
    <Text style={{ fontFamily: fort ? F.b : F.m, fontSize: fort ? 15 : 13, color: valeur ? UI.ink : UI.soft, textAlign: 'right', flexShrink: 1 }}>{valeur || 'Non renseigné'}</Text>
  </View>
);

// Étape du suivi (livrée → contrôle qualité → payée).
const Etape = ({ fait, label, detail, dernier }) => (
  <View style={{ flexDirection: 'row', gap: 12 }}>
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: fait ? UI.vert : UI.piste, borderWidth: fait ? 0 : 1.5, borderColor: UI.line }}>
        <SafeIcon IconComponent={Ionicons} name={fait ? 'checkmark' : 'ellipse-outline'} size={fait ? 14 : 8} color={fait ? '#FFFFFF' : UI.soft} />
      </View>
      {!dernier ? <View style={{ width: 2, flex: 1, minHeight: 22, backgroundColor: fait ? UI.vert : UI.line, marginVertical: 2 }} /> : null}
    </View>
    <View style={{ flex: 1, paddingBottom: dernier ? 0 : 14 }}>
      <Text style={{ fontFamily: fait ? F.b : F.m, fontSize: 13.5, color: fait ? UI.ink : UI.muted }}>{label}</Text>
      <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 1 }}>{detail}</Text>
    </View>
  </View>
);

export const DetailsApproviionnementParMembre = ({ navigation, route }) => {
  const item = route?.params?.item || {};
  const produit = item.__tbl_ecom_produit?.produit || 'Produit';
  const categorie = item.__tbl_ecom_category?.category;
  const unite = item.__tbl_ecom_unitesmesure?.unity || '';
  const equiv = Number(item.__tbl_ecom_unitesmesure?.equival_kgs) || 1;
  const membre = item.membre || [item.__tbl_ecom_user?.nom, item.__tbl_ecom_user?.postnom, item.__tbl_ecom_user?.prenom].filter(Boolean).join(' ');
  const telephone = item.__tbl_ecom_user?.phone;
  const cooperative = item.__tbl_ecom_cooperative?.cooperative;
  const devise = item.currency || 'CDF';
  const qte = Number(item.qte) || 0;
  const reste = item.qte_restante === null || item.qte_restante === undefined ? null : Number(item.qte_restante);
  const etat = ETATS[item.statut_validation_kivugreen] || ETATS.en_attente;
  const valorisee = Number(item.montant_cdf) > 0;
  const comKg = Number(item.montant_commission_kivugreen) || 0;
  const comCoop = Number(item.montant_commission_cooperative) || 0;
  const net = item.montant_net_producteur !== null && item.montant_net_producteur !== undefined ? Number(item.montant_net_producteur) : (Number(item.montant_cdf) || 0) - comKg - comCoop;
  const controle = ['validee', 'payee'].includes(item.statut_validation_kivugreen);
  const payee = item.statut_validation_kivugreen === 'payee';
  const ref = `LIV-${String(item.id || '').padStart(5, '0')}`;

  const [impression, setImpression] = React.useState(false);
  const [retour, setRetour] = React.useState(null); // { ton, texte }

  // --- Impression (logique d'origine conservée) ------------------------------
  const requestBluetoothPermission = async () => new Promise(async (resolve, reject) => {
    if (Platform.OS !== 'android') { reject('Impression disponible uniquement sur le terminal Android.'); return; }
    try {
      const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION, {
        title: 'Permission Localisation',
        message: `${appname} a besoin d'accéder à votre emplacement pour utiliser le Bluetooth.`,
        buttonNeutral: 'Demander plus tard',
        buttonNegative: 'Annuler',
        buttonPositive: 'OK',
      });
      if (granted === PermissionsAndroid.RESULTS.GRANTED) {
        BleManager.enableBluetooth().then(() => resolve(granted)).catch(reject);
      } else {
        reject('Permission refusée');
      }
    } catch (err) {
      reject('Permission refusée');
    }
  });

  const confirmAndPrint = async () => new Promise((resolve, reject) => {
    try {
      PosPrinter.connectDevice('IposPrinter-00:AA:11:BB:22:CC')
        .then(() => {
          const ticket = { ...item, 'out-singgle-product': true };
          PosPrinter.printTestReceipt(JSON.stringify(ticket)).then(resolve).catch(reject);
        })
        .catch(reject);
    } catch (e) {
      reject(e);
    }
  });

  React.useEffect(() => {
    PosPrinter.init(false).catch(() => {});
  }, []);

  const imprimer = () => {
    setImpression(true); setRetour(null);
    requestBluetoothPermission()
      .then(() => confirmAndPrint()
        .then(() => setRetour({ ton: 'bon', texte: 'Reçu imprimé.' }))
        .catch(() => setRetour({ ton: 'critique', texte: "L'imprimante ne répond pas. Vérifiez qu'elle est allumée et appairée." })))
      .catch((e) => setRetour({ ton: 'critique', texte: typeof e === 'string' && e.includes('Android') ? e : `Autorisez ${appname} à utiliser le Bluetooth pour imprimer.` }))
      .finally(() => setImpression(false));
  };

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Détail de la livraison" subtitle={ref} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        {/* Synthèse */}
        <Carte>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
              <SafeIcon IconComponent={Ionicons} name="leaf-outline" size={23} color={UI.vert} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink }}>{produit}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 2 }}>{[categorie, `Réf. ${ref}`].filter(Boolean).join(' · ')}</Text>
            </View>
          </View>
          <View style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: STATUT[etat.ton].bg, alignSelf: 'flex-start' }}>
            <SafeIcon IconComponent={Ionicons} name={etat.icone} size={13} color={STATUT[etat.ton].fg} />
            <Text style={{ fontFamily: F.m, fontSize: 12, color: STATUT[etat.ton].fg }}>{etat.label}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 16 }}>
            <View style={{ flexGrow: 1, flexBasis: 140, padding: 12, borderRadius: 12, backgroundColor: UI.piste }}>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>Quantité livrée</Text>
              <Text style={{ fontFamily: F.b, fontSize: 22, color: UI.ink, marginTop: 2 }}>{nombre(qte, 2)} <Text style={{ fontFamily: F.m, fontSize: 14, color: UI.muted }}>{unite}</Text></Text>
              {equiv !== 1 ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>≈ {poids(qte * equiv)}</Text> : null}
            </View>
            <View style={{ flexGrow: 1, flexBasis: 140, padding: 12, borderRadius: 12, backgroundColor: UI.piste }}>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>Net producteur</Text>
              <Text style={{ fontFamily: F.b, fontSize: 22, color: valorisee ? UI.ink : UI.soft, marginTop: 2 }}>{valorisee ? montant(net, devise) : '—'}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{valorisee ? 'Après commissions' : 'Fixé après contrôle qualité'}</Text>
            </View>
          </View>
        </Carte>

        {/* Suivi */}
        <Carte titre="Suivi de la livraison" icone="git-commit-outline">
          <Etape fait label="Livrée à la coopérative" detail={dateLongue(dateLivraison(item)) || 'Date inconnue'} />
          <Etape fait={controle} label="Contrôle qualité" detail={controle ? (dateLongue(item.date_validation_qualite) ? `Validé le ${dateLongue(item.date_validation_qualite)}` : 'Validé') : 'En cours de contrôle'} />
          <Etape fait={payee} dernier label="Paiement au producteur" detail={payee ? (dateLongue(item.date_paiement_kivugreen) ? `Payé le ${dateLongue(item.date_paiement_kivugreen)}` : 'Payé') : controle ? 'En attente de paiement' : 'Après validation qualité'} />
        </Carte>

        {/* Valorisation */}
        <Carte titre="Valorisation" icone="calculator-outline">
          {valorisee ? (
            <>
              <Ligne label={`Prix unitaire (${devise} / ${unite || 'unité'})`} valeur={nombre(item.prix_unitaire, 2)} />
              <Ligne label="Montant brut" valeur={montant(item.montant_cdf)} />
              <Ligne label="Commission KivuGreen" valeur={`−${montant(comKg)}`} />
              <Ligne label="Commission coopérative" valeur={`−${montant(comCoop)}`} />
              <Ligne label="Net producteur" valeur={montant(net)} fort />
            </>
          ) : (
            <Text style={{ fontFamily: F.r, fontSize: 13, lineHeight: 19, color: UI.muted }}>
              {item.statut_validation_kivugreen === 'en_attente'
                ? 'Le prix, les commissions et le montant net seront fixés à la validation du contrôle qualité.'
                : "Aucun prix n'a été enregistré pour cette livraison."}
            </Text>
          )}
        </Carte>

        {/* Stock du lot */}
        {reste !== null ? (
          <Carte titre="Stock du lot" icone="cube-outline">
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
              <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>Écoulé : {nombre(qte > 0 ? ((qte - reste) / qte) * 100 : 0)} %</Text>
              <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink }}>Reste : {nombre(reste, 2)} {unite}</Text>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: UI.piste, overflow: 'hidden' }}>
              <View style={{ width: `${qte > 0 ? Math.max(0, Math.min(100, ((qte - reste) / qte) * 100)) : 0}%`, height: 8, borderRadius: 4, backgroundColor: UI.vert }} />
            </View>
          </Carte>
        ) : null}

        {/* Producteur */}
        <Carte titre="Producteur" icone="person-outline">
          <Ligne icone="person-outline" label="Membre" valeur={membre} />
          <Ligne icone="call-outline" label="Téléphone" valeur={telephone} />
          <Ligne icone="business-outline" label="Coopérative" valeur={cooperative} />
        </Carte>

        {retour ? (
          <View style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, backgroundColor: STATUT[retour.ton].bg, marginBottom: 12 }}>
            <SafeIcon IconComponent={Ionicons} name={retour.ton === 'bon' ? 'checkmark-circle-outline' : 'alert-circle-outline'} size={17} color={STATUT[retour.ton].fg} />
            <Text style={{ flex: 1, fontFamily: F.r, fontSize: 12.5, color: UI.ink }}>{retour.texte}</Text>
          </View>
        ) : null}
        <Pressable onPress={imprimer} disabled={impression}
          style={{ height: 50, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: UI.vert, opacity: impression ? 0.7 : 1 }}>
          {impression ? <ActivityIndicator color="#FFFFFF" /> : <SafeIcon IconComponent={Ionicons} name="print-outline" size={18} color="#FFFFFF" />}
          <Text style={{ fontFamily: F.b, fontSize: 14.5, color: '#FFFFFF' }}>{impression ? 'Impression…' : 'Imprimer le reçu'}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
};
