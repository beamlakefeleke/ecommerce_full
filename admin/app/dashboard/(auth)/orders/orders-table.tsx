"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import { SearchIcon } from "lucide-react";

import { DataTable } from "@/components/shared/data-table";
import { OrderStatusBadge, DeliveryStatusBadge } from "@/components/shared/order-status-badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { formatBirr, formatDateTime } from "@/lib/format";
import { useOrders } from "@/hooks/queries/use-orders";
import type { OrderWire } from "@/lib/api/endpoints/orders";

const PAGE_SIZE = 20;

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "processing", label: "Processing" },
  { value: "handover", label: "Handover" },
  { value: "picked_up", label: "Picked up" },
  { value: "delivered", label: "Delivered" },
  { value: "canceled", label: "Canceled" },
  { value: "refund_requested", label: "Refund requested" },
  { value: "refunded", label: "Refunded" }
];

export function OrdersTable() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");

  const { data, isLoading, isFetching } = useOrders({
    offset: page,
    status: status === "all" ? undefined : status,
    search: search.trim() || undefined
  });

  const columns = useMemo<ColumnDef<OrderWire, unknown>[]>(
    () => [
      {
        header: "Order",
        accessorKey: "id",
        cell: ({ row }) => <span className="font-medium">#{row.original.id}</span>
      },
      {
        header: "Store",
        cell: ({ row }) => row.original.store?.name ?? "—"
      },
      {
        header: "Customer",
        cell: ({ row }) => row.original.delivery_address?.contact_person_name ?? "—"
      },
      {
        header: "Amount",
        cell: ({ row }) => formatBirr(row.original.order_amount)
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
        header: "Status",
        cell: ({ row }) => <OrderStatusBadge status={row.original.order_status} />
      },
      {
        header: "Delivery",
        cell: ({ row }) => <DeliveryStatusBadge status={row.original.delivery_status} />
      },
      {
        header: "Placed",
        cell: ({ row }) => (
          <span className="text-muted-foreground">{formatDateTime(row.original.created_at)}</span>
        )
      }
    ],
    []
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative sm:max-w-xs sm:flex-1">
          <SearchIcon className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            className="pl-9"
            placeholder="Search by order ID…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v);
            setPage(1);
          }}>
          <SelectTrigger className="sm:w-48">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={data?.orders ?? []}
        loading={isLoading || isFetching}
        onRowClick={(row) => router.push(`/dashboard/orders/${row.id}`)}
        emptyMessage="No orders match these filters."
        pagination={{
          page,
          pageSize: PAGE_SIZE,
          total: data?.total_size ?? 0,
          onPageChange: setPage
        }}
      />
    </div>
  );
}
