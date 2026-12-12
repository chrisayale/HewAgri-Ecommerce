import * as React from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Colors } from '../../assets/colors/Colors';
import { Dims } from '../../assets/dimensions/Dimemensions';
import { Footer } from '../../components/Footer/comp.footer';
import { Title } from '../../components/Title/Title';
import Toast from 'react-native-toast-message';
import { onRunExternalRQST } from '../../services/communications';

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

    const validate = () => {
        if (!cooperative.trim()) return 'Le nom de la coopérative est requis';
        if (!phone.trim()) return 'Le numéro de téléphone est requis';
        if (!adresse.trim()) return "L'adresse est requise";
        if (pin || confirmPin) {
            if (!/^\d{4}$/.test(pin)) return 'Le code PIN doit comporter exactement 4 chiffres';
            if (pin !== confirmPin) return 'Les codes PIN ne correspondent pas';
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
