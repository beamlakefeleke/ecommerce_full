import { api, type Query } from "@/lib/api/client";

export type ApprovalSubjectType =
  | "vendor"
  | "delivery_man"
  | "item"
  | "ad_purchase"
  | "store_change";

export type ApprovalStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "more_info_requested";

export type ApprovalSubjectSummary = {
  name?: string | null;
  owner?: string | null;
  phone?: string | null;
  email?: string | null;
  store_id?: number | null;
  vehicle_id?: number | null;
  zone_id?: number | null;
  image?: string | null;
  price?: number | null;
  title?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  total_amount?: number | null;
  payment_status?: string | null;
};

export type ApprovalDocument = {
  type: string;
  status: string;
  expires_at: string | null;
  /** Short-lived signed URLs — served through the BFF, never public. */
  files: string[];
};

export type ApprovalHistoryStep = {
  action: string;
  by: string | null;
  note: string | null;
  created_at: string;
};

export type ApprovalSummary = {
  id: number;
  subject_type: ApprovalSubjectType;
  subject_id: number;
  status: ApprovalStatus;
  submitted_at: string;
  subject: ApprovalSubjectSummary | null;
};

export type ApprovalDetail = ApprovalSummary & {
  decision_reason: string | null;
  payload: Record<string, unknown> | null;
  documents: ApprovalDocument[];
  history: ApprovalHistoryStep[];
};

export type ApprovalListResponse = {
  total_size: number;
  limit: string;
  offset: number;
  data: ApprovalSummary[];
};

export type ApprovalFilters = {
  status?: ApprovalStatus;
  subject_type?: ApprovalSubjectType;
  offset?: number;
};

export const approvalsApi = {
  list: (filters: ApprovalFilters) =>
    api.get<ApprovalListResponse>("/admin/approvals", filters as Query),

  detail: (id: number) => api.get<ApprovalDetail>(`/admin/approvals/${id}`),

  approve: (id: number, note?: string) =>
    api.post<{ message: string }>(`/admin/approvals/${id}/approve`, { note }),

  reject: (id: number, reason: string) =>
    api.post<{ message: string }>(`/admin/approvals/${id}/reject`, { reason }),

  requestInfo: (id: number, note: string) =>
    api.post<{ message: string }>(`/admin/approvals/${id}/request-info`, { note })
};
