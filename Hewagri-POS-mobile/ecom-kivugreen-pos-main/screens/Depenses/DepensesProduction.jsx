import * as React from 'react'
import { View, Text, TextInput, TouchableOpacity, FlatList, RefreshControl, ActivityIndicator } from 'react-native'
import { Title } from '../../components/Title/Title'
import { Colors } from '../../assets/colors/Colors'
import { btnPrimary, btnPrimaryLg, btnOutline, Spacing } from '../../assets/styles/Styles'
import { onRunExternalRQST } from '../../services/communications'
import Snackbar from 'react-native-snackbar'
import { formatDate } from '../../assets/helper/helper.all'

// Même convention que Credits.jsx/Approvisionnement : campagne A/B/C + année.
const SAISON_OPTIONS = [{ id: 'A', label: 'Saison A' }, { id: 'B', label: 'Saison B' }, { id: 'C', label: 'Saison C' }];
const ANNEE_COURANTE = new Date().getFullYear();
const ANNEES_OPTIONS = [0, 1, 2, 3, 4].map((o) => ANNEE_COURANTE - o);

// Mêmes 8 postes que helper.cashflowsaison.ts (LIBELLES_POSTES_DEPENSE).
const POSTES = [
  { id: 'semences_plants', label: 'Semences / plants' },
  { id: 'preparation_sol', label: 'Préparation du sol / labour' },
  { id: 'engrais_amendements', label: 'Engrais / amendements' },
  { id: 'protection_phytosanitaire', label: 'Protection phytosanitaire' },
  { id: 'main_oeuvre', label: "Main-d'œuvre" },
  { id: 'irrigation_eau', label: 'Irrigation / eau' },
  { id: 'recolte_transport_conditionnement', label: 'Récolte / transport / conditionnement' },
  { id: 'autres_charges', label: 'Autres charges' },
];

export const DepensesProductionScreen = ({ navigation, route }) => {
  const { memberId, idcooperative: idCoopParam } = route?.params || {};
  const idcooperative = idCoopParam || global.idcooperative || global.coopec?.id;

  const [campagne, setCampagne] = React.useState('A');
  const [annee, setAnnee] = React.useState(ANNEE_COURANTE);
  const [poste, setPoste] = React.useState('');
  const [montant, setMontant] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [depenses, setDepenses] = React.useState([]);
  const [cashflow, setCashflow] = React.useState(null);

  const __onLoad = React.useCallback(() => {
    if (!memberId) return;
    setIsLoading(true);
    onRunExternalRQST({ method: 'GET', url: `/depensesproduction/liste/${memberId}?campagne=${campagne}&annee=${annee}&id_cooperative=${idcooperative}` }, (err, done) => {
      if (done && done.status === 200) setDepenses(done.data?.rows || []);
    });
    onRunExternalRQST({ method: 'GET', url: `/depensesproduction/cashflow/${memberId}?campagne=${campagne}&annee=${annee}&id_cooperative=${idcooperative}` }, (err, done) => {
      setIsLoading(false);
      if (done && done.status === 200) setCashflow(done.data);
    });
  }, [memberId, campagne, annee, idcooperative]);

  React.useEffect(() => { __onLoad() }, [__onLoad]);

  const __onSubmit = () => {
    if (!poste || !montant || parseFloat(montant) <= 0) {
      Snackbar.show({ text: 'Choisissez un poste et un montant valide.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor });
      return;
    }
    setIsSubmitting(true);
    onRunExternalRQST({
      method: 'POST', url: `/depensesproduction/depense/add`,
      data: { id_user: memberId, id_cooperative: idcooperative, poste, montant: parseFloat(montant), campagne, annee, description: description || undefined }
    }, (err, done) => {
      setIsSubmitting(false);
      if (done && done.status === 200) {
        Snackbar.show({ text: 'Dépense enregistrée.', duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.successColor || '#2E7D32' });
        setPoste(''); setMontant(''); setDescription('');
        __onLoad();
      } else {
        Snackbar.show({ text: done?.data?.message || "Erreur lors de l'enregistrement.", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor });
      }
    });
  };

  return (
    <View style={{ backgroundColor: Colors.whiteColor, flex: 1 }}>
      <Title title="Dépenses de production" subtitle="Saison & cash flow" navigation={navigation} />
      <FlatList
        contentContainerStyle={{ padding: 15, paddingBottom: 60 }}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={__onLoad} colors={[Colors.primaryColor]} />}
        data={depenses}
        keyExtractor={(item) => String(item.id)}
        ListHeaderComponent={
          <View>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              {SAISON_OPTIONS.map((s) => (
                <TouchableOpacity key={s.id} onPress={() => setCampagne(s.id)} style={[campagne === s.id ? btnPrimary : btnOutline, { flex: 1, paddingVertical: 8 }]}>
                  <Text style={{ fontFamily: 'mons-b', fontSize: 12, textAlign: 'center', color: campagne === s.id ? Colors.whiteColor : Colors.primaryColor }}>{s.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              {ANNEES_OPTIONS.map((a) => (
                <TouchableOpacity key={a} onPress={() => setAnnee(a)} style={[annee === a ? btnPrimary : btnOutline, { paddingHorizontal: 12, paddingVertical: 6 }]}>
                  <Text style={{ fontFamily: 'mons-b', fontSize: 12, color: annee === a ? Colors.whiteColor : Colors.primaryColor }}>{a}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {cashflow && (
              <View style={{ padding: 12, borderRadius: 10, backgroundColor: cashflow.cash_flow_net >= 0 ? '#E8F5E9' : '#FDEDEC', marginBottom: 16 }}>
                <Text style={{ fontFamily: 'mons-b', fontSize: 14 }}>Cash flow de la saison : {cashflow.cash_flow_net} CDF</Text>
                <Text style={{ fontFamily: 'mons', fontSize: 12, marginTop: 4 }}>Revenus nets (approvisionnements) : {cashflow.total_revenus_net} CDF</Text>
                <Text style={{ fontFamily: 'mons', fontSize: 12 }}>Dépenses de production : {cashflow.total_depenses} CDF</Text>
                <Text style={{ fontFamily: 'mons', fontSize: 12 }}>Crédits membre pris cette saison : {cashflow.total_credits_saison} CDF</Text>
              </View>
            )}

            <Text style={{ fontFamily: 'mons-b', fontSize: 14, marginBottom: 8 }}>Nouvelle dépense</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {POSTES.map((p) => (
                <TouchableOpacity key={p.id} onPress={() => setPoste(p.id)} style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: 14, backgroundColor: poste === p.id ? Colors.primaryColor : Colors.pillColor }}>
                  <Text style={{ fontFamily: 'mons-b', fontSize: 11, color: poste === p.id ? Colors.whiteColor : Colors.darkColor }}>{p.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              placeholder="Montant (CDF)"
              value={montant}
              onChangeText={setMontant}
              keyboardType="numeric"
              style={{ borderColor: Colors.primaryColor, borderWidth: 1, borderRadius: 8, padding: 10, marginBottom: 8 }}
            />
            <TextInput
              placeholder="Description (optionnel)"
              value={description}
              onChangeText={setDescription}
              style={{ borderColor: Colors.primaryColor, borderWidth: 1, borderRadius: 8, padding: 10, marginBottom: 12 }}
            />
            <TouchableOpacity onPress={__onSubmit} disabled={isSubmitting} style={[btnPrimaryLg]}>
              {isSubmitting ? <ActivityIndicator color={Colors.whiteColor} /> : <Text style={{ fontFamily: 'mons-b', color: Colors.whiteColor, textAlign: 'center' }}>Enregistrer la dépense</Text>}
            </TouchableOpacity>

            <Text style={{ fontFamily: 'mons-b', fontSize: 14, marginTop: 20, marginBottom: 8 }}>Historique de la saison</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 0.5, borderBottomColor: '#ddd' }}>
            <View>
              <Text style={{ fontFamily: 'mons-b', fontSize: 13 }}>{POSTES.find((p) => p.id === item.poste)?.label || item.poste}</Text>
              <Text style={{ fontFamily: 'mons', fontSize: 11, color: Colors.greyColor }}>{formatDate({ date: item.createdAt })}</Text>
            </View>
            <Text style={{ fontFamily: 'mons-b', fontSize: 13 }}>{item.montant} {item.currency}</Text>
          </View>
        )}
      />
    </View>
  )
}
