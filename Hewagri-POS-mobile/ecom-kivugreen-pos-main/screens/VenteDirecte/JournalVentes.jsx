import * as React from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { onRunExternalRQST } from '../../services/communications';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import { UI, F, Pastille, montant, nombre } from '../Credits/creditUI';
import { Alerte, Carte, Kpi } from '../Approvisionnement/approUI';
import { Bouton, Choix, champ, messageErreur } from './venteUI';
import { LIBELLE_MODE, dateHeure, envoyerWhatsApp, imprimerRecu } from './recuVente';

const PERIODES = [['jour', "Aujourd'hui"], ['semaine', '7 jours'], ['mois', 'Ce mois']];
const debut = (p) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (p === 'semaine') d.setDate(d.getDate() - 6);
  if (p === 'mois') d.setDate(1);
  return d;
};
// Une carte par devise vendue, pour que les montants restent lisibles sur téléphone.
const cartes = (devises, cle) => { const d = ['CDF', 'USD'].filter((x) => devises?.[x]?.[cle] > 0); return (d.length ? d : ['CDF']).map((x) => ({ x, valeur: montant(devises?.[x]?.[cle] || 0, x), plusieurs: d.length > 1 })); };
// Part du mode dans les ventes de la devise : « 62 % des ventes en CDF. »
const part = (devises, cle, x) => { const d = devises?.[x]; return d?.total > 0 ? `${nombre((d[cle] / d.total) * 100, 1)} % des ventes en ${x}. ` : ''; };

export const DetailVente = ({ vente: v, cooperative }) => {
  const [info, setInfo] = React.useState('');
  const ligne = (a, b, fort) => (
    <View key={a} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 5 }}>
      <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted }}>{a}</Text>
      <Text style={{ flexShrink: 1, textAlign: 'right', fontFamily: fort ? F.b : F.m, fontSize: fort ? 17 : 13, color: UI.ink }}>{b}</Text>
    </View>
  );
  return (
    <View>
      {v.lignes.map((l) => ligne(`${l.produit}, ${nombre(l.qte)} ${l.unite || ''} × ${montant(l.prix_unitaire, v.currency)}`, montant(l.total, v.currency)))}
      <View style={{ height: 1, backgroundColor: UI.line, marginVertical: 8 }} />
      {ligne('Total', montant(v.total, v.currency), true)}
      {ligne('Paiement', v.mode === 'cash' ? 'Espèces' : `Mobile Money ${v.operateur || ''}`)}
      {v.mode === 'cash' && v.monnaie_rendue > 0 ? ligne('Monnaie à rendre', `${montant(v.monnaie_rendue, v.currency)} (reçu ${montant(v.montant_recu, v.currency)})`) : null}
      {v.mode === 'mobile_money' ? ligne('Transaction', v.numero_transaction) : null}
      {v.client_nom || v.client_phone ? ligne('Client', [v.client_nom, v.client_phone].filter(Boolean).join(', ')) : null}
      {ligne('Date', dateHeure(v.createdAt))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
        <Bouton style={{ flexGrow: 1 }} secondaire icone="print-outline" label="Imprimer" onPress={async () => setInfo((await imprimerRecu(v, cooperative)) || '')} />
        {v.statut === 'validee' ? <Bouton style={{ flexGrow: 1 }} secondaire icone="logo-whatsapp" label="WhatsApp" onPress={() => envoyerWhatsApp(v, cooperative).catch(() => setInfo("WhatsApp ne s'est pas ouvert sur cet appareil."))} /> : null}
      </View>
      {info ? <View style={{ marginTop: 10 }}><Alerte texte={info} /></View> : null}
    </View>
  );
};

export const JournalVentes = ({ idCoop, cooperative, onStockChange }) => {
  const [periode, setPeriode] = React.useState('jour');
  const [donnees, setDonnees] = React.useState(null);
  const [erreur, setErreur] = React.useState('');
  const [vente, setVente] = React.useState(null);
  const [motif, setMotif] = React.useState(null); // null : pas d'annulation en cours
  const [envoi, setEnvoi] = React.useState(false);
  const [erreurAnnulation, setErreurAnnulation] = React.useState('');
  const appel = React.useRef(0);

  const charger = React.useCallback(() => {
    const n = ++appel.current;
    setErreur('');
    onRunExternalRQST({ method: 'GET', url: `/ventesdirectes/cooperative/${idCoop}?du=${debut(periode).toISOString()}` }, (err, done) => {
      if (n !== appel.current) return;
      if (done?.status === 200) setDonnees(done.data); else setErreur(messageErreur(done, 'Le journal ne peut pas être chargé. Vérifiez la connexion.'));
    });
  }, [idCoop, periode]);
  React.useEffect(() => { setDonnees(null); charger(); }, [charger]);

  const ouvrir = (v) => { setVente(v); setMotif(null); setErreurAnnulation(''); };
  const annuler = () => {
    if (motif.trim().length < 3) { setErreurAnnulation("Indiquez le motif de l'annulation."); return; }
    setEnvoi(true); setErreurAnnulation('');
    onRunExternalRQST({ method: 'PUT', url: `/ventesdirectes/cooperative/${idCoop}/vente/${vente.id}/annuler`, data: { motif } }, (err, done) => {
      setEnvoi(false);
      if (done?.status !== 200) { setErreurAnnulation(messageErreur(done, "La vente n'a pas pu être annulée.")); return; }
      ouvrir(done.data); charger(); onStockChange();
    });
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 14, width: '100%', maxWidth: 1000, alignSelf: 'center' }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{PERIODES.map(([k, l]) => <Choix key={k} label={l} actif={periode === k} onPress={() => setPeriode(k)} />)}</View>
      {erreur ? <Alerte ton="critique" texte={erreur} action={<Bouton style={{ marginTop: 10 }} secondaire label="Réessayer" onPress={charger} />} /> : null}
      {!donnees && !erreur ? <ActivityIndicator color={UI.vert} style={{ marginTop: 40 }} /> : null}
      {donnees ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {[
              ['total', 'trending-up-outline', 'Total vendu', () => `${nombre(donnees.nb_ventes)} vente${donnees.nb_ventes > 1 ? 's' : ''} en tout${donnees.nb_annulees ? `, ${donnees.nb_annulees} annulée${donnees.nb_annulees > 1 ? 's' : ''}` : ''}`],
              ['cash', 'cash-outline', 'Espèces', (x) => `${part(donnees.devises, 'cash', x)}À retrouver en caisse`],
              ['mobile_money', 'phone-portrait-outline', 'Mobile Money', (x) => `${part(donnees.devises, 'mobile_money', x)}Sur vos comptes`],
            ].flatMap(([cle, icone, label, detail]) => cartes(donnees.devises, cle).map(({ x, valeur, plusieurs }) => <Kpi key={cle + x} icone={icone} label={plusieurs ? `${label} en ${x}` : label} valeur={valeur} detail={detail(x)} />))}
          </View>
          {donnees.produits.length ? (
            <Carte>
              <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink, marginBottom: 6 }}>Produits vendus</Text>
              {donnees.produits.map((p) => (
                <View key={p.id_produit} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 7 }}>
                  <Text style={{ flex: 1, fontFamily: F.m, fontSize: 13, color: UI.ink }}>{p.produit}<Text style={{ fontFamily: F.r, color: UI.muted }}>{`  ${nombre(p.qte)} ${p.unite || ''}`}</Text></Text>
                  <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink }}>{['CDF', 'USD'].filter((d) => p[d] > 0).map((d) => montant(p[d], d)).join(' + ')}</Text>
                </View>
              ))}
            </Carte>
          ) : null}
          <Carte>
            <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink, marginBottom: 6 }}>Ventes</Text>
            {!donnees.rows.length ? <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted }}>Aucune vente sur cette période.</Text> : donnees.rows.map((v, i) => (
              <Pressable key={v.id} onPress={() => ouvrir(v)} accessibilityRole="button" style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: UI.line }, pressed && { opacity: 0.6 }]}>
                <SafeIcon IconComponent={Ionicons} name={v.mode === 'cash' ? 'cash-outline' : 'phone-portrait-outline'} size={20} color={v.statut === 'annulee' ? UI.soft : UI.vert} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink }}>{v.lignes.map((l) => `${nombre(l.qte)} ${l.unite || ''} ${l.produit}`).join(', ')}</Text>
                  <Text numberOfLines={1} style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 2 }}>{[v.reference, dateHeure(v.createdAt), v.client_nom].filter(Boolean).join(' · ')}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 3 }}>
                  <Text style={{ fontFamily: F.b, fontSize: 13.5, color: v.statut === 'annulee' ? UI.soft : UI.ink, textDecorationLine: v.statut === 'annulee' ? 'line-through' : 'none' }}>{montant(v.total, v.currency)}</Text>
                  {v.statut === 'annulee' ? <Pastille label="Annulée" ton="critique" /> : null}
                </View>
              </Pressable>
            ))}
            {donnees.count > donnees.rows.length ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 8 }}>{`Les ${donnees.rows.length} dernières ventes sur ${donnees.count}. Les totaux comptent toutes les ventes.`}</Text> : null}
          </Carte>
        </>
      ) : null}

      <Modal visible={Boolean(vente)} transparent animationType="fade" onRequestClose={() => setVente(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(12,25,18,0.45)', justifyContent: 'center', padding: 16 }}>
          {vente ? (
            <View style={{ width: '100%', maxWidth: 520, maxHeight: '92%', alignSelf: 'center', backgroundColor: UI.blanc, borderRadius: 18 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 18, paddingBottom: 6 }}>
                <Text style={{ flex: 1, fontFamily: F.b, fontSize: 17, color: UI.ink }}>{`Vente ${vente.reference}`}</Text>
                {vente.statut === 'annulee' ? <Pastille label="Annulée" ton="critique" /> : null}
                <Pressable onPress={() => setVente(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Fermer"><SafeIcon IconComponent={Ionicons} name="close" size={22} color={UI.muted} /></Pressable>
              </View>
              <ScrollView contentContainerStyle={{ padding: 18, paddingTop: 6 }} keyboardShouldPersistTaps="handled">
                <DetailVente vente={vente} cooperative={cooperative} />
                {vente.statut === 'annulee' ? <View style={{ marginTop: 14 }}><Alerte ton="critique" titre="Vente annulée, stock remis" texte={vente.motif_annulation} /></View> : motif === null ? (
                  <Bouton style={{ marginTop: 14 }} danger icone="arrow-undo-outline" label="Annuler cette vente" onPress={() => setMotif('')} />
                ) : (
                  <View style={{ marginTop: 16, gap: 10 }}>
                    <Text style={{ fontFamily: F.r, fontSize: 13, lineHeight: 19, color: UI.muted }}>{`Les produits reviennent en stock. Pensez à rendre ${montant(vente.total, vente.currency)} au client.`}</Text>
                    <TextInput value={motif} onChangeText={setMotif} placeholder="Motif : erreur de quantité, retour…" placeholderTextColor={UI.soft} maxLength={255} accessibilityLabel="Motif de l'annulation" style={champ} />
                    {erreurAnnulation ? <Alerte ton="critique" texte={erreurAnnulation} /> : null}
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <Bouton style={{ flex: 1 }} secondaire label="Garder la vente" onPress={() => setMotif(null)} />
                      <Bouton style={{ flex: 1 }} danger label="Confirmer" charge={envoi} onPress={annuler} />
                    </View>
                  </View>
                )}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </Modal>
    </ScrollView>
  );
};
