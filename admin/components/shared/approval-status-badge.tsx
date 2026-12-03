import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ApprovalStatus, ApprovalSubjectType } from "@/lib/api/endpoints/approvals";

const STATUS_STYLES: Record<ApprovalStatus, string> = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400",
  approved: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-400",
  rejected: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-400",
  more_info_requested: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-400"
};

const STATUS_LABELS: Record<ApprovalStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  more_info_requested: "Info Requested"
};

const SUBJECT_LABELS: Record<ApprovalSubjectType, string> = {
  vendor: "Vendor",
  delivery_man: "Driver",
  item: "Product",
  ad_purchase: "Ad",
  store_change: "Store Change"
};

export function ApprovalStatusBadge({ status }: { status: ApprovalStatus }) {
  return (
    <Badge variant="outline" className={cn("border-transparent", STATUS_STYLES[status])}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}

export function SubjectTypeBadge({ type }: { type: ApprovalSubjectType }) {
  return (
    <Badge variant="secondary" className="font-normal">
      {SUBJECT_LABELS[type]}
    </Badge>
  );
}
