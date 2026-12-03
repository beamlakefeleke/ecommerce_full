import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { catalogApi } from "@/lib/api/endpoints/catalog";
import { ApiError } from "@/lib/api/errors";

export const catalogKeys = {
  tree: (moduleId?: number) => ["catalog", "tree", moduleId ?? "all"] as const,
  treePrefix: ["catalog", "tree"] as const,
  zones: ["catalog", "zones"] as const,
  modules: ["catalog", "modules"] as const,
  attributes: (moduleId?: number) => ["catalog", "attributes", moduleId ?? "all"] as const,
  attributesPrefix: ["catalog", "attributes"] as const,
  brands: (moduleId?: number) => ["catalog", "brands", moduleId ?? "all"] as const,
  brandsPrefix: ["catalog", "brands"] as const,
  vehicleClasses: ["catalog", "vehicle-classes"] as const,
  dmVehicles: ["catalog", "dm-vehicles"] as const,
  documentTypes: ["catalog", "document-types"] as const
};

function onError(err: unknown) {
  toast.error(err instanceof ApiError ? err.message : "Action failed. Please try again.");
}

export function useCategoryTree(moduleId?: number) {
  return useQuery({
    queryKey: catalogKeys.tree(moduleId),
    queryFn: () => catalogApi.tree(moduleId)
  });
}

export function useZones() {
  return useQuery({ queryKey: catalogKeys.zones, queryFn: catalogApi.zones });
}

export function useModules() {
  return useQuery({ queryKey: catalogKeys.modules, queryFn: catalogApi.modules });
}

export function useAttributes(moduleId?: number) {
  return useQuery({
    queryKey: catalogKeys.attributes(moduleId),
    queryFn: () => catalogApi.attributes(moduleId)
  });
}

export function useBrands(moduleId?: number) {
  return useQuery({
    queryKey: catalogKeys.brands(moduleId),
    queryFn: () => catalogApi.brands(moduleId)
  });
}

export function useVehicleClasses() {
  return useQuery({ queryKey: catalogKeys.vehicleClasses, queryFn: catalogApi.vehicleClasses });
}

export function useDmVehicles() {
  return useQuery({ queryKey: catalogKeys.dmVehicles, queryFn: catalogApi.dmVehicles });
}

export function useDocumentTypes() {
  return useQuery({ queryKey: catalogKeys.documentTypes, queryFn: catalogApi.documentTypes });
}

/** Mutation helper that invalidates the listed catalog keys on success. */
function useCatalogMutation<TVars>(
  fn: (vars: TVars) => Promise<{ message: string }>,
  keys: readonly (readonly unknown[])[]
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (res) => {
      toast.success(res.message || "Saved");
      for (const key of keys) void qc.invalidateQueries({ queryKey: key });
    },
    onError
  });
}

// categories
export function useCreateCategory() {
  return useCatalogMutation(catalogApi.createCategory, [catalogKeys.treePrefix]);
}
export function useUpdateCategory() {
  return useCatalogMutation(
    (v: { id: number; body: Record<string, unknown> }) => catalogApi.updateCategory(v.id, v.body),
    [catalogKeys.treePrefix]
  );
}
export function useMoveCategory() {
  return useCatalogMutation(
    (v: { id: number; parentId: number }) => catalogApi.moveCategory(v.id, v.parentId),
    [catalogKeys.treePrefix]
  );
}
export function useDeleteCategory() {
  return useCatalogMutation((id: number) => catalogApi.deleteCategory(id), [catalogKeys.treePrefix]);
}
export function useSetCategoryAttributes() {
  return useCatalogMutation(
    (v: { id: number; attributes: { attribute_id: number; is_required?: boolean; position?: number }[] }) =>
      catalogApi.setCategoryAttributes(v.id, v.attributes),
    [catalogKeys.treePrefix]
  );
}

// zones
export function useCreateZone() {
  return useCatalogMutation(catalogApi.createZone, [catalogKeys.zones]);
}
export function useUpdateZoneCoverage() {
  return useCatalogMutation(
    (v: { id: number; coordinates: number[][] }) => catalogApi.updateZoneCoverage(v.id, v.coordinates),
    [catalogKeys.zones]
  );
}

// simple upserts
export function useUpsertModule() {
  return useCatalogMutation(catalogApi.upsertModule, [catalogKeys.modules]);
}
export function useUpsertAttribute() {
  return useCatalogMutation(catalogApi.upsertAttribute, [catalogKeys.attributesPrefix]);
}
export function useDeleteAttribute() {
  return useCatalogMutation((id: number) => catalogApi.deleteAttribute(id), [catalogKeys.attributesPrefix]);
}
export function useUpsertBrand() {
  return useCatalogMutation(catalogApi.upsertBrand, [catalogKeys.brandsPrefix]);
}
export function useDeleteBrand() {
  return useCatalogMutation((id: number) => catalogApi.deleteBrand(id), [catalogKeys.brandsPrefix]);
}
export function useUpsertVehicleClass() {
  return useCatalogMutation(catalogApi.upsertVehicleClass, [catalogKeys.vehicleClasses]);
}
export function useUpsertDmVehicle() {
  return useCatalogMutation(catalogApi.upsertDmVehicle, [catalogKeys.dmVehicles]);
}
export function useUpsertDocumentType() {
  return useCatalogMutation(catalogApi.upsertDocumentType, [catalogKeys.documentTypes]);
}
