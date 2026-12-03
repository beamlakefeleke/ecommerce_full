import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { usersApi } from "@/lib/api/endpoints/users";
import { ApiError } from "@/lib/api/errors";

export const userKeys = {
  customers: (params: { offset?: number; search?: string }) =>
    ["users", "customers", params] as const,
  customersPrefix: ["users", "customers"] as const,
  vendors: (params: { offset?: number; status?: string; search?: string }) =>
    ["users", "vendors", params] as const,
  vendorsPrefix: ["users", "vendors"] as const,
  drivers: (params: { offset?: number; status?: string; search?: string }) =>
    ["users", "drivers", params] as const,
  driversPrefix: ["users", "drivers"] as const
};

function onError(err: unknown) {
  toast.error(err instanceof ApiError ? err.message : "Action failed. Please try again.");
}

export function useCustomers(params: { offset?: number; search?: string }) {
  return useQuery({ queryKey: userKeys.customers(params), queryFn: () => usersApi.customers(params) });
}

export function useVendors(params: { offset?: number; status?: string; search?: string }) {
  return useQuery({ queryKey: userKeys.vendors(params), queryFn: () => usersApi.vendors(params) });
}

export function useDrivers(params: { offset?: number; status?: string; search?: string }) {
  return useQuery({ queryKey: userKeys.drivers(params), queryFn: () => usersApi.drivers(params) });
}

function useUserMutation<TVars>(
  fn: (vars: TVars) => Promise<{ message: string }>,
  prefixes: readonly (readonly unknown[])[]
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (res) => {
      toast.success(res.message || "Done");
      for (const key of prefixes) void qc.invalidateQueries({ queryKey: key });
    },
    onError
  });
}

// customers
export function useSetCustomerStatus() {
  return useUserMutation(
    (v: { id: number; active: boolean }) => usersApi.setCustomerStatus(v.id, v.active),
    [userKeys.customersPrefix]
  );
}
export function useAdjustWallet() {
  return useUserMutation(
    (v: { id: number; amount: number; reason: string }) => usersApi.adjustWallet(v.id, v.amount, v.reason),
    [userKeys.customersPrefix]
  );
}
export function useAdjustLoyalty() {
  return useUserMutation(
    (v: { id: number; points: number; reason: string }) => usersApi.adjustLoyalty(v.id, v.points, v.reason),
    [userKeys.customersPrefix]
  );
}

// vendors
export function useSuspendVendor() {
  return useUserMutation((id: number) => usersApi.suspendVendor(id), [userKeys.vendorsPrefix]);
}
export function useReinstateVendor() {
  return useUserMutation((id: number) => usersApi.reinstateVendor(id), [userKeys.vendorsPrefix]);
}
export function useSetStoreCommission() {
  return useUserMutation(
    (v: { storeId: number; percent: number | null }) => usersApi.setStoreCommission(v.storeId, v.percent),
    [userKeys.vendorsPrefix]
  );
}

// drivers
export function useSuspendDriver() {
  return useUserMutation((id: number) => usersApi.suspendDriver(id), [userKeys.driversPrefix]);
}
export function useReinstateDriver() {
  return useUserMutation((id: number) => usersApi.reinstateDriver(id), [userKeys.driversPrefix]);
}
