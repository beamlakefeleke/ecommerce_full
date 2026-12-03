"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";

import { DataTable } from "@/components/shared/data-table";
import { ApprovalStatusBadge, SubjectTypeBadge } from "@/components/shared/approval-status-badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { formatDateTime } from "@/lib/format";
import { useApprovals } from "@/hooks/queries/use-approvals";
import type { ApprovalSummary, ApprovalSubjectType } from "@/lib/api/endpoints/approvals";

const PAGE_SIZE = 20;

const SUBJECT_OPTIONS: { value: string; label: string }[] = [
  { value: "all", label: "All types" },
  { value: "vendor", label: "Vendors" },
  { value: "delivery_man", label: "Drivers" },
  { value: "item", label: "Products" },
  { value: "ad_purchase", label: "Ads" },
  { value: "store_change", label: "Store changes" }
];

const STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "more_info_requested", label: "Info requested" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" }
];

function subjectName(row: ApprovalSummary): string {
  const s = row.subject;
  if (!s) return `#${row.subject_id}`;
  return s.name ?? s.owner ?? s.title ?? `#${row.subject_id}`;
}

export function ApprovalsTable() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("pending");
  const [subject, setSubject] = useState("all");

  const { data, isLoading, isFetching } = useApprovals({
    status: status as never,
    subject_type: subject === "all" ? undefined : (subject as ApprovalSubjectType),
    offset: page
  });

  const columns = useMemo<ColumnDef<ApprovalSummary, unknown>[]>(
    () => [
      { header: "ID", accessorKey: "id", cell: ({ row }) => <span className="font-medium">#{row.original.id}</span> },
      { header: "Type", cell: ({ row }) => <SubjectTypeBadge type={row.original.subject_type} /> },
      { header: "Subject", cell: ({ row }) => subjectName(row.original) },
      { header: "Status", cell: ({ row }) => <ApprovalStatusBadge status={row.original.status} /> },
      { header: "Submitted", cell: ({ row }) => <span className="text-muted-foreground">{formatDateTime(row.original.submitted_at)}</span> }
    ],
    []
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="sm:w-44">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={subject} onValueChange={(v) => { setSubject(v); setPage(1); }}>
          <SelectTrigger className="sm:w-44">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            {SUBJECT_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        loading={isLoading || isFetching}
        onRowClick={(row) => router.push(`/dashboard/approvals/${row.id}`)}
        emptyMessage="Nothing in this queue."
        pagination={{ page, pageSize: PAGE_SIZE, total: data?.total_size ?? 0, onPageChange: setPage }}
      />
    </div>
  );
}
