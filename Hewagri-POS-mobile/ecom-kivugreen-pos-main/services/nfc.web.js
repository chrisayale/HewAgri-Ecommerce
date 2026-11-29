import { Platform } from 'react-native';

// Mock pour react-native-nfc-manager sur Web
if (Platform.OS === 'web') {
  console.warn('[NFC] NFC non disponible sur le Web - utilisation du mock');
}

// Technologies NFC
const NfcTech = {
  Ndef: 'Ndef',
  NfcA: 'NfcA',
  NfcB: 'NfcB',
  NfcF: 'NfcF',
  NfcV: 'NfcV',
  IsoDep: 'IsoDep',
  MifareClassic: 'MifareClassic',
  MifareUltralight: 'MifareUltralight',
  NdefFormatable: 'NdefFormatable',
};

// Mock NDEF handler for web testing
const NdefMock = {
  uri: {
    decodePayload: (payload) => {
      // For web testing, simulate a decoded URI
      // In real NFC, this would decode the NDEF URI record
      return new TextDecoder().decode(payload);
    },
    encodePayload: (uri) => {
      return new TextEncoder().encode(uri);
    }
  }
};

const NfcManagerMock = {
  start: () => Promise.resolve(),
  stop: () => Promise.resolve(),
  registerTagEvent: () => Promise.resolve(),
  unregisterTagEvent: () => Promise.resolve(),
  setEventListener: () => {},
  removeEventListener: () => {},
  requestTechnology: (tech) => Promise.resolve(),
  getTag: () => Promise.resolve(null),
  isSupported: () => Promise.resolve(false), // NFC not supported on web
  isEnabled: () => Promise.resolve(false),  // NFC not enabled on web

  // NDEF handler mock - allows testing NFC flow on web
  ndefHandler: {
    getNdefMessage: () => {
      // Return a mock promise that simulates NFC tag read
      // In real app, this resolves when a tag is scanned
      // On web, we can't actually scan, so this is a placeholder
      return Promise.reject(new Error('NFC not available on web - use manual input fallback'));
    }
  },

  // Propriétés/constantes attendues
  NfcTech,
  NfcEvents: {
    DiscoverTag: 'DiscoverTag',
    ReadTag: 'ReadTag',
    SessionClosed: 'SessionClosed',
    TagLost: 'TagLost',
  },

  // Méthodes supplémentaires parfois utilisées
  getTagId: () => Promise.resolve(''),
  setAlertMessage: () => Promise.resolve(),
  disableReaderMode: () => Promise.resolve(),
  enableReaderMode: () => Promise.resolve(),
};

export default NfcManagerMock;
export const NfcManager = NfcManagerMock;
export { NfcTech };
export const Ndef = NdefMock;