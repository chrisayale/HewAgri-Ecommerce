import * as React from 'react'
import { View, Text, Pressable, StyleSheet, Platform, ActivityIndicator, TextInput, ScrollView, Modal, Dimensions } from 'react-native'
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
import { SafeIcon, Ionicons } from '../Icon/Icon'

// Fallback token values for defensive rendering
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

const CT = ComponentTokens || fallbackComponentTokens
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window')

// Global registry to ensure only one dropdown is open at a time
const closeDropdownRegistry = { current: null }

// Custom Dropdown component using Modal for proper overlay rendering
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
  showError = true,
  searchPlaceholder,
}) => {
  const [isOpen, setIsOpen] = React.useState(false)
  const [searchText, setSearchText] = React.useState('')
  const [buttonLayout, setButtonLayout] = React.useState({ x: 0, y: 0, width: 0, height: 0 })
  const buttonRef = React.useRef(null)
  const dropdownRef = React.useRef(null)
  const containerRef = React.useRef(null)

  // Close dropdown function - defined early for use in effects
  const closeDropdown = React.useCallback(() => {
    setIsOpen(false)
    setSearchText('')
    if (onBlur) onBlur()
    // Clear global registry
    if (closeDropdownRegistry.current === closeDropdown) {
      closeDropdownRegistry.current = null
    }
  }, [onBlur])

  // Handle Escape key on web
  React.useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        closeDropdown()
      }
    }
    if (Platform.OS === 'web') {
      document.addEventListener('keydown', handleKeyDown)
      return () => document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, closeDropdown])

  // Register this dropdown as the currently open one
  React.useEffect(() => {
    if (isOpen) {
      // Close any other open dropdown
      if (closeDropdownRegistry.current && closeDropdownRegistry.current !== closeDropdown) {
        closeDropdownRegistry.current()
      }
      closeDropdownRegistry.current = closeDropdown
    } else if (closeDropdownRegistry.current === closeDropdown) {
      closeDropdownRegistry.current = null
    }
  }, [isOpen, closeDropdown])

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
    closeDropdown()
  }

  const handleFocusWrapper = () => {
    if (!disabled) {
      measureButtonLayout()
      setIsOpen(true)
      if (onFocus) onFocus()
    }
  }

  const measureButtonLayout = () => {
    if (buttonRef.current) {
      if (Platform.OS === 'web') {
        // On web, use getBoundingClientRect
        const rect = buttonRef.current.getBoundingClientRect()
        setButtonLayout({
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
        })
      } else {
        // On native, use measureInWindow
        buttonRef.current.measureInWindow((x, y, width, height) => {
          setButtonLayout({ x, y, width, height })
        })
      }
    }
  }

  // Calculate dropdown position - flip up if not enough space below
  const getDropdownPosition = () => {
    const buttonBottom = buttonLayout.y + buttonLayout.height
    const dropdownMaxHeight = 240
    const spaceBelow = SCREEN_HEIGHT - buttonBottom - 20 // 20px margin from bottom
    const spaceAbove = buttonLayout.y - 20 // 20px margin from top

    const openUpward = spaceBelow < dropdownMaxHeight && spaceAbove >= dropdownMaxHeight

    return {
      top: openUpward ? buttonLayout.y - dropdownMaxHeight - 4 : buttonLayout.y + buttonLayout.height + 4,
      left: buttonLayout.x,
      width: buttonLayout.width,
      openUpward,
    }
  }

  const position = getDropdownPosition()

  // Custom render button
  const renderButtonContent = (selectedItem, isOpened) => {
    if (renderButton) {
      return renderButton(selectedItem, isOpened)
    }
    return (
      <View style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        height: inputHeight,
        paddingHorizontal: 0, // marge déjà portée par dropdownButtonStyle : texte aligné sur les champs
        minHeight: inputHeight,
      }}>
        <Text style={{
          ...dropdown.dropdownButtonTxtStyle,
          // Même police que les champs texte (Regular) ; valeur choisie en
          // couleur de saisie, texte d'exemple en gris foncé lisible.
          fontFamily: Typography.fontFamily.regular,
          color: selectedItem ? Colors.text.primary : Colors.text.placeholder,
          fontSize: inputFontSize,
          flex: 1,
          minHeight: inputHeight,
          lineHeight: inputHeight - 8,
          includeFontPadding: false,
          verticalAlign: 'middle',
          paddingVertical: 0,
        }}>
          {selectedItem && selectedItem[itemLabel] ? String(selectedItem[itemLabel]) : (placeholder || '—')}
        </Text>
        <SafeIcon
          IconComponent={Ionicons}
          name={isOpened ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={Colors.text.placeholder}
          style={{ marginLeft: Spacing.sm }}
        />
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
            backgroundColor: isSelected ? '#ECFDF5' : '#FFFFFF',
            paddingVertical: Spacing.md,
            paddingHorizontal: Spacing.md,
            minHeight: 48,
            borderBottomWidth: index < filteredData.length - 1 ? StyleSheet.hairlineWidth : 0,
            borderBottomColor: Colors.border.light,
          },
          pressed && { opacity: 0.85 }
        ]}
        android_ripple={{ color: Colors.primary[100] }}
        {...(Platform.OS !== 'web' ? {
          accessibilityRole: "option",
          accessibilitySelected: isSelected,
        } : {
          role: "option",
          "aria-selected": isSelected,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
          <Text style={{
            ...dropdown.dropdownItemTxtStyle,
            fontFamily: Typography.fontFamily.medium,
            fontSize: inputFontSize,
            color: isSelected ? '#15803D' : Colors.text.primary,
            lineHeight: inputFontSize + 6,
            includeFontPadding: false,
            flex: 1,
          }}>
            {String(item[itemLabel] || item.village || item.province || item.territoire || item.chefferie || item.groupement || item.pays || item.label || '—')}
          </Text>
          {isSelected && (
            <SafeIcon IconComponent={Ionicons} name="checkmark" size={18} color="#15803D" style={{ marginLeft: Spacing.sm }} />
          )}
        </View>
      </Pressable>
    )
  }

  // Render dropdown content
  const renderDropdownContent = () => (
    <View
      ref={dropdownRef}
      style={{
        ...dropdown.dropdownMenuStyle,
        ...dropdownStyle,
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        width: position.width || '100%',
        maxHeight: 240,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: Colors.border.main,
        borderRadius: 10,
        elevation: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 8,
        ...DesignTokenShadows.shadow.lg,
      }}
      onStartShouldSetResponder={() => true}
    >
      {searchable && (
        <View style={{ padding: 8, borderBottomWidth: 1, borderBottomColor: '#EEF2EF', backgroundColor: '#FFFFFF' }}>
          <View style={{
            flexDirection: 'row', alignItems: 'center', gap: 8,
            height: 40, paddingHorizontal: 12, borderRadius: 10,
            backgroundColor: '#F4F7F5', borderWidth: 1, borderColor: searchText ? '#0A8A4B' : '#E3E9E5',
          }}>
            <SafeIcon IconComponent={Ionicons} name="search" size={16} color={searchText ? '#0A8A4B' : '#8A968F'} />
            <TextInput
              placeholder={searchPlaceholder || 'Rechercher…'}
              placeholderTextColor={Colors.text.placeholder}
              value={searchText}
              onChangeText={setSearchText}
              enterKeyHint="search"
              autoCorrect={false}
              style={{
                flex: 1, height: '100%', padding: 0,
                fontSize: 14,
                fontFamily: Typography.fontFamily.regular,
                color: '#17231D',
                ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}),
              }}
              autoFocus
            />
            {searchText ? (
              <Pressable onPress={() => setSearchText('')} hitSlop={8} accessibilityLabel="Effacer la recherche">
                <SafeIcon IconComponent={Ionicons} name="close-circle" size={16} color="#8A968F" />
              </Pressable>
            ) : null}
          </View>
          {searchText ? (
            <Text style={{ marginTop: 6, marginLeft: 2, fontSize: 11, fontFamily: Typography.fontFamily.regular, color: '#6B7A72' }}>
              {filteredData.length} résultat{filteredData.length > 1 ? 's' : ''}
            </Text>
          ) : null}
        </View>
      )}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ maxHeight: searchable ? 200 : 240, paddingBottom: Spacing.md }}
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
  )

  return (
    <View style={[fieldGroup, style]} ref={containerRef}>
      {label && (
        <Text style={[inputLabel, { fontSize: labelFontSize }]}>
          {label} {required && <Text style={{ color: Colors.danger.main }}>*</Text>}
        </Text>
      )}

      {/* Dropdown Trigger Button */}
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
          "aria-haspopup": "listbox",
        })}
      >
        {renderButtonContent(selectedItem, isOpen)}
      </Pressable>

      {/* Error message - only show when not open to avoid overlap */}
      {hasError && !isOpen && (
        <Text style={[inputLabel, { fontSize: Typography.fontSize.xs, marginTop: Spacing.sm, color: Colors.danger.main, paddingHorizontal: 2 }]}>
          Ce champ est requis
        </Text>
      )}

      {/* Modal-based Dropdown Overlay */}
      <Modal
        transparent
        visible={isOpen && !disabled}
        animationType="fade"
        onRequestClose={closeDropdown}
        supportedOrientations={['portrait', 'landscape']}
      >
        {/* Full-screen backdrop for click-outside-to-close */}
        <Pressable
          style={StyleSheet.absoluteFillObject}
          onPress={closeDropdown}
          accessibilityLabel="Fermer le menu déroulant"
        >
          <View style={StyleSheet.absoluteFillObject} />
        </Pressable>

        {/* Positioned dropdown content */}
        <View
          style={{
            position: 'absolute',
            top: position.top,
            left: position.left,
            width: position.width,
            zIndex: 9999,
          }}
          pointerEvents="box-none"
        >
          {renderDropdownContent()}
        </View>
      </Modal>
    </View>
  )
}

export default CustomDropdown