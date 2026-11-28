// API Configuration
// Priority: ENV variable > window.__ENV__ > meta tag > auto-detect > default
const getApiEndpoint = () => {
  // 1. Build-time environment variable (Expo/React Native)
  if (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_ENDPOINT) {
    console.log('[Config] Using EXPO_PUBLIC_API_ENDPOINT:', process.env.EXPO_PUBLIC_API_ENDPOINT);
    return process.env.EXPO_PUBLIC_API_ENDPOINT;
  }
  // 2. Runtime injected variable (web, via HTML template or DefinePlugin)
  if (typeof window !== 'undefined' && window.__ENV__?.API_ENDPOINT) {
    console.log('[Config] Using window.__ENV__.API_ENDPOINT:', window.__ENV__.API_ENDPOINT);
    return window.__ENV__.API_ENDPOINT;
  }
  // 3. Check meta tag for explicit API endpoint (works for ngrok/production)
  if (typeof window !== 'undefined') {
    const metaApiEndpoint = document.querySelector('meta[name="api-endpoint"]')?.content;
    if (metaApiEndpoint) {
      console.log('[Config] Using meta[name=api-endpoint]:', metaApiEndpoint);
      return metaApiEndpoint;
    }
  }
  // 4. Auto-detect when running via ngrok (same tunnel for frontend + backend)
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    const isNgrok = hostname.endsWith('.ngrok.io') || hostname.endsWith('.ngrok-free.app') || hostname.endsWith('.ngrok.app');

    if (isNgrok) {
      // Default: assume backend is on same ngrok domain (shared tunnel with path routing)
      console.log('[Config] Running on ngrok, using same origin for API:', window.location.origin);
      return window.location.origin;
    }
  }
  // 5. Default for local development
  console.log('[Config] Using default localhost:3002');
  return "http://localhost:3002";
};

export const endpoint = getApiEndpoint();

export const appname = "HewAgri POS";
export const appnamecompangyname = "KivuGreen";
export const umergencyphonenumber = "0970284772"
