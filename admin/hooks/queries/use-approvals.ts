import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { approvalsApi, type ApprovalFilters } from "@/lib/api/endpoints/approvals";
import { ApiError } from "@/lib/api/errors";

export const approvalKeys = {
  all: ["approvals"] as const,
  list: (filters: ApprovalFilters) => ["approvals", "list", filters] as const,
  detail: (id: number) => ["approvals", "detail", id] as const
};

export function useApprovals(filters: ApprovalFilters) {
  return useQuery({
    queryKey: approvalKeys.list(filters),
    queryFn: () => approvalsApi.list(filters)
  });
}

export function useApprovalDetail(id: number) {
  return useQuery({
    queryKey: approvalKeys.detail(id),
    queryFn: () => approvalsApi.detail(id),
    enabled: id > 0
  });
}

function onError(err: unknown) {
  toast.error(err instanceof ApiError ? err.message : "Action failed. Please try again.");
}

function useDecision(id: number) {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: approvalKeys.detail(id) });
    void qc.invalidateQueries({ queryKey: approvalKeys.all });
  };
  return invalidate;
}

export function useApprove(id: number) {
  const invalidate = useDecision(id);
  return useMutation({
    mutationFn: (note?: string) => approvalsApi.approve(id, note),
    onSuccess: (res) => { toast.success(res.message || "Approved"); invalidate(); },
    onError
  });
}

export function useReject(id: number) {
  const invalidate = useDecision(id);
  return useMutation({
    mutationFn: (reason: string) => approvalsApi.reject(id, reason),
    onSuccess: (res) => { toast.success(res.message || "Rejected"); invalidate(); },
    onError
  });
}

export function useRequestInfo(id: number) {
  const invalidate = useDecision(id);
  return useMutation({
    mutationFn: (note: string) => approvalsApi.requestInfo(id, note),
    onSuccess: (res) => { toast.success(res.message || "Requested"); invalidate(); },
    onError
  });
}
