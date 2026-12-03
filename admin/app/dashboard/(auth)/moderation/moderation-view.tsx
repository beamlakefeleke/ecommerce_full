"use client";

import { useMemo, useState } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { ShieldAlertIcon } from "lucide-react";

import { DataTable } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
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
import { formatDateTime } from "@/lib/format";
import { useReports, useResolveReport } from "@/hooks/queries/use-products";
import type { ReportRow } from "@/lib/api/endpoints/products";

const PAGE_SIZE = 20;

export function ModerationView() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("pending");

  const { data, isLoading, isFetching } = useReports({
    status: status === "all" ? undefined : status,
    offset: page
  });

  const resolve = useResolveReport();
  const [resolving, setResolving] = useState<ReportRow | null>(null);

  const columns = useMemo<ColumnDef<ReportRow, unknown>[]>(
    () => [
      { header: "ID", accessorKey: "id" },
      { header: "Item", cell: ({ row }) => (row.original.item_id ? `#${row.original.item_id}` : "—") },
      {
        header: "Reason",
        cell: ({ row }) => (
          <span className="max-w-[200px] truncate">{row.original.reason ?? "—"}</span>
        )
      },
      {
        header: "Details",
        cell: ({ row }) => (
          <span className="text-muted-foreground max-w-[240px] truncate text-xs">
            {row.original.description ?? "—"}
          </span>
        )
      },
      {
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.status === "pending" ? "destructive" : "secondary"}>
            {row.original.status.replace(/_/g, " ")}
          </Badge>
        )
      },
      {
        header: "Reported",
        cell: ({ row }) => (
          <span className="text-muted-foreground">{formatDateTime(row.original.created_at)}</span>
        )
      },
      {
        header: "Actions",
        cell: ({ row }) =>
          row.original.status === "pending" ? (
            <Button variant="outline" size="sm" onClick={() => setResolving(row.original)}>
              Resolve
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
        title="Moderation"
        description="Customer-reported listings and review moderation"
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          label="Open reports (this page)"
          value={(data?.data ?? []).filter((r) => r.status === "pending").length}
          icon={ShieldAlertIcon}
          loading={isLoading}
        />
        <StatCard label="Total matching" value={data?.total_size ?? 0} loading={isLoading} />
      </div>

      <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
        <SelectTrigger className="sm:w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="pending">Pending</SelectItem>
          <SelectItem value="dismissed">Dismissed</SelectItem>
          <SelectItem value="action_taken">Action taken</SelectItem>
          <SelectItem value="all">All</SelectItem>
        </SelectContent>
      </Select>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        loading={isLoading || isFetching}
        emptyMessage="No reports in this queue."
        pagination={{ page, pageSize: PAGE_SIZE, total: data?.total_size ?? 0, onPageChange: setPage }}
      />

      <ResolveDialog
        report={resolving}
        pending={resolve.isPending}
        onClose={() => setResolving(null)}
        onResolve={async (action, resolution) => {
          if (!resolving) return;
          await resolve.mutateAsync({ id: resolving.id, action, resolution });
          setResolving(null);
        }}
      />
    </div>
  );
}

function ResolveDialog({
  report,
  pending,
  onClose,
  onResolve
}: {
  report: ReportRow | null;
  pending: boolean;
  onClose: () => void;
  onResolve: (action: "dismiss" | "hide_item" | "action_taken", resolution?: string) => Promise<void>;
}) {
  const [resolution, setResolution] = useState("");

  return (
    <Dialog open={!!report} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Resolve report #{report?.id}</DialogTitle>
        </DialogHeader>
        {report && (
          <div className="space-y-2 text-sm">
            <p>
              <span className="text-muted-foreground">Reason: </span>
              {report.reason ?? "—"}
            </p>
            <p>
              <span className="text-muted-foreground">Details: </span>
              {report.description ?? "—"}
            </p>
          </div>
        )}
        <div className="space-y-2">
          <Label>Resolution note (optional)</Label>
          <Input value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder="What was done?" />
        </div>
        <DialogFooter className="sm:space-x-2">
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => void onResolve("hide_item", resolution || undefined)}>
            Hide the item
          </Button>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => void onResolve("action_taken", resolution || undefined)}>
            Action taken
          </Button>
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => void onResolve("dismiss", resolution || undefined)}>
            Dismiss
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
