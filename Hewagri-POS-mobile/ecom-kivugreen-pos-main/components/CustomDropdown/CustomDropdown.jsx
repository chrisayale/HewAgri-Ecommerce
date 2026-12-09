import * as React from 'react'
import { View, Text, Pressable, StyleSheet, Platform, ActivityIndicator, TextInput, ScrollView } from 'react-native'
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
} from '../../assets/styles/Styles'
import { Shadows as DesignTokenShadows } from '../../assets/tokens/DesignTokens'

// Fallback token values for defensive rendering (in case ComponentTokens is unavailable)
const fallbackComponentTokens = {
  input: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    height: { sm: 40, md: 48, lg: 56 },
    borderRadius: 8,
    borderWidth: 1,
    fontSize: 14,
    placeholderOpacity: 0.5,
  },
  button: {
    height: { sm: 36, md: 44, lg: 52, xl: 60 },
    paddingHorizontal: { sm: 12, md: 16, lg: 24, xl: 32 },
    borderRadius: 8,
    fontWeight: '600',
  },
}

// Safe accessor for ComponentTokens with fallback
const CT = ComponentTokens || fallbackComponentTokens

// Custom Dropdown component compatible with both native and web
export const CustomDropdown = ({
  label,
  data,
  value,
  onChange,
  placeholder,
  required = false,
  disabled = false,
  loading = false,
  style,
  itemKey = 'id',
  itemLabel = 'label',
  inputHeight,
  labelFontSize,
  inputFontSize,
  searchable = false,
  renderButton,
  renderItem,
  dropdownStyle,
  defaultValue,
  onBlur,
  onFocus,
  accessibilityLabel,
  showError = true, // Control when to show validation error
}) => {
  const [isOpen, setIsOpen] = React.useState(false)
  const [searchText, setSearchText] = React.useState('')
  const buttonRef = React.useRef(null)
  const dropdownRef = React.useRef(null)

  const filteredData = React.useMemo(() => {
    if (!searchable || !searchText) return data
    return data.filter(item => {
      const labelValue = item[itemLabel] || item.village || item.province || item.territoire || item.chefferie || item.groupement || item.pays || item.label || ''
      return String(labelValue).toLowerCase().includes(searchText.toLowerCase())
    })
  }, [data, searchText, searchable, itemLabel])

  const hasError = required && !value && !loading && showError

  const selectedItem = React.useMemo(() =>
    data.find(item => item[itemKey] === value),
    [data, value, itemKey]
  )

  const handleSelect = (item) => {
    if (onChange) {
      onChange(item[itemKey])
    }
    setIsOpen(false)
    setSearchText('')
  }

  const handleBlurWrapper = () => {
    // Delay to allow item click to register
    setTimeout(() => {
      setIsOpen(false)
      if (onBlur) onBlur()
    }, 200)
  }

  const handleFocusWrapper = () => {
    if (!disabled) {
      setIsOpen(true)
      if (onFocus) onFocus()
    }
  }

  // Custom render button
  const renderButtonContent = (selectedItem, isOpened) => {
    if (renderButton) {
      return renderButton(selectedItem, isOpened)
    }
    // Return only the button content (Text + icon + loader) without outer styled View
    // The Pressable now handles all button styling (border, background, height, etc.)
    return (
      <View style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        height: inputHeight,
        paddingHorizontal: CT.input.paddingHorizontal,
        minHeight: inputHeight,
      }}>
        <Text style={{
          ...dropdown.dropdownButtonTxtStyle,
          fontFamily: Typography.fontFamily.bold,
          color: disabled ? Colors.text.tertiary : (selectedItem ? Colors.primary[500] : Colors.text.tertiary),
          fontSize: inputFontSize,
          flex: 1,
          minHeight: inputHeight,
          lineHeight: inputHeight - 8, // Match button height minus padding for vertical centering
          includeFontPadding: false,
          verticalAlign: 'middle',
          paddingVertical: 0,
        }}>
          {selectedItem && selectedItem[itemLabel] ? String(selectedItem[itemLabel]) : (placeholder || '—')}
        </Text>
        <Text style={{ fontSize: 18, color: disabled ? Colors.text.tertiary : Colors.text.primary, marginLeft: Spacing.sm, lineHeight: inputHeight }}>
          {isOpened ? '▲' : '▼'}
        </Text>
        {loading && (
          <ActivityIndicator size="small" color={Colors.primary[500]} style={{ marginLeft: Spacing.sm }} />
        )}
      </View>
    )
  }

  // Custom render item
  const renderItemContent = (item, index, isSelected) => {
    if (renderItem) {
      return renderItem(item, index, isSelected)
    }
    return (
      <Pressable
        key={`${item[itemKey]}_${index}`}
        onPress={() => handleSelect(item)}
        style={({ pressed }) => [
          {
            ...dropdown.dropdownItemStyle,
            backgroundColor: isSelected ? '#D2D9DF' : Colors.whiteColor,
            paddingVertical: Spacing.md,
            paddingHorizontal: Spacing.md,
            minHeight: 44,
          },
          pressed && { opacity: 0.7 }
        ]}
        android_ripple={{ color: Colors.primary[200] }}
        {...(Platform.OS !== 'web' ? {
          accessibilityRole: "option",
          accessibilitySelected: isSelected,
        } : {
          role: "option",
          "aria-selected": isSelected,
        })}
      >
        <Text style={{
          ...dropdown.dropdownItemTxtStyle,
          fontFamily: Typography.fontFamily.medium,
          fontSize: inputFontSize,
          color: isSelected ? Colors.primary[500] : Colors.text.primary,
          lineHeight: inputFontSize + 4,
          includeFontPadding: false,
        }}>
          {String(item[itemLabel] || item.village || item.province || item.territoire || item.chefferie || item.groupement || item.pays || item.label || '—')}
        </Text>
      </Pressable>
    )
  }

  return (
    <View style={[fieldGroup, style]}>
      {label && (
        <Text style={[inputLabel, { fontSize: labelFontSize }]}>
          {label} {required && <Text style={{ color: Colors.danger.main }}>*</Text>}
        </Text>
      )}
      <View style={{ width: "100%", position: 'relative' }}>
        <Pressable
          ref={buttonRef}
          onPress={handleFocusWrapper}
          disabled={disabled}
          style={({ pressed }) => [
            {
              width: "100%",
              backgroundColor: disabled ? Colors.neutral[100] : Colors.whiteColor,
              minHeight: inputHeight,
              height: inputHeight,
              opacity: disabled ? 0.7 : 1,
              borderWidth: 1,
              borderColor: hasError ? Colors.danger.main : Colors.border.main,
              borderRadius: BorderRadius.input,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: CT.input.paddingHorizontal,
            },
            pressed && { opacity: 0.9 }
          ]}
          android_ripple={{ color: Colors.primary[200] }}
          {...(Platform.OS !== 'web' ? {
            accessibilityRole: "combobox",
            accessibilityExpanded: isOpen,
            accessibilityLabel: accessibilityLabel || label,
          } : {
            role: "combobox",
            "aria-expanded": isOpen,
            "aria-label": accessibilityLabel || label,
          })}
        >
          {renderButtonContent(selectedItem, isOpen)}
        </Pressable>

          {isOpen && !disabled && (
            <View
              ref={dropdownRef}
              style={{
                ...dropdown.dropdownMenuStyle,
                ...dropdownStyle,
                position: 'absolute',
                top: inputHeight + 2,
                left: 0,
                right: 0,
                zIndex: 1000,
                maxHeight: 250,
                backgroundColor: Colors.whiteColor,
                borderWidth: 1,
                borderColor: Colors.border.main,
                borderRadius: BorderRadius.input,
                ...DesignTokenShadows.shadow.lg,
              }}
              onStartShouldSetResponder={() => true}
            >
              {searchable && (
                <TextInput
                  placeholder="Rechercher..."
                  value={searchText}
                  onChangeText={setSearchText}
                  enterKeyHint="search"
                  style={{
                    padding: Spacing.sm,
                    borderBottomWidth: 1,
                    borderBottomColor: Colors.border.main,
                    fontSize: inputFontSize,
                    fontFamily: Typography.fontFamily.regular,
                    backgroundColor: Colors.whiteColor,
                  }}
                  autoFocus
                  onBlur={handleBlurWrapper}
                />
              )}
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ maxHeight: searchable ? 200 : 250 }}
              >
                {filteredData.length === 0 ? (
                  <View style={{ padding: Spacing.md, alignItems: 'center' }}>
                    <Text style={{ color: Colors.text.tertiary, fontSize: inputFontSize }}>Aucun résultat</Text>
                  </View>
                ) : (
                  filteredData.map((item, index) => renderItemContent(item, index, item[itemKey] === value))
                )}
              </ScrollView>
            </View>
          )}
        </View>
      {hasError && (
        <Text style={[inputLabel, { fontSize: Typography.fontSize.xs, marginTop: Spacing.sm, color: Colors.danger.main, paddingHorizontal: 2 }]}>
          Ce champ est requis
        </Text>
      )}
    </View>
  )
}

export default CustomDropdown