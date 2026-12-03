"use client";

import { useMemo, useState } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { CheckCircle2Icon, XCircleIcon, BanknoteIcon } from "lucide-react";

import { DataTable } from "@/components/shared/data-table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Can } from "@/components/auth/can";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { PERMISSIONS } from "@/lib/permissions";
import { formatBirr, formatDateTime } from "@/lib/format";
import { useDecideWithdrawal, useWithdrawals } from "@/hooks/queries/use-finance";
import type { WithdrawalRow } from "@/lib/api/endpoints/finance";

const PAGE_SIZE = 20;

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400",
  approved: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-400",
  paid: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-400",
  rejected: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-400"
};

export function WithdrawalsView() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("pending");

  const { data, isLoading, isFetching } = useWithdrawals({
    status: status === "all" ? undefined : status,
    offset: page
  });

  const [deciding, setDeciding] = useState<WithdrawalRow | null>(null);

  const columns = useMemo<ColumnDef<WithdrawalRow, unknown>[]>(
    () => [
      { header: "ID", accessorKey: "id" },
      {
        header: "From",
        cell: ({ row }) => (
          <Badge variant="secondary">
            {row.original.owner_type === "vendor" ? `Vendor #${row.original.vendor_id}` : `Driver #${row.original.delivery_man_id}`}
          </Badge>
        )
      },
      { header: "Amount", cell: ({ row }) => formatBirr(row.original.amount) },
      { header: "Method", cell: ({ row }) => row.original.method ?? "—" },
      {
        header: "Status",
        cell: ({ row }) => (
          <Badge variant="outline" className={`border-transparent ${STATUS_STYLES[row.original.status] ?? ""}`}>
            {row.original.status}
          </Badge>
        )
      },
      {
        header: "Requested",
        cell: ({ row }) => (
          <span className="text-muted-foreground">{formatDateTime(row.original.created_at)}</span>
        )
      },
      {
        header: "Actions",
        cell: ({ row }) =>
          row.original.status === "pending" || row.original.status === "approved" ? (
            <Button variant="outline" size="sm" onClick={() => setDeciding(row.original)}>
              Review
            </Button>
          ) : (
            <span className="text-muted-foreground text-xs">—</span>
          )
      }
    ],
    []
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Withdrawals"
        description="Vendor and driver payout requests"
      />

      <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
        <SelectTrigger className="sm:w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="pending">Pending</SelectItem>
          <SelectItem value="approved">Approved</SelectItem>
          <SelectItem value="paid">Paid</SelectItem>
          <SelectItem value="rejected">Rejected</SelectItem>
          <SelectItem value="all">All</SelectItem>
        </SelectContent>
      </Select>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        loading={isLoading || isFetching}
        emptyMessage="No withdrawal requests."
        pagination={{ page, pageSize: PAGE_SIZE, total: data?.total_size ?? 0, onPageChange: setPage }}
      />

      <DecideDialog request={deciding} onClose={() => setDeciding(null)} />
    </div>
  );
}

function DecideDialog({
  request,
  onClose
}: {
  request: WithdrawalRow | null;
  onClose: () => void;
}) {
  const decide = useDecideWithdrawal();
  const [note, setNote] = useState("");
  const [ref, setRef] = useState("");

  const isApproved = request?.status === "approved";

  return (
    <Dialog open={!!request} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Withdrawal #{request?.id}</DialogTitle>
        </DialogHeader>
        {request && (
          <div className="space-y-1 text-sm">
            <p>
              <span className="text-muted-foreground">Amount: </span>
              <span className="font-semibold">{formatBirr(request.amount)}</span>
            </p>
            <p>
              <span className="text-muted-foreground">From: </span>
              {request.owner_type === "vendor" ? `Vendor #${request.vendor_id}` : `Driver #${request.delivery_man_id}`}
            </p>
            <p>
              <span className="text-muted-foreground">Method: </span>
              {request.method ?? "—"}
            </p>
            {request.note && (
              <p className="text-muted-foreground text-xs italic">{request.note}</p>
            )}
          </div>
        )}
        <div className="space-y-3">
          <div className="space-y-2">
            <Label>Admin note</Label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
          </div>
          {(isApproved || request?.status === "pending") && (
            <div className="space-y-2">
              <Label>Transaction reference (for mark paid)</Label>
              <Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Bank / wallet ref" />
            </div>
          )}
        </div>
        <DialogFooter className="sm:space-x-2">
          <Can permission={PERMISSIONS.WITHDRAW_MANAGE}>
            {!isApproved && (
              <>
                <Button
                  disabled={decide.isPending}
                  onClick={() =>
                    decide.mutate({ id: request!.id, decision: "approve", admin_note: note || undefined })
                  }>
                  <CheckCircle2Icon className="size-4" /> Approve
                </Button>
                <Button
                  variant="destructive"
                  disabled={decide.isPending}
                  onClick={() =>
                    decide.mutate({ id: request!.id, decision: "reject", admin_note: note || undefined })
                  }>
                  <XCircleIcon className="size-4" /> Reject
                </Button>
              </>
            )}
            <Button
              variant="secondary"
              disabled={decide.isPending || (!isApproved && request?.status !== "approved")}
              onClick={() =>
                decide.mutate({
                  id: request!.id,
                  decision: "paid",
                  transaction_ref: ref || undefined,
                  admin_note: note || undefined
                })
              }>
              <BanknoteIcon className="size-4" /> Mark paid
            </Button>
          </Can>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
