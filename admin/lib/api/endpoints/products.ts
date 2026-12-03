import { api, type Query } from "@/lib/api/client";

export type AdminItemRow = {
  id: number;
  name: string;
  image: string | null;
  price: number;
  discount: number;
  stock: number;
  low_stock: boolean;
  status: boolean;
  approval_status: string;
  is_draft: boolean;
  in_trash: boolean;
  store: { id: number; name: string } | null;
  created_at: string;
};

export type ItemStatusSummary = {
  pending: number;
  approved: number;
  rejected: number;
  drafts: number;
  trash: number;
  out_of_stock: number;
  active: number;
};

export type ReportRow = {
  id: number;
  item_id: number | null;
  store_id: number | null;
  reason: string | null;
  description: string | null;
  status: string;
  created_at: string;
};

export type PaginatedItems = {
  total_size: number;
  limit: string;
  offset: number;
  data: AdminItemRow[];
};

export type PaginatedReports = {
  total_size: number;
  limit: string;
  offset: number;
  data: ReportRow[];
};

export type ItemFilters = {
  approval_status?: string;
  store_id?: number;
  search?: string;
  trash?: boolean;
  offset?: number;
};

export const productsApi = {
  list: (filters: ItemFilters) =>
    api.get<PaginatedItems>("/admin/items", {
      ...filters,
      trash: filters.trash ? "1" : undefined
    } as Query),
  statusSummary: () => api.get<ItemStatusSummary>("/admin/items/status-summary"),
  restore: (id: number) => api.post<{ message: string }>(`/admin/items/${id}/restore`),
  forceDelete: (id: number) => api.delete<{ message: string }>(`/admin/items/${id}`),

  // moderation
  reports: (params: { status?: string; offset?: number }) =>
    api.get<PaginatedReports>("/admin/reports", params as Query),
  resolveReport: (id: number, action: "dismiss" | "hide_item" | "action_taken", resolution?: string) =>
    api.put<{ message: string }>(`/admin/reports/${id}/resolve`, { action, resolution }),
  hideReview: (id: number, hidden: boolean) =>
    api.put<{ message: string }>(`/admin/reviews/${id}/hide`, { hidden })
};
