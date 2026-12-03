import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ordersApi, type OrderListFilters } from "@/lib/api/endpoints/orders";
import { ApiError } from "@/lib/api/errors";

export const orderKeys = {
  all: ["orders"] as const,
  list: (filters: OrderListFilters) => ["orders", "list", filters] as const,
  live: (zoneId?: number) => ["orders", "live", zoneId ?? "all"] as const,
  detail: (id: number) => ["orders", "detail", id] as const
};

export function useOrders(filters: OrderListFilters) {
  return useQuery({
    queryKey: orderKeys.list(filters),
    queryFn: () => ordersApi.list(filters)
  });
}

export function useLiveOrders(zoneId?: number) {
  return useQuery({
    queryKey: orderKeys.live(zoneId),
    queryFn: () => ordersApi.live(zoneId),
    refetchInterval: 15_000
  });
}

export function useOrderDetail(id: number) {
  return useQuery({
    queryKey: orderKeys.detail(id),
    queryFn: () => ordersApi.details(id),
    enabled: Number.isFinite(id) && id > 0
  });
}

function onError(err: unknown) {
  toast.error(err instanceof ApiError ? err.message : "Action failed. Please try again.");
}

export function useOverrideOrderStatus(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ status, note }: { status: string; note?: string }) =>
      ordersApi.overrideStatus(id, status, note),
    onSuccess: (res) => {
      toast.success(res.message || "Order updated");
      void qc.invalidateQueries({ queryKey: orderKeys.detail(id) });
      void qc.invalidateQueries({ queryKey: orderKeys.all });
    },
    onError
  });
}

export function useAssignDriver(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (deliveryManId: number) => ordersApi.assignDriver(id, deliveryManId),
    onSuccess: (res) => {
      toast.success(res.message || "Driver assigned");
      void qc.invalidateQueries({ queryKey: orderKeys.detail(id) });
    },
    onError
  });
}

export function useRefundOrder(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ approve, note }: { approve: boolean; note?: string }) =>
      ordersApi.refund(id, approve, note),
    onSuccess: (res) => {
      toast.success(res.message || "Done");
      void qc.invalidateQueries({ queryKey: orderKeys.detail(id) });
      void qc.invalidateQueries({ queryKey: orderKeys.all });
    },
    onError
  });
}
