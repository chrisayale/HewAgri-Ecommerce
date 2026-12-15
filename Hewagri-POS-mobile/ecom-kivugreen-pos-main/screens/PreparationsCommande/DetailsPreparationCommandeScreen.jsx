import * as React from 'react';
import { View, Text, TextInput, Pressable, ScrollView, Platform, ActivityIndicator } from 'react-native';
import { Title } from '../../components/Title/Title';
import { routes } from '../../assets/helper/helper.routes';
import { onRunExternalRQST } from '../../services/communications';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import { UI, F, ombre, STATUT, PHASES, Pastille, nombre, montant, dateHeure, nomClient, prochaineAction } from './PreparationsCommandeScreen';

/**
 * Détail d'une commande à traiter : résumé, prochaine action (accepter /
 * refuser, créneau, prêt, transfert, départ), suivi, produits, client.
 * Pour une commande sans expédition (payée ou en livraison), renvoie vers la
 * fiche commande, qui porte le QR de transfert et la confirmation livreur.
 * Backend : controller.preparationscommande.ts.
 */

const champ = { borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontFamily: F.r, fontSize: 13.5, color: UI.ink, backgroundColor: UI.blanc, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) };
const deux = (n) => String(n).padStart(2, '0');
const jourISO = (d) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;

const Carte = ({ icone, titre, droite, children }) => (
  <View style={{ backgroundColor: UI.blanc, borderRadius: 18, borderWidth: 1, borderColor: UI.line, padding: 18, ...ombre }}>
    {titre ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
          <SafeIcon IconComponent={Ionicons} name={icone} size={16} color={UI.vert} />
        </View>
        <Text style={{ flex: 1, fontFamily: F.b, fontSize: 15, color: UI.ink }}>{titre}</Text>
        {droite}
      </View>
    ) : null}
    {children}
  </View>
);

const Ligne = ({ icone, label, valeur }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
    <SafeIcon IconComponent={Ionicons} name={icone} size={15} color={UI.muted} />
    <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted }}>{label}</Text>
    <Text style={{ flex: 1, textAlign: 'right', fontFamily: F.m, fontSize: 13, color: UI.ink }} numberOfLines={2}>{valeur}</Text>
  </View>
);

const Bouton = ({ label, icone, onPress, variante = 'plein', desactive }) => {
  const couleurs = {
    plein: { bg: UI.vert, fg: UI.blanc, bord: UI.vert },
    contour: { bg: UI.blanc, fg: UI.vert, bord: UI.vert },
    danger: { bg: UI.blanc, fg: STATUT.critique.fg, bord: '#F4C7C3' },
  }[variante];
  return (
    <Pressable onPress={onPress} disabled={desactive} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: couleurs.bord, backgroundColor: couleurs.bg, opacity: desactive ? 0.5 : pressed ? 0.88 : 1 })}>
      {icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={17} color={couleurs.fg} /> : null}
      <Text style={{ fontFamily: F.b, fontSize: 13.5, color: couleurs.fg }}>{label}</Text>
    </Pressable>
  );
};

const Etiquette = ({ children }) => <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.muted, marginBottom: 6 }}>{children}</Text>;

const Etapes = ({ etapes }) => (
  <View>
    {etapes.map((e, i) => {
      const fait = e.statut === 'fait';
      const courant = e.statut === 'courant';
      return (
        <View key={e.titre} style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ alignItems: 'center' }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: fait ? UI.vert : courant ? UI.vertPale : UI.piste, borderWidth: courant ? 2 : 0, borderColor: UI.vert }}>
              {fait ? <SafeIcon IconComponent={Ionicons} name="checkmark" size={14} color={UI.blanc} /> : <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: courant ? UI.vert : UI.champ }} />}
            </View>
            {i < etapes.length - 1 ? <View style={{ width: 2, flex: 1, minHeight: 18, backgroundColor: fait ? UI.vert : UI.line }} /> : null}
          </View>
          <View style={{ flex: 1, paddingBottom: i < etapes.length - 1 ? 14 : 0 }}>
            <Text style={{ fontFamily: fait || courant ? F.b : F.m, fontSize: 13.5, color: fait || courant ? UI.ink : UI.soft }}>{e.titre}</Text>
            {e.detail ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 2 }}>{e.detail}</Text> : null}
          </View>
        </View>
      );
    })}
  </View>
);

const ORDRE_ETAPE = ['nouvelle', 'acceptee', 'prete_transfert', 'transfert_prepare', 'en_route'];

const suivi = (p) => {
  const statut = (fait, courant) => (fait ? 'fait' : courant ? 'courant' : 'a_venir');
  if (p.etape) {
    const rang = ORDRE_ETAPE.indexOf(p.etape);
    const refusee = p.etape === 'refusee';
    const creneauValide = rang > 1 || p.statut_validation_preparation === 'validee';
    return [
      { titre: 'Commande reçue', detail: dateHeure(p.date_commande), statut: 'fait' },
      { titre: refusee ? 'Refusée par la coopérative' : 'Acceptée', detail: refusee ? p.motif_refus : null, statut: refusee ? 'fait' : statut(rang >= 1, rang === 0) },
      ...(refusee ? [] : [
        { titre: 'Créneau de préparation validé', detail: p.date_fin_preparation_proposee ? `Fin prévue : ${dateHeure(p.date_fin_preparation_proposee)}` : null, statut: statut(creneauValide, rang === 1 && !creneauValide) },
        { titre: 'Prête pour le transfert', statut: statut(rang >= 2, rang === 1 && creneauValide) },
        { titre: 'Transfert préparé', detail: p.chauffeur_nom ? `${p.chauffeur_nom} · ${p.vehicule_plaque || ''}` : null, statut: statut(rang >= 3, rang === 2) },
        { titre: 'En route vers KivuGreen', detail: p.date_depart ? dateHeure(p.date_depart) : null, statut: statut(rang >= 4, rang === 3) },
      ]),
    ];
  }
  const e = p.etat_commande;
  return [
    { titre: 'Commande payée', detail: dateHeure(p.date_commande), statut: [2, 3, 4].includes(e) ? 'fait' : 'courant' },
    { titre: 'Remise au livreur', detail: e === 3 ? 'Présentez le QR de transfert au livreur' : null, statut: statut([2, 4].includes(e), e === 3) },
    { titre: 'Livrée au client', detail: e === 2 ? 'Confirmation attendue du livreur' : null, statut: statut(e === 4, e === 2) },
  ];
};

export const DetailsPreparationCommandeScreen = ({ route, navigation }) => {
  const [p, setP] = React.useState(route.params?.preparation || {});
  const [motifRefus, setMotifRefus] = React.useState('');
  const [refusOuvert, setRefusOuvert] = React.useState(false);
  const [jour, setJour] = React.useState('');
  const [heure, setHeure] = React.useState('');
  const [chauffeur, setChauffeur] = React.useState('');
  const [plaque, setPlaque] = React.useState('');
  const [transporteurs, setTransporteurs] = React.useState([]);
  const [idTransporteur, setIdTransporteur] = React.useState(null);
  const [envoi, setEnvoi] = React.useState(false);
  const [message, setMessage] = React.useState(null);

  const rafraichir = React.useCallback(() => {
    onRunExternalRQST({ method: 'GET', url: `/preparationscommande/list` }, (err, done) => {
      if (done && done.status === 200) {
        const trouve = (done.data?.rows || []).find((r) => r.transaction === p.transaction);
        if (trouve) setP(trouve);
      }
    });
  }, [p.transaction]);

  React.useEffect(() => {
    onRunExternalRQST({ method: 'GET', url: `/transporteurs/list/actifs` }, (err, done) => {
      if (done && done.status === 200) setTransporteurs(done.data?.rows || []);
    });
  }, []);

  const appeler = (suffixe, data, succes) => {
    setEnvoi(true);
    setMessage(null);
    onRunExternalRQST({ method: 'PUT', url: `/preparationscommande/${p.id}/${suffixe}`, data }, (err, done) => {
      setEnvoi(false);
      if (done && done.status === 200) { setMessage({ ton: 'bon', texte: succes }); rafraichir(); }
      else setMessage({ ton: 'critique', texte: done?.data?.message || "L'opération n'a pas abouti. Réessayez." });
    });
  };

  const erreur = (texte) => setMessage({ ton: 'critique', texte });

  const proposerCreneau = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(jour.trim()) || !/^\d{1,2}:\d{2}$/.test(heure.trim())) return erreur('Indiquez le jour (AAAA-MM-JJ) et l’heure (HH:mm) de fin de préparation.');
    const [h, m] = heure.trim().split(':');
    const iso = `${jour.trim()}T${deux(h)}:${m}:00`;
    if (isNaN(new Date(iso).getTime()) || new Date(iso) < new Date()) return erreur('Le créneau doit être une date future valide.');
    appeler('proposerpreparation', { date_fin_preparation_proposee: iso }, 'Créneau proposé. En attente de validation par KivuGreen.');
  };

  const choixRapide = (decalageJours, h) => {
    const d = new Date();
    d.setDate(d.getDate() + decalageJours);
    setJour(jourISO(d));
    setHeure(h);
  };

  const ph = PHASES[p.phase] || PHASES.a_livrer;
  const lignes = p.lignes || [];
  const actives = lignes.filter((l) => Number(l.state) !== 1);
  const devise = p.currency || 'CDF';
  const action = prochaineAction(p);
  const fiche = () => lignes.length && navigation.navigate(routes['detailscommande'], { item: lignes[0], group: lignes, id_transaction: p.transaction });

  // ---------------------------------------------------------------- actions
  let blocAction = null;
  if (p.etape === 'nouvelle' && p.phase === 'nouvelle') {
    blocAction = (
      <View style={{ gap: 10 }}>
        <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>Vérifiez le stock avant d’accepter. Un refus applique la pénalité prévue par KivuGreen.</Text>
        <Bouton label="Accepter la commande" icone="checkmark-circle-outline" onPress={() => appeler('accepter', {}, 'Commande acceptée. Proposez maintenant votre créneau de préparation.')} desactive={envoi} />
        {refusOuvert ? (
          <View style={{ gap: 8, padding: 12, borderRadius: 12, backgroundColor: STATUT.critique.bg }}>
            <Etiquette>Motif du refus</Etiquette>
            <TextInput value={motifRefus} onChangeText={setMotifRefus} placeholder="Ex. : rupture de stock" placeholderTextColor={UI.soft} style={champ} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Bouton label="Annuler" variante="contour" onPress={() => { setRefusOuvert(false); setMotifRefus(''); }} /></View>
              <View style={{ flex: 1 }}><Bouton label="Confirmer le refus" variante="danger" desactive={envoi}
                onPress={() => (motifRefus.trim() ? appeler('refuser', { motif_refus: motifRefus.trim() }, 'Commande refusée. La pénalité a été enregistrée.') : erreur('Le motif du refus est obligatoire.'))} /></View>
            </View>
          </View>
        ) : <Bouton label="Refuser…" icone="close-circle-outline" variante="danger" onPress={() => setRefusOuvert(true)} />}
      </View>
    );
  } else if (p.etape === 'acceptee' && p.phase === 'preparation') {
    if (p.statut_validation_preparation === 'en_attente') {
      blocAction = (
        <View style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, backgroundColor: STATUT.info.bg }}>
          <SafeIcon IconComponent={Ionicons} name="time-outline" size={18} color={STATUT.info.fg} />
          <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: STATUT.info.fg }}>
            Créneau proposé : fin le {dateHeure(p.date_fin_preparation_proposee)}. KivuGreen doit le valider avant que vous confirmiez la préparation.
          </Text>
        </View>
      );
    } else if (p.statut_validation_preparation === 'validee') {
      blocAction = (
        <View style={{ gap: 10 }}>
          <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>Créneau validé : fin le {dateHeure(p.date_fin_preparation_proposee)}. Confirmez dès que la marchandise est prête.</Text>
          <Bouton label="Confirmer : tout est prêt" icone="checkmark-done-outline" onPress={() => appeler('confirmerpret', {}, 'Préparation confirmée. Saisissez maintenant le transfert.')} desactive={envoi} />
        </View>
      );
    } else {
      blocAction = (
        <View style={{ gap: 10 }}>
          {p.statut_validation_preparation === 'refusee' ? (
            <View style={{ padding: 10, borderRadius: 10, backgroundColor: STATUT.attention.bg }}>
              <Text style={{ fontFamily: F.m, fontSize: 12.5, color: STATUT.attention.fg }}>Créneau refusé par KivuGreen{p.motif_refus_preparation ? ` : ${p.motif_refus_preparation}` : ''}. Proposez-en un autre.</Text>
            </View>
          ) : null}
          <Etiquette>Quand la préparation sera-t-elle terminée ?</Etiquette>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[['Aujourd’hui 17:00', 0, '17:00'], ['Demain 12:00', 1, '12:00'], ['Demain 17:00', 1, '17:00'], ['Dans 2 jours', 2, '12:00']].map(([l, j, h]) => (
              <Pressable key={l} onPress={() => choixRapide(j, h)} style={{ paddingVertical: 7, paddingHorizontal: 11, borderRadius: 999, borderWidth: 1, borderColor: UI.champ, backgroundColor: UI.blanc }}>
                <Text style={{ fontFamily: F.m, fontSize: 12, color: UI.ink }}>{l}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 3 }}><Etiquette>Jour</Etiquette><TextInput value={jour} onChangeText={setJour} placeholder="AAAA-MM-JJ" placeholderTextColor={UI.soft} style={champ} /></View>
            <View style={{ flex: 2 }}><Etiquette>Heure</Etiquette><TextInput value={heure} onChangeText={setHeure} placeholder="HH:mm" placeholderTextColor={UI.soft} style={champ} /></View>
          </View>
          <Bouton label="Proposer ce créneau" icone="calendar-outline" onPress={proposerCreneau} desactive={envoi} />
        </View>
      );
    }
  } else if (p.etape === 'prete_transfert' && p.phase === 'transfert') {
    blocAction = (
      <View style={{ gap: 10 }}>
        <View><Etiquette>Nom du chauffeur</Etiquette><TextInput value={chauffeur} onChangeText={setChauffeur} placeholder="Nom complet" placeholderTextColor={UI.soft} style={champ} /></View>
        <View><Etiquette>Plaque du véhicule</Etiquette><TextInput value={plaque} onChangeText={setPlaque} placeholder="Ex. : CGO-1234" placeholderTextColor={UI.soft} autoCapitalize="characters" style={champ} /></View>
        {transporteurs.length ? (
          <View>
            <Etiquette>Transporteur partenaire (facultatif)</Etiquette>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {transporteurs.map((t) => {
                const actif = idTransporteur === t.id;
                return (
                  <Pressable key={t.id} onPress={() => setIdTransporteur(actif ? null : t.id)} style={{ paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: actif ? UI.vert : UI.champ, backgroundColor: actif ? UI.vertPale : UI.blanc }}>
                    <Text style={{ fontFamily: F.m, fontSize: 12.5, color: actif ? UI.vert : UI.ink }}>{t.nom}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
        <Bouton label="Enregistrer le transfert" icone="document-text-outline" desactive={envoi}
          onPress={() => (chauffeur.trim() && plaque.trim()
            ? appeler('preparertransfert', { chauffeur_nom: chauffeur.trim(), vehicule_plaque: plaque.trim(), id_transporteur: idTransporteur }, 'Transfert enregistré. Validez le départ au chargement.')
            : erreur('Le nom du chauffeur et la plaque sont obligatoires.'))} />
      </View>
    );
  } else if (p.etape === 'transfert_prepare' && p.phase === 'transfert') {
    blocAction = (
      <View style={{ gap: 10 }}>
        <Ligne icone="person-outline" label="Chauffeur" valeur={p.chauffeur_nom || '—'} />
        <Ligne icone="car-outline" label="Véhicule" valeur={p.vehicule_plaque || '—'} />
        <Bouton label="Enregistrer le départ" icone="navigate-outline" onPress={() => appeler('depart', {}, 'Départ enregistré : la marchandise est en route vers KivuGreen.')} desactive={envoi} />
      </View>
    );
  } else if (p.phase === 'a_livrer' || p.phase === 'livraison') {
    blocAction = (
      <View style={{ gap: 10 }}>
        <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>
          {p.phase === 'a_livrer'
            ? 'Ouvrez la fiche commande pour choisir le livreur et afficher le QR de transfert.'
            : 'La commande est chez le livreur. Il confirmera la livraison avec le code du client.'}
        </Text>
        <Bouton label="Ouvrir la fiche commande" icone="receipt-outline" variante={p.phase === 'a_livrer' ? 'plein' : 'contour'} onPress={fiche} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Commande à traiter" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 14, width: '100%', maxWidth: 820, alignSelf: 'center' }}>
        {/* Résumé */}
        <Carte>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: STATUT[ph.ton].bg, alignItems: 'center', justifyContent: 'center' }}>
              <SafeIcon IconComponent={Ionicons} name={ph.icone} size={22} color={STATUT[ph.ton].fg} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>Référence</Text>
              <Text style={{ fontFamily: F.b, fontSize: 16, color: UI.ink, marginTop: 2 }}>{p.transaction || '—'}</Text>
              <View style={{ marginTop: 8 }}><Pastille label={ph.label} ton={ph.ton} icone={ph.icone} /></View>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
            <View style={{ flex: 1, padding: 12, borderRadius: 12, backgroundColor: UI.piste }}>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>Total</Text>
              <Text style={{ fontFamily: F.b, fontSize: 18, color: UI.ink, marginTop: 4 }} numberOfLines={1}>{montant(p.montant_total, devise)}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 2 }}>{p.nb_produits || actives.length} produit{(p.nb_produits || actives.length) > 1 ? 's' : ''}</Text>
            </View>
            <View style={{ flex: 1, padding: 12, borderRadius: 12, backgroundColor: UI.piste }}>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>Commandée le</Text>
              <Text style={{ fontFamily: F.b, fontSize: 14, color: UI.ink, marginTop: 4 }}>{dateHeure(p.date_commande)}</Text>
            </View>
          </View>
        </Carte>

        {p.risque_penalite ? (
          <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 14, backgroundColor: STATUT.critique.bg }}>
            <SafeIcon IconComponent={Ionicons} name="alert-circle-outline" size={18} color={STATUT.critique.fg} />
            <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: STATUT.critique.fg }}>Le créneau validé est dépassé sans confirmation : risque de pénalité. Confirmez la préparation au plus vite.</Text>
          </View>
        ) : null}

        {message ? (
          <View style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, backgroundColor: STATUT[message.ton].bg }}>
            <SafeIcon IconComponent={Ionicons} name={message.ton === 'bon' ? 'checkmark-circle-outline' : 'alert-circle-outline'} size={17} color={STATUT[message.ton].fg} />
            <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: STATUT[message.ton].fg }}>{message.texte}</Text>
          </View>
        ) : null}

        {/* Prochaine étape */}
        {blocAction ? (
          <Carte icone="flash-outline" titre="Prochaine étape" droite={envoi ? <ActivityIndicator size="small" color={UI.vert} /> : null}>
            {action ? <Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.ink, marginBottom: 10 }}>{action}</Text> : null}
            {blocAction}
          </Carte>
        ) : p.phase === 'refusee' ? (
          <Carte icone="ban-outline" titre="Commande refusée">
            <Ligne icone="chatbox-ellipses-outline" label="Motif" valeur={p.motif_refus || '—'} />
            <Ligne icone="cash-outline" label="Pénalité appliquée" valeur={p.penalite_appliquee != null ? montant(p.penalite_appliquee, devise) : '—'} />
          </Carte>
        ) : null}

        {/* Suivi */}
        <Carte icone="git-commit-outline" titre={p.etape ? 'Suivi de l’expédition' : 'Suivi de la commande'}>
          <Etapes etapes={suivi(p)} />
        </Carte>

        {/* Produits */}
        <Carte icone="basket-outline" titre="Produits commandés" droite={<Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{actives.length}</Text>}>
          {lignes.length ? lignes.map((l, i) => {
            const annulee = Number(l.state) === 1;
            return (
              <View key={l.id || i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: UI.line, opacity: annulee ? 0.5 : 1 }}>
                <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center' }}>
                  <SafeIcon IconComponent={Ionicons} name="leaf-outline" size={16} color={UI.vert} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink, textDecorationLine: annulee ? 'line-through' : 'none' }} numberOfLines={2}>{l.__tbl_ecom_produit?.produit || `Produit #${l.id_produit}`}</Text>
                  <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 1 }}>{nombre(l.qte, 2)} {l.__tbl_ecom_unitesmesure?.unity || ''} × {montant(l.prix_unit, l.currency || devise)}{annulee ? ' · annulée' : ''}</Text>
                </View>
                <Text style={{ fontFamily: F.b, fontSize: 13.5, color: UI.ink }}>{montant(l.prix_total, l.currency || devise)}</Text>
              </View>
            );
          }) : <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>Aucune ligne de commande trouvée pour cette référence.</Text>}
          {lignes.length ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: UI.line, paddingTop: 10, marginTop: 4 }}>
              <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink }}>Total</Text>
              <Text style={{ fontFamily: F.b, fontSize: 15, color: UI.ink }}>{montant(p.montant_total, devise)}</Text>
            </View>
          ) : null}
        </Carte>

        {/* Client */}
        <Carte icone="person-circle-outline" titre="Client & livraison">
          <Ligne icone="person-outline" label="Client" valeur={nomClient(p.client)} />
          <Ligne icone="call-outline" label="Téléphone" valeur={p.client?.phone || lignes[0]?.payament_phone || '—'} />
          <Ligne icone="navigate-outline" label="Mode de livraison" valeur={p.type_livraison?.type || '—'} />
          <Ligne icone="location-outline" label="Adresse" valeur={(lignes[0]?.shipped_to && !/non sp[ée]cifi/i.test(lignes[0].shipped_to)) ? lignes[0].shipped_to : 'Non précisée'} />
        </Carte>

        {lignes.length && !['a_livrer', 'livraison'].includes(p.phase) ? (
          <Bouton label="Voir la fiche commande complète" icone="receipt-outline" variante="contour" onPress={fiche} />
        ) : null}
      </ScrollView>
    </View>
  );
};
