import * as React from 'react'
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native'
import { SafeIcon, Ionicons } from '../../components/Icon/Icon'
import {
  Colors,
  Typography,
  Spacing,
  BorderRadius,
  Shadows,
} from '../../assets/styles/Styles'

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null, errorInfo: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo)
    this.setState({
      error,
      errorInfo: errorInfo.componentStack,
    })
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null, errorInfo: null })
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback({ error: this.state.error, resetError: this.handleRetry })
      }

      return (
        <View style={styles.container}>
          <View style={styles.errorCard}>
            <SafeIcon IconComponent={Ionicons} name="alert-circle-outline" size={48} color={Colors.danger.main} style={styles.errorIcon} />
            <Text style={styles.errorTitle}>Une erreur s'est produite</Text>
            <Text style={styles.errorMessage}>
              L'application a rencontré un problème inattendu.
            </Text>
            {this.state.error && (
              <View style={styles.errorDetails}>
                <Text style={styles.errorCode}>{this.state.error.message || this.state.error.toString()}</Text>
                {this.state.errorInfo && (
                  <Text style={styles.errorStack}>{this.state.errorInfo}</Text>
                )}
              </View>
            )}
            <TouchableOpacity
              onPress={this.handleRetry}
              style={[styles.retryButton, { ...Shadows.shadow.md }]}
              activeOpacity={0.8}
            >
              <SafeIcon IconComponent={Ionicons} name="refresh" size={20} color={Colors.whiteColor} style={{ marginRight: Spacing.sm }} />
              <Text style={styles.retryButtonText}>Réessayer</Text>
            </TouchableOpacity>
          </View>
        </View>
      )
    }

    return this.props.children
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background.primary,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  errorCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: Colors.surface.primary,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    alignItems: 'center',
    ...Shadows.shadow.lg,
    borderWidth: 1,
    borderColor: Colors.danger[200],
  },
  errorIcon: {
    marginBottom: Spacing.md,
  },
  errorTitle: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: Typography.fontSize.xl,
    color: Colors.text.primary,
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  errorMessage: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  errorDetails: {
    width: '100%',
    backgroundColor: Colors.danger[50],
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.danger[200],
  },
  errorCode: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.sm,
    color: Colors.danger.main,
    marginBottom: Spacing.xs,
  },
  errorStack: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.tertiary,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary[500],
    borderRadius: BorderRadius.button,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    minWidth: 160,
  },
  retryButtonText: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.md,
    color: Colors.whiteColor,
    fontWeight: '600',
  },
})

export default ErrorBoundary