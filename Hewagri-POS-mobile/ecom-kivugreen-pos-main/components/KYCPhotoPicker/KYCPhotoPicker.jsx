import * as React from 'react'
import { View, Text, TouchableOpacity, StyleSheet, Platform, Alert, Image, ActivityIndicator, Modal } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { SafeIcon, Ionicons } from '../../components/Icon/Icon'
import {
  Spacing,
  BorderRadius,
  Shadows,
  Colors,
  Typography,
  ComponentTokens,
} from '../../assets/styles/Styles'
import { Shadows as DesignTokenShadows } from '../../assets/tokens/DesignTokens'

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
  const [showWebCamera, setShowWebCamera] = React.useState(false)
  const [webCameraStream, setWebCameraStream] = React.useState(null)
  const [webCameraError, setWebCameraError] = React.useState(null)
  const [webCameraInfo, setWebCameraInfo] = React.useState(null)
  const [facingMode, setFacingMode] = React.useState('environment')
  const [availableVideoInputs, setAvailableVideoInputs] = React.useState([])
  const videoRef = React.useRef(null)
  const canvasRef = React.useRef(null)
  const isWeb = Platform.OS === 'web'

  // Split label into text and asterisk for red coloring - MUST be before any early return
  const labelParts = React.useMemo(() => {
    const asteriskIndex = label.indexOf('*')
    if (asteriskIndex === -1) return [{ text: label, color: Colors.text.primary }]
    return [
      { text: label.substring(0, asteriskIndex).trim(), color: Colors.text.primary },
      { text: '*', color: Colors.danger.main }
    ]
  }, [label])

  // Demander les permissions au montage (mobile only)
  React.useEffect(() => {
    if (!isWeb) {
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
    }
  }, [allowCamera, allowGallery, isWeb])

  // Cleanup web camera stream on unmount
  React.useEffect(() => {
    return () => {
      if (webCameraStream) {
        webCameraStream.getTracks().forEach(track => track.stop())
      }
    }
  }, [webCameraStream])

  // Enumerate video input devices on mount (web only)
  React.useEffect(() => {
    if (!isWeb) return
    const enumerate = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices()
        const videoInputs = devices.filter(d => d.kind === 'videoinput')
        setAvailableVideoInputs(videoInputs)
        if (videoInputs.length <= 1) {
          setWebCameraInfo(videoInputs.length === 1
            ? 'Une seule caméra détectée'
            : 'Aucune caméra détectée')
        }
      } catch (error) {
        console.warn('enumerateDevices failed:', error)
      }
    }
    enumerate()
  }, [isWeb])

  // Web: Start camera stream
  const startWebCamera = async () => {
    if (disabled) return
    setShowPicker(false)
    setWebCameraError(null)
    setIsLoading(true)

    try {
      const stream = await getUserMediaWithFacingMode(facingMode)
      setWebCameraStream(stream)
      setShowWebCamera(true)
      setIsLoading(false)
    } catch (error) {
      console.error('Erreur accès caméra web:', error)
      setIsLoading(false)
      let errorMessage = 'Impossible d\'accéder à la caméra.'
      if (error.name === 'NotAllowedError') {
        errorMessage = 'Permission caméra refusée. Veuillez autoriser l\'accès dans les paramètres du navigateur.'
      } else if (error.name === 'NotFoundError') {
        errorMessage = 'Aucune caméra trouvée. Utilisez la galerie à la place.'
      } else if (error.name === 'NotReadableError') {
        errorMessage = 'La caméra est déjà utilisée par une autre application.'
      }
      setWebCameraError(errorMessage)
      // Fallback to gallery picker
      setTimeout(() => {
        handlePickFromGallery()
      }, 2000)
    }
  }

  // Helper: getUserMedia with facingMode, fallback to deviceId
  const getUserMediaWithFacingMode = async (targetFacingMode) => {
    // First try with facingMode
    try {
      return await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: targetFacingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      })
    } catch (facingModeError) {
      console.warn(`facingMode ${targetFacingMode} failed, trying deviceId fallback:`, facingModeError)

      // Fallback: enumerate devices and pick by deviceId
      const devices = await navigator.mediaDevices.enumerateDevices()
      const videoInputs = devices.filter(d => d.kind === 'videoinput')

      if (videoInputs.length === 0) {
        throw new Error('No video input devices found')
      }

      // Pick the appropriate device: first for environment, last for user (common convention)
      // Or try to infer from label
      let targetDevice
      if (targetFacingMode === 'environment') {
        targetDevice = videoInputs.find(d => /back|rear|environment/i.test(d.label)) || videoInputs[0]
      } else {
        targetDevice = videoInputs.find(d => /front|user|selfie/i.test(d.label)) || videoInputs[videoInputs.length - 1]
      }

      if (!targetDevice) {
        targetDevice = videoInputs[0]
      }

      return navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: { exact: targetDevice.deviceId },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      })
    }
  }

  // Web: Stop camera stream
  const stopWebCamera = () => {
    if (webCameraStream) {
      webCameraStream.getTracks().forEach(track => track.stop())
      setWebCameraStream(null)
    }
    setShowWebCamera(false)
    setWebCameraError(null)
  }

  // Web: Capture photo from video stream
  const captureWebPhoto = () => {
    if (!videoRef.current || !canvasRef.current) return

    const video = videoRef.current
    const canvas = canvasRef.current
    const context = canvas.getContext('2d')

    // Set canvas dimensions to match video
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight

    // Draw current video frame to canvas
    // In selfie mode, we need to mirror horizontally to cancel the preview mirror
    if (facingMode === 'user') {
      context.save()
      context.translate(canvas.width, 0)
      context.scale(-1, 1)
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      context.restore()
    } else {
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
    }

    // Convert to blob/dataURL
    canvas.toBlob((blob) => {
      if (blob) {
        const fileUrl = URL.createObjectURL(blob)
        onPhotoChange(fileUrl)
        stopWebCamera()
      }
    }, 'image/jpeg', quality)
  }

  // Web: Switch camera (front/back) with robust fallback
  const switchWebCamera = async () => {
    const newFacingMode = facingMode === 'environment' ? 'user' : 'environment'
    setFacingMode(newFacingMode)
    setWebCameraError(null)
    setIsLoading(true)

    try {
      // Stop current stream
      if (webCameraStream) {
        webCameraStream.getTracks().forEach(track => track.stop())
      }

      // Get new stream with new facingMode
      const stream = await getUserMediaWithFacingMode(newFacingMode)
      setWebCameraStream(stream)
      setIsLoading(false)
    } catch (error) {
      console.error('Erreur changement caméra:', error)
      setIsLoading(false)

      // Revert to previous
      setFacingMode(facingMode)
      try {
        const stream = await getUserMediaWithFacingMode(facingMode)
        setWebCameraStream(stream)
      } catch (revertError) {
        console.error('Erreur restauration caméra:', revertError)
        setWebCameraError('Impossible de basculer la caméra')
        setTimeout(() => {
          handlePickFromGallery()
        }, 2000)
      }
    }
  }

  const handlePickFromCamera = async () => {
    if (disabled) return

    if (isWeb) {
      await startWebCamera()
      return
    }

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
      if (isWeb) {
        // On web, use native file input
        const input = document.createElement('input')
        input.type = 'file'
        input.accept = 'image/*'
        input.capture = 'environment'
        input.onchange = (e) => {
          const file = e.target.files[0]
          if (file) {
            const fileUrl = URL.createObjectURL(file)
            onPhotoChange(fileUrl)
          }
          setIsLoading(false)
        }
        input.oncancel = () => setIsLoading(false)
        input.click()
        return
      }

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
  // Sur web, utilise un Modal pour éviter les problèmes de z-index/overflow
  const ActionSheetContent = () => (
    <View style={styles.actionSheet}>
      <View style={styles.actionSheetHeader}>
        <Text style={styles.actionSheetTitle}>Ajouter une photo</Text>
        <TouchableOpacity onPress={() => setShowPicker(false)}>
          <SafeIcon IconComponent={Ionicons} name="close" size={24} color={Colors.text.tertiary} />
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
            <SafeIcon IconComponent={Ionicons} name="camera-outline" size={24} color={Colors.primary[500]} />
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
            <SafeIcon IconComponent={Ionicons} name="image-outline" size={24} color={Colors.primary[500]} />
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
  )

  // Web Camera Capture View
  const WebCameraView = () => {
    // Assign srcObject to video element via useEffect (required for raw DOM video element)
    React.useEffect(() => {
      const video = videoRef.current
      if (video && webCameraStream) {
        video.srcObject = webCameraStream
        video.play().catch(err => {
          // Ignore AbortError (happens when play() interrupted by new srcObject or pause)
          if (err.name !== 'AbortError') {
            console.error('Video play error:', err)
          }
        })
      }
      return () => {
        if (video) {
          video.srcObject = null
        }
      }
    }, [webCameraStream])

    // Build video style as plain object (not array) for raw DOM <video> element
    const videoStyle = {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      ...(facingMode === 'user' && { transform: 'scaleX(-1)' }),
    }

    return (
      <View style={styles.webCameraContainer}>
        <View style={styles.webCameraHeader}>
          <Text style={styles.webCameraTitle}>Prendre une photo</Text>
          <TouchableOpacity onPress={stopWebCamera}>
            <SafeIcon IconComponent={Ionicons} name="close" size={24} color={Colors.text.tertiary} />
          </TouchableOpacity>
        </View>

        {webCameraError && (
          <View style={styles.webCameraError}>
            <Text style={styles.webCameraErrorText}>{webCameraError}</Text>
          </View>
        )}

        {webCameraInfo && (
          <View style={styles.webCameraInfo}>
            <Text style={styles.webCameraInfoText}>{webCameraInfo}</Text>
          </View>
        )}

        <View style={styles.webCameraPreview}>
          {webCameraStream && (
            <video
              ref={videoRef}
              style={videoStyle}
              autoPlay
              playsInline
              muted
            />
          )}
          <canvas ref={canvasRef} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} />
        </View>

        <View style={styles.webCameraControls}>
        <TouchableOpacity
          onPress={switchWebCamera}
          style={styles.webCameraControlButton}
          disabled={isLoading || availableVideoInputs.length <= 1}
          activeOpacity={availableVideoInputs.length > 1 ? 0.8 : 0.5}
        >
          <SafeIcon IconComponent={Ionicons} name="sync-outline" size={24} color={Colors.whiteColor} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={captureWebPhoto}
          style={{
            ...styles.webCameraCaptureButton,
            ...(isLoading ? styles.webCameraCaptureButtonDisabled : {}),
          }}
          disabled={isLoading || !webCameraStream}
          activeOpacity={0.8}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color={Colors.whiteColor} />
          ) : (
            <SafeIcon IconComponent={Ionicons} name="camera-outline" size={28} color={Colors.whiteColor} />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={stopWebCamera}
          style={styles.webCameraControlButton}
        >
          <SafeIcon IconComponent={Ionicons} name="close-outline" size={24} color={Colors.whiteColor} />
        </TouchableOpacity>
      </View>

      <Text style={styles.webCameraHint}>
        Appuyez sur le bouton central pour capturer
      </Text>
      {availableVideoInputs.length <= 1 && (
        <Text style={styles.webCameraSingleCameraHint}>
          Une seule caméra détectée — bascule indisponible
        </Text>
      )}
    </View>
  )
}

  // Render the action sheet/modal if showPicker is true
  if (showPicker && (allowCamera || allowGallery)) {
    if (isWeb) {
      return (
        <Modal
          visible={true}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setShowPicker(false)}
        >
          <View style={styles.modalOverlay}>
            <ActionSheetContent />
          </View>
        </Modal>
      )
    }

    return (
      <View style={styles.actionSheetOverlay}>
        <ActionSheetContent />
      </View>
    )
  }

  // Render web camera view if active
  if (isWeb && showWebCamera) {
    return (
      <Modal
        visible={true}
        animationType="fade"
        transparent={true}
        onRequestClose={stopWebCamera}
      >
        <View style={styles.webCameraModalOverlay}>
          <WebCameraView />
        </View>
      </Modal>
    )
  }

  return (
    <View style={[styles.container, { width: maxWidth, height: maxHeight }]}>
      <Text style={styles.label}>
        {labelParts.map((part, index) => (
          <Text key={index} style={{ color: part.color }}>{part.text}</Text>
        ))}
      </Text>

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
              <SafeIcon IconComponent={Ionicons} name="camera-outline" size={18} color={Colors.whiteColor} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleRemovePhoto}
              style={[styles.photoActionButton, styles.photoActionButtonDanger]}
              activeOpacity={0.8}
              disabled={disabled}
            >
              <SafeIcon IconComponent={Ionicons} name="trash-outline" size={18} color={Colors.whiteColor} />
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
            <SafeIcon IconComponent={Ionicons} name="add-circle-outline" size={48} color={Colors.primary[500]} />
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
    ...DesignTokenShadows.shadow.md,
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
    ...DesignTokenShadows.shadow.sm,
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
    ...DesignTokenShadows.shadow.lg,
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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },

  // Web Camera Styles
  webCameraContainer: {
    backgroundColor: Colors.background.primary,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    paddingBottom: Spacing.lg,
    paddingHorizontal: Spacing.md,
    maxHeight: '90%',
    ...DesignTokenShadows.shadow.lg,
  },
  webCameraHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border.light,
  },
  webCameraTitle: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.lg,
    color: Colors.text.primary,
  },
  webCameraError: {
    backgroundColor: Colors.danger[50],
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.danger[200],
  },
  webCameraErrorText: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.sm,
    color: Colors.danger.main,
    textAlign: 'center',
  },
  webCameraInfo: {
    backgroundColor: Colors.primary[50],
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.primary[100],
  },
  webCameraInfoText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.primary[700],
    textAlign: 'center',
  },
  webCameraPreview: {
    position: 'relative',
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#000',
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    marginBottom: Spacing.md,
  },
  webCameraVideo: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
  },
  webCameraVideoMirrored: {
    transform: [{ scaleX: -1 }],
  },
  webCameraCanvas: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  webCameraControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  webCameraControlButton: {
    width: 56,
    height: 56,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary[100],
    alignItems: 'center',
    justifyContent: 'center',
    ...DesignTokenShadows.shadow.md,
  },
  webCameraCaptureButton: {
    width: 72,
    height: 72,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary[500],
    alignItems: 'center',
    justifyContent: 'center',
    ...DesignTokenShadows.shadow.lg,
  },
  webCameraCaptureButtonDisabled: {
    opacity: 0.6,
    backgroundColor: Colors.primary[300],
  },
  webCameraModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'flex-end',
  },
  webCameraHint: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.tertiary,
    textAlign: 'center',
    marginTop: Spacing.sm,
  },
  webCameraSingleCameraHint: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.tertiary,
    textAlign: 'center',
    marginTop: Spacing.xs,
  },
})

export default KYCPhotoPicker