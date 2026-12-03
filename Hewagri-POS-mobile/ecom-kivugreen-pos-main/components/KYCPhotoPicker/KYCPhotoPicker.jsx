import * as React from 'react'
import { View, Text, TouchableOpacity, StyleSheet, Platform, Alert, Image, ActivityIndicator } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { Ionicons, Entypo } from '@expo/vector-icons'
import {
  Spacing,
  BorderRadius,
  Shadows,
  Colors,
  Typography,
  ComponentTokens,
} from '../../assets/styles/Styles'

export const KYCPhotoPicker = ({
  photoUri,
  onPhotoChange,
  onPhotoRemove,
  disabled = false,
  label = "Photo KYC de l'agriculteur",
  placeholder = "Appuyez pour ajouter une photo",
  maxWidth = 150,
  maxHeight = 150,
  allowCamera = true,
  allowGallery = true,
  aspectRatio = [1, 1],
  quality = 0.8,
}) => {
  const [isLoading, setIsLoading] = React.useState(false)
  const [showPicker, setShowPicker] = React.useState(false)
  const [permissionStatus, setPermissionStatus] = React.useState(null)

  // Demander les permissions au montage
  React.useEffect(() => {
    const requestPermissions = async () => {
      if (allowCamera) {
        const { status } = await ImagePicker.requestCameraPermissionsAsync()
        setPermissionStatus(status)
      }
      if (allowGallery) {
        await ImagePicker.requestMediaLibraryPermissionsAsync()
      }
    }
    requestPermissions()
  }, [allowCamera, allowGallery])

  const handlePickFromCamera = async () => {
    if (disabled) return

    setIsLoading(true)
    setShowPicker(false)

    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync()
      if (status !== 'granted') {
        Alert.alert(
          'Permission requise',
          'L\'accès à la caméra est nécessaire pour prendre une photo.',
          [{ text: 'OK' }]
        )
        setIsLoading(false)
        return
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: aspectRatio,
        quality,
        base64: false,
      })

      if (!result.canceled && result.assets && result.assets[0]) {
        onPhotoChange(result.assets[0].uri)
      }
    } catch (error) {
      console.error('Erreur caméra:', error)
      Alert.alert('Erreur', 'Impossible de prendre la photo. Veuillez réessayer.')
    } finally {
      setIsLoading(false)
    }
  }

  const handlePickFromGallery = async () => {
    if (disabled) return

    setIsLoading(true)
    setShowPicker(false)

    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (status !== 'granted') {
        Alert.alert(
          'Permission requise',
          'L\'accès à la galerie est nécessaire pour sélectionner une photo.',
          [{ text: 'OK' }]
        )
        setIsLoading(false)
        return
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: aspectRatio,
        quality,
        base64: false,
      })

      if (!result.canceled && result.assets && result.assets[0]) {
        onPhotoChange(result.assets[0].uri)
      }
    } catch (error) {
      console.error('Erreur galerie:', error)
      Alert.alert('Erreur', 'Impossible de sélectionner la photo. Veuillez réessayer.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleRemovePhoto = () => {
    Alert.alert(
      'Supprimer la photo',
      'Voulez-vous vraiment supprimer cette photo ?',
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Supprimer', style: 'destructive', onPress: onPhotoRemove },
      ]
    )
  }

  const showActionSheet = () => {
    if (disabled) return
    setShowPicker(true)
  }

  // Rendu de l'action sheet pour choisir caméra ou galerie
  if (showPicker && (allowCamera || allowGallery)) {
    return (
      <View style={styles.actionSheetOverlay}>
        <View style={styles.actionSheet}>
          <View style={styles.actionSheetHeader}>
            <Text style={styles.actionSheetTitle}>Ajouter une photo</Text>
            <TouchableOpacity onPress={() => setShowPicker(false)}>
              <Ionicons name="close" size={24} color={Colors.text.tertiary} />
            </TouchableOpacity>
          </View>

          {allowCamera && (
            <TouchableOpacity
              onPress={handlePickFromCamera}
              style={styles.actionSheetItem}
              disabled={isLoading}
              activeOpacity={0.8}
            >
              <View style={styles.actionSheetItemIcon}>
                <Ionicons name="camera-outline" size={24} color={Colors.primary[500]} />
              </View>
              <Text style={styles.actionSheetItemText}>Prendre une photo</Text>
              {isLoading && <ActivityIndicator size="small" color={Colors.primary[500]} />}
            </TouchableOpacity>
          )}

          {allowGallery && (
            <TouchableOpacity
              onPress={handlePickFromGallery}
              style={styles.actionSheetItem}
              disabled={isLoading}
              activeOpacity={0.8}
            >
              <View style={styles.actionSheetItemIcon}>
                <Ionicons name="image-outline" size={24} color={Colors.primary[500]} />
              </View>
              <Text style={styles.actionSheetItemText}>Choisir depuis la galerie</Text>
              {isLoading && <ActivityIndicator size="small" color={Colors.primary[500]} />}
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={() => setShowPicker(false)}
            style={[styles.actionSheetItem, styles.actionSheetCancel]}
            activeOpacity={0.8}
          >
            <Text style={[styles.actionSheetItemText, styles.actionSheetCancelText]}>Annuler</Text>
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  return (
    <View style={[styles.container, { width: maxWidth, height: maxHeight }]}>
      <Text style={styles.label}>{label}</Text>

      {photoUri ? (
        <View style={styles.photoWrapper}>
          <Image
            source={{ uri: photoUri }}
            style={styles.photo}
            resizeMode="cover"
          />
          <View style={styles.photoActions}>
            <TouchableOpacity
              onPress={showActionSheet}
              style={styles.photoActionButton}
              activeOpacity={0.8}
              disabled={disabled}
            >
              <Ionicons name="camera-outline" size={18} color={Colors.whiteColor} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleRemovePhoto}
              style={[styles.photoActionButton, styles.photoActionButtonDanger]}
              activeOpacity={0.8}
              disabled={disabled}
            >
              <Ionicons name="trash-outline" size={18} color={Colors.whiteColor} />
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <TouchableOpacity
          onPress={showActionSheet}
          style={styles.placeholder}
          activeOpacity={0.8}
          disabled={disabled}
        >
          <View style={styles.placeholderIcon}>
            <Ionicons name="add-circle-outline" size={48} color={Colors.primary[500]} />
          </View>
          <Text style={styles.placeholderText}>{placeholder}</Text>
          <Text style={styles.placeholderHint}>
            {allowCamera && allowGallery ? 'Caméra ou Galerie' : allowCamera ? 'Caméra' : 'Galerie'}
          </Text>
        </TouchableOpacity>
      )}

      {isLoading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={Colors.primary[500]} />
          <Text style={styles.loadingText}>Traitement de l'image...</Text>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.sm,
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
    textAlign: 'center',
  },
  photoWrapper: {
    position: 'relative',
    width: '100%',
    height: '100%',
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    backgroundColor: Colors.surface.primary,
    ...Shadows.shadow.md,
  },
  photo: {
    width: '100%',
    height: '100%',
    borderRadius: BorderRadius.lg,
  },
  photoActions: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: Spacing.sm,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  photoActionButton: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.whiteColor,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.shadow.sm,
  },
  photoActionButtonDanger: {
    backgroundColor: Colors.danger.main,
  },
  placeholder: {
    width: '100%',
    height: '100%',
    borderRadius: BorderRadius.lg,
    borderWidth: 2,
    borderColor: Colors.primary[500],
    borderStyle: 'dashed',
    backgroundColor: Colors.primary[50],
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.md,
  },
  placeholderIcon: {
    marginBottom: Spacing.sm,
  },
  placeholderText: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.md,
    color: Colors.primary[500],
    textAlign: 'center',
  },
  placeholderHint: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.tertiary,
    textAlign: 'center',
    marginTop: Spacing.xs,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  loadingText: {
    marginTop: Spacing.sm,
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.sm,
    color: Colors.text.primary,
  },
  actionSheetOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
    zIndex: 100,
  },
  actionSheet: {
    backgroundColor: Colors.background.primary,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    paddingBottom: Spacing.lg,
    paddingHorizontal: Spacing.md,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.1, shadowRadius: 10 },
      android: { elevation: 10 },
      web: { boxShadow: '0 -2px 10px rgba(0,0,0,0.1)' },
    }),
  },
  actionSheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border.light,
  },
  actionSheetTitle: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.lg,
    color: Colors.text.primary,
  },
  actionSheetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    gap: Spacing.md,
  },
  actionSheetItemIcon: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionSheetItemText: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
    flex: 1,
  },
  actionSheetCancel: {
    marginTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border.light,
  },
  actionSheetCancelText: {
    color: Colors.primary[500],
    textAlign: 'center',
  },
})

export default KYCPhotoPicker