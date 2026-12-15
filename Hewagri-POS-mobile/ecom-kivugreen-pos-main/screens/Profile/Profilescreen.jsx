import * as React from 'react';
import { View, Text, ScrollView, Pressable, RefreshControl, useWindowDimensions, ActivityIndicator } from 'react-native';
import DialogBox from 'react-native-dialogbox';
import Toast from 'react-native-toast-message';
import { onDeconnextion, onRunExternalRQST } from '../../services/communications';
import { appname } from '../../assets/configs/configs';
import { emailValidator } from '../../assets/helper/helper.all';
import { Footer } from '../../components/Footer/comp.footer';
import { Title } from '../../components/Title/Title';
import { routes } from '../../assets/helper/helper.routes';
import { handleLogout } from '../../assets/helper/helper.restart';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import { UI, F, ombre, STATUT, Pastille, nombre, montant, dateCourte, initiales } from '../Credits/creditUI';
import { useNouvellesCommandes, autoriserNotifications, etatAutorisationNotifications } from '../../services/nouvellesCommandes';
import appConfig from '../../app.json';

// Profil de l'utilisateur POS : identité, coopérative, points à traiter
// (données réelles) et accès aux modules de gestion.
// Données : GET /cooperatives/cooperative/:id, GET /cooperatives/cooperative/:id/synthese-financiere,
// GET /retributions/cooperative/:id/synthese ; nouvelles commandes via services/nouvellesCommandes.

const ROLES = { 1: 'Super administrateur', 2: 'Administrateur', 3: 'Gestionnaire', 4: 'Livreur' };
const lireRoles = (r) => { try { const v = typeof r === 'string' ? JSON.parse(r) : r; return Array.isArray(v) ? v.map(Number) : []; } catch { return []; } };
const versionApp = appConfig?.expo?.version || '1.0.0';

const Ligne = ({ icone, ton = 'vert', titre, detail, droite, onPress, dernier, desactive }) => {
  const couleurs = ton === 'rouge' ? STATUT.critique : ton === 'gris' ? STATUT.neutre : ton === 'bleu' ? STATUT.info : ton === 'orange' ? STATUT.attention : { fg: UI.vert, bg: UI.vertPale };
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ hovered, pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: pressed || hovered ? UI.piste : 'transparent', borderBottomWidth: dernier ? 0 : 1, borderBottomColor: UI.line, opacity: desactive ? 0.75 : 1 })}>
      <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: couleurs.bg, alignItems: 'center', justifyContent: 'center' }}>
        <SafeIcon IconComponent={Ionicons} name={icone} size={19} color={couleurs.fg} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: F.m, fontSize: 14, color: ton === 'rouge' ? STATUT.critique.fg : UI.ink }} numberOfLines={1}>{titre}</Text>
        {detail ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 1 }} numberOfLines={2}>{detail}</Text> : null}
      </View>
      {droite}
      {onPress && !desactive ? <SafeIcon IconComponent={Ionicons} name="chevron-forward" size={17} color={UI.soft} /> : null}
    </Pressable>
  );
};

const Section = ({ titre, sousTitre, children }) => (
  <View>
    <View style={{ paddingHorizontal: 4, marginBottom: 8 }}>
      <Text style={{ fontFamily: F.b, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', color: UI.muted }}>{titre}</Text>
      {sousTitre ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.soft }}>{sousTitre}</Text> : null}
    </View>
    <View style={[{ backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, overflow: 'hidden' }, ombre]}>{children}</View>
  </View>
);

const Info = ({ icone, label, valeur }) => (
  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8 }}>
    <SafeIcon IconComponent={Ionicons} name={icone} size={16} color={UI.soft} style={{ marginTop: 1 }} />
    <Text style={{ width: 128, fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>{label}</Text>
    <Text style={{ flex: 1, fontFamily: F.m, fontSize: 13, color: valeur ? UI.ink : UI.soft }}>{valeur || 'Non renseigné'}</Text>
  </View>
);

export const ProfileScreen = ({ navigation }) => {
  const { width } = useWindowDimensions();
  const large = width >= 900;
  const user = (global && global.user) || {};
  const idCoop = global.idcooperative;
  const roles = lireRoles(user.roles);
  const estLivreur = String(user.typeaccount) === '1' || roles.includes(4);
  const impersonation = !!(global && global.posImpersonation);
  const ref = React.useRef();
  const { nouvelles } = useNouvellesCommandes();

  const [coop, setCoop] = React.useState(global.coopec || null);
  const [finance, setFinance] = React.useState(null);
  const [caisse, setCaisse] = React.useState(null);
  const [chargement, setChargement] = React.useState(false);
  const [notif, setNotif] = React.useState(etatAutorisationNotifications());

  const charger = React.useCallback(() => {
    if (!idCoop) return;
    setChargement(true);
    let restant = estLivreur ? 1 : 3;
    const fin = () => { restant -= 1; if (restant <= 0) setChargement(false); };
    onRunExternalRQST({ method: 'GET', url: `/cooperatives/cooperative/${idCoop}` }, (err, done) => { if (done && done.status === 200) setCoop(done.data); fin(); });
    if (estLivreur) return;
    onRunExternalRQST({ method: 'GET', url: `/cooperatives/cooperative/${idCoop}/synthese-financiere` }, (err, done) => { if (done && done.status === 200) setFinance(done.data); fin(); });
    onRunExternalRQST({ method: 'GET', url: `/retributions/cooperative/${idCoop}/synthese` }, (err, done) => { if (done && done.status === 200) setCaisse(done.data); fin(); });
  }, [idCoop, estLivreur]);
  React.useEffect(() => { charger(); }, [charger]);

  const deconnexion = () => {
    ref.current.confirm({
      title: 'Déconnexion',
      content: 'Vous êtes sur le point de vous déconnecter de cet appareil. Voulez-vous continuer ?',
      ok: {
        text: 'Se déconnecter',
        style: { color: STATUT.critique.fg, fontFamily: F.b },
        callback: async () => {
          try {
            const ok = await handleLogout(navigation, onDeconnextion);
            if (!ok) Toast.show({ type: 'error', text1: 'Déconnexion', text2: 'Une erreur est survenue, réessayez plus tard.' });
          } catch {
            Toast.show({ type: 'error', text1: 'Déconnexion', text2: 'Une erreur est survenue, réessayez plus tard.' });
          }
        },
      },
      cancel: { text: 'Annuler', style: { color: UI.ink, fontFamily: F.m } },
    });
  };
  const bientot = (titre) => Toast.show({ type: 'info', text1: titre, text2: 'Fonction bientôt disponible' });

  // ---------- Données dérivées ----------
  const nom = [user.nom, user.postnom, user.prenom].filter(Boolean).join(' ') || 'Utilisateur';
  const email = user.email && emailValidator({ email: user.email }) ? user.email : null;
  const role = impersonation ? 'Accès super administrateur' : roles.map((r) => ROLES[r]).filter(Boolean)[0] || (estLivreur ? 'Livreur' : 'Administrateur de coopérative');
  const adh = finance?.adhesions || {};
  const totalMembres = Number(adh.total_membres) || 0;
  const aJour = Number(adh.membres_a_jour) || 0;
  const cartesACommander = Number(finance?.cartes?.a_commander) || 0;
  const resteCaisse = caisse?.totaux || {};
  const texteReste = ['CDF', 'USD'].filter((d) => (resteCaisse[d]?.solde_restant || 0) > 0.005).map((d) => montant(resteCaisse[d].solde_restant, d)).join(' + ');
  const nbNouvelles = nouvelles?.length || 0;
  const statutCoop = coop?.statut === 'active' ? { label: 'Active', ton: 'bon' } : coop?.statut ? { label: coop.statut, ton: 'attention' } : null;
  const responsable = coop?.__tbl_ecom_user ? [coop.__tbl_ecom_user.nom, coop.__tbl_ecom_user.postnom, coop.__tbl_ecom_user.prenom].filter(Boolean).join(' ') : null;
  const lieu = [coop?.adresse, coop?.__tbl_ecom_territoire?.territoire, coop?.__tbl_ecom_province?.province].filter(Boolean).join(', ');
  const frais = Number(coop?.frais_adhesion_montant) > 0 ? `${montant(coop.frais_adhesion_montant)} / ${coop.frais_adhesion_periodicite || 'an'}` : 'Non configurés';
  const commission = coop?.taux_commission_vente != null ? `${nombre((Number(coop.taux_commission_vente) || 0) * (Number(coop.taux_commission_vente) > 1 ? 1 : 100), 1)} %` : null;

  const aTraiter = estLivreur ? [] : [
    nbNouvelles > 0 && { id: 'cmd', icone: 'bag-check-outline', ton: 'bon', valeur: nombre(nbNouvelles), label: 'Nouvelle(s) commande(s)', onPress: () => navigation.navigate('tabs', { screen: 'Commandes' }) },
    texteReste && { id: 'caisse', icone: 'wallet-outline', ton: 'attention', valeur: texteReste, label: `À payer à ${caisse.membres_a_payer} membre(s)`, onPress: () => navigation.navigate(routes['caisseretribution']) },
    caisse?.membres_a_regulariser > 0 && { id: 'reg', icone: 'help-circle-outline', ton: 'info', valeur: nombre(caisse.livraisons_sans_net), label: 'Livraisons sans montant net', onPress: () => navigation.navigate(routes['caisseretribution']) },
    cartesACommander > 0 && { id: 'cartes', icone: 'card-outline', ton: 'attention', valeur: nombre(cartesACommander), label: 'Cartes membre à commander', onPress: () => navigation.navigate(routes['members']) },
    adh.configure && totalMembres - aJour > 0 && { id: 'cot', icone: 'time-outline', ton: 'critique', valeur: nombre(totalMembres - aJour), label: 'Cotisations en retard', onPress: () => navigation.navigate(routes['financecooperative']) },
  ].filter(Boolean);

  // ---------- Blocs ----------
  const enTete = (
    <View style={[{ backgroundColor: UI.blanc, borderRadius: 18, borderWidth: 1, borderColor: UI.line, overflow: 'hidden' }, ombre]}>
      <View style={{ height: 64, backgroundColor: UI.vert }} />
      <View style={{ paddingHorizontal: 18, paddingBottom: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 14, marginTop: -34 }}>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: UI.vertPale, borderWidth: 4, borderColor: UI.blanc, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: F.b, fontSize: 24, color: UI.vert }}>{initiales(nom)}</Text>
          </View>
          <View style={{ flex: 1, paddingBottom: 4 }}>
            <Pastille label={role} ton={impersonation ? 'attention' : 'bon'} icone={impersonation ? 'shield-half-outline' : 'shield-checkmark-outline'} />
          </View>
        </View>
        <Text style={{ fontFamily: F.b, fontSize: 19, color: UI.ink, marginTop: 10 }}>{nom}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 6 }}>
          {user.phone ? <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}><SafeIcon IconComponent={Ionicons} name="call-outline" size={14} color={UI.muted} /><Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>{user.phone}</Text></View> : null}
          {email ? <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}><SafeIcon IconComponent={Ionicons} name="mail-outline" size={14} color={UI.muted} /><Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>{email}</Text></View> : null}
          {user.lastlogin ? <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}><SafeIcon IconComponent={Ionicons} name="log-in-outline" size={14} color={UI.muted} /><Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>Connecté le {dateCourte(user.lastlogin)}</Text></View> : null}
        </View>
        {coop ? (
          <Pressable onPress={() => navigation.navigate(routes['aboutcoop'])} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, padding: 12, borderRadius: 12, backgroundColor: UI.piste }}>
            <SafeIcon IconComponent={Ionicons} name="business-outline" size={20} color={UI.vert} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.ink }} numberOfLines={1}>{coop.cooperative}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }} numberOfLines={1}>{[coop.sigle, coop.num_enregistrement].filter(Boolean).join(' · ') || 'Coopérative'}</Text>
            </View>
            {statutCoop ? <Pastille label={statutCoop.label} ton={statutCoop.ton} /> : null}
          </Pressable>
        ) : null}
      </View>
    </View>
  );

  const chiffres = estLivreur ? null : (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {[
        ['people-outline', 'Membres', finance ? nombre(totalMembres) : '…', adh.configure ? `${nombre(aJour)} à jour de cotisation` : 'Cotisation non configurée'],
        ['bag-handle-outline', 'Commandes', nombre(nbNouvelles), nbNouvelles ? 'Nouvelles, payées' : 'Aucune nouvelle'],
        ['wallet-outline', 'Reste à payer', caisse ? texteReste || '0 CDF' : '…', caisse ? `${caisse.membres_a_payer} membre(s) à payer` : 'Caisse de rétribution'],
        ['card-outline', 'Cartes membre', finance ? nombre(finance?.cartes?.actives || 0) : '…', cartesACommander ? `${nombre(cartesACommander)} à commander` : 'actives'],
      ].map(([ic, l, v, d]) => (
        <View key={l} style={[{ flexGrow: 1, flexBasis: large ? 0 : '46%', minWidth: 140, padding: 14, borderRadius: 14, backgroundColor: UI.blanc, borderWidth: 1, borderColor: UI.line }, ombre]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <SafeIcon IconComponent={Ionicons} name={ic} size={15} color={UI.vert} />
            <Text style={{ fontFamily: F.m, fontSize: 12, color: UI.muted }} numberOfLines={1}>{l}</Text>
          </View>
          <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink, marginTop: 6 }} numberOfLines={1}>{v}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft, marginTop: 2 }} numberOfLines={1}>{d}</Text>
        </View>
      ))}
    </View>
  );

  const blocATraiter = !estLivreur && aTraiter.length ? (
    <Section titre="À traiter" sousTitre="Points qui demandent votre attention">
      {aTraiter.map((a, i) => (
        <Ligne key={a.id} icone={a.icone} ton={a.ton === 'bon' ? 'vert' : a.ton === 'attention' ? 'orange' : a.ton === 'info' ? 'bleu' : 'rouge'} titre={a.label} onPress={a.onPress} dernier={i === aTraiter.length - 1}
          droite={<Text style={{ fontFamily: F.b, fontSize: 14, color: STATUT[a.ton]?.fg || UI.vert }}>{a.valeur}</Text>} />
      ))}
    </Section>
  ) : null;

  const blocCoop = (
    <Section titre="Ma coopérative" sousTitre="Gestion, finances et opérations">
      <Ligne icone="information-circle-outline" titre="Informations sur la coopérative" detail={coop ? [coop.sigle, lieu].filter(Boolean).join(' · ') : 'Identité, adresse, documents'} onPress={() => navigation.navigate(routes['aboutcoop'])} />
      {!estLivreur ? <Ligne icone="stats-chart-outline" titre="Finance coopérative" detail={finance ? `Adhésions et commissions · ${nombre(totalMembres)} membre(s), ${nombre(aJour)} à jour` : 'Adhésions et commissions'} onPress={() => navigation.navigate(routes['financecooperative'])} /> : null}
      {!estLivreur ? <Ligne icone="cash-outline" titre="Caisse de rétribution" detail={caisse ? (texteReste ? `${texteReste} à payer à ${caisse.membres_a_payer} membre(s)` : 'Aucun solde à payer aux membres') : 'Paiement des membres pour leurs livraisons'} onPress={() => navigation.navigate(routes['caisseretribution'])}
        droite={texteReste ? <Pastille label="À payer" ton="attention" /> : null} /> : null}
      <Ligne icone="qr-code-outline" titre="Livraison client" detail="Scanner une commande et éditer le bon de livraison" onPress={() => navigation.navigate(routes['livraisonscan'])} />
      <Ligne icone="person-add-outline" titre="Demande de coopérative" detail="Inscrire une nouvelle coopérative sur la plateforme" onPress={() => navigation.navigate(routes['demandecooperative'])} dernier />
    </Section>
  );

  const blocDetails = coop ? (
    <Section titre="Fiche coopérative" sousTitre="Informations enregistrées sur la plateforme">
      <View style={{ paddingHorizontal: 14, paddingVertical: 6 }}>
        <Info icone="document-text-outline" label="N° enregistrement" valeur={coop.num_enregistrement} />
        <Info icone="person-outline" label="Responsable" valeur={responsable} />
        <Info icone="location-outline" label="Adresse" valeur={lieu} />
        <Info icone="call-outline" label="Contact" valeur={[coop.phone, coop.email].filter(Boolean).join(' · ')} />
        <Info icone="pricetag-outline" label="Frais d'adhésion" valeur={frais} />
        <Info icone="trending-up-outline" label="Commission vente" valeur={commission} />
        <Info icone="calendar-outline" label="Inscrite le" valeur={coop.createdAt ? dateCourte(coop.createdAt) : null} />
      </View>
    </Section>
  ) : null;

  const libelleNotif = { granted: 'Activées', denied: 'Bloquées dans le navigateur', default: 'Non activées', indisponible: 'Non prises en charge', inconnu: 'Gérées par le téléphone' }[notif] || 'Gérées par le téléphone';
  const blocApp = (
    <Section titre="Compte et application" sousTitre={`${appname} · version ${versionApp}`}>
      <Ligne icone="notifications-outline" titre="Alertes de nouvelle commande" detail={`${libelleNotif} · vérification toutes les 30 secondes`}
        onPress={notif === 'default' ? async () => setNotif(await autoriserNotifications()) : undefined}
        droite={notif === 'default' ? <Pastille label="Activer" ton="info" /> : notif === 'granted' ? <Pastille label="Actives" ton="bon" /> : notif === 'denied' ? <Pastille label="Bloquées" ton="critique" /> : null} />
      <Ligne icone="create-outline" titre="Modifier mes informations" detail={`Modification à demander à l’équipe ${appname}`} onPress={() => Toast.show({ type: 'info', text1: 'Modifier le profil', text2: `Contactez ${appname} pour cette demande` })} />
      <Ligne icone="sync-outline" ton="gris" titre="Synchronisation" detail="Récupérer les données du serveur" onPress={() => bientot('Synchronisation')} droite={<Pastille label="Bientôt" ton="neutre" />} desactive />
      <Ligne icone="book-outline" ton="gris" titre="Manuel d'utilisation" detail="Guide pas à pas du point de vente" onPress={() => bientot('Manuel d’utilisation')} droite={<Pastille label="Bientôt" ton="neutre" />} desactive />
      <Ligne icone="help-circle-outline" titre={`À propos de ${appname}`} detail="Version, conditions et contact" onPress={() => navigation.navigate(routes['about'])} />
      <Ligne icone="log-out-outline" ton="rouge" titre="Se déconnecter" detail={impersonation ? 'Quitter la session super administrateur' : 'Fermer la session sur cet appareil'} onPress={deconnexion} dernier />
    </Section>
  );

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title title="Profil" subtitle="Mon compte et ma coopérative" navigation={navigation} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={chargement} onRefresh={charger} colors={[UI.vert]} />}>
        <View style={{ width: '100%', maxWidth: 1120, alignSelf: 'center', gap: 16 }}>
          {impersonation ? (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: 12, backgroundColor: STATUT.attention.bg }}>
              <SafeIcon IconComponent={Ionicons} name="shield-half-outline" size={18} color={STATUT.attention.fg} />
              <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: STATUT.attention.fg }}>Session d’accès super administrateur : déconnectez-vous pour quitter cette coopérative.</Text>
            </View>
          ) : null}
          {large ? (
            <View style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: 16 }}>{enTete}{blocDetails}</View>
              <View style={{ flex: 1.4, gap: 16 }}>{chiffres}{blocATraiter}{blocCoop}{blocApp}</View>
            </View>
          ) : (
            <>{enTete}{chiffres}{blocATraiter}{blocCoop}{blocDetails}{blocApp}</>
          )}
          {chargement && !finance && !estLivreur ? <ActivityIndicator color={UI.vert} /> : null}
          <Footer />
        </View>
      </ScrollView>
      <DialogBox ref={ref} isOverlayClickClose={true} />
    </View>
  );
};
