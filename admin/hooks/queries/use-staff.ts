import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { staffApi } from "@/lib/api/endpoints/staff";
import { ApiError } from "@/lib/api/errors";

export const staffKeys = {
  permissions: ["staff", "permissions"] as const,
  roles: ["staff", "roles"] as const,
  staff: ["staff", "list"] as const
};

function onError(err: unknown) {
  toast.error(err instanceof ApiError ? err.message : "Action failed. Please try again.");
}

export function usePermissionCatalogue() {
  return useQuery({ queryKey: staffKeys.permissions, queryFn: staffApi.permissions });
}

export function useRoles() {
  return useQuery({ queryKey: staffKeys.roles, queryFn: staffApi.roles });
}

export function useStaffList() {
  return useQuery({ queryKey: staffKeys.staff, queryFn: staffApi.staff });
}

function useStaffMutation<TVars>(fn: (vars: TVars) => Promise<{ message: string }>, keys: readonly (readonly unknown[])[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (res) => {
      toast.success(res.message || "Saved");
      for (const k of keys) void qc.invalidateQueries({ queryKey: k });
    },
    onError
  });
}

export const useCreateRole = () => useStaffMutation(staffApi.createRole, [staffKeys.roles]);
export const useUpdateRole = () => useStaffMutation(
  (v: { id: number; body: Parameters<typeof staffApi.updateRole>[1] }) => staffApi.updateRole(v.id, v.body),
  [staffKeys.roles]
);
export const useDeleteRole = () => useStaffMutation((id: number) => staffApi.deleteRole(id), [staffKeys.roles, staffKeys.staff]);
export const useCreateStaff = () => useStaffMutation(staffApi.createStaff, [staffKeys.staff]);
export const useUpdateStaff = () => useStaffMutation(
  (v: { id: number; body: Parameters<typeof staffApi.updateStaff>[1] }) => staffApi.updateStaff(v.id, v.body),
  [staffKeys.staff]
);
export const useDeleteStaff = () => useStaffMutation((id: number) => staffApi.deleteStaff(id), [staffKeys.staff]);
