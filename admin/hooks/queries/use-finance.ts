import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { financeApi, type UpsertRuleBody } from "@/lib/api/endpoints/finance";
import { ApiError } from "@/lib/api/errors";

export const financeKeys = {
  rules: ["finance", "rules"] as const,
  withdrawals: (params: { status?: string; offset?: number }) =>
    ["finance", "withdrawals", params] as const,
  withdrawalsPrefix: ["finance", "withdrawals"] as const,
  transactions: (params: { store_id?: number; delivery_man_id?: number; offset?: number }) =>
    ["finance", "transactions", params] as const,
  transactionsPrefix: ["finance", "transactions"] as const
};

function onError(err: unknown) {
  toast.error(err instanceof ApiError ? err.message : "Action failed. Please try again.");
}

export function useCommissionRules() {
  return useQuery({ queryKey: financeKeys.rules, queryFn: financeApi.rules });
}

export function useWithdrawals(params: { status?: string; offset?: number }) {
  return useQuery({
    queryKey: financeKeys.withdrawals(params),
    queryFn: () => financeApi.withdrawals(params)
  });
}

export function useTransactions(params: { store_id?: number; delivery_man_id?: number; offset?: number }) {
  return useQuery({
    queryKey: financeKeys.transactions(params),
    queryFn: () => financeApi.transactions(params)
  });
}

export function useUpsertRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpsertRuleBody) => financeApi.upsertRule(body),
    onSuccess: (res) => {
      toast.success(res.message || "Rule saved");
      void qc.invalidateQueries({ queryKey: financeKeys.rules });
    },
    onError
  });
}

export function useDeleteRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => financeApi.deleteRule(id),
    onSuccess: (res) => {
      toast.success(res.message || "Rule deleted");
      void qc.invalidateQueries({ queryKey: financeKeys.rules });
    },
    onError
  });
}

export function useDecideWithdrawal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: {
      id: number;
      decision: "approve" | "reject" | "paid";
      admin_note?: string;
      transaction_ref?: string;
    }) => financeApi.decideWithdrawal(v.id, v.decision, { admin_note: v.admin_note, transaction_ref: v.transaction_ref }),
    onSuccess: (res) => {
      toast.success(res.message || "Done");
      void qc.invalidateQueries({ queryKey: financeKeys.withdrawalsPrefix });
    },
    onError
  });
}

export function useCollectCash() {
  return useMutation({
    mutationFn: (v: { driverId: number; amount: number; method?: string; reference?: string }) =>
      financeApi.collectCash(v.driverId, v.amount, v.method, v.reference),
    onSuccess: (res) => {
      toast.success(res.message || "Cash collected");
    },
    onError
  });
}
