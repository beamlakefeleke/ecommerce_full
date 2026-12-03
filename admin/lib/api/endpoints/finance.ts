import { api, type Query } from "@/lib/api/client";
import type { PaginatedResponse } from "@/lib/api/endpoints/users";

export type CommissionRule = {
  id: number;
  scope: "global" | "module" | "category" | "store";
  module_id: number | null;
  category_id: number | null;
  store_id: number | null;
  order_commission_percent: number;
  delivery_commission_percent: number;
  taxi_commission_percent: number | null;
  status: boolean;
};

export type WithdrawalRow = {
  id: number;
  owner_type: "vendor" | "delivery_man";
  vendor_id: number | null;
  delivery_man_id: number | null;
  amount: number;
  status: "pending" | "approved" | "rejected" | "paid";
  method: string | null;
  account_details: unknown;
  note: string | null;
  created_at: string;
};

export type TransactionRow = {
  id: number;
  order_id: number;
  store_id: number | null;
  delivery_man_id: number | null;
  order_amount: number;
  admin_commission: number;
  delivery_commission: number;
  store_amount: number;
  delivery_man_amount: number;
  payment_method: string | null;
  created_at: string;
};

export type UpsertRuleBody = {
  id?: number;
  scope: CommissionRule["scope"];
  module_id?: number;
  category_id?: number;
  store_id?: number;
  order_commission_percent: number;
  delivery_commission_percent?: number;
  taxi_commission_percent?: number;
};

export const financeApi = {
  rules: () => api.get<CommissionRule[]>("/admin/commission-rules"),
  upsertRule: (body: UpsertRuleBody) =>
    api.post<{ message: string; id: number }>("/admin/commission-rules", body),
  deleteRule: (id: number) =>
    api.delete<{ message: string }>(`/admin/commission-rules/${id}`),

  withdrawals: (params: { status?: string; offset?: number }) =>
    api.get<PaginatedResponse<WithdrawalRow>>("/admin/withdrawals", params as Query),
  decideWithdrawal: (
    id: number,
    decision: "approve" | "reject" | "paid",
    opts?: { admin_note?: string; transaction_ref?: string }
  ) =>
    api.put<{ message: string }>(`/admin/withdrawals/${id}/decide`, {
      decision,
      ...opts
    }),

  collectCash: (driverId: number, amount: number, method?: string, reference?: string) =>
    api.post<{ message: string }>(`/admin/delivery-men/${driverId}/collect-cash`, {
      amount,
      method,
      reference
    }),

  transactions: (params: { store_id?: number; delivery_man_id?: number; offset?: number }) =>
    api.get<PaginatedResponse<TransactionRow>>("/admin/order-transactions", params as Query)
};
