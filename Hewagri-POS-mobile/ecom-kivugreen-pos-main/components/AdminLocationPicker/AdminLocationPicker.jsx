import * as React from 'react'
import { View, Text, TouchableOpacity, StyleSheet, Platform, ActivityIndicator, TextInput } from 'react-native'
import { SelectDropdown } from 'react-native-select-dropdown'
import { Entypo, Ionicons } from '@expo/vector-icons'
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

  const isWeb = Platform.OS === 'web'

  // Charger les pays
  const loadPays = React.useCallback(async () => {
    setLoading(prev => ({ ...prev, pays: true }))
    try {
      onRunExternalRQST({
        method: "GET",
        url: `/pays/list`
      }, (err, done) => {
        setLoading(prev => ({ ...prev, pays: false }))
        if (done && done.status === 200) {
          setPaysList(done.data.rows || [])
        } else {
          setError('Erreur chargement pays')
        }
      })
    } catch (e) {
      setLoading(prev => ({ ...prev, pays: false }))
      setError('Erreur réseau')
    }
  }, [])

  // Charger les provinces par pays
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
        url: `/provinces/list/${paysId}`
      }, (err, done) => {
        setLoading(prev => ({ ...prev, provinces: false }))
        if (done && done.status === 200) {
          setProvincesList(done.data.rows || [])
        } else {
          setProvincesList([])
        }
        // Reset downstream
        setTerritoiresList([])
        setChefferiesList([])
        setGroupementsList([])
        setVillagesList([])
      })
    } catch (e) {
      setLoading(prev => ({ ...prev, provinces: false }))
      setProvincesList([])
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
        url: `/territoires/list/${provinceId}`
      }, (err, done) => {
        setLoading(prev => ({ ...prev, territoires: false }))
        if (done && done.status === 200) {
          setTerritoiresList(done.data.rows || [])
        } else {
          setTerritoiresList([])
        }
        setChefferiesList([])
        setGroupementsList([])
        setVillagesList([])
      })
    } catch (e) {
      setLoading(prev => ({ ...prev, territoires: false }))
      setTerritoiresList([])
    }
  }, [])

  // Charger chefferies/groupements par territoire
  const loadChefferiesGroupements = React.useCallback(async (territoireId) => {
    if (!territoireId) {
      setChefferiesList([])
      setGroupementsList([])
      setVillagesList([])
      return
    }
    setLoading(prev => ({ ...prev, chefferies: true }))
    try {
      // Essayer d'abord l'endpoint chefferies
      onRunExternalRQST({
        method: "GET",
        url: `/chefferies/list/${territoireId}`
      }, (err, done) => {
        setLoading(prev => ({ ...prev, chefferies: false }))
        if (done && done.status === 200) {
          setChefferiesList(done.data.rows || [])
        } else {
          // Fallback: essayer groupements
          onRunExternalRQST({
            method: "GET",
            url: `/groupements/list/${territoireId}`
          }, (err2, done2) => {
            if (done2 && done2.status === 200) {
              setGroupementsList(done2.data.rows || [])
            }
          })
        }
        setVillagesList([])
      })
    } catch (e) {
      setLoading(prev => ({ ...prev, chefferies: false }))
      setChefferiesList([])
    }
  }, [])

  // Charger villages par chefferie/groupement
  const loadVillages = React.useCallback(async (parentId, type = 'chefferie') => {
    if (!parentId) {
      setVillagesList([])
      return
    }
    setLoading(prev => ({ ...prev, villages: true }))
    try {
      const endpoint = type === 'chefferie'
        ? `/villages/list/bychefferie/${parentId}`
        : `/villages/list/bygroupement/${parentId}`

      onRunExternalRQST({
        method: "GET",
        url: endpoint
      }, (err, done) => {
        setLoading(prev => ({ ...prev, villages: false }))
        if (done && done.status === 200) {
          setVillagesList(done.data.rows || [])
        } else {
          setVillagesList([])
        }
      })
    } catch (e) {
      setLoading(prev => ({ ...prev, villages: false }))
      setVillagesList([])
    }
  }, [])

  // Charger les données initiales
  React.useEffect(() => {
    loadPays()
  }, [loadPays])

  // Charger provinces quand pays change
  React.useEffect(() => {
    if (idpays) {
      loadProvinces(idpays)
    }
  }, [idpays, loadProvinces])

  // Charger territoires quand province change
  React.useEffect(() => {
    if (idprovince) {
      loadTerritoires(idprovince)
    }
  }, [idprovince, loadTerritoires])

  // Charger chefferies/groupements quand territoire change
  React.useEffect(() => {
    if (idterritoire) {
      loadChefferiesGroupements(idterritoire)
    }
  }, [idterritoire, loadChefferiesGroupements])

  // Charger villages quand chefferie/groupement change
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

  // Render dropdown component
  const renderDropdown = ({
    label,
    data,
    value,
    onChange,
    placeholder,
    required: isRequired = false,
    disabled: isDisabled = false,
    loading: isLoading = false,
    style,
    itemKey = 'id',
    itemLabel = 'label',
  }) => {
    const hasError = required && !value && !isLoading

    return (
      <View style={[fieldGroup, style]}>
        <Text style={[inputLabel, { fontSize: labelFontSize }]}>
          {label} {isRequired && <Text style={{ color: Colors.danger.main }}>*</Text>}
        </Text>
        <View style={inputGroup.container}>
          <View style={[inputGroup.inputcontainer, { width: "100%" }]}>
            <SelectDropdown
              search={data.length > 10}
              data={data}
              onSelect={(selectedItem) => {
                if (selectedItem && onChange) {
                  onChange(selectedItem[itemKey])
                }
              }}
              renderButton={(selectedItem, isOpened) => (
                <View style={{
                  ...dropdown.dropdownButtonStyle,
                  width: "100%",
                  backgroundColor: isDisabled ? Colors.neutral[100] : Colors.whiteColor,
                  height: inputHeight,
                  opacity: isDisabled ? 0.7 : 1,
                }}>
                  <Text style={{
                    ...dropdown.dropdownButtonTxtStyle,
                    fontFamily: Typography.fontFamily.bold,
                    color: isDisabled ? Colors.text.tertiary : Colors.primary[500],
                    fontSize: inputFontSize
                  }}>
                    {selectedItem && selectedItem[itemLabel] ? selectedItem[itemLabel] : placeholder}
                  </Text>
                  <Entypo name={isOpened ? 'chevron-up' : 'chevron-down'} size={18} color={isDisabled ? Colors.text.tertiary : "black"} />
                  {isLoading && (
                    <ActivityIndicator size="small" color={Colors.primary[500]} style={{ position: 'absolute', right: 10 }} />
                  )}
                </View>
              )}
              renderItem={(item, index, isSelected) => (
                <View style={{
                  ...dropdown.dropdownItemStyle,
                  ...(isSelected && { backgroundColor: '#D2D9DF' })
                }}>
                  <Text style={{
                    ...dropdown.dropdownItemTxtStyle,
                    fontFamily: Typography.fontFamily.medium,
                    fontSize: inputFontSize
                  }}>
                    {item[itemLabel] || item.village || item.province || item.territoire || item.chefferie || item.groupement || item.pays}
                  </Text>
                </View>
              )}
              showsVerticalScrollIndicator={false}
              dropdownStyle={dropdown.dropdownMenuStyle}
              defaultValue={value}
              disabled={isDisabled}
            />
          </View>
        </View>
        {hasError && (
          <Text style={[inputLabel, { fontSize: Typography.fontSize.xs, marginTop: Spacing.xs, color: Colors.danger.main }]}>
            Ce champ est requis
          </Text>
        )}
      </View>
    )
  }

  return (
    <View style={[styles.container, style]}>
      {/* Pays */}
      {showPays && (
        <View style={fieldGroup}>
          {renderDropdown({
            label: "Pays",
            data: paysList,
            value: idpays,
            onChange: (val) => {
              onPaysChange?.(val)
              onProvinceChange?.('')
              onTerritoireChange?.('')
              onChefferieChange?.('')
              onGroupementChange?.('')
              onVillageChange?.('')
            },
            placeholder: "Sélectionner un pays",
            required,
            disabled,
            loading: loading.pays,
            itemLabel: 'pays',
          })}
        </View>
      )}

      {/* Province */}
      <View style={fieldGroup}>
        {renderDropdown({
          label: "Province",
          data: provincesList,
          value: idprovince,
          onChange: (val) => {
            onProvinceChange?.(val)
            onTerritoireChange?.('')
            onChefferieChange?.('')
            onGroupementChange?.('')
            onVillageChange?.('')
          },
          placeholder: "Sélectionner une province",
          required,
          disabled: disabled || !idpays,
          loading: loading.provinces,
          itemLabel: 'province',
        })}
      </View>

      {/* Territoire */}
      <View style={fieldGroup}>
        {renderDropdown({
          label: "Territoire",
          data: territoiresList,
          value: idterritoire,
          onChange: (val) => {
            onTerritoireChange?.(val)
            onChefferieChange?.('')
            onGroupementChange?.('')
            onVillageChange?.('')
          },
          placeholder: "Sélectionner un territoire",
          required,
          disabled: disabled || !idprovince,
          loading: loading.territoires,
          itemLabel: 'territoire',
        })}
      </View>

      {/* Chefferie / Groupement */}
      {showChefferieGroupement && (
        <>
          <View style={fieldGroup}>
            {renderDropdown({
              label: "Chefferie",
              data: chefferiesList,
              value: idchefferie,
              onChange: (val) => {
                onChefferieChange?.(val)
                onGroupementChange?.('')
                onVillageChange?.('')
              },
              placeholder: "Sélectionner une chefferie",
              required: false,
              disabled: disabled || !idterritoire,
              loading: loading.chefferies,
              itemLabel: 'chefferie',
            })}
          </View>

          <View style={fieldGroup}>
            {renderDropdown({
              label: "Groupement",
              data: groupementsList,
              value: idgroupement,
              onChange: (val) => {
                onGroupementChange?.(val)
                onChefferieChange?.('')
                onVillageChange?.('')
              },
              placeholder: "Sélectionner un groupement",
              required: false,
              disabled: disabled || !idterritoire,
              loading: loading.groupements,
              itemLabel: 'groupement',
            })}
          </View>
        </>
      )}

      {/* Village / Ville */}
      <View style={fieldGroup}>
        {renderDropdown({
          label: "Village / Ville",
          data: villagesList,
          value: idvillage,
          onChange: onVillageChange,
          placeholder: "Sélectionner un village",
          required,
          disabled: disabled || !(idchefferie || idgroupement),
          loading: loading.villages,
          itemLabel: 'village',
        })}
      </View>

      {/* Adresse / Lieu-dit */}
      <View style={fieldGroup}>
        <Text style={[inputLabel, { fontSize: labelFontSize }]}>
          Adresse / Lieu-dit {required && <Text style={{ color: Colors.danger.main }}>*</Text>}
        </Text>
        <TextInput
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
        {required && !adresse_lieu_dit && !loading.villages && (
          <Text style={[inputLabel, { fontSize: Typography.fontSize.xs, marginTop: Spacing.xs, color: Colors.danger.main }]}>
            Ce champ est requis
          </Text>
        )}
      </View>

      {/* Indicateur de progression */}
      {(loading.pays || loading.provinces || loading.territoires || loading.chefferies || loading.groupements || loading.villages) && (
        <View style={styles.loadingBar}>
          <View style={styles.loadingBarFill} />
          <Text style={styles.loadingText}>Chargement des données géographiques...</Text>
        </View>
      )}

      {error && (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle-outline" size={16} color={Colors.danger.main} />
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
    animation: 'pulse 1.5s infinite',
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