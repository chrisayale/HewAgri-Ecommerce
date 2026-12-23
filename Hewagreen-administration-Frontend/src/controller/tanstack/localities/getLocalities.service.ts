import apiRequest from "@/controller/api/config/config";
import { auth } from "@/controller/api/constant/apiLink";
import axios from "axios";

export interface LocalityRow {
  pays_code?: string;
  pays_nom?: string;
  province_code?: string;
  province_nom?: string;
  territoire_nom?: string;
  chefferie_secteur?: string;
  chefferie_type?: 'chefferie' | 'secteur';
  groupement_nom?: string;
  village_nom?: string;
  type_localite?: 'village' | 'ville' | 'quartier';
  zone_de_sante?: string;
  aire_de_sante?: string;
  latitude?: number;
  longitude?: number;
}

export interface ImportResult {
  success: boolean;
  message: string;
  stats: {
    pays: { created: number; updated: number; errors: number };
    provinces: { created: number; updated: number; errors: number };
    territoires: { created: number; updated: number; errors: number };
    chefferies: { created: number; updated: number; errors: number };
    groupements: { created: number; updated: number; errors: number };
    villages: { created: number; updated: number; errors: number };
    totalRows: number;
    processedRows: number;
    skippedRows: number;
  };
}

/** Compteurs à zéro (progression d'un import qui démarre). */
export const STATS_IMPORT_VIDES: ImportResult['stats'] = {
  pays: { created: 0, updated: 0, errors: 0 },
  provinces: { created: 0, updated: 0, errors: 0 },
  territoires: { created: 0, updated: 0, errors: 0 },
  chefferies: { created: 0, updated: 0, errors: 0 },
  groupements: { created: 0, updated: 0, errors: 0 },
  villages: { created: 0, updated: 0, errors: 0 },
  totalRows: 0,
  processedRows: 0,
  skippedRows: 0,
};

export interface HierarchyData {
  pays?: Array<{ id: number; code: string; nom: string }>;
  provinces?: Array<{ id: number; code: string; province: string; latitude: number | null; longitude: number | null }>;
  territoires?: Array<{ id: number; territoire: string; latitude: number | null; longitude: number | null }>;
  chefferies?: Array<{ id: number; chefferie_secteur: string; type: string; latitude: number | null; longitude: number | null }>;
  groupements?: Array<{ id: number; groupement: string; latitude: number | null; longitude: number | null }>;
  villages?: Array<{ id: number; village: string; type_localite: string; zone_de_sante: string | null; aire_de_sante: string | null; latitude: number | null; longitude: number | null }>;
  villagesDirect?: Array<{ id: number; village: string; type_localite: string; zone_de_sante: string | null; aire_de_sante: string | null; latitude: number | null; longitude: number | null }>;
}

export interface ImportStatus {
  pays: number;
  provinces: number;
  /** Clé renvoyée par le serveur. */
  territoires?: number;
  /** Ancienne clé (jamais renvoyée par le serveur). */
  territories?: number;
  chefferies: number;
  groupements: number;
  villages: number;
  /** Nombre d'entités géolocalisées, par niveau. */
  gps?: Partial<Record<'provinces' | 'territoires' | 'chefferies' | 'groupements' | 'villages', number>>;
  derniere_maj?: string | null;
  par_province?: Array<{ id: number; province: string; code?: string | null; territoires: number; villages: number; villages_gps: number }>;
}

// Async import interfaces
export interface AsyncImportStartResult {
  success: boolean;
  message: string;
  jobId: string;
  totalRows: number;
  totalBatches: number;
}

export interface AsyncImportStatus {
  success: boolean;
  jobId: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  currentBatch: number;
  totalBatches: number;
  stats: ImportResult['stats'];
  elapsedMs: number;
  elapsedSec: number;
  error?: string;
}

export const _importLocalities = async (
  token: string,
  file: File
): Promise<ImportResult> => {
  try {
    const formData = new FormData();
    formData.append("file", file);

    const response = await apiRequest<{ data: ImportResult }>({
      method: "POST",
      endpoint: `${auth?.importLocalities?.() || "api/localities/import"}`,
      token,
      data: formData,
      // Response type is JSON (default), timeout handled by axios config
    });

    // Handle partial success (207 Multi-Status)
    const result = response?.data?.data;
    if (result) {
      // Check for warnings in response
      if ((response?.data as any)?.warnings?.length > 0) {
        console.warn('Import warnings:', (response?.data as any)?.warnings);
      }
      return result;
    }

    // Si response.data existe mais pas response.data.data (ex: erreur 401 gérée par intercepteur)
    if (response?.data && response?.status === 401) {
      throw new Error("Session expirée ou non autorisée pour l'import. Veuillez vous reconnecter et réessayer.");
    }

    return {
      success: false,
      message: 'Erreur: Réponse inattendue du serveur',
      stats: {
        pays: { created: 0, updated: 0, errors: 0 },
        provinces: { created: 0, updated: 0, errors: 0 },
        territoires: { created: 0, updated: 0, errors: 0 },
        chefferies: { created: 0, updated: 0, errors: 0 },
        groupements: { created: 0, updated: 0, errors: 0 },
        villages: { created: 0, updated: 0, errors: 0 },
        totalRows: 0,
        processedRows: 0,
        skippedRows: 0
      }
    };
  } catch (error) {
    if (axios.isAxiosError(error)) {
      // Timeout error
      if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
        throw new Error(
          "L'import a pris trop de temps. Le fichier est peut-être trop volumineux. Essayez avec un fichier plus petit ou contactez l'administrateur."
        );
      }

      // Network error (no response)
      if (error.request && !error.response) {
        throw new Error(
          "Le serveur n'a pas répondu. Vérifiez votre connexion et réessayez."
        );
      }

      // Server responded with error
      if (error.response) {
        // Erreur 401 - message déjà géré par l'intercepteur ou par apiRequest
        if (error.response.status === 401) {
          throw new Error("Session expirée ou non autorisée pour l'import. Veuillez vous reconnecter et réessayer.");
        }

        // Erreur 403 - permissions insuffisantes
        if (error.response.status === 403) {
          throw new Error(
            error.response.data?.message || "Vous n'avez pas les permissions nécessaires pour importer des localités."
          );
        }

        throw new Error(
          error.response.data?.message || `Erreur serveur (${error.response.status})`
        );
      }
    }

    // Erreur lancée par apiRequest pour import 401 (non-Axios)
    if (error instanceof Error && error.message.includes('import')) {
      throw error;
    }

    throw new Error("Une erreur est survenue lors de l'import. Veuillez réessayer.");
  }
};

export const _downloadTemplate = async (token: string): Promise<Blob> => {
  try {
    const response = await apiRequest<Blob>({
      method: "GET",
      endpoint: `${auth?.downloadLocalitiesTemplate?.() || "api/localities/template"}`,
      token,
      responseType: 'blob',
    });

    // apiRequest returns ApiResponse<T> where T = Blob when responseType='blob'
    // So the blob is directly at response.data
    const blob = response?.data as Blob;

    if (!blob || !(blob instanceof Blob)) {
      // Handle case where server returns JSON error instead of blob
      let errorMessage = "Format de réponse invalide";
      if (blob && typeof blob === 'object' && 'text' in blob) {
        try {
          const blobWithText = blob as Blob & { text: () => Promise<string> };
          const text = await blobWithText.text();
          const json = JSON.parse(text);
          errorMessage = json.message || json.error || "Modèle non trouvé";
        } catch {
          errorMessage = "Réponse du serveur invalide";
        }
      }
      throw new Error(errorMessage);
    }

    return blob;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        // Check if error response is JSON (not blob)
        const contentType = error.response.headers?.['content-type'] || '';
        if (contentType.includes('application/json')) {
          throw new Error(error.response.data?.message || "Modèle non trouvé");
        }
      }
      throw new Error("Erreur réseau lors du téléchargement");
    }
    throw new Error("Impossible de télécharger le modèle");
  }
};

export const _getImportStatus = async (token: string): Promise<ImportStatus> => {
  try {
    const response = await apiRequest<{ data: ImportStatus }>({
      method: "GET",
      endpoint: `${auth?.getLocalitiesStats?.() || "api/localities/status"}`,
      token,
    });
    return response?.data?.data || {
      pays: 0,
      provinces: 0,
      territoires: 0,
      chefferies: 0,
      groupements: 0,
      villages: 0
    };
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new Error(
          error.response.data.message || "Erreur lors de la récupération des statistiques"
        );
      }
    }
    throw new Error("Une erreur est survenue. Veuillez réessayer.");
  }
};

// Start async import (returns job ID immediately)
export const _startAsyncImport = async (
  token: string,
  file: File
): Promise<AsyncImportStartResult> => {
  try {
    console.log('[DEBUG] _startAsyncImport called with token:', token ? `${token.substring(0, 20)}...` : 'NO TOKEN');
    console.log('[DEBUG] File:', file.name, file.size, file.type);

    const formData = new FormData();
    formData.append("file", file);

    const endpoint = `${auth?.importLocalitiesAsync?.() || "api/localities/import-async"}`;
    console.log('[DEBUG] Endpoint:', endpoint);

    // apiRequest renvoie la réponse axios : response.data EST le corps { success, jobId, … }.
    const response = await apiRequest<AsyncImportStartResult>({
      method: "POST",
      endpoint,
      token,
      data: formData,
    });

    console.log('[DEBUG] Response:', response);

    // Backend returns { success, message, jobId, totalRows, totalBatches } directly (not wrapped in data)
    // apiRequest wraps it in response.data, so we need response.data directly
    const result = response?.data;
    if (result && result.success && result.jobId) {
      console.log('[DEBUG] Success result:', result);
      return result;
    }

    console.error('[DEBUG] Unexpected response structure:', response);
    throw new Error('Erreur: Réponse inattendue du serveur');
  } catch (error) {
    console.error('[DEBUG] _startAsyncImport error:', error);

    if (axios.isAxiosError(error)) {
      console.error('[DEBUG] Axios error details:', {
        code: error.code,
        message: error.message,
        status: error.response?.status,
        statusText: error.response?.statusText,
        data: error.response?.data,
        headers: error.response?.headers,
        config: {
          url: error.config?.url,
          method: error.config?.method,
          headers: error.config?.headers,
        }
      });

      if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
        throw new Error("L'import a pris trop de temps. Le fichier est peut-être trop volumineux.");
      }
      if (error.request && !error.response) {
        throw new Error("Le serveur n'a pas répondu. Vérifiez votre connexion et réessayez.");
      }
      if (error.response) {
        if (error.response.status === 401) {
          throw new Error("Session expirée ou non autorisée pour l'import. Veuillez vous reconnecter et réessayer.");
        }
        if (error.response.status === 403) {
          throw new Error(error.response.data?.message || "Vous n'avez pas les permissions nécessaires pour importer des localités.");
        }
        throw new Error(error.response.data?.message || `Erreur serveur (${error.response.status})`);
      }
    }

    // Log the actual error for debugging
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('[DEBUG] Final error thrown:', errorMessage);
    throw new Error("Une erreur est survenue lors du démarrage de l'import. Veuillez réessayer.");
  }
};

// Poll async import status
export const _getAsyncImportStatus = async (
  token: string,
  jobId: string
): Promise<AsyncImportStatus> => {
  try {
    const response = await apiRequest<AsyncImportStatus | { data: AsyncImportStatus }>({
      method: "GET",
      endpoint: `${auth?.getAsyncImportStatus?.(jobId) || `api/localities/import-status/${jobId}`}`,
      token,
    });

    // Le serveur renvoie l'état à la racine du corps ({ success, status, … }),
    // sans enveloppe « data » ; on accepte les deux formes.
    const corps: any = response?.data;
    const result: AsyncImportStatus | undefined = corps?.status ? corps : corps?.data;
    if (result?.status) {
      return result;
    }

    throw new Error('Job d\'import non trouvé');
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response?.status === 404) {
        throw new Error('Job d\'import non trouvé');
      }
      if (error.response?.status === 401) {
        throw new Error("Session expirée. Veuillez vous reconnecter.");
      }
      throw new Error(error.response?.data?.message || `Erreur serveur (${error.response?.status})`);
    }
    throw new Error("Impossible de récupérer le statut de l'import");
  }
};

// Poll async import until completion (with progress callback)
export const _pollAsyncImport = async (
  token: string,
  jobId: string,
  onProgress?: (status: AsyncImportStatus) => void,
  options?: { intervalMs?: number; maxRetries?: number }
): Promise<AsyncImportStatus> => {
  const intervalMs = options?.intervalMs ?? 2000; // Poll every 2 seconds
  const maxRetries = options?.maxRetries ?? 900; // Max 30 minutes (900 * 2s)

  let echecsDeSuite = 0;
  for (let retry = 0; retry < maxRetries; retry++) {
    let status: AsyncImportStatus;
    try {
      status = await _getAsyncImportStatus(token, jobId);
      echecsDeSuite = 0;
    } catch (e) {
      // Coupure passagère (réseau, redémarrage) : on réessaie, sauf si le job
      // a disparu ou si la session a expiré.
      const msg = e instanceof Error ? e.message : '';
      if (++echecsDeSuite >= 5 || /non trouvé|Session expirée/.test(msg)) throw e;
      await new Promise(resolve => setTimeout(resolve, intervalMs * 2));
      continue;
    }

    // Call progress callback
    if (onProgress) {
      onProgress(status);
    }

    // Check if completed or failed
    if (status.status === 'completed' || status.status === 'failed') {
      return status;
    }

    // Wait before next poll
    await new Promise(resolve => setTimeout(resolve, intervalMs));
  }

  throw new Error('Délai d\'attente dépassé pour l\'import asynchrone');
};

export const _getHierarchy = async (
  token: string,
  params?: { idpays?: number; idprovince?: number; idterritoire?: number; idchefferie?: number; idgroupement?: number; sans_villages?: boolean }
): Promise<HierarchyData> => {
  try {
    const queryParams = new URLSearchParams();
    if (params?.idpays) queryParams.append('idpays', String(params.idpays));
    if (params?.idprovince) queryParams.append('idprovince', String(params.idprovince));
    if (params?.idterritoire) queryParams.append('idterritoire', String(params.idterritoire));
    if (params?.idchefferie) queryParams.append('idchefferie', String(params.idchefferie));
    if (params?.idgroupement) queryParams.append('idgroupement', String(params.idgroupement));
    if (params?.sans_villages) queryParams.append('sans_villages', '1');

    const queryString = queryParams.toString();
    const endpoint = `${auth?.getLocalitiesHierarchy?.() || "api/localities/hierarchy"}${queryString ? `?${queryString}` : ''}`;

    const response = await apiRequest<{ data: HierarchyData }>({
      method: "GET",
      endpoint,
      token,
    });
    return response?.data?.data || {};
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new Error(
          error.response.data.message || "Erreur lors de la récupération de la hiérarchie"
        );
      }
    }
    throw new Error("Une erreur est survenue. Veuillez réessayer.");
  }
};