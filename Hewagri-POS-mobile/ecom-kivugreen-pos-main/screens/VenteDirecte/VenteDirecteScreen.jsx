import * as React from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { onRunExternalRQST } from '../../services/communications';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import { Title } from '../../components/Title/Title';
import { routes } from '../../assets/helper/helper.routes';
import { UI, F, STATUT, montant, nombre, normaliser } from '../Credits/creditUI';
import { Alerte, Carte } from '../Approvisionnement/approUI';
import { Bouton, Choix, arrondi, champ, lireNombre, messageErreur } from './venteUI';
import { DetailVente, JournalVentes } from './JournalVentes';

// Vente directe au comptoir (controller.ventesdirectes.ts) : le client paie la
// coopérative elle-même. Aucun lien avec les commandes de la boutique en ligne,
// à part le stock, qui est commun.

const nouvelleCle = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
const SOURCE = { en_ligne: 'prix en ligne', derniere_vente: 'dernier prix vendu', cout: "coût d'achat, à ajuster" };
const Titre = ({ children }) => <Text style={{ fontFamily: F.b, fontSize: 14, color: UI.ink, marginTop: 18, marginBottom: 8 }}>{children}</Text>;
const Rond = ({ icone, label, onPress, inactif }) => (
  <Pressable onPress={onPress} disabled={inactif} hitSlop={4} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: UI.vertPale }, (pressed || inactif) && { opacity: 0.4 }]}>
    <SafeIcon IconComponent={Ionicons} name={icone} size={20} color={UI.vert} />
  </Pressable>
);

export const VenteDirecteScreen = ({ navigation }) => {
  const { width } = useWindowDimensions();
  const large = width >= 900;
  const idCoop = global.idcooperative || global.coopec?.id;
  const cooperative = global.coopec?.cooperative || 'Coopérative';

  const [onglet, setOnglet] = React.useState('vente');
  const [catalogue, setCatalogue] = React.useState(null);
  const [erreur, setErreur] = React.useState('');
  const [recherche, setRecherche] = React.useState('');
  const [etape, setEtape] = React.useState('produits'); // petit écran : produits, puis paiement
  const [panier, setPanier] = React.useState({}); // { id_produit: { qte, prix } }, saisies en texte
  const [devise, setDevise] = React.useState('CDF');
  const [mode, setMode] = React.useState('cash');
  const [recu, setRecu] = React.useState('');
  const [compte, setCompte] = React.useState(null);
  const [transaction, setTransaction] = React.useState('');
  const [client, setClient] = React.useState({ nom: '', phone: '' });
  const [envoi, setEnvoi] = React.useState(false);
  const [erreurVente, setErreurVente] = React.useState('');
  const [faite, setFaite] = React.useState(null);
  // Gardée jusqu'à la réponse du serveur : renvoyer après une coupure ne vend pas deux fois.
  const cle = React.useRef(nouvelleCle());

  const charger = React.useCallback(() => {
    setErreur('');
    onRunExternalRQST({ method: 'GET', url: `/ventesdirectes/cooperative/${idCoop}/catalogue` }, (err, done) => {
      if (done?.status !== 200) { setErreur(messageErreur(done, 'Les produits ne peuvent pas être chargés. Vérifiez la connexion.')); return; }
      setCatalogue(done.data);
      setCompte((c) => c || done.data.comptes?.[0]?.numero || null);
    });
  }, [idCoop]);
  // À chaque retour sur l'écran : le stock ou les comptes Mobile Money ont pu changer.
  useFocusEffect(React.useCallback(() => { charger(); }, [charger]));

  const taux = Number(catalogue?.taux_change) || 0;
  const convertir = (n, de, vers) => (de === vers ? n : !taux ? null : vers === 'USD' ? arrondi(n / taux) : Math.round(n * taux));
  const enTexte = (n) => (n > 0 ? String(n).replace('.', ',') : '');
  const produits = catalogue?.rows || [];
  const parId = React.useMemo(() => new Map(produits.map((p) => [p.id_produit, p])), [catalogue]);
  const visibles = produits.filter((p) => normaliser(p.produit).includes(normaliser(recherche.trim())));

  const toucher = () => { setErreurVente(''); };
  const mettreQte = (p, texte) => {
    toucher();
    setPanier((x) => {
      const { [p.id_produit]: ligne, ...reste } = x;
      if (texte === null) return reste;
      return { ...x, [p.id_produit]: { prix: ligne ? ligne.prix : enTexte(p.propose.prix ? convertir(p.propose.prix, p.propose.currency, devise) : 0), qte: texte } };
    });
  };
  const ajouter = (p, pas) => {
    const q = (lireNombre(panier[p.id_produit]?.qte) || 0) + pas;
    mettreQte(p, q <= 0 ? null : String(Math.min(q, p.qte)));
  };
  const changerDevise = (d) => {
    if (d === devise) return;
    toucher(); setRecu('');
    setPanier((x) => Object.fromEntries(Object.entries(x).map(([id, l]) => [id, { ...l, prix: enTexte(convertir(lireNombre(l.prix) || 0, devise, d)) }])));
    setDevise(d);
  };

  const lignes = Object.entries(panier).filter(([id]) => parId.has(Number(id))).map(([id, l]) => {
    const p = parId.get(Number(id)), qte = lireNombre(l.qte), prix = lireNombre(l.prix);
    const cout = p.cout_unitaire ? convertir(p.cout_unitaire, p.currency_cout, devise) : null;
    return {
      p, l, qte, prix, total: arrondi((qte || 0) * (prix || 0)), sousLeCout: prix > 0 && cout > 0 && prix < cout ? cout : null,
      erreur: !Number.isInteger(qte) || qte <= 0 ? 'Quantité : un nombre entier.' : qte > p.qte ? `Il reste ${nombre(p.qte)} ${p.unite}.` : !(prix > 0) ? 'Indiquez le prix.' : null,
    };
  });
  const total = arrondi(lignes.reduce((s, l) => s + l.total, 0));
  const montantRecu = recu.trim() ? lireNombre(recu) : total;
  const comptes = catalogue?.comptes || [];
  const manque = !lignes.length ? 'Ajoutez un produit.'
    : lignes.some((l) => l.erreur) ? 'Corrigez les lignes signalées en rouge.'
      : mode === 'cash' && !(montantRecu >= total) ? 'Le montant reçu est inférieur au total.'
        : mode === 'mobile_money' && !comptes.length ? "Enregistrez d'abord un compte Mobile Money."
          : mode === 'mobile_money' && transaction.trim().length < 4 ? "Saisissez le numéro de transaction reçu par SMS." : '';

  const encaisser = () => {
    if (manque) { setErreurVente(manque); return; }
    setEnvoi(true); setErreurVente('');
    onRunExternalRQST({
      method: 'POST', url: `/ventesdirectes/cooperative/${idCoop}`,
      data: {
        cle_client: cle.current, mode, currency: devise, client_nom: client.nom, client_phone: client.phone,
        lignes: lignes.map((l) => ({ id_produit: l.p.id_produit, qte: l.qte, prix_unitaire: l.prix })),
        ...(mode === 'cash' ? { montant_recu: montantRecu } : { compte_numero: compte, numero_transaction: transaction }),
      },
    }, (err, done) => {
      setEnvoi(false);
      if (done?.status !== 200) {
        setErreurVente(messageErreur(done, "Pas de réponse du serveur. Appuyez de nouveau sur Encaisser : la vente ne sera pas comptée deux fois."));
        if (done?.status === 409) charger(); // le stock a changé entre-temps
        return;
      }
      cle.current = nouvelleCle();
      setFaite(done.data);
      setPanier({}); setRecu(''); setTransaction(''); setClient({ nom: '', phone: '' }); setEtape('produits');
      global.accueilARafraichir = true;
      charger();
    });
  };
  const stockChange = () => { global.accueilARafraichir = true; charger(); };

  const blocProduits = (
    <ScrollView style={{ flex: large ? 1.4 : 1 }} contentContainerStyle={{ padding: 14, paddingBottom: large ? 24 : 100 }} keyboardShouldPersistTaps="handled">
      <TextInput value={recherche} onChangeText={setRecherche} placeholder="Rechercher un produit" placeholderTextColor={UI.soft} accessibilityLabel="Rechercher un produit" style={[champ, { marginBottom: 12 }]} />
      {erreur ? <Alerte ton="critique" texte={erreur} action={<Bouton style={{ marginTop: 10 }} secondaire label="Réessayer" onPress={charger} />} /> : null}
      {!catalogue && !erreur ? <ActivityIndicator color={UI.vert} style={{ marginTop: 40 }} /> : null}
      {catalogue && !produits.length ? (
        <Alerte ton="info" titre="Aucun produit en stock" texte="Enregistrez d'abord une entrée de stock : les produits apparaîtront ici."
          action={<Bouton style={{ marginTop: 12 }} icone="add-circle-outline" label="Approvisionner" onPress={() => navigation.navigate(routes['bonentree'])} />} />
      ) : null}
      {produits.length && !visibles.length ? <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted }}>Aucun produit ne correspond à cette recherche.</Text> : null}
      <View style={{ gap: 10 }}>
        {visibles.map((p) => {
          const ligne = panier[p.id_produit], prix = p.propose.prix ? convertir(p.propose.prix, p.propose.currency, devise) : null;
          return (
            <Carte key={p.id_produit} style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderColor: ligne ? '#9ED3B4' : UI.line }}>
              {p.image ? <Image source={{ uri: p.image }} style={{ width: 48, height: 48, borderRadius: 10, backgroundColor: UI.piste }} />
                : <View style={{ width: 48, height: 48, borderRadius: 10, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}><SafeIcon IconComponent={Ionicons} name="leaf-outline" size={20} color={UI.vert} /></View>}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={2} style={{ fontFamily: F.b, fontSize: 14, color: UI.ink }}>{p.produit}</Text>
                <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.vert, marginTop: 1 }}>{prix ? `${montant(prix, devise)} / ${p.unite}` : 'Prix à fixer'}</Text>
                <Text style={{ fontFamily: F.r, fontSize: 12, color: p.qte <= p.qte_critique ? STATUT.attention.fg : UI.muted }}>{`${nombre(p.qte)} ${p.unite} en stock${p.qte_en_ligne ? `, dont ${nombre(p.qte_en_ligne)} en ligne` : ''}`}</Text>
              </View>
              {ligne ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Rond icone="remove" label={`Retirer un ${p.produit}`} onPress={() => ajouter(p, -1)} />
                  <TextInput value={ligne.qte} onChangeText={(t) => mettreQte(p, t.replace(/\D/g, ''))} keyboardType="number-pad" inputMode="numeric" selectTextOnFocus accessibilityLabel={`Quantité de ${p.produit}`} style={[champ, { width: 58, minHeight: 40, paddingHorizontal: 4, textAlign: 'center' }]} />
                  <Rond icone="add" label={`Ajouter un ${p.produit}`} inactif={lireNombre(ligne.qte) >= p.qte} onPress={() => ajouter(p, 1)} />
                </View>
              ) : <Rond icone="add" label={`Ajouter ${p.produit}`} onPress={() => ajouter(p, 1)} />}
            </Carte>
          );
        })}
      </View>
    </ScrollView>
  );

  const blocPaiement = (
    <ScrollView style={{ flex: 1, backgroundColor: UI.blanc, borderLeftWidth: large ? 1 : 0, borderLeftColor: UI.line }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Text style={{ fontFamily: F.b, fontSize: 17, color: UI.ink }}>Vente en cours</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>{['CDF', 'USD'].map((d) => <Choix key={d} label={d} actif={devise === d} onPress={() => (taux || !lignes.length ? changerDevise(d) : setErreurVente("Le taux de change n'est pas disponible."))} />)}</View>
      </View>
      {!lignes.length ? <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted, marginTop: 14 }}>Touchez « + » sur un produit pour commencer.</Text> : null}
      {lignes.map(({ p, l, total: t, erreur: err, sousLeCout }) => (
        <View key={p.id_produit} style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: UI.line }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ flex: 1, fontFamily: F.b, fontSize: 14, color: UI.ink }}>{p.produit}</Text>
            <Text style={{ fontFamily: F.b, fontSize: 14, color: UI.ink }}>{montant(t, devise)}</Text>
            <Pressable onPress={() => mettreQte(p, null)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Enlever ${p.produit}`}><SafeIcon IconComponent={Ionicons} name="trash-outline" size={18} color={STATUT.critique.fg} /></Pressable>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
            <TextInput value={l.qte} onChangeText={(x) => mettreQte(p, x.replace(/\D/g, ''))} keyboardType="number-pad" inputMode="numeric" selectTextOnFocus accessibilityLabel={`Quantité vendue de ${p.produit}`} style={[champ, { width: 70, textAlign: 'center' }]} />
            <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, flexShrink: 1 }}>{`${p.unite} ×`}</Text>
            <TextInput value={l.prix} onChangeText={(x) => { toucher(); setPanier((y) => ({ ...y, [p.id_produit]: { ...y[p.id_produit], prix: x.replace(/[^\d.,]/g, '') } })); }} keyboardType="decimal-pad" inputMode="decimal" selectTextOnFocus placeholder="Prix" placeholderTextColor={UI.soft} accessibilityLabel={`Prix de ${p.produit}`} style={[champ, { flex: 1, minWidth: 80 }]} />
            <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.muted }}>{devise}</Text>
          </View>
          {err ? <Text style={{ fontFamily: F.m, fontSize: 12, color: STATUT.critique.fg, marginTop: 6 }}>{err}</Text>
            : sousLeCout ? <Text style={{ fontFamily: F.m, fontSize: 12, color: STATUT.attention.fg, marginTop: 6 }}>{`Vente à perte : le coût d'achat est de ${montant(sousLeCout, devise)}.`}</Text>
              : p.propose.source ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.soft, marginTop: 6 }}>{`Prix proposé : ${SOURCE[p.propose.source]}.`}</Text> : null}
        </View>
      ))}

      {lignes.length ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 16 }}>
            <Text style={{ fontFamily: F.m, fontSize: 14, color: UI.muted }}>Total à payer</Text>
            <Text style={{ fontFamily: F.b, fontSize: 24, color: UI.vert }}>{montant(total, devise)}</Text>
          </View>
          {taux ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.soft, textAlign: 'right' }}>{`≈ ${montant(convertir(total, devise, devise === 'CDF' ? 'USD' : 'CDF'), devise === 'CDF' ? 'USD' : 'CDF')} (1 USD = ${nombre(taux)} CDF)`}</Text> : null}

          <Titre>Le client paie en</Titre>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Choix style={{ flex: 1, minHeight: 52 }} icone="cash-outline" label="Espèces" actif={mode === 'cash'} onPress={() => { toucher(); setMode('cash'); }} />
            <Choix style={{ flex: 1, minHeight: 52 }} icone="phone-portrait-outline" label="Mobile Money" actif={mode === 'mobile_money'} onPress={() => { toucher(); setMode('mobile_money'); }} />
          </View>
          {mode === 'cash' ? (
            <>
              <Titre>{`Montant reçu (${devise})`}</Titre>
              <TextInput value={recu} onChangeText={(x) => { toucher(); setRecu(x.replace(/[^\d.,\s]/g, '')); }} keyboardType="decimal-pad" inputMode="decimal" placeholder={`Compte juste : ${montant(total, devise)}`} placeholderTextColor={UI.soft} accessibilityLabel="Montant reçu" style={champ} />
              {recu.trim() && montantRecu > total ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, padding: 12, borderRadius: 12, backgroundColor: UI.vertPale }}>
                  <Text style={{ fontFamily: F.m, fontSize: 14, color: UI.ink }}>Monnaie à rendre</Text>
                  <Text style={{ fontFamily: F.b, fontSize: 16, color: UI.vert }}>{montant(arrondi(montantRecu - total), devise)}</Text>
                </View>
              ) : null}
            </>
          ) : comptes.length ? (
            <>
              <Titre>Le client envoie l'argent à</Titre>
              <View style={{ gap: 8 }}>{comptes.map((c) => <Choix key={c.numero} style={{ justifyContent: 'flex-start', minHeight: 50 }} icone={compte === c.numero ? 'radio-button-on' : 'radio-button-off'} label={[c.operateur, c.numero, c.nom_compte].filter(Boolean).join(' · ')} actif={compte === c.numero} onPress={() => setCompte(c.numero)} />)}</View>
              <Titre>Numéro de transaction</Titre>
              <TextInput value={transaction} onChangeText={(x) => { toucher(); setTransaction(x); }} autoCapitalize="characters" autoCorrect={false} maxLength={60} placeholder="Dans le SMS reçu par la coopérative" placeholderTextColor={UI.soft} accessibilityLabel="Numéro de transaction" style={champ} />
              <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 17, color: UI.muted, marginTop: 6 }}>Vérifiez que l'argent est bien arrivé sur le compte avant de remettre les produits.</Text>
            </>
          ) : (
            <View style={{ marginTop: 14 }}><Alerte titre="Aucun compte Mobile Money" texte="Ajoutez le compte de la coopérative dans son profil pour accepter ce paiement."
              action={<Bouton style={{ marginTop: 10 }} secondaire label="Compléter le profil" onPress={() => navigation.navigate(routes['aboutcoop'], { completer: true })} />} /></View>
          )}

          <Titre>Client (facultatif)</Titre>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TextInput value={client.nom} onChangeText={(x) => setClient((c) => ({ ...c, nom: x }))} maxLength={120} placeholder="Nom" placeholderTextColor={UI.soft} accessibilityLabel="Nom du client" style={[champ, { flex: 1, minWidth: 0 }]} />
            <TextInput value={client.phone} onChangeText={(x) => setClient((c) => ({ ...c, phone: x }))} maxLength={20} keyboardType="phone-pad" inputMode="tel" placeholder="Téléphone" placeholderTextColor={UI.soft} accessibilityLabel="Téléphone du client" style={[champ, { flex: 1, minWidth: 0 }]} />
          </View>
          {erreurVente ? <View style={{ marginTop: 14 }}><Alerte ton="critique" texte={erreurVente} /></View> : null}
          <Bouton style={{ marginTop: 18, minHeight: 56 }} icone="checkmark-circle-outline" label={`Encaisser ${montant(total, devise)}`} charge={envoi} onPress={encaisser} />
        </>
      ) : null}
    </ScrollView>
  );

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Vente directe" subtitle={cooperative} action={!large && onglet === 'vente' && !faite && etape === 'paiement' ? () => setEtape('produits') : undefined} />
      <View style={{ flexDirection: 'row', gap: 8, padding: 10, backgroundColor: UI.blanc, borderBottomWidth: 1, borderBottomColor: UI.line }}>
        <Choix style={{ flex: large ? undefined : 1 }} icone="cart-outline" label="Vendre" actif={onglet === 'vente'} onPress={() => setOnglet('vente')} />
        <Choix style={{ flex: large ? undefined : 1 }} icone="receipt-outline" label="Journal de caisse" actif={onglet === 'journal'} onPress={() => setOnglet('journal')} />
      </View>
      {onglet === 'journal' ? <JournalVentes idCoop={idCoop} cooperative={cooperative} onStockChange={stockChange} /> : faite ? (
        <ScrollView contentContainerStyle={{ padding: 16, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          <Carte>
            <View style={{ alignItems: 'center', marginBottom: 12 }}>
              <SafeIcon IconComponent={Ionicons} name="checkmark-circle" size={52} color={UI.vert} />
              <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink, marginTop: 6 }}>Vente enregistrée</Text>
              <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted }}>{faite.reference}</Text>
            </View>
            {faite.deja_enregistree ? <View style={{ marginBottom: 12 }}><Alerte ton="info" texte="Cette vente avait déjà été enregistrée au premier essai. Elle n'est comptée qu'une fois. Vérifiez le détail ci-dessous." /></View> : null}
            <DetailVente vente={faite} cooperative={cooperative} />
          </Carte>
          <Bouton style={{ marginTop: 14 }} icone="add-circle-outline" label="Nouvelle vente" onPress={() => setFaite(null)} />
        </ScrollView>
      ) : large ? <View style={{ flex: 1, flexDirection: 'row' }}>{blocProduits}{blocPaiement}</View> : etape === 'paiement' ? blocPaiement : (
        <View style={{ flex: 1 }}>
          {blocProduits}
          {lignes.length ? (
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 12, backgroundColor: UI.blanc, borderTopWidth: 1, borderTopColor: UI.line }}>
              <Bouton icone="cart-outline" label={`Continuer · ${lignes.length} produit${lignes.length > 1 ? 's' : ''} · ${montant(total, devise)}`} onPress={() => setEtape('paiement')} />
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
};
