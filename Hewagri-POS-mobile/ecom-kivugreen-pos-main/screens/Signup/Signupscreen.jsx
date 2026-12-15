import * as React from 'react';
import { View, Text, TextInput, TouchableHighlight, ScrollView, Keyboard, KeyboardAvoidingView, Platform } from 'react-native';
import { Colors } from '../../assets/styles/Styles';
import Snackbar from 'react-native-snackbar';
import { Dims } from '../../assets/dimensions/Dimemensions';
import { Footer } from '../../components/Footer/comp.footer';
import { AntDesign, Entypo, FontAwesome, Ionicons, FontAwesome5 } from '@expo/vector-icons';
import { btn, inputGroup } from '../../assets/styles/Styles';
import Toast from 'react-native-toast-message';
import { onRunExternalRQST } from '../../services/communications';
import { routes } from '../../assets/helper/helper.routes';
import { Loader } from '../../components/Loader/comp.loader';
import { useWindowDimensions } from 'react-native';
import { Layout, Responsive } from '../../assets/tokens/DesignTokens';
import { Shadows } from '../../assets/tokens/DesignTokens';

export const SignupScreen = ({ navigation, route }) => {

  const { width, height } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const isMobile = width < Layout.breakpoints.md; // < 768px
  const isTablet = width >= Layout.breakpoints.md && width < Layout.breakpoints.lg; // 768-1024px
  const isDesktop = isWeb && width >= Layout.breakpoints.lg; // >= 1024px on web

  // Responsive values
  const formMaxWidth = isDesktop ? 420 : isTablet ? 480 : '92%';
  const screenPaddingHorizontal = isDesktop ? 32 : isTablet ? 24 : 16;
  const cardPadding = isDesktop ? 32 : isTablet ? 28 : 24;
  const logoSize = isDesktop ? 96 : isTablet ? 88 : 80;
  const borderRadius = isDesktop ? 16 : isTablet ? 14 : 12;
  const buttonHeight = isDesktop ? 56 : 52;
  const inputHeight = isDesktop ? 56 : isTablet ? 52 : 48;
  const fontScale = isDesktop ? 1 : isTablet ? 0.95 : 0.9;

  const [isloading, setisloading] = React.useState(false);
  const [nom, setnom] = React.useState("");
  const [postnom, setpostnom] = React.useState("");
  const [prenom, setprenom] = React.useState("");
  const [email, setemail] = React.useState("");
  const [phone, setphone] = React.useState("");
  const [password, setpassword] = React.useState("");
  const [confirmPassword, setconfirmPassword] = React.useState("");
  const [eye, seteye] = React.useState(true);
  const [eyeConfirm, seteyeConfirm] = React.useState(true);
  const [output, setoutput] = React.useState("");
  const ref = React.useRef();

  const validateForm = () => {
    if (!nom.trim()) {
      setoutput("Le nom est requis");
      return false;
    }
    if (!postnom.trim()) {
      setoutput("Le postnom est requis");
      return false;
    }
    if (!phone.trim()) {
      setoutput("Le numéro de téléphone est requis");
      return false;
    }
    if (!password.trim()) {
      setoutput("Le mot de passe est requis");
      return false;
    }
    if (password.length < 6) {
      setoutput("Le mot de passe doit contenir au moins 6 caractères");
      return false;
    }
    if (password !== confirmPassword) {
      setoutput("Les mots de passe ne correspondent pas");
      return false;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setoutput("Format d'email invalide");
      return false;
    }
    return true;
  };

  const onSubmit = async () => {
    setoutput("");
    if (!validateForm()) return;

    setisloading(true);
    try {
      await onRunExternalRQST({
        method: "POST",
        url: "/users/user/signup",
        data: {
          nom: nom.trim(),
          postnom: postnom.trim(),
          prenom: prenom.trim() || undefined,
          email: email.trim() || undefined,
          phone: phone.trim(),
          password: password,
        }
      }, (err, done) => {
        setisloading(false);
        if (done) {
          const { status, data, message } = done;
          switch (status) {
            case 200:
            case 201:
              // Success - navigate to verify account with user data
              Toast.show({
                type: 'success',
                text1: 'Inscription réussie',
                text2: 'Un code de vérification a été envoyé par SMS',
              });
              navigation.navigate(routes['verifyaccount'], {
                item: { user: data?.user, phone: phone.trim() }
              });
              break;
            case 400:
              setoutput(data?.message || message || "Données invalides");
              break;
            case 409:
              setoutput(data?.message || message || "Ce numéro est déjà enregistré");
              break;
            default:
              setoutput(data?.message || message || "Une erreur est survenue");
          }
        } else {
          const errMsg = err?.response?.data?.message || err?.message || "Erreur de connexion au serveur";
          setoutput(errMsg);
        }
      });
    } catch (error) {
      setisloading(false);
      setoutput("Une erreur inattendue s'est produite");
    }
  };

  return (
    <>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1, backgroundColor: Colors.primary[500] }}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            paddingBottom: isDesktop ? 80 : 40,
            backgroundColor: Colors.primary[500],
            paddingHorizontal: screenPaddingHorizontal,
          }}
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          keyboardDismissMode='interactive'
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ width: formMaxWidth, alignSelf: 'center', marginTop: isDesktop ? 80 : isTablet ? 48 : 32, marginBottom: isDesktop ? 60 : 32 }}>
            {/* Logo/Brand Section */}
            <View style={{ alignItems: "center", marginBottom: isDesktop ? 48 : 40, gap: 12 }}>
              <View style={{
                width: logoSize,
                height: logoSize,
                borderRadius: logoSize / 2,
                backgroundColor: Colors.whiteColor,
                justifyContent: 'center',
                alignItems: 'center',
                ...Shadows.shadow.md,
                marginBottom: 8,
              }}>
                <Ionicons name="leaf" size={logoSize * 0.5} color={Colors.primary[500]} />
              </View>
              <Text style={{
                fontSize: 28 * fontScale,
                fontWeight: '700',
                color: Colors.whiteColor,
                letterSpacing: -0.5,
                textAlign: 'center',
                maxWidth: '100%',
                fontFamily: "mons-b",
              }}>
                HewAgri POS
              </Text>
              <Text style={{
                fontSize: 15 * fontScale,
                color: 'rgba(255,255,255,0.9)',
                textAlign: 'center',
                maxWidth: '100%',
                lineHeight: 22 * fontScale,
                fontFamily: "mons-e",
              }}>
                Créez votre compte e-commerce
              </Text>
            </View>

            {/* Signup Form Card */}
            <View style={{ backgroundColor: Colors.whiteColor, borderRadius, padding: cardPadding, ...Shadows.shadow.xl }}>
              {String(output).length > 0 && (
                <View style={{
                  backgroundColor: Colors.dInRGBA,
                  borderRadius: 8,
                  padding: 12,
                  marginBottom: 16,
                  borderLeftWidth: 3,
                  borderLeftColor: Colors.danger.main,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                }}>
                  <Ionicons name="alert-circle-outline" size={22} color={Colors.danger.main} style={{ flexShrink: 0, marginTop: 0 }} />
                  <Text style={{ color: Colors.danger.main, flex: 1, flexShrink: 1, minWidth: 0, lineHeight: 20, fontFamily: "mons-e", fontSize: 13 * fontScale }}>
                    {output}
                  </Text>
                </View>
              )}

              {/* Nom Field */}
              <View style={inputGroup}>
                <Text style={{ fontFamily: "mons-b", color: Colors.text.primary, marginBottom: 8, fontSize: 14 * fontScale }}>Nom <Text style={{ color: Colors.danger.main }}>*</Text></Text>
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: Colors.neutral[50],
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: Colors.border.main,
                  minHeight: inputHeight,
                }}>
                  <View style={{
                    paddingHorizontal: 16,
                    borderRightWidth: 1,
                    borderRightColor: Colors.border.light,
                    justifyContent: 'center',
                    alignItems: 'center',
                    minWidth: 56,
                    flexShrink: 0,
                  }}>
                    <FontAwesome name="user" size={20} color={Colors.primary[500]} />
                  </View>
                  <TextInput
                    placeholder={isMobile ? "Nom" : "Votre nom"}
                    value={nom}
                    maxLength={50}
                    autoCapitalize="words"
                    autoComplete="given-name"
                    onChangeText={setnom}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      backgroundColor: 'transparent',
                      borderWidth: 0,
                      paddingHorizontal: 16,
                      paddingVertical: 14,
                      fontSize: 16 * fontScale,
                      height: inputHeight,
                      fontFamily: "mons",
                      color: Colors.text.primary,
                    }}
                  />
                </View>
              </View>

              {/* Postnom Field */}
              <View style={{ ...inputGroup, marginTop: 16 }}>
                <Text style={{ fontFamily: "mons-b", color: Colors.text.primary, marginBottom: 8, fontSize: 14 * fontScale }}>Postnom <Text style={{ color: Colors.danger.main }}>*</Text></Text>
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: Colors.neutral[50],
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: Colors.border.main,
                  minHeight: inputHeight,
                }}>
                  <View style={{
                    paddingHorizontal: 16,
                    borderRightWidth: 1,
                    borderRightColor: Colors.border.light,
                    justifyContent: 'center',
                    alignItems: 'center',
                    minWidth: 56,
                    flexShrink: 0,
                  }}>
                    <FontAwesome name="user" size={20} color={Colors.primary[500]} />
                  </View>
                  <TextInput
                    placeholder={isMobile ? "Postnom" : "Votre postnom"}
                    value={postnom}
                    maxLength={50}
                    autoCapitalize="words"
                    autoComplete="family-name"
                    onChangeText={setpostnom}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      backgroundColor: 'transparent',
                      borderWidth: 0,
                      paddingHorizontal: 16,
                      paddingVertical: 14,
                      fontSize: 16 * fontScale,
                      height: inputHeight,
                      fontFamily: "mons",
                      color: Colors.text.primary,
                    }}
                  />
                </View>
              </View>

              {/* Prénom Field (optional) */}
              <View style={{ ...inputGroup, marginTop: 16 }}>
                <Text style={{ fontFamily: "mons-b", color: Colors.text.primary, marginBottom: 8, fontSize: 14 * fontScale }}>Prénom</Text>
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: Colors.neutral[50],
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: Colors.border.main,
                  minHeight: inputHeight,
                }}>
                  <View style={{
                    paddingHorizontal: 16,
                    borderRightWidth: 1,
                    borderRightColor: Colors.border.light,
                    justifyContent: 'center',
                    alignItems: 'center',
                    minWidth: 56,
                    flexShrink: 0,
                  }}>
                    <FontAwesome name="user" size={20} color={Colors.primary[500]} />
                  </View>
                  <TextInput
                    placeholder={isMobile ? "Prénom (optionnel)" : "Votre prénom (optionnel)"}
                    value={prenom}
                    maxLength={50}
                    autoCapitalize="words"
                    autoComplete="additional-name"
                    onChangeText={setprenom}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      backgroundColor: 'transparent',
                      borderWidth: 0,
                      paddingHorizontal: 16,
                      paddingVertical: 14,
                      fontSize: 16 * fontScale,
                      height: inputHeight,
                      fontFamily: "mons",
                      color: Colors.text.primary,
                    }}
                  />
                </View>
              </View>

              {/* Email Field (optional) */}
              <View style={{ ...inputGroup, marginTop: 16 }}>
                <Text style={{ fontFamily: "mons-b", color: Colors.text.primary, marginBottom: 8, fontSize: 14 * fontScale }}>Email (optionnel)</Text>
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: Colors.neutral[50],
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: Colors.border.main,
                  minHeight: inputHeight,
                }}>
                  <View style={{
                    paddingHorizontal: 16,
                    borderRightWidth: 1,
                    borderRightColor: Colors.border.light,
                    justifyContent: 'center',
                    alignItems: 'center',
                    minWidth: 56,
                    flexShrink: 0,
                  }}>
                    <FontAwesome5 name="envelope" size={20} color={Colors.primary[500]} />
                  </View>
                  <TextInput
                    placeholder={isMobile ? "Email (optionnel)" : "votre@email.com (optionnel)"}
                    value={email}
                    maxLength={100}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                    onChangeText={setemail}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      backgroundColor: 'transparent',
                      borderWidth: 0,
                      paddingHorizontal: 16,
                      paddingVertical: 14,
                      fontSize: 16 * fontScale,
                      height: inputHeight,
                      fontFamily: "mons",
                      color: Colors.text.primary,
                    }}
                  />
                </View>
              </View>

              {/* Phone Field */}
              <View style={{ ...inputGroup, marginTop: 16 }}>
                <Text style={{ fontFamily: "mons-b", color: Colors.text.primary, marginBottom: 8, fontSize: 14 * fontScale }}>Numéro de téléphone <Text style={{ color: Colors.danger.main }}>*</Text></Text>
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: Colors.neutral[50],
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: Colors.border.main,
                  minHeight: inputHeight,
                }}>
                  <View style={{
                    paddingHorizontal: 16,
                    borderRightWidth: 1,
                    borderRightColor: Colors.border.light,
                    justifyContent: 'center',
                    alignItems: 'center',
                    minWidth: 56,
                    flexShrink: 0,
                  }}>
                    <Entypo name="phone" size={20} color={Colors.primary[500]} />
                  </View>
                  <TextInput
                    placeholder={isMobile ? "+243 xxx xxx xxx" : "ex: +243810000000"}
                    value={phone}
                    maxLength={20}
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    onChangeText={setphone}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      backgroundColor: 'transparent',
                      borderWidth: 0,
                      paddingHorizontal: 16,
                      paddingVertical: 14,
                      fontSize: 16 * fontScale,
                      height: inputHeight,
                      fontFamily: "mons",
                      color: Colors.text.primary,
                    }}
                  />
                </View>
              </View>

              {/* Password Field */}
              <View style={{ ...inputGroup, marginTop: 16 }}>
                <Text style={{ fontFamily: "mons-b", color: Colors.text.primary, marginBottom: 8, fontSize: 14 * fontScale }}>Mot de passe <Text style={{ color: Colors.danger.main }}>*</Text></Text>
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: Colors.neutral[50],
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: Colors.border.main,
                  minHeight: inputHeight,
                }}>
                  <View style={{
                    paddingHorizontal: 16,
                    borderRightWidth: 1,
                    borderRightColor: Colors.border.light,
                    justifyContent: 'center',
                    alignItems: 'center',
                    minWidth: 56,
                    flexShrink: 0,
                  }}>
                    <Entypo name="lock" size={20} color={Colors.primary[500]} />
                  </View>
                  <TextInput
                    placeholder="••••••••"
                    value={password}
                    secureTextEntry={eye}
                    autoComplete="new-password"
                    onChangeText={setpassword}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      backgroundColor: 'transparent',
                      borderWidth: 0,
                      paddingHorizontal: 16,
                      paddingVertical: 14,
                      fontSize: 16 * fontScale,
                      height: inputHeight,
                      fontFamily: "mons",
                      color: Colors.text.primary,
                    }}
                  />
                  <TouchableHighlight
                    underlayColor="transparent"
                    onPress={() => seteye(!eye)}
                    style={{ paddingHorizontal: 16, paddingVertical: 14, flexShrink: 0 }}
                  >
                    <Ionicons name={eye ? "eye-off-outline" : "eye-outline"} size={22} color={Colors.text.tertiary} />
                  </TouchableHighlight>
                </View>
              </View>

              {/* Confirm Password Field */}
              <View style={{ ...inputGroup, marginTop: 16 }}>
                <Text style={{ fontFamily: "mons-b", color: Colors.text.primary, marginBottom: 8, fontSize: 14 * fontScale }}>Confirmer le mot de passe <Text style={{ color: Colors.danger.main }}>*</Text></Text>
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: Colors.neutral[50],
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: Colors.border.main,
                  minHeight: inputHeight,
                }}>
                  <View style={{
                    paddingHorizontal: 16,
                    borderRightWidth: 1,
                    borderRightColor: Colors.border.light,
                    justifyContent: 'center',
                    alignItems: 'center',
                    minWidth: 56,
                    flexShrink: 0,
                  }}>
                    <Entypo name="lock" size={20} color={Colors.primary[500]} />
                  </View>
                  <TextInput
                    placeholder="••••••••"
                    value={confirmPassword}
                    secureTextEntry={eyeConfirm}
                    autoComplete="new-password"
                    onChangeText={setconfirmPassword}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      backgroundColor: 'transparent',
                      borderWidth: 0,
                      paddingHorizontal: 16,
                      paddingVertical: 14,
                      fontSize: 16 * fontScale,
                      height: inputHeight,
                      fontFamily: "mons",
                      color: Colors.text.primary,
                    }}
                  />
                  <TouchableHighlight
                    underlayColor="transparent"
                    onPress={() => seteyeConfirm(!eyeConfirm)}
                    style={{ paddingHorizontal: 16, paddingVertical: 14, flexShrink: 0 }}
                  >
                    <Ionicons name={eyeConfirm ? "eye-off-outline" : "eye-outline"} size={22} color={Colors.text.tertiary} />
                  </TouchableHighlight>
                </View>
              </View>

              {/* Submit Button */}
              <View style={{ marginTop: 24 }}>
                <TouchableHighlight
                  onPress={onSubmit}
                  disabled={isloading}
                  underlayColor={Colors.primary[600]}
                  style={{ minHeight: buttonHeight, borderRadius: isDesktop ? 10 : 8, backgroundColor: Colors.primary[500] }}
                  activeOpacity={0.9}
                >
                  {isloading ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                      <Loader size={20} color={Colors.whiteColor} />
                      <Text style={{ color: Colors.whiteColor, fontFamily: "mons-b", fontSize: 16 * fontScale }}>Création en cours...</Text>
                    </View>
                  ) : (
                    <Text style={{ color: Colors.whiteColor, fontFamily: "mons-b", fontSize: 16 * fontScale, textAlign: 'center' }}>Créer mon compte</Text>
                  )}
                </TouchableHighlight>
              </View>
            </View>

            {/* Divider with "OR" */}
            <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 28, gap: 16 }}>
              <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.3)' }} />
              <View style={{ backgroundColor: 'rgba(255,255,255,0.15)', paddingHorizontal: 16, paddingVertical: 4, borderRadius: 20 }}>
                <Text style={{ color: Colors.whiteColor, textTransform: 'uppercase', letterSpacing: 1.5, fontWeight: '600', fontFamily: "mons-e", fontSize: 11 * fontScale }}>Ou</Text>
              </View>
              <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.3)' }} />
            </View>

            {/* Secondary Actions */}
            <View style={{ gap: 10, marginTop: 4 }}>
              <TouchableHighlight
                underlayColor={Colors.neutral[200]}
                onPress={() => navigation.navigate(routes['auth'])}
                style={{ backgroundColor: Colors.whiteColor, borderWidth: 1.5, borderColor: Colors.primary[500], minHeight: buttonHeight, borderRadius: isDesktop ? 10 : 8 }}
                activeOpacity={0.9}
              >
                <Text style={{ color: Colors.primary[500], fontFamily: "mons-b", fontSize: 16 * fontScale, fontWeight: '600', textAlign: 'center' }}>J'ai déjà un compte</Text>
              </TouchableHighlight>

              <TouchableHighlight
                underlayColor={Colors.neutral[200]}
                onPress={() => Snackbar.show({ text: "Pour réinitialiser votre mot de passe, contactez l'administrateur de votre coopérative.", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.primary[600] })}
                style={{ backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.4)', minHeight: buttonHeight, borderRadius: isDesktop ? 10 : 8 }}
                activeOpacity={0.9}
              >
                <Text style={{ color: Colors.whiteColor, fontFamily: "mons-b", fontSize: 16 * fontScale, fontWeight: '600', textAlign: 'center' }}>Mot de passe oublié</Text>
              </TouchableHighlight>
            </View>

            {/* Footer info */}
            <View style={{ marginTop: 40, paddingTop: 28, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.15)', gap: 8, alignItems: 'center' }}>
              <Text style={{ color: 'rgba(255,255,255,0.7)', textAlign: 'center', lineHeight: 20, fontFamily: "mons-e", fontSize: 12 * fontScale }}>
                HewAgri POS - E-commerce agricole
              </Text>
              <Text style={{ color: 'rgba(255,255,255,0.55)', textAlign: 'center', lineHeight: 20, fontFamily: "mons-e", fontSize: 12 * fontScale }}>
                Version 1.0.0
              </Text>
            </View>
          </View>
        </ScrollView>
        <Footer />
      </KeyboardAvoidingView>
    </>
  )
}

export default SignupScreen;