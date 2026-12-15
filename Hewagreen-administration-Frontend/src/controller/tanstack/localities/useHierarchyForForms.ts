import { useQuery } from "react-query";
import { _getHierarchyProvinces, _getHierarchyTerritoires, _getHierarchyChefferies, _getHierarchyGroupements, _getHierarchyVillages, ProvinceHierarchy, TerritoireHierarchy, ChefferieHierarchy, GroupementHierarchy, VillageHierarchy } from "./getHierarchyForForms.service";

export const useHierarchyProvinces = (token: string, enabled: boolean = true) => {
  return useQuery<ProvinceHierarchy[], Error>({
    queryKey: ['hierarchy-provinces'],
    queryFn: () => _getHierarchyProvinces(token),
    enabled: enabled && !!token,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

export const useHierarchyTerritoires = (token: string, idprovince: number | undefined, enabled: boolean = true) => {
  return useQuery<TerritoireHierarchy[], Error>({
    queryKey: ['hierarchy-territoires', idprovince],
    queryFn: () => _getHierarchyTerritoires(token, idprovince!),
    enabled: enabled && !!token && !!idprovince,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

export const useHierarchyChefferies = (token: string, idterritoire: number | undefined, enabled: boolean = true) => {
  return useQuery<ChefferieHierarchy[], Error>({
    queryKey: ['hierarchy-chefferies', idterritoire],
    queryFn: () => _getHierarchyChefferies(token, idterritoire!),
    enabled: enabled && !!token && !!idterritoire,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

export const useHierarchyGroupements = (token: string, idchefferie: number | undefined, enabled: boolean = true) => {
  return useQuery<GroupementHierarchy[], Error>({
    queryKey: ['hierarchy-groupements', idchefferie],
    queryFn: () => _getHierarchyGroupements(token, idchefferie!),
    enabled: enabled && !!token && !!idchefferie,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

export const useHierarchyVillages = (token: string, params?: { idgroupement?: number; idterritoire?: number; idprovince?: number }, enabled: boolean = true) => {
  return useQuery<VillageHierarchy[], Error>({
    queryKey: ['hierarchy-villages', params],
    queryFn: () => _getHierarchyVillages(token, params),
    enabled: enabled && !!token && (!!params?.idgroupement || !!params?.idterritoire || !!params?.idprovince),
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};