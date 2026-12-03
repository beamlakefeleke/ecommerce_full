"use client";

import { useMemo, useState } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";

import { DataTable } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { formatDateTime } from "@/lib/format";
import { useTickets } from "@/hooks/queries/use-marketing";
import type { TicketRow } from "@/lib/api/endpoints/marketing";

const PAGE_SIZE = 20;

const STATUS_STYLES: Record<string, string> = {
  open: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-400",
  waiting_reply: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400",
  resolved: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-400",
  closed: "bg-muted text-muted-foreground"
};

const PRIORITY_STYLES: Record<string, string> = {
  high: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-400",
  medium: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400",
  low: "bg-muted text-muted-foreground"
};

export function SupportView() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("open");

  const { data, isLoading, isFetching } = useTickets({
    status: status === "all" ? undefined : status,
    offset: page
  });

  const columns = useMemo<ColumnDef<TicketRow, unknown>[]>(
    () => [
      { header: "Ticket", cell: ({ row }) => row.original.ticket_number ?? `#${row.original.id}` },
      {
        header: "From",
        cell: ({ row }) => (
          <Badge variant="secondary">{row.original.opener_type.replace(/_/g, " ")}</Badge>
        )
      },
      {
        header: "Subject",
        cell: ({ row }) => (
          <span className="max-w-[260px] truncate font-medium">{row.original.subject}</span>
        )
      },
      {
        header: "Priority",
        cell: ({ row }) => (
          <Badge variant="outline" className={`border-transparent ${PRIORITY_STYLES[row.original.priority] ?? ""}`}>
            {row.original.priority}
          </Badge>
        )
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
        header: "Opened",
        cell: ({ row }) => (
          <span className="text-muted-foreground">{formatDateTime(row.original.created_at)}</span>
        )
      },
      {
        header: "",
        cell: ({ row }) => (
          <Link
            href={`/dashboard/support/${row.original.id}`}
            className="text-primary inline-flex items-center text-sm hover:underline">
            Open <ChevronRightIcon className="size-3.5" />
          </Link>
        )
      }
    ],
    []
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Support" description="Tickets from customers, vendors and drivers" />

      <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
        <SelectTrigger className="sm:w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="open">Open</SelectItem>
          <SelectItem value="waiting_reply">Waiting reply</SelectItem>
          <SelectItem value="resolved">Resolved</SelectItem>
          <SelectItem value="closed">Closed</SelectItem>
          <SelectItem value="all">All</SelectItem>
        </SelectContent>
      </Select>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        loading={isLoading || isFetching}
        emptyMessage="No tickets in this queue."
        pagination={{ page, pageSize: PAGE_SIZE, total: data?.total_size ?? 0, onPageChange: setPage }}
      />
    </div>
  );
}
