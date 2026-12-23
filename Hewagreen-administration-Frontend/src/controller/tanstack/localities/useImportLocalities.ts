import { useMutation, useQuery } from "react-query";
import {
  _importLocalities,
  _downloadTemplate,
  _getImportStatus,
  _getHierarchy,
  _startAsyncImport,
  _getAsyncImportStatus,
  _pollAsyncImport,
  ImportResult,
  ImportStatus,
  HierarchyData,
  AsyncImportStartResult,
  AsyncImportStatus
} from "./getLocalities.service";

export const useImportLocalities = () => {
  return useMutation<ImportResult, Error, { token: string; file: File }>({
    mutationFn: async ({ token, file }) => {
      return await _importLocalities(token, file);
    },
  });
};

// Async import hook with progress polling
export const useAsyncImportLocalities = () => {
  return useMutation<AsyncImportStatus, Error, { token: string; file: File; onProgress?: (status: AsyncImportStatus) => void }>({
    mutationFn: async ({ token, file, onProgress }) => {
      // Start async import
      const startResult = await _startAsyncImport(token, file);
      if (!startResult.success || !startResult.jobId) {
        throw new Error(startResult.message || 'Failed to start async import');
      }

      // Poll for completion with progress callback
      try {
        const result = await _pollAsyncImport(token, startResult.jobId, onProgress);
        return result;
      } catch (pollError) {
        // Enhance error message with job ID for debugging
        const errorMessage = pollError instanceof Error ? pollError.message : 'Erreur inconnue';
        throw new Error(`Échec de l'import asynchrone (job: ${startResult.jobId}): ${errorMessage}`);
      }
    },
  });
};

export const useDownloadTemplate = () => {
  return useMutation<Blob, Error, { token: string }>({
    mutationFn: async ({ token }) => {
      return await _downloadTemplate(token);
    },
  });
};

export const useImportStatus = (token: string, enabled: boolean = true) => {
  return useQuery<ImportStatus, Error>({
    queryKey: ['localities-status'],
    queryFn: () => _getImportStatus(token),
    enabled: enabled && !!token,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

export const useHierarchy = (
  token: string,
  params?: { idpays?: number; idprovince?: number; idterritoire?: number; idchefferie?: number; idgroupement?: number; sans_villages?: boolean },
  enabled: boolean = true
) => {
  return useQuery<HierarchyData, Error>({
    queryKey: ['localities-hierarchy', params],
    queryFn: () => _getHierarchy(token, params),
    enabled: enabled && !!token,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

// Hook for polling async import status manually
export const useAsyncImportStatus = (token: string, jobId: string | null, enabled: boolean = true) => {
  return useQuery<AsyncImportStatus, Error>({
    queryKey: ['async-import-status', jobId],
    queryFn: () => _getAsyncImportStatus(token, jobId!),
    enabled: enabled && !!token && !!jobId,
    refetchInterval: 2000, // Poll every 2 seconds
  });
};