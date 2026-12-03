"use client";

import { useMemo, useState } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { SearchIcon, BanIcon, CheckCircle2Icon } from "lucide-react";

import { DataTable } from "@/components/shared/data-table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Can } from "@/components/auth/can";
import { PageHeader } from "@/components/shared/page-header";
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
import { formatBirr, formatDateTime } from "@/lib/format";
import {
  useDrivers,
  useReinstateDriver,
  useSuspendDriver
} from "@/hooks/queries/use-users";
import type { DriverRow } from "@/lib/api/endpoints/users";

const PAGE_SIZE = 20;

export function DriversView() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");

  const { data, isLoading, isFetching } = useDrivers({
    offset: page,
    status: status === "all" ? undefined : status,
    search: search.trim() || undefined
  });

  const columns = useMemo<ColumnDef<DriverRow, unknown>[]>(
    () => [
      { header: "ID", accessorKey: "id" },
      {
        header: "Name",
        cell: ({ row }) =>
          [row.original.f_name, row.original.l_name].filter(Boolean).join(" ") || "—"
      },
      { header: "Phone", cell: ({ row }) => row.original.phone },
      {
        header: "Online",
        cell: ({ row }) => (
          <Badge
            variant={row.original.is_online ? "default" : "secondary"}
            className={row.original.is_online ? "gap-1.5 bg-emerald-600" : ""}>
            {row.original.is_online ? "Online" : "Offline"}
          </Badge>
        )
      },
      {
        header: "Cash in hand",
        cell: ({ row }) => formatBirr(row.original.cash_in_hand)
      },
      {
        header: "Rating",
        cell: ({ row }) => row.original.avg_rating ? row.original.avg_rating.toFixed(1) : "—"
      },
      {
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.status === "approved" ? "default" : "destructive"}>
            {row.original.status}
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
        cell: ({ row }) => <DriverActions driver={row.original} />
      }
    ],
    []
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Drivers"
        description="Delivery partners: approvals in the queue, suspend here if needed"
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative sm:max-w-xs sm:flex-1">
          <SearchIcon className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            className="pl-9"
            placeholder="Search name, phone…"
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
        emptyMessage="No drivers found."
        pagination={{ page, pageSize: PAGE_SIZE, total: data?.total_size ?? 0, onPageChange: setPage }}
      />
    </div>
  );
}

function DriverActions({ driver }: { driver: DriverRow }) {
  const suspend = useSuspendDriver();
  const reinstate = useReinstateDriver();
  const suspended = driver.status === "suspended";

  return (
    <Can permission={PERMISSIONS.DELIVERY_MAN_MANAGE}>
      {suspended ? (
        <ConfirmDialog
          title="Reinstate this driver?"
          description="They can go online and receive offers again."
          confirmLabel="Reinstate"
          onConfirm={() => reinstate.mutateAsync(driver.id)}
          trigger={
            <Button variant="ghost" size="icon" className="size-7" title="Reinstate">
              <CheckCircle2Icon className="size-3.5 text-emerald-500" />
            </Button>
          }
        />
      ) : (
        <ConfirmDialog
          title="Suspend this driver?"
          description="They go offline and stop receiving delivery offers."
          confirmLabel="Suspend"
          variant="destructive"
          onConfirm={() => suspend.mutateAsync(driver.id)}
          trigger={
            <Button variant="ghost" size="icon" className="size-7" title="Suspend">
              <BanIcon className="size-3.5 text-red-500" />
            </Button>
          }
        />
      )}
    </Can>
  );
}
