import * as React from 'react'
import { View, Text, StyleSheet, ActivityIndicator, TextInput, ScrollView } from 'react-native'
import { SafeIcon, Entypo, Ionicons } from '../../components/Icon/Icon'
import {
  Spacing,
  BorderRadius,
  Shadows,
  Colors,
  Typography,
  ComponentTokens,
  input,
  inputLabel,
  inputGroup,
  dropdown,
  fieldGroup,
  fieldRow,
  fieldRowItem,
} from '../../assets/styles/Styles'
import { onRunExternalRQST } from '../../services/communications'
import { CustomDropdown } from '../CustomDropdown/CustomDropdown'

// Données de fallback pour mode hors-ligne (RDC)
const FALLBACK_PAYS = [
  { id: 1, pays: 'République Démocratique du Congo', code: 'CD' },
]

// Provinces de la RDC (26 provinces)
const FALLBACK_PROVINCES = [
  { id: 1, province: 'Kinshasa', idpays: 1 },
  { id: 2, province: 'Kongo Central', idpays: 1 },
  { id: 3, province: 'Kwango', idpays: 1 },
  { id: 4, province: 'Kwilu', idpays: 1 },
  { id: 5, province: 'Mai-Ndombe', idpays: 1 },
  { id: 6, province: 'Kasaï', idpays: 1 },
  { id: 7, province: 'Kasaï-Central', idpays: 1 },
  { id: 8, province: 'Kasaï-Oriental', idpays: 1 },
  { id: 9, province: 'Lomami', idpays: 1 },
  { id: 10, province: 'Sankuru', idpays: 1 },
  { id: 11, province: 'Maniema', idpays: 1 },
  { id: 12, province: 'Sud-Kivu', idpays: 1 },
  { id: 13, province: 'Nord-Kivu', idpays: 1 },
  { id: 14, province: 'Ituri', idpays: 1 },
  { id: 15, province: 'Haut-Uele', idpays: 1 },
  { id: 16, province: 'Bas-Uele', idpays: 1 },
  { id: 17, province: 'Tshopo', idpays: 1 },
  { id: 18, province: 'Tshuapa', idpays: 1 },
  { id: 19, province: 'Mongala', idpays: 1 },
  { id: 20, province: 'Nord-Ubangi', idpays: 1 },
  { id: 21, province: 'Sud-Ubangi', idpays: 1 },
  { id: 22, province: 'Équateur', idpays: 1 },
  { id: 23, province: 'Tanganyika', idpays: 1 },
  { id: 24, province: 'Haut-Lomami', idpays: 1 },
  { id: 25, province: 'Lualaba', idpays: 1 },
  { id: 26, province: 'Haut-Katanga', idpays: 1 },
]

// Territoires principaux par province (échantillon pour fallback)
const FALLBACK_TERRITOIRES_BY_PROVINCE = {
  1: [{ id: 1, territoire: 'Kinshasa', idprovince: 1 }], // Kinshasa
  13: [ // Nord-Kivu
    { id: 1, territoire: 'Beni', idprovince: 13 },
    { id: 2, territoire: 'Butembo', idprovince: 13 },
    { id: 3, territoire: 'Goma', idprovince: 13 },
    { id: 4, territoire: 'Lubero', idprovince: 13 },
    { id: 5, territoire: 'Masisi', idprovince: 13 },
    { id: 6, territoire: 'Nyiragongo', idprovince: 13 },
    { id: 7, territoire: 'Rutshuru', idprovince: 13 },
    { id: 8, territoire: 'Walikale', idprovince: 13 },
  ],
  12: [ // Sud-Kivu
    { id: 9, territoire: 'Bukavu', idprovince: 12 },
    { id: 10, territoire: 'Fizi', idprovince: 12 },
    { id: 11, territoire: 'Idjwi', idprovince: 12 },
    { id: 12, territoire: 'Kabare', idprovince: 12 },
    { id: 13, territoire: 'Kalehe', idprovince: 12 },
    { id: 14, territoire: 'Mwenga', idprovince: 12 },
    { id: 15, territoire: 'Shabunda', idprovince: 12 },
    { id: 16, territoire: 'Uvira', idprovince: 12 },
  ],
  // Autres provinces - liste minimale
  2: [{ id: 17, territoire: 'Matadi', idprovince: 2 }],
  3: [{ id: 18, territoire: 'Kenge', idprovince: 3 }],
  // ... autres provinces auront des données via l'API
}

export const AdminLocationPicker = ({
  // Valeurs sélectionnées
  idpays,
  idprovince,
  idterritoire,
  idchefferie,
  idgroupement,
  idvillage,
  adresse_lieu_dit,

  // Callbacks
  onPaysChange,
  onProvinceChange,
  onTerritoireChange,
  onChefferieChange,
  onGroupementChange,
  onVillageChange,
  onAdresseChange,

  // Configuration
  disabled = false,
  required = true,
  showPays = true,
  showChefferieGroupement = true,
  onLoadComplete,
  // Listes avec champ de recherche (provinces, territoires, villages longs)
  searchable = true,
  // Erreurs « requis » affichées seulement après une tentative de validation
  // (le parent passe false tant que l'utilisateur n'a pas cliqué Continuer).
  showErrors = true,

  // Styles
  style,
  inputHeight,
  labelFontSize,
  inputFontSize,
}) => {
  const [paysList, setPaysList] = React.useState([])
  const [provincesList, setProvincesList] = React.useState([])
  const [territoiresList, setTerritoiresList] = React.useState([])
  const [chefferiesList, setChefferiesList] = React.useState([])
  const [groupementsList, setGroupementsList] = React.useState([])
  const [villagesList, setVillagesList] = React.useState([])

  const [loading, setLoading] = React.useState({})
  const [error, setError] = React.useState(null)
  const [usingFallback, setUsingFallback] = React.useState(false)

  // RDC est le pays par défaut et verrouillé - pré-charger les données RDC
  React.useEffect(() => {
    setPaysList(FALLBACK_PAYS)
    setUsingFallback(true)
    onPaysChange?.(FALLBACK_PAYS[0]?.id)
    console.log('AdminLocationPicker: RDC locked as default country')
  }, [onPaysChange])

  // Charger les provinces par pays (RDC uniquement)
  const loadProvinces = React.useCallback(async (paysId) => {
    if (!paysId) {
      setProvincesList([])
      setTerritoiresList([])
      setChefferiesList([])
      setGroupementsList([])
      setVillagesList([])
      return
    }
    setLoading(prev => ({ ...prev, provinces: true }))
    try {
      onRunExternalRQST({
        method: "GET",
        url: `/provinces/list`
      }, (err, done) => {
        setLoading(prev => ({ ...prev, provinces: false }))
        if (done && done.status === 200 && done.data?.rows?.length > 0) {
          setProvincesList(done.data.rows)
          setUsingFallback(false)
        } else {
          // Fallback: provinces de la RDC
          setProvincesList(FALLBACK_PROVINCES)
          setUsingFallback(true)
          console.warn('AdminLocationPicker: Using fallback provinces data (offline mode)')
        }
        // Reset downstream
        setTerritoiresList([])
        setChefferiesList([])
        setGroupementsList([])
        setVillagesList([])
      })
    } catch (e) {
      setLoading(prev => ({ ...prev, provinces: false }))
      setProvincesList(FALLBACK_PROVINCES)
      setUsingFallback(true)
      console.warn('AdminLocationPicker: Network error, using fallback provinces data')
    }
  }, [])

  // Charger les territoires par province
  const loadTerritoires = React.useCallback(async (provinceId) => {
    if (!provinceId) {
      setTerritoiresList([])
      setChefferiesList([])
      setGroupementsList([])
      setVillagesList([])
      return
    }
    setLoading(prev => ({ ...prev, territoires: true }))
    try {
      onRunExternalRQST({
        method: "GET",
        url: `/territoires/listbyprovince/${provinceId}`
      }, (err, done) => {
        setLoading(prev => ({ ...prev, territoires: false }))
        if (done && done.status === 200 && done.data?.rows?.length > 0) {
          setTerritoiresList(done.data.rows)
          setUsingFallback(false)
        } else {
          // Fallback: territoires pour cette province
          const fallbackTerritoires = FALLBACK_TERRITOIRES_BY_PROVINCE[provinceId] || []
          setTerritoiresList(fallbackTerritoires)
          if (fallbackTerritoires.length > 0) {
            setUsingFallback(true)
            console.warn(`AdminLocationPicker: Using fallback territoires data for province ${provinceId} (offline mode)`)
          }
        }
        setChefferiesList([])
        setGroupementsList([])
        setVillagesList([])
      })
    } catch (e) {
      setLoading(prev => ({ ...prev, territoires: false }))
      const fallbackTerritoires = FALLBACK_TERRITOIRES_BY_PROVINCE[provinceId] || []
      setTerritoiresList(fallbackTerritoires)
      if (fallbackTerritoires.length > 0) setUsingFallback(true)
      console.warn('AdminLocationPicker: Network error, using fallback territoires data')
    }
  }, [])

  // Chefferies/Groupements ne sont pas disponibles via l'API backend
  // On les laisse vides et on charge directement les villages par territoire
  const loadChefferiesGroupements = React.useCallback(async (territoireId) => {
    if (!territoireId) {
      setChefferiesList([])
      setGroupementsList([])
      setVillagesList([])
      return
    }
    // Pas d'endpoint API pour chefferies/groupements
    // On charge directement les villages
    setChefferiesList([])
    setGroupementsList([])
    setVillagesList([])
    loadVillages(territoireId, 'territoire')
  }, [])

  // Charger villages par territoire
  const loadVillages = React.useCallback(async (parentId, type = 'territoire') => {
    if (!parentId) {
      setVillagesList([])
      return
    }
    setLoading(prev => ({ ...prev, villages: true }))
    try {
      const endpoint = type === 'territoire'
        ? `/villages/list/byterritory/${parentId}`
        : `/villages/list/bychefferie/${parentId}`

      onRunExternalRQST({
        method: "GET",
        url: endpoint
      }, (err, done) => {
        setLoading(prev => ({ ...prev, villages: false }))
        if (done && done.status === 200 && done.data?.rows?.length > 0) {
          setVillagesList(done.data.rows)
          setUsingFallback(false)
        } else {
          setVillagesList([])
          if (type === 'territoire') {
            console.warn(`AdminLocationPicker: No villages found for territoire ${parentId}`)
          }
        }
      })
    } catch (e) {
      setLoading(prev => ({ ...prev, villages: false }))
      setVillagesList([])
      console.warn('AdminLocationPicker: Network error loading villages')
    }
  }, [])

  // Charger les provinces de la RDC au montage
  React.useEffect(() => {
    loadProvinces(FALLBACK_PAYS[0]?.id)
  }, [loadProvinces])

  // Charger territoires quand province change
  React.useEffect(() => {
    if (idprovince) {
      loadTerritoires(idprovince)
    }
  }, [idprovince, loadTerritoires])

  // Charger villages quand territoire change (chefferies/groupements pas dispo via API)
  React.useEffect(() => {
    if (idterritoire) {
      loadChefferiesGroupements(idterritoire)
    }
  }, [idterritoire, loadChefferiesGroupements])

  // Charger villages quand chefferie/groupement change (si jamais dispo)
  React.useEffect(() => {
    const parentId = idchefferie || idgroupement
    const type = idchefferie ? 'chefferie' : 'groupement'
    if (parentId) {
      loadVillages(parentId, type)
    }
  }, [idchefferie, idgroupement, loadVillages])

  // Notify when all required data is loaded
  React.useEffect(() => {
    if (onLoadComplete && !loading.pays && !loading.provinces && !loading.territoires) {
      onLoadComplete({
        pays: paysList,
        provinces: provincesList,
        territoires: territoiresList,
        chefferies: chefferiesList,
        groupements: groupementsList,
        villages: villagesList,
      })
    }
  }, [loading, paysList, provincesList, territoiresList, chefferiesList, groupementsList, villagesList, onLoadComplete])

  return (
    <View style={[styles.container, style]}>
      {/* Indicateur mode hors-ligne */}
      {usingFallback && (
        <View style={styles.offlineBanner}>
          <SafeIcon IconComponent={Ionicons} name="cloud-offline-outline" size={16} color={Colors.warning.main} />
          <Text style={styles.offlineText}>
            Mode hors-ligne : données de localisation par défaut (RDC)
          </Text>
        </View>
      )}

      {/* Pays - Verrouillé sur RDC */}
      {showPays && (
        <View style={fieldGroup}>
          <Text style={[inputLabel, { fontSize: labelFontSize }]}>
            Pays <Text style={{ color: Colors.danger.main }}>*</Text>
          </Text>
          <View style={inputGroup.container}>
            <View style={[inputGroup.inputcontainer, { width: "100%" }]}>
              <View style={{
                ...dropdown.dropdownButtonStyle,
                width: "100%",
                backgroundColor: Colors.neutral[100],
                height: inputHeight,
                opacity: 0.7,
                justifyContent: 'center',
              }}>
                <Text style={{
                  ...dropdown.dropdownButtonTxtStyle,
                  fontFamily: Typography.fontFamily.regular,
                  color: Colors.text.primary,
                  fontSize: inputFontSize,
                  textAlign: 'left',
                }}>
                  République Démocratique du Congo (RDC)
                </Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* Province */}
      <View style={fieldGroup}>
        <CustomDropdown
          label="Province"
          data={provincesList}
          value={idprovince}
          onChange={(val) => {
            onProvinceChange?.(val)
            onTerritoireChange?.('')
            onChefferieChange?.('')
            onGroupementChange?.('')
            onVillageChange?.('')
          }}
          placeholder="Sélectionner une province"
          required={required}
          disabled={disabled || !idpays}
          loading={loading.provinces}
          itemLabel='province'
          searchPlaceholder="Rechercher une province…"
          inputHeight={inputHeight}
          labelFontSize={labelFontSize}
          inputFontSize={inputFontSize}
          searchable={searchable}
          showError={showErrors}
        />
      </View>

      {/* Territoire */}
      <View style={fieldGroup}>
        <CustomDropdown
          label="Territoire"
          data={territoiresList}
          value={idterritoire}
          onChange={(val) => {
            onTerritoireChange?.(val)
            onChefferieChange?.('')
            onGroupementChange?.('')
            onVillageChange?.('')
          }}
          placeholder="Sélectionner un territoire"
          required={required}
          disabled={disabled || !idprovince}
          loading={loading.territoires}
          itemLabel='territoire'
          searchPlaceholder="Rechercher un territoire…"
          inputHeight={inputHeight}
          labelFontSize={labelFontSize}
          inputFontSize={inputFontSize}
          searchable={searchable}
          showError={showErrors}
        />
      </View>

      {/* Chefferie / Groupement - masqués car pas d'API backend */}
      {/* Conditionally render nothing - API endpoints not available */}
      {/* Using null instead of false && to avoid potential text node issues */}
      {null}

      {/* Village / Ville */}
      <View style={fieldGroup}>
        <CustomDropdown
          label="Village / Ville"
          data={villagesList}
          value={idvillage}
          onChange={onVillageChange}
          placeholder="Sélectionner un village"
          required={required}
          disabled={disabled || !idterritoire}
          loading={loading.villages}
          itemLabel='village'
          searchPlaceholder="Rechercher un village ou une ville…"
          inputHeight={inputHeight}
          labelFontSize={labelFontSize}
          inputFontSize={inputFontSize}
          searchable={searchable}
          showError={showErrors}
        />
      </View>

      {/* Adresse / Lieu-dit */}
      <View style={fieldGroup}>
        <Text style={[inputLabel, { fontSize: labelFontSize }]}>
          Adresse / Lieu-dit {required && <Text style={{ color: Colors.danger.main }}>*</Text>}
        </Text>
        <TextInput
          placeholderTextColor={Colors.text.placeholder}
          value={adresse_lieu_dit}
          onChangeText={onAdresseChange}
          placeholder="Ex: Quartier Mudja, Avenue des Palmiers, Numéro 12"
          style={[input, {
            fontFamily: Typography.fontFamily.regular,
            width: "100%",
            height: inputHeight,
            fontSize: inputFontSize,
            opacity: disabled ? 0.7 : 1,
          }]}
          disabled={disabled}
          maxLength={200}
          autoCapitalize="words"
        />
        {showErrors && required && !adresse_lieu_dit && !loading.villages && (
          <Text style={[inputLabel, { fontSize: Typography.fontSize.xs, marginTop: Spacing.xs, color: Colors.danger.main }]}>
            Ce champ est requis
          </Text>
        )}
      </View>

      {/* Indicateur de progression */}
      {(loading.pays || loading.provinces || loading.territoires || loading.villages) && (
        <View style={styles.loadingBar}>
          <View style={styles.loadingBarFill} />
          <Text style={styles.loadingText}>Chargement des données géographiques...</Text>
        </View>
      )}

      {error && (
        <View style={styles.errorBanner}>
          <SafeIcon IconComponent={Ionicons} name="alert-circle-outline" size={16} color={Colors.danger.main} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    backgroundColor: Colors.warning[50],
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.warning[200],
    marginBottom: Spacing.md,
  },
  offlineText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.warning.main,
    flex: 1,
  },
  loadingBar: {
    height: 4,
    backgroundColor: Colors.neutral[200],
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  loadingBarFill: {
    height: '100%',
    backgroundColor: Colors.primary[500],
    width: '30%',
    // Animation via keyframes not supported in StyleSheet, use Animated API instead
  },
  loadingText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.tertiary,
    textAlign: 'center',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    backgroundColor: Colors.danger[50],
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.danger[200],
    marginTop: Spacing.md,
  },
  errorText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.danger.main,
    flex: 1,
  },
})

export default AdminLocationPicker