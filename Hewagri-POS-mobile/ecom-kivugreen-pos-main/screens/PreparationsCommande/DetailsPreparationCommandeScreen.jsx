import * as React from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import Snackbar from 'react-native-snackbar';
import { Title } from '../../components/Title/Title';
import { onRunExternalRQST } from '../../services/communications';
import { Colors } from '../../assets/colors/Colors';
import { Spacing, cardElevated, btnPrimary, btnPrimaryLg, btnOutline, btnDanger, badgeDanger, badgeWarning, badgeSuccess } from '../../assets/styles/Styles';

/**
 * Détail + actions d'une expédition (transaction + coopérative) - accepter/
 * refuser (motif + pénalité), proposer/suivre le créneau de préparation,
 * confirmer prêt, saisir chauffeur/plaque/transporteur, départ. Voir
 * controller.preparationscommande.ts côté backend.
 */
export const DetailsPreparationCommandeScreen = ({ route, navigation }) => {
    const [preparation, setPreparation] = React.useState(route.params?.preparation || {});
    const [motifRefus, setMotifRefus] = React.useState('');
    const [jourPreparation, setJourPreparation] = React.useState('');
    const [heurePreparation, setHeurePreparation] = React.useState('');
    const [chauffeurNom, setChauffeurNom] = React.useState('');
    const [vehiculePlaque, setVehiculePlaque] = React.useState('');
    const [transporteurs, setTransporteurs] = React.useState([]);
    const [idTransporteur, setIdTransporteur] = React.useState(null);
    const [isSaving, setIsSaving] = React.useState(false);

    const rafraichir = React.useCallback(() => {
        onRunExternalRQST({ method: 'GET', url: `/preparationscommande/list` }, (err, done) => {
            if (done && done.status === 200) {
                const trouve = (done.data?.rows || []).find((r) => r.id === preparation.id);
                if (trouve) setPreparation(trouve);
            }
        });
    }, [preparation.id]);

    React.useEffect(() => {
        onRunExternalRQST({ method: 'GET', url: `/transporteurs/list/actifs` }, (err, done) => {
            if (done && done.status === 200) setTransporteurs(done.data?.rows || []);
        });
    }, []);

    const appeler = (url, method, data, succesTexte) => {
        setIsSaving(true);
        onRunExternalRQST({ method, url, data }, (err, done) => {
            setIsSaving(false);
            if (done && done.status === 200) {
                Snackbar.show({ text: succesTexte, duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.successColor || '#2E7D32' });
                rafraichir();
            } else {
                Snackbar.show({ text: done?.data?.message || "Erreur lors de l'opération.", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor });
            }
        });
    };

    const onAccepter = () => appeler(`/preparationscommande/${preparation.id}/accepter`, 'PUT', {}, 'Commande acceptée.');

    const onRefuser = () => {
        if (!motifRefus.trim()) {
            Snackbar.show({ text: 'Le motif de refus est requis.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor });
            return;
        }
        appeler(`/preparationscommande/${preparation.id}/refuser`, 'PUT', { motif_refus: motifRefus.trim() }, 'Commande refusée, pénalité enregistrée.');
    };

    const onProposerPreparation = () => {
        if (!jourPreparation.trim() || !heurePreparation.trim()) {
            Snackbar.show({ text: 'Le jour et l\'heure de fin de préparation sont requis.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor });
            return;
        }
        const iso = `${jourPreparation.trim()}T${heurePreparation.trim()}:00`;
        appeler(`/preparationscommande/${preparation.id}/proposerpreparation`, 'PUT', { date_fin_preparation_proposee: iso }, 'Créneau proposé, en attente de validation KivuGreen.');
    };

    const onConfirmerPret = () => appeler(`/preparationscommande/${preparation.id}/confirmerpret`, 'PUT', {}, 'Préparation confirmée, prêt pour transfert.');

    const onPreparerTransfert = () => {
        if (!chauffeurNom.trim() || !vehiculePlaque.trim()) {
            Snackbar.show({ text: 'Le chauffeur et la plaque du véhicule sont requis.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor });
            return;
        }
        appeler(`/preparationscommande/${preparation.id}/preparertransfert`, 'PUT', { chauffeur_nom: chauffeurNom.trim(), vehicule_plaque: vehiculePlaque.trim(), id_transporteur: idTransporteur }, 'Transfert enregistré.');
    };

    const onDepart = () => appeler(`/preparationscommande/${preparation.id}/depart`, 'PUT', {}, 'Départ enregistré : marchandise en route vers KivuGreen.');

    const { etape, statut_validation_preparation, motif_refus, motif_refus_preparation, penalite_appliquee, date_fin_preparation_proposee, date_depart, lignes, risque_penalite } = preparation;

    return (
        <View style={{ backgroundColor: Colors.whiteColor, flex: 1 }}>
            <Title navigation={navigation} title={`Commande ${preparation.transaction || ''}`} subtitle="Préparation et transfert" />
            <ScrollView contentContainerStyle={{ padding: Spacing.md, paddingBottom: 60 }}>
                {risque_penalite && (
                    <View style={[badgeDanger, { marginBottom: Spacing.md, alignSelf: 'flex-start' }]}>
                        <Text style={{ fontFamily: 'mons-b', fontSize: 12 }}>⚠ Créneau dépassé sans confirmation - risque de pénalité</Text>
                    </View>
                )}

                <View style={[cardElevated, { padding: Spacing.md, marginBottom: Spacing.md }]}>
                    <Text style={{ fontFamily: 'mons-b', fontSize: 14, marginBottom: 6 }}>Produits ({lignes?.length || 0})</Text>
                    {(lignes || []).map((l, i) => (
                        <Text key={i} style={{ fontFamily: 'mons', fontSize: 12, color: Colors.greyColor }}>
                            {l.qte} x produit #{l.id_produit} - {l.prix_total} {l.currency}
                        </Text>
                    ))}
                </View>

                {etape === 'nouvelle' && (
                    <View style={[cardElevated, { padding: Spacing.md }]}>
                        <Text style={{ fontFamily: 'mons-b', fontSize: 14, marginBottom: Spacing.sm }}>Nouvelle commande</Text>
                        <TouchableOpacity onPress={onAccepter} style={[btnPrimaryLg, { marginBottom: Spacing.sm }]} disabled={isSaving}>
                            <Text style={{ fontFamily: 'mons-b', color: Colors.whiteColor }}>Accepter</Text>
                        </TouchableOpacity>
                        <Text style={{ fontFamily: 'mons-e', fontSize: 12, marginBottom: 4 }}>Motif de refus (si refusée)</Text>
                        <TextInput
                            value={motifRefus}
                            onChangeText={setMotifRefus}
                            placeholder="Ex: rupture de stock"
                            style={{ borderWidth: 1, borderColor: Colors.primaryColor, borderRadius: 8, padding: Spacing.sm, marginBottom: Spacing.sm }}
                        />
                        <TouchableOpacity onPress={onRefuser} style={btnDanger} disabled={isSaving}>
                            <Text style={{ fontFamily: 'mons-b', color: Colors.whiteColor }}>Refuser (pénalité appliquée)</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {etape === 'acceptee' && statut_validation_preparation !== 'validee' && (
                    <View style={[cardElevated, { padding: Spacing.md }]}>
                        <Text style={{ fontFamily: 'mons-b', fontSize: 14, marginBottom: Spacing.sm }}>Proposer le créneau de fin de préparation</Text>
                        {statut_validation_preparation === 'refusee' && motif_refus_preparation && (
                            <View style={[badgeWarning, { marginBottom: Spacing.sm, alignSelf: 'flex-start' }]}>
                                <Text style={{ fontFamily: 'mons-b', fontSize: 11 }}>Créneau refusé par KivuGreen : {motif_refus_preparation}</Text>
                            </View>
                        )}
                        {statut_validation_preparation === 'en_attente' ? (
                            <Text style={{ fontFamily: 'mons', fontSize: 12, color: Colors.greyColor }}>
                                Créneau proposé ({date_fin_preparation_proposee ? new Date(date_fin_preparation_proposee).toLocaleString('fr-FR') : '---'}) - en attente de validation KivuGreen.
                            </Text>
                        ) : (
                            <>
                                <Text style={{ fontFamily: 'mons-e', fontSize: 12, marginBottom: 4 }}>Jour (AAAA-MM-JJ)</Text>
                                <TextInput value={jourPreparation} onChangeText={setJourPreparation} placeholder="2026-01-15" style={{ borderWidth: 1, borderColor: Colors.primaryColor, borderRadius: 8, padding: Spacing.sm, marginBottom: Spacing.sm }} />
                                <Text style={{ fontFamily: 'mons-e', fontSize: 12, marginBottom: 4 }}>Heure (HH:mm)</Text>
                                <TextInput value={heurePreparation} onChangeText={setHeurePreparation} placeholder="14:30" style={{ borderWidth: 1, borderColor: Colors.primaryColor, borderRadius: 8, padding: Spacing.sm, marginBottom: Spacing.sm }} />
                                <TouchableOpacity onPress={onProposerPreparation} style={btnPrimaryLg} disabled={isSaving}>
                                    <Text style={{ fontFamily: 'mons-b', color: Colors.whiteColor }}>Proposer ce créneau</Text>
                                </TouchableOpacity>
                            </>
                        )}
                    </View>
                )}

                {etape === 'acceptee' && statut_validation_preparation === 'validee' && (
                    <View style={[cardElevated, { padding: Spacing.md }]}>
                        <View style={[badgeSuccess, { marginBottom: Spacing.sm, alignSelf: 'flex-start' }]}>
                            <Text style={{ fontFamily: 'mons-b', fontSize: 11 }}>
                                Créneau validé : {date_fin_preparation_proposee ? new Date(date_fin_preparation_proposee).toLocaleString('fr-FR') : '---'}
                            </Text>
                        </View>
                        <TouchableOpacity onPress={onConfirmerPret} style={btnPrimaryLg} disabled={isSaving}>
                            <Text style={{ fontFamily: 'mons-b', color: Colors.whiteColor }}>Confirmer : tout est prêt</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {etape === 'prete_transfert' && (
                    <View style={[cardElevated, { padding: Spacing.md }]}>
                        <Text style={{ fontFamily: 'mons-b', fontSize: 14, marginBottom: Spacing.sm }}>Transfert vers KivuGreen</Text>
                        <Text style={{ fontFamily: 'mons-e', fontSize: 12, marginBottom: 4 }}>Nom du chauffeur</Text>
                        <TextInput value={chauffeurNom} onChangeText={setChauffeurNom} style={{ borderWidth: 1, borderColor: Colors.primaryColor, borderRadius: 8, padding: Spacing.sm, marginBottom: Spacing.sm }} />
                        <Text style={{ fontFamily: 'mons-e', fontSize: 12, marginBottom: 4 }}>Plaque du véhicule</Text>
                        <TextInput value={vehiculePlaque} onChangeText={setVehiculePlaque} placeholder="CGO-1234" style={{ borderWidth: 1, borderColor: Colors.primaryColor, borderRadius: 8, padding: Spacing.sm, marginBottom: Spacing.sm }} />
                        <Text style={{ fontFamily: 'mons-e', fontSize: 12, marginBottom: 6 }}>Transporteur partenaire (optionnel)</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginBottom: Spacing.sm }}>
                            {transporteurs.map((t) => (
                                <TouchableOpacity key={t.id} onPress={() => setIdTransporteur(idTransporteur === t.id ? null : t.id)} style={idTransporteur === t.id ? btnPrimary : btnOutline}>
                                    <Text style={{ fontFamily: 'mons-b', fontSize: 12, color: idTransporteur === t.id ? Colors.whiteColor : Colors.primaryColor }}>{t.nom}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <TouchableOpacity onPress={onPreparerTransfert} style={btnPrimaryLg} disabled={isSaving}>
                            <Text style={{ fontFamily: 'mons-b', color: Colors.whiteColor }}>Enregistrer le transfert</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {etape === 'transfert_prepare' && (
                    <View style={[cardElevated, { padding: Spacing.md }]}>
                        <Text style={{ fontFamily: 'mons', fontSize: 12, color: Colors.greyColor, marginBottom: Spacing.sm }}>
                            Chauffeur : {preparation.chauffeur_nom} · Plaque : {preparation.vehicule_plaque}
                        </Text>
                        <TouchableOpacity onPress={onDepart} style={btnPrimaryLg} disabled={isSaving}>
                            <Text style={{ fontFamily: 'mons-b', color: Colors.whiteColor }}>🚚 Départ</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {etape === 'en_route' && (
                    <View style={[badgeSuccess, { padding: Spacing.md, alignSelf: 'flex-start' }]}>
                        <Text style={{ fontFamily: 'mons-b', fontSize: 13 }}>
                            En route depuis le {date_depart ? new Date(date_depart).toLocaleString('fr-FR') : '---'}
                        </Text>
                    </View>
                )}

                {etape === 'refusee' && (
                    <View style={[badgeDanger, { padding: Spacing.md, alignSelf: 'flex-start' }]}>
                        <Text style={{ fontFamily: 'mons-b', fontSize: 13 }}>Refusée : {motif_refus} (pénalité : {penalite_appliquee})</Text>
                    </View>
                )}

                {isSaving && <ActivityIndicator color={Colors.primaryColor} style={{ marginTop: Spacing.md }} />}
            </ScrollView>
        </View>
    );
};
