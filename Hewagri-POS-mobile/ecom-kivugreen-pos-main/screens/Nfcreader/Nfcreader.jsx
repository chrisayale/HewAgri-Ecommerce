import * as React from 'react';
import { View, Text, TouchableOpacity, TouchableHighlight, StatusBar, ActivityIndicator } from 'react-native';
import NfcManager, { NfcTech, Ndef } from 'react-native-nfc-manager';
import DialogBox from 'react-native-dialogbox';
import { AntDesign, Entypo, Ionicons, Feather, MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Title } from '../../components/Title/Title';
import { Colors } from '../../assets/colors/Colors';
import { Footer } from '../../components/Footer/comp.footer';
import { Dims } from '../../assets/dimensions/Dimemensions';
import { routes } from '../../assets/helper/helper.routes';
// global is a built-in JavaScript global object (like window on web)

NfcManager.start();

export const NfcreaderScreen = ({ navigation, route }) => {
  const [tag, settag] = React.useState(null);
  const [onwait, setonwait] = React.useState(false);
  const dialogbox = React.useRef(null);
  const Consts = Colors;

  // Determine user type: 1 = Livreur, 2 = Coop Admin
  const userTypeAccount = global.user?.typeaccount;
  const isLivreur = String(userTypeAccount) === '1';

  async function readNdef() {
    setonwait(true)
    settag(null)
    try {
      // register for the NFC tag with NDEF in it
      await NfcManager.requestTechnology(NfcTech.Ndef);
      // the resolved tag object will contain `ndefMessage` property
      NfcManager.ndefHandler.getNdefMessage()
        .then(e => {
          // Decode the NFC tag payload (URI format)
          const tagData = (Ndef.uri.decodePayload(e['ndefMessage'][0]['payload'])).toString() || ""

          // Route based on user type:
          // - Coop Admin (typeaccount=2): Member card contains carte number → search members
          // - Livreur (typeaccount=1): Permit card contains permit number → search permits
          if (isLivreur) {
            // Livreur scans permit QR/NFC → search permits
            navigation.navigate(routes['search'], { keyword: tagData });
          } else {
            // Coop Admin scans member card → navigate to members list with carte filter
            // The Memberslist screen supports local search on nom, postnom, phone, prenom
            // We'll pass the carte number and let the user search, or navigate to member detail if we add API
            navigation.navigate(routes['members']); // Navigate to members list
            // TODO: Add deep link to filter by carte or navigate to member detail
            // For now, user can use the search bar in Memberslist
          }
        })
        .catch(err => {
          dialogbox.current.confirm({
            title: "Erreur de lecture | RFID",
            content: "Une erreur vient de se produire lors de la lecture de la carte. Veuillez rapprocher la carte RFID tout prêt de l'appareil",
            ok: {
              text: "Reessayer",
              style: {
                fontFamily: "mons-b",
                color: Consts.primaryColor
              },
              callback: readNdef
            },
            cancel: {
              text: "Annuler",
              style: {
                fontFamily: "mons-e",
                color: Consts.darkColor
              }
            }
          })
        })


      setonwait(false);
      setTimeout(() => {
        if (onwait) {
          settag(null)
          setonwait(false)
          NfcManager.cancelTechnologyRequest();
        }
      }, 5000)

    } catch (ex) {
      setonwait(false)
      dialogbox.current.confirm({
        title: "Erreur de lecture | RFID",
        content: "Une erreur vient de se produire lors de la lecture de la carte. Veuillez rapprocher la carte RFID tout prêt de l'appareil",
        ok: {
          text: "Reessayer",
          style: {
            fontFamily: "mons-b",
            color: Consts.primaryColor
          },
          callback: readNdef
        },
        cancel: {
          text: "Annuler",
          style: {
            fontFamily: "mons-e",
            color: Consts.darkColor
          }
        }
      })
    } finally {
      // stop the nfc scanning
      setonwait(false)
      NfcManager.cancelTechnologyRequest();
    }
  }

  React.useEffect(() => {
    // readNdef()
  }, []);

  return (
    <>
      <StatusBar backgroundColor={Consts.primaryColor} barStyle='light-content' />
      <Title
        title={"Lecteur NFC"}
        subtitle={isLivreur ? "Lecture des permis (Livreur)" : "Lecture des cartes membres (Coop Admin)"}
        navigation={navigation}
      />
      <View style={{ flex: 1, paddingHorizontal: 20 }}>
        <>
          <View style={{ marginTop: 45, width: 250, alignSelf: "center", marginBottom: 20, display: onwait ? "flex" : "none" }}>
            <Text style={{ textAlign: "center", color: Consts.darkColor, fontFamily: "mons" }}>
              Pour scanner rapprocher la carte au POS pour continuer ...
            </Text>
            <Text style={{ textAlign: "center", paddingTop: 12, fontFamily: "mons-e" }}>
              La carte doit se rapprocher de l'appareil de moins de 5 cm, pour commencer de la carte
            </Text>
          </View>
          <View>
            {onwait
              ?
              <View
                style={{
                  width: 200,
                  height: 200,
                  position: "absolute",
                  justifyContent: "center",
                  alignSelf: "center",
                }}
              >
                <ActivityIndicator size={200} color={Consts.primaryColor} style={{}} />
              </View>
              :
              <>
                <View>
                  <View style={{ marginTop: 45, width: 250, alignSelf: "center", marginBottom: 20}}>
                    <Text style={{ textAlign: "center", color: Consts.darkColor, fontFamily: "mons" }}>
                      Cliquer pour lire
                    </Text>
                    <Text style={{ textAlign: "center", paddingTop: 12, fontFamily: "mons-e" }}>
                      La carte doit se rapprocher de l'appareil de moins de 5 cm, pour commencer de la carte
                    </Text>
                  </View>
                </View>
              </>
            }
            <TouchableHighlight
              style={{ borderRadius: 100, width: 200, height: 200, alignSelf: "center", alignContent: "center", alignItems: "center", justifyContent: "center" }}
              underlayColor={"transparent"}
              onPress={readNdef}>
              <>
                <MaterialCommunityIcons name="nfc" size={Dims.iconsize * 2.5} color={Consts.primaryColor} />
              </>
            </TouchableHighlight>
          </View>
        </>
      </View>
      <Footer />
      <DialogBox ref={dialogbox} />
    </>
  );
}

