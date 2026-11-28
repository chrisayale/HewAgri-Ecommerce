// API Configuration
// Priority: ENV variable > local config > auto-detect > default
const getApiEndpoint = () => {
  // 1. Build-time environment variable (Expo/React Native)
  if (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_ENDPOINT) {
    return process.env.EXPO_PUBLIC_API_ENDPOINT;
  }
  // 2. Runtime injected variable (web, via HTML template or DefinePlugin)
  if (typeof window !== 'undefined' && window.__ENV__?.API_ENDPOINT) {
    return window.__ENV__.API_ENDPOINT;
  }
  // 3. Auto-detect when running via ngrok
  // If the app is loaded from an ngrok URL, assume backend is also on ngrok or configurable
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    const isNgrok = hostname.endsWith('.ngrok.io') || hostname.endsWith('.ngrok-free.app') || hostname.endsWith('.ngrok.app');

    if (isNgrok) {
      // When on ngrok, try to use same domain for API (if backend shares ngrok)
      // Or fallback to a configurable value. For now, use relative API path which will
      // go through the same ngrok tunnel if backend is on same domain.
      // Alternatively, you can set window.__ENV__.API_ENDPOINT in your HTML template.
      console.log('[Config] Running on ngrok, API endpoint detection...');
      // Check if there's a meta tag or config for API endpoint
      const metaApiEndpoint = document.querySelector('meta[name="api-endpoint"]')?.content;
      if (metaApiEndpoint) return metaApiEndpoint;

      // Default: assume backend is on same ngrok domain but different path/port
      // This works if both frontend and backend share the same ngrok tunnel
      return window.location.origin;
    }
  }
  // 4. Default for local development
  return "http://localhost:3002";
};

export const endpoint = getApiEndpoint();

export const appname = "HewAgri POS";
export const appnamecompangyname = "KivuGreen";
export const umergencyphonenumber = "0970284772"
