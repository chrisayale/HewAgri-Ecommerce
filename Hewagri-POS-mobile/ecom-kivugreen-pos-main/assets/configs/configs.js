// API Configuration
// Priority: localStorage > URL param > window.__ENV__ > meta tag > EXPO_PUBLIC_BACKEND_URL/EXPO_PUBLIC_API_ENDPOINT (build-time) > auto-detect ngrok > default localhost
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

  // 4. Build-time environment variable for BACKEND URL (EXPO_PUBLIC_BACKEND_URL takes precedence)
  // This allows setting a dedicated backend ngrok URL different from frontend ngrok
  // Expo n'inscrit la valeur à la compilation que sous la forme exacte
  // process.env.EXPO_PUBLIC_… : un test « process.env?.… » reste vide dans le
  // navigateur et faisait retomber le POS web sur localhost:8082.
  const backendUrl = process.env.EXPO_PUBLIC_BACKEND_URL;
  if (backendUrl) {
    // Only use if it's not the local dev default (avoids baking localhost into production)
    if (backendUrl !== "http://localhost:8082" && backendUrl !== "http://127.0.0.1:8082") {
      console.log('[Config] Using EXPO_PUBLIC_BACKEND_URL (build-time):', backendUrl);
      return backendUrl;
    }
  }

  // 5. Build-time environment variable (Expo/React Native) - EXPO_PUBLIC_API_ENDPOINT as fallback
  const buildTimeEndpoint = process.env.EXPO_PUBLIC_API_ENDPOINT;
  if (buildTimeEndpoint) {
    // Use if it's a public URL (ngrok, production domain) or explicitly not localhost
    // Check for ngrok domains, or any non-localhost/non-private-IP URL
    const isLocalDev = buildTimeEndpoint === "http://localhost:8082"
      || buildTimeEndpoint === "http://127.0.0.1:8082"
      || buildTimeEndpoint.startsWith("http://localhost:")
      || buildTimeEndpoint.startsWith("http://127.0.0.1:")
      || buildTimeEndpoint.startsWith("http://0.0.0.0:")
      || buildTimeEndpoint.startsWith("http://[::1]:");
    const isPublicNgrok = buildTimeEndpoint.includes('.ngrok.io')
      || buildTimeEndpoint.includes('.ngrok-free.app')
      || buildTimeEndpoint.includes('.ngrok.app');

    if (!isLocalDev || isPublicNgrok) {
      console.log('[Config] Using EXPO_PUBLIC_API_ENDPOINT (build-time):', buildTimeEndpoint);
      return buildTimeEndpoint;
    }
    console.log('[Config] Ignoring EXPO_PUBLIC_API_ENDPOINT (local dev default):', buildTimeEndpoint);
  }

  // 6. Auto-detect when running via ngrok (same tunnel for frontend + backend) - LAST RESORT
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    const isNgrok = hostname.endsWith('.ngrok.io') || hostname.endsWith('.ngrok-free.app') || hostname.endsWith('.ngrok.app');

    if (isNgrok) {
      // Default: assume backend is on same ngrok domain (shared tunnel with path routing)
      console.log('[Config] Running on ngrok, using same origin for API (fallback):', window.location.origin);
      return window.location.origin;
    }
  }

  // 7. Default for local development
  // Allow overriding via window.__DEFAULT_API_ENDPOINT__ for testing
  if (typeof window !== 'undefined' && window.__DEFAULT_API_ENDPOINT__) {
    console.log('[Config] Using window.__DEFAULT_API_ENDPOINT__:', window.__DEFAULT_API_ENDPOINT__);
    return window.__DEFAULT_API_ENDPOINT__;
  }

  console.log('[Config] Using default localhost:8082');
  return "http://localhost:8082";
};

// Helper to check if we're in a mode where backend might not be available
// This is useful for allowing offline/local-only mode
export const isLocalDevMode = () => {
  const ep = endpoint;
  return ep === "http://localhost:8082" || ep === "http://127.0.0.1:8082" || ep.startsWith("http://localhost:");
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
