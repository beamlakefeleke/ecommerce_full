import { api, type Query } from "@/lib/api/client";

// ---- types ----

export type CustomerRow = {
  id: number;
  f_name: string | null;
  l_name: string | null;
  phone: string;
  email: string | null;
  status: boolean;
  wallet_balance: number;
  loyalty_point: number;
  created_at: string;
};

export type VendorRow = {
  id: number;
  f_name: string | null;
  l_name: string | null;
  phone: string;
  email: string | null;
  status: string;
  stores: { id: number; name: string }[];
  created_at: string;
};

export type DriverRow = {
  id: number;
  f_name: string | null;
  l_name: string | null;
  phone: string;
  status: string;
  is_online: boolean;
  zone_id: number | null;
  avg_rating: number;
  cash_in_hand: number;
  created_at: string;
};

export type PaginatedResponse<T> = {
  total_size: number;
  limit: string;
  offset: number;
  data: T[];
};

export const usersApi = {
  // customers
  customers: (params: { offset?: number; search?: string }) =>
    api.get<PaginatedResponse<CustomerRow>>("/admin/customers", params as Query),
  setCustomerStatus: (id: number, active: boolean) =>
    api.put<{ message: string }>(`/admin/customers/${id}/status`, { active }),
  adjustWallet: (id: number, amount: number, reason: string) =>
    api.put<{ message: string }>(`/admin/customers/${id}/wallet`, { amount, reason }),
  adjustLoyalty: (id: number, points: number, reason: string) =>
    api.put<{ message: string }>(`/admin/customers/${id}/loyalty`, { points, reason }),

  // vendors
  vendors: (params: { offset?: number; status?: string; search?: string }) =>
    api.get<PaginatedResponse<VendorRow>>("/admin/vendors", params as Query),
  suspendVendor: (id: number) =>
    api.put<{ message: string }>(`/admin/vendors/${id}/suspend`, {}),
  reinstateVendor: (id: number) =>
    api.put<{ message: string }>(`/admin/vendors/${id}/reinstate`, {}),
  setStoreCommission: (storeId: number, percent: number | null) =>
    api.put<{ message: string }>(`/admin/stores/${storeId}/commission`, { percent }),

  // drivers
  drivers: (params: { offset?: number; status?: string; search?: string }) =>
    api.get<PaginatedResponse<DriverRow>>("/admin/delivery-men", params as Query),
  suspendDriver: (id: number) =>
    api.put<{ message: string }>(`/admin/delivery-men/${id}/suspend`, {}),
  reinstateDriver: (id: number) =>
    api.put<{ message: string }>(`/admin/delivery-men/${id}/reinstate`, {})
};
