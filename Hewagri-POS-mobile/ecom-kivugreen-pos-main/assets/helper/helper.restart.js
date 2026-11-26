import { Platform } from 'react-native';
import * as Updates from 'expo-updates';

/**
 * Cross-platform app restart / reload helper
 * - Native (iOS/Android): uses react-native-restart
 * - Web: uses expo-updates reloadAsync or window.location.reload()
 */
export const restartApp = async () => {
  if (Platform.OS === 'web') {
    try {
      // Try expo-updates first (works in Expo web)
      await Updates.reloadAsync();
    } catch (e) {
      // Fallback: hard reload
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    }
  } else {
    // Native: use react-native-restart
    const RNRestart = require('react-native-restart').default || require('react-native-restart');
    if (RNRestart && typeof RNRestart.Restart === 'function') {
      RNRestart.Restart();
    } else if (RNRestart && typeof RNRestart.restart === 'function') {
      RNRestart.restart();
    } else {
      console.warn('[restartApp] react-native-restart not available, cannot restart native app');
    }
  }
};

/**
 * Cross-platform logout handler
 * Clears local storage and restarts/reloads the app
 */
export const handleLogout = async (navigation, onDeconnexionFn) => {
  return new Promise((resolve) => {
    try {
      onDeconnexionFn(async (err, done) => {
        if (done) {
          // Clear global state
          if (typeof global !== 'undefined') {
            global.token = null;
            global.user = null;
            global.coopec = null;
            global.idcooperative = null;
          }

          // Clear AsyncStorage / localforage on web
          if (Platform.OS === 'web') {
            try {
              const localforage = require('localforage').default || require('localforage');
              await localforage.clear();
            } catch (e) {
              console.warn('[handleLogout] Failed to clear localforage:', e);
            }
          }

          // Navigate to login or restart app
          if (navigation && typeof navigation.reset === 'function') {
            // Reset navigation stack to login screen
            navigation.reset({
              index: 0,
              routes: [{ name: 'Signin' }],
            });
          }

          // Restart/reload app
          await restartApp();
          resolve(true);
        } else {
          console.error('[handleLogout] Deconnexion failed:', err);
          resolve(false);
        }
      });
    } catch (error) {
      console.error('[handleLogout] Error:', error);
      resolve(false);
    }
  });
};