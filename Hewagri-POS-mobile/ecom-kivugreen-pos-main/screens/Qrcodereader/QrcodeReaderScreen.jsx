import React, { useState, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { BarcodereaderComponenent } from "../../components/Scanner/ScannerComponent";
import DialogBox from 'react-native-dialogbox';
import { decodeBase64, belongsToThisCooperative, checkIfExpired, unixToDate } from "../../assets/helper/helper.all";
import { onRunExternalRQST } from '../../services/communications';
import Snackbar from 'react-native-snackbar';
import { routes } from '../../assets/helper/helper.routes';
import { Colors } from '../../assets/colors/Colors';
import { Title } from '../../components/Title/Title';

export const QrcodeReaderScreen = ({ navigation }) => {
  const dialogbox = React.useRef(null);
  const [rescann, setrescann] = React.useState(false);
  const [isloading, setisloading] = React.useState(false);
  const [scannedMember, setScannedMember] = React.useState(null);
  const { idcooperative, cooperative } = global.coopec || {};

  const handleQRScan = async (d) => {
    const { data, target, type } = d;
    setrescann(false);

    if (type === "manual") {
      // Manual code entry handled by BarcodereaderComponenent
      return;
    }

    const str = decodeBase64({ string: data });

    if (str !== false) {
      const [expiresin, id_customer, id_coopec] = String(str).split(".");
      if (expiresin && id_customer && id_coopec) {
        if (!checkIfExpired({ unix: expiresin })) {
          if (belongsToThisCooperative({ id_cooperative: id_coopec })) {
            Snackbar.show({
              text: "Scan réussi; Chargement du membre...",
              duration: Snackbar.LENGTH_LONG,
              backgroundColor: Colors.primaryColor,
            });
            setisloading(true);

            // Fetch member details from API
            try {
              onRunExternalRQST(
                {
                  method: "GET",
                  url: `/users/user/${id_customer}`,
                },
                (err, done) => {
                  setisloading(false);
                  if (done) {
                    const { status, data: memberData } = done;
                    if (status === 200) {
                      // Navigate to Member Mini Dashboard with member data
                      navigation.navigate(routes['memberdashboard'], {
                        memberData: memberData
                      });
                    } else {
                      dialogbox.current.confirm({
                        title: "Membre non trouvé",
                        content: "Impossible de trouver les informations de ce membre",
                        ok: {
                          text: "Réessayer",
                          style: { fontFamily: "mons-b", color: Colors.primaryColor },
                          callback: () => setrescann(true),
                        },
                        cancel: {
                          text: "Annuler",
                          style: { fontFamily: "mons-e", color: Colors.primaryColor },
                          callback: () => navigation.goBack(),
                        },
                      });
                    }
                  } else {
                    dialogbox.current.confirm({
                      title: "Erreur de connexion",
                      content: "Impossible de charger les informations du membre. Vérifiez votre connexion.",
                      ok: {
                        text: "Réessayer",
                        style: { fontFamily: "mons-b", color: Colors.primaryColor },
                        callback: () => setrescann(true),
                      },
                      cancel: {
                        text: "Annuler",
                        style: { fontFamily: "mons-e", color: Colors.primaryColor },
                        callback: () => navigation.goBack(),
                      },
                    });
                  }
                }
              );
            } catch (error) {
              setisloading(false);
              console.error("Error fetching member:", error);
              dialogbox.current.confirm({
                title: "Erreur",
                content: "Une erreur inattendue s'est produite",
                ok: {
                  text: "Réessayer",
                  style: { fontFamily: "mons-b", color: Colors.primaryColor },
                  callback: () => setrescann(true),
                },
                cancel: {
                  text: "Annuler",
                  style: { fontFamily: "mons-e", color: Colors.primaryColor },
                  callback: () => navigation.goBack(),
                },
              });
            }
          } else {
            dialogbox.current.confirm({
              title: "Carte non autorisée",
              content: `Cette opération ne peut être effectuée car la carte scannée appartient à une coopérative autre que ${cooperative}, essayer avec une autre carte`,
              ok: {
                text: "Réessayer",
                style: { fontFamily: "mons-b", color: Colors.primaryColor },
                callback: () => setrescann(true),
              },
              cancel: {
                text: "Annuler",
                style: { fontFamily: "mons-e", color: Colors.primaryColor },
                callback: () => navigation.goBack(),
              },
            });
          }
        } else {
          dialogbox.current.confirm({
            title: "Carte expirée",
            content: `Cette opération ne peut être effectuée car la carte a déjà expiré; sa date d'expiration est ${unixToDate({ unix: expiresin })}, essayer avec une autre carte`,
            ok: {
              text: "Réessayer",
              style: { fontFamily: "mons-b", color: Colors.primaryColor },
              callback: () => setrescann(true),
            },
            cancel: {
              text: "Annuler",
              style: { fontFamily: "mons-e", color: Colors.primaryColor },
              callback: () => navigation.goBack(),
            },
          });
        }
      } else {
        dialogbox.current.confirm({
          title: "QR Code invalide",
          content: "Le QRCode scanné ne contient pas les informations requises (expiration, membre, coopérative)",
          ok: {
            text: "Réessayer",
            style: { fontFamily: "mons-b", color: Colors.primaryColor },
            callback: () => setrescann(true),
          },
          cancel: {
            text: "Annuler",
            style: { fontFamily: "mons-e", color: Colors.primaryColor },
            callback: () => navigation.goBack(),
          },
        });
      }
    } else {
      dialogbox.current.confirm({
        title: "Lecteur QR Code",
        content: "Le QRCode scanné est incorrect, veuillez scanner un QRCode qui est correcte",
        ok: {
          text: "Réessayer",
          style: { fontFamily: "mons-b", color: Colors.primaryColor },
          callback: () => setrescann(true),
        },
        cancel: {
          text: "Annuler",
          style: { fontFamily: "mons-e", color: Colors.primaryColor },
          callback: () => navigation.goBack(),
        },
      });
    }
  };

  return (
    <>
      <Title
        title={"Scanner QR Code"}
        subtitle="Scannez la carte d'un membre pour initier une demande de crédit"
        navigation={navigation}
      />
      <View style={styles.container}>
        <BarcodereaderComponenent
          navigation={navigation}
          rescann={rescann}
          instructionTitle="Scanner carte membre"
          instructionMessage="Pointez la caméra vers le QR code de la carte membre"
          cb={handleQRScan}
        />
      </View>
      <DialogBox ref={dialogbox} />
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.whiteColor,
  },
});