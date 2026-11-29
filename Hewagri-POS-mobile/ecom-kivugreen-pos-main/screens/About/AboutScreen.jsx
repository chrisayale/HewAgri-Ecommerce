import * as React from 'react';
import { View, Text, ScrollView, StyleSheet, Platform, Dimensions } from 'react-native';
import { Colors } from '../../assets/colors/Colors';
import { appname } from '../../assets/configs/configs';
import { Dims } from '../../assets/dimensions/Dimemensions';
import { Footer } from '../../components/Footer/comp.footer';
import { Title } from '../../components/Title/Title';
import { MaterialIcons, MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';

const { width: screenWidth } = Dimensions.get('window');
const isWeb = Platform.OS === 'web';

const HEWAGRI_GREEN = '#1B7A43';
const HEWAGRI_GREEN_DARK = '#1E7E48';
const CARD_BG = '#F8FAF9';
const CARD_BORDER = '#E2E8F0';
const MAX_CONTENT_WIDTH = 820;

const features = [
  {
    id: 'buyers-sellers',
    icon: 'account-group',
    iconLib: MaterialCommunityIcons,
    title: 'Acheteurs et vendeurs réunis',
    description: 'Trouvez tout ce dont vous avez besoin en un seul endroit. Les agriculteurs peuvent présenter leurs récoltes et leurs produits, tandis que les acheteurs peuvent parcourir une large gamme de produits agricoles, du frais aux produits transformés.',
  },
  {
    id: 'fresh-local',
    icon: 'leaf',
    iconLib: MaterialIcons,
    title: 'Produits frais, locaux et de qualité',
    description: 'Nous mettons l\'accent sur la qualité et la fraîcheur des produits. Nos vendeurs sont soigneusement sélectionnés pour vous offrir des produits agricoles de première qualité, souvent locaux et cultivés de manière responsable.',
  },
  {
    id: 'search-filters',
    icon: 'magnify',
    iconLib: MaterialCommunityIcons,
    title: 'Recherche avancée et filtres personnalisés',
    description: 'Trouvez rapidement les produits que vous cherchez grâce à notre fonction de recherche avancée et à nos filtres personnalisés. Que vous ayez besoin de fruits, de légumes, de céréales ou d\'autres produits, nous avons ce qu\'il vous faut.',
  },
  {
    id: 'communication',
    icon: 'chat-outline',
    iconLib: Ionicons,
    title: 'Communication simplifiée',
    description: 'Notre système de messagerie intégré facilite la communication entre acheteurs et vendeurs. Discutez des détails de la transaction, de la livraison et plus encore en toute simplicité.',
  },
  {
    id: 'sustainable',
    icon: 'earth',
    iconLib: MaterialCommunityIcons,
    title: 'Commerce local et durable',
    description: 'En soutenant les agriculteurs locaux, vous contribuez à promouvoir une économie agricole durable et à réduire votre empreinte carbone en privilégiant les produits locaux.',
  },
];

const renderFeatureCard = ({ item, index }) => {
  const IconComponent = item.iconLib;
  return (
    <View key={item.id} style={styles.featureCard}>
      <View style={styles.featureIconWrapper}>
        <IconComponent name={item.icon} size={28} color={HEWAGRI_GREEN} />
      </View>
      <View style={styles.featureContent}>
        <Text style={styles.featureTitle}>{item.title}</Text>
        <Text style={styles.featureDescription}>{item.description}</Text>
      </View>
    </View>
  );
};

export const AboutScreen = ({ navigation }) => {
  const contentPadding = isWeb ? 48 : 24;
  const containerMaxWidth = isWeb ? MAX_CONTENT_WIDTH : '100%';

  return (
    <View style={{ backgroundColor: Colors.whiteColor, flex: 1 }}>
      <Title
        title={`À propos de ${appname}`}
        subtitle={`Ce qu'il faut savoir sur ${appname}`}
        navigation={navigation}
      />
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: contentPadding,
          paddingBottom: isWeb ? 80 : 40,
          paddingTop: isWeb ? 32 : 16,
          alignItems: 'center',
          maxWidth: containerMaxWidth,
          width: '100%',
        }}
        showsVerticalScrollIndicator={!isWeb}
      >
        <View style={[styles.contentWrapper, { width: '100%' }]}>
          {/* Introduction */}
          <View style={styles.introSection}>
            <Text style={styles.introTitle}>Bienvenue sur {appname} !</Text>
            <Text style={styles.introText}>
              Facilitez vos échanges agricoles avec <Text style={styles.highlight}>{appname}</Text>, votre plateforme de mise en relation entre acheteurs et vendeurs de produits agricoles. Que vous soyez agriculteur, acheteur en gros ou simplement passionné par l'agriculture, notre application est conçue pour répondre à vos besoins.
            </Text>
          </View>

          {/* Features */}
          <View style={styles.featuresSection}>
            {features.map((feature, index) => renderFeatureCard({ item: feature, index }))}
          </View>

          {/* Call to Action */}
          <View style={styles.ctaSection}>
            <Text style={styles.ctaTitle}>Prêt à rejoindre l'aventure ?</Text>
            <Text style={styles.ctaText}>
              Que vous soyez un petit producteur, un grossiste ou un acheteur à la recherche de produits frais, <Text style={styles.highlight}>{appname}</Text> est là pour vous aider à simplifier vos échanges agricoles. Inscrivez-vous dès aujourd'hui et rejoignez notre communauté florissante d'agriculteurs et d'amoureux de l'agriculture !
            </Text>
          </View>
        </View>
      </ScrollView>
      <Footer />
    </View>
  );
};

const styles = StyleSheet.create({
  contentWrapper: {
    width: '100%',
  },
  introSection: {
    marginBottom: 32,
  },
  introTitle: {
    fontFamily: 'mons-b',
    fontSize: 28,
    color: Colors.textColor || '#1A1A2E',
    marginBottom: 12,
    textAlign: 'left',
    lineHeight: 36,
  },
  introText: {
    fontFamily: 'mons-e',
    fontSize: 16,
    color: Colors.textColor || '#374151',
    lineHeight: 24,
    textAlign: 'left',
  },
  featuresSection: {
    gap: 16,
  },
  featureCard: {
    flexDirection: 'row',
    backgroundColor: CARD_BG,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 12,
    padding: 20,
    minHeight: 100,
  },
  featureIconWrapper: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: 'rgba(27, 122, 67, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
    flexShrink: 0,
  },
  featureContent: {
    flex: 1,
    justifyContent: 'center',
  },
  featureTitle: {
    fontFamily: 'mons-b',
    fontSize: 17,
    color: Colors.textColor || '#1A1A2E',
    marginBottom: 6,
    lineHeight: 24,
  },
  featureDescription: {
    fontFamily: 'mons-e',
    fontSize: 14,
    color: Colors.textColor || '#4B5563',
    lineHeight: 22,
    textAlign: 'left',
  },
  ctaSection: {
    marginTop: 40,
    padding: 24,
    backgroundColor: 'rgba(27, 122, 67, 0.05)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(27, 122, 67, 0.15)',
  },
  ctaTitle: {
    fontFamily: 'mons-b',
    fontSize: 22,
    color: HEWAGRI_GREEN,
    marginBottom: 12,
    textAlign: 'left',
    lineHeight: 30,
  },
  ctaText: {
    fontFamily: 'mons-e',
    fontSize: 15,
    color: Colors.textColor || '#374151',
    lineHeight: 24,
    textAlign: 'left',
  },
  highlight: {
    fontFamily: 'mons-b',
    color: HEWAGRI_GREEN,
  },
});

export default AboutScreen;