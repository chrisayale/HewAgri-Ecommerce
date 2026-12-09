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

import { registerRootComponent } from 'expo';

import App from './App.web';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
