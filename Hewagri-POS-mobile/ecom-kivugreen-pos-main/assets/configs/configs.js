// API Configuration
// Priority: localStorage > URL param > window.__ENV__ > meta tag > auto-detect ngrok > default localhost > EXPO_PUBLIC_API_ENDPOINT (build-time fallback)
const getApiEndpoint = () => {
  // 0. User-configured override (localStorage - survives reloads, per device)
  if (typeof window !== 'undefined') {
    const storedEndpoint = localStorage.getItem('apiEndpoint');
    if (storedEndpoint) {
      console.log('[Config] Using localStorage apiEndpoint:', storedEndpoint);
      return storedEndpoint;
    }
  }

  // 1. URL parameter override (?api=https://backend.ngrok.io)
  if (typeof window !== 'undefined') {
    const urlParams = new URLSearchParams(window.location.search);
    const urlApiEndpoint = urlParams.get('api');
    if (urlApiEndpoint) {
      console.log('[Config] Using URL param api:', urlApiEndpoint);
      return urlApiEndpoint;
    }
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
  const defaultEndpoint = "http://localhost:3002";

  // 6. Build-time environment variable (Expo/React Native) - only as fallback
  // This allows production builds to set a default, but runtime config takes precedence
  if (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_ENDPOINT) {
    const buildTimeEndpoint = process.env.EXPO_PUBLIC_API_ENDPOINT;
    // Only use build-time value if it's not the local dev default
    // (avoids baking localhost into production bundles)
    if (buildTimeEndpoint !== "http://localhost:3002" && buildTimeEndpoint !== "http://127.0.0.1:3002") {
      console.log('[Config] Using EXPO_PUBLIC_API_ENDPOINT (build-time):', buildTimeEndpoint);
      return buildTimeEndpoint;
    }
    console.log('[Config] Ignoring EXPO_PUBLIC_API_ENDPOINT (local dev default), using:', defaultEndpoint);
  }

  return defaultEndpoint;
};

export const endpoint = getApiEndpoint();

// Detect if endpoint is ngrok for conditional headers
export const isNgrokEndpoint = () => {
  if (typeof window === 'undefined') return false;
  const ep = endpoint;
  return ep.includes('.ngrok.io') || ep.includes('.ngrok-free.app') || ep.includes('.ngrok.app');
};

// Helper to set API endpoint at runtime (for POS mobile configuration)
export const setApiEndpoint = (url) => {
  if (typeof window !== 'undefined') {
    localStorage.setItem('apiEndpoint', url);
    console.log('[Config] API endpoint saved to localStorage:', url);
    // Reload to apply new endpoint
    window.location.reload();
  }
};

// Helper to clear custom API endpoint
export const clearApiEndpoint = () => {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('apiEndpoint');
    console.log('[Config] API endpoint cleared from localStorage');
    window.location.reload();
  }
};

export const appname = "HewAgri POS";
export const appnamecompangyname = "KivuGreen";
export const umergencyphonenumber = "0970284772"
