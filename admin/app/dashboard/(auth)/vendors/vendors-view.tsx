"use client";

import { useMemo, useState } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { SearchIcon, BanIcon, CheckCircle2Icon, PercentIcon } from "lucide-react";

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
import { formatDateTime } from "@/lib/format";
import {
  useReinstateVendor,
  useSetStoreCommission,
  useSuspendVendor,
  useVendors
} from "@/hooks/queries/use-users";
import type { VendorRow } from "@/lib/api/endpoints/users";

const PAGE_SIZE = 20;

const STATUS_STYLES: Record<string, string> = {
  approved: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-400",
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400",
  rejected: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-400",
  suspended: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-400"
};

export function VendorsView() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");

  const { data, isLoading, isFetching } = useVendors({
    offset: page,
    status: status === "all" ? undefined : status,
    search: search.trim() || undefined
  });

  const columns = useMemo<ColumnDef<VendorRow, unknown>[]>(
    () => [
      { header: "ID", accessorKey: "id" },
      {
        header: "Owner",
        cell: ({ row }) =>
          [row.original.f_name, row.original.l_name].filter(Boolean).join(" ") || "—"
      },
      { header: "Phone", cell: ({ row }) => row.original.phone },
      {
        header: "Stores",
        cell: ({ row }) =>
          row.original.stores.length
            ? row.original.stores.map((s) => s.name).join(", ")
            : "—"
      },
      {
        header: "Status",
        cell: ({ row }) => (
          <Badge variant="outline" className={`border-transparent ${STATUS_STYLES[row.original.status] ?? ""}`}>
            {row.original.status.replace(/_/g, " ")}
          </Badge>
        )
      },
      {
        header: "Joined",
        cell: ({ row }) => (
          <span className="text-muted-foreground">{formatDateTime(row.original.created_at)}</span>
        )
      },
      {
        header: "Actions",
        cell: ({ row }) => <VendorActions vendor={row.original} />
      }
    ],
    []
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vendors"
        description="Store owners: approve in the queue, suspend here if needed"
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative sm:max-w-xs sm:flex-1">
          <SearchIcon className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            className="pl-9"
            placeholder="Search name, phone, email…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
            <SelectItem value="suspended">Suspended</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        loading={isLoading || isFetching}
        emptyMessage="No vendors found."
        pagination={{ page, pageSize: PAGE_SIZE, total: data?.total_size ?? 0, onPageChange: setPage }}
      />
    </div>
  );
}

function VendorActions({ vendor }: { vendor: VendorRow }) {
  const suspend = useSuspendVendor();
  const reinstate = useReinstateVendor();
  const setCommission = useSetStoreCommission();
  const [commissionStore, setCommissionStore] = useState<{ id: number; name: string } | null>(null);
  const [percent, setPercent] = useState("");

  const suspended = vendor.status === "suspended";

  return (
    <div className="flex items-center gap-1">
      {vendor.stores.length > 0 && (
        <Can permission={PERMISSIONS.STORE_MANAGE}>
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            title="Store commission override"
            onClick={() => {
              setCommissionStore(vendor.stores[0]);
              setPercent("");
            }}>
            <PercentIcon className="size-3.5" />
          </Button>
        </Can>
      )}

      <Can permission={PERMISSIONS.VENDOR_MANAGE}>
        {suspended ? (
          <ConfirmDialog
            title="Reinstate this vendor?"
            description="Their stores become visible and can sell again."
            confirmLabel="Reinstate"
            onConfirm={() => reinstate.mutateAsync(vendor.id)}
            trigger={
              <Button variant="ghost" size="icon" className="size-7" title="Reinstate">
                <CheckCircle2Icon className="size-3.5 text-emerald-500" />
              </Button>
            }
          />
        ) : (
          <ConfirmDialog
            title="Suspend this vendor?"
            description="Stores are hidden from customers; open orders still complete."
            confirmLabel="Suspend"
            variant="destructive"
            onConfirm={() => suspend.mutateAsync(vendor.id)}
            trigger={
              <Button variant="ghost" size="icon" className="size-7" title="Suspend">
                <BanIcon className="size-3.5 text-red-500" />
              </Button>
            }
          />
        )}
      </Can>

      {/* Commission override dialog */}
      <Dialog
        open={!!commissionStore}
        onOpenChange={(open) => !open && setCommissionStore(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Store commission — {commissionStore?.name}</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground text-xs">
            Percent the admin takes on this store&apos;s orders. Leave empty to remove the
            override and fall back to category/module/global rules.
          </p>
          <div className="space-y-2">
            <Label>Order commission (%)</Label>
            <Input
              type="number"
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
              placeholder="e.g. 10"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={setCommission.isPending}
              onClick={async () => {
                if (!commissionStore) return;
                await setCommission.mutateAsync({ storeId: commissionStore.id, percent: null });
                setCommissionStore(null);
              }}>
              Remove override
            </Button>
            <Button
              disabled={percent === "" || setCommission.isPending}
              onClick={async () => {
                if (!commissionStore) return;
                await setCommission.mutateAsync({
                  storeId: commissionStore.id,
                  percent: Number(percent)
                });
                setCommissionStore(null);
              }}>
              Save override
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
