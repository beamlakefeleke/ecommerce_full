import { api } from "@/lib/api/client";

// ---- types ----

export type RoleRow = {
  id: number;
  name: string;
  description: string | null;
  permissions: string[];
  is_system: boolean;
  status: boolean;
};

export type StaffRow = {
  id: number;
  f_name: string | null;
  l_name: string | null;
  email: string;
  phone: string | null;
  is_super_admin: boolean;
  role: { id: number; name: string } | null;
  status: boolean;
  zone_id: number | null;
};

export type PermissionCatalogue = {
  permissions: string[];
};

// ---- api ----

export const staffApi = {
  permissions: () => api.get<PermissionCatalogue>("/admin/permissions"),
  roles: () => api.get<RoleRow[]>("/admin/roles"),
  createRole: (body: { name: string; description?: string; permissions: string[] }) =>
    api.post<{ message: string; id: number }>("/admin/roles", body),
  updateRole: (id: number, body: { name?: string; description?: string; permissions?: string[]; status?: boolean }) =>
    api.put<{ message: string }>(`/admin/roles/${id}`, body),
  deleteRole: (id: number) =>
    api.delete<{ message: string }>(`/admin/roles/${id}`),

  staff: () => api.get<StaffRow[]>("/admin/staff"),
  createStaff: (body: { f_name: string; l_name?: string; email: string; phone?: string; password: string; role_id?: number }) =>
    api.post<{ message: string; id: number }>("/admin/staff", body),
  updateStaff: (id: number, body: { f_name?: string; l_name?: string; role_id?: number; status?: boolean; password?: string }) =>
    api.put<{ message: string }>(`/admin/staff/${id}`, body),
  deleteStaff: (id: number) =>
    api.delete<{ message: string }>(`/admin/staff/${id}`)
};
