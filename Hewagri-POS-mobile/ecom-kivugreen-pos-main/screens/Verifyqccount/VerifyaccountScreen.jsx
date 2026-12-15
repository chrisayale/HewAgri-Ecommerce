import * as React from 'react';
import { View, Text, TouchableHighlight, ScrollView, RefreshControl, Platform, Keyboard } from 'react-native';
import { Colors } from '../../assets/styles/Styles';
import { Dims } from '../../assets/dimensions/Dimemensions';
import { Footer } from '../../components/Footer/comp.footer';
import { Header } from '../../components/Header/comp.header';
import { AntDesign, Entypo } from '@expo/vector-icons';
import { cel, inputGroup } from '../../assets/styles/Styles';
import { Divider } from 'react-native-paper';
import Toast from 'react-native-toast-message';
import { onRunExternalRQST, onRunInsertQRY } from '../../services/communications';
import { Loader } from '../../components/Loader/comp.loader';
import { routes } from '../../assets/helper/helper.routes';
import { tbl_users } from '../../services/tables/tables';
import { useWindowDimensions } from 'react-native';
import { Layout } from '../../assets/tokens/DesignTokens';
import {
    CodeField,
    Cursor,
    useBlurOnFulfill,
    useClearByFocusCell
} from 'react-native-confirmation-code-field';

const CELL_COUNT = 6;
export const VerifyaccountScreen = ({ navigation, route }) => {

  const { width, height } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const isMobile = width < Layout.breakpoints.md;
  const isTablet = width >= Layout.breakpoints.md && width < Layout.breakpoints.lg;
  const isDesktop = isWeb && width >= Layout.breakpoints.lg;

  // Responsive values
  const formMaxWidth = isDesktop ? 420 : isTablet ? 480 : '92%';
  const screenPaddingHorizontal = isDesktop ? 32 : isTablet ? 24 : 16;
  const cardPadding = isDesktop ? 32 : isTablet ? 28 : 24;
  const borderRadius = isDesktop ? 16 : isTablet ? 14 : 12;
  const buttonHeight = isDesktop ? 56 : 52;
  const fontScale = isDesktop ? 1 : isTablet ? 0.95 : 0.9;

  const item = route && route['params'] && route['params']['item'];
  const user = item && item['user'];
  const code = item && item['code'];
  const phone = item && item['phone'];

  const [isloading, setisloading] = React.useState(false);
  const [value, setValue] = React.useState('');
  const [canverify, setcanverify] = React.useState(true);
  const [c, setc] = React.useState(code);
  const [u, setu] = React.useState(user);
  const [tries, settries] = React.useState(0);

  const ref = useBlurOnFulfill({ value, cellCount: CELL_COUNT });
  const [props, getCellOnLayoutHandler] = useClearByFocusCell({
      value,
      setValue,
  });

  const onVerify = () => {
    setisloading(true);
    if (value === c) {
      onRunExternalRQST({
        url: '/users/user/validate',
        method: "POST",
        data: {
          phone: u && u['phone'],
          code: c
        }
      }, (er, dn) => {
        if (dn && dn['status'] === 200) {
          // Insert user into local DB with proper columns for tbl_users
          onRunInsertQRY({
            table: tbl_users,
            columns: `'id', 'realid', 'nom', 'postnom', 'prenom', 'token', 'phone', 'email', 'lastlogin', 'uuid', 'avatar', 'idcooperative', 'chaine', 'crearedon', 'sexe', 'roles', 'typeaccount'`,
            dot: "?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?",
            values: [
              `${u['id']}`, `${u['id']}`, `${u['nom']}`, `${u['postnom'] || ''}`, `${u['prenom'] || ''}`,
              `${dn['data']['token']}`, `${u['phone']}`, `${u['email'] || ''}`, `${new Date().toLocaleString()}`,
              `${u['uuid']}`, `${u['avatar'] || ''}`, `0`, `${JSON.stringify(u)}`,
              `${new Date().toLocaleString()}`, `${u['sexe'] || ''}`,
              `${JSON.stringify([5])}`, `${1}` // role 5 = client, typeaccount 1 for client (but client not allowed in POS)
            ]
          }, (err, insert) => {
            if (insert) {
              global.token = dn['data']['token'];
              global.user = insert;
              // Client users should not access POS - redirect to login with message
              Toast.show({
                type: 'success',
                text1: 'Compte vérifié avec succès',
                text2: 'Vous pouvez maintenant vous connecter',
              });
              navigation.replace(routes['auth']);
            } else {
              setisloading(false);
              setcanverify(true);
              setValue("");
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: 'Une erreur est survenue lors de l\'activation du compte !',
              });
            }
          });
        } else {
          setisloading(false);
          setcanverify(true);
          setValue("");
          Toast.show({
            type: 'error',
            text1: 'Erreur',
            text2: dn?.data?.message || 'Une erreur est survenue lors de l\'activation du compte !',
          });
        }
      });
    } else {
      setisloading(false);
      setValue("");
      settries(prev => prev + 1);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Le code entré est incorrect !',
      });
    }
  };

  // Auto-verify when all 6 digits are entered (via useBlurOnFulfill blur event)
  React.useEffect(() => {
    if (value.length === CELL_COUNT && !isloading && canverify) {
      setcanverify(true);
      setisloading(true);
      onVerify();
    }
  }, [value, isloading, canverify]);

  const onSubmit = async () => {
    setisloading(true);
    setcanverify(false);
    await onRunExternalRQST({
      method: "POST",
      url: "/users/user/resendcode",
      data: {
        oldcode: c,
        phone: u && u['phone']
      }
    }, (err, done) => {
      if (done) {
        setcanverify(true);
        setisloading(false);
        switch (done['status']) {
          case 200:
            setc(done && done['data']['code']);
            Toast.show({
              type: 'success',
              text1: 'Code renvoyé',
              text2: 'Un nouveau code de vérification a été envoyé',
            });
            break;
          case 500:
            Toast.show({
              type: 'error',
              text1: 'Erreur',
              text2: 'Une erreur inconnue vient de se produire !',
            });
            break;
          default:
            Toast.show({
              type: 'error',
              text1: 'Erreur',
              text2: 'Une erreur inconnue vient de se produire !',
            });
            break;
        }
      } else {
        setcanverify(true);
        setisloading(false);
        Toast.show({
          type: 'error',
          text1: 'Erreur',
          text2: 'Une erreur inconnue vient de se produire !',
        });
      }
    });
  };

  React.useEffect(() => {
    console.log("Code => ", c);
    console.log("User => ", u);
  }, [c, u]);

  return (
    <>
      <View style={{ flex: 1, backgroundColor: Colors.primaryColor }}>
        <Header colors={Colors.whiteColor} />
        <ScrollView
          contentContainerStyle={{ paddingBottom: isDesktop ? 80 : 40, backgroundColor: Colors.primaryColor }}
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isloading}
              colors={[Colors.primaryColor, Colors.secondaryColor]}
            />
          }
        >
          <View style={{
            borderTopEndRadius: Dims.bigradius,
            borderTopStartRadius: Dims.bigradius,
            backgroundColor: Colors.whiteColor,
            minHeight: height - 100,
            marginTop: Dims.smallradius,
            paddingHorizontal: screenPaddingHorizontal,
          }}>
            <View style={{ width: formMaxWidth, alignSelf: 'center', marginTop: isDesktop ? 48 : 32, marginBottom: isDesktop ? 60 : 32 }}>
              <Text style={{ fontFamily: "mons-e", textAlign: 'center', marginBottom: 16, fontSize: 15 * fontScale, color: Colors.text.primary, lineHeight: 22 }}>
                Nous venons de détecter que votre compte n'est pas encore activé ; nous venons d'envoyer un code de vérification au numéro de téléphone
                <Text style={{ fontFamily: "mons-b", color: Colors.primaryColor }}>{u && u['phone']}</Text>
              </Text>
              <View style={{ width: "100%", height: 75, flexDirection: "column", alignItems: 'center' }}>
                <View style={{ ...inputGroup.iconcontainer, backgroundColor: "transparent", alignSelf: "center" }}>
                  <Entypo name="lock" size={Dims.iconsize * 2} color={Colors.primaryColor} />
                </View>
                <Text style={{ fontFamily: "mons-b", paddingLeft: 0, color: Colors.primaryColor, alignSelf: "center" }}>Code de vérification</Text>
              </View>
              <View style={{ marginVertical: 10, height: 60, marginTop: 25, flexDirection: "row", justifyContent: "space-around" }}>
                <CodeField
                  ref={ref}
                  {...props}
                  value={value}
                  onChangeText={setValue}
                  cellCount={CELL_COUNT}
                  rootStyle={{ marginTop: 20 }}
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  renderCell={({ index, symbol, isFocused }) => (
                    <Text
                      key={index}
                      style={[
                        cel,
                        {
                          fontFamily: "mons",
                          justifyContent: "center",
                          alignContent: "center",
                          alignItems: "center",
                          alignSelf: "center",
                          paddingTop: 5,
                          fontSize: 24 * fontScale,
                          width: isDesktop ? 56 : 48,
                          height: isDesktop ? 56 : 48,
                        },
                        isFocused && { borderColor: Colors.primaryColor, borderWidth: 2 }
                      ]}
                      onLayout={getCellOnLayoutHandler(index)}>
                      {symbol || (isFocused ? <Cursor /> : null)}
                    </Text>
                  )}
                />
              </View>
              {/* ------------------------ */}
              <View style={{ width: "100%", height: 65, flexDirection: "column", marginTop: 10 }}>
                <TouchableHighlight
                  onPress={() => onVerify()}
                  disabled={canverify}
                  underlayColor={Colors.primary[600]}
                  style={{ width: "100%", backgroundColor: Colors.primaryColor, height: buttonHeight, borderRadius: isDesktop ? 10 : Dims.borderradius, justifyContent: "center", alignContent: "center", alignItems: "center" }}
                  activeOpacity={0.9}
                >
                  {isloading
                    ? <Loader size={20} color={Colors.whiteColor} />
                    : <Text style={{ color: !canverify ? Colors.whiteColor : Colors.pillColor, fontFamily: "mons", fontSize: 16 * fontScale }}>Vérifier</Text>
                  }
                </TouchableHighlight>
              </View>
              <View style={{ flexDirection: "row", width: "85%", alignSelf: "center", alignContent: "center", alignItems: "center", justifyContent: "space-between" }}>
                <View style={{ width: "45%" }}>
                  <Divider />
                </View>
                <View>
                  <Text style={{ fontFamily: "mons-b", color: Colors.primaryColor }}>OU</Text>
                </View>
                <View style={{ width: "45%" }}>
                  <Divider />
                </View>
              </View>
              <View style={{ width: "85%", alignSelf: "center" }}>
                <View style={{ width: "100%", height: 65, flexDirection: "column", marginTop: 10 }}>
                  <TouchableHighlight
                    onPress={() => onSubmit()}
                    style={{ width: "100%", backgroundColor: Colors.secondaryColor, height: buttonHeight, borderRadius: isDesktop ? 10 : Dims.borderradius, justifyContent: "center", alignContent: "center", alignItems: "center" }}
                    activeOpacity={0.9}
                  >
                    <Text style={{ color: Colors.whiteColor, fontFamily: "mons", fontSize: 16 * fontScale }}>Renvoyer le code de vérification ?</Text>
                  </TouchableHighlight>
                </View>
              </View>
              <View style={{ width: "85%", alignSelf: "center", display: tries >= 3 ? "flex" : "none" }}>
                <View style={{ width: "100%", height: 65, flexDirection: "column", marginTop: 0 }}>
                  <TouchableHighlight
                    onPress={() => navigation.navigate(routes['signup'])}
                    style={{ width: "100%", backgroundColor: Colors.secondaryColor, height: buttonHeight, borderRadius: isDesktop ? 10 : Dims.borderradius, justifyContent: "center", alignContent: "center", alignItems: "center" }}
                    activeOpacity={0.9}
                  >
                    <Text style={{ color: Colors.whiteColor, fontFamily: "mons", fontSize: 16 * fontScale }}>Créer un compte</Text>
                  </TouchableHighlight>
                </View>
              </View>
              <View style={{ width: "85%", alignSelf: "center" }}>
                <View style={{ width: "100%", height: 65, flexDirection: "column", marginTop: 2 }}>
                  <TouchableHighlight
                    onPress={() => navigation.navigate(routes['auth'])}
                    style={{ width: "100%", backgroundColor: Colors.pillColor, height: buttonHeight, borderRadius: isDesktop ? 10 : Dims.borderradius, justifyContent: "center", alignContent: "center", alignItems: "center" }}
                    activeOpacity={0.9}
                  >
                    <Text style={{ color: Colors.primaryColor, fontFamily: "mons-b", fontSize: 16 * fontScale }}>Connexion avec un autre compte ?</Text>
                  </TouchableHighlight>
                </View>
              </View>
            </View>
          </View>
        </ScrollView>
        <Footer />
      </View>
    </>
  )
}

export default VerifyaccountScreen;