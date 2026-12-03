import * as React from 'react'
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Platform, Alert } from 'react-native'
import { Entypo, Ionicons } from '@expo/vector-icons'
import {
  btnPrimary,
  btnPrimaryLg,
  btnGhost,
  btnGhostLg,
  btnOutline,
  btnOutlineLg,
  input,
  inputLabel,
  inputErrorText,
  inputHelperText,
  inputGroup,
  dropdown,
  card,
  cardElevated,
  cardOutlined,
  fieldGroup,
  fieldRow,
  fieldRowItem,
  divider,
  dividerVertical,
  text,
  flexRow,
  flexRowBetween,
  flexRowCenter,
  flexCol,
  flexColCenter,
  gridContainer,
  gridItem,
  gridItemFull,
  gridItemThird,
  gridItemQuarter,
  screenContainer,
  screenContainerCentered,
  section,
  sectionTitle,
  sectionSubtitle,
  touchableOpacity,
  Spacing,
  BorderRadius,
  Shadows,
  Colors,
  ComponentTokens,
  Typography,
  Layout,
  Responsive,
} from '../../assets/styles/Styles'

// Crop options for parcelle
const CROP_OPTIONS = [
  { id: 'mais', label: 'Maïs' },
  { id: 'haricot', label: 'Haricot' },
  { id: 'manioc', label: 'Manioc' },
  { id: 'patate', label: 'Pomme de terre' },
  { id: 'riz', label: 'Riz' },
  { id: 'cafe', label: 'Café' },
  { id: 'cacao', label: 'Cacao' },
  { id: 'banane', label: 'Banane' },
  { id: 'soja', label: 'Soja' },
  { id: 'autre', label: 'Autre' },
]

// Farming type options
const FARMING_TYPE_OPTIONS = [
  { id: 'pluviale', label: 'Agriculture pluviale' },
  { id: 'irrigation', label: 'Irrigation' },
  { id: 'maraichere', label: 'Maraîchère' },
  { id: 'perenne', label: 'Pérenne' },
  { id: 'elevage', label: 'Élevage' },
  { id: 'mixte', label: 'Mixte' },
  { id: 'autre', label: 'Autre' },
]

// Land tenure options
const TENURE_OPTIONS = [
  { id: 'proprietaire', label: 'Propriétaire' },
  { id: 'locataire', label: 'Locataire' },
  { id: 'metayage', label: 'Métayage' },
  { id: 'concession', label: 'Concession' },
  { id: 'domaine_public', label: 'Domaine public' },
  { id: 'autre', label: 'Autre' },
]

// Season options
const SAISON_OPTIONS = [
  { id: 'A', label: 'Saison A' },
  { id: 'B', label: 'Saison B' },
  { id: 'C', label: 'Saison C' },
]

const generateParcelleCode = (index) => {
  return `PAR-${String(index + 1).padStart(3, '0')}`
}

export const ParcellesManager = ({
  parcelles,
  onParcellesChange,
  disabled = false,
  maxParcelles = 10,
  style,
}) => {
  const [expandedIndex, setExpandedIndex] = React.useState(0)
  const [showAddConfirmation, setShowAddConfirmation] = React.useState(false)

  const createEmptyParcelle = (index) => ({
    id: `parcelle_${Date.now()}_${index}`,
    code_parcelle: generateParcelleCode(index),
    superficie_ha: '',
    adresse: '',
    culture: '',
    culture_libre: '',
    gps_latitude: '',
    gps_longitude: '',
    type_agriculture: '',
    rendement_observe: '',
    unite_rendement: 'kg/ha',
    tenure_fonciere: '',
    campagne: '',
    annee: new Date().getFullYear().toString(),
    statut: 'active',
    observations: '',
  })

  const handleAddParcelle = () => {
    if (parcelles.length >= maxParcelles) {
      Alert.alert('Limite atteinte', `Vous ne pouvez pas ajouter plus de ${maxParcelles} parcelles.`)
      return
    }
    const newParcelles = [...parcelles, createEmptyParcelle(parcelles.length)]
    onParcellesChange(newParcelles)
    setExpandedIndex(parcelles.length)
  }

  const handleRemoveParcelle = (index) => {
    if (parcelles.length <= 1) {
      Alert.alert('Action impossible', 'Vous devez avoir au moins une parcelle.')
      return
    }
    Alert.alert(
      'Supprimer la parcelle',
      `Voulez-vous vraiment supprimer la parcelle ${parcelles[index].code_parcelle} ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => {
            const newParcelles = parcelles.filter((_, i) => i !== index)
              .map((p, i) => ({ ...p, code_parcelle: generateParcelleCode(i) }))
            onParcellesChange(newParcelles)
            if (expandedIndex >= newParcelles.length) {
              setExpandedIndex(Math.max(0, newParcelles.length - 1))
            }
          }
        }
      ]
    )
  }

  const handleUpdateParcelle = (index, field, value) => {
    const newParcelles = [...parcelles]
    newParcelles[index] = { ...newParcelles[index], [field]: value }
    onParcellesChange(newParcelles)
  }

  const handleCropChange = (index, cropId) => {
    const parcelle = parcelles[index]
    const isAutre = cropId === 'autre'
    const newParcelles = [...parcelles]
    newParcelles[index] = {
      ...parcelle,
      culture: cropId,
      culture_libre: isAutre ? parcelle.culture_libre : '',
    }
    onParcellesChange(newParcelles)
  }

  const handleFarmingTypeChange = (index, typeId) => {
    handleUpdateParcelle(index, 'type_agriculture', typeId)
  }

  const handleTenureChange = (index, tenureId) => {
    handleUpdateParcelle(index, 'tenure_fonciere', tenureId)
  }

  const handleSaisonChange = (index, saisonId) => {
    handleUpdateParcelle(index, 'campagne', saisonId)
  }

  const toggleExpanded = (index) => {
    setExpandedIndex(prev => prev === index ? -1 : index)
  }

  const isWeb = Platform.OS === 'web'

  return (
    <View style={[styles.container, style]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Parcelles agricoles</Text>
        <Text style={styles.headerSubtitle}>
          {parcelles.length} parcelle{parcelles.length > 1 ? 's' : ''} enregistrée{parcelles.length > 1 ? 's' : ''}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={!isWeb}
      >
        {parcelles.map((parcelle, index) => (
          <View key={parcelle.id} style={styles.parcelleCard}>
            {/* Carte parcelle header */}
            <TouchableOpacity
              onPress={() => toggleExpanded(index)}
              style={styles.parcelleHeader}
              activeOpacity={0.9}
            >
              <View style={styles.parcelleHeaderLeft}>
                <View style={[
                  styles.parcelleBadge,
                  { backgroundColor: expandedIndex === index ? Colors.primary[500] : Colors.primary[100] }
                ]}>
                  <Text style={[
                    styles.parcelleBadgeText,
                    { color: expandedIndex === index ? Colors.whiteColor : Colors.primary[500] }
                  ]}>
                    {parcelle.code_parcelle}
                  </Text>
                </View>
                <View style={styles.parcelleHeaderInfo}>
                  <Text style={styles.parcelleTitle}>
                    Parcelle {index + 1}
                  </Text>
                  <View style={styles.parcelleMeta}>
                    {parcelle.superficie_ha && (
                      <Text style={styles.parcelleMetaItem}>
                        <Entypo name="map-marker" size={12} color={Colors.text.tertiary} />
                        {parseFloat(parcelle.superficie_ha).toFixed(2)} ha
                      </Text>
                    )}
                    {parcelle.culture && (
                      <Text style={styles.parcelleMetaItem}>
                        <Entypo name="leaf" size={12} color={Colors.text.tertiary} />
                        {CROP_OPTIONS.find(c => c.id === parcelle.culture)?.label || parcelle.culture}
                        {parcelle.culture === 'autre' && parcelle.culture_libre && ` (${parcelle.culture_libre})`}
                      </Text>
                    )}
                    {parcelle.campagne && (
                      <Text style={styles.parcelleMetaItem}>
                        <Ionicons name="calendar" size={12} color={Colors.text.tertiary} />
                        Saison {parcelle.campagne} {parcelle.annee}
                      </Text>
                    )}
                  </View>
                </View>
              </View>
              <View style={styles.parcelleHeaderRight}>
                <Ionicons
                  name={expandedIndex === index ? 'chevron-up' : 'chevron-down'}
                  size={24}
                  color={Colors.text.tertiary}
                />
                {parcelles.length > 1 && (
                  <TouchableOpacity
                    onPress={() => handleRemoveParcelle(index)}
                    style={styles.deleteButton}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="trash-outline" size={20} color={Colors.danger.main} />
                  </TouchableOpacity>
                )}
              </View>
            </TouchableOpacity>

            {/* Expanded parcelle details */}
            {expandedIndex === index && (
              <View style={styles.parcelleDetails}>
                <View style={styles.divider} />

                {/* Code parcelle */}
                <View style={fieldGroup}>
                  <Text style={[inputLabel, { fontSize: Typography.fontSize.sm }]}>Code parcelle</Text>
                  <TextInput
                    value={parcelle.code_parcelle}
                    onChangeText={(t) => handleUpdateParcelle(index, 'code_parcelle', t)}
                    style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%" }]}
                    disabled={disabled}
                    maxLength={20}
                    autoCapitalize="characters"
                  />
                </View>

                {/* Superficie & Adresse */}
                <View style={fieldRow}>
                  <View style={[fieldRowItem, { flex: 1 }]}>
                    <View style={fieldGroup}>
                      <Text style={[inputLabel, { fontSize: Typography.fontSize.sm }]}>Superficie (ha) <Text style={{ color: Colors.danger.main }}>*</Text></Text>
                      <TextInput
                        value={parcelle.superficie_ha}
                        onChangeText={(t) => handleUpdateParcelle(index, 'superficie_ha', t)}
                        placeholder="1.50"
                        keyboardType="decimal-pad"
                        style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%" }]}
                        disabled={disabled}
                      />
                    </View>
                  </View>
                  <View style={[fieldRowItem, { flex: 1 }]}>
                    <View style={fieldGroup}>
                      <Text style={[inputLabel, { fontSize: Typography.fontSize.sm }]}>Adresse / Lieu-dit</Text>
                      <TextInput
                        value={parcelle.adresse}
                        onChangeText={(t) => handleUpdateParcelle(index, 'adresse', t)}
                        placeholder="Ex: Quartier Mudja, Avenue des Palmiers"
                        style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%" }]}
                        disabled={disabled}
                        maxLength={200}
                      />
                    </View>
                  </View>
                </View>

                {/* Culture */}
                <View style={fieldGroup}>
                  <Text style={[inputLabel, { fontSize: Typography.fontSize.sm }]}>Culture principale <Text style={{ color: Colors.danger.main }}>*</Text></Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }}>
                    {CROP_OPTIONS.map((crop) => (
                      <TouchableOpacity
                        key={crop.id}
                        onPress={() => !disabled && handleCropChange(index, crop.id)}
                        style={{
                          paddingHorizontal: Spacing.md,
                          paddingVertical: Spacing.xs,
                          borderRadius: BorderRadius.full,
                          backgroundColor: parcelle.culture === crop.id ? Colors.primary[500] : Colors.surface.primary,
                          borderWidth: 1,
                          borderColor: parcelle.culture === crop.id ? Colors.primary[500] : Colors.border.main,
                        }}
                        disabled={disabled}
                      >
                        <Text style={{
                          fontFamily: Typography.fontFamily.medium,
                          fontSize: Typography.fontSize.xs,
                          color: parcelle.culture === crop.id ? Colors.whiteColor : Colors.text.primary,
                        }}>
                          {crop.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {parcelle.culture === 'autre' && (
                    <TextInput
                      value={parcelle.culture_libre}
                      onChangeText={(t) => handleUpdateParcelle(index, 'culture_libre', t)}
                      placeholder="Précisez la culture"
                      style={[input, { marginTop: Spacing.sm, fontFamily: Typography.fontFamily.regular, width: "100%" }]}
                      disabled={disabled}
                      maxLength={50}
                    />
                  )}
                </View>

                {/* GPS Coordinates */}
                <View style={fieldGroup}>
                  <Text style={[inputLabel, { fontSize: Typography.fontSize.sm }]}>Coordonnées GPS <Text style={{ color: Colors.text.tertiary, fontWeight: 'normal' }}> (optionnel)</Text></Text>
                  <View style={fieldRow}>
                    <View style={[fieldRowItem, { flex: 1 }]}>
                      <View style={fieldGroup}>
                        <Text style={[inputLabel, { fontSize: Typography.fontSize.xs }]}>Latitude</Text>
                        <TextInput
                          value={parcelle.gps_latitude}
                          onChangeText={(t) => handleUpdateParcelle(index, 'gps_latitude', t)}
                          placeholder="-2.123456"
                          keyboardType="decimal-pad"
                          style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", fontSize: Typography.fontSize.xs }]}
                          disabled={disabled}
                        />
                      </View>
                    </View>
                    <View style={[fieldRowItem, { flex: 1 }]}>
                      <View style={fieldGroup}>
                        <Text style={[inputLabel, { fontSize: Typography.fontSize.xs }]}>Longitude</Text>
                        <TextInput
                          value={parcelle.gps_longitude}
                          onChangeText={(t) => handleUpdateParcelle(index, 'gps_longitude', t)}
                          placeholder="28.123456"
                          keyboardType="decimal-pad"
                          style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", fontSize: Typography.fontSize.xs }]}
                          disabled={disabled}
                        />
                      </View>
                    </View>
                  </View>
                  <TouchableOpacity
                    onPress={() => {
                      // TODO: Intégrer expo-location pour récupérer la position actuelle
                    }}
                    style={{
                      marginTop: Spacing.xs,
                      paddingHorizontal: Spacing.md,
                      paddingVertical: Spacing.xs,
                      borderRadius: BorderRadius.button,
                      backgroundColor: Colors.primary[50],
                      borderWidth: 1,
                      borderColor: Colors.primary[200],
                      alignSelf: 'flex-start',
                    }}
                    disabled={disabled}
                  >
                    <Text style={{
                      fontFamily: Typography.fontFamily.medium,
                      fontSize: Typography.fontSize.xs,
                      color: Colors.primary[500],
                    }}>
                      <Ionicons name="location-outline" size={14} color={Colors.primary[500]} style={{ marginRight: 4 }} />
                      Utiliser ma position actuelle
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Type agriculture, Rendement, Unité */}
                <View style={fieldRow}>
                  <View style={[fieldRowItem, { flex: 1 }]}>
                    <View style={fieldGroup}>
                      <Text style={[inputLabel, { fontSize: Typography.fontSize.sm }]}>Type d'agriculture</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }}>
                        {FARMING_TYPE_OPTIONS.map((type) => (
                          <TouchableOpacity
                            key={type.id}
                            onPress={() => !disabled && handleFarmingTypeChange(index, type.id)}
                            style={{
                              paddingHorizontal: Spacing.sm,
                              paddingVertical: Spacing.xs,
                              borderRadius: BorderRadius.full,
                              backgroundColor: parcelle.type_agriculture === type.id ? Colors.primary[500] : Colors.surface.primary,
                              borderWidth: 1,
                              borderColor: parcelle.type_agriculture === type.id ? Colors.primary[500] : Colors.border.main,
                            }}
                            disabled={disabled}
                          >
                            <Text style={{
                              fontFamily: Typography.fontFamily.medium,
                              fontSize: Typography.fontSize.xs,
                              color: parcelle.type_agriculture === type.id ? Colors.whiteColor : Colors.text.primary,
                            }}>
                              {type.label}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  </View>
                  <View style={[fieldRowItem, { flex: 1 }]}>
                    <View style={fieldGroup}>
                      <Text style={[inputLabel, { fontSize: Typography.fontSize.sm }]}>Rendement observé</Text>
                      <View style={fieldRow}>
                        <View style={[fieldRowItem, { flex: 1 }]}>
                          <TextInput
                            value={parcelle.rendement_observe}
                            onChangeText={(t) => handleUpdateParcelle(index, 'rendement_observe', t)}
                            placeholder="2.5"
                            keyboardType="decimal-pad"
                            style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%" }]}
                            disabled={disabled}
                          />
                        </View>
                        <View style={[fieldRowItem, { flex: 1 }]}>
                          <TextInput
                            value={parcelle.unite_rendement}
                            onChangeText={(t) => handleUpdateParcelle(index, 'unite_rendement', t)}
                            placeholder="kg/ha"
                            style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%" }]}
                            disabled={disabled}
                          />
                        </View>
                      </View>
                    </View>
                  </View>
                </View>

                {/* Tenure foncière, Saison, Année, Statut */}
                <View style={fieldRow}>
                  <View style={[fieldRowItem, { flex: 1 }]}>
                    <View style={fieldGroup}>
                      <Text style={[inputLabel, { fontSize: Typography.fontSize.sm }]}>Statut foncier</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }}>
                        {TENURE_OPTIONS.map((tenure) => (
                          <TouchableOpacity
                            key={tenure.id}
                            onPress={() => !disabled && handleTenureChange(index, tenure.id)}
                            style={{
                              paddingHorizontal: Spacing.sm,
                              paddingVertical: Spacing.xs,
                              borderRadius: BorderRadius.full,
                              backgroundColor: parcelle.tenure_fonciere === tenure.id ? Colors.primary[500] : Colors.surface.primary,
                              borderWidth: 1,
                              borderColor: parcelle.tenure_fonciere === tenure.id ? Colors.primary[500] : Colors.border.main,
                            }}
                            disabled={disabled}
                          >
                            <Text style={{
                              fontFamily: Typography.fontFamily.medium,
                              fontSize: Typography.fontSize.xs,
                              color: parcelle.tenure_fonciere === tenure.id ? Colors.whiteColor : Colors.text.primary,
                            }}>
                              {tenure.label}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  </View>
                  <View style={[fieldRowItem, { flex: 1 }]}>
                    <View style={fieldGroup}>
                      <Text style={[inputLabel, { fontSize: Typography.fontSize.sm }]}>Saison / Année</Text>
                      <View style={fieldRow}>
                        <View style={[fieldRowItem, { flex: 1 }]}>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs }}>
                            {SAISON_OPTIONS.map((saison) => (
                              <TouchableOpacity
                                key={saison.id}
                                onPress={() => !disabled && handleSaisonChange(index, saison.id)}
                                style={{
                                  paddingHorizontal: Spacing.sm,
                                  paddingVertical: Spacing.xs,
                                  borderRadius: BorderRadius.button,
                                  backgroundColor: parcelle.campagne === saison.id ? Colors.primary[500] : Colors.surface.primary,
                                  borderWidth: 1,
                                  borderColor: parcelle.campagne === saison.id ? Colors.primary[500] : Colors.border.main,
                                }}
                                disabled={disabled}
                              >
                                <Text style={{
                                  fontFamily: Typography.fontFamily.medium,
                                  fontSize: Typography.fontSize.xs,
                                  color: parcelle.campagne === saison.id ? Colors.whiteColor : Colors.text.primary,
                                }}>
                                  {saison.label}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        </View>
                        <View style={[fieldRowItem, { flex: 1 }]}>
                          <TextInput
                            value={parcelle.annee}
                            onChangeText={(t) => handleUpdateParcelle(index, 'annee', t)}
                            placeholder="2024"
                            keyboardType="numeric"
                            style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", textAlign: 'center' }]}
                            disabled={disabled}
                            maxLength={4}
                          />
                        </View>
                      </View>
                    </View>
                  </View>
                </View>

                {/* Statut parcelle */}
                <View style={fieldGroup}>
                  <Text style={[inputLabel, { fontSize: Typography.fontSize.sm }]}>Statut de la parcelle</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }}>
                    {['active', 'en_jachere', 'abandonnee', 'vendue'].map((statut) => (
                      <TouchableOpacity
                        key={statut}
                        onPress={() => !disabled && handleUpdateParcelle(index, 'statut', statut)}
                        style={{
                          paddingHorizontal: Spacing.md,
                          paddingVertical: Spacing.xs,
                          borderRadius: BorderRadius.full,
                          backgroundColor: parcelle.statut === statut ? Colors.primary[500] : Colors.surface.primary,
                          borderWidth: 1,
                          borderColor: parcelle.statut === statut ? Colors.primary[500] : Colors.border.main,
                        }}
                        disabled={disabled}
                      >
                        <Text style={{
                          fontFamily: Typography.fontFamily.medium,
                          fontSize: Typography.fontSize.xs,
                          color: parcelle.statut === statut ? Colors.whiteColor : Colors.text.primary,
                        }}>
                          {statut.charAt(0).toUpperCase() + statut.slice(1).replace('_', ' ')}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                {/* Observations */}
                <View style={fieldGroup}>
                  <Text style={[inputLabel, { fontSize: Typography.fontSize.sm }]}>Observations</Text>
                  <TextInput
                    value={parcelle.observations}
                    onChangeText={(t) => handleUpdateParcelle(index, 'observations', t)}
                    placeholder="Notes additionnelles sur cette parcelle..."
                    style={[input, { fontFamily: Typography.fontFamily.regular, width: "100%", height: 80, textAlignVertical: 'top' }]}
                    disabled={disabled}
                    multiline
                    maxLength={500}
                  />
                </View>
              </View>
            )}
          </View>
        ))}

        {parcelles.length < maxParcelles && (
          <TouchableOpacity
            onPress={handleAddParcelle}
            disabled={disabled}
            style={styles.addParcelleButton}
            activeOpacity={0.8}
          >
            <Ionicons name="add-circle-outline" size={28} color={Colors.primary[500]} />
            <Text style={styles.addParcelleButtonText}>
              Ajouter une parcelle
            </Text>
          </TouchableOpacity>
        )}

        {parcelles.length >= maxParcelles && (
          <Text style={styles.maxParcellesText}>
            Nombre maximum de parcelles atteint ({maxParcelles})
          </Text>
        )}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: Colors.surface.primary,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    ...Shadows.shadow.sm,
  },
  header: {
    marginBottom: Spacing.md,
  },
  headerTitle: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.lg,
    color: Colors.text.primary,
  },
  headerSubtitle: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
    color: Colors.text.tertiary,
    marginTop: Spacing.xs,
  },
  listContainer: {
    paddingBottom: Spacing.md,
  },
  parcelleCard: {
    backgroundColor: Colors.background.primary,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border.light,
    overflow: 'hidden',
  },
  parcelleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
  },
  parcelleHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: Spacing.md,
  },
  parcelleHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  parcelleBadge: {
    width: 56,
    height: 28,
    borderRadius: BorderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  parcelleBadgeText: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.xs,
  },
  parcelleHeaderInfo: {
    flex: 1,
  },
  parcelleTitle: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.sm,
    color: Colors.text.primary,
  },
  parcelleMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
    marginTop: Spacing.xs,
  },
  parcelleMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.secondary,
  },
  deleteButton: {
    padding: Spacing.xs,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border.light,
    marginHorizontal: Spacing.md,
    marginVertical: Spacing.sm,
  },
  parcelleDetails: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
  },
  addParcelleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.button,
    borderWidth: 2,
    borderColor: Colors.primary[500],
    borderStyle: 'dashed',
    backgroundColor: Colors.primary[50],
    marginTop: Spacing.sm,
  },
  addParcelleButtonText: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.sm,
    color: Colors.primary[500],
  },
  maxParcellesText: {
    textAlign: 'center',
    color: Colors.text.tertiary,
    fontSize: Typography.fontSize.sm,
    fontFamily: Typography.fontFamily.regular,
    marginTop: Spacing.md,
    padding: Spacing.md,
  },
})

export default ParcellesManager