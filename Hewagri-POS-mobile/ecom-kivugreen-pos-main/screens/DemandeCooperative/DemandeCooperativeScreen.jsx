import * as React from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Colors } from '../../assets/colors/Colors';
import { Dims } from '../../assets/dimensions/Dimemensions';
import { Footer } from '../../components/Footer/comp.footer';
import { Title } from '../../components/Title/Title';
import { CustomDropdown } from '../../components/CustomDropdown/CustomDropdown';
import Toast from 'react-native-toast-message';
import { onRunExternalRQST } from '../../services/communications';

// Mêmes règles que controller.cooperatives.ts validerMoyensPaiement() :
// Mobile Money 1 à 4 entrées obligatoires, comptes bancaires 0 à 4 facultatifs.
const OPERATEURS_MOBILE_MONEY = ['Airtel Money', 'M-Pesa', 'Orange Money', 'Afrimoney'].map((v) => ({ id: v, label: v }));
const BANQUES_CONNUES = ['Equity BCDC', 'Rawbank', 'Trust Merchant Bank (TMB)', 'FIBANK', 'Ecobank'];
const BANQUES_OPTIONS = [...BANQUES_CONNUES.map((v) => ({ id: v, label: v })), { id: '__autre__', label: 'Autre (saisir)...' }];

// Mêmes règles que validerComiteGestion/validerCulturesCultivees/
// validerParcellesCommunautaires côté backend.
const ROLES_COMITE = ['Président/Coordonnateur', 'Vice-président/Vice-coordonnateur', 'Secrétaire général', 'Comptable/Trésorerie', 'Conseiller/Conseillère', 'Opérateur POS/Informaticien', 'Autre'].map((v) => ({ id: v, label: v }));
const CULTURES_CONNUES = ['Manioc', 'Maïs', 'Haricot', 'Riz', 'Café', 'Cacao', 'Banane', 'Arachide', 'Palmier à huile', 'Légumes maraîchers'];

// Formulaire de demande de création de coopérative - ne crée JAMAIS une
// coopérative active : le backend force toujours statut='en_attente'
// (voir controller.cooperatives.ts demande()). Seul un super_admin peut la
// valider depuis l'espace admin.
export const DemandeCooperativeScreen = ({ navigation }) => {
    const [cooperative, setCooperative] = React.useState('');
    const [sigle, setSigle] = React.useState('');
    const [phone, setPhone] = React.useState('');
    const [adresse, setAdresse] = React.useState('');
    const [description, setDescription] = React.useState('');
    const [nombreMembresDeclares, setNombreMembresDeclares] = React.useState('');
    const [dateCreation, setDateCreation] = React.useState('');
    const [pin, setPin] = React.useState('');
    const [confirmPin, setConfirmPin] = React.useState('');
    const [mobileMoney, setMobileMoney] = React.useState([{ operateur: '', numero: '', nom_compte: '' }]);
    const [comptesBancaires, setComptesBancaires] = React.useState([]);
    const [bankCustom, setBankCustom] = React.useState({});
    const [comiteGestion, setComiteGestion] = React.useState([]);
    const [culturesCultivees, setCulturesCultivees] = React.useState([]);
    const [cultureLibre, setCultureLibre] = React.useState('');
    const [aParcellesCommunautaires, setAParcellesCommunautaires] = React.useState(false);
    const [parcellesCommunautaires, setParcellesCommunautaires] = React.useState([]);
    const [isLoading, setIsLoading] = React.useState(false);
    const [error, setError] = React.useState('');

    const inputStyle = {
        borderWidth: 1,
        borderColor: Colors.borderColor || '#ddd',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontFamily: 'mons',
        marginTop: 6,
    };
    const labelStyle = { fontFamily: 'mons-e', marginTop: 14 };
    const sectionTitleStyle = { fontFamily: 'mons-b', fontSize: Dims.subtitletextsize, marginTop: 24 };

    const updateMobileMoney = (i, field, value) =>
        setMobileMoney((prev) => prev.map((m, idx) => (idx === i ? { ...m, [field]: value } : m)));
    const addMobileMoney = () => setMobileMoney((prev) => (prev.length < 4 ? [...prev, { operateur: '', numero: '', nom_compte: '' }] : prev));
    const removeMobileMoney = (i) => setMobileMoney((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== i) : prev));

    const updateCompteBancaire = (i, field, value) =>
        setComptesBancaires((prev) => prev.map((c, idx) => (idx === i ? { ...c, [field]: value } : c)));
    const addCompteBancaire = () => setComptesBancaires((prev) => (prev.length < 4 ? [...prev, { nom_compte: '', numero_compte: '', banque: '' }] : prev));
    const removeCompteBancaire = (i) => setComptesBancaires((prev) => prev.filter((_, idx) => idx !== i));

    const updateComite = (i, field, value) =>
        setComiteGestion((prev) => prev.map((m, idx) => (idx === i ? { ...m, [field]: value } : m)));
    const addComite = () => setComiteGestion((prev) => [...prev, { nom: '', role: '' }]);
    const removeComite = (i) => setComiteGestion((prev) => prev.filter((_, idx) => idx !== i));

    const toggleCulture = (culture) =>
        setCulturesCultivees((prev) => (prev.includes(culture) ? prev.filter((c) => c !== culture) : [...prev, culture]));
    const addCultureLibre = () => {
        if (cultureLibre.trim() && !culturesCultivees.includes(cultureLibre.trim())) {
            setCulturesCultivees((prev) => [...prev, cultureLibre.trim()]);
        }
        setCultureLibre('');
    };

    const updateParcelle = (i, field, value) =>
        setParcellesCommunautaires((prev) => prev.map((p, idx) => (idx === i ? { ...p, [field]: value } : p)));
    const addParcelle = () => setParcellesCommunautaires((prev) => [...prev, { code_parcelle: '', superficie_ha: '', adresse: '', culture: '' }]);
    const removeParcelle = (i) => setParcellesCommunautaires((prev) => prev.filter((_, idx) => idx !== i));

    const validate = () => {
        if (!cooperative.trim()) return 'Le nom de la coopérative est requis';
        if (!phone.trim()) return 'Le numéro de téléphone est requis';
        if (!adresse.trim()) return "L'adresse est requise";
        if (pin || confirmPin) {
            if (!/^\d{4}$/.test(pin)) return 'Le code PIN doit comporter exactement 4 chiffres';
            if (pin !== confirmPin) return 'Les codes PIN ne correspondent pas';
        }
        if (mobileMoney.length < 1 || mobileMoney.length > 4 || mobileMoney.some((m) => !m.operateur || !m.numero || !m.nom_compte)) {
            return 'Au moins 1 moyen Mobile Money complet (opérateur, numéro, nom du compte) est requis (max 4)';
        }
        if (comptesBancaires.length > 4 || comptesBancaires.some((c) => !c.nom_compte || !c.numero_compte || !c.banque)) {
            return 'Chaque compte bancaire doit être complet (nom, numéro, banque), maximum 4';
        }
        if (comiteGestion.some((m) => !m.nom || !m.role || (m.role === 'Autre' && !m.autre_role))) {
            return "Chaque membre du comité doit avoir un nom et un rôle (préciser si 'Autre')";
        }
        if (culturesCultivees.some((c) => !c.trim())) {
            return 'Les cultures renseignées ne doivent pas être vides';
        }
        if (aParcellesCommunautaires && (parcellesCommunautaires.length < 1 || parcellesCommunautaires.some((p) => !p.code_parcelle || !p.superficie_ha || isNaN(parseFloat(p.superficie_ha))))) {
            return 'Renseignez au moins une parcelle communautaire complète (code/nom, superficie en ha)';
        }
        return '';
    };

    const onSubmit = () => {
        const validationError = validate();
        if (validationError) {
            setError(validationError);
            return;
        }
        setError('');
        setIsLoading(true);
        onRunExternalRQST({
            method: 'POST',
            url: '/cooperatives/cooperative/demande',
            data: {
                cooperative: cooperative.trim(),
                sigle: sigle.trim() || undefined,
                phone: phone.trim(),
                adresse: adresse.trim(),
                description: description.trim() || undefined,
                nombre_membres_declares: nombreMembresDeclares || undefined,
                date_creation: dateCreation || undefined,
                pin: pin || undefined,
                mobile_money: mobileMoney,
                comptes_bancaires: comptesBancaires,
                comite_gestion: comiteGestion,
                cultures_cultivees: culturesCultivees,
                a_parcelles_communautaires: aParcellesCommunautaires,
                parcelles_communautaires: aParcellesCommunautaires ? parcellesCommunautaires : [],
            },
        }, (err, done) => {
            setIsLoading(false);
            if (done && done.status === 200) {
                Toast.show({
                    type: 'success',
                    text1: 'Demande envoyée',
                    text2: 'Elle sera activée après validation par un administrateur.',
                });
                setCooperative(''); setSigle(''); setPhone(''); setAdresse('');
                setDescription(''); setNombreMembresDeclares(''); setDateCreation('');
                setPin(''); setConfirmPin('');
                setMobileMoney([{ operateur: '', numero: '', nom_compte: '' }]);
                setComptesBancaires([]);
                setComiteGestion([]);
                setCulturesCultivees([]);
                setAParcellesCommunautaires(false);
                setParcellesCommunautaires([]);
                navigation?.goBack?.();
            } else {
                const msg = done?.data?.message || err?.message || 'Une erreur est survenue';
                setError(msg);
            }
        });
    };

    return (
        <View style={{ backgroundColor: Colors.whiteColor, flex: 1 }}>
            <Title
                title="Demande de coopérative"
                subtitle="Soumettre une demande de création - validation requise"
                navigation={navigation}
            />
            <ScrollView contentContainerStyle={{ padding: 20 }}>
                {!!error && (
                    <Text style={{ color: 'red', fontFamily: 'mons', marginBottom: 10 }}>{error}</Text>
                )}

                <Text style={labelStyle}>Nom de la coopérative *</Text>
                <TextInput style={inputStyle} value={cooperative} onChangeText={setCooperative} placeholder="Ex: Coopérative des Agriculteurs de Goma" />

                <Text style={labelStyle}>Sigle</Text>
                <TextInput style={inputStyle} value={sigle} onChangeText={setSigle} placeholder="Ex: CAG" />

                <Text style={labelStyle}>Téléphone *</Text>
                <TextInput style={inputStyle} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+243..." />

                <Text style={labelStyle}>Adresse *</Text>
                <TextInput style={inputStyle} value={adresse} onChangeText={setAdresse} placeholder="Entrer l'adresse" />

                <Text style={labelStyle}>Description</Text>
                <TextInput style={inputStyle} value={description} onChangeText={setDescription} placeholder="Activité, produits, zone couverte..." />

                <Text style={labelStyle}>Nombre de membres déclarés</Text>
                <TextInput style={inputStyle} value={nombreMembresDeclares} onChangeText={setNombreMembresDeclares} keyboardType="numeric" placeholder="Ex: 42" />

                <Text style={labelStyle}>Date de création réelle (AAAA-MM-JJ)</Text>
                <TextInput style={inputStyle} value={dateCreation} onChangeText={setDateCreation} placeholder="2020-01-15" />

                <Text style={labelStyle}>Code PIN (4 chiffres, optionnel)</Text>
                <TextInput style={inputStyle} value={pin} onChangeText={setPin} keyboardType="numeric" maxLength={4} secureTextEntry placeholder="1234" />

                <Text style={labelStyle}>Confirmer le code PIN</Text>
                <TextInput style={inputStyle} value={confirmPin} onChangeText={setConfirmPin} keyboardType="numeric" maxLength={4} secureTextEntry placeholder="1234" />

                <Text style={sectionTitleStyle}>Moyens de paiement Mobile Money *</Text>
                {mobileMoney.map((m, i) => (
                    <View key={i} style={{ marginTop: 10, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#eee' }}>
                        <CustomDropdown
                            data={OPERATEURS_MOBILE_MONEY}
                            value={m.operateur}
                            onChange={(val) => updateMobileMoney(i, 'operateur', val)}
                            placeholder="Opérateur"
                            itemKey="id"
                            itemLabel="label"
                        />
                        <TextInput style={inputStyle} value={m.numero} onChangeText={(v) => updateMobileMoney(i, 'numero', v)} placeholder="Numéro Mobile Money" keyboardType="phone-pad" />
                        <TextInput style={inputStyle} value={m.nom_compte} onChangeText={(v) => updateMobileMoney(i, 'nom_compte', v)} placeholder="Nom du compte" />
                        {mobileMoney.length > 1 && (
                            <TouchableOpacity onPress={() => removeMobileMoney(i)}><Text style={{ color: 'red', marginTop: 6 }}>Retirer</Text></TouchableOpacity>
                        )}
                    </View>
                ))}
                {mobileMoney.length < 4 && (
                    <TouchableOpacity onPress={addMobileMoney}><Text style={{ color: Colors.primaryColor, marginTop: 6 }}>+ Ajouter un moyen Mobile Money</Text></TouchableOpacity>
                )}

                <Text style={sectionTitleStyle}>Comptes bancaires (facultatif)</Text>
                {comptesBancaires.map((c, i) => (
                    <View key={i} style={{ marginTop: 10, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#eee' }}>
                        <TextInput style={inputStyle} value={c.nom_compte} onChangeText={(v) => updateCompteBancaire(i, 'nom_compte', v)} placeholder="Nom du compte" />
                        <TextInput style={inputStyle} value={c.numero_compte} onChangeText={(v) => updateCompteBancaire(i, 'numero_compte', v)} placeholder="Numéro de compte" />
                        {!bankCustom[i] ? (
                            <CustomDropdown
                                data={BANQUES_OPTIONS}
                                value={c.banque}
                                onChange={(val) => {
                                    if (val === '__autre__') setBankCustom((p) => ({ ...p, [i]: true }));
                                    else updateCompteBancaire(i, 'banque', val);
                                }}
                                placeholder="Banque"
                                itemKey="id"
                                itemLabel="label"
                            />
                        ) : (
                            <TextInput style={inputStyle} value={c.banque} onChangeText={(v) => updateCompteBancaire(i, 'banque', v)} placeholder="Nom de la banque" />
                        )}
                        <TouchableOpacity onPress={() => removeCompteBancaire(i)}><Text style={{ color: 'red', marginTop: 6 }}>Retirer</Text></TouchableOpacity>
                    </View>
                ))}
                {comptesBancaires.length < 4 && (
                    <TouchableOpacity onPress={addCompteBancaire}><Text style={{ color: Colors.primaryColor, marginTop: 6 }}>+ Ajouter un compte bancaire</Text></TouchableOpacity>
                )}

                <Text style={sectionTitleStyle}>Comité de gestion</Text>
                {comiteGestion.map((m, i) => (
                    <View key={i} style={{ marginTop: 10, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#eee' }}>
                        <TextInput style={inputStyle} value={m.nom} onChangeText={(v) => updateComite(i, 'nom', v)} placeholder="Nom" />
                        <CustomDropdown
                            data={ROLES_COMITE}
                            value={m.role}
                            onChange={(val) => updateComite(i, 'role', val)}
                            placeholder="Rôle"
                            itemKey="id"
                            itemLabel="label"
                        />
                        {m.role === 'Autre' && (
                            <TextInput style={inputStyle} value={m.autre_role || ''} onChangeText={(v) => updateComite(i, 'autre_role', v)} placeholder="Préciser le rôle" />
                        )}
                        <TouchableOpacity onPress={() => removeComite(i)}><Text style={{ color: 'red', marginTop: 6 }}>Retirer</Text></TouchableOpacity>
                    </View>
                ))}
                <TouchableOpacity onPress={addComite}><Text style={{ color: Colors.primaryColor, marginTop: 6 }}>+ Ajouter un membre du comité</Text></TouchableOpacity>

                <Text style={sectionTitleStyle}>Cultures cultivées par les membres</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, gap: 8 }}>
                    {CULTURES_CONNUES.map((c) => {
                        const selected = culturesCultivees.includes(c);
                        return (
                            <TouchableOpacity
                                key={c}
                                onPress={() => toggleCulture(c)}
                                style={{
                                    borderWidth: 1,
                                    borderColor: selected ? Colors.primaryColor : '#ccc',
                                    backgroundColor: selected ? Colors.primaryColor : 'transparent',
                                    borderRadius: 16,
                                    paddingHorizontal: 12,
                                    paddingVertical: 6,
                                }}
                            >
                                <Text style={{ color: selected ? Colors.whiteColor : Colors.textColor, fontFamily: 'mons' }}>{c}</Text>
                            </TouchableOpacity>
                        );
                    })}
                    {culturesCultivees.filter((c) => !CULTURES_CONNUES.includes(c)).map((c) => (
                        <TouchableOpacity key={c} onPress={() => toggleCulture(c)} style={{ backgroundColor: Colors.primaryColor, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 }}>
                            <Text style={{ color: Colors.whiteColor, fontFamily: 'mons' }}>{c} ✕</Text>
                        </TouchableOpacity>
                    ))}
                </View>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center' }}>
                    <TextInput style={[inputStyle, { flex: 1, marginTop: 0 }]} value={cultureLibre} onChangeText={setCultureLibre} placeholder="Autre culture..." />
                    <TouchableOpacity onPress={addCultureLibre}><Text style={{ color: Colors.primaryColor }}>+ Ajouter</Text></TouchableOpacity>
                </View>

                <Text style={sectionTitleStyle}>La coopérative possède-t-elle des parcelles/champs communautaires (achetés par la coopérative) ?</Text>
                <View style={{ flexDirection: 'row', gap: 20, marginTop: 10 }}>
                    <TouchableOpacity onPress={() => setAParcellesCommunautaires(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: Colors.primaryColor, backgroundColor: aParcellesCommunautaires ? Colors.primaryColor : 'transparent' }} />
                        <Text style={{ fontFamily: 'mons' }}>Oui</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => { setAParcellesCommunautaires(false); setParcellesCommunautaires([]); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: Colors.primaryColor, backgroundColor: !aParcellesCommunautaires ? Colors.primaryColor : 'transparent' }} />
                        <Text style={{ fontFamily: 'mons' }}>Non</Text>
                    </TouchableOpacity>
                </View>
                {aParcellesCommunautaires && (
                    <>
                        {parcellesCommunautaires.map((p, i) => (
                            <View key={i} style={{ marginTop: 10, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#eee' }}>
                                <TextInput style={inputStyle} value={p.code_parcelle} onChangeText={(v) => updateParcelle(i, 'code_parcelle', v)} placeholder="Code/nom de la parcelle" />
                                <TextInput style={inputStyle} value={p.superficie_ha} onChangeText={(v) => updateParcelle(i, 'superficie_ha', v)} placeholder="Superficie (ha)" keyboardType="numeric" />
                                <TextInput style={inputStyle} value={p.adresse} onChangeText={(v) => updateParcelle(i, 'adresse', v)} placeholder="Adresse/localisation" />
                                <TextInput style={inputStyle} value={p.culture} onChangeText={(v) => updateParcelle(i, 'culture', v)} placeholder="Culture" />
                                <TouchableOpacity onPress={() => removeParcelle(i)}><Text style={{ color: 'red', marginTop: 6 }}>Retirer</Text></TouchableOpacity>
                            </View>
                        ))}
                        <TouchableOpacity onPress={addParcelle}><Text style={{ color: Colors.primaryColor, marginTop: 6 }}>+ Ajouter une parcelle communautaire</Text></TouchableOpacity>
                    </>
                )}

                <TouchableOpacity
                    onPress={onSubmit}
                    disabled={isLoading}
                    style={{
                        backgroundColor: Colors.primaryColor,
                        borderRadius: 8,
                        paddingVertical: 14,
                        alignItems: 'center',
                        marginTop: 24,
                        opacity: isLoading ? 0.6 : 1,
                    }}
                >
                    {isLoading ? (
                        <ActivityIndicator color={Colors.whiteColor} />
                    ) : (
                        <Text style={{ color: Colors.whiteColor, fontFamily: 'mons-b', fontSize: Dims.subtitletextsize }}>
                            Soumettre la demande
                        </Text>
                    )}
                </TouchableOpacity>
            </ScrollView>
            <Footer />
        </View>
    );
};
