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
const api = axios.create({
  baseURL: apiUrlProd,
  withCredentials: true, // Permet l'envoi/réception des cookies cross-origin
  headers: {
    "Content-Type": "application/json",
  },
});

// Intercepteur pour ajouter le token dynamiquement depuis localStorage
api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('authToken');
    if (token && config.headers) {
      config.headers['x-ecommerce-kgreen-api'] = `Bearer ${token}`;
    }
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
}

// Fonction générique pour exécuter toutes les requêtes HTTP
const apiRequest = async <T>({
  method,
  endpoint,
  data,
  params,
  id,
  token,
}: ApiRequestParams<T>): Promise<ApiResponse<T>> => {
  const url = id ? `${endpoint}/${id}` : endpoint;
  const headers: any = {};

  // Token optionnel passé explicitement (priorité sur l'intercepteur)
  if (token) {
    headers["x-ecommerce-kgreen-api"] = `Bearer ${token}`;
  }

  const config: AxiosRequestConfig = {
    method,
    url,
    headers,
    data,
    params,
  };

  try {
    const response = await api(config);
    return response as ApiResponse<T>;
  } catch (error) {
    // Gestion propre des erreurs 401 (Non autorisé)
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      // Token expiré ou invalide - nettoyer le storage côté client
      if (typeof window !== 'undefined') {
        localStorage.removeItem('authToken');
        localStorage.removeItem('user-session');
        document.cookie.split(";").forEach(c => {
          document.cookie = c.replace(/^ +/, "").replace(/=.*/, "=;expires=" + new Date().toUTCString() + ";path=/");
        });
        // Redirection vers login si pas déjà sur la page de login
        if (!window.location.pathname.includes('/login')) {
          window.location.href = '/login';
        }
      }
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