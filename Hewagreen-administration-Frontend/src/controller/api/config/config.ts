import axios, { AxiosRequestConfig, Method, AxiosError, InternalAxiosRequestConfig } from "axios";
import { formatDistanceStrict } from "date-fns";
import { fr } from 'date-fns/locale';

// Définir un type générique pour la réponse attendue
interface ApiResponse<T> {
  data: T;
  status: number;
  statusText: string;
  headers: any;
  config: AxiosRequestConfig;
  request?: any;
}

const apiUrlProd = process.env.NEXT_PUBLIC_BASE_URL;
// const urlTest = process.env.NEXT_PUBLIC_BASE_URL_TEST;

// Configuration initiale d'Axios avec withCredentials pour les cookies
// Note: Pas de Content-Type par défaut pour laisser axios gérer FormData automatiquement
const api = axios.create({
  baseURL: apiUrlProd,
  withCredentials: true, // Permet l'envoi/réception des cookies cross-origin
  // Default timeout for regular requests (30 seconds)
  timeout: 30000,
});

// Intercepteur pour ajouter le token dynamiquement depuis localStorage
api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('authToken');
    if (token && config.headers) {
      config.headers['x-ecommerce-kgreen-api'] = `Bearer ${token}`;
    }
  }

  // Pour FormData, ne PAS définir de Content-Type (axios/navigateur le fait avec boundary)
  if (config.data instanceof FormData) {
    delete config.headers['Content-Type'];
  }

  // Extended timeout for import operations (10 minutes for 90k+ rows)
  if (config.url?.includes('/localities/import')) {
    config.timeout = 600000; // 10 minutes
  }

  return config;
});

// Interface pour les paramètres de requête
interface ApiRequestParams<T> {
  method: Method;
  endpoint: string;
  data?: any;
  params?: any;
  id?: string | number;
  token?: string; // Optionnel, lu depuis l'intercepteur si absent
  responseType?: 'arraybuffer' | 'blob' | 'json' | 'text' | 'stream';
}

// Fonction générique pour exécuter toutes les requêtes HTTP
const apiRequest = async <T>({
  method,
  endpoint,
  data,
  params,
  id,
  token,
  responseType,
}: ApiRequestParams<T>): Promise<ApiResponse<T>> => {
  const url = id ? `${endpoint}/${id}` : endpoint;
  const headers: any = {};

  // Token optionnel passé explicitement (priorité sur l'intercepteur)
  if (token) {
    headers["x-ecommerce-kgreen-api"] = `Bearer ${token}`;
  }

  // Détecter si c'est une requête d'import (FormData) pour éviter la redirection auto sur 401
  const isImportRequest = endpoint.includes('/localities/import');

  const config: AxiosRequestConfig = {
    method,
    url,
    headers,
    data,
    params,
    responseType,
  };

  try {
    const response = await api(config);
    return response as ApiResponse<T>;
  } catch (error) {
    // Gestion propre des erreurs 401 (Non autorisé)
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      // Pour les requêtes d'import, NE PAS déconnecter ni rediriger automatiquement
      // Laisser le composant gérer l'erreur (afficher message, proposer reconnexion)
      if (isImportRequest) {
        throw new Error("Session expirée ou non autorisée pour l'import. Veuillez vous reconnecter et réessayer.");
      }

      // Token expiré ou invalide - nettoyer le storage côté client
      if (typeof window !== 'undefined') {
        const wasAuthenticated = !!localStorage.getItem('authToken');
        localStorage.removeItem('authToken');
        localStorage.removeItem('user-session');
        document.cookie.split(";").forEach(c => {
          document.cookie = c.replace(/^ +/, "").replace(/=.*/, "=;expires=" + new Date().toUTCString() + ";path=/");
        });
        // Émettre un événement pour que l'app puisse réagir (ex: afficher page de login)
        if (wasAuthenticated) {
          window.dispatchEvent(new CustomEvent('auth:logout', { detail: { reason: 'unauthorized' } }));
        }
        // Redirection vers la page d'accueil (login) si pas déjà sur la page de login
        // et si on n'est pas déjà en train de se logger
        if (window.location.pathname !== '/' && !window.location.pathname.includes('/login')) {
          window.location.href = '/';
        }
      }
      // Ne pas throw pour éviter les retries React Query - retourner une réponse d'erreur contrôlée
      return {
        data: undefined,
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config,
        request: error.request,
      } as ApiResponse<T>;
    }
    throw error;
  }
};

export function geDateFormat(dateString: string): string {
  const date = new Date(dateString);
  if (isNaN(date.getTime())) {
    return 'Invalid date';
  }
  const now = new Date();
  const relativeDate = formatDistanceStrict(date, now, { addSuffix: true, locale: fr });
  return relativeDate;
}

export function formatDate(dateString: string): string {
  const date = new Date(dateString);
  const options: any = {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  };
  const formattedDate = `${date.toLocaleDateString('en-US', options)}`;
  return formattedDate;
}

export default apiRequest;