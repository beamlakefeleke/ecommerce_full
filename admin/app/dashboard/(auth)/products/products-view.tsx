"use client";

import { useMemo, useState } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { PackageIcon, SearchIcon, Trash2Icon, ArchiveRestoreIcon } from "lucide-react";

import { DataTable } from "@/components/shared/data-table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Can } from "@/components/auth/can";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { PERMISSIONS } from "@/lib/permissions";
import { formatBirr, formatDateTime, formatNumber } from "@/lib/format";
import {
  useForceDeleteItem,
  useItemStatusSummary,
  useItems,
  useRestoreItem
} from "@/hooks/queries/use-products";
import type { AdminItemRow } from "@/lib/api/endpoints/products";

const PAGE_SIZE = 20;

const APPROVAL_STYLES: Record<string, string> = {
  approved: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-400",
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400",
  rejected: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-400"
};

export function ProductsView({ trash = false }: { trash?: boolean }) {
  const [page, setPage] = useState(1);
  const [approval, setApproval] = useState("all");
  const [search, setSearch] = useState("");

  const summary = useItemStatusSummary();
  const { data, isLoading, isFetching } = useItems({
    offset: page,
    trash,
    approval_status: approval === "all" ? undefined : approval,
    search: search.trim() || undefined
  });

  const restore = useRestoreItem();
  const del = useForceDeleteItem();

  const columns = useMemo<ColumnDef<AdminItemRow, unknown>[]>(
    () => [
      { header: "ID", accessorKey: "id" },
      {
        header: "Product",
        cell: ({ row }) => (
          <span className="max-w-[220px] truncate font-medium">{row.original.name}</span>
        )
      },
      {
        header: "Store",
        cell: ({ row }) => row.original.store?.name ?? "—"
      },
      {
        header: "Price",
        cell: ({ row }) => (
          <span>
            {formatBirr(row.original.price)}
            {row.original.discount > 0 && (
              <span className="text-muted-foreground ml-1 text-xs">−{formatBirr(row.original.discount)}</span>
            )}
          </span>
        )
      },
      {
        header: "Stock",
        cell: ({ row }) => (
          <Badge variant={row.original.stock <= 0 ? "destructive" : row.original.low_stock ? "secondary" : "outline"}>
            {row.original.stock}{row.original.low_stock && " (low)"}
          </Badge>
        )
      },
      {
        header: "Approval",
        cell: ({ row }) => (
          <Badge variant="outline" className={`border-transparent ${APPROVAL_STYLES[row.original.approval_status] ?? ""}`}>
            {row.original.approval_status}
          </Badge>
        )
      },
      {
        header: "Created",
        cell: ({ row }) => (
          <span className="text-muted-foreground">{formatDateTime(row.original.created_at)}</span>
        )
      },
      {
        header: "Actions",
        cell: ({ row }) =>
          row.original.in_trash ? (
            <div className="flex items-center gap-1">
              <Can permission={PERMISSIONS.ITEM_MANAGE}>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  title="Restore from trash"
                  disabled={restore.isPending}
                  onClick={() => restore.mutate(row.original.id)}>
                  <ArchiveRestoreIcon className="size-3.5 text-emerald-500" />
                </Button>
              </Can>
              <Can permission={PERMISSIONS.ITEM_FORCE_DELETE}>
                <ConfirmDialog
                  title={`Permanently delete "${row.original.name}"?`}
                  description="This cannot be undone. Order history keeps its snapshot."
                  confirmLabel="Delete forever"
                  variant="destructive"
                  onConfirm={() => del.mutateAsync(row.original.id)}
                  trigger={
                    <Button variant="ghost" size="icon" className="size-7" title="Permanent delete">
                      <Trash2Icon className="size-3.5 text-red-500" />
                    </Button>
                  }
                />
              </Can>
            </div>
          ) : (
            <span className="text-muted-foreground text-xs">—</span>
          )
      }
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [restore.isPending, del.isPending]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={trash ? "Products — Trash" : "Products"}
        description={trash ? "Vendor soft-deleted items: restore or permanently delete" : "Every product across all stores, with approval and stock status"}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active" value={formatNumber(summary.data?.active)} icon={PackageIcon} loading={summary.isLoading} />
        <StatCard label="Pending approval" value={formatNumber(summary.data?.pending)} loading={summary.isLoading} />
        <StatCard label="Out of stock" value={formatNumber(summary.data?.out_of_stock)} loading={summary.isLoading} />
        <StatCard label="In trash" value={formatNumber(summary.data?.trash)} loading={summary.isLoading} />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative sm:max-w-xs sm:flex-1">
          <SearchIcon className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            className="pl-9"
            placeholder="Search product or store…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select value={approval} onValueChange={(v) => { setApproval(v); setPage(1); }}>
          <SelectTrigger className="sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All approvals</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        loading={isLoading || isFetching}
        emptyMessage="No products found."
        pagination={{ page, pageSize: PAGE_SIZE, total: data?.total_size ?? 0, onPageChange: setPage }}
      />
    </div>
  );
}
