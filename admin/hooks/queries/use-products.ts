import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { productsApi, type ItemFilters } from "@/lib/api/endpoints/products";
import { ApiError } from "@/lib/api/errors";

export const productKeys = {
  list: (filters: ItemFilters) => ["products", "list", filters] as const,
  listPrefix: ["products", "list"] as const,
  summary: ["products", "summary"] as const,
  reports: (params: { status?: string; offset?: number }) =>
    ["products", "reports", params] as const,
  reportsPrefix: ["products", "reports"] as const
};

function onError(err: unknown) {
  toast.error(err instanceof ApiError ? err.message : "Action failed. Please try again.");
}

export function useItems(filters: ItemFilters) {
  return useQuery({ queryKey: productKeys.list(filters), queryFn: () => productsApi.list(filters) });
}

export function useItemStatusSummary() {
  return useQuery({ queryKey: productKeys.summary, queryFn: productsApi.statusSummary });
}

export function useReports(params: { status?: string; offset?: number }) {
  return useQuery({ queryKey: productKeys.reports(params), queryFn: () => productsApi.reports(params) });
}

export function useRestoreItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => productsApi.restore(id),
    onSuccess: (res) => {
      toast.success(res.message || "Restored");
      void qc.invalidateQueries({ queryKey: productKeys.listPrefix });
      void qc.invalidateQueries({ queryKey: productKeys.summary });
    },
    onError
  });
}

export function useForceDeleteItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => productsApi.forceDelete(id),
    onSuccess: (res) => {
      toast.success(res.message || "Permanently deleted");
      void qc.invalidateQueries({ queryKey: productKeys.listPrefix });
      void qc.invalidateQueries({ queryKey: productKeys.summary });
    },
    onError
  });
}

export function useResolveReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; action: "dismiss" | "hide_item" | "action_taken"; resolution?: string }) =>
      productsApi.resolveReport(v.id, v.action, v.resolution),
    onSuccess: (res) => {
      toast.success(res.message || "Report resolved");
      void qc.invalidateQueries({ queryKey: productKeys.reportsPrefix });
    },
    onError
  });
}
