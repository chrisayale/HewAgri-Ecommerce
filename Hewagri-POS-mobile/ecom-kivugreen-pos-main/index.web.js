// MUST be first: silence known third-party warnings before any module loads
if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  const _origWarn = console.warn;
  const _IGNORED = [
    'textAlignVertical',
    'shadowColor', 'shadowOffset', 'shadowOpacity', 'shadowRadius', 'elevation',
    'pointerEvents is deprecated',
    'TouchableOpacity is deprecated',
    'TouchableHighlight is deprecated',
    'focusable is deprecated',
    'accessibilityDisabled is deprecated',
    'accessibilityRole is deprecated',
    'selectable prop is deprecated',
    'keyboardType is deprecated',
    'useNativeDriver is not supported',
    'Unexpected text node',
  ];
  console.warn = (...args) => {
    const msg = typeof args[0] === 'string' ? args[0] : String(args[0]);
    if (_IGNORED.some(p => msg.includes(p))) return;
    _origWarn.apply(console, args);
  };
}

// POS intégré dans un cadre (page « Espace coopérative » de l'e-commerce) :
// react-native-web ne recalcule Dimensions que sur l'événement « resize » de
// visualViewport, que Chrome ne déclenche pas dans un iframe redimensionné
// (ouverture/fermeture de la console, rotation, cadre agrandi après coup).
// L'application restait alors figée à sa taille de départ, tronquée.
// On observe la taille réelle du document et on relaie l'événement.
if (typeof window !== 'undefined' && typeof ResizeObserver !== 'undefined') {
  let derniere = '';
  let attente;
  const relayer = () => {
    const taille = `${document.documentElement.clientWidth}x${document.documentElement.clientHeight}`;
    if (taille === derniere) return;
    derniere = taille;
    clearTimeout(attente);
    attente = setTimeout(() => {
      const cible = window.visualViewport || window;
      cible.dispatchEvent(new Event('resize'));
      if (cible !== window) window.dispatchEvent(new Event('resize'));
    }, 50);
  };
  new ResizeObserver(relayer).observe(document.documentElement);
  window.addEventListener('load', relayer);
}

import { registerRootComponent } from 'expo';

import App from './App.web';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
