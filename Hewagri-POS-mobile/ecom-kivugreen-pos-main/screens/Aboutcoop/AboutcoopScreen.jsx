import * as React from 'react';
import { View, Text } from 'react-native';
import { Colors } from '../../assets/colors/Colors';
import { appname } from '../../assets/configs/configs';
import { Dims } from '../../assets/dimensions/Dimemensions';
import { Footer } from '../../components/Footer/comp.footer';
import { Title } from '../../components/Title/Title';
import { Divider } from 'react-native-elements';
import { onRunExternalRQST } from '../../services/communications';

export const AboutcoopScreen = ({ navigation }) => {
    const { sigle, cooperative, logo, isformel, email, phone, num_enregistrement, adresse, description, coordonnees_gps, __tbl_ecom_province, __tbl_ecom_territoire, id: idcooperative } = global.coopec || {}

    const [memberCount, setMemberCount] = React.useState(0);
    const [isLoading, setIsLoading] = React.useState(true);

    // Fetch member count from the same API endpoint as HomeScreen
    const fetchMemberCount = React.useCallback(async () => {
        if (!idcooperative) {
            setMemberCount(0);
            setIsLoading(false);
            return;
        }

        try {
            onRunExternalRQST({
                method: "GET",
                url: `/members/list/bycooperative/${idcooperative}`
            }, (err, done) => {
                if (done) {
                    const { status, data } = done;
                    if (status === 200) {
                        const { count, rows } = data || {};
                        const countValue = count || rows?.length || 0;
                        setMemberCount(countValue);
                    } else {
                        console.warn('[AboutcoopScreen] Failed to fetch member count:', data?.message);
                        setMemberCount(0);
                    }
                } else {
                    console.error('[AboutcoopScreen] Member count fetch error:', err);
                    setMemberCount(0);
                }
                setIsLoading(false);
            });
        } catch (error) {
            console.error('[AboutcoopScreen] Error fetching member count:', error);
            setMemberCount(0);
            setIsLoading(false);
        }
    }, [idcooperative]);

    React.useEffect(() => {
        fetchMemberCount();
    }, [fetchMemberCount]);

    React.useEffect(() => {
        // console.log('====================================');
        // console.log(global.coopec);
        // console.log('====================================');
    }, [])
    return (
        <View style={{ backgroundColor: Colors.whiteColor, flex: 1 }}>
            <Title
                title={`A propos de ${cooperative || '---'}`}
                subtitle={`Ce qu'il faut savoir sur ${cooperative || 'cette coopérative'}`}
                navigation={navigation}
                // action={() => {
                //     navigation.navigate()
                // }}
            />
            <View style={{ padding: 20, alignSelf: "center" }}>
                <Text style={{ fontFamily: "mons-b", fontSize: Dims.bigtitletextsize, textAlign: "center" }}>A propos de {cooperative || '---'}</Text>
                <Divider />
                <View style={{ paddingVertical: 10, paddingHorizontal: 1 }}>
                    <View style={{ paddingTop: 10 }}>
                        <Text style={{ fontFamily: "mons-e" }} >Coopérative</Text>
                        <Text style={{ fontFamily: "mons" }} >{cooperative || '---'}</Text>
                    </View>
                    <View style={{ paddingTop: 10 }}>
                        <Text style={{ fontFamily: "mons-e" }} >Sigle</Text>
                        <Text style={{ fontFamily: "mons" }} >{sigle || '---'}</Text>
                    </View>
                    <View style={{ paddingTop: 10 }}>
                        <Text style={{ fontFamily: "mons-e" }} >Adresse</Text>
                        <Text style={{ fontFamily: "mons" }} >{adresse || '---'}</Text>
                    </View>
                    <View style={{ paddingTop: 10 }}>
                        <Text style={{ fontFamily: "mons-e" }} >Email</Text>
                        <Text style={{ fontFamily: "mons" }} >{email || '---'}</Text>
                    </View>
                    <View style={{ paddingTop: 10 }}>
                        <Text style={{ fontFamily: "mons-e" }} >Téléphone</Text>
                        <Text style={{ fontFamily: "mons" }} >{phone || '---'}</Text>
                    </View>
                    <View style={{ paddingTop: 10 }}>
                        <Text style={{ fontFamily: "mons-e" }} >Nombre des membres</Text>
                        {isLoading ? (
                            <Text style={{ fontFamily: "mons", color: Colors.textColor }}>Chargement...</Text>
                        ) : (
                            <Text style={{ fontFamily: "mons" }} >{memberCount} Membre{memberCount > 1 ? 's' : ''}</Text>
                        )}
                    </View>
                    <View style={{ paddingTop: 10 }}>
                        <Text style={{ fontFamily: "mons-e" }} >Numero de contact</Text>
                        <Text style={{ fontFamily: "mons" }} >{phone || '---'}</Text>
                    </View>
                </View>
            </View>
            <Footer />
        </View>
    )
}