import * as React from 'react';
import { View, Text, FlatList, RefreshControl, TouchableOpacity } from 'react-native';
import { Title } from '../../components/Title/Title';
import { onRunExternalRQST } from '../../services/communications';
import { Colors } from '../../assets/colors/Colors';
import { Spacing, cardElevated, badgeSuccess, badgeWarning, badgeDanger, badgePrimary } from '../../assets/styles/Styles';
import { EmptyList } from '../../components/Emptylist/com.emptylist';
import { routes } from '../../assets/helper/helper.routes';

const LIBELLE_ETAPE = {
    nouvelle: { label: 'Nouvelle', badge: badgeWarning },
    acceptee: { label: 'En préparation', badge: badgePrimary },
    refusee: { label: 'Refusée', badge: badgeDanger },
    prete_transfert: { label: 'Prête pour transfert', badge: badgeSuccess },
    transfert_prepare: { label: 'Transfert préparé', badge: badgeSuccess },
    en_route: { label: 'En route', badge: badgeSuccess },
};

/**
 * Commandes marketplace à traiter par la coopérative (POS) - accepter/
 * refuser, proposer un créneau de préparation, confirmer, transférer,
 * départ. Voir controller.preparationscommande.ts (backend) et
 * helper.preparationcommande.ts pour les transitions d'étape.
 */
export const PreparationsCommandeScreen = ({ navigation }) => {
    const [rows, setRows] = React.useState([]);
    const [isLoading, setIsLoading] = React.useState(false);

    const fetchList = React.useCallback(() => {
        setIsLoading(true);
        onRunExternalRQST({ method: 'GET', url: `/preparationscommande/list` }, (err, done) => {
            setIsLoading(false);
            if (done && done.status === 200) setRows(done.data?.rows || []);
        });
    }, []);

    // Rappels "quasi quotidiens" - déclenchés à l'ouverture de l'écran,
    // au plus une fois par 24h glissantes côté backend.
    const fetchRappels = React.useCallback(() => {
        onRunExternalRQST({ method: 'GET', url: `/preparationscommande/rappels` }, () => { });
    }, []);

    React.useEffect(() => {
        fetchList();
        fetchRappels();
    }, [fetchList, fetchRappels]);

    const nouvelles = rows.filter((r) => r.etape === 'nouvelle').length;

    const RenderItem = ({ item }) => {
        const etapeInfo = LIBELLE_ETAPE[item.etape] || LIBELLE_ETAPE.nouvelle;
        return (
            <TouchableOpacity
                onPress={() => navigation.navigate(routes['detailspreparationcommande'], { preparation: item })}
                style={[cardElevated, { marginHorizontal: Spacing.md, marginBottom: Spacing.sm, padding: Spacing.md }]}
            >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ fontFamily: 'mons-b', fontSize: 13 }}>Transaction: {item.transaction}</Text>
                    <View style={etapeInfo.badge}>
                        <Text style={{ fontFamily: 'mons-b', fontSize: 11 }}>{etapeInfo.label}</Text>
                    </View>
                </View>
                <Text style={{ fontFamily: 'mons', fontSize: 11, color: Colors.greyColor, marginTop: 4 }}>
                    {item.lignes?.length || 0} produit(s)
                </Text>
                {item.risque_penalite && (
                    <View style={[badgeDanger, { marginTop: 6, alignSelf: 'flex-start' }]}>
                        <Text style={{ fontFamily: 'mons-b', fontSize: 11 }}>⚠ Risque de pénalité : créneau dépassé</Text>
                    </View>
                )}
            </TouchableOpacity>
        );
    };

    return (
        <View style={{ backgroundColor: Colors.whiteColor, flex: 1 }}>
            <Title
                navigation={navigation}
                title={`Commandes à traiter ${nouvelles > 0 ? `(${nouvelles} nouvelle${nouvelles > 1 ? 's' : ''})` : ''}`}
                subtitle="Acceptation, préparation et transfert vers KivuGreen"
            />
            <FlatList
                contentContainerStyle={{ paddingVertical: Spacing.md, paddingBottom: 40 }}
                data={rows}
                keyExtractor={(item) => String(item.id)}
                renderItem={({ item }) => <RenderItem item={item} />}
                ListEmptyComponent={<EmptyList />}
                refreshControl={<RefreshControl refreshing={isLoading} onRefresh={fetchList} colors={[Colors.primaryColor]} />}
            />
        </View>
    );
};
