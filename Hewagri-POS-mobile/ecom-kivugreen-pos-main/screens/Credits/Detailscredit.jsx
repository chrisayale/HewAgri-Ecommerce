import * as React from 'react';
import { View, Text, Pressable, ScrollView, ActivityIndicator, useWindowDimensions } from 'react-native';
import { Title } from '../../components/Title/Title';
import { routes } from '../../assets/helper/helper.routes';
import { onRunExternalRQST } from '../../services/communications';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import {
  UI, F, ombre, STATUT, ETATS_CREDIT, REMBOURSEMENT, NIVEAU_DSCR, Pastille, nombre, montant, dateCourte, duree, nomComplet, initiales,
  estMembre, enListe, enObjet, decouperMotif, referenceCredit, echeanceTheorique, libelleMotif, libelleGarantie, useReferentielCredit,
} from './creditUI';

/**
 * Détail d'une demande de crédit (lecture seule côté POS) : montant et
 * conditions, avancement, objet, garanties, capacité de remboursement
 * (cash flow et DSCR figés à la demande), remboursement, demandeur et son
 * historique. Accepte { item } (liste) ou { creditId } (profil membre).
 */

const MOIS_PAR_SAISON = 4; // même approximation que helper.cashflowbancable.ts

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

const Ligne = ({ icone, label, valeur, fort }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
    {icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={15} color={UI.muted} /> : null}
    <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted }}>{label}</Text>
    <Text style={{ flex: 1, textAlign: 'right', fontFamily: fort ? F.b : F.m, fontSize: 13, color: UI.ink }} numberOfLines={2}>{valeur}</Text>
  </View>
);

const Tuile = ({ label, valeur, detail }) => (
  <View style={{ flexGrow: 1, flexBasis: '22%', minWidth: 130, padding: 12, borderRadius: 12, backgroundColor: UI.piste }}>
    <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{label}</Text>
    <Text style={{ fontFamily: F.b, fontSize: 14.5, color: UI.ink, marginTop: 4 }} numberOfLines={1}>{valeur}</Text>
    {detail ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 2 }} numberOfLines={1}>{detail}</Text> : null}
  </View>
);

const Note = ({ ton = 'neutre', icone = 'information-circle-outline', children }) => (
  <View style={{ flexDirection: 'row', gap: 8, padding: 12, borderRadius: 12, backgroundColor: STATUT[ton].bg }}>
    <SafeIcon IconComponent={Ionicons} name={icone} size={16} color={STATUT[ton].fg} />
    <Text style={{ flex: 1, fontFamily: F.m, fontSize: 12.5, color: STATUT[ton].fg }}>{children}</Text>
  </View>
);

const Etapes = ({ etapes }) => (
  <View>
    {etapes.map((e, i) => {
      const fait = e.statut === 'fait', courant = e.statut === 'courant', echec = e.statut === 'echec';
      const fond = echec ? STATUT.critique.fg : fait ? UI.vert : courant ? UI.vertPale : UI.piste;
      return (
        <View key={e.titre} style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ alignItems: 'center' }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: fond, borderWidth: courant ? 2 : 0, borderColor: UI.vert }}>
              {fait || echec ? <SafeIcon IconComponent={Ionicons} name={echec ? 'close' : 'checkmark'} size={14} color={UI.blanc} /> : <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: courant ? UI.vert : UI.champ }} />}
            </View>
            {i < etapes.length - 1 ? <View style={{ width: 2, flex: 1, minHeight: 18, backgroundColor: fait ? UI.vert : UI.line }} /> : null}
          </View>
          <View style={{ flex: 1, paddingBottom: i < etapes.length - 1 ? 14 : 0 }}>
            <Text style={{ fontFamily: fait || courant || echec ? F.b : F.m, fontSize: 13.5, color: echec ? STATUT.critique.fg : fait || courant ? UI.ink : UI.soft }}>{e.titre}</Text>
            {e.detail ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 2 }}>{e.detail}</Text> : null}
          </View>
        </View>
      );
    })}
  </View>
);

const avancement = (c) => {
  const s = c.status;
  const st = (fait, courant) => (fait ? 'fait' : courant ? 'courant' : 'a_venir');
  const r = c.statut_remboursement;
  return [
    { titre: 'Demande déposée', detail: dateCourte(c.createdat || c.created_at), statut: 'fait' },
    { titre: 'Examen du dossier', detail: s === 0 ? 'En attente de prise en charge' : s === 2 ? 'Dossier en cours d’analyse' : null, statut: st(s === 1 || s === 3, s === 0 || s === 2) },
    s === 3
      ? { titre: 'Demande rejetée', statut: 'echec' }
      : { titre: 'Crédit accordé', detail: c.date_validation ? `Le ${dateCourte(c.date_validation)}` : null, statut: st(s === 1, false) },
    ...(s === 3 ? [] : [{
      titre: r === 'defaut' ? 'Remboursement en défaut' : 'Remboursement soldé',
      detail: r === 'solde' && c.date_remboursement_effectif ? `Le ${dateCourte(c.date_remboursement_effectif)}` : r === 'en_cours' ? `Échéance : ${dateCourte(echeanceTheorique(c))}` : null,
      statut: r === 'defaut' ? 'echec' : st(r === 'solde', r === 'en_cours'),
    }]),
  ];
};

const age = (d) => {
  const n = new Date(d);
  if (!d || isNaN(n.getTime())) return null;
  const a = new Date().getFullYear() - n.getFullYear() - (new Date() < new Date(new Date().getFullYear(), n.getMonth(), n.getDate()) ? 1 : 0);
  return a > 0 && a < 120 ? a : null;
};

const KYC = { verifie: { label: 'Identité vérifiée', ton: 'bon' }, en_attente: { label: 'Vérification en attente', ton: 'attention' }, rejete: { label: 'Vérification rejetée', ton: 'critique' } };

export const DetailsCreditScreen = ({ navigation, route }) => {
  const { width } = useWindowDimensions();
  const large = width >= 900;
  const referentiel = useReferentielCredit();
  const initial = route?.params?.item || null;
  const creditId = route?.params?.creditId || initial?.id;
  const [c, setC] = React.useState(initial);
  const [chargement, setChargement] = React.useState(!initial);
  const [historique, setHistorique] = React.useState(null);
  const { id: idcooperative } = global.coopec || {};

  // Données fraîches (et seul chemin quand on arrive avec { creditId }).
  React.useEffect(() => {
    if (!idcooperative || !creditId) { setChargement(false); return; }
    onRunExternalRQST({ method: 'GET', url: `/credits/bycooperative/${idcooperative}` }, (err, done) => {
      setChargement(false);
      const trouve = done && done.status === 200 ? (done.data?.rows || []).find((x) => x.id === creditId) : null;
      if (trouve) setC(trouve);
    });
  }, [idcooperative, creditId]);

  const idMembre = c && estMembre(c) ? c.id_user : null;
  React.useEffect(() => {
    if (!idMembre) return;
    onRunExternalRQST({ method: 'GET', url: `/credits/bymember/${idMembre}` }, (err, done) => {
      if (done && done.status === 200) setHistorique(done.data?.rows || []);
    });
  }, [idMembre]);

  if (!c) {
    return (
      <View style={{ flex: 1, backgroundColor: UI.bg }}>
        <Title navigation={navigation} title="Demande de crédit" />
        <View style={{ padding: 40, alignItems: 'center' }}>
          {chargement ? <ActivityIndicator color={UI.vert} /> : <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.muted }}>Demande introuvable pour votre coopérative.</Text>}
        </View>
      </View>
    );
  }

  const etat = ETATS_CREDIT[c.status] || ETATS_CREDIT[0];
  const membre = estMembre(c);
  const u = c.__tbl_ecom_user || {};
  const coop = c.__tbl_ecom_cooperative || {};
  const nom = membre ? nomComplet(u) || 'Membre' : coop.cooperative || 'Coopérative';
  const devise = c.currency || 'CDF';
  const { objet } = decouperMotif(c.motif);
  const codes = enListe(c.motifs);
  const garanties = enListe(c.garanties);
  const totalGaranties = garanties.reduce((s, g) => s + (Number(g.valeur_cdf) || 0), 0);
  const cashflow = enObjet(c.cashflow_snapshot);
  const dscr = c.dscr_snapshot != null ? Number(c.dscr_snapshot) : null;
  const niveau = dscr == null ? null : dscr >= 1.5 ? 'solide' : dscr >= 1.1 ? 'modere' : 'tendu';
  const nbSaisons = Math.max(1, (Number(c.periode_remboursement) || 0) / MOIS_PAR_SAISON);
  const echeanceSaison = (Number(c.montant) || 0) / nbSaisons;
  const echeance = echeanceTheorique(c);
  const remb = c.statut_remboursement ? REMBOURSEMENT[c.statut_remboursement] : null;
  const banquesCibles = enListe(c.banques_cibles);
  const autres = (historique || []).filter((x) => x.id !== c.id);
  const kyc = KYC[u.statut_verification];
  const ageMembre = age(u.date_naiss);

  const colonneGauche = (
    <>
      {/* Avancement */}
      <Carte icone="git-commit-outline" titre="Avancement du dossier">
        <Etapes etapes={avancement(c)} />
      </Carte>

      {/* Objet */}
      <Carte icone="pricetags-outline" titre="Objet du financement">
        {codes.length ? (
          <View style={{ gap: 8 }}>
            {codes.map((code) => (
              <View key={code} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: UI.vert }} />
                <Text style={{ flex: 1, fontFamily: F.m, fontSize: 13.5, color: UI.ink }}>{libelleMotif(referentiel, code, c.motif_autre)}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={{ fontFamily: F.m, fontSize: 13.5, color: UI.ink, lineHeight: 20 }}>{objet || 'Motif non précisé'}</Text>
        )}
        {codes.length && objet ? <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 10, lineHeight: 18 }}>{objet}</Text> : null}
      </Carte>

      {/* Garanties */}
      <Carte icone="shield-checkmark-outline" titre="Garanties proposées" droite={totalGaranties ? <Text style={{ fontFamily: F.b, fontSize: 13, color: UI.ink }}>{montant(totalGaranties, 'CDF')}</Text> : null}>
        {garanties.length ? garanties.map((g, i) => (
          <View key={`${g.code}${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: UI.line }}>
            <SafeIcon IconComponent={Ionicons} name="shield-outline" size={15} color={UI.vert} />
            <Text style={{ flex: 1, fontFamily: F.m, fontSize: 13, color: UI.ink }}>{libelleGarantie(referentiel, g)}</Text>
            <Text style={{ fontFamily: F.m, fontSize: 12.5, color: g.valeur_cdf ? UI.ink : UI.soft }}>{g.valeur_cdf ? montant(g.valeur_cdf, 'CDF') : 'Valeur non estimée'}</Text>
          </View>
        )) : (
          <Note ton={c.a_garantie === false ? 'attention' : 'neutre'}>
            {c.a_garantie === false ? 'Le demandeur ne propose aucune garantie.' : 'Garanties non renseignées : demande déposée avant le nouveau formulaire.'}
          </Note>
        )}
      </Carte>
    </>
  );

  const colonneDroite = (
    <>
      {/* Capacité de remboursement */}
      <Carte icone="pulse-outline" titre="Capacité de remboursement">
        {dscr != null ? (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 64, height: 64, borderRadius: 16, backgroundColor: STATUT[NIVEAU_DSCR[niveau].ton].bg, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: F.b, fontSize: 18, color: STATUT[NIVEAU_DSCR[niveau].ton].fg }}>{nombre(dscr, 2)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Pastille label={NIVEAU_DSCR[niveau].label} ton={NIVEAU_DSCR[niveau].ton} />
                <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted, marginTop: 6 }}>DSCR : {NIVEAU_DSCR[niveau].aide}</Text>
              </View>
            </View>
            {cashflow ? (
              <View>
                <Ligne label="Encaissements (historique)" valeur={montant(cashflow.total_encaissements_cdf, 'CDF')} />
                <Ligne label="Décaissements (historique)" valeur={montant(cashflow.total_decaissements_cdf, 'CDF')} />
                <Ligne label="Cash flow net moyen / saison" valeur={montant(cashflow.cash_flow_net_moyen_par_saison_cdf, 'CDF')} fort />
                <Ligne label="Saisons analysées" valeur={nombre((cashflow.par_saison || []).length)} />
              </View>
            ) : null}
            <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft }}>Calcul figé à la date de la demande.</Text>
          </View>
        ) : (
          <Note>Analyse non disponible : la demande précède le calcul automatique du cash flow. Consultez « Dépenses & cash flow » du membre.</Note>
        )}
        <View style={{ borderTopWidth: 1, borderTopColor: UI.line, marginTop: 12, paddingTop: 6 }}>
          <Ligne label="Échéance indicative / saison" valeur={montant(echeanceSaison, devise)} />
          <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.soft }}>Montant réparti sur {nombre(nbSaisons, 1)} saison{nbSaisons > 1 ? 's' : ''} (≈ 4 mois chacune), hors intérêts.</Text>
        </View>
      </Carte>

      {/* Banques */}
      <Carte icone="business-outline" titre="Financement">
        <Ligne icone="business-outline" label="Banque" valeur={c.__tbl_ecom_bank?.bank || 'Non attribuée'} />
        <Ligne icone="send-outline" label="Diffusée à" valeur={banquesCibles.length ? `${banquesCibles.length} banque${banquesCibles.length > 1 ? 's' : ''} ciblée${banquesCibles.length > 1 ? 's' : ''}` : 'Toutes les banques partenaires'} />
        <Ligne icone="checkmark-done-outline" label="Validation bancaire" valeur={c.validated_by_bank ? 'Validée par la banque' : 'Pas encore'} />
        {c.status === 1 ? (
          <>
            <Ligne icone="flag-outline" label="Remboursement" valeur={remb ? remb.label : 'Non démarré'} fort />
            <Ligne icone="calendar-outline" label="Échéance" valeur={dateCourte(echeance)} />
            {c.date_remboursement_effectif ? <Ligne icone="calendar-clear-outline" label="Soldé le" valeur={dateCourte(c.date_remboursement_effectif)} /> : null}
            {Number(c.retard_max_jours) > 0 ? <Ligne icone="alert-circle-outline" label="Retard maximal" valeur={`${nombre(c.retard_max_jours)} jours`} /> : null}
          </>
        ) : null}
      </Carte>

      {/* Demandeur */}
      {membre ? (
        <Carte icone="person-circle-outline" titre="Demandeur" droite={kyc ? <Pastille label={kyc.label} ton={kyc.ton} /> : null}>
          <Ligne icone="call-outline" label="Téléphone" valeur={u.phone || '—'} />
          {u.email ? <Ligne icone="mail-outline" label="E-mail" valeur={u.email} /> : null}
          <Ligne icone="person-outline" label="Sexe · âge" valeur={`${u.sexe === 'F' ? 'Femme' : u.sexe === 'M' ? 'Homme' : '—'}${ageMembre ? ` · ${ageMembre} ans` : ''}`} />
          <Ligne icone="leaf-outline" label="Surface cultivée" valeur={u.hectare_cultive ? `${nombre(u.hectare_cultive, 2)} ha` : '—'} />
          <Ligne icone="people-outline" label="Ancienneté" valeur={u.anciennete_cooperative ? `${nombre(u.anciennete_cooperative)} an${u.anciennete_cooperative > 1 ? 's' : ''}` : u.annee_adhesion ? `Depuis ${u.annee_adhesion}` : '—'} />
          <Ligne icone="wallet-outline" label="Cotisations versées" valeur={montant(u.cotisations_cooperative, 'CDF')} />
          <View style={{ marginTop: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>Profil KYC complété</Text>
              <Text style={{ fontFamily: F.b, fontSize: 12, color: UI.ink }}>{nombre(u.kyc_completion)} %</Text>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: UI.piste, marginTop: 6, overflow: 'hidden' }}>
              <View style={{ width: `${Math.min(100, Math.max(0, Number(u.kyc_completion) || 0))}%`, height: 6, backgroundColor: UI.vert }} />
            </View>
          </View>
        </Carte>
      ) : (
        <Carte icone="business-outline" titre="Coopérative demandeuse">
          <Ligne icone="ribbon-outline" label="Sigle" valeur={coop.sigle || '—'} />
          <Ligne icone="document-text-outline" label="N° d’enregistrement" valeur={coop.num_enregistrement || '—'} />
          <Ligne icone="call-outline" label="Téléphone" valeur={coop.phone || '—'} />
          <Ligne icone="location-outline" label="Adresse" valeur={coop.adresse || '—'} />
        </Carte>
      )}

      {/* Historique */}
      {membre ? (
        <Carte icone="time-outline" titre="Autres demandes du membre" droite={historique ? <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{autres.length}</Text> : <ActivityIndicator size="small" color={UI.vert} />}>
          {historique && !autres.length ? <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted }}>Première demande de crédit de ce membre.</Text> : null}
          {autres.slice(0, 4).map((x, i) => {
            const e = ETATS_CREDIT[x.status] || ETATS_CREDIT[0];
            return (
              <Pressable key={x.id} onPress={() => navigation.push ? navigation.push(routes['detailscredit'], { item: { ...x, __tbl_ecom_user: x.__tbl_ecom_user || u, __tbl_ecom_cooperative: x.__tbl_ecom_cooperative || coop } }) : null}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: UI.line }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.ink }}>{montant(x.montant, x.currency)}</Text>
                  <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted }}>{referenceCredit(x)} · {dateCourte(x.createdat || x.created_at)}</Text>
                </View>
                <Pastille label={e.label} ton={e.ton} />
              </Pressable>
            );
          })}
          {autres.length ? (
            <Pressable onPress={() => navigation.navigate(routes['listcreditsbyuser'], { item: u, id_user: c.id_user })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
              <Text style={{ fontFamily: F.b, fontSize: 12.5, color: UI.vert }}>Voir toutes ses demandes</Text>
              <SafeIcon IconComponent={Ionicons} name="arrow-forward" size={14} color={UI.vert} />
            </Pressable>
          ) : null}
        </Carte>
      ) : null}
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <Title navigation={navigation} title="Demande de crédit" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 14, width: '100%', maxWidth: 1100, alignSelf: 'center' }}>
        {/* En-tête */}
        <Carte>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: membre ? UI.vertPale : '#EEE9F7', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: F.b, fontSize: 17, color: membre ? UI.vert : '#5B3A9A' }}>{initiales(nom)}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: F.b, fontSize: 16, color: UI.ink }} numberOfLines={1}>{nom}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 2 }}>{referenceCredit(c)}</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
            <Pastille label={etat.label} ton={etat.ton} icone={etat.icone} />
            <Pastille label={membre ? 'Crédit membre' : 'Crédit coopérative'} icone={membre ? 'person-outline' : 'business-outline'} />
            {remb && c.status === 1 ? <Pastille label={remb.label} ton={remb.ton} icone={remb.icone} /> : null}
          </View>
          <Text style={{ fontFamily: F.r, fontSize: 12.5, color: UI.muted, marginTop: 16 }}>Montant demandé</Text>
          <Text style={{ fontFamily: F.b, fontSize: 28, color: UI.ink, marginTop: 2 }}>{montant(c.montant, devise)}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
            <Tuile label="Durée" valeur={duree(c.periode_remboursement)} detail={Number(c.periode_remboursement) >= 12 ? `${nombre(c.periode_remboursement)} mois` : 'Remboursement'} />
            <Tuile label="Échéance" valeur={dateCourte(echeance)} detail={c.date_echeance ? 'Fixée à la validation' : 'Estimée'} />
            <Tuile label="Saison" valeur={c.campagne ? `Saison ${c.campagne}` : '—'} detail={c.annee ? String(c.annee) : 'Non précisée'} />
            <Tuile label="Déposée le" valeur={dateCourte(c.createdat || c.created_at)} />
          </View>
        </Carte>

        {c.status === 3 ? <Note ton="critique" icone="close-circle-outline">Cette demande a été rejetée.</Note> : null}
        {c.statut_remboursement === 'defaut' ? <Note ton="critique" icone="alert-circle-outline">Crédit en défaut de remboursement{Number(c.retard_max_jours) > 0 ? ` (retard maximal : ${nombre(c.retard_max_jours)} jours)` : ''}.</Note> : null}

        {large ? (
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
            <View style={{ flex: 1, gap: 14 }}>{colonneGauche}</View>
            <View style={{ flex: 1, gap: 14 }}>{colonneDroite}</View>
          </View>
        ) : (
          <>{colonneGauche}{colonneDroite}</>
        )}
      </ScrollView>
    </View>
  );
};
