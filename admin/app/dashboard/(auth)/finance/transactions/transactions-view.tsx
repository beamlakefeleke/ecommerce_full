"use client";

import { useMemo, useState } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { SearchIcon } from "lucide-react";

import { DataTable } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatBirr, formatDateTime } from "@/lib/format";
import { useTransactions } from "@/hooks/queries/use-finance";
import type { TransactionRow } from "@/lib/api/endpoints/finance";

const PAGE_SIZE = 20;

export function TransactionsView() {
  const [page, setPage] = useState(1);
  const [storeId, setStoreId] = useState("");
  const [driverId, setDriverId] = useState("");

  const { data, isLoading, isFetching } = useTransactions({
    offset: page,
    store_id: storeId.trim() ? Number(storeId) : undefined,
    delivery_man_id: driverId.trim() ? Number(driverId) : undefined
  });

  const columns = useMemo<ColumnDef<TransactionRow, unknown>[]>(
    () => [
      { header: "Order", cell: ({ row }) => <span className="font-medium">#{row.original.order_id}</span> },
      {
        header: "Order amount",
        cell: ({ row }) => formatBirr(row.original.order_amount)
      },
      {
        header: "Admin commission",
        cell: ({ row }) => (
          <Badge variant="outline" className="border-transparent bg-primary/10 text-primary">
            {formatBirr(row.original.admin_commission)}
          </Badge>
        )
      },
      {
        header: "Delivery commission",
        cell: ({ row }) => formatBirr(row.original.delivery_commission)
      },
      {
        header: "Store payout",
        cell: ({ row }) => formatBirr(row.original.store_amount)
      },
      {
        header: "Driver payout",
        cell: ({ row }) => formatBirr(row.original.delivery_man_amount)
      },
      {
        header: "Payment",
        cell: ({ row }) => (
          <span className="text-muted-foreground capitalize">
            {row.original.payment_method?.replace(/_/g, " ") ?? "—"}
          </span>
        )
      },
      {
        header: "Settled",
        cell: ({ row }) => (
          <span className="text-muted-foreground">{formatDateTime(row.original.created_at)}</span>
        )
      }
    ],
    []
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transactions"
        description="Per-order money split: commission, delivery, store and driver payouts"
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative sm:max-w-40">
          <SearchIcon className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            className="pl-9"
            type="number"
            placeholder="Store ID…"
            value={storeId}
            onChange={(e) => {
              setStoreId(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="relative sm:max-w-40">
          <SearchIcon className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            className="pl-9"
            type="number"
            placeholder="Driver ID…"
            value={driverId}
            onChange={(e) => {
              setDriverId(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        loading={isLoading || isFetching}
        emptyMessage="No transactions yet."
        pagination={{ page, pageSize: PAGE_SIZE, total: data?.total_size ?? 0, onPageChange: setPage }}
      />
    </div>
  );
}
